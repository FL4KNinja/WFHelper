import { get, writable, type Readable, type Writable } from "svelte/store";

import { readStorage, readStoredJson, writeStorage } from "../lib/persistence.js";
import type { ClanTier } from "../lib/resourceGoals/dojoScaling.js";
import {
  BUILTIN_PRESETS,
  DEFAULT_CONFIG,
  DEFAULT_CONFIG_ID,
  MAX_CONFIGS,
  isBuiltinConfigId,
  normalizeConfigs,
  type PresetFilters,
  type PrerequisiteMode,
  type ResourceAdjustment,
  type ResourceGoalConfig,
} from "../lib/resourceGoals/configs.js";
import type { SubtabId } from "../lib/resourceGoals/taxonomy.js";

const CONFIGS_KEY = "resourceGoals.configs";

const configsStore = writable<ResourceGoalConfig[]>(
  readStoredJson(CONFIGS_KEY, normalizeConfigs, () => []),
);

/** Saved tracking configs; built-in presets are not stored in this list. */
export const resourceGoalConfigs: Readable<ResourceGoalConfig[]> = {
  subscribe: configsStore.subscribe,
};

const ACTIVE_KEY = "resourceGoals.active";
const activeStore = writable<string>(readStorage(ACTIVE_KEY) || DEFAULT_CONFIG_ID);

export const activeGoalConfigId: Writable<string> = {
  subscribe: activeStore.subscribe,
  set(value: string): void {
    writeStorage(ACTIVE_KEY, value);
    activeStore.set(value);
  },
  update(fn: (value: string) => string): void {
    activeGoalConfigId.set(fn(get(activeStore)));
  },
};

function persist(next: ResourceGoalConfig[]): void {
  configsStore.set(next);
  writeStorage(CONFIGS_KEY, JSON.stringify(next));
}

export function findConfig(
  configs: readonly ResourceGoalConfig[],
  id: string,
): Readonly<ResourceGoalConfig> {
  const builtin = BUILTIN_PRESETS.find((preset) => preset.id === id);
  if (builtin) return builtin;
  return configs.find((config) => config.id === id) ?? DEFAULT_CONFIG;
}

function newId(): string {
  return `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Copies a config (built-in presets included) under a new name and selects it. */
export function saveConfigAs(source: Readonly<ResourceGoalConfig>, name: string): string | null {
  const trimmed = name.trim();
  const configs = get(configsStore);
  if (!trimmed || configs.length >= MAX_CONFIGS) return null;
  const copy: ResourceGoalConfig = {
    id: newId(),
    name: trimmed,
    base: source.base,
    enabledSubtabs: [...source.enabledSubtabs],
    presetFilters: { ...source.presetFilters },
    prerequisiteWeapons: source.prerequisiteWeapons,
    keepWeaponIds: [...source.keepWeaponIds],
    clanTier: source.clanTier,
    excludedItemIds: [...source.excludedItemIds],
    completedDojoIds: [...source.completedDojoIds],
    items: source.items.map((item) => ({ ...item })),
    multiplier: source.multiplier,
    adjustments: { ...source.adjustments },
  };
  persist([...configs, copy]);
  activeGoalConfigId.set(copy.id);
  return copy.id;
}

/** Edits a saved config; built-in presets are read-only. */
export function updateConfig(
  id: string,
  change: (config: ResourceGoalConfig) => ResourceGoalConfig,
): void {
  if (isBuiltinConfigId(id)) return;
  const configs = get(configsStore);
  const next = configs.map((config) => (config.id === id ? change(config) : config));
  persist(normalizeConfigs(next));
}

export function setAdjustment(
  id: string,
  uniqueName: string,
  adjustment: ResourceAdjustment | null,
): void {
  updateConfig(id, (config) => {
    const adjustments = { ...config.adjustments };
    if (adjustment) adjustments[uniqueName] = adjustment;
    else delete adjustments[uniqueName];
    return { ...config, adjustments };
  });
}

export function setManualPick(id: string, catalogId: string, count: number): void {
  updateConfig(id, (config) => {
    const nextItems = config.items.filter((item) => item.uniqueName !== catalogId);
    if (Number.isFinite(count) && count >= 1) {
      nextItems.push({ uniqueName: catalogId, count: Math.round(count) });
    }
    return { ...config, items: nextItems };
  });
}

export function toggleSubtab(id: string, subtab: SubtabId): void {
  updateConfig(id, (config) => {
    const has = config.enabledSubtabs.includes(subtab);
    return {
      ...config,
      enabledSubtabs: has
        ? config.enabledSubtabs.filter((s) => s !== subtab)
        : [...config.enabledSubtabs, subtab],
    };
  });
}

export function toggleKeepWeapon(id: string, weaponUniqueName: string): void {
  updateConfig(id, (config) => {
    const has = config.keepWeaponIds.includes(weaponUniqueName);
    return {
      ...config,
      keepWeaponIds: has
        ? config.keepWeaponIds.filter((w) => w !== weaponUniqueName)
        : [...config.keepWeaponIds, weaponUniqueName],
    };
  });
}

export function toggleExcludeItem(id: string, itemId: string): void {
  updateConfig(id, (config) => {
    const has = config.excludedItemIds.includes(itemId);
    return {
      ...config,
      excludedItemIds: has
        ? config.excludedItemIds.filter((x) => x !== itemId)
        : [...config.excludedItemIds, itemId],
    };
  });
}

export function toggleDojoCompleted(id: string, dojoCatalogId: string): void {
  updateConfig(id, (config) => {
    const has = config.completedDojoIds.includes(dojoCatalogId);
    return {
      ...config,
      completedDojoIds: has
        ? config.completedDojoIds.filter((x) => x !== dojoCatalogId)
        : [...config.completedDojoIds, dojoCatalogId],
    };
  });
}

export function setPrerequisiteMode(id: string, mode: PrerequisiteMode): void {
  updateConfig(id, (config) => ({ ...config, prerequisiteWeapons: mode }));
}

export function setClanTier(id: string, clanTier: ClanTier): void {
  updateConfig(id, (config) => ({ ...config, clanTier }));
}

export function setPresetFilters(id: string, patch: Partial<PresetFilters>): void {
  updateConfig(id, (config) => ({
    ...config,
    presetFilters: { ...config.presetFilters, ...patch },
  }));
}

export function deleteConfig(id: string): void {
  if (isBuiltinConfigId(id)) return;
  persist(get(configsStore).filter((config) => config.id !== id));
  if (get(activeGoalConfigId) === id) activeGoalConfigId.set(DEFAULT_CONFIG_ID);
}

/** Appends imported configs up to MAX_CONFIGS and selects the first added entry. */
export function importConfigs(incoming: readonly ResourceGoalConfig[]): {
  added: number;
  skippedLimit: number;
} {
  const existing = get(configsStore);
  const existingIds = new Set(existing.map((c) => c.id));
  const room = Math.max(0, MAX_CONFIGS - existing.length);
  const toAdd: ResourceGoalConfig[] = [];
  for (const cfg of incoming) {
    if (toAdd.length >= room) break;
    const id =
      !cfg.id || isBuiltinConfigId(cfg.id) || existingIds.has(cfg.id)
        ? `${newId()}-${toAdd.length}`
        : cfg.id;
    existingIds.add(id);
    toAdd.push({ ...cfg, id });
  }
  if (toAdd.length > 0) {
    persist([...existing, ...toAdd]);
    activeGoalConfigId.set(toAdd[0].id);
  }
  return { added: toAdd.length, skippedLimit: Math.max(0, incoming.length - toAdd.length) };
}
