import { describe, expect, it } from "vitest";

import {
  DEFAULT_CONFIG,
  applyAdjustment,
  configTargets,
  everythingTargets,
  goalRows,
  normalizeConfigs,
  type ResourceGoalConfig,
} from "../../../src/lib/resourceGoals/configs.js";
import { farmSpotsFor } from "../../../src/lib/resourceGoals/farmSpots.js";
import {
  computeRequirements,
  isKeptResource,
  type BuildTarget,
} from "../../../src/lib/resourceGoals/requirements.js";
import type { ItemDbEntry, RecipeData } from "../../../src/types/inventory.js";

const FERRITE = "/Lotus/Types/Items/MiscItems/Ferrite";
const SALVAGE = "/Lotus/Types/Items/MiscItems/Salvage";
const NANO = "/Lotus/Types/Items/MiscItems/Nanospores";
const CELL = "/Lotus/Types/Items/MiscItems/OrokinCell";
const FORMA = "/Lotus/Types/Items/MiscItems/Forma";
const FORMA_BP = "/Lotus/Types/Recipes/Components/FormaBlueprint";
const ALLOY = "/Lotus/Types/Items/Gems/Deimos/DeimosCommonOreBAlloyItem";
const ORE = "/Lotus/Types/Items/Gems/Deimos/DeimosCommonOreBItem";
const FRAME = "/Lotus/Powersuits/Test/TestPrime";
const CHASSIS = "/Lotus/Types/Recipes/WarframeRecipes/TestPrimeChassisComponent";
const CHASSIS_BP = "/Lotus/Types/Recipes/WarframeRecipes/TestPrimeChassisBlueprint";
const BARREL = "/Lotus/Types/Recipes/Weapons/WeaponParts/TestPrimeBarrel";
const RIFLE = "/Lotus/Weapons/Tenno/Rifle/TestPrimeRifle";
const PISTOL = "/Lotus/Weapons/Tenno/Pistol/TestPistol";
const TWIN = "/Lotus/Weapons/Tenno/Pistol/TwinTestPistol";

function recipe(ingredients: Array<[string, number]>, extra: Partial<RecipeData> = {}): RecipeData {
  return {
    buildPrice: 1000,
    buildTime: 0,
    num: 1,
    ingredients: ingredients.map(([uniqueName, count]) => ({ uniqueName, count })),
    ...extra,
  };
}

function db(entries: Record<string, RecipeData | null>): Record<string, ItemDbEntry> {
  const out: Record<string, ItemDbEntry> = {};
  for (const [uniqueName, rec] of Object.entries(entries)) {
    out[uniqueName] = {
      name: uniqueName.split("/").pop() ?? uniqueName,
      ...(rec ? { recipe: rec } : {}),
    };
  }
  return out;
}

function row(result: ReturnType<typeof computeRequirements>, uniqueName: string) {
  return result.resources.find((r) => r.uniqueName === uniqueName);
}

