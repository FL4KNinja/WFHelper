import type {
  DojoCatalogEntry,
  DojoCatalogIngredient,
  DojoCatalogPayload,
} from "../config/shared/dojoCatalogTypes";
import { readPepDict, readPepExport } from "./bundledGameData";
import { inferDojoLab } from "./dojoLabs";
import { getGameLocale, isLocalizingNames, localizeName } from "./gameLocale";
import { getItemDatabaseGeneration, lookupItem, toIconMirrorUrl } from "./itemDatabase";

const BROWSE_WF = "https://browse.wf";

interface RawDojoIngredient {
  ItemType?: string;
  ItemCount?: number;
}

interface RawDojoRecipe {
  resultType?: string;
  name?: string;
  icon?: string;
  price?: number;
  replicatePrice?: number;
  time?: number;
  ingredients?: RawDojoIngredient[];
}

interface RawDojoColour {
  name?: string;
  colour?: { value?: string };
}

interface RawDojoBackdrop {
  name?: string;
  icon?: string;
}

interface RawDojoExport {
  research?: Record<string, RawDojoRecipe>;
  fabrications?: Record<string, RawDojoRecipe>;
  rooms?: Record<string, RawDojoRecipe>;
  decos?: Record<string, RawDojoRecipe>;
  colours?: Record<string, RawDojoColour>;
  backdrops?: Record<string, RawDojoBackdrop>;
}

const DECO_THEMES: Record<string, string> = {
  OrokinPlaceables: "Orokin",
  GrineerPlaceables: "Grineer",
  NaturalPlaceables: "Natural",
  WF1999Placeables: "1999 / Hollvania",
  OstronPlaceables: "Ostron / Cetus",
  DuviriPlaceables: "Duviri",
  CorpusPlaceables: "Corpus",
  SolarisUnitedPlaceables: "Solaris / Fortuna",
  InfestedPlaceables: "Infested / Deimos",
  ZarimanPlaceables: "Zariman",
  SentientPlaceables: "Sentient",
  FxPlaceables: "Atmospheric FX",
  TennoPlaceables: "Tenno",
  CustomObstacleCoursePlaceables: "Obstacle Course",
  Festivities: "Festivities",
  NpcPlaceables: "NPC Placeables",
};

let cache: { key: string; payload: DojoCatalogPayload } | null = null;

function mapIngredients(raw?: RawDojoIngredient[]): DojoCatalogIngredient[] {
  if (!Array.isArray(raw)) return [];
  const out: DojoCatalogIngredient[] = [];
  for (const ing of raw) {
    if (typeof ing?.ItemType !== "string" || !ing.ItemType) continue;
    const count = typeof ing.ItemCount === "number" && Number.isFinite(ing.ItemCount) ? ing.ItemCount : 1;
    out.push({ uniqueName: ing.ItemType, count });
  }
  return out;
}

function resolveNamePair(
  nameKey: string | undefined,
  englishDict: Readonly<Record<string, string>>,
  fallback: string,
  localizing: boolean,
): { name: string; displayName?: string } {
  const english = (nameKey && englishDict[nameKey]) || nameKey || fallback;
  if (!localizing || !nameKey) return { name: english };
  const localized = localizeName(nameKey, english);
  return localized !== english ? { name: english, displayName: localized } : { name: english };
}

function resolveIcons(
  rawIcon: string | undefined,
  resultType?: string,
): { iconUrl: string | null; iconFallbackUrl: string | null } {
  if (rawIcon && rawIcon.startsWith("/Lotus/")) {
    const upstream = BROWSE_WF + rawIcon;
    return { iconUrl: toIconMirrorUrl(upstream), iconFallbackUrl: upstream };
  }
  if (resultType) {
    const item = lookupItem(resultType);
    if (item?.imageUrl) return { iconUrl: item.imageUrl, iconFallbackUrl: null };
  }
  return { iconUrl: null, iconFallbackUrl: null };
}

function hexFromValue(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const cleaned = value.replace(/^0x/i, "").slice(-6).padStart(6, "0");
  return `#${cleaned}`;
}

function inferDecoTheme(key: string): string {
  const folder = key.split("/")[5] || "";
  if (DECO_THEMES[folder]) return DECO_THEMES[folder];
  const short = key.split("/").pop() || "";
  if (/Trophy/i.test(short)) return "Clan Event Trophies";
  return "Classic Tenno & Kiosks";
}

function inferResearchLab(key: string, name: string): string {
  if (/\/Railjack\//i.test(key)) {
    return /Lavan|Vidar|Zekti/i.test(key) ? "Dry Dock (Wreckage)" : "Dry Dock";
  }
  if (/NpcPlaceables/i.test(key)) return "NPC Placeables";
  if (/SolarRails|SpectreArmies/i.test(key)) return "Orokin Lab";
  return inferDojoLab(key, name);
}

