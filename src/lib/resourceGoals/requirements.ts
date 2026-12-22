import { componentUniqueNameAliases } from "../../../config/shared/componentNames.js";
import { blueprintKeysOf, isRecipePartPath } from "../craftingTree.js";
import type { ItemDbEntry, RecipeData } from "../../types/inventory.js";

/** One thing to build, and how many copies. */
export interface BuildTarget {
  uniqueName: string;
  count: number;
}

/** Raw resource demand from building the targets. */
export interface RequirementRow {
  uniqueName: string;
  /** Total the builds consume, refined crafts included. */
  needed: number;
  /** Part of `needed` that only exists to feed refined crafts. */
  viaCrafting: number;
  owned: number;
  missing: number;
}

/** A refined resource (alloy, cut gem, Fieldron, Forma...) the builds need crafted. */
interface RefinedCraftRow {
  uniqueName: string;
  needed: number;
  owned: number;
  /** Foundry runs still to start; each run yields `perCraft` units. */
  crafts: number;
  perCraft: number;
}

/** A part or piece of gear the builds need that no recipe makes. */
interface PartToAcquireRow {
  uniqueName: string;
  missing: number;
}

interface RequirementResult {
  resources: RequirementRow[];
  refined: RefinedCraftRow[];
  parts: PartToAcquireRow[];
  /** Foundry credits for every build, part and refined craft still to run. */
  credits: number;
  /** Targets the item database has no recipe for (most companions, some quest gear). */
  skipped: string[];
  /** Targets actually costed. */
  costed: number;
}

// Basic resources whose export recipe refines a different resource family into
// them. Nobody farms Orokin Cells by crafting them, so they stay as themselves.
const KEPT_RESOURCE_PATHS = [
  /\/Types\/Items\/MiscItems\//i,
  /\/Types\/Items\/RailjackMiscItems\//i,
];
const ALWAYS_EXPANDED = new Set(["/Lotus/Types/Items/MiscItems/Forma"]);

// Gear a build consumes whole (Twin Kohmak eats two Kohmaks) is spent from
// owned copies first, like a component.
const GEAR_PATHS = [
  /^\/Lotus\/Weapons\//i,
  /^\/Lotus\/Powersuits\//i,
  /^\/Lotus\/Types\/Sentinels\//i,
];

/** True for a resource the planner lists as itself even though a recipe makes it. */
export function isKeptResource(uniqueName: string): boolean {
  if (ALWAYS_EXPANDED.has(uniqueName)) return false;
  return KEPT_RESOURCE_PATHS.some((path) => path.test(uniqueName));
}

function isGearOrPart(uniqueName: string): boolean {
  return isRecipePartPath(uniqueName) || GEAR_PATHS.some((path) => path.test(uniqueName));
}

const MAX_DEPTH = 6;

function runsFor(units: number, recipe: RecipeData): number {
  return Math.ceil(units / Math.max(1, recipe.num || 1));
}

interface Engine {
  itemDb: Record<string, ItemDbEntry>;
  /** Owned copies still unspent; parts and gear draw it down as builds claim them. */
  budget: Map<string, number>;
  direct: Map<string, number>;
  refinedDemand: Map<string, number>;
  /** Parts and gear with no recipe of their own: relic, drop or vendor only. */
  partsToAcquire: Map<string, number>;
  credits: number;
}

function addTo(map: Map<string, number>, key: string, amount: number): void {
  if (amount <= 0) return;
  map.set(key, (map.get(key) ?? 0) + amount);
}

/** Built copies of a part or gear item; a held blueprint is not a built part. */
function builtAliases(uniqueName: string, itemDb: Record<string, ItemDbEntry>): string[] {
  const blueprints = blueprintKeysOf({ uniqueName, count: 1 }, itemDb);
  return componentUniqueNameAliases(uniqueName).filter((alias) => !blueprints.has(alias));
}

function takeBuilt(engine: Engine, uniqueName: string, wanted: number): number {
  let remaining = wanted;
  for (const alias of builtAliases(uniqueName, engine.itemDb)) {
    if (remaining <= 0) break;
    const have = engine.budget.get(alias) ?? 0;
    const used = Math.min(have, remaining);
    if (used > 0) {
      engine.budget.set(alias, have - used);
      remaining -= used;
    }
  }
  return wanted - remaining;
}