describe("computeRequirements", () => {
  it("adds part recipes and skips parts already built", () => {
    const items = db({
      [FRAME]: recipe([
        [CHASSIS, 1],
        [CELL, 5],
      ]),
      [CHASSIS]: recipe([[FERRITE, 1000]], { blueprintUniqueName: CHASSIS_BP, buildPrice: 15000 }),
      [CHASSIS_BP]: null,
      [CELL]: recipe([[SALVAGE, 1]]),
      [FERRITE]: null,
    });
    const fresh = computeRequirements([{ uniqueName: FRAME, count: 1 }], items, new Map());
    expect(row(fresh, FERRITE)?.needed).toBe(1000);
    expect(row(fresh, CELL)?.needed).toBe(5);
    expect(fresh.credits).toBe(16000);

    // A held part blueprint is not a built part; a built chassis is.
    const bpOnly = computeRequirements(
      [{ uniqueName: FRAME, count: 1 }],
      items,
      new Map([[CHASSIS_BP, 1]]),
    );
    expect(row(bpOnly, FERRITE)?.needed).toBe(1000);
    const built = computeRequirements(
      [{ uniqueName: FRAME, count: 1 }],
      items,
      new Map([[CHASSIS, 1]]),
    );
    expect(row(built, FERRITE)).toBeUndefined();
    expect(built.credits).toBe(1000);
  });

  it("lists a missing part with no recipe as a part to acquire, not a resource", () => {
    const items = db({ [RIFLE]: recipe([[BARREL, 1]]), [BARREL]: null });
    const result = computeRequirements([{ uniqueName: RIFLE, count: 1 }], items, new Map());
    expect(result.resources).toHaveLength(0);
    expect(result.parts).toEqual([{ uniqueName: BARREL, missing: 1 }]);
    // Prime weapon parts sit in Recipes with a Blueprint suffix but are finished parts.
    const owned = computeRequirements(
      [{ uniqueName: RIFLE, count: 1 }],
      items,
      new Map([[`${BARREL}Blueprint`, 1]]),
    );
    expect(owned.parts).toHaveLength(0);
  });

  it("spends owned gear before building it again", () => {
    const items = db({
      [TWIN]: recipe([[PISTOL, 2]]),
      [PISTOL]: recipe([[FERRITE, 100]]),
      [FERRITE]: null,
    });
    const result = computeRequirements(
      [{ uniqueName: TWIN, count: 1 }],
      items,
      new Map([[PISTOL, 1]]),
    );
    expect(row(result, FERRITE)?.needed).toBe(100);
  });

  it("crafts refined resources in whole batches from the pooled shortfall", () => {
    const items = db({
      "/Lotus/Weapons/A": recipe([[ALLOY, 15]]),
      "/Lotus/Weapons/B": recipe([[ALLOY, 15]]),
      [ALLOY]: recipe(
        [
          [ORE, 20],
          [NANO, 1600],
        ],
        { num: 20 },
      ),
      [ORE]: null,
      [NANO]: null,
    });
    const targets: BuildTarget[] = [
      { uniqueName: "/Lotus/Weapons/A", count: 1 },
      { uniqueName: "/Lotus/Weapons/B", count: 1 },
    ];
    // 30 alloy needed, 5 owned: 25 short is two crafts of 20, not one per weapon.
    const result = computeRequirements(targets, items, new Map([[ALLOY, 5]]));
    expect(result.refined).toEqual([
      { uniqueName: ALLOY, needed: 30, owned: 5, crafts: 2, perCraft: 20 },
    ]);
    expect(row(result, NANO)).toMatchObject({ needed: 3200, viaCrafting: 3200 });
    expect(row(result, ORE)?.needed).toBe(40);
  });

  it("expands Forma but keeps basic resources as themselves", () => {
    expect(isKeptResource(CELL)).toBe(true);
    expect(isKeptResource("/Lotus/Types/Items/RailjackMiscItems/CarbidesRailjackItem")).toBe(true);
    expect(isKeptResource(FORMA)).toBe(false);
    expect(isKeptResource(ALLOY)).toBe(false);
    const items = db({
      [RIFLE]: recipe([
        [FORMA, 2],
        [CELL, 1],
      ]),
      [FORMA]: recipe([[CELL, 1]], { blueprintUniqueName: FORMA_BP, buildPrice: 0 }),
      [CELL]: recipe([[SALVAGE, 500]]),
    });
    const result = computeRequirements([{ uniqueName: RIFLE, count: 1 }], items, new Map());
    expect(row(result, CELL)).toMatchObject({ needed: 3, viaCrafting: 2 });
    expect(row(result, SALVAGE)).toBeUndefined();
  });

  it("reports targets without a recipe instead of guessing", () => {
    const result = computeRequirements(
      [{ uniqueName: "/Lotus/Types/Game/Pet/Nothing", count: 1 }],
      {},
      new Map(),
    );
    expect(result.skipped).toEqual(["/Lotus/Types/Game/Pet/Nothing"]);
    expect(result.costed).toBe(0);
  });

  it("matches an independent tally on random flat recipes", () => {
    const resources = [FERRITE, SALVAGE, NANO, CELL];
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let round = 0; round < 50; round++) {
      const entries: Record<string, RecipeData | null> = {};
      const targets: BuildTarget[] = [];
      const expected = new Map<string, number>();
      let credits = 0;
      for (let i = 0; i < 1 + rand(6); i++) {
        const un = `/Lotus/Weapons/R${round}/W${i}`;
        const ing: Array<[string, number]> = resources
          .filter(() => rand(2) === 1)
          .map((r) => [r, 1 + rand(5000)]);
        const price = rand(30000);
        const count = 1 + rand(3);
        entries[un] = recipe(ing, { buildPrice: price });
        targets.push({ uniqueName: un, count });
        credits += price * count;
        for (const [r, q] of ing) expected.set(r, (expected.get(r) ?? 0) + q * count);
      }
      for (const r of resources) entries[r] = null;
      const owned = new Map(resources.map((r) => [r, rand(8000)] as [string, number]));
      const result = computeRequirements(targets, db(entries), owned);
      expect(result.credits).toBe(credits);
      for (const [r, need] of expected) {
        expect(row(result, r)).toMatchObject({
          needed: need,
          owned: owned.get(r),
          missing: Math.max(0, need - (owned.get(r) ?? 0)),
        });
      }
    }
  });
});

