import type {
  DojoCatalogEntry,
  DojoCatalogIngredient,
} from "../../../config/shared/dojoCatalogTypes.js";

export type ClanTier = "ghost" | "shadow" | "storm" | "mountain" | "moon";

export const CLAN_TIERS: readonly ClanTier[] = [
  "ghost",
  "shadow",
  "storm",
  "mountain",
  "moon",
] as const;

export const CLAN_TIER_MULTIPLIER: Readonly<Record<ClanTier, number>> = {
  ghost: 1,
  shadow: 3,
  storm: 10,
  mountain: 30,
  moon: 100,
};

/** Personal Dry Dock builds ignore clan tier scaling. */
export function isPersonalDryDockEntry(entry: Pick<DojoCatalogEntry, "kind" | "key">): boolean {
  if (entry.kind === "fabrication") return true;
  if (entry.kind !== "research") return false;
  if (/ShipFeatureItems\/Railjack/i.test(entry.key)) return true;
  return /\/Railjack\/.*(Lavan|Vidar|Zekti)/i.test(entry.key);
}

/** ExportDojoRecipes costs are Moon-tier (100x). Divide down with floor=1. */
export function scaleDojoCost(moonRaw: number, tier: ClanTier, isPersonal: boolean): number {
  if (moonRaw <= 0 || !Number.isFinite(moonRaw)) return 0;
  if (isPersonal) return Math.round(moonRaw);
  return Math.max(1, Math.floor((moonRaw * CLAN_TIER_MULTIPLIER[tier]) / 100));
}

export function scaleDojoIngredients(
  ingredients: readonly DojoCatalogIngredient[],
  tier: ClanTier,
  isPersonal: boolean,
): DojoCatalogIngredient[] {
  return ingredients.map((ing) => ({
    uniqueName: ing.uniqueName,
    count: scaleDojoCost(ing.count, tier, isPersonal),
  }));
}
