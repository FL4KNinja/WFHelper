import { withScope } from "./logger";
import { nativeOcrAvailable, nativeOcrBuffer, ocrServer } from "./ocrServer";
import { captureScreenFast } from "./screenCapture";
import { normalizeErrorMessage } from "../config/shared/errors";
import type { ArenaEndoModifier } from "../config/shared/arenaEndoTypes";

const log = withScope("arenaEndoOcr");

/** Normalized modifier banner crop calibrated on 2560x1440 (16:9, 100% UI scale). */
const ARENA_MODIFIER_CROP = {
  x: 0.3,
  y: 0.23,
  width: 0.4,
  height: 0.09,
} as const;

/** Normalized EoM reward grid top row crop calibrated on 2560x1440 (16:9, 100% UI scale). */
const ARENA_EOM_REWARDS_CROP = {
  x: 0.46,
  y: 0.56,
  width: 0.5,
  height: 0.2,
} as const;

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
    const png = capture.image.crop(cropRect).toPNG();
    if (png.byteLength === 0 || gen !== _eomGeneration) return null;

    const text = await recognizePng(png);
    if (gen !== _eomGeneration) return null;

    return parseArenaEndoFromOcrText(text);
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
