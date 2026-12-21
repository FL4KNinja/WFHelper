import { describe, expect, it } from "vitest";

import { parseInvigorationOracleResponse } from "../../../../config/shared/invigorations.js";
import {
  buildBaseWarframeOptions,
  currentInvigorationWeekIndex,
  extractInventoryInvigorationState,
  formatInvigorationUpgrade,
  mergeCurrentWeekOfferings,
  resolveWarframeForBaseSuit,
} from "../../../../src/lib/world/invigorations.js";
import type { ItemDbLookup } from "../../../../src/types/ipc.js";

const SAMPLE_DB: ItemDbLookup = {
  "/Lotus/Powersuits/Werewolf/Werewolf": {
    name: "Voruna",
    category: "Warframes",
    imageUrl: "https://example.com/voruna.png",
  },
  "/Lotus/Powersuits/Werewolf/VorunaPrime": {
    name: "Voruna Prime",
    category: "Warframes",
    imageUrl: "https://example.com/voruna-prime.png",
  },
  "/Lotus/Powersuits/SiriusOrion/SiriusSuit": {
    name: "Jade",
    category: "Warframes",
    imageUrl: "https://example.com/jade.png",
  },
  "/Lotus/Powersuits/AntiMatter/Anti": {
    name: "Nova",
    category: "Warframes",
    imageUrl: "https://example.com/nova.png",
  },
  "/Lotus/Powersuits/Excalibur/ExcaliburUmbra": {
    name: "Excalibur Umbra",
    category: "Warframes",
    imageUrl: "https://example.com/umbra.png",
  },
};

describe("parseInvigorationOracleResponse", () => {
  it("parses valid oracle payloads and rejects malformed ones", () => {
    expect(
      parseInvigorationOracleResponse({
        suits: ["/Lotus/Powersuits/Werewolf/WerewolfBaseSuit"],
        offensiveUpgrades: [
          "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerStrength",
        ],
        defensiveUpgrades: ["/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationHealth"],
      }),
    ).toEqual([
      {
        suit: "/Lotus/Powersuits/Werewolf/WerewolfBaseSuit",
        offensiveUpgrade:
          "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerStrength",
        defensiveUpgrade: "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationHealth",
      },
    ]);

    expect(parseInvigorationOracleResponse(null)).toBeNull();
    expect(
      parseInvigorationOracleResponse({ suits: [], offensiveUpgrades: [], defensiveUpgrades: [] }),
    ).toBeNull();
    expect(
      parseInvigorationOracleResponse({
        suits: ["/Lotus/Powersuits/A/ABaseSuit"],
        offensiveUpgrades: [],
        defensiveUpgrades: [],
      }),
    ).toBeNull();
  });
});

describe("invigorations helpers", () => {
  it("formats known and unknown upgrade paths", () => {
    expect(
      formatInvigorationUpgrade(
        "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerStrength",
      ),
    ).toBe("+200% Ability Strength");
    expect(
      formatInvigorationUpgrade(
        "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationCustomBuff",
      ),
    ).toBe("Custom Buff");
  });

  it("extracts inventory Helminth invigoration state for current vs previous week", () => {
    const now = (1_391_990_400 + 600 * 604_800 + 1000) * 1000;
    expect(currentInvigorationWeekIndex(now)).toBe(600);
    expect(
      extractInventoryInvigorationState(
        {
          InfestedFoundry: {
            InvigorationIndex: 600,
            InvigorationsApplied: 7,
            InvigorationSuitOfferings: [
              "/Lotus/Powersuits/Werewolf/WerewolfBaseSuit",
              "invalid",
              "/Lotus/Powersuits/AntiMatter/NovaBaseSuit",
            ],
          },
        },
        now,
      ),
    ).toEqual({
      suits: [
        "/Lotus/Powersuits/Werewolf/WerewolfBaseSuit",
        "/Lotus/Powersuits/AntiMatter/NovaBaseSuit",
      ],
      visitedThisWeek: true,
      invigorationsApplied: 7,
      hasData: true,
    });
    expect(
      extractInventoryInvigorationState({ InfestedFoundry: { InvigorationsApplied: 12 } }, now),
    ).toEqual({
      suits: [],
      visitedThisWeek: false,
      invigorationsApplied: 10,
      hasData: true,
    });
    expect(
      extractInventoryInvigorationState({ InfestedFoundry: { InvigorationsApplied: 0 } }, now),
    ).toEqual({
      suits: [],
      visitedThisWeek: false,
      invigorationsApplied: 0,
      hasData: true,
    });
    expect(extractInventoryInvigorationState(null, now)).toEqual({
      suits: [],
      visitedThisWeek: false,
      invigorationsApplied: null,
      hasData: false,
    });
  });

  it("builds base warframe options and resolves special BaseSuit names", () => {
    const options = buildBaseWarframeOptions(SAMPLE_DB);
    expect(options.map((o) => o.name)).toEqual(["Jade", "Nova", "Voruna"]);
    expect(options.find((o) => o.name === "Jade")?.baseSuit).toBe(
      "/Lotus/Powersuits/SiriusOrion/SiriusBaseSuit",
    );
    expect(options.find((o) => o.name === "Nova")?.baseSuit).toBe(
      "/Lotus/Powersuits/AntiMatter/NovaBaseSuit",
    );

    expect(
      resolveWarframeForBaseSuit("/Lotus/Powersuits/SiriusOrion/SiriusBaseSuit", SAMPLE_DB),
    ).toEqual({
      name: "Jade",
      imageUrl: "https://example.com/jade.png",
      uniqueName: "/Lotus/Powersuits/SiriusOrion/SiriusSuit",
    });
    expect(
      resolveWarframeForBaseSuit("/Lotus/Powersuits/AntiMatter/NovaBaseSuit", SAMPLE_DB),
    ).toEqual({
      name: "Nova",
      imageUrl: "https://example.com/nova.png",
      uniqueName: "/Lotus/Powersuits/AntiMatter/Anti",
    });
    expect(
      resolveWarframeForBaseSuit("/Lotus/Powersuits/Werewolf/WerewolfBaseSuit", SAMPLE_DB),
    ).toEqual({
      name: "Voruna",
      imageUrl: "https://example.com/voruna.png",
      uniqueName: "/Lotus/Powersuits/Werewolf/Werewolf",
    });
  });

  it("merges current-week suit slots with oracle upgrades and falls back on blanks", () => {
    const oracleCurrent = [
      {
        suit: "/Lotus/Powersuits/A/ABaseSuit",
        offensiveUpgrade:
          "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerStrength",
        defensiveUpgrade: "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationHealth",
      },
      {
        suit: "/Lotus/Powersuits/B/BBaseSuit",
        offensiveUpgrade: "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerRange",
        defensiveUpgrade: "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationArmor",
      },
      {
        suit: "/Lotus/Powersuits/C/CBaseSuit",
        offensiveUpgrade:
          "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationMeleeDamage",
        defensiveUpgrade: "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationEnergy",
      },
    ];

    expect(
      mergeCurrentWeekOfferings(
        ["/Lotus/Powersuits/Werewolf/WerewolfBaseSuit", "   ", ""],
        oracleCurrent,
      ),
    ).toEqual([
      {
        suit: "/Lotus/Powersuits/Werewolf/WerewolfBaseSuit",
        offensiveUpgrade:
          "/Lotus/Upgrades/Invigorations/Offensive/OffensiveInvigorationPowerStrength",
        defensiveUpgrade: "/Lotus/Upgrades/Invigorations/Utility/UtilityInvigorationHealth",
      },
      oracleCurrent[1],
      oracleCurrent[2],
    ]);
  });
});
