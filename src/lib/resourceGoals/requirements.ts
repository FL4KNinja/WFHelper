import {
  componentUniqueNameAliases,
  isInfestedMechPart,
} from "../../../config/shared/componentNames.js";
import { blueprintKeysOf, isRecipePartPath } from "../craftingTree.js";
import type { ItemDbEntry, RecipeData } from "../../types/inventory.js";
import { scaleDojoCost, scaleDojoIngredients, type ClanTier } from "./dojoScaling.js";
import type { CatalogIndex } from "./taxonomy.js";

/** One thing to build, and how many Foundry crafts / copies. */
export interface BuildTarget {
  /** Product uniqueName, blueprintUniqueName, or `dojo:<kind>:<key>` catalog ID. */
  uniqueName: string;
  count: number;
  sourceKind?: "preset" | "manual" | "dojo";
}

export interface DemandContribution {
  sourceId: string;
  sourceName: string;
  sourceKind: "preset" | "manual" | "dojo";
  targetCount: number;
  amount: number;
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
  usedBy?: DemandContribution[];
}

/** A refined resource or intermediate craft pooled across all demand. */
interface RefinedCraftRow {
  uniqueName: string;
  /** Total units demanded (auto recursive + manual extra). */
  needed: number;
  autoUnits: number;
  manualUnits: number;
  owned: number;
  pending: number;
  /** Foundry runs still to start; each run yields `perCraft` units. */
  crafts: number;
  perCraft: number;
  readyToCraft: boolean;
  usedBy: DemandContribution[];
}

interface PrerequisiteWeaponRow {
  uniqueName: string;
  needed: number;
  owned: number;
  pending: number;
  mastered: boolean;
  kept: boolean;
  consumed: number;
  toCraft: number;
  usedBy: DemandContribution[];
}

/** A part or piece of gear the builds need that no recipe makes. */
interface PartToAcquireRow {
  uniqueName: string;
  missing: number;
  usedBy?: DemandContribution[];
}

export interface RequirementResult {
  resources: RequirementRow[];
  refined: RefinedCraftRow[];
  parts: PartToAcquireRow[];
  prerequisites: PrerequisiteWeaponRow[];
  /** Foundry and Dojo credits for every build, part, research, and refined craft still to run. */
  credits: number;
  /** Targets with no recipe found. */
  skipped: string[];
  /** Targets actually costed. */
  costed: number;
  /** Auto-selected intermediate demand keyed by resultType/uniqueName. */
  autoDemand: Map<string, { units: number; sources: DemandContribution[] }>;
}

interface ComputeRequirementsOptions {
  catalog?: CatalogIndex | null;
  pendingOutputs?: ReadonlyMap<string, number>;
  masteredSet?: ReadonlySet<string>;
  prerequisiteWeapons?: "consume" | "keep";
  keepWeaponIds?: ReadonlySet<string>;
  clanTier?: ClanTier;
}

// Non-auto-expanded resources: basic rare drops and Railjack resource conversions.
const KEPT_RESOURCE_EXACT = new Set([
  "/Lotus/Types/Items/MiscItems/ControlModule",
  "/Lotus/Types/Items/MiscItems/Gallium",
  "/Lotus/Types/Items/MiscItems/Morphic",
  "/Lotus/Types/Items/MiscItems/NeuralSensor",
  "/Lotus/Types/Items/MiscItems/Neurode",
  "/Lotus/Types/Items/MiscItems/OrokinCell",
  "/Lotus/Types/Items/FusionTreasures/AmberStar",
  "/Lotus/Types/Gameplay/Eidolon/Resources/SentientSecretItem",
]);

