import { beforeAll, describe, expect, it } from "vitest";

import { getDojoCatalog } from "../../services/dojoCatalog";
import { setGameLocale } from "../../services/gameLocale";
import * as itemDb from "../../services/itemDatabase";

beforeAll(() => {
  setGameLocale("en");
  itemDb.buildDatabase();
});

describe("dojo catalog service", () => {
  it("loads every ExportDojoRecipes section with exact counts", () => {
    const catalog = getDojoCatalog();
    const byKind = new Map<string, number>();
    for (const entry of catalog.entries) {
      byKind.set(entry.kind, (byKind.get(entry.kind) ?? 0) + 1);
    }

    expect(byKind.get("research")).toBe(449);
    expect(byKind.get("fabrication")).toBe(53);
    expect(byKind.get("room")).toBe(81);
    expect(byKind.get("deco")).toBe(2697);
    expect(catalog.colourCount).toBe(40);
    expect(catalog.backdropCount).toBe(12);
    expect(catalog.entries.filter((e) => e.isPigment)).toHaveLength(40);
    expect(catalog.entries.filter((e) => e.isBackdrop)).toHaveLength(12);
    expect(catalog.entries.every((e) => e.name.trim().length > 0)).toBe(true);
  });

  it("assigns expected labs and themes", () => {
    const catalog = getDojoCatalog();
    const airSupport = catalog.entries.find(
      (e) => e.kind === "research" && e.key.endsWith("LisetAirSupportHundredBlueprint"),
    );
    expect(airSupport?.lab).toBe("Tenno Lab");

    const pigment = catalog.entries.find((e) => e.isPigment);
    expect(pigment?.colourHex).toMatch(/^#[0-9a-fA-F]{6}$/);

    const decoThemes = new Set(
      catalog.entries.filter((e) => e.kind === "deco").map((e) => e.theme),
    );
    expect(decoThemes.has("Orokin")).toBe(true);
    expect(decoThemes.has("Obstacle Course")).toBe(true);
    expect(decoThemes.has("Clan Event Trophies")).toBe(true);
  });
});
