import { beforeAll, describe, expect, it } from "vitest";

import { getDojoCatalog } from "../../../services/dojoCatalog";
import { setGameLocale } from "../../../services/gameLocale";
import * as itemDb from "../../../services/itemDatabase";
import {
  ALL_SUBTAB_IDS,
  buildCatalogIndex,
  type SubtabId,
} from "../../../src/lib/resourceGoals/taxonomy.js";
import type { ItemDbEntry } from "../../../src/types/inventory.js";

beforeAll(() => {
  setGameLocale("en");
  itemDb.buildDatabase();
});

describe("resource goals 39-subtab taxonomy", () => {
  it("accounts for every Foundry and Dojo recipe with exact Misc disclosure", () => {
    const lookup = itemDb.getRendererLookup() as unknown as Record<string, ItemDbEntry>;
    const dojo = getDojoCatalog();
    const index = buildCatalogIndex(lookup, dojo);

    expect(ALL_SUBTAB_IDS).toHaveLength(39);

    const countOf = (id: SubtabId) => index.bySubtab.get(id)?.length ?? 0;

    // Dojo exact reconciliation (3,332 entries total including 52 paired metadata)
    expect(countOf("5A")).toBe(242);
    expect(countOf("5B")).toBe(60);
    expect(countOf("5C")).toBe(2676);
    expect(countOf("5D")).toBe(52);
    expect(countOf("5E")).toBe(203);
    expect(index.excludedDojoCount).toBe(23);

    const foundryItems = index.items.filter((i) => i.source === "foundry");
    const dojoItems = index.items.filter((i) => i.source === "dojo");
    const dojoLegacyCount = dojoItems.filter((i) => i.subtab === "6B").length;
    expect(dojoLegacyCount).toBe(24);
    expect(
      dojoItems.length + index.excludedDojoCount + dojo.colourCount + dojo.backdropCount,
    ).toBe(3332);

    // Every single Misc (6A) item must match our disclosed list verbatim
    const miscNames = (index.bySubtab.get("6A") ?? []).map((i) => i.name).sort();
    expect(miscNames).toEqual([
      "Ascaris Negator",
      "Grustrag Bolt Release",
      "Hunhow's Trinket",
      "Jahu Gargoyle",
      "Mandachord",
      "Relay Strut Component",
    ]);

    // Check key subtabs are populated cleanly with zero missing names
    expect(countOf("1A")).toBeGreaterThan(150);
    expect(countOf("1B")).toBe(107);
    expect(countOf("1C")).toBe(164);
    expect(countOf("2F")).toBe(41);
    expect(countOf("3D")).toBe(30);
    expect(countOf("3C")).toBe(45);
    expect(countOf("4A")).toBe(29);
    expect(foundryItems.every((i) => i.name.trim().length > 0)).toBe(true);
    expect(index.items.every((i) => i.name.trim().length > 0)).toBe(true);
  });
});
