import { get, writable, type Readable, type Writable } from "svelte/store";

import { readStorage, readStoredJson, writeStorage } from "../lib/persistence.js";
import {
  DEFAULT_CONFIG,
  DEFAULT_CONFIG_ID,
  MAX_CONFIGS,
  normalizeConfigs,
  type ResourceAdjustment,
  type ResourceGoalConfig,
} from "../lib/resourceGoals/configs.js";

const CONFIGS_KEY = "resourceGoals.configs";

const configsStore = writable<ResourceGoalConfig[]>(
  readStoredJson(CONFIGS_KEY, normalizeConfigs, () => []),
);

/** Saved tracking configs; the built-in "craft everything" goal is not in this list. */
export const resourceGoalConfigs: Readable<ResourceGoalConfig[]> = {
  subscribe: configsStore.subscribe,
};

/** Id of the config the view shows; falls back to the built-in goal. */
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
  return configs.find((config) => config.id === id) ?? DEFAULT_CONFIG;
}

function newId(): string {
  return `goal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Copies a config (the built-in one included) under a new name and selects it. */
export function saveConfigAs(source: Readonly<ResourceGoalConfig>, name: string): string | null {
  const trimmed = name.trim();
  const configs = get(configsStore);
  if (!trimmed || configs.length >= MAX_CONFIGS) return null;
  const copy: ResourceGoalConfig = {
    id: newId(),
    name: trimmed,
    base: source.base,
    items: source.items.map((item) => ({ ...item })),
    multiplier: source.multiplier,
    adjustments: { ...source.adjustments },
  };
  persist([...configs, copy]);
  activeGoalConfigId.set(copy.id);
  return copy.id;
}

/** Edits a saved config; the built-in goal is read-only. */
export function updateConfig(
  id: string,
  change: (config: ResourceGoalConfig) => ResourceGoalConfig,
): void {
  if (id === DEFAULT_CONFIG_ID) return;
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

export function deleteConfig(id: string): void {
  if (id === DEFAULT_CONFIG_ID) return;
  persist(get(configsStore).filter((config) => config.id !== id));
  if (get(activeGoalConfigId) === id) activeGoalConfigId.set(DEFAULT_CONFIG_ID);
}
