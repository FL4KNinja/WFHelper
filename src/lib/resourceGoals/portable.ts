import {
  isBuiltinConfigId,
  normalizeConfigs,
  type GoalBase,
  type PrerequisiteMode,
  type ResourceAdjustment,
  type ResourceGoalConfig,
} from "./configs.js";
import type { ClanTier } from "./dojoScaling.js";
import type { FarmSpot } from "./farmSpots.js";
import type { DemandContribution } from "./requirements.js";
import type { CatalogIndex } from "./taxonomy.js";

export const RESOURCE_GOALS_MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const CONFIGS_KIND = "wfhelper-resource-goals-configs";
const TABLE_KIND = "wfhelper-resource-goals-table";
const MAX_NAME_LENGTH = 60;

type ImportErrorReason = "tooLarge" | "invalidJson" | "unsupportedFormat" | "empty";

type ImportConfigsResult =
  | {
      ok: true;
      configs: ResourceGoalConfig[];
      unknownItemCount: number;
      migratedFromV1: boolean;
    }
  | {
      ok: false;
      reason: ImportErrorReason;
    };

interface ConfigsExportEnvelope {
  kind: typeof CONFIGS_KIND;
  version: 2;
  exportedAt: string;
  appVersion?: string;
  configs: ResourceGoalConfig[];
}

interface ResourceTableExportRowInput {
  uniqueName: string;
  name: string;
  stillToFarm: number;
  target: number;
  buildsNeed: number;
  viaCrafting: number;
  owned: number;
  adjustment: ResourceAdjustment | null;
  usedBy: readonly DemandContribution[];
  farmSpots: readonly FarmSpot[];
}