export function getDojoCatalog(): DojoCatalogPayload {
  const locale = getGameLocale();
  const generation = getItemDatabaseGeneration() ?? 0;
  const cacheKey = `${locale}:${generation}`;
  if (cache?.key === cacheKey) return cache.payload;

  const raw = (readPepExport("ExportDojoRecipes") || {}) as RawDojoExport;
  const englishDict = (readPepDict("en") || {}) as Readonly<Record<string, string>>;
  const recipes = (readPepExport("ExportRecipes") || {}) as Record<
    string,
    { resultType?: string }
  >;
  const localizing = isLocalizingNames();

  const colours = raw.colours || {};
  const backdrops = raw.backdrops || {};
  const decos = raw.decos || {};
  const entries: DojoCatalogEntry[] = [];

  for (const [key, item] of Object.entries(raw.research || {})) {
    const colour = colours[key];
    const backdrop = backdrops[key];
    const deco = decos[key];
    const resultType = item.resultType ?? recipes[key]?.resultType ?? deco?.resultType;
    const itemMeta = resultType ? lookupItem(resultType) : null;
    const nameKey = colour?.name ?? backdrop?.name ?? deco?.name ?? item.name;
    const fallback = itemMeta?.name || key.split("/").pop() || key;
    const names = nameKey
      ? resolveNamePair(nameKey, englishDict, fallback, localizing)
      : { name: fallback };
    const icons = resolveIcons(backdrop?.icon ?? deco?.icon ?? item.icon, resultType);
    const hex = colour ? hexFromValue(colour.colour?.value) : undefined;
    const entry: DojoCatalogEntry = {
      key,
      kind: "research",
      ...(resultType ? { resultType } : {}),
      ...names,
      ...icons,
      price: typeof item.price === "number" ? item.price : 0,
      ...(typeof item.replicatePrice === "number" ? { replicatePrice: item.replicatePrice } : {}),
      time: typeof item.time === "number" ? item.time : 0,
      ingredients: mapIngredients(item.ingredients),
      lab: colour ? "Pigments" : backdrop ? "Skyboxes" : inferResearchLab(key, names.name),
      ...(colour ? { isPigment: true as const, ...(hex ? { colourHex: hex } : {}) } : {}),
      ...(backdrop ? { isBackdrop: true as const } : {}),
    };
    entries.push(entry);
  }

  for (const [key, item] of Object.entries(raw.fabrications || {})) {
    const resultType = item.resultType;
    const itemMeta = resultType ? lookupItem(resultType) : null;
    const fallback = itemMeta?.name || key.split("/").pop() || key;
    const names = item.name
      ? resolveNamePair(item.name, englishDict, fallback, localizing)
      : { name: fallback };
    const icons = resolveIcons(item.icon, resultType);
    entries.push({
      key,
      kind: "fabrication",
      ...(resultType ? { resultType } : {}),
      ...names,
      ...icons,
      price: typeof item.price === "number" ? item.price : 0,
      time: typeof item.time === "number" ? item.time : 0,
      ingredients: mapIngredients(item.ingredients),
      lab: "Dry Dock",
    });
  }

  for (const [key, item] of Object.entries(raw.rooms || {})) {
    const fallback = key.split("/").pop() || key;
    const names = resolveNamePair(item.name, englishDict, fallback, localizing);
    const icons = resolveIcons(item.icon);
    entries.push({
      key,
      kind: "room",
      ...(item.resultType ? { resultType: item.resultType } : {}),
      ...names,
      ...icons,
      price: typeof item.price === "number" ? item.price : 0,
      time: typeof item.time === "number" ? item.time : 0,
      ingredients: mapIngredients(item.ingredients),
    });
  }

  for (const [key, item] of Object.entries(decos)) {
    const fallback = key.split("/").pop() || key;
    const names = resolveNamePair(item.name, englishDict, fallback, localizing);
    const icons = resolveIcons(item.icon);
    entries.push({
      key,
      kind: "deco",
      ...(item.resultType ? { resultType: item.resultType } : {}),
      ...names,
      ...icons,
      price: typeof item.price === "number" ? item.price : 0,
      time: typeof item.time === "number" ? item.time : 0,
      ingredients: mapIngredients(item.ingredients),
      theme: inferDecoTheme(key),
    });
  }

  const payload: DojoCatalogPayload = {
    entries,
    colourCount: Object.keys(colours).length,
    backdropCount: Object.keys(backdrops).length,
  };
  cache = { key: cacheKey, payload };
  return payload;
}
