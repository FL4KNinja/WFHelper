import { BUILT_GEAR_COLLECTIONS } from "./gearCollections";

interface InventoryItemWithType {
  ItemType?: unknown;
  ItemCount?: unknown;
  Count?: unknown;
}

const DEFAULT_OWNED_COUNT = 1;

/** Stacked slices carry a count; built gear is one row per copy. */
const STACKED_COLLECTIONS = [
  "MiscItems",
  "Recipes",
  "Consumables",
  "ShipDecorations",
  "LevelKeys",
  "QuestKeys",
  "FusionTreasures",
  "RawUpgrades",
  "Upgrades",
  "Arcanes",
] as const;

const NON_STACKED_COLLECTIONS = [
  "WeaponSkins",
  "Ships",
  "Drones",
  "CrewShipWeapons",
  "CrewShipWeaponSkins",
  "DrifterMelee",
] as const;

function entryItemType(entry: unknown): string {
  if (!entry || typeof entry !== "object") return "";
  const value = (entry as InventoryItemWithType).ItemType;
  return typeof value === "string" ? value : "";
}

function addOwned(owned: Map<string, number>, itemType: string, count: number): void {
  owned.set(itemType, (owned.get(itemType) || 0) + count);
}

/** Owned copies per uniqueName. Pass an inventory that already went through
 *  withoutFoundryPending, so Recipes excludes blueprints the foundry spent. */
export function aggregateComponentOwnership(inventory: unknown): Map<string, number> {
  const owned = new Map<string, number>();
  const slices = (inventory ?? {}) as Record<string, unknown>;

  for (const key of STACKED_COLLECTIONS) {
    const slice = slices[key];
    if (!Array.isArray(slice)) continue;
    for (const entry of slice) {
      const itemType = entryItemType(entry);
      if (!itemType) continue;
      const item = entry as InventoryItemWithType;
      const raw = item.ItemCount ?? item.Count;
      const count = typeof raw === "number" && Number.isFinite(raw) ? raw : DEFAULT_OWNED_COUNT;
      if (count <= 0) continue;
      addOwned(owned, itemType, count);
    }
  }

  // Built gear and cosmetics are one row per copy; an ItemCount here is not a stack.
  for (const key of [...BUILT_GEAR_COLLECTIONS, ...NON_STACKED_COLLECTIONS]) {
    const slice = slices[key];
    if (!Array.isArray(slice)) continue;
    for (const entry of slice) {
      const itemType = entryItemType(entry);
      if (itemType) addOwned(owned, itemType, 1);
    }
  }

  return owned;
}
