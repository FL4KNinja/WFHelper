import type {
  DojoCatalogEntry,
  DojoCatalogPayload,
} from "../../../config/shared/dojoCatalogTypes.js";
import { isInfestedMechPart } from "../../../config/shared/componentNames.js";
import type { ItemDbEntry, RecipeData } from "../../types/inventory.js";
import { isPersonalDryDockEntry } from "./dojoScaling.js";

export type CatalogDomainId =
  | "mastery"
  | "cosmetics"
  | "upgrades"
  | "consumables"
  | "dojo"
  | "misc";

export type SubtabId =
  | "1A"
  | "1B"
  | "1C"
  | "1D"
  | "1E"
  | "1F"
  | "1G"
  | "1H"
  | "2A"
  | "2B"
  | "2C"
  | "2D"
  | "2E"
  | "2F"
  | "2G"
  | "2H"
  | "2I"
  | "2J"
  | "3A"
  | "3B"
  | "3C"
  | "3D"
  | "3E"
  | "3F"
  | "3G"
  | "3H"
  | "3I"
  | "3J"
  | "4A"
  | "4B"
  | "4C"
  | "4D"
  | "5A"
  | "5B"
  | "5C"
  | "5D"
  | "5E"
  | "6A"
  | "6B";

export interface CatalogDomainMeta {
  id: CatalogDomainId;
  labelKey: string;
  subtabs: readonly SubtabId[];
}

export interface CatalogSubtabMeta {
  id: SubtabId;
  domain: CatalogDomainId;
  labelKey: string;
  /** True for items whose raw resource math is Moon-tier scaled. */
  dojoScaled?: boolean;
  /** True when the subtab represents a single on/off project (research/room) vs stackable craft. */
  defaultQtyMode: "craft" | "project" | "copies";
  /** True when items are excluded from recursive auto-expansion (opt-in only). */
  optInOnly?: boolean;
}

export const CATALOG_DOMAINS: readonly CatalogDomainMeta[] = [
  {
    id: "mastery",
    labelKey: "goals.domain.mastery",
    subtabs: ["1A", "1B", "1C", "1D", "1E", "1F", "1G", "1H"],
  },
  {
    id: "cosmetics",
    labelKey: "goals.domain.cosmetics",
    subtabs: ["2A", "2B", "2C", "2D", "2E", "2F", "2G", "2H", "2I", "2J"],
  },
  {
    id: "upgrades",
    labelKey: "goals.domain.upgrades",
    subtabs: ["3A", "3B", "3C", "3D", "3E", "3F", "3G", "3H", "3I", "3J"],
  },
  {
    id: "consumables",
    labelKey: "goals.domain.consumables",
    subtabs: ["4A", "4B", "4C", "4D"],
  },
  {
    id: "dojo",
    labelKey: "goals.domain.dojo",
    subtabs: ["5A", "5B", "5C", "5D", "5E"],
  },
  {
    id: "misc",
    labelKey: "goals.domain.misc",
    subtabs: ["6A", "6B"],
  },
] as const;

