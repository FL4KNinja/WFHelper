import { CLAN_TIERS, type ClanTier } from "./dojoScaling.js";
import type { BuildTarget, RequirementRow } from "./requirements.js";
import {
  ALL_SUBTAB_IDS,
  DOJO_SOLO_SUBTABS,
  ESSENTIAL_DOJO_ROOM_BASES,
  MASTERY_SUBTABS,
  ONE_TIME_SUBTABS,
  type CatalogIndex,
  type CatalogItem,
  type SubtabId,
} from "./taxonomy.js";

/** How a config moves one resource's target away from what the builds need. */
export type AdjustmentMode = "multiply" | "add" | "target";

export interface ResourceAdjustment {
  mode: AdjustmentMode;
  value: number;
}

/** Preset base for a config. "items" starts blank and uses only picked/enabled items. */
export type GoalBase = "everything" | "one-time" | "dojo-solo" | "items";

export type PrerequisiteMode = "consume" | "keep";

export interface PresetFilters {
  includeVaultedPrimes: boolean;
  includeLoginEventMr: boolean;
}

export interface ResourceGoalConfig {
  id: string;
  name: string;
  base: GoalBase;
  enabledSubtabs: SubtabId[];
  presetFilters: PresetFilters;
  /** "consume" uses mastered+owned copies as ingredients; "keep" reserves one copy. */
  prerequisiteWeapons: PrerequisiteMode;
  /** Weapon uniqueNames pinned to keep 1 copy even when prerequisiteWeapons is "consume". */
  keepWeaponIds: string[];
  clanTier: ClanTier;
  /** Catalog IDs (or resultTypes) hidden from preset expansion for this config. */
  excludedItemIds: string[];
  /** Dojo catalog IDs already researched/built locally in the user's clan. */
  completedDojoIds: string[];
  /** Manual picks: full target list for "items", extra crafts on top for presets. */
  items: BuildTarget[];
  /** Applied to every resource that has no adjustment of its own. */
  multiplier: number;
  adjustments: Record<string, ResourceAdjustment>;
}

export const DEFAULT_CONFIG_ID = "everything";
export const ONE_TIME_CONFIG_ID = "one-time";
export const DOJO_SOLO_CONFIG_ID = "dojo-solo";

export const DEFAULT_PRESET_FILTERS: Readonly<PresetFilters> = Object.freeze({
  includeVaultedPrimes: true,
  includeLoginEventMr: true,
});

export const DEFAULT_CONFIG: Readonly<ResourceGoalConfig> = Object.freeze({
  id: DEFAULT_CONFIG_ID,
  name: "",
  base: "everything",
  enabledSubtabs: [...MASTERY_SUBTABS],
  presetFilters: { ...DEFAULT_PRESET_FILTERS },
  prerequisiteWeapons: "consume",
  keepWeaponIds: [],
  clanTier: "ghost",
  excludedItemIds: [],
  completedDojoIds: [],
  items: [],
  multiplier: 1,
  adjustments: {},
});

export const ONE_TIME_CONFIG: Readonly<ResourceGoalConfig> = Object.freeze({
  id: ONE_TIME_CONFIG_ID,
  name: "",
  base: "one-time",
  enabledSubtabs: [...ONE_TIME_SUBTABS],
  presetFilters: { ...DEFAULT_PRESET_FILTERS },
  prerequisiteWeapons: "consume",
  keepWeaponIds: [],
  clanTier: "ghost",
  excludedItemIds: [],
  completedDojoIds: [],
  items: [],
  multiplier: 1,
  adjustments: {},
});

export const DOJO_SOLO_CONFIG: Readonly<ResourceGoalConfig> = Object.freeze({
  id: DOJO_SOLO_CONFIG_ID,
  name: "",
  base: "dojo-solo",
  enabledSubtabs: [...DOJO_SOLO_SUBTABS],
  presetFilters: { ...DEFAULT_PRESET_FILTERS },
  prerequisiteWeapons: "consume",
  keepWeaponIds: [],
  clanTier: "ghost",
  excludedItemIds: [],
  completedDojoIds: [],
  items: [],
  multiplier: 1,
  adjustments: {},
});

