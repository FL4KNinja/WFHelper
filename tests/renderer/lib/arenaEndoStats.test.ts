import { describe, expect, it } from "vitest";

import type { ArenaEndoRunRecord } from "../../../config/shared/arenaEndoTypes.js";
import {
  arenaEndoBenchmark,
  arenaEndoBucketKey,
  arenaEndoFilterRuns,
  arenaEndoStratTag,
  arenaEndoSummaryStats,
  estimateHostExpectedEndo,
} from "../../../src/lib/arenaEndoStats.js";

function makeRun(id: string, overrides: Partial<ArenaEndoRunRecord> = {}): ArenaEndoRunRecord {
  return {
    id,
    startedAt: 1_700_000_000_000,
    endedAt: 1_700_000_060_000,
    durationSec: 60,
    role: "HOST",
    node: "SolNode183_Hard",
    t0: 100,
    outcome: "SUCCEEDED",
    mode: "REIN",
    boosterDetectedLocal: true,
    firstEndoIconSec: 12,
    deaths: [],
    logFile: `${id}.log.gz`,
    logSizeBytes: 1024,
    endReason: "completed",
    source: "live",
    spawns: {
      waves: [],
      totalChamps: 32,
      zuraCount: 3,
      subSpawns: { hyekkas: 0, drones: 0, decoys: 0, turrets: 0 },
      optimalWaveCount: 4,
      waveEfficiencyDelta: 0,
      prekillCandidate: false,
      minBuggedKills: 0,
      highAddBugRisk: false,
    },
    loadoutAudit: {
      despoilCount: 1,
      nekrosRegenEquipped: [true],
      pilferingDome: true,
      hasPrismaSkana: true,
      hasAkariusRipkas: false,
      hasReave: false,
      glaxionViralOnly: false,
      arcaneAcceleration: true,
      warnings: [],
    },
    ...overrides,
  };
}