export const CATALOG_SUBTABS: Readonly<Record<SubtabId, CatalogSubtabMeta>> = {
  "1A": { id: "1A", domain: "mastery", labelKey: "goals.subtab.1A", defaultQtyMode: "craft" },
  "1B": { id: "1B", domain: "mastery", labelKey: "goals.subtab.1B", defaultQtyMode: "craft" },
  "1C": { id: "1C", domain: "mastery", labelKey: "goals.subtab.1C", defaultQtyMode: "craft" },
  "1D": { id: "1D", domain: "mastery", labelKey: "goals.subtab.1D", defaultQtyMode: "craft" },
  "1E": { id: "1E", domain: "mastery", labelKey: "goals.subtab.1E", defaultQtyMode: "craft" },
  "1F": { id: "1F", domain: "mastery", labelKey: "goals.subtab.1F", defaultQtyMode: "craft" },
  "1G": { id: "1G", domain: "mastery", labelKey: "goals.subtab.1G", defaultQtyMode: "craft" },
  "1H": { id: "1H", domain: "mastery", labelKey: "goals.subtab.1H", defaultQtyMode: "craft" },
  "2A": { id: "2A", domain: "cosmetics", labelKey: "goals.subtab.2A", defaultQtyMode: "craft" },
  "2B": { id: "2B", domain: "cosmetics", labelKey: "goals.subtab.2B", defaultQtyMode: "craft" },
  "2C": { id: "2C", domain: "cosmetics", labelKey: "goals.subtab.2C", defaultQtyMode: "craft" },
  "2D": { id: "2D", domain: "cosmetics", labelKey: "goals.subtab.2D", defaultQtyMode: "craft" },
  "2E": { id: "2E", domain: "cosmetics", labelKey: "goals.subtab.2E", defaultQtyMode: "craft" },
  "2F": { id: "2F", domain: "cosmetics", labelKey: "goals.subtab.2F", defaultQtyMode: "craft" },
  "2G": { id: "2G", domain: "cosmetics", labelKey: "goals.subtab.2G", defaultQtyMode: "craft" },
  "2H": { id: "2H", domain: "cosmetics", labelKey: "goals.subtab.2H", defaultQtyMode: "craft" },
  "2I": { id: "2I", domain: "cosmetics", labelKey: "goals.subtab.2I", defaultQtyMode: "craft" },
  "2J": { id: "2J", domain: "cosmetics", labelKey: "goals.subtab.2J", defaultQtyMode: "craft" },
  "3A": { id: "3A", domain: "upgrades", labelKey: "goals.subtab.3A", defaultQtyMode: "craft" },
  "3B": { id: "3B", domain: "upgrades", labelKey: "goals.subtab.3B", defaultQtyMode: "craft" },
  "3C": { id: "3C", domain: "upgrades", labelKey: "goals.subtab.3C", defaultQtyMode: "craft" },
  "3D": { id: "3D", domain: "upgrades", labelKey: "goals.subtab.3D", defaultQtyMode: "craft" },
  "3E": { id: "3E", domain: "upgrades", labelKey: "goals.subtab.3E", defaultQtyMode: "craft" },
  "3F": { id: "3F", domain: "upgrades", labelKey: "goals.subtab.3F", defaultQtyMode: "craft" },
  "3G": { id: "3G", domain: "upgrades", labelKey: "goals.subtab.3G", defaultQtyMode: "craft" },
  "3H": { id: "3H", domain: "upgrades", labelKey: "goals.subtab.3H", defaultQtyMode: "craft" },
  "3I": { id: "3I", domain: "upgrades", labelKey: "goals.subtab.3I", defaultQtyMode: "craft" },
  "3J": {
    id: "3J",
    domain: "upgrades",
    labelKey: "goals.subtab.3J",
    defaultQtyMode: "craft",
    optInOnly: true,
  },
  "4A": { id: "4A", domain: "consumables", labelKey: "goals.subtab.4A", defaultQtyMode: "craft" },
  "4B": { id: "4B", domain: "consumables", labelKey: "goals.subtab.4B", defaultQtyMode: "craft" },
  "4C": { id: "4C", domain: "consumables", labelKey: "goals.subtab.4C", defaultQtyMode: "craft" },
  "4D": { id: "4D", domain: "consumables", labelKey: "goals.subtab.4D", defaultQtyMode: "craft" },
  "5A": {
    id: "5A",
    domain: "dojo",
    labelKey: "goals.subtab.5A",
    dojoScaled: true,
    defaultQtyMode: "project",
  },
  "5B": {
    id: "5B",
    domain: "dojo",
    labelKey: "goals.subtab.5B",
    dojoScaled: true,
    defaultQtyMode: "copies",
  },
  "5C": {
    id: "5C",
    domain: "dojo",
    labelKey: "goals.subtab.5C",
    dojoScaled: true,
    defaultQtyMode: "copies",
  },
  "5D": {
    id: "5D",
    domain: "dojo",
    labelKey: "goals.subtab.5D",
    dojoScaled: true,
    defaultQtyMode: "project",
  },
  "5E": {
    id: "5E",
    domain: "dojo",
    labelKey: "goals.subtab.5E",
    dojoScaled: false,
    defaultQtyMode: "craft",
  },
  "6A": { id: "6A", domain: "misc", labelKey: "goals.subtab.6A", defaultQtyMode: "craft" },
  "6B": {
    id: "6B",
    domain: "misc",
    labelKey: "goals.subtab.6B",
    defaultQtyMode: "craft",
    optInOnly: true,
  },
};

