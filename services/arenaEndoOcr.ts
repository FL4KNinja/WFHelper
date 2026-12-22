import { withScope } from "./logger";
import {
  nativeOcrAvailable,
  nativeOcrBuffer,
  ocrServer,
  type StructuredOcrResult,
} from "./ocrServer";
import { captureScreenFast } from "./screenCapture";
import { loadSharp } from "./sharpRuntime";
import { normalizeErrorMessage } from "../config/shared/errors";
import type { ArenaEndoModifier } from "../config/shared/arenaEndoTypes";

const log = withScope("arenaEndoOcr");

/** Broad normalized modifier banner crop spanning 16:9, 16:10, 21:9, and varied UI scales. */
const ARENA_MODIFIER_CROP = {
  x: 0.25,
  y: 0.18,
  width: 0.5,
  height: 0.2,
} as const;

/** Broad normalized EoM reward grid crop covering 50% compact, 75% expanded, and 21:9 100% layouts. */
const ARENA_EOM_REWARDS_CROP = {
  x: 0.38,
  y: 0.16,
  width: 0.6,
  height: 0.68,
} as const;

const ENDO_RETRY_UPSCALE = 3;

// Poll every 0.5s for 11s starting at ScopeDebug: Hide to span Round starting... through BEGIN!.
const MODIFIER_POLL_INTERVAL_MS = 500;
const MODIFIER_POLL_MAX_TICKS = 22;
const EOM_POLL_INTERVAL_MS = 1000;
const EOM_POLL_MAX_TICKS = 25;
const MIN_ENDO_VALUE = 100;
const MAX_ENDO_VALUE = 100_000;
const OCR_TIMEOUT_MS = 5000;

let _generation = 0;
let _modInterval: ReturnType<typeof setInterval> | null = null;
let _modInFlight = false;
let _eomGeneration = 0;
let _eomInterval: ReturnType<typeof setInterval> | null = null;
let _eomInFlight = false;

export function parseArenaModifierFromOcrText(text: string): ArenaEndoModifier | null {
  if (!text) return null;
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;

  if (/\b(?:reduced\b.*\bduration|ability\s+duration|reduced\s+ability)\b/i.test(cleaned)) {
    return "RAD";
  }
  if (/\b(?:tough(?:er)?\s+enem|\w*er\s+enemies)/i.test(cleaned)) return "TE";
  if (/\breinforcement/i.test(cleaned)) return "REIN";
  return null;
}

