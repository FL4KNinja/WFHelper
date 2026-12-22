import type { BuildTarget, RequirementRow } from "./requirements.js";

/** How a config moves one resource's target away from what the builds need. */
export type AdjustmentMode = "multiply" | "add" | "target";

export interface ResourceAdjustment {
  mode: AdjustmentMode;
  value: number;
}

/** "everything" builds every unmastered item; "items" builds only the picked ones. */
export type GoalBase = "everything" | "items";

export interface ResourceGoalConfig {
  id: string;
  name: string;
  base: GoalBase;
  /** Picked items: the whole goal for "items", extra copies on top for "everything". */
  items: BuildTarget[];
  /** Applied to every resource that has no adjustment of its own. */
  multiplier: number;
  adjustments: Record<string, ResourceAdjustment>;
}

/** The built-in goal. It cannot be edited; saving a change creates a new config. */
export const DEFAULT_CONFIG_ID = "everything";

export const DEFAULT_CONFIG: Readonly<ResourceGoalConfig> = Object.freeze({
  id: DEFAULT_CONFIG_ID,
  name: "",
  base: "everything",
  items: [],
  multiplier: 1,
  adjustments: {},
});

export const MAX_CONFIGS = 30;
const MAX_NAME_LENGTH = 60;
const MAX_ITEMS = 500;
const MAX_MULTIPLIER = 100;
const MAX_AMOUNT = 1_000_000_000;
const MODES: readonly AdjustmentMode[] = ["multiply", "add", "target"];

/** Mastery rows as the targets need them; extra fields are ignored. */
interface MasteryRow {
  uniqueName?: string;
  internalName?: string;
  status?: string;
  currentlyOwned?: boolean;
}

/** Every item still to master that is not owned and not already in the foundry. */
export function everythingTargets(
  masteryItems: readonly MasteryRow[],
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
  config: ResourceGoalConfig,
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

function normalizeConfig(raw: unknown): ResourceGoalConfig | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const id = typeof source.id === "string" ? source.id.trim() : "";
  const name = typeof source.name === "string" ? source.name.trim().slice(0, MAX_NAME_LENGTH) : "";
  if (!id || id === DEFAULT_CONFIG_ID || !name) return null;
  const base: GoalBase = source.base === "items" ? "items" : "everything";

  const items: BuildTarget[] = [];
  if (Array.isArray(source.items)) {
    for (const item of source.items.slice(0, MAX_ITEMS)) {
      if (!item || typeof item !== "object") continue;
      const { uniqueName, count } = item as { uniqueName?: unknown; count?: unknown };
      const checked = finiteIn(count, 1, 999);
      if (typeof uniqueName === "string" && uniqueName.startsWith("/") && checked !== null) {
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