export const ALL_SUBTAB_IDS: readonly SubtabId[] = CATALOG_DOMAINS.flatMap((d) => d.subtabs);
export const MASTERY_SUBTABS: readonly SubtabId[] = [
  "1A",
  "1B",
  "1C",
  "1D",
  "1E",
  "1F",
  "1G",
  "1H",
];
export const ONE_TIME_SUBTABS: readonly SubtabId[] = [
  ...MASTERY_SUBTABS,
  "2A",
  "2B",
  "2C",
  "2D",
  "2E",
  "2F",
  "2G",
  "2H",
  "2I",
  "2J",
];
export const DOJO_SOLO_SUBTABS: readonly SubtabId[] = ["5A", "5B", "5D"];

export const ESSENTIAL_DOJO_ROOM_BASES = new Set([
  "DojoHallRecipe",
  "DojoGreatHallRecipe",
  "DojoGreaterHallRecipe",
  "DojoGrandHallRecipe",
  "DojoGrandestHallRecipe",
  "ResearchLabBaseRecipe",
  "ResearchLabTennoRecipe",
  "ResearchLabInfestedRecipe",
  "ResearchLabGrineerRecipe",
  "ResearchLabCorpusRecipe",
  "ResearchLabOrokinRecipe",
  "ResearchLabDagathRecipe",
  "DojoVentKidsRoomRecipe",
  "DojoRailjackHangar",
  "ObservatoryRecipe",
  "DojoKuvaLichRoom",
]);

const QUEST_STORY_MR = new Set([
  "Atlas",
  "Chroma",
  "Excalibur Umbra",
  "Gara",
  "Garuda",
  "Harrow",
  "Inaros",
  "Limbo",
  "Mirage",
  "Nidus",
  "Octavia",
  "Protea",
  "Qorvex",
  "Revenant",
  "Sevagoth",
  "Titania",
  "Xaku",
  "Yareli",
  "Odonata",
  "<ARCHWING> Odonata",
  "Veritux",
  "<ARCHWING> Veritux",
  "Imperator",
  "Broken Scepter",
  "Broken War",
  "Ether Daggers",
  "Grimoire",
  "Orvius",
  "Paracesis",
  "Skiajati",
  "Sun & Moon",
  "Thornbak",
  "Vitrica",
  "Xoris",
]);

const SYNDICATE_HUB_VENDOR_MR = new Set([
  "Aegrit",
  "Afentis",
  "Aksondol",
  "Amanata",
  "Arbucep",
  "Argo & Vel",
  "Azothane",
  "Baruuk",
  "Cantare",
  "Cedo",
  "Citrine",
  "Cortege",
  "Corufell",
  "Cyte-09",
  "Dante",
  "Dual Viciss",
  "EFV-5 Jupiter",
  "EFV-8 Mars",
  "Edun",
  "Ekhein",
  "Enkaus",
  "Evensong",
  "Felarx",
  "Follie",
  "Harmony",
  "Heliocor",
  "Higasa",
  "Hildryn",
  "Innodem",
  "Jade",
  "Keratinos",
  "Kompressa",
  "Koumei",
  "Kullervo",
  "Laetum",
  "Lavos",
  "Morgha",
  "Narin",
  "Nokko",
  "Nunchasa",
  "Onos",
  "Oraxia",
  "Oxylus",
  "Perigale",
  "Phenmor",
  "Praedos",
  "Pride",
  "Purgator 1",
  "Rauta",
  "Reconifex",
  "Riot-848",
  "Ruvox",
  "Sampotes",
  "Sarofang",
  "Scyotid",
  "Sepulcrum",
  "Simulor",
  "Sirius & Orion",
  "Slaytra",
  "Spinnerex",
  "Steflos",
  "Styanax",
  "Syam",
  "Temple",
  "Thalys",
  "Trumna",
  "Uriel",
  "Vesper 77",
  "Vinquibus",
  "Voruna",
  "Wrath",
  "Zymos",
  "Cryotra",
  "Helstrum",
  "Tazicor",
  "Vulcax",
]);

