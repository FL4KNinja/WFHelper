import { describe, expect, it } from "vitest";

import { aggregateComponentOwnership } from "../../config/shared/componentOwnership";

const LEX_PRIME = "/Lotus/Weapons/Tenno/Pistols/PrimeLex/PrimeLex";
const LEX_RECEIVER = "/Lotus/Types/Recipes/Weapons/WeaponParts/LexPrimeReceiver";
const RHINO = "/Lotus/Powersuits/Rhino/Rhino";

describe("aggregateComponentOwnership counts built gear", () => {
  it("counts a built weapon an akimbo recipe consumes", () => {
    const owned = aggregateComponentOwnership({
      MiscItems: [{ ItemType: LEX_RECEIVER, ItemCount: 2 }],
      Recipes: [],
      Pistols: [{ ItemType: LEX_PRIME, XP: 4053738 }, { ItemType: LEX_PRIME }],
    });

    expect(owned.get(LEX_PRIME)).toBe(2);
    expect(owned.get(LEX_RECEIVER)).toBe(2);
  });

  it("counts one copy per row, ignoring any ItemCount on built gear", () => {
    const owned = aggregateComponentOwnership({
      Suits: [{ ItemType: RHINO, ItemCount: 7 }],
    });

    expect(owned.get(RHINO)).toBe(1);
  });

  it("adds built copies to parts of the same uniqueName", () => {
    const owned = aggregateComponentOwnership({
      MiscItems: [{ ItemType: LEX_PRIME, ItemCount: 1 }],
      Pistols: [{ ItemType: LEX_PRIME }],
    });

    expect(owned.get(LEX_PRIME)).toBe(2);
  });

  it("tolerates absent and malformed collections", () => {
    const owned = aggregateComponentOwnership({
      MiscItems: [{ ItemType: LEX_RECEIVER, ItemCount: 1 }],
      Pistols: null,
      Melee: "nonsense",
      Suits: [null, {}, { ItemType: 42 }],
    });

    expect(owned.get(LEX_RECEIVER)).toBe(1);
    expect(owned.size).toBe(1);
  });

  it("counts stacked and non-stacked cosmetic, ship, consumable, and tool collections", () => {
    const owned = aggregateComponentOwnership({
      WeaponSkins: [
        { ItemType: "/Lotus/Upgrades/Skins/Volt/VoltHelmet", ItemCount: 5 },
        { ItemType: "/Lotus/Upgrades/Skins/Volt/VoltHelmet" },
      ],
      Consumables: [{ ItemType: "/Lotus/Types/Restoratives/Cipher", ItemCount: 42 }],
      Ships: [{ ItemType: "/Lotus/Types/Items/Ships/BlueSky" }],
      ShipDecorations: [{ ItemType: "/Lotus/Types/Items/ShipDecos/FishTrophyA", ItemCount: 3 }],
      Drones: [{ ItemType: "/Lotus/Types/Ship/BasicResourceDrone" }],
      LevelKeys: [{ ItemType: "/Lotus/Types/Keys/DojoKey", ItemCount: 1 }],
      QuestKeys: [{ ItemType: "/Lotus/Types/Keys/LimboQuest", ItemCount: 1 }],
      FusionTreasures: [{ ItemType: "/Lotus/Types/Items/FusionTreasures/AmberStar", ItemCount: 9 }],
      Arcanes: [{ ItemType: "/Lotus/Upgrades/CosmeticEnhancers/Utility/PaxCharge", ItemCount: 2 }],
    });

    expect(owned.get("/Lotus/Upgrades/Skins/Volt/VoltHelmet")).toBe(2);
    expect(owned.get("/Lotus/Types/Restoratives/Cipher")).toBe(42);
    expect(owned.get("/Lotus/Types/Items/Ships/BlueSky")).toBe(1);
    expect(owned.get("/Lotus/Types/Items/ShipDecos/FishTrophyA")).toBe(3);
    expect(owned.get("/Lotus/Types/Ship/BasicResourceDrone")).toBe(1);
    expect(owned.get("/Lotus/Types/Keys/DojoKey")).toBe(1);
    expect(owned.get("/Lotus/Types/Keys/LimboQuest")).toBe(1);
    expect(owned.get("/Lotus/Types/Items/FusionTreasures/AmberStar")).toBe(9);
    expect(owned.get("/Lotus/Upgrades/CosmeticEnhancers/Utility/PaxCharge")).toBe(2);
  });
});
