import { describe, expect, it } from "vitest";

import {
  CLAN_TIER_MULTIPLIER,
  isPersonalDryDockEntry,
  scaleDojoCost,
  scaleDojoIngredients,
} from "../../../src/lib/resourceGoals/dojoScaling.js";

describe("clan dojo scaling", () => {
  it("scales Moon baseline costs accurately down to Ghost tier with floor 1", () => {
    expect(CLAN_TIER_MULTIPLIER.ghost).toBe(1);
    expect(CLAN_TIER_MULTIPLIER.shadow).toBe(3);
    expect(CLAN_TIER_MULTIPLIER.storm).toBe(10);
    expect(CLAN_TIER_MULTIPLIER.mountain).toBe(30);
    expect(CLAN_TIER_MULTIPLIER.moon).toBe(100);

    // Dagath's Hollow: Cryotic 10000, Circuits 20000, AlloyPlate 50000, Forma 10
    expect(scaleDojoCost(10000, "ghost", false)).toBe(100);
    expect(scaleDojoCost(20000, "ghost", false)).toBe(200);
    expect(scaleDojoCost(50000, "ghost", false)).toBe(500);
    expect(scaleDojoCost(10, "ghost", false)).toBe(1);
    expect(scaleDojoCost(10, "shadow", false)).toBe(1);
    expect(scaleDojoCost(10, "storm", false)).toBe(1);
    expect(scaleDojoCost(10, "mountain", false)).toBe(3);
    expect(scaleDojoCost(10, "moon", false)).toBe(10);

    // Cross Connector Forma 5 clamps to 1 at Ghost tier
    expect(scaleDojoCost(5, "ghost", false)).toBe(1);
    expect(scaleDojoCost(65000, "ghost", false)).toBe(650);
    expect(scaleDojoCost(65000, "storm", false)).toBe(6500);
  });

  it("preserves zero costs and never scales personal Dry Dock entries", () => {
    expect(scaleDojoCost(0, "ghost", false)).toBe(0);
    expect(scaleDojoCost(0, "moon", false)).toBe(0);

    expect(
      isPersonalDryDockEntry({
        kind: "fabrication",
        key: "/Lotus/Types/Recipes/Railjack/Weapons/AutocannonABlueprint",
      }),
    ).toBe(true);
    expect(
      isPersonalDryDockEntry({
        kind: "research",
        key: "/Lotus/Types/Items/ShipFeatureItems/RailjackHullFeatureItemBlueprint",
      }),
    ).toBe(true);
    expect(
      isPersonalDryDockEntry({
        kind: "research",
        key: "/Lotus/Types/Recipes/Railjack/Engines/Lavan/LavanEngineABlueprint",
      }),
    ).toBe(true);
    expect(
      isPersonalDryDockEntry({
        kind: "research",
        key: "/Lotus/Types/Recipes/Railjack/HullMaterials/RailjackHullMaterialsABlueprint",
      }),
    ).toBe(false);

    expect(scaleDojoCost(25000, "ghost", true)).toBe(25000);
    expect(scaleDojoCost(25000, "moon", true)).toBe(25000);
    expect(scaleDojoIngredients([{ uniqueName: "Cryotic", count: 250 }], "ghost", true)).toEqual([
      { uniqueName: "Cryotic", count: 250 },
    ]);
  });
});