const BOSS_MISSION_ASSASSIN_MR = new Set([
  "Acceltra",
  "Aeolak",
  "Akarius",
  "Alternox",
  "Ambassador",
  "Arum Spinosa",
  "Athodai",
  "Boar",
  "Brakk",
  "Braton Vandal",
  "Carmine Penta",
  "Cinta",
  "Cronus",
  "Despair",
  "Detron",
  "Dread",
  "Epitaph",
  "Gorgon",
  "Gyre",
  "Hate",
  "Hespar",
  "Ivara",
  "Khora",
  "Korrudo",
  "Korumm",
  "Lato Vandal",
  "Mandonel",
  "Miter",
  "Nautilus",
  "Nepheri",
  "Pathocyst",
  "Pennant",
  "Quartakk",
  "Quassus",
  "Quellor",
  "Seer",
  "Shedu",
  "Sporothrix",
  "Stahlta",
  "Stropha",
  "Stubba",
  "Twin Gremlins",
  "Twin Kohmak",
  "Verdilac",
  "War",
  "Wisp",
  "Wolf Sledge",
]);

const NW_INVASION_EVENT_LOGIN_MR = new Set([
  "Vauban",
  "Ceramic Dagger",
  "Dark Dagger",
  "Dark Sword",
  "Glaive",
  "Heat Dagger",
  "Heat Sword",
  "Jaw Sword",
  "Pangolin Sword",
  "Plasma Sword",
  "Dera Vandal",
  "Furax Wraith",
  "Gorgon Wraith",
  "Imperator Vandal",
  "Karak Wraith",
  "Latron Wraith",
  "Sheev",
  "Snipetron Vandal",
  "Spectra Vandal",
  "Strun Wraith",
  "Twin Vipers Wraith",
  "AX-52",
  "Basmu",
  "Ceti Lacera",
  "Snipetron",
  "Tak & Lug",
  "Tonkkatt",
  "Azima",
  "Sigma & Octantis",
  "Zenistar",
  "Zenith",
]);

const EXCLUDED_FOUNDRY_BASES = new Set([
  "FormaOmegaBlueprint",
  "UmbraEchoesBlueprint",
  "OperatorWolfHoodBlueprint",
  "MonkeyKingAltBHelmetBlueprint",
  "SagekPrimeStockBlueprint",
  "GrineerHandcannonBlueprint",
  "CorpusHandcannonBlueprint",
  "LowKatanaBlueprint",
  "GrineerCombatKnifeBlueprint",
  "CrpHammerShieldBlueprint",
  "GenericLensOstronBlueprint",
  "GenericLensLuaBlueprint",
  "OperatorTrainingAmpBlueprint",
  "DistillPrintRecipe",
  "CatbrowPetUpgradedRecipe",
  "KubrowPetUpgradedRecipe",
  "KubrowQuestPetRecipe",
]);

