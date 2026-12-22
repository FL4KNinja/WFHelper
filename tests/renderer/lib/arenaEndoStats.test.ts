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

  it("estimates expected endo for completed host runs only", () => {
    expect(estimateHostExpectedEndo(makeRun("client", { role: "CLIENT" }))).toBeNull();
    expect(estimateHostExpectedEndo(makeRun("aborted", { outcome: "ABORTED" }))).toBeNull();

    // Full meta: 25 kills * (1 + 0.65 + 0.54 * 1.85) * 54 = 3576.15 -> 3576
    const meta = makeRun("meta", {
      boosterDetectedLocal: true,
      loadoutAudit: {
        ...makeRun("meta").loadoutAudit!,
        despoilCount: 2,
        pilferingDome: true,
        hasReave: true,
      },
      ocr: { endoTotal: 3934 },
    });
    expect(estimateHostExpectedEndo(meta)).toEqual({
      expected: 3576,
      low: Math.round(3576 * 0.85),
      high: Math.round(3576 * 1.15),
      effectiveKills: 25,
      deltaPct: 10,
    });

    // No booster, no gore/Reave, 3 bugged kills: 22 * (1 + 0.65 + 0.54 * 1.25) * 27 = 1381.05 -> 1381
    const base = makeRun("base", {
      boosterDetectedLocal: false,
      spawns: {
        ...makeRun("base").spawns!,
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
      expected: 1381,
      low: Math.round(1381 * 0.85),
      high: Math.round(1381 * 1.15),
      effectiveKills: 22,
      deltaPct: null,
    });

    // Khora with Ripkas (no Reave) uses 1.85 partsPerCorpse: 25 * (1 + 0.65 + 0.54 * 1.85) * 54 = 3576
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
    expect(estimateHostExpectedEndo(khoraRipkas)?.expected).toBe(3576);

    // Non-Khora with Akarius+Ripkas (no Reave, khoraHasRipkas false) uses 1.25: 25 * (1 + 0.65 + 0.54 * 1.25) * 54 = 3139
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
    expect(estimateHostExpectedEndo(nidusRipkas)?.expected).toBe(3139);
  });
});