export const BUILTIN_PRESETS: readonly Readonly<ResourceGoalConfig>[] = [
  DEFAULT_CONFIG,
  ONE_TIME_CONFIG,
  DOJO_SOLO_CONFIG,
];

const BUILTIN_IDS = new Set<string>(BUILTIN_PRESETS.map((p) => p.id));

export function isBuiltinConfigId(id: string): boolean {
  return BUILTIN_IDS.has(id);
}

export const MAX_CONFIGS = 30;
const MAX_NAME_LENGTH = 60;
const MAX_ITEMS = 2000;
const MAX_STRING_LIST = 4000;
const MAX_MULTIPLIER = 100;
const MAX_AMOUNT = 1_000_000_000;
const MODES: readonly AdjustmentMode[] = ["multiply", "add", "target"];
const BASES: readonly GoalBase[] = ["everything", "one-time", "dojo-solo", "items"];
const SUBTAB_SET = new Set<string>(ALL_SUBTAB_IDS);

/** Mastery rows as the targets need them; extra fields are ignored. */
export interface MasteryRowLike {
  uniqueName?: string;
  internalName?: string;
  status?: string;
  currentlyOwned?: boolean;
}

/** Every item still to master that is not owned and not already in the foundry. */
export function everythingTargets(
  masteryItems: readonly MasteryRowLike[],
  inFoundry: ReadonlySet<string>,
): BuildTarget[] {
  const targets: BuildTarget[] = [];
  const seen = new Set<string>();
  for (const item of masteryItems) {
    const uniqueName = item.uniqueName || item.internalName;
    if (!uniqueName || seen.has(uniqueName)) continue;
    seen.add(uniqueName);
    if (item.status === "mastered" || item.currentlyOwned === true) continue;
    if (inFoundry.has(uniqueName)) continue;
    targets.push({ uniqueName, count: 1 });
  }
  return targets;
}

/** The builds a config asks for, before any resource adjustment. */
export function configTargets(
  config: ResourceGoalConfig,
  everything: readonly BuildTarget[],
): BuildTarget[] {
  const counts = new Map<string, number>();
  if (config.base === "everything") {
    for (const target of everything) counts.set(target.uniqueName, target.count);
  }
  for (const item of config.items) {
    counts.set(item.uniqueName, (counts.get(item.uniqueName) ?? 0) + item.count);
  }
  return [...counts].map(([uniqueName, count]) => ({ uniqueName, count }));
}

function defaultSubtabsForBase(base: GoalBase): SubtabId[] {
  if (base === "everything") return [...MASTERY_SUBTABS];
  if (base === "one-time") return [...ONE_TIME_SUBTABS];
  if (base === "dojo-solo") return [...DOJO_SOLO_SUBTABS];
  return [];
}

function isCatalogItemDone(
  item: CatalogItem,
  masteryByUn: ReadonlyMap<string, MasteryRowLike>,
  ownership: ReadonlyMap<string, number>,
  pendingOutputs: ReadonlyMap<string, number>,
  inFoundry: ReadonlySet<string>,
  completedDojo: ReadonlySet<string>,
): boolean {
  if (item.source === "dojo") {
    return completedDojo.has(item.id);
  }
  const rt = item.resultType;
  if (!rt) return false;
  if (inFoundry.has(rt) || (pendingOutputs.get(rt) ?? 0) > 0) return true;
  if (item.domain === "mastery") {
    const m = masteryByUn.get(rt);
    if (m && (m.status === "mastered" || m.currentlyOwned === true)) return true;
    return false;
  }
  return (ownership.get(rt) ?? 0) > 0;
}

/** Resolves all BuildTargets for any v2 preset or custom config, honoring subtabs,
 *  preset filters, exclusions, completed Dojo items, and manual picks. */
