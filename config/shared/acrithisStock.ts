export type WeeklyWikiVendor = "acrithis" | "natahgasa";

export interface AcrithisStockDoc {
  observedRaw: string;
  observedUtcMs: number;
  items: string[];
  fetchedAt: number;
}

export type AcrithisStockResult =
  | { ok: true; doc: AcrithisStockDoc }
  | { ok: false; error: string };

const MAX_ITEMS = 12;
const MAX_ITEM_LENGTH = 80;

const MONTHS: Readonly<Record<string, number>> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

function validUtcDateMs(year: number, monthIndex: number, day: number): number | null {
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) {
    return null;
  }
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, monthIndex, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== monthIndex ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

/** Parses wiki UTC calendar date strings without shifting by local timezone. */
export function parseUtcCalendarDateMs(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return null;

  // ISO: 2026-12-21
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(cleaned);
  if (iso) {
    return validUtcDateMs(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }

  // Month Day, Year: "December 21, 2026" or "Dec 21 2026"
  const mdy = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(cleaned);
  if (mdy) {
    const month = MONTHS[mdy[1].toLowerCase()];
    if (month === undefined) return null;
    return validUtcDateMs(Number(mdy[3]), month, Number(mdy[2]));
  }

  // Day Month Year: "21 December 2026"
  const dmy = /^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/.exec(cleaned);
  if (dmy) {
    const month = MONTHS[dmy[2].toLowerCase()];
    if (month === undefined) return null;
    return validUtcDateMs(Number(dmy[3]), month, Number(dmy[1]));
  }

  return null;
}

function parseWikiVendorOfferings(
  wikitext: string,
  observedKeys: readonly string[],
  itemPrefix: string,
  fetchedAt = Date.now(),
): AcrithisStockDoc | null {
  if (!wikitext || typeof wikitext !== "string") return null;

  const stripped = wikitext.replace(/<!--[\s\S]*?-->/g, "");
  const vars = new Map<string, string>();
  const re = /\{\{\s*#vardefine\s*:\s*([^|}]+?)\s*\|\s*([^}]*?)\s*\}\}/gi;
  let match = re.exec(stripped);
  while (match) {
    const key = match[1].trim();
    const value = match[2].trim();
    if (key) vars.set(key, value);
    match = re.exec(stripped);
  }

  let observedRaw = "";
  for (const key of observedKeys) {
    const candidate = vars.get(key)?.trim();
    if (candidate) {
      observedRaw = candidate;
      break;
    }
  }
  const observedUtcMs = parseUtcCalendarDateMs(observedRaw);
  if (observedUtcMs === null) return null;

  const itemRe = new RegExp(`^${itemPrefix}(\\d+)$`, "i");
  const indexed: Array<{ index: number; name: string }> = [];
  for (const [key, value] of vars.entries()) {
    const itemMatch = itemRe.exec(key);
    if (!itemMatch) continue;
    const name = value.replace(/\s+/g, " ").trim().slice(0, MAX_ITEM_LENGTH);
    if (!name) continue;
    indexed.push({ index: Number(itemMatch[1]), name });
  }

  indexed.sort((a, b) => a.index - b.index);
  const items = indexed.slice(0, MAX_ITEMS).map((entry) => entry.name);
  if (items.length === 0) return null;

  return {
    observedRaw,
    observedUtcMs,
    items,
    fetchedAt,
  };
}

/** Parses `{{#vardefine:...}}` entries from Acrithis/Current_Offerings?action=raw. */
export function parseAcrithisOfferingsWikitext(
  wikitext: string,
  fetchedAt = Date.now(),
): AcrithisStockDoc | null {
  return parseWikiVendorOfferings(
    wikitext,
    ["AcrithisObserved", "AcrithisOserved"],
    "AcrithisItem",
    fetchedAt,
  );
}

/** Parses `{{#vardefine:...}}` entries from Natahgasa/Current_Offerings?action=raw. */
export function parseNatahgasaOfferingsWikitext(
  wikitext: string,
  fetchedAt = Date.now(),
): AcrithisStockDoc | null {
  return parseWikiVendorOfferings(
    wikitext,
    ["NatahgasaObserved", "NatahgasaOserved"],
    "NatahgasaItem",
    fetchedAt,
  );
}

/** Start of the current Monday 00:00:00 UTC weekly reset window. */
export function currentWeeklyResetStartUtcMs(nowMs = Date.now()): number {
  const now = new Date(nowMs);
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday);
}

/** True when AcrithisObserved falls inside the current Monday-to-Sunday UTC week. */
export function isAcrithisStockReported(
  doc: AcrithisStockDoc | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!doc || doc.items.length === 0) return false;
  return doc.observedUtcMs >= currentWeeklyResetStartUtcMs(nowMs);
}
