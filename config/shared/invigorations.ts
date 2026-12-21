export interface InvigorationForecastRequest {
  username: string;
  suits: string[];
  peek: boolean;
}

export interface InvigorationOffering {
  suit: string;
  offensiveUpgrade: string;
  defensiveUpgrade: string;
}

export type InvigorationForecastResult =
  | { ok: true; offerings: InvigorationOffering[] }
  | { ok: false; error: string };

export function parseInvigorationOracleResponse(raw: unknown): InvigorationOffering[] | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const { suits, offensiveUpgrades, defensiveUpgrades } = record;
  if (
    !Array.isArray(suits) ||
    !Array.isArray(offensiveUpgrades) ||
    !Array.isArray(defensiveUpgrades)
  ) {
    return null;
  }
  const len = suits.length;
  if (
    len === 0 ||
    len > 6 ||
    offensiveUpgrades.length !== len ||
    defensiveUpgrades.length !== len
  ) {
    return null;
  }
  const offerings: InvigorationOffering[] = [];
  for (let i = 0; i < len; i += 1) {
    const suit = suits[i];
    const offensiveUpgrade = offensiveUpgrades[i];
    const defensiveUpgrade = defensiveUpgrades[i];
    if (
      typeof suit !== "string" ||
      !suit.startsWith("/Lotus/") ||
      typeof offensiveUpgrade !== "string" ||
      typeof defensiveUpgrade !== "string"
    ) {
      return null;
    }
    offerings.push({ suit, offensiveUpgrade, defensiveUpgrade });
  }
  return offerings;
}