describe("arenaEndoStats", () => {
  it("computes strat tags and bucket keys", () => {
    expect(arenaEndoStratTag(makeRun("1"))).toBe("Prisma Skana");
    expect(
      arenaEndoStratTag(
        makeRun("2", {
          loadoutAudit: {
            ...makeRun("1").loadoutAudit!,
            hasReave: true,
          },
        }),
      ),
    ).toBe("Reave Khora");
    expect(
      arenaEndoStratTag(
        makeRun("3", {
          loadoutAudit: {
            ...makeRun("1").loadoutAudit!,
            hasPrismaSkana: false,
            hasAkariusRipkas: true,
          },
        }),
      ),
    ).toBe("Akarius + Ripkas");
    expect(arenaEndoStratTag(makeRun("4", { endoStyle: "Ripkas Duo" }))).toBe("Ripkas Duo");
    const { loadoutAudit: _droppedAudit, ...plainRun } = makeRun("5");
    void _droppedAudit;
    expect(arenaEndoStratTag(plainRun)).toBe("");
    expect(arenaEndoBucketKey(makeRun("1"))).toBe("REIN|32|3|prisma skana");
    expect(arenaEndoBucketKey(makeRun("5", { endoStyle: "Reave Khora" }))).toBe(
      "REIN|32|3|reave khora",
    );
    expect(arenaEndoBucketKey(plainRun)).toBe("REIN|32|3|default");
  });

  it("benchmarks completed runs against rolling median in the same bucket", () => {
    const r1 = makeRun("1", { ocr: { endoTotal: 3000 } });
    const r2 = makeRun("2", { ocr: { endoTotal: 3500 } });
    const r3 = makeRun("3", { ocr: { endoTotal: 4200 } });
    const otherBucket = makeRun("4", {
      mode: "NON_REIN",
      ocr: { endoTotal: 9000 },
    });

    const bench = arenaEndoBenchmark(r3, [r1, r2, r3, otherBucket]);
    expect(bench).toEqual({
      bucketKey: "REIN|32|3|prisma skana",
      sampleSize: 3,
      medianEndo: 3500,
      deltaPct: 20,
      percentile: 100,
    });
  });

  it("filters runs and summarizes completed metrics", () => {
    const r1 = makeRun("1", {
      durationSec: 60,
      ocr: { endoTotal: 3000, modifier: "TE" },
      tags: ["SquadA"],
    });
    const r2 = makeRun("2", {
      durationSec: 120,
      mode: "NON_REIN",
      ocr: { endoTotal: 2000, modifier: "RAD" },
    });
    const r3 = makeRun("3", { outcome: "ABORTED", role: "CLIENT", mode: "UNKNOWN" });
    const r4 = makeRun("4", { outcome: "SUCCEEDED", role: "HOST", mode: "REIN" });

    expect(
      arenaEndoFilterRuns([r1, r2, r3], {
        role: "HOST",
        outcome: "SUCCEEDED",
        modifier: "TE",
        tag: "squada",
        showDuplicates: false,
      }),
    ).toEqual([r1]);

    expect(
      arenaEndoFilterRuns([r1, r2, r3, r4], {
        role: "all",
        outcome: "all",
        modifier: "REIN",
        tag: "",
        showDuplicates: false,
      }),
    ).toEqual([r4]);

    expect(arenaEndoSummaryStats([r1, r2, r3])).toEqual({
      totalRuns: 3,
      completedRuns: 2,
      reinRuns: 1,
      nonReinRuns: 1,
      avgDurationSec: 90,
      avgEndo: 2500,
      avgEndoPerMin: 2000,
      avgWaveEfficiencyDelta: 0,
    });
  });

  it("estimates expected endo for completed host runs using actual spawns, Dhurnam, and EoM reward EV", () => {
    expect(estimateHostExpectedEndo(makeRun("client", { role: "CLIENT" }))).toBeNull();
    expect(estimateHostExpectedEndo(makeRun("aborted", { outcome: "ABORTED" }))).toBeNull();

    const makeWave = (index: number, archetypes: string[]) => ({
      index,
      startSec: index * 10,
      champCount: archetypes.length,
      archetypes,
      firstMonitoredTicking: 0,
      estDeathSec: null,
      ttkSec: null,
      disrupted: false,
    });

    const fullAudit = {
      ...makeRun("audit").loadoutAudit!,
      despoilCount: 2,
      pilferingDome: true,
      hasReave: true,
    };

    // 25 normal kills (20+5), full meta, booster: 25 * 57.236 * 0.8 * 2.649 + 55 = 3087.35 -> 3087
    const nonRein25 = makeRun("25", {
      mode: "NON_REIN",
      boosterDetectedLocal: true,
      spawns: { ...makeRun("25").spawns!, totalChamps: 25, waves: [] },
      loadoutAudit: fullAudit,
    });
    expect(estimateHostExpectedEndo(nonRein25)).toEqual({
      expected: 3087,
      low: Math.round(3087 * 0.85),
      high: Math.round(3087 * 1.15),
      effectiveKills: 25,
      dhurnamKills: 0,
      deltaPct: null,
    });

    // 29 normal kills (24+5), full meta, booster: 29 * 57.236 * 0.8 * 2.649 + 55 = 3572.53 -> 3573
    const nonRein29 = makeRun("29", {
      mode: "NON_REIN",
      boosterDetectedLocal: true,
      spawns: { ...makeRun("29").spawns!, totalChamps: 29, waves: [] },
      loadoutAudit: fullAudit,
    });
    expect(estimateHostExpectedEndo(nonRein29)?.expected).toBe(3573);

    // 32 normal kills (24+8 REIN), full meta, booster: 32 * 57.236 * 0.8 * 2.649 + 55 = 3936.41 -> 3936
    const rein32 = makeRun("32", {
      mode: "REIN",
      boosterDetectedLocal: true,
      spawns: { ...makeRun("32").spawns!, totalChamps: 32, waves: [] },
      loadoutAudit: fullAudit,
      ocr: { endoTotal: 4330 },
    });
    expect(estimateHostExpectedEndo(rein32)).toEqual({
      expected: 3936,
      low: Math.round(3936 * 0.85),
      high: Math.round(3936 * 1.15),
      effectiveKills: 32,
      dhurnamKills: 0,
      deltaPct: 10,
    });

    // 25 kills with 5 Dhurnam: (20 * 45.7888 + 5 * 23.6632) * 2.649 + 55 = 2794.31 -> 2794
    const dhurnam25 = makeRun("dhurnam-25", {
      mode: "NON_REIN",
      boosterDetectedLocal: true,
      spawns: {
        ...makeRun("dhurnam-25").spawns!,
        totalChamps: 25,
        waves: [
          makeWave(1, ["Dhurnam", "Zura", "Nok", "Gorth", "Reth"]),
          makeWave(2, ["Dhurnam", "Dhurnam", "Dhurnam", "Dhurnam", "Garesh"]),
        ],
      },
      loadoutAudit: fullAudit,
    });
    expect(estimateHostExpectedEndo(dhurnam25)).toMatchObject({
      expected: 2794,
      effectiveKills: 25,
      dhurnamKills: 5,
    });

    // 32 REIN kills with 4 Dhurnam: (28 * 45.7888 + 4 * 23.6632) * 2.649 + 55 = 3701.98 -> 3702
    const dhurnam32 = makeRun("dhurnam-32", {
      mode: "REIN",
      boosterDetectedLocal: true,
      spawns: {
        ...makeRun("dhurnam-32").spawns!,
        totalChamps: 32,
        waves: [makeWave(1, ["Dhurnam", "Dhurnam", "Dhurnam", "Dhurnam", "Zura", "Nok", "Gorth", "Reth"])],
      },
      loadoutAudit: fullAudit,
    });
    expect(estimateHostExpectedEndo(dhurnam32)).toMatchObject({
      expected: 3702,
      effectiveKills: 32,
      dhurnamKills: 4,
    });

    // Add-bugged 22 kills, no booster, 1.25 parts: 22 * 57.236 * 0.4 * 2.325 + 55 = 1226.05 -> 1226
    const base = makeRun("base", {
      boosterDetectedLocal: false,
      spawns: {
        ...makeRun("base").spawns!,
        totalChamps: 22,
        minBuggedKills: 3,
      },
      loadoutAudit: {
        ...makeRun("base").loadoutAudit!,
        despoilCount: 1,
        pilferingDome: true,
        hasReave: false,
        hasAkariusRipkas: false,
      },
    });
    expect(estimateHostExpectedEndo(base)).toEqual({
      expected: 1226,
      low: Math.round(1226 * 0.85),
      high: Math.round(1226 * 1.15),
      effectiveKills: 22,
      dhurnamKills: 0,
      deltaPct: null,
    });

    // Khora with Ripkas (no Reave) uses 1.85 partsPerCorpse: 32 * 45.7888 * 2.649 + 55 = 3936
    const khoraRipkas = makeRun("khora-ripkas", {
      boosterDetectedLocal: true,
      loadoutAudit: {
        ...makeRun("khora-ripkas").loadoutAudit!,
        despoilCount: 1,
        pilferingDome: true,
        hasReave: false,
        khoraHasRipkas: true,
        hasAkariusRipkas: false,
      },
    });
    expect(estimateHostExpectedEndo(khoraRipkas)?.expected).toBe(3936);

    // Non-Khora with Akarius+Ripkas (no Reave, khoraHasRipkas false) uses 1.25: 32 * 45.7888 * 2.325 + 55 = 3462
    const nidusRipkas = makeRun("nidus-ripkas", {
      boosterDetectedLocal: true,
      loadoutAudit: {
        ...makeRun("nidus-ripkas").loadoutAudit!,
        despoilCount: 1,
        pilferingDome: true,
        hasReave: false,
        khoraHasRipkas: false,
        hasAkariusRipkas: true,
      },
    });
    expect(estimateHostExpectedEndo(nidusRipkas)?.expected).toBe(3462);
  });
});
