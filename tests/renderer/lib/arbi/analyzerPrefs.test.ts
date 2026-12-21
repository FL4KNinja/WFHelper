import { beforeEach, describe, expect, it, vi } from "vitest";
import { get } from "svelte/store";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, String(value));
    },
  };
}

describe("analyzerPrefs", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("localStorage", createMemoryStorage());
  });

  it("defaults hideAnalyzerNames to false and persists toggles", async () => {
    const { hideAnalyzerNames } = await import("../../../../src/lib/arbi/analyzerPrefs.js");
    expect(get(hideAnalyzerNames)).toBe(false);
    hideAnalyzerNames.set(true);
    expect(get(hideAnalyzerNames)).toBe(true);
    expect(localStorage.getItem("analyzer-hide-names")).toBe("1");

    vi.resetModules();
    const reloaded = await import("../../../../src/lib/arbi/analyzerPrefs.js");
    expect(get(reloaded.hideAnalyzerNames)).toBe(true);
  });

  it("normalizes copy-image card selections safely", async () => {
    const { ARBI_COPY_CARD_KEYS, defaultArbiCopyImageCards, normalizeArbiCopyImageCards } =
      await import("../../../../src/lib/arbi/analyzerPrefs.js");

    const defaults = defaultArbiCopyImageCards();
    for (const key of ARBI_COPY_CARD_KEYS) expect(defaults[key]).toBe(true);

    expect(normalizeArbiCopyImageCards(null)).toEqual(defaults);
    expect(normalizeArbiCopyImageCards([])).toEqual(defaults);

    const normalized = normalizeArbiCopyImageCards({
      vitus: false,
      spawnMap: "no",
      unknown: false,
    });
    expect(normalized.vitus).toBe(false);
    expect(normalized.spawnMap).toBe(true);
    expect(normalized.kpi).toBe(true);
    expect("unknown" in normalized).toBe(false);
  });

  it("persists copy-image card toggles in localStorage", async () => {
    localStorage.setItem("arbi-copy-image-cards", JSON.stringify({ composition: false }));
    const { arbiCopyImageCards } = await import("../../../../src/lib/arbi/analyzerPrefs.js");

    expect(get(arbiCopyImageCards).composition).toBe(false);
    expect(get(arbiCopyImageCards).saturation).toBe(true);

    arbiCopyImageCards.update((current) => ({ ...current, spawnMap: false }));
    const stored = JSON.parse(localStorage.getItem("arbi-copy-image-cards") ?? "{}") as Record<
      string,
      boolean
    >;
    expect(stored.composition).toBe(false);
    expect(stored.spawnMap).toBe(false);
    expect(stored.kpi).toBe(true);
  });
});
