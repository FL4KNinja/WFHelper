import { describe, expect, it } from "vitest";

import {
  currentWeeklyResetStartUtcMs,
  isAcrithisStockReported,
  parseAcrithisOfferingsWikitext,
  parseUtcCalendarDateMs,
} from "../../../../config/shared/acrithisStock.js";
import {
  resetAcrithisStockCacheForTest,
  resolveAcrithisItems,
} from "../../../../src/lib/world/acrithisStock.js";
import type { ItemDbEntry } from "../../../../src/types/inventory.js";

const SAMPLE_WIKITEXT = `<!-- Valid item names for AcrithisItem1–5 below (must match exactly, including capitalization):
Orokin Reactor
{{#vardefine:AcrithisObserved|December 1, 2020}}
{{#vardefine:AcrithisItem1|Fake Commented Item}}
-->{{#vardefine:AcrithisObserved|December 21, 2026}}<!--
-->{{#vardefine:AcrithisItem1|Orokin Catalyst}}<!--
-->{{#vardefine:AcrithisItem2|10,000 Kuva}}<!--
-->{{#vardefine:AcrithisItem3|Pistol Riven Mod}}<!--
-->{{#vardefine:AcrithisItem4|Shotgun Riven Mod}}<!--
-->{{#vardefine:AcrithisItem5|Rifle Riven Mod}}<!--
--><noinclude>
This page holds Acrithis's currently reported Weekly Rotation items.
</noinclude>`;

const SAMPLE_DB: Record<string, ItemDbEntry> = {
  "/Lotus/Types/Items/MiscItems/OrokinCatalyst": {
    name: "Orokin Catalyst",
    imageUrl: "https://example.com/catalyst.png",
  },
  "/Lotus/Types/Items/MiscItems/Kuva": {
    name: "Kuva",
    imageUrl: "https://example.com/kuva.png",
  },
};

describe("acrithisStock shared parser", () => {
  it("parses UTC calendar dates accurately without timezone shift", () => {
    expect(parseUtcCalendarDateMs("December 21, 2026")).toBe(Date.UTC(2026, 11, 21));
    expect(parseUtcCalendarDateMs("Dec 7, 2026")).toBe(Date.UTC(2026, 11, 7));
    expect(parseUtcCalendarDateMs("21 December 2026")).toBe(Date.UTC(2026, 11, 21));
    expect(parseUtcCalendarDateMs("2026-12-14")).toBe(Date.UTC(2026, 11, 14));
    expect(parseUtcCalendarDateMs("February 31, 2026")).toBeNull();
    expect(parseUtcCalendarDateMs("")).toBeNull();
  });

  it("parses Acrithis/Current_Offerings wikitext and ignores HTML comments", () => {
    const doc = parseAcrithisOfferingsWikitext(SAMPLE_WIKITEXT, 1234);
    expect(doc).toEqual({
      observedRaw: "December 21, 2026",
      observedUtcMs: Date.UTC(2026, 11, 21),
      items: [
        "Orokin Catalyst",
        "10,000 Kuva",
        "Pistol Riven Mod",
        "Shotgun Riven Mod",
        "Rifle Riven Mod",
      ],
      fetchedAt: 1234,
    });
  });

  it("supports the AcrithisOserved fallback and rejects malformed wikitext", () => {
    const doc = parseAcrithisOfferingsWikitext(
      "{{#vardefine:AcrithisOserved|December 14, 2026}}{{#vardefine:AcrithisItem1|Forma}}",
      5678,
    );
    expect(doc).toEqual({
      observedRaw: "December 14, 2026",
      observedUtcMs: Date.UTC(2026, 11, 14),
      items: ["Forma"],
      fetchedAt: 5678,
    });
    expect(parseAcrithisOfferingsWikitext("<html>challenge</html>")).toBeNull();
    expect(parseAcrithisOfferingsWikitext("{{#vardefine:AcrithisObserved|invalid}}")).toBeNull();
    expect(
      parseAcrithisOfferingsWikitext("{{#vardefine:AcrithisObserved|December 21, 2026}}"),
    ).toBeNull();
  });

  it("marks previous week reports as unreported starting Monday 00:00 UTC", () => {
    expect(currentWeeklyResetStartUtcMs(Date.UTC(2026, 11, 13, 23, 59, 59))).toBe(
      Date.UTC(2026, 11, 7),
    );
    expect(currentWeeklyResetStartUtcMs(Date.UTC(2026, 11, 14, 0, 0, 0))).toBe(
      Date.UTC(2026, 11, 14),
    );

    const dec7Doc = parseAcrithisOfferingsWikitext(
      "{{#vardefine:AcrithisObserved|December 7, 2026}}{{#vardefine:AcrithisItem1|Forma}}",
    );
    const dec14Doc = parseAcrithisOfferingsWikitext(
      "{{#vardefine:AcrithisObserved|December 14, 2026}}{{#vardefine:AcrithisItem1|Forma}}",
    );

    expect(isAcrithisStockReported(dec7Doc, Date.UTC(2026, 11, 13, 23, 59, 59))).toBe(true);
    expect(isAcrithisStockReported(dec7Doc, Date.UTC(2026, 11, 14, 0, 0, 0))).toBe(false);
    expect(isAcrithisStockReported(dec14Doc, Date.UTC(2026, 11, 14, 0, 0, 0))).toBe(true);
    expect(isAcrithisStockReported(null, Date.UTC(2026, 11, 14, 0, 0, 0))).toBe(false);
  });

  it("resolves icons and uniqueNames including bundle quantities like 10,000 Kuva", () => {
    resetAcrithisStockCacheForTest();
    expect(resolveAcrithisItems(["Orokin Catalyst", "10,000 Kuva", "Unknown"], SAMPLE_DB)).toEqual([
      {
        name: "Orokin Catalyst",
        imageUrl: "https://example.com/catalyst.png",
        uniqueName: "/Lotus/Types/Items/MiscItems/OrokinCatalyst",
      },
      {
        name: "10,000 Kuva",
        imageUrl: "https://example.com/kuva.png",
        uniqueName: "/Lotus/Types/Items/MiscItems/Kuva",
      },
      {
        name: "Unknown",
        imageUrl: "",
        uniqueName: "",
      },
    ]);

    const [riven] = resolveAcrithisItems(["Pistol Riven Mod"], {
      "/Lotus/Upgrades/Mods/Randomized/PlayerMeleeWeaponRandomModRare": {
        name: "Pistol Riven Mod",
        category: "Mod",
        imageUrl: "https://example.com/white-mod.png",
      },
    });
    expect(riven.name).toBe("Pistol Riven Mod");
    expect(riven.imageUrl).toContain("RivenTemplate.png");
  });
});
