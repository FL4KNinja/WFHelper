import {
  isAcrithisStockReported,
  parseUtcCalendarDateMs,
  type AcrithisStockDoc,
} from "../../../config/shared/acrithisStock.js";
import { toFiniteNumber } from "../../../config/shared/numeric.js";
import type { ItemDbEntry } from "../../types/inventory.js";
import { RIVEN_TEMPLATE_URL } from "../assetUrls.js";
import { resolveRewardIcon, resolveRewardUniqueName } from "../bountyRewards.js";
import { invoke } from "../ipc.js";
import { log } from "../log.js";
import { readStorage, writeStorage } from "../persistence.js";

const STORAGE_KEY = "wf_acrithis_stock_v1";
const REVALIDATE_AFTER_MS = 15 * 60 * 1000;
const STALE_REVALIDATE_AFTER_MS = 5 * 60 * 1000;
const STORAGE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface StoredCopy {
  savedAt: number;
  doc: AcrithisStockDoc;
}

interface AcrithisResolvedItem {
  name: string;
  imageUrl: string;
  uniqueName: string;
}

let _memoryDoc: AcrithisStockDoc | null = null;
let _memorySavedAt = 0;
let _inFlight: Promise<AcrithisStockDoc | null> | null = null;

function parseStoredDoc(value: unknown): AcrithisStockDoc | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const observedRaw = typeof record.observedRaw === "string" ? record.observedRaw.trim() : "";
  const observedUtcMs = toFiniteNumber(record.observedUtcMs) ?? parseUtcCalendarDateMs(observedRaw);
  const fetchedAt = toFiniteNumber(record.fetchedAt) ?? 0;
  if (!observedRaw || observedUtcMs === null || !Array.isArray(record.items)) return null;
  const items = record.items.filter(
    (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
  );
  if (items.length === 0) return null;
  return { observedRaw, observedUtcMs, items, fetchedAt };
}

function readStored(): StoredCopy | null {
  const raw = readStorage(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const savedAt = toFiniteNumber(record.savedAt);
    if (savedAt == null || savedAt <= 0 || Date.now() - savedAt > STORAGE_MAX_AGE_MS) return null;
    const doc = parseStoredDoc(record.doc);
    if (!doc) return null;
    return { savedAt, doc };
  } catch {
    return null;
  }
}

function writeStored(copy: StoredCopy): void {
  writeStorage(STORAGE_KEY, JSON.stringify(copy));
}

function isFresh(doc: AcrithisStockDoc, savedAt: number, nowMs: number): boolean {
  const ttl = isAcrithisStockReported(doc, nowMs) ? REVALIDATE_AFTER_MS : STALE_REVALIDATE_AFTER_MS;
  return nowMs - savedAt < ttl;
}

export async function loadAcrithisStock(force = false): Promise<AcrithisStockDoc | null> {
  const nowMs = Date.now();
  if (!force && _memoryDoc && isFresh(_memoryDoc, _memorySavedAt, nowMs)) {
    return _memoryDoc;
  }
  if (!force && _inFlight) return _inFlight;

  const task = (async (): Promise<AcrithisStockDoc | null> => {
    const cached = !force ? readStored() : null;
    if (cached && isFresh(cached.doc, cached.savedAt, Date.now())) {
      _memoryDoc = cached.doc;
      _memorySavedAt = cached.savedAt;
      return cached.doc;
    }

    try {
      const result = await invoke("getAcrithisStock", force);
      if (result.ok) {
        const savedAt = Date.now();
        _memoryDoc = result.doc;
        _memorySavedAt = savedAt;
        writeStored({ savedAt, doc: result.doc });
        return result.doc;
      }
      return cached?.doc ?? _memoryDoc ?? null;
    } catch (error) {
      log.warn("[AcrithisStock] load failed:", error);
      return cached?.doc ?? _memoryDoc ?? null;
    }
  })();

  _inFlight = task.finally(() => {
    _inFlight = null;
  });
  return _inFlight;
}

function acrithisLookupName(displayName: string): string {
  // Wiki reports bundle quantities without "x" (e.g. "10,000 Kuva").
  return displayName.replace(/^[\d,]+\s+(?:x\s+)?/i, "").trim() || displayName;
}

export function resolveAcrithisItems(
  items: readonly string[],
  itemDb: Record<string, ItemDbEntry>,
): AcrithisResolvedItem[] {
  return items.map((name) => {
    const lookup = acrithisLookupName(name);
    const isRivenMod = /\briven\s+mod\b/i.test(lookup);
    return {
      name,
      imageUrl: isRivenMod
        ? RIVEN_TEMPLATE_URL
        : (resolveRewardIcon(lookup, itemDb) ?? resolveRewardIcon(name, itemDb) ?? ""),
      uniqueName:
        resolveRewardUniqueName(lookup, itemDb) ?? resolveRewardUniqueName(name, itemDb) ?? "",
    };
  });
}

export function resetAcrithisStockCacheForTest(): void {
  _memoryDoc = null;
  _memorySavedAt = 0;
  _inFlight = null;
}
