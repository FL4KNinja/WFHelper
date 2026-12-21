import { writable, type Writable } from "svelte/store";

import { persistedBoolean, readStoredJson, writeStorage } from "../persistence.js";

export const ARBI_COPY_CARD_KEYS = [
  "kpi",
  "vitus",
  "saturation",
  "dpm",
  "rotations",
  "timeline",
  "cadence",
  "clearMap",
  "composition",
  "spawnMap",
] as const;

export type ArbiCopyCardKey = (typeof ARBI_COPY_CARD_KEYS)[number];

type ArbiCopyImageCards = Record<ArbiCopyCardKey, boolean>;

const COPY_CARDS_STORAGE_KEY = "arbi-copy-image-cards";

/** Shared toggle across analyzers to redact squad player names on screen and in exports. */
export const hideAnalyzerNames = persistedBoolean("analyzer-hide-names", false);

export function defaultArbiCopyImageCards(): ArbiCopyImageCards {
  const out = {} as ArbiCopyImageCards;
  for (const key of ARBI_COPY_CARD_KEYS) out[key] = true;
  return out;
}

export function normalizeArbiCopyImageCards(parsed: unknown): ArbiCopyImageCards {
  const out = defaultArbiCopyImageCards();
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
  const record = parsed as Record<string, unknown>;
  for (const key of ARBI_COPY_CARD_KEYS) {
    if (typeof record[key] === "boolean") out[key] = record[key];
  }
  return out;
}

function createArbiCopyImageCardsStore(): Writable<ArbiCopyImageCards> {
  const initial = readStoredJson(
    COPY_CARDS_STORAGE_KEY,
    normalizeArbiCopyImageCards,
    defaultArbiCopyImageCards,
  );
  const store = writable<ArbiCopyImageCards>(initial);

  return {
    subscribe: store.subscribe,
    set(value: ArbiCopyImageCards): void {
      const next = normalizeArbiCopyImageCards(value);
      writeStorage(COPY_CARDS_STORAGE_KEY, JSON.stringify(next));
      store.set(next);
    },
    update(fn: (value: ArbiCopyImageCards) => ArbiCopyImageCards): void {
      store.update((current) => {
        const next = normalizeArbiCopyImageCards(fn(current));
        writeStorage(COPY_CARDS_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    },
  };
}

export const arbiCopyImageCards = createArbiCopyImageCardsStore();