export function resolveConfigTargets(
  config: Readonly<ResourceGoalConfig>,
  catalog: CatalogIndex | null,
  masteryItems: readonly MasteryRowLike[],
  ownership: ReadonlyMap<string, number>,
  pendingOutputs: ReadonlyMap<string, number>,
  inFoundry: ReadonlySet<string>,
): BuildTarget[] {
  const excluded = new Set(config.excludedItemIds);
  const completedDojo = new Set(config.completedDojoIds);
  const counts = new Map<string, number>();

  const add = (id: string, count: number, sourceKind?: BuildTarget["sourceKind"]): void => {
    if (count <= 0) return;
    counts.set(id, (counts.get(id) ?? 0) + count);
    void sourceKind;
  };

  if (config.base === "everything" && !catalog) {
    for (const t of everythingTargets(masteryItems, inFoundry)) {
      if (!excluded.has(t.uniqueName)) add(t.uniqueName, t.count);
    }
  } else if (catalog && config.enabledSubtabs.length > 0 && config.base !== "items") {
    const masteryByUn = new Map<string, MasteryRowLike>();
    for (const m of masteryItems) {
      const un = m.uniqueName || m.internalName;
      if (un && !masteryByUn.has(un)) masteryByUn.set(un, m);
    }
    const seenResultTypes = new Set<string>();
    for (const subtab of config.enabledSubtabs) {
      const list = catalog.bySubtab.get(subtab) ?? [];
      for (const item of list) {
        if (excluded.has(item.id) || (item.resultType && excluded.has(item.resultType))) continue;
        if (subtab === "1C" && !config.presetFilters.includeVaultedPrimes && item.isVaulted) {
          continue;
        }
        if (subtab === "1H" && !config.presetFilters.includeLoginEventMr) continue;
        if (subtab === "5B" && config.base === "dojo-solo") {
          const base = (item.dojoKey || "").split("/").pop() || "";
          if (!ESSENTIAL_DOJO_ROOM_BASES.has(base)) continue;
        }
        if (item.source === "foundry" && item.resultType) {
          // Pick only one recipe variant per product during preset expansion.
          if (seenResultTypes.has(item.resultType)) continue;
          seenResultTypes.add(item.resultType);
        }
        if (
          isCatalogItemDone(item, masteryByUn, ownership, pendingOutputs, inFoundry, completedDojo)
        ) {
          continue;
        }
        add(item.source === "foundry" && item.resultType ? item.resultType : item.id, 1);
      }
    }
  }

  for (const item of config.items) {
    add(item.uniqueName, item.count);
  }

  return [...counts].map(([uniqueName, count]) => ({ uniqueName, count }));
}

export interface GoalRow {
  uniqueName: string;
  /** What the builds consume. */
  needed: number;
  viaCrafting: number;
  /** What the config asks to hold: `needed` after its multiplier or adjustment. */
  target: number;
  owned: number;
  missing: number;
  adjustment: ResourceAdjustment | null;
}

export function applyAdjustment(
  needed: number,
  adjustment: ResourceAdjustment | null,
  multiplier: number,
): number {
  if (!adjustment) return Math.round(needed * multiplier);
  if (adjustment.mode === "multiply") return Math.round(needed * adjustment.value);
  if (adjustment.mode === "add") return needed + adjustment.value;
  return adjustment.value;
}

/** Goal rows for a config. A resource the builds never touch still gets a row
 *  when the config sets a target or flat amount for it. */
export function goalRows(
  config: Readonly<ResourceGoalConfig>,
  requirements: readonly RequirementRow[],
  ownership: ReadonlyMap<string, number>,
): GoalRow[] {
  const rows: GoalRow[] = [];
  const covered = new Set<string>();
  for (const row of requirements) {
    covered.add(row.uniqueName);
    const adjustment = config.adjustments[row.uniqueName] ?? null;
    const target = Math.max(0, applyAdjustment(row.needed, adjustment, config.multiplier));
    rows.push({
      uniqueName: row.uniqueName,
      needed: row.needed,
      viaCrafting: row.viaCrafting,
      target,
      owned: row.owned,
      missing: Math.max(0, target - row.owned),
      adjustment,
    });
  }
  for (const [uniqueName, adjustment] of Object.entries(config.adjustments)) {
    if (covered.has(uniqueName) || adjustment.mode === "multiply") continue;
    const target = Math.max(0, applyAdjustment(0, adjustment, config.multiplier));
    const owned = ownership.get(uniqueName) ?? 0;
    rows.push({
      uniqueName,
      needed: 0,
      viaCrafting: 0,
      target,
      owned,
      missing: Math.max(0, target - owned),
      adjustment,
    });
  }
  rows.sort((a, b) => b.missing - a.missing || b.target - a.target);
  return rows;
}

