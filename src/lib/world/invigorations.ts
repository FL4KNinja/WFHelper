import type { InvigorationOffering } from "../../../config/shared/invigorations.js";
import type { ItemDbLookup } from "../../types/ipc.js";
import { itemLabel } from "../itemLabel.js";

const INVIGORATION_EPOCH_SEC = 1_391_990_400;
const WEEK_SEC = 604_800;
export const INVIGORATION_OVERRIDE_TARGET = 10;

const INVIGORATION_UPGRADE_LABELS: Readonly<Record<string, string>> = {
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerStrength":
    "+200% Ability Strength",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerRange": "+100% Ability Range",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerDuration":
    "+100% Ability Duration",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationMeleeDamage": "+250% Melee Damage",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPrimaryDamage":
    "+250% Primary Damage",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationSecondaryDamage":
    "+250% Secondary Damage",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPrimaryCritChance":
    "+200% Primary Critical Chance",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationSecondaryCritChance":
    "+200% Secondary Critical Chance",
  "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationMeleeCritChance":
    "+200% Melee Critical Chance",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationPowerEfficiency":
    "+75% Ability Efficiency",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationMovementSpeed": "+75% Sprint Speed",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationParkourSpeed": "+75% Parkour Velocity",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationHealth": "+1000 Health",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationEnergy": "+200% Energy Max",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationStatusResistance": "Status Immunity",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationReloadSpeed": "+75% Reload Speed",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationHealthRegen": "+25 Health Regen/s",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationArmor": "+1000 Armor",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationJumps": "5 Jump Resets",
  "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationEnergyRegen": "+2 Energy Regen",
};

// DE names two BaseSuit parent paths differently from `${uniqueName}BaseSuit`.
const SUIT_TO_BASE_SUIT: Readonly<Record<string, string>> = {
  "/Lotus/Powersuits/SiriusOrion/SiriusSuit": "/Lotus/Powersuits/SiriusOrion/SiriusBaseSuit",
  "/Lotus/Powersuits/AntiMatter/Anti": "/Lotus/Powersuits/AntiMatter/NovaBaseSuit",
};

const BASE_SUIT_TO_SUIT: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(SUIT_TO_BASE_SUIT).map(([suit, base]) => [base, suit]),
);

const BASE_WARFRAME_PATH_RE = /^\/Lotus\/Powersuits\/[^/]+\/[^/]+$/;

interface BaseWarframeOption {
  baseSuit: string;
  uniqueName: string;
  name: string;
  imageUrl: string | null;
}

export function currentInvigorationWeekIndex(nowMs = Date.now()): number {
  return Math.trunc((nowMs / 1000 - INVIGORATION_EPOCH_SEC) / WEEK_SEC);
}

export function formatInvigorationUpgrade(path: string): string {
  const known = INVIGORATION_UPGRADE_LABELS[path];
  if (known) return known;
  const tail = path.split("/").pop() ?? path;
  return tail
    .replace(/^(Offensive|Utility)Invigoration/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
}

export function extractInventoryInvigorationState(
  inventoryData: unknown,
  nowMs = Date.now(),
): {
  suits: string[];
  visitedThisWeek: boolean;
  invigorationsApplied: number | null;
  hasData: boolean;
} {
  const foundry = (
    inventoryData as {
      InfestedFoundry?: {
        InvigorationIndex?: unknown;
        InvigorationSuitOfferings?: unknown;
        InvigorationsApplied?: unknown;
        InvigorationCount?: unknown;
      };
    } | null
  )?.InfestedFoundry;
  if (!foundry || typeof foundry !== "object") {
    return { suits: [], visitedThisWeek: false, invigorationsApplied: null, hasData: false };
  }
  const suits = Array.isArray(foundry.InvigorationSuitOfferings)
    ? foundry.InvigorationSuitOfferings.filter(
        (entry): entry is string =>
          typeof entry === "string" && entry.startsWith("/Lotus/Powersuits/"),
      ).slice(0, 3)
    : [];
  const rawIndex = foundry.InvigorationIndex;
  const visitedThisWeek =
    typeof rawIndex === "number" &&
    Number.isFinite(rawIndex) &&
    Math.trunc(rawIndex) === currentInvigorationWeekIndex(nowMs);
  const rawApplied = foundry.InvigorationsApplied ?? foundry.InvigorationCount;
  const invigorationsApplied =
    typeof rawApplied === "number" && Number.isFinite(rawApplied) && rawApplied >= 0
      ? Math.min(INVIGORATION_OVERRIDE_TARGET, Math.max(0, Math.trunc(rawApplied)))
      : null;
  return {
    suits,
    visitedThisWeek,
    invigorationsApplied,
    hasData: suits.length > 0 || typeof rawIndex === "number" || invigorationsApplied !== null,
  };
}

function isBaseWarframeEntry(uniqueName: string, entry: ItemDbLookup[string]): boolean {
  if (!BASE_WARFRAME_PATH_RE.test(uniqueName)) return false;
  if (entry.category !== "Warframes") return false;
  const label = itemLabel(entry);
  if (!label || /\b(Prime|Umbra)\b/i.test(label)) return false;
  return true;
}

export function buildBaseWarframeOptions(itemDb: ItemDbLookup): BaseWarframeOption[] {
  const options: BaseWarframeOption[] = [];
  const seen = new Set<string>();
  for (const [uniqueName, entry] of Object.entries(itemDb)) {
    if (!isBaseWarframeEntry(uniqueName, entry)) continue;
    const baseSuit = SUIT_TO_BASE_SUIT[uniqueName] ?? `${uniqueName}BaseSuit`;
    if (seen.has(baseSuit)) continue;
    seen.add(baseSuit);
    options.push({
      baseSuit,
      uniqueName,
      name: itemLabel(entry),
      imageUrl: entry.imageUrl ?? null,
    });
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}

export function resolveWarframeForBaseSuit(
  baseSuit: string,
  itemDb: ItemDbLookup,
): { name: string; imageUrl: string | null; uniqueName: string | null } {
  const override = BASE_SUIT_TO_SUIT[baseSuit];
  const stripped = baseSuit.replace(/BaseSuit$/, "");
  for (const candidate of [override, stripped]) {
    if (candidate && itemDb[candidate]) {
      const entry = itemDb[candidate];
      return {
        name: itemLabel(entry) || candidate.split("/").pop() || candidate,
        imageUrl: entry.imageUrl ?? null,
        uniqueName: candidate,
      };
    }
  }

  const folder = baseSuit.split("/").slice(0, 4).join("/");
  if (folder.startsWith("/Lotus/Powersuits/")) {
    for (const [uniqueName, entry] of Object.entries(itemDb)) {
      if (uniqueName.startsWith(`${folder}/`) && isBaseWarframeEntry(uniqueName, entry)) {
        return {
          name: itemLabel(entry) || uniqueName.split("/").pop() || uniqueName,
          imageUrl: entry.imageUrl ?? null,
          uniqueName,
        };
      }
    }
  }

  const fallback = baseSuit
    .split("/")
    .pop()
    ?.replace(/BaseSuit$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
  return { name: fallback || baseSuit, imageUrl: null, uniqueName: null };
}

export function mergeCurrentWeekOfferings(
  suitSlots: readonly string[],
  oracleCurrent: readonly InvigorationOffering[],
): InvigorationOffering[] {
  return oracleCurrent.map((offering, index) => {
    const slotSuit = suitSlots[index]?.trim();
    return {
      suit: slotSuit ? slotSuit : offering.suit,
      offensiveUpgrade: offering.offensiveUpgrade,
      defensiveUpgrade: offering.defensiveUpgrade,
    };
  });
}
