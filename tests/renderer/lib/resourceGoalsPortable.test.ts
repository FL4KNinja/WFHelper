import { describe, expect, it } from "vitest";

import { DEFAULT_CONFIG, type ResourceGoalConfig } from "../../../src/lib/resourceGoals/configs.js";
import {
  RESOURCE_GOALS_MAX_IMPORT_BYTES,
  exportConfigsJson,
  exportResourceTableJson,
  importConfigsJson,
} from "../../../src/lib/resourceGoals/portable.js";
import { buildCatalogIndex } from "../../../src/lib/resourceGoals/taxonomy.js";

const SAMPLE_CONFIG: ResourceGoalConfig = {
  ...DEFAULT_CONFIG,
  id: "goal-abc",
  name: "Solo Grind",
  base: "dojo-solo",
  clanTier: "shadow",
  prerequisiteWeapons: "keep",
  keepWeaponIds: ["/Lotus/Weapons/Tenno/Melee/Tipedo"],
  items: [{ uniqueName: "/Lotus/Types/Recipes/Components/FormaBlueprint", count: 3 }],
  excludedItemIds: ["/Lotus/Weapons/SkipMe"],
  completedDojoIds: ["dojo:research:/Lotus/Test"],
  adjustments: {
    "/Lotus/Types/Items/MiscItems/Cryotic": { mode: "add", value: 30000 },
  },
};

describe("resource goals portable JSON", () => {
  it("round-trips a v2 config bundle preserving all fields", () => {
    const json = exportConfigsJson([SAMPLE_CONFIG], "2.2.3");
    const envelope = JSON.parse(json) as {
      kind: string;
      version: number;
      appVersion: string;
      configs: ResourceGoalConfig[];
    };
    expect(envelope.kind).toBe("wfhelper-resource-goals-configs");
    expect(envelope.version).toBe(2);
    expect(envelope.appVersion).toBe("2.2.3");

    const imported = importConfigsJson(json, new Set());
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;
    expect(imported.migratedFromV1).toBe(false);
    expect(imported.configs).toHaveLength(1);
    expect(imported.configs[0]).toMatchObject({
      name: "Solo Grind",
      base: "dojo-solo",
      clanTier: "shadow",
      prerequisiteWeapons: "keep",
      keepWeaponIds: ["/Lotus/Weapons/Tenno/Melee/Tipedo"],
      items: [{ uniqueName: "/Lotus/Types/Recipes/Components/FormaBlueprint", count: 3 }],
      adjustments: {
        "/Lotus/Types/Items/MiscItems/Cryotic": { mode: "add", value: 30000 },
      },
    });
  });

  it("migrates legacy v1 configs and auto-suffixes duplicate names", () => {
    const legacy = JSON.stringify({
      kind: "wfhelper-resource-goals-configs",
      version: 1,
      configs: [
        {
          id: "everything",
          name: "Solo Grind",
          base: "items",
          multiplier: 2,
          items: [{ uniqueName: "/Lotus/Weapons/A", count: 1 }],
          adjustments: {},
        },
        {
          id: "c2",
          name: "Solo Grind",
          base: "everything",
          multiplier: 1,
          items: [],
          adjustments: {},
        },
      ],
    });
    const res = importConfigsJson(legacy, new Set(["solo grind"]));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.migratedFromV1).toBe(true);
    expect(res.configs.map((c) => c.name)).toEqual(["Solo Grind (2)", "Solo Grind (3)"]);
    expect(res.configs[0].id).not.toBe("everything");
  });

  it("rejects oversized files, invalid JSON, wrong kind, and empty configs", () => {
    const big = "x".repeat(RESOURCE_GOALS_MAX_IMPORT_BYTES + 10);
    expect(importConfigsJson(big, new Set())).toEqual({ ok: false, reason: "tooLarge" });
    expect(importConfigsJson("{bad", new Set())).toEqual({ ok: false, reason: "invalidJson" });
    expect(
      importConfigsJson(JSON.stringify({ kind: "other", version: 2, configs: [] }), new Set()),
    ).toEqual({
      ok: false,
      reason: "unsupportedFormat",
    });
    expect(
      importConfigsJson(
        JSON.stringify({ kind: "wfhelper-resource-goals-configs", version: 2, configs: [] }),
        new Set(),
      ),
    ).toEqual({ ok: false, reason: "empty" });
  });

  it("warns about unknown item IDs without failing import", () => {
    const catalog = buildCatalogIndex({}, null);
    const json = exportConfigsJson([SAMPLE_CONFIG]);
    const res = importConfigsJson(json, new Set(), catalog);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.unknownItemCount).toBe(1);
  });

  it("exports the resource table JSON snapshot with expected schema fields", () => {
    const json = exportResourceTableJson({
      configName: "Solo Grind",
      base: "dojo-solo",
      clanTier: "shadow",
      prerequisiteWeapons: "consume",
      multiplier: 1,
      creditsNeeded: 500000,
      creditsOwned: 200000,
      rows: [
        {
          uniqueName: "/Lotus/Types/Items/MiscItems/Cryotic",
          name: "Cryotic",
          stillToFarm: 15000,
          target: 30000,
          buildsNeed: 30000,
          viaCrafting: 0,
          owned: 15000,
          adjustment: null,
          usedBy: [
            {
              sourceId: "/Lotus/Weapons/Sibear",
              sourceName: "Sibear",
              sourceKind: "preset",
              targetCount: 1,
              amount: 30000,
            },
          ],
          farmSpots: [{ place: "Hieracon (Pluto)", method: "Excavation", style: "meta" }],
        },
      ],
    });
    const parsed = JSON.parse(json) as {
      kind: string;
      version: number;
      summary: Record<string, number>;
      rows: Array<Record<string, unknown>>;
    };
    expect(parsed.kind).toBe("wfhelper-resource-goals-table");
    expect(parsed.version).toBe(1);
    expect(parsed.summary).toEqual({
      totalResources: 1,
      readyCount: 0,
      remainingCount: 1,
      creditsNeeded: 500000,
      creditsOwned: 200000,
      creditsRemaining: 300000,
    });
    expect(parsed.rows[0]).toMatchObject({
      uniqueName: "/Lotus/Types/Items/MiscItems/Cryotic",
      name: "Cryotic",
      stillToFarm: 15000,
      target: 30000,
      buildsNeed: 30000,
      owned: 15000,
      coveragePct: 50,
      usedBy: [{ name: "Sibear", amount: 30000, sourceKind: "preset" }],
      farmSpots: ["Hieracon (Pluto) - Excavation"],
    });
  });
});