function finiteIn(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

function normalizeAdjustment(raw: unknown): ResourceAdjustment | null {
  if (!raw || typeof raw !== "object") return null;
  const { mode, value } = raw as { mode?: unknown; value?: unknown };
  if (typeof mode !== "string" || !MODES.includes(mode as AdjustmentMode)) return null;
  const limit = mode === "multiply" ? MAX_MULTIPLIER : MAX_AMOUNT;
  const checked = finiteIn(value, 0, limit);
  if (checked === null) return null;
  return {
    mode: mode as AdjustmentMode,
    value: mode === "multiply" ? checked : Math.round(checked),
  };
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw.slice(0, MAX_STRING_LIST)) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function isValidTargetId(id: string): boolean {
  return id.startsWith("/") || id.startsWith("dojo:");
}

function normalizeConfig(raw: unknown): ResourceGoalConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const id = typeof source.id === "string" ? source.id.trim() : "";
  const name = typeof source.name === "string" ? source.name.trim().slice(0, MAX_NAME_LENGTH) : "";
  if (!id || isBuiltinConfigId(id) || !name) return null;

  const base: GoalBase =
    typeof source.base === "string" && BASES.includes(source.base as GoalBase)
      ? (source.base as GoalBase)
      : "everything";

  const enabledSubtabs: SubtabId[] = Array.isArray(source.enabledSubtabs)
    ? source.enabledSubtabs.filter(
        (s): s is SubtabId => typeof s === "string" && SUBTAB_SET.has(s),
      )
    : defaultSubtabsForBase(base);

  const rawFilters = (source.presetFilters ?? {}) as Record<string, unknown>;
  const presetFilters: PresetFilters = {
    includeVaultedPrimes:
      typeof rawFilters.includeVaultedPrimes === "boolean" ? rawFilters.includeVaultedPrimes : true,
    includeLoginEventMr:
      typeof rawFilters.includeLoginEventMr === "boolean" ? rawFilters.includeLoginEventMr : true,
  };

  const prerequisiteWeapons: PrerequisiteMode =
    source.prerequisiteWeapons === "keep" ? "keep" : "consume";

  const clanTier: ClanTier =
    typeof source.clanTier === "string" && CLAN_TIERS.includes(source.clanTier as ClanTier)
      ? (source.clanTier as ClanTier)
      : "ghost";

  const items: BuildTarget[] = [];
  if (Array.isArray(source.items)) {
    for (const item of source.items.slice(0, MAX_ITEMS)) {
      if (!item || typeof item !== "object") continue;
      const { uniqueName, count } = item as { uniqueName?: unknown; count?: unknown };
      const checked = finiteIn(count, 1, 999);
      if (typeof uniqueName === "string" && isValidTargetId(uniqueName) && checked !== null) {
        items.push({ uniqueName, count: Math.round(checked) });
      }
    }
  }

  const adjustments: Record<string, ResourceAdjustment> = {};
  if (source.adjustments && typeof source.adjustments === "object") {
    for (const [key, value] of Object.entries(source.adjustments as Record<string, unknown>)) {
      const adjustment = normalizeAdjustment(value);
      if (key.startsWith("/") && adjustment) adjustments[key] = adjustment;
    }
  }

  return {
    id,
    name,
    base,
    enabledSubtabs: [...new Set(enabledSubtabs)],
    presetFilters,
    prerequisiteWeapons,
    keepWeaponIds: normalizeStringList(source.keepWeaponIds),
    clanTier,
    excludedItemIds: normalizeStringList(source.excludedItemIds),
    completedDojoIds: normalizeStringList(source.completedDojoIds),
    items,
    multiplier: finiteIn(source.multiplier, 0, MAX_MULTIPLIER) ?? 1,
    adjustments,
  };
}

/** Persisted configs: bad entries drop, ids stay unique, the list stays capped. */
export function normalizeConfigs(raw: unknown): ResourceGoalConfig[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: ResourceGoalConfig[] = [];
  for (const entry of raw) {
    const config = normalizeConfig(entry);
    if (!config || seen.has(config.id)) continue;
    seen.add(config.id);
    out.push(config);
    if (out.length >= MAX_CONFIGS) break;
  }
  return out;
}
