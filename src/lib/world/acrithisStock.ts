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

const ACRITHIS_STORAGE_KEY = "wf_acrithis_stock_v1";
const NATAHGASA_STORAGE_KEY = "wf_natahgasa_stock_v1";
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

interface VendorStockLoader {
  load: (force?: boolean) => Promise<AcrithisStockDoc | null>;
  reset: () => void;
}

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

function isFresh(doc: AcrithisStockDoc, savedAt: number, nowMs: number): boolean {
  const ttl = isAcrithisStockReported(doc, nowMs) ? REVALIDATE_AFTER_MS : STALE_REVALIDATE_AFTER_MS;
  return nowMs - savedAt < ttl;
}

function createVendorStockLoader(
  storageKey: string,
  channel: "getAcrithisStock" | "getNatahgasaStock",
  label: string,
): VendorStockLoader {
  let memoryDoc: AcrithisStockDoc | null = null;
  let memorySavedAt = 0;
  let inFlight: Promise<AcrithisStockDoc | null> | null = null;

  function readStored(): StoredCopy | null {
    const raw = readStorage(storageKey);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      const record = parsed as Record<string, unknown>;
      const savedAt = toFiniteNumber(record.savedAt);
      if (savedAt == null || savedAt <= 0 || Date.now() - savedAt > STORAGE_MAX_AGE_MS) {
        return null;
      }
      const doc = parseStoredDoc(record.doc);
      if (!doc) return null;
      return { savedAt, doc };
    } catch {
      return null;
    }
  }

  function writeStored(copy: StoredCopy): void {
    writeStorage(storageKey, JSON.stringify(copy));
  }

  async function load(force = false): Promise<AcrithisStockDoc | null> {
    const nowMs = Date.now();
    if (!force && memoryDoc && isFresh(memoryDoc, memorySavedAt, nowMs)) {
      return memoryDoc;
    }
    if (!force && inFlight) return inFlight;

    const task = (async (): Promise<AcrithisStockDoc | null> => {
      const cached = !force ? readStored() : null;
      if (cached && isFresh(cached.doc, cached.savedAt, Date.now())) {
        memoryDoc = cached.doc;
        memorySavedAt = cached.savedAt;
        return cached.doc;
      }

      try {
        const result = await invoke(channel, force);
        if (result.ok) {
          const savedAt = Date.now();
          memoryDoc = result.doc;
          memorySavedAt = savedAt;
          writeStored({ savedAt, doc: result.doc });
          return result.doc;
        }
        return cached?.doc ?? memoryDoc ?? null;
      } catch (error) {
        log.warn(`[${label}] load failed:`, error);
        return cached?.doc ?? memoryDoc ?? null;
      }
    })();

    inFlight = task.finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  function reset(): void {
    memoryDoc = null;
    memorySavedAt = 0;
    inFlight = null;
  }

  return { load, reset };
}

const acrithisLoader = createVendorStockLoader(
  ACRITHIS_STORAGE_KEY,
  "getAcrithisStock",
  "AcrithisStock",
);
const natahgasaLoader = createVendorStockLoader(
  NATAHGASA_STORAGE_KEY,
  "getNatahgasaStock",
  "NatahgasaStock",
);

export const loadAcrithisStock = acrithisLoader.load;
export const loadNatahgasaStock = natahgasaLoader.load;

function acrithisLookupName(displayName: string): string {
  // Strip repeated bundle quantities (e.g. "5 X 20,000 Kuva") without touching "3 Day ...".
  return displayName.replace(/^(?:[\d,]+\s+(?:x\s+)?(?!day\b))+/i, "").trim() || displayName;
}

export function resolveAcrithisItems(
  items: readonly string[],
  itemDb: Record<string, ItemDbEntry>,
): AcrithisResolvedItem[] {
  return items.map((name) => {
    const lookup = acrithisLookupName(name);
    const cacheBase = /\s+cache$/i.test(lookup) ? lookup.replace(/\s+cache$/i, "").trim() : "";
    const isRivenMod = /\briven\s+mod\b/i.test(lookup);
    return {
      name,
      imageUrl: isRivenMod
        ? RIVEN_TEMPLATE_URL
        : (resolveRewardIcon(lookup, itemDb) ??
          resolveRewardIcon(name, itemDb) ??
          (cacheBase ? resolveRewardIcon(cacheBase, itemDb) : null) ??
          ""),
      uniqueName:
        resolveRewardUniqueName(lookup, itemDb) ??
        resolveRewardUniqueName(name, itemDb) ??
        (cacheBase ? resolveRewardUniqueName(cacheBase, itemDb) : null) ??
        "",
    };
  });
}

export function resetAcrithisStockCacheForTest(): void {
  acrithisLoader.reset();
  natahgasaLoader.reset();
}