interface ResourceTableExportInput {
  configName: string;
  base: GoalBase;
  clanTier: ClanTier;
  prerequisiteWeapons: PrerequisiteMode;
  multiplier: number;
  creditsNeeded: number;
  creditsOwned: number;
  rows: readonly ResourceTableExportRowInput[];
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function cloneConfig(config: Readonly<ResourceGoalConfig>): ResourceGoalConfig {
  return {
    id: config.id,
    name: config.name,
    base: config.base,
    enabledSubtabs: [...config.enabledSubtabs],
    presetFilters: { ...config.presetFilters },
    prerequisiteWeapons: config.prerequisiteWeapons,
    keepWeaponIds: [...config.keepWeaponIds],
    clanTier: config.clanTier,
    excludedItemIds: [...config.excludedItemIds],
    completedDojoIds: [...config.completedDojoIds],
    items: config.items.map((item) => ({ ...item })),
    multiplier: config.multiplier,
    adjustments: Object.fromEntries(
      Object.entries(config.adjustments).map(([key, value]) => [key, { ...value }]),
    ),
  };
}

function freshGoalId(seed: number): string {
  return `goal-${Date.now().toString(36)}-${seed.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function uniqueConfigName(base: string, takenLower: Set<string>): string {
  const cleaned = base.trim().slice(0, MAX_NAME_LENGTH) || "Imported";
  if (!takenLower.has(cleaned.toLowerCase())) {
    takenLower.add(cleaned.toLowerCase());
    return cleaned;
  }
  for (let n = 2; n < 1000; n++) {
    const suffix = ` (${n})`;
    const candidate = `${cleaned.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`;
    if (!takenLower.has(candidate.toLowerCase())) {
      takenLower.add(candidate.toLowerCase());
      return candidate;
    }
  }
  const fallback = `${cleaned.slice(0, MAX_NAME_LENGTH - 6)} (${Date.now().toString(36).slice(-4)})`;
  takenLower.add(fallback.toLowerCase());
  return fallback;
}

/** Exports one or more Resource Goal configs into a versioned JSON envelope. */
export function exportConfigsJson(
  configs: readonly Readonly<ResourceGoalConfig>[],
  appVersion?: string,
): string {
  const payload: ConfigsExportEnvelope = {
    kind: CONFIGS_KIND,
    version: 2,
    exportedAt: new Date().toISOString(),
    ...(appVersion ? { appVersion } : {}),
    configs: configs.map(cloneConfig),
  };
  return JSON.stringify(payload, null, 2);
}

/** Validates, migrates (v1->v2), and deduplicates an imported configs bundle. */
export function importConfigsJson(
  text: unknown,
  existingNames: ReadonlySet<string>,
  catalog?: CatalogIndex | null,
): ImportConfigsResult {
  if (typeof text !== "string") return { ok: false, reason: "invalidJson" };
  if (utf8ByteLength(text) > RESOURCE_GOALS_MAX_IMPORT_BYTES) {
    return { ok: false, reason: "tooLarge" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalidJson" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "unsupportedFormat" };
  }
  const envelope = parsed as Record<string, unknown>;
  if (envelope.kind !== CONFIGS_KIND) return { ok: false, reason: "unsupportedFormat" };
  if (envelope.version !== 1 && envelope.version !== 2) {
    return { ok: false, reason: "unsupportedFormat" };
  }
  if (!Array.isArray(envelope.configs)) return { ok: false, reason: "unsupportedFormat" };

  const migratedFromV1 = envelope.version === 1;
  const seenIds = new Set<string>();
  const prepared = envelope.configs.map((entry, idx) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
    const raw = entry as Record<string, unknown>;
    const rawId = typeof raw.id === "string" ? raw.id.trim() : "";
    const id = !rawId || isBuiltinConfigId(rawId) || seenIds.has(rawId) ? freshGoalId(idx) : rawId;
    seenIds.add(id);
    return { ...raw, id };
  });

  const normalized = normalizeConfigs(prepared);
  if (normalized.length === 0) return { ok: false, reason: "empty" };

  const takenLower = new Set<string>();
  for (const name of existingNames) takenLower.add(name.trim().toLowerCase());

  const configs = normalized.map((cfg) => ({
    ...cfg,
    name: uniqueConfigName(cfg.name, takenLower),
  }));

  let unknownItemCount = 0;
  if (catalog) {
    const unknown = new Set<string>();
    for (const cfg of configs) {
      for (const pick of cfg.items) {
        if (!catalog.byId.has(pick.uniqueName) && !catalog.byResultType.has(pick.uniqueName)) {
          unknown.add(pick.uniqueName);
        }
      }
    }
    unknownItemCount = unknown.size;
  }

  return { ok: true, configs, unknownItemCount, migratedFromV1 };
}

/** Export-only snapshot of the computed resource table and summary metrics. */
export function exportResourceTableJson(input: ResourceTableExportInput): string {
  const readyCount = input.rows.filter((row) => row.stillToFarm <= 0).length;
  const remainingCount = input.rows.length - readyCount;
  const creditsRemaining = Math.max(0, input.creditsNeeded - input.creditsOwned);

  const payload = {
    kind: TABLE_KIND,
    version: 1 as const,
    exportedAt: new Date().toISOString(),
    metadata: {
      configName: input.configName,
      base: input.base,
      clanTier: input.clanTier,
      prerequisiteWeapons: input.prerequisiteWeapons,
      multiplier: input.multiplier,
    },
    summary: {
      totalResources: input.rows.length,
      readyCount,
      remainingCount,
      creditsNeeded: input.creditsNeeded,
      creditsOwned: input.creditsOwned,
      creditsRemaining,
    },
    rows: input.rows.map((row) => ({
      uniqueName: row.uniqueName,
      name: row.name,
      stillToFarm: row.stillToFarm,
      target: row.target,
      buildsNeed: row.buildsNeed,
      viaCrafting: row.viaCrafting,
      owned: row.owned,
      coveragePct:
        row.target <= 0 ? 100 : Math.min(100, Math.round((row.owned / row.target) * 1000) / 10),
      adjustment: row.adjustment ? { ...row.adjustment } : null,
      usedBy: row.usedBy.map((src) => ({
        name: src.sourceName,
        amount: src.amount,
        sourceKind: src.sourceKind,
      })),
      farmSpots: row.farmSpots.map((spot) => `${spot.place} - ${spot.method}`),
    })),
  };

  return JSON.stringify(payload, null, 2);
}