describe("resource goal configs", () => {
  const custom = (over: Partial<ResourceGoalConfig>): ResourceGoalConfig => ({
    ...DEFAULT_CONFIG,
    id: "c1",
    name: "Mine",
    ...over,
  });

  it("targets only items not mastered, not owned and not in the foundry", () => {
    const targets = everythingTargets(
      [
        { uniqueName: "/a", status: "missing" },
        { uniqueName: "/b", status: "mastered" },
        { uniqueName: "/c", status: "progress", currentlyOwned: true },
        { uniqueName: "/d", status: "progress", currentlyOwned: false },
        { uniqueName: "/e", status: "missing" },
        { uniqueName: "/a", status: "missing" },
      ],
      new Set(["/e"]),
    );
    expect(targets.map((t) => t.uniqueName)).toEqual(["/a", "/d"]);
  });

  it("adds picked items on top of everything, or uses them alone", () => {
    const everything = [{ uniqueName: "/a", count: 1 }];
    const items = [
      { uniqueName: "/a", count: 2 },
      { uniqueName: "/z", count: 1 },
    ];
    expect(configTargets(custom({ items }), everything)).toEqual([
      { uniqueName: "/a", count: 3 },
      { uniqueName: "/z", count: 1 },
    ]);
    expect(configTargets(custom({ base: "items", items }), everything)).toEqual(items);
  });

  it("applies multiply, add and target adjustments, else the global multiplier", () => {
    expect(applyAdjustment(1000, null, 1.5)).toBe(1500);
    expect(applyAdjustment(1000, { mode: "multiply", value: 2 }, 1.5)).toBe(2000);
    expect(applyAdjustment(1000, { mode: "add", value: 250 }, 1.5)).toBe(1250);
    expect(applyAdjustment(1000, { mode: "target", value: 40 }, 1.5)).toBe(40);
  });

  it("keeps a row for a resource the builds never use when a config sets it", () => {
    const config = custom({
      adjustments: {
        [FERRITE]: { mode: "multiply", value: 2 },
        [SALVAGE]: { mode: "add", value: 5000 },
        [NANO]: { mode: "multiply", value: 3 },
      },
    });
    const rows = goalRows(
      config,
      [{ uniqueName: FERRITE, needed: 100, viaCrafting: 0, owned: 50, missing: 50 }],
      new Map([[SALVAGE, 1000]]),
    );
    expect(rows.find((r) => r.uniqueName === FERRITE)).toMatchObject({ target: 200, missing: 150 });
    expect(rows.find((r) => r.uniqueName === SALVAGE)).toMatchObject({
      needed: 0,
      target: 5000,
      owned: 1000,
      missing: 4000,
    });
    // Multiplying nothing is still nothing, so that one gets no row.
    expect(rows.find((r) => r.uniqueName === NANO)).toBeUndefined();
  });

  it("drops malformed persisted configs and the reserved default id", () => {
    const configs = normalizeConfigs([
      { id: "everything", name: "Clash" },
      { id: "x", name: "" },
      {
        id: "ok",
        name: "  Keep  ",
        base: "items",
        multiplier: 2,
        items: [
          { uniqueName: "/w", count: 2 },
          { uniqueName: "bad", count: 1 },
        ],
        adjustments: {
          [FERRITE]: { mode: "add", value: 10.4 },
          [SALVAGE]: { mode: "nope", value: 1 },
          [NANO]: { mode: "multiply", value: -1 },
        },
      },
      { id: "ok", name: "Duplicate" },
      "junk",
    ]);
    expect(configs).toEqual([
      {
        id: "ok",
        name: "Keep",
        base: "items",
        items: [{ uniqueName: "/w", count: 2 }],
        multiplier: 2,
        adjustments: { [FERRITE]: { mode: "add", value: 10 } },
      },
    ]);
    expect(normalizeConfigs({})).toEqual([]);
  });
});

describe("farm spots", () => {
  it("gives place and method only, never a rate", () => {
    const spots = farmSpotsFor("/Lotus/Types/Items/MiscItems/Cryotic");
    expect(spots.length).toBeGreaterThan(0);
    for (const spot of spots) {
      expect(Object.keys(spot).sort()).toEqual(["method", "place", "style"]);
    }
    expect(farmSpotsFor("/Lotus/Types/Items/MiscItems/Nothing")).toEqual([]);
  });
});