const KEPT_RESOURCE_PATHS = [/\/Types\/Items\/RailjackMiscItems\//i];

const EXPANDABLE_MISC_EXACT = new Set([
  "/Lotus/Types/Items/MiscItems/Forma",
  "/Lotus/Types/Items/MiscItems/FormaAura",
  "/Lotus/Types/Items/MiscItems/FormaStance",
  "/Lotus/Types/Items/MiscItems/FormaUmbra",
  "/Lotus/Types/Items/MiscItems/OrokinCatalyst",
  "/Lotus/Types/Items/MiscItems/OrokinReactor",
  "/Lotus/Types/Items/MiscItems/UtilityUnlocker",
  "/Lotus/Types/Items/MiscItems/WeaponUtilityUnlocker",
  "/Lotus/Types/Items/MiscItems/HeavyWeaponCatalyst",
  "/Lotus/Types/Items/MiscItems/Eventium",
  "/Lotus/Types/Items/MiscItems/FocusLensOstron",
  "/Lotus/Types/Items/MiscItems/FocusLensLua",
]);

// Gear a build consumes whole (Twin Kohmak eats two Kohmaks) draws down owned copies.
const GEAR_PATHS = [
  /^\/Lotus\/Weapons\//i,
  /^\/Lotus\/Powersuits\//i,
  /^\/Lotus\/Types\/Sentinels\//i,
];

/** True for a resource the planner lists as itself instead of auto-expanding. */
export function isKeptResource(uniqueName: string): boolean {
  if (EXPANDABLE_MISC_EXACT.has(uniqueName)) return false;
  if (KEPT_RESOURCE_EXACT.has(uniqueName)) return true;
  if (KEPT_RESOURCE_PATHS.some((path) => path.test(uniqueName))) return true;
  // Unlisted /MiscItems/ default to kept unless explicitly expandable above.
  if (/\/Types\/Items\/MiscItems\//i.test(uniqueName)) return true;
  return false;
}

function isGearPath(uniqueName: string): boolean {
  return GEAR_PATHS.some((path) => path.test(uniqueName));
}

function isGearOrPart(uniqueName: string): boolean {
  return isRecipePartPath(uniqueName) || isInfestedMechPart(uniqueName) || isGearPath(uniqueName);
}

const MAX_DEPTH = 6;

function runsFor(units: number, recipe: RecipeData): number {
  return Math.ceil(units / Math.max(1, recipe.num || 1));
}

function addTo(map: Map<string, number>, key: string, amount: number): void {
  if (amount <= 0) return;
  map.set(key, (map.get(key) ?? 0) + amount);
}

function recordContribution(
  map: Map<string, Map<string, DemandContribution>>,
  itemKey: string,
  source: Omit<DemandContribution, "amount">,
  amount: number,
): void {
  if (amount <= 0) return;
  let bySource = map.get(itemKey);
  if (!bySource) {
    bySource = new Map();
    map.set(itemKey, bySource);
  }
  const existing = bySource.get(source.sourceId);
  if (existing) existing.amount += amount;
  else bySource.set(source.sourceId, { ...source, amount });
}

function flattenContributions(
  map: Map<string, Map<string, DemandContribution>>,
  key: string,
): DemandContribution[] {
  const bucket = map.get(key);
  if (!bucket) return [];
  return [...bucket.values()].sort((a, b) => b.amount - a.amount);
}

/** Built copies of a part or gear item; a held blueprint is not a built part. */
function builtAliases(uniqueName: string, itemDb: Record<string, ItemDbEntry>): string[] {
  const blueprints = blueprintKeysOf({ uniqueName, count: 1 }, itemDb);
  return componentUniqueNameAliases(uniqueName).filter((alias) => !blueprints.has(alias));
}

interface Engine {
  itemDb: Record<string, ItemDbEntry>;
  catalog: CatalogIndex | null;
  ownership: ReadonlyMap<string, number>;
  pendingOutputs: ReadonlyMap<string, number>;
  enforceMasteredForFodder: boolean;
  masteredSet: ReadonlySet<string>;
  prerequisiteWeapons: "consume" | "keep";
  keepWeaponIds: ReadonlySet<string>;
  clanTier: ClanTier;
  /** Unspent built copies remaining for parts/gear after prior deductions. */
  budget: Map<string, number>;
  /** Pending built copies remaining for parts/gear after prior deductions. */
  pendingBudget: Map<string, number>;
  direct: Map<string, number>;
  refinedAuto: Map<string, number>;
  refinedManual: Map<string, number>;
  partsToAcquire: Map<string, number>;
  prereqStats: Map<string, PrerequisiteWeaponRow>;
  directUsedBy: Map<string, Map<string, DemandContribution>>;
  refinedUsedBy: Map<string, Map<string, DemandContribution>>;
  partsUsedBy: Map<string, Map<string, DemandContribution>>;
  prereqUsedBy: Map<string, Map<string, DemandContribution>>;
  credits: number;
}

function totalBuiltAvailable(
  engine: Engine,
  uniqueName: string,
): { owned: number; pending: number; aliases: string[] } {
  const aliases = builtAliases(uniqueName, engine.itemDb);
  let owned = 0;
  let pending = 0;
  for (const alias of aliases) {
    owned += engine.budget.get(alias) ?? 0;
    pending += engine.pendingBudget.get(alias) ?? 0;
  }
  return { owned, pending, aliases };
}

function consumeFromBudgets(engine: Engine, aliases: string[], amount: number): number {
  let remaining = amount;
  for (const alias of aliases) {
    if (remaining <= 0) break;
    const have = engine.budget.get(alias) ?? 0;
    const used = Math.min(have, remaining);
    if (used > 0) {
      engine.budget.set(alias, have - used);
      remaining -= used;
    }
  }
  for (const alias of aliases) {
    if (remaining <= 0) break;
    const pend = engine.pendingBudget.get(alias) ?? 0;
    const used = Math.min(pend, remaining);
    if (used > 0) {
      engine.pendingBudget.set(alias, pend - used);
      remaining -= used;
    }
  }
  return amount - remaining;
}

/** Strict fodder rule: masterable weapon/gear only counts as usable fodder
 *  when BOTH mastered AND owned (or building). In keep mode (or pinned Keep mine),
 *  one copy is reserved in the Arsenal before any spare can be consumed. */
function takeBuilt(
  engine: Engine,
  uniqueName: string,
  wanted: number,
): {
  used: number;
  ownedRaw: number;
  pendingRaw: number;
  mastered: boolean;
  kept: boolean;
} {
  const { owned, pending, aliases } = totalBuiltAvailable(engine, uniqueName);
  const isGear = isGearPath(uniqueName);
  const mastered = engine.masteredSet.has(uniqueName);
  const kept = engine.prerequisiteWeapons === "keep" || engine.keepWeaponIds.has(uniqueName);

  if (isGear && engine.enforceMasteredForFodder) {
    // Both mastered AND owned/building must hold before reusing a weapon as fodder.
    if (!mastered) {
      return { used: 0, ownedRaw: owned, pendingRaw: pending, mastered: false, kept };
    }
    const total = owned + pending;
    const reservable = kept ? Math.max(0, total - 1) : total;
    const used = consumeFromBudgets(engine, aliases, Math.min(wanted, reservable));
    return { used, ownedRaw: owned, pendingRaw: pending, mastered: true, kept };
  }

  // Legacy callers without masteredSet (e.g. simple unit tests) still draw down owned copies.
  const total = owned + pending;
  const reservable = isGear && kept ? Math.max(0, total - 1) : total;
  const used = consumeFromBudgets(engine, aliases, Math.min(wanted, reservable));
  return { used, ownedRaw: owned, pendingRaw: pending, mastered, kept };
}

function resolveRecipeByKey(
  engine: Engine,
  targetId: string,
): { resultKey: string; recipe: RecipeData; displayName: string; isDojo: boolean } | null {
  if (engine.catalog) {
    const cat = engine.catalog.byId.get(targetId);
    if (cat) {
      if (cat.source === "dojo") {
        const isPersonal = !cat.dojoScaled;
        const scaledIngs = scaleDojoIngredients(cat.ingredients, engine.clanTier, isPersonal);
        const scaledPrice = scaleDojoCost(cat.buildPrice, engine.clanTier, isPersonal);
        return {
          resultKey: cat.id,
          recipe: {
            buildPrice: scaledPrice,
            buildTime: cat.buildTime,
            num: 1,
            blueprintUniqueName: cat.id,
            ingredients: scaledIngs,
          },
          displayName: cat.name,
          isDojo: true,
        };
      }
      return {
        resultKey: cat.resultType || cat.id,
        recipe: {
          buildPrice: cat.buildPrice,
          buildTime: cat.buildTime,
          num: cat.perCraft,
          blueprintUniqueName: cat.id,
          ingredients: cat.ingredients,
        },
        displayName: cat.name,
        isDojo: false,
      };
    }
  }
  const direct = engine.itemDb[targetId];
  if (direct?.recipe) {
    return {
      resultKey: targetId,
      recipe: direct.recipe,
      displayName: direct.name || targetId.split("/").pop() || targetId,
      isDojo: false,
    };
  }
  if (direct?.buildsProduct) {
    const prod = engine.itemDb[direct.buildsProduct];
    const match =
      prod?.recipeVariants?.find((v) => v.blueprintUniqueName === targetId) ?? prod?.recipe;
    if (match) {
      return {
        resultKey: direct.buildsProduct,
        recipe: match,
        displayName: prod?.name || direct.name || targetId,
        isDojo: false,
      };
    }
  }
  return null;
}

function addIngredient(
  engine: Engine,
  uniqueName: string,
  units: number,
  depth: number,
  source: Omit<DemandContribution, "amount">,
  visited: Set<string>,
): void {
  const recipe = engine.itemDb[uniqueName]?.recipe;
  if (isGearOrPart(uniqueName)) {
    const take = takeBuilt(engine, uniqueName, units);
    const missing = Math.max(0, units - take.used);
    if (isGearPath(uniqueName)) {
      const prev = engine.prereqStats.get(uniqueName);
      engine.prereqStats.set(uniqueName, {
        uniqueName,
        needed: (prev?.needed ?? 0) + units,
        owned: prev ? prev.owned : take.ownedRaw,
        pending: prev ? prev.pending : take.pendingRaw,
        mastered: take.mastered,
        kept: take.kept,
        consumed: (prev?.consumed ?? 0) + take.used,
        toCraft: (prev?.toCraft ?? 0) + missing,
        usedBy: [],
      });
      recordContribution(engine.prereqUsedBy, uniqueName, source, units);
    }
    if (missing <= 0) return;
    if (recipe && depth < MAX_DEPTH && !visited.has(uniqueName)) {
      const nextVisited = new Set(visited);
      nextVisited.add(uniqueName);
      buildUnits(engine, uniqueName, recipe, missing, depth + 1, source, nextVisited);
    } else {
      addTo(engine.partsToAcquire, uniqueName, missing);
      recordContribution(engine.partsUsedBy, uniqueName, source, missing);
    }
    return;
  }
  if (recipe && !isKeptResource(uniqueName) && !visited.has(uniqueName)) {
    addTo(engine.refinedAuto, uniqueName, units);
    recordContribution(engine.refinedUsedBy, uniqueName, source, units);
  } else {
    addTo(engine.direct, uniqueName, units);
    recordContribution(engine.directUsedBy, uniqueName, source, units);
  }
}

function buildUnits(
  engine: Engine,
  uniqueName: string,
  recipe: RecipeData,
  units: number,
  depth: number,
  source: Omit<DemandContribution, "amount">,
  visited: Set<string>,
): void {
  const runs = runsFor(units, recipe);
  engine.credits += (recipe.buildPrice || 0) * runs;
  for (const ingredient of recipe.ingredients) {
    // Skip self-loops (Incarnon unlockers / blueprint refs).
    if (ingredient.uniqueName === uniqueName) {
      addTo(engine.partsToAcquire, ingredient.uniqueName, ingredient.count * runs);
      recordContribution(
        engine.partsUsedBy,
        ingredient.uniqueName,
        source,
        ingredient.count * runs,
      );
      continue;
    }
    if (/IncarnonUnlocker$/i.test(ingredient.uniqueName)) {
      const missing = Math.max(
        0,
        ingredient.count * runs - (engine.ownership.get(ingredient.uniqueName) ?? 0),
      );
      if (missing > 0) {
        addTo(engine.partsToAcquire, ingredient.uniqueName, missing);
        recordContribution(engine.partsUsedBy, ingredient.uniqueName, source, missing);
      }
      continue;
    }
    addIngredient(engine, ingredient.uniqueName, ingredient.count * runs, depth, source, visited);
  }
}

function canCraftNow(
  recipe: RecipeData,
  ownership: ReadonlyMap<string, number>,
  pendingOutputs: ReadonlyMap<string, number>,
): boolean {
  if (recipe.ingredients.length === 0) return true;
  return recipe.ingredients.every(
    (ing) =>
      (ownership.get(ing.uniqueName) ?? 0) + (pendingOutputs.get(ing.uniqueName) ?? 0) >= ing.count,
  );
}

/** Pool auto + manual refined demand, subtract owned + pending, expand whole batches. */
function settleRefined(engine: Engine): RefinedCraftRow[] {
  const allKeys = new Set<string>([...engine.refinedAuto.keys(), ...engine.refinedManual.keys()]);
  const runsDone = new Map<string, number>();

  for (let pass = 0; pass < 32; pass++) {
    let changed = false;
    for (const uniqueName of [...allKeys]) {
      const autoUnits = engine.refinedAuto.get(uniqueName) ?? 0;
      const manualUnits = engine.refinedManual.get(uniqueName) ?? 0;
      const demand = autoUnits + manualUnits;
      if (demand <= 0) continue;
      const recipe = engine.itemDb[uniqueName]?.recipe;
      if (!recipe) continue;
      const owned = engine.ownership.get(uniqueName) ?? 0;
      const pending = engine.pendingOutputs.get(uniqueName) ?? 0;
      // Manual refined picks always run for the requested extra count; auto demand subtracts stock.
      const autoShortfall = Math.max(0, autoUnits - owned - pending);
      const totalRuns = runsFor(autoShortfall + manualUnits, recipe);
      const already = runsDone.get(uniqueName) ?? 0;
      if (totalRuns <= already) continue;
      const extra = totalRuns - already;
      runsDone.set(uniqueName, totalRuns);
      engine.credits += (recipe.buildPrice || 0) * extra;
      const baseSource: Omit<DemandContribution, "amount"> = {
        sourceId: uniqueName,
        sourceName: engine.itemDb[uniqueName]?.name || uniqueName.split("/").pop() || uniqueName,
        sourceKind: manualUnits > 0 && autoUnits === 0 ? "manual" : "preset",
        targetCount: extra,
      };
      for (const ingredient of recipe.ingredients) {
        if (ingredient.uniqueName === uniqueName) continue;
        const units = ingredient.count * extra;
        const target = engine.itemDb[ingredient.uniqueName];
        if (target?.recipe && !isKeptResource(ingredient.uniqueName)) {
          allKeys.add(ingredient.uniqueName);
          addTo(engine.refinedAuto, ingredient.uniqueName, units);
          // Carry upstream provenance onto nested refined demand.
          const parents = flattenContributions(engine.refinedUsedBy, uniqueName);
          if (parents.length > 0) {
            recordContribution(
              engine.refinedUsedBy,
              ingredient.uniqueName,
              {
                sourceId: parents[0].sourceId,
                sourceName: parents[0].sourceName,
                sourceKind: parents[0].sourceKind,
                targetCount: parents[0].targetCount,
              },
              units,
            );
          } else {
            recordContribution(engine.refinedUsedBy, ingredient.uniqueName, baseSource, units);
          }
        } else {
          addTo(engine.direct, ingredient.uniqueName, units);
          const parents = flattenContributions(engine.refinedUsedBy, uniqueName);
          if (parents.length > 0) {
            recordContribution(
              engine.directUsedBy,
              ingredient.uniqueName,
              {
                sourceId: parents[0].sourceId,
                sourceName: parents[0].sourceName,
                sourceKind: parents[0].sourceKind,
                targetCount: parents[0].targetCount,
              },
              units,
            );
          } else {
            recordContribution(engine.directUsedBy, ingredient.uniqueName, baseSource, units);
          }
        }
      }
      changed = true;
    }
    if (!changed) break;
  }

  return [...allKeys].map((uniqueName) => {
    const autoUnits = engine.refinedAuto.get(uniqueName) ?? 0;
    const manualUnits = engine.refinedManual.get(uniqueName) ?? 0;
    const recipe = engine.itemDb[uniqueName]?.recipe;
    return {
      uniqueName,
      needed: autoUnits + manualUnits,
      autoUnits,
      manualUnits,
      owned: engine.ownership.get(uniqueName) ?? 0,
      pending: engine.pendingOutputs.get(uniqueName) ?? 0,
      crafts: runsDone.get(uniqueName) ?? 0,
      perCraft: Math.max(1, recipe?.num || 1),
      readyToCraft: recipe ? canCraftNow(recipe, engine.ownership, engine.pendingOutputs) : false,
      usedBy: flattenContributions(engine.refinedUsedBy, uniqueName),
    };
  });
}

const STANDALONE_REFINED_PATHS = [
  /\/Types\/Items\/Gems\//i,
  /\/Types\/Items\/Research\//i,
  /\/Types\/Game\/KubrowPet\//i,
  /\/Types\/Items\/Eidolon\//i,
  /\/Upgrades\/Focus\//i,
];

function isStandaloneRefined(uniqueName: string, itemDb: Record<string, ItemDbEntry>): boolean {
  if (isGearOrPart(uniqueName)) return false;
  if (isKeptResource(uniqueName)) return false;
  if (!itemDb[uniqueName]?.recipe) return false;
  return (
    EXPANDABLE_MISC_EXACT.has(uniqueName) ||
    STANDALONE_REFINED_PATHS.some((path) => path.test(uniqueName))
  );
}

/** Resources, refined crafts, prerequisites, and credits for every target. */
export function computeRequirements(
  targets: readonly BuildTarget[],
  itemDb: Record<string, ItemDbEntry>,
  ownership: ReadonlyMap<string, number>,
  options: ComputeRequirementsOptions = {},
): RequirementResult {
  const engine: Engine = {
    itemDb,
    catalog: options.catalog ?? null,
    ownership,
    pendingOutputs: options.pendingOutputs ?? new Map(),
    enforceMasteredForFodder: options.masteredSet !== undefined,
    masteredSet: options.masteredSet ?? new Set(),
    prerequisiteWeapons: options.prerequisiteWeapons ?? "consume",
    keepWeaponIds: options.keepWeaponIds ?? new Set(),
    clanTier: options.clanTier ?? "ghost",
    budget: new Map(ownership),
    pendingBudget: new Map(options.pendingOutputs ?? []),
    direct: new Map(),
    refinedAuto: new Map(),
    refinedManual: new Map(),
    partsToAcquire: new Map(),
    prereqStats: new Map(),
    directUsedBy: new Map(),
    refinedUsedBy: new Map(),
    partsUsedBy: new Map(),
    prereqUsedBy: new Map(),
    credits: 0,
  };
  const skipped: string[] = [];
  let costed = 0;

  for (const target of targets) {
    if (target.count <= 0) continue;
    const resolved = resolveRecipeByKey(engine, target.uniqueName);
    if (!resolved) {
      skipped.push(target.uniqueName);
      continue;
    }
    costed += 1;
    const source: Omit<DemandContribution, "amount"> = {
      sourceId: target.uniqueName,
      sourceName: resolved.displayName,
      sourceKind: target.sourceKind ?? (resolved.isDojo ? "dojo" : "preset"),
      targetCount: target.count,
    };

    // Route manual refined targets (e.g. Esher Devar) through pooled refined settlement.
    if (!resolved.isDojo && isStandaloneRefined(resolved.resultKey, itemDb)) {
      const units = target.count * Math.max(1, resolved.recipe.num || 1);
      addTo(engine.refinedManual, resolved.resultKey, units);
      recordContribution(engine.refinedUsedBy, resolved.resultKey, source, units);
      continue;
    }

    const visited = new Set<string>([resolved.resultKey]);
    const units = target.count * Math.max(1, resolved.recipe.num || 1);
    buildUnits(engine, resolved.resultKey, resolved.recipe, units, 0, source, visited);
  }

  const directBeforeCrafting = new Map(engine.direct);
  const refined = settleRefined(engine);

  const resources = [...engine.direct].map(([uniqueName, needed]) => {
    const owned = ownership.get(uniqueName) ?? 0;
    return {
      uniqueName,
      needed,
      viaCrafting: needed - (directBeforeCrafting.get(uniqueName) ?? 0),
      owned,
      missing: Math.max(0, needed - owned),
      usedBy: flattenContributions(engine.directUsedBy, uniqueName),
    };
  });
  resources.sort((a, b) => b.missing - a.missing || b.needed - a.needed);
  refined.sort((a, b) => b.crafts - a.crafts || b.needed - a.needed);

  const parts = [...engine.partsToAcquire].map(([uniqueName, missing]) => ({
    uniqueName,
    missing,
    usedBy: flattenContributions(engine.partsUsedBy, uniqueName),
  }));
  parts.sort((a, b) => b.missing - a.missing);

  const prerequisites = [...engine.prereqStats.values()].map((row) => ({
    ...row,
    usedBy: flattenContributions(engine.prereqUsedBy, row.uniqueName),
  }));
  prerequisites.sort((a, b) => b.toCraft - a.toCraft || a.uniqueName.localeCompare(b.uniqueName));

  const autoDemand = new Map<string, { units: number; sources: DemandContribution[] }>();
  for (const [key, units] of engine.refinedAuto) {
    autoDemand.set(key, { units, sources: flattenContributions(engine.refinedUsedBy, key) });
  }
  for (const p of prerequisites) {
    autoDemand.set(p.uniqueName, { units: p.needed, sources: p.usedBy });
  }

  return {
    resources,
    refined,
    parts,
    prerequisites,
    credits: engine.credits,
    skipped,
    costed,
    autoDemand,
  };
}