interface EndoRetryCrop {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface StructuredEndoParseResult {
  endoTotal: number | null;
  retryCrop?: EndoRetryCrop;
}

const ENDO_LABEL_WORD_RE = /^[eé]?[nl1i][hd]o$/i;
const IMPORTANCE_WORD_RE = /importance/i;
const ENDO_NUMBER_TOKEN_RE = /^(?:\d{1,3}(?:[.,]\d{3})+|\d{3,6})$/;
const MIN_CREDITS_ROW_VALUE = 5_000;
const MAX_ENDO_ROW_VALUE = 15_000;

function parseEndoNumberToken(raw: string): number | null {
  const cleaned = raw.replace(/^[^\d]+/, "").replace(/[^\d.,]+$/, "");
  if (!ENDO_NUMBER_TOKEN_RE.test(cleaned)) return null;
  const value = Number.parseInt(cleaned.replace(/[.,]/g, ""), 10);
  if (!Number.isFinite(value) || value < MIN_ENDO_VALUE || value > MAX_ENDO_VALUE) {
    return null;
  }
  return value;
}

function parseFirstEndoNumberFromText(text: string): number | null {
  if (!text) return null;
  for (const token of text.split(/\s+/)) {
    const val = parseEndoNumberToken(token);
    if (val !== null && val <= MAX_ENDO_ROW_VALUE) return val;
  }
  return null;
}

export function parseArenaEndoFromStructuredOcr(
  result: StructuredOcrResult,
): StructuredEndoParseResult {
  const words: Array<{
    text: string;
    left: number;
    top: number;
    width: number;
    height: number;
    cx: number;
    cy: number;
  }> = [];

  for (const line of result.lines || []) {
    for (const w of line.words || []) {
      words.push({
        text: w.text,
        left: w.box.left,
        top: w.box.top,
        width: w.box.width,
        height: w.box.height,
        cx: w.box.left + w.box.width / 2,
        cy: w.box.top + w.box.height / 2,
      });
    }
  }

  const nums: Array<(typeof words)[number] & { val: number }> = [];
  for (const w of words) {
    const val = parseEndoNumberToken(w.text);
    if (val !== null) nums.push({ ...w, val });
  }

  let endoRetryCrop: EndoRetryCrop | undefined;

  // Method 1: Find "Endo" label (tolerating OCR glyph noise like Élhdo/Élido) -> number above it.
  // Cap at MAX_ENDO_ROW_VALUE (15k) so adjacent Credits (e.g. 28,800) are never mistaken for Endo.
  const endoWords = words.filter((w) =>
    ENDO_LABEL_WORD_RE.test(w.text.replace(/[^a-zA-ZéÉ0-9]/g, "")),
  );
  for (const ew of endoWords) {
    const refH = Math.max(ew.height, 12);
    const candidates = nums
      .filter((n) => {
        if (n.val > MAX_ENDO_ROW_VALUE) return false;
        const dy = ew.top - n.top;
        const dx = Math.abs(n.cx - ew.cx);
        return dy > refH * 2 && dy < refH * 15 && dx < refH * 7;
      })
      .sort((a, b) => Math.abs(a.cx - ew.cx) - Math.abs(b.cx - ew.cx));

    if (candidates.length > 0) {
      return { endoTotal: candidates[0].val };
    }

    if (!endoRetryCrop) {
      endoRetryCrop = {
        left: Math.max(0, Math.round(ew.cx - refH * 5)),
        top: Math.max(0, Math.round(ew.top - refH * 9.5)),
        width: Math.round(refH * 10),
        height: Math.round(refH * 3.5),
      };
    }
  }

  // Method 2: Find "IMPORTANCE" header -> reward quantity row directly below it.
  let importanceRetryCrop: EndoRetryCrop | undefined;
  const impWords = words.filter((w) => IMPORTANCE_WORD_RE.test(w.text));
  for (const iw of impWords) {
    const refH = Math.max(iw.height, 12);
    const rowNums = nums
      .filter((n) => {
        const dy = n.top - iw.top;
        return dy > refH * 1.2 && dy < refH * 5.5 && n.left < iw.left + iw.width;
      })
      .sort((a, b) => a.left - b.left);

    if (
      rowNums.length >= 2 &&
      rowNums[0].val >= MIN_CREDITS_ROW_VALUE &&
      rowNums[1].val >= MIN_ENDO_VALUE &&
      rowNums[1].val <= MAX_ENDO_ROW_VALUE
    ) {
      return { endoTotal: rowNums[1].val };
    }

    if (!importanceRetryCrop && rowNums.length === 1 && rowNums[0].val >= MIN_CREDITS_ROW_VALUE) {
      const credits = rowNums[0];
      importanceRetryCrop = {
        left: Math.round(credits.left + credits.width + refH * 2.5),
        top: Math.max(0, Math.round(credits.top - refH * 1.2)),
        width: Math.round(refH * 12),
        height: Math.round(refH * 3.5),
      };
    }
  }

  const retryCrop = endoRetryCrop ?? importanceRetryCrop;
  if (retryCrop) {
    return { endoTotal: null, retryCrop };
  }

  // Method 3: Plain-text fallback (only when spatial anchors did not identify a retry strip).
  const fallback = parseArenaEndoFromOcrText(result.text);
  if (fallback !== null && fallback <= MAX_ENDO_ROW_VALUE) {
    return { endoTotal: fallback };
  }

  return { endoTotal: null };
}

export function parseArenaEndoFromOcrText(text: string): number | null {
  if (!text) return null;
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  const match = /\b(\d{1,3}(?:[.,]\d{3})+|\d{3,6})\s+e?ndo\b/i.exec(cleaned);
  if (!match) return null;
  const value = Number.parseInt(match[1].replace(/[.,]/g, ""), 10);
  if (!Number.isFinite(value) || value < MIN_ENDO_VALUE || value > MAX_ENDO_VALUE) {
    return null;
  }
  return value;
}

async function recognizePng(png: Buffer): Promise<string> {
  if (nativeOcrAvailable) return nativeOcrBuffer(png, OCR_TIMEOUT_MS);
  return ocrServer.runOCRBuffer(png, OCR_TIMEOUT_MS);
}

async function runSingleAttempt(gen: number): Promise<ArenaEndoModifier | null> {
  try {
    const capture = await captureScreenFast();
    if (!capture || gen !== _generation) return null;

    const { width, height } = capture.image.getSize();
    if (width < 320 || height < 240) return null;

    const cropRect = {
      x: Math.round(width * ARENA_MODIFIER_CROP.x),
      y: Math.round(height * ARENA_MODIFIER_CROP.y),
      width: Math.max(1, Math.round(width * ARENA_MODIFIER_CROP.width)),
      height: Math.max(1, Math.round(height * ARENA_MODIFIER_CROP.height)),
    };
    const png = capture.image.crop(cropRect).toPNG();
    if (png.byteLength === 0 || gen !== _generation) return null;

    const text = await recognizePng(png);
    if (gen !== _generation) return null;

    const modifier = parseArenaModifierFromOcrText(text);
    if (!modifier) {
      log.info(`[ArenaEndoOcr] No modifier match in "${text.replace(/\s+/g, " ").trim()}"`);
      return null;
    }
    return modifier;
  } catch (err) {
    log.warn("[ArenaEndoOcr] Attempt failed:", normalizeErrorMessage(err));
    return null;
  }
}

export function cancelArenaModifierOcr(): void {
  _generation += 1;
  _modInFlight = false;
  if (_modInterval) {
    clearInterval(_modInterval);
    _modInterval = null;
  }
}

export function scheduleArenaModifierOcr(onDetected: (modifier: ArenaEndoModifier) => void): void {
  cancelArenaModifierOcr();
  const gen = _generation;
  let ticks = 0;

  _modInterval = setInterval(() => {
    if (gen !== _generation) return;
    ticks += 1;
    if (ticks > MODIFIER_POLL_MAX_TICKS) {
      cancelArenaModifierOcr();
      return;
    }
    if (_modInFlight) return;
    _modInFlight = true;
    void runSingleAttempt(gen)
      .then((modifier) => {
        if (!modifier || gen !== _generation) return;
        log.info(`[ArenaEndoOcr] Detected modifier: ${modifier}`);
        cancelArenaModifierOcr();
        onDetected(modifier);
      })
      .finally(() => {
        if (gen === _generation) _modInFlight = false;
      });
  }, MODIFIER_POLL_INTERVAL_MS);
  if (typeof _modInterval.unref === "function") _modInterval.unref();
}

async function runSingleEomAttempt(gen: number): Promise<number | null> {
  try {
    const capture = await captureScreenFast();
    if (!capture || gen !== _eomGeneration) return null;

    const { width, height } = capture.image.getSize();
    if (width < 320 || height < 240) return null;

    const cropRect = {
      x: Math.round(width * ARENA_EOM_REWARDS_CROP.x),
      y: Math.round(height * ARENA_EOM_REWARDS_CROP.y),
      width: Math.max(1, Math.round(width * ARENA_EOM_REWARDS_CROP.width)),
      height: Math.max(1, Math.round(height * ARENA_EOM_REWARDS_CROP.height)),
    };
    const cropped = capture.image.crop(cropRect);
    const png = cropped.toPNG();
    if (png.byteLength === 0 || gen !== _eomGeneration) return null;

    let structured: StructuredOcrResult;
    try {
      structured = await ocrServer.runOCRStructured(
        { imageBase64: png.toString("base64") },
        OCR_TIMEOUT_MS,
      );
    } catch {
      const text = await recognizePng(png);
      if (gen !== _eomGeneration) return null;
      return parseArenaEndoFromOcrText(text);
    }
    if (gen !== _eomGeneration) return null;

    const parsed = parseArenaEndoFromStructuredOcr(structured);
    if (parsed.endoTotal !== null) return parsed.endoTotal;
    if (!parsed.retryCrop) return null;

    // Pass 2: Riven-OCR-style 3x Lanczos3 grayscale-normalized upscale of the anchored header strip.
    const cropSize = cropped.getSize();
    const left = Math.max(0, Math.min(cropSize.width - 1, parsed.retryCrop.left));
    const top = Math.max(0, Math.min(cropSize.height - 1, parsed.retryCrop.top));
    const retryW = Math.max(1, Math.min(cropSize.width - left, parsed.retryCrop.width));
    const retryH = Math.max(1, Math.min(cropSize.height - top, parsed.retryCrop.height));
    const sharp = loadSharp();
    const zoomPng = await sharp(png)
      .extract({ left, top, width: retryW, height: retryH })
      .resize(retryW * ENDO_RETRY_UPSCALE, retryH * ENDO_RETRY_UPSCALE, { kernel: "lanczos3" })
      .grayscale()
      .normalize()
      .png()
      .toBuffer();
    if (zoomPng.byteLength === 0 || gen !== _eomGeneration) return null;

    const retryText = await recognizePng(zoomPng);
    if (gen !== _eomGeneration) return null;
    return parseFirstEndoNumberFromText(retryText);
  } catch (err) {
    log.warn("[ArenaEndoOcr] EoM attempt failed:", normalizeErrorMessage(err));
    return null;
  }
}

export function cancelArenaEomEndoOcr(): void {
  _eomGeneration += 1;
  _eomInFlight = false;
  if (_eomInterval) {
    clearInterval(_eomInterval);
    _eomInterval = null;
  }
}

export function startArenaEomEndoOcr(onDetected: (endoTotal: number) => void): void {
  cancelArenaEomEndoOcr();
  const gen = _eomGeneration;
  let ticks = 0;

  _eomInterval = setInterval(() => {
    if (gen !== _eomGeneration) return;
    ticks += 1;
    if (ticks > EOM_POLL_MAX_TICKS) {
      cancelArenaEomEndoOcr();
      return;
    }
    if (_eomInFlight) return;
    _eomInFlight = true;
    void runSingleEomAttempt(gen)
      .then((endoTotal) => {
        if (endoTotal === null || gen !== _eomGeneration) return;
        log.info(`[ArenaEndoOcr] Detected EoM Endo: ${endoTotal}`);
        cancelArenaEomEndoOcr();
        onDetected(endoTotal);
      })
      .finally(() => {
        if (gen === _eomGeneration) _eomInFlight = false;
      });
  }, EOM_POLL_INTERVAL_MS);
  if (typeof _eomInterval.unref === "function") _eomInterval.unref();
}