const LEGACY_DOJO_ROOM_BASES = new Set([
  "ClanConnectorElbowARecipe",
  "ClanConnectorPlusARecipe",
  "ClanConnectorSmallARecipe",
  "ClanConnectorTJunctionARecipe",
  "ClanElevatorARecipe",
  "ClanGrandHallARecipe",
  "ClanGrandestHallARecipe",
  "ClanGreatHallARecipe",
  "ClanGreaterHallARecipe",
  "ClanHallARecipe",
  "ClanObstacleCourseARecipe",
  "ClanPowerRoomARecipe",
  "ClanStorageARecipe",
  "DojoChallengeRoomA",
  "DojoDuelRoomARecipe",
  "FabricatorBaseRecipe",
  "FabricatorCorpusRecipe",
  "FabricatorGrineerRecipe",
  "FabricatorInfestedRecipe",
]);

const EXCLUDED_DOJO_ROOM_BASES = new Set(["HubSchemaTestSpawnRecipe", "TennoHubRentalLargeRecipe"]);

function recipeBase(key: string): string {
  return key.split("/").pop() || key;
}

function isExcludedFoundryRecipe(resultType: string, recipe: RecipeData): boolean {
  const bp = recipe.blueprintUniqueName || "";
  const base = recipeBase(bp);
  if (EXCLUDED_FOUNDRY_BASES.has(base)) return true;
  if (/\/Abilities\/|\/PowersuitAbilities\//i.test(resultType)) return true;
  if (/Gild/i.test(base)) return true;
  if (base.startsWith("Conversion") && /\/Upgrades\/Skins\//i.test(resultType)) return true;
  if (base.endsWith("ConvertBlueprint") && resultType.includes("/Focus/")) return true;
  if (!recipe.ingredients || recipe.ingredients.length === 0) return true;
  return false;
}

function classifyFoundrySubtab(
  resultType: string,
  entry: ItemDbEntry,
  recipe: RecipeData,
): SubtabId | null {
  if (isExcludedFoundryRecipe(resultType, recipe)) return null;

  const base = recipeBase(recipe.blueprintUniqueName || "");
  const name = (entry.name || "").trim();

  // Cosmetics (/Upgrades/Skins/)
  if (/^\/Lotus\/Upgrades\/Skins\//i.test(resultType)) {
    if (/^Arcane .* Helmet$/i.test(name)) return "6B";
    if (resultType.includes("/Skins/Operator/")) return "2B";
    if (resultType.includes("/Skins/Effects/")) return "2C";
    if (
      resultType.includes("/Skins/Armor/") ||
      resultType.includes("/Skins/Scarves/") ||
      resultType.includes("/Skins/MeleeDangles/") ||
      resultType.includes("/Skins/Sentinels/") ||
      resultType.includes("/Skins/Hoverboard/") ||
      resultType.includes("/Skins/Kubrows/")
    ) {
      return "2E";
    }
    if (/Helmet|Helm$/i.test(name)) return "2A";
    if (/Skin$/i.test(name)) return "2D";
    return "6A";
  }

  // Drones & Keys (Mandachord stays in Misc per taxonomy doc)
  if (base === "BardQuestSequencerBlueprint") return "6A";
  if (/^\/Lotus\/Types\/Ship\//i.test(resultType) || /^\/Lotus\/Types\/Keys\//i.test(resultType)) {
    return "2I";
  }

  // Craftable Kitgun Arcanes
  if (/^\/Lotus\/Upgrades\/CosmeticEnhancers\//i.test(resultType)) return "3E";

  // Gear / Consumables
  if (/^\/Lotus\/Types\/Restoratives\/|^\/Lotus\/Types\/Game\/FishBait\//i.test(resultType)) {
    if (/Totem|SelfHeal/i.test(resultType)) return "4A";
    if (/Spectre|BallBlueprint$/i.test(base) && !/BaitBall/i.test(base)) return "4C";
    if (/CreditChip/i.test(base)) return "6B";
    if (/MiningLaser|FishingSpear|RobofishSpear|InfestedSyringe/i.test(base)) return "2J";
    if (/FishBait|AnglerVision|SoftTouch|FlareBlue|FlareRed|MapMarker/i.test(base + resultType)) {
      return "4D";
    }
    if (
      /Cipher|AirSupport|DebuffKey|TitaniaQuest|Antitoxin|Stim|BuffBlueprint|Fomorian|Razorback|BaitBall|VampireDisinfect/i.test(
        base + resultType,
      )
    ) {
      return "4B";
    }
    return "6A";
  }

  // Masterable equipment (Warframes, Weapons, Sentinels, Companions)
  const isGear =
    /^\/Lotus\/Powersuits\/|^\/Lotus\/Weapons\/|^\/Lotus\/Types\/Sentinels\/|^\/Lotus\/Types\/Game\/(?:Catbrow|Kubrow|Pets?)/i.test(
      resultType,
    ) ||
    entry.category === "Warframe" ||
    entry.category === "Warframes" ||
    entry.category === "Weapon" ||
    entry.category === "Primary" ||
    entry.category === "Secondary" ||
    entry.category === "Melee" ||
    entry.category === "Archwing" ||
    entry.category === "Companion" ||
    entry.category === "Companions";

  if (isGear && !/^\/Lotus\/Types\/Game\/KubrowPet\/(?:BlankTraitPrint|EggHatcher)/i.test(resultType)) {
    const isModularPath =
      /\/Ostron\/Melee\/Modular|\/SolarisUnited\/|\/InfestedMicroplanet\/Weapons\/Modular|\/OperatorAmplifiers\/|\/Hoverboard\/|\/MoaPetParts\/|\/ZanukaPetParts\/|\/InfestedPredasite|\/InfestedVulpaphyla/i.test(
        resultType,
      );
    const isDeimosModularNonMr =
      /^(Arcroid|Macro Arcroid|Thymoid|Macro Thymoid|Palmaris|Ulnaris)$/.test(name);
    const isDeimosModularMr = /^(Sporelacer|Vermisplicer)$/.test(name);
    const isAntigenMutagen = /ANTIGEN|MUTAGEN/i.test(name);
    const isCompanionIncubation = /^(Sahasa Kubrow|Adarza Kavat|Moa|Vizier Predasite)$/.test(name);
    const isNecramech = /^(Voidrig|Bonewidow)$/.test(name);
    const isModularMasteryPart =
      isModularPath &&
      (/Barrel|Tip|Strike|Head|Deck|Prism/i.test(resultType) || /Prism$/i.test(name));

    if (entry.isPrime || /\bPrime\b/.test(name)) return "1C";
    if (entry.dojoResearch) return "1B";
    if (isAntigenMutagen || isDeimosModularNonMr) return "3F";
    if (isModularPath) {
      if (isModularMasteryPart || entry.masterable === true) return "1D";
      return "3F";
    }
    if (isDeimosModularMr || isCompanionIncubation || isNecramech) return "1D";
    if (QUEST_STORY_MR.has(name)) return "1F";
    if (SYNDICATE_HUB_VENDOR_MR.has(name)) return "1E";
    if (BOSS_MISSION_ASSASSIN_MR.has(name)) return "1G";
    if (NW_INVASION_EVENT_LOGIN_MR.has(name)) return "1H";
    if (entry.marketBuyable) return "1A";
    return "6A";
  }

  // Resources, refined crafts, ship items, and sub-parts
  if (resultType.startsWith("/Lotus/Types/Items/ShipDecos/")) {
    return /FishTrophy/i.test(base) || /Trophy/i.test(name) ? "2F" : "2G";
  }
  if (
    resultType.startsWith("/Lotus/Types/Items/Ships/") ||
    resultType.startsWith("/Lotus/Types/Items/ShipFeatureItems/")
  ) {
    return "2H";
  }
  if (resultType.startsWith("/Lotus/Types/Items/Gems/")) return "3D";
  if (/Incarnon/i.test(name)) return "3C";
  if (resultType.includes("/Upgrades/Focus/")) return "3B";
  if (/Forma|OrokinCatalyst|OrokinReactor|UtilityUnlocker|HeavyWeaponCatalyst/i.test(base)) {
    return "3A";
  }
  if (
    /ResourceBlueprint$|AmberStarBlueprint|SentientCoreConversion/i.test(base) ||
    resultType.startsWith("/Lotus/Types/Items/RailjackMiscItems/")
  ) {
    return "3J";
  }
  if (
    resultType.startsWith("/Lotus/Types/Items/Research/") ||
    resultType.startsWith("/Lotus/Types/Game/KubrowPet/") ||
    resultType.startsWith("/Lotus/Types/Items/Eidolon/") ||
    base === "EventiumBlueprint"
  ) {
    return "3E";
  }
  if (resultType.startsWith("/Lotus/Types/Recipes/WarframeRecipes/")) return "3G";
  if (resultType.startsWith("/Lotus/Types/Recipes/Weapons/")) return "3H";
  if (
    resultType.startsWith("/Lotus/Types/Recipes/ArchwingRecipes/") ||
    resultType.startsWith("/Lotus/Types/Recipes/LandingCraftRecipes/") ||
    isInfestedMechPart(resultType)
  ) {
    return "3I";
  }

  return "6A";
}

function classifyDojoSubtab(entry: DojoCatalogEntry): SubtabId | null {
  const base = recipeBase(entry.key);
  if (entry.kind === "room") {
    if (EXCLUDED_DOJO_ROOM_BASES.has(base)) return null;
    if (LEGACY_DOJO_ROOM_BASES.has(base)) return "6B";
    return "5B";
  }
  if (entry.kind === "deco") {
    if (entry.theme === "Obstacle Course") return null;
    return "5C";
  }
  if (entry.kind === "fabrication") return "5E";
  // research
  if (entry.isPigment || entry.isBackdrop) return "5D";
  if (/\/SolarRails\/|\/SpectreArmies\//i.test(entry.key)) return "6B";
  if (isPersonalDryDockEntry(entry)) return "5E";
  return "5A";
}

export interface CatalogItem {
  /** Globally unique ID: blueprintUniqueName for Foundry, `dojo:<kind>:<key>` for Dojo. */
  id: string;
  source: "foundry" | "dojo";
  subtab: SubtabId;
  domain: CatalogDomainId;
  resultType?: string;
  name: string;
  displayName?: string;
  imageUrl: string | null;
  imageFallbackUrl: string | null;
  buildPrice: number;
  buildTime: number;
  perCraft: number;
  ingredients: Array<{ uniqueName: string; count: number }>;
  /** Dojo entries only. */
  dojoKind?: DojoCatalogEntry["kind"];
  dojoKey?: string;
  dojoScaled?: boolean;
  lab?: string;
  theme?: string;
  colourHex?: string;
  isPigment?: true;
  isBackdrop?: true;
  isLegacy?: true;
  isVaulted?: boolean;
  isMasterable?: boolean;
  /** True when the item is a resource conversion or legacy item (never auto-expanded). */
  optInOnly?: boolean;
}

export interface CatalogIndex {
  items: CatalogItem[];
  byId: Map<string, CatalogItem>;
  byResultType: Map<string, CatalogItem[]>;
  bySubtab: Map<SubtabId, CatalogItem[]>;
  excludedFoundryCount: number;
  excludedDojoCount: number;
}

export function buildCatalogIndex(
  itemDb: Readonly<Record<string, ItemDbEntry>>,
  dojoCatalog: DojoCatalogPayload | null | undefined,
): CatalogIndex {
  const items: CatalogItem[] = [];
  const byId = new Map<string, CatalogItem>();
  const byResultType = new Map<string, CatalogItem[]>();
  const bySubtab = new Map<SubtabId, CatalogItem[]>();
  for (const id of ALL_SUBTAB_IDS) bySubtab.set(id, []);

  let excludedFoundryCount = 0;
  let excludedDojoCount = 0;

  const pushItem = (item: CatalogItem): void => {
    if (byId.has(item.id)) return;
    byId.set(item.id, item);
    items.push(item);
    bySubtab.get(item.subtab)?.push(item);
    if (item.resultType) {
      const list = byResultType.get(item.resultType);
      if (list) list.push(item);
      else byResultType.set(item.resultType, [item]);
    }
  };

  for (const [resultType, entry] of Object.entries(itemDb)) {
    const variants =
      entry.recipeVariants && entry.recipeVariants.length > 0
        ? entry.recipeVariants
        : entry.recipe
          ? [entry.recipe]
          : [];
    if (variants.length === 0) continue;
    for (const recipe of variants) {
      const subtab = classifyFoundrySubtab(resultType, entry, recipe);
      if (!subtab) {
        excludedFoundryCount++;
        continue;
      }
      const meta = CATALOG_SUBTABS[subtab];
      const bp = recipe.blueprintUniqueName || resultType;
      const baseName = entry.name || resultType.split("/").pop() || bp;
      pushItem({
        id: bp,
        source: "foundry",
        subtab,
        domain: meta.domain,
        resultType,
        name: baseName,
        ...(entry.displayName ? { displayName: entry.displayName } : {}),
        imageUrl: entry.imageUrl ?? null,
        imageFallbackUrl: null,
        buildPrice: recipe.buildPrice || 0,
        buildTime: recipe.buildTime || 0,
        perCraft: Math.max(1, recipe.num || 1),
        ingredients: recipe.ingredients.map((i) => ({ uniqueName: i.uniqueName, count: i.count })),
        ...(entry.dojoLab ? { lab: entry.dojoLab } : {}),
        ...(subtab === "6B" ? { isLegacy: true as const } : {}),
        ...(entry.vaulted ? { isVaulted: true } : {}),
        ...(meta.domain === "mastery" ? { isMasterable: true } : {}),
        ...(meta.optInOnly ? { optInOnly: true } : {}),
      });
    }
  }

  for (const dojoEntry of dojoCatalog?.entries ?? []) {
    const subtab = classifyDojoSubtab(dojoEntry);
    if (!subtab) {
      excludedDojoCount++;
      continue;
    }
    const meta = CATALOG_SUBTABS[subtab];
    const id = `dojo:${dojoEntry.kind}:${dojoEntry.key}`;
    const isPersonal = isPersonalDryDockEntry(dojoEntry);
    pushItem({
      id,
      source: "dojo",
      subtab,
      domain: meta.domain,
      ...(dojoEntry.resultType ? { resultType: dojoEntry.resultType } : {}),
      name: dojoEntry.name,
      ...(dojoEntry.displayName ? { displayName: dojoEntry.displayName } : {}),
      imageUrl: dojoEntry.iconUrl,
      imageFallbackUrl: dojoEntry.iconFallbackUrl,
      buildPrice: dojoEntry.price || 0,
      buildTime: dojoEntry.time || 0,
      perCraft: 1,
      ingredients: dojoEntry.ingredients.map((i) => ({ uniqueName: i.uniqueName, count: i.count })),
      dojoKind: dojoEntry.kind,
      dojoKey: dojoEntry.key,
      dojoScaled: !isPersonal && Boolean(meta.dojoScaled),
      ...(dojoEntry.lab ? { lab: dojoEntry.lab } : {}),
      ...(dojoEntry.theme ? { theme: dojoEntry.theme } : {}),
      ...(dojoEntry.colourHex ? { colourHex: dojoEntry.colourHex } : {}),
      ...(dojoEntry.isPigment ? { isPigment: true as const } : {}),
      ...(dojoEntry.isBackdrop ? { isBackdrop: true as const } : {}),
      ...(subtab === "6B" ? { isLegacy: true as const } : {}),
      ...(meta.optInOnly ? { optInOnly: true } : {}),
    });
  }

  for (const list of bySubtab.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name) || b.perCraft - a.perCraft);
  }

  return {
    items,
    byId,
    byResultType,
    bySubtab,
    excludedFoundryCount,
    excludedDojoCount,
  };
}