function addIngredient(engine: Engine, uniqueName: string, units: number, depth: number): void {
  const recipe = engine.itemDb[uniqueName]?.recipe;
  if (isGearOrPart(uniqueName)) {
    const missing = units - takeBuilt(engine, uniqueName, units);
    if (missing <= 0) return;
    if (recipe && depth < MAX_DEPTH) buildUnits(engine, uniqueName, recipe, missing, depth + 1);
    else addTo(engine.partsToAcquire, uniqueName, missing);
    return;
  }
  if (recipe && !isKeptResource(uniqueName)) addTo(engine.refinedDemand, uniqueName, units);
  else addTo(engine.direct, uniqueName, units);
}

function buildUnits(
  engine: Engine,
  uniqueName: string,
  recipe: RecipeData,
  units: number,
  depth: number,
): void {
  const runs = runsFor(units, recipe);
  engine.credits += (recipe.buildPrice || 0) * runs;
  for (const ingredient of recipe.ingredients) {
    // The item's own blueprint sits on the recipe, not in the ingredient list.
    if (ingredient.uniqueName === uniqueName) continue;
    addIngredient(engine, ingredient.uniqueName, ingredient.count * runs, depth);
  }
}

/** Craft refined resources from the pooled shortfall, so one alloy craft of 20
 *  serves every build that needs a few, then repeat until nothing new appears. */
function settleRefined(engine: Engine, ownership: ReadonlyMap<string, number>): RefinedCraftRow[] {
  const runsDone = new Map<string, number>();
  for (let pass = 0; pass < 32; pass++) {
    let changed = false;
    for (const [uniqueName, demand] of [...engine.refinedDemand]) {
      const recipe = engine.itemDb[uniqueName]?.recipe;
      if (!recipe) continue;
      const shortfall = Math.max(0, demand - (ownership.get(uniqueName) ?? 0));
      const runs = runsFor(shortfall, recipe);
      const already = runsDone.get(uniqueName) ?? 0;
      if (runs <= already) continue;
      const extra = runs - already;
      runsDone.set(uniqueName, runs);
      engine.credits += (recipe.buildPrice || 0) * extra;
      for (const ingredient of recipe.ingredients) {
        const units = ingredient.count * extra;
        const target = engine.itemDb[ingredient.uniqueName];
        if (target?.recipe && !isKeptResource(ingredient.uniqueName)) {
          addTo(engine.refinedDemand, ingredient.uniqueName, units);
        } else {
          addTo(engine.direct, ingredient.uniqueName, units);
        }
      }
      changed = true;
    }
    if (!changed) break;
  }
  return [...engine.refinedDemand].map(([uniqueName, needed]) => ({
    uniqueName,
    needed,
    owned: ownership.get(uniqueName) ?? 0,
    crafts: runsDone.get(uniqueName) ?? 0,
    perCraft: Math.max(1, engine.itemDb[uniqueName]?.recipe?.num || 1),
  }));
}

/** Resources, refined crafts and credits to build every target from what is owned. */
export function computeRequirements(
  targets: readonly BuildTarget[],
  itemDb: Record<string, ItemDbEntry>,
  ownership: ReadonlyMap<string, number>,
): RequirementResult {
  const engine: Engine = {
    itemDb,
    budget: new Map(ownership),
    direct: new Map(),
    refinedDemand: new Map(),
    partsToAcquire: new Map(),
    credits: 0,
  };
  const skipped: string[] = [];
  let costed = 0;
  for (const target of targets) {
    if (target.count <= 0) continue;
    const recipe = itemDb[target.uniqueName]?.recipe;
    if (!recipe) {
      skipped.push(target.uniqueName);
      continue;
    }
    costed += 1;
    buildUnits(engine, target.uniqueName, recipe, target.count, 0);
  }
  const directBeforeCrafting = new Map(engine.direct);
  const refined = settleRefined(engine, ownership);

  const resources = [...engine.direct].map(([uniqueName, needed]) => {
    const owned = ownership.get(uniqueName) ?? 0;
    return {
      uniqueName,
      needed,
      viaCrafting: needed - (directBeforeCrafting.get(uniqueName) ?? 0),
      owned,
      missing: Math.max(0, needed - owned),
    };
  });
  resources.sort((a, b) => b.missing - a.missing || b.needed - a.needed);
  refined.sort((a, b) => b.crafts - a.crafts || b.needed - a.needed);
  const parts = [...engine.partsToAcquire].map(([uniqueName, missing]) => ({
    uniqueName,
    missing,
  }));
  parts.sort((a, b) => b.missing - a.missing);
  return { resources, refined, parts, credits: engine.credits, skipped, costed };
}
