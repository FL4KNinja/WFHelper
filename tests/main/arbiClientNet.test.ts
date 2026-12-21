import { describe, expect, it } from "vitest";

import { createClientNetTracker, humanizeUnitName } from "../../services/arbiClientNet";

function reuseLine(
  ts: number | null,
  id: number,
  prev: string,
  next: string,
  pkt: number,
  seq: number,
  closeX: number,
  openX: number,
): string {
  const prefix = ts === null ? "" : `${ts.toFixed(3)} Net [Info]: `;
  return (
    `${prefix}Reusing id=${id}, previously had ${prev}, new object: ${next}. ` +
    `Packet=${pkt} (seq=${seq}), close xmit id : ${closeX}, open transmit id : ${openX}, ` +
    `message crc: 1, old message crc: 2, was queued: 0`
  );
}

describe("humanizeUnitName", () => {
  it("strips Avatar/Leader/Lead/Agent suffixes and inserts spaces", () => {
    expect(humanizeUnitName("GasLaserCannonBipedAvatar")).toBe("Gas Laser Cannon Biped");
    expect(humanizeUnitName("GasLaserCannonBipedAvatarLeader")).toBe("Gas Laser Cannon Biped");
    expect(humanizeUnitName("GasShieldDroneAvatarLead")).toBe("Gas Shield Drone");
    expect(humanizeUnitName("CorpusEliteShieldDroneAgent")).toBe("Corpus Elite Shield Drone");
    expect(humanizeUnitName("GrineerLancer")).toBe("Grineer Lancer");
  });
});

describe("createClientNetTracker", () => {
  it("filters non-enemy avatars and merges Eximus Leader/Lead variants", () => {
    const tracker = createClientNetTracker();
    const lines = [
      reuseLine(100, 1, "", "TennoAvatar1", 10, 1000, 0, 0),
      reuseLine(100, 2, "", "KubrowPetAvatar2", 10, 1001, 0, 0),
      reuseLine(100, 3, "", "LotusCloneAvatar3", 10, 1002, 0, 0),
      reuseLine(100, 4, "", "PodMinionAvatarPrime4", 10, 1003, 0, 0),
      reuseLine(100, 5, "", "ShieldDroneAvatar5", 10, 1004, 0, 0),
      reuseLine(100, 6, "", "EliteEnemyShieldDroneAuraMod6", 10, 1005, 0, 0),
      reuseLine(101, 10, "", "CorpusEliteShieldDroneAvatar100", 20, 1010, 0, 0),
      reuseLine(102, 11, "", "GasLaserCannonBipedAvatar101", 30, 1020, 0, 0),
      reuseLine(103, 12, "", "GasLaserCannonBipedAvatarLeader102", 40, 1030, 0, 0),
      reuseLine(104, 13, "", "GasShieldDroneAvatarLead103", 50, 1040, 0, 0),
    ];
    for (const line of lines) {
      const m = line.match(/^(\d+\.\d+)/);
      tracker.feedReuseLine(line, m ? parseFloat(m[1]) : 0);
    }

    const res = tracker.finalize({ startSec: 100, rewardTimestamps: [200], pauseIntervals: [] });
    expect(res).not.toBeNull();
    expect(res?.drones).toBe(1);
    expect(res?.totalEnemies).toBe(6);
    expect(res?.enemyComposition).toEqual([
      { name: "Gas Laser Cannon Biped", count: 2 },
      { name: "Corpus Elite Shield Drone", count: 1 },
      { name: "Gas Shield Drone", count: 1 },
      { name: "Lotus Clone", count: 1 },
      { name: "Shield Drone", count: 1 },
    ]);
  });

  it("unwraps 15-bit Packet numbers when resolving close timestamps and saturation", () => {
    const tracker = createClientNetTracker();
    // Spawn before wrap at pkt=32760, close after wrap at pkt=10.
    tracker.feedReuseLine(
      reuseLine(200, 50, "", "CorpusEliteShieldDroneAvatar500", 32760, 5000, 0, 0),
      200,
    );
    tracker.feedReuseLine(reuseLine(201, 51, "", "AlloyPlate", 32765, 5001, 0, 0), 201);
    // Merged line without timestamp inherits caller ts=202.
    tracker.feedReuseLine(reuseLine(null, 52, "", "GasEliteSpacemanAvatar501", 2, 5002, 0, 0), 202);
    tracker.feedReuseLine(
      reuseLine(205, 50, "CorpusEliteShieldDroneAvatar500", "HealthIncrease", 10, 5010, 4, 5000),
      205,
    );
    tracker.feedReuseLine(
      reuseLine(210, 52, "GasEliteSpacemanAvatar501", "HealthIncrease", 20, 5020, 10, 5002),
      210,
    );

    const res = tracker.finalize({ startSec: 190, rewardTimestamps: [220], pauseIntervals: [] });
    expect(res).not.toBeNull();
    expect(res?.drones).toBe(1);
    expect(res?.totalEnemies).toBe(2);
    expect(res?.saturationBuckets).toHaveLength(10);
    expect(res?.saturationBuckets.some((b) => b.seconds > 0)).toBe(true);
    expect(res?.rotationSaturationPct).toHaveLength(1);
    expect(res?.rotationSaturationPct[0]).toBe(0);
  });

  it("reconstructs pre-wrap entities, drops load-in clusters, and splits across pauses", () => {
    const tracker = createClientNetTracker();
    // Load-in entity before a big openX jump (>15000) should be dropped.
    tracker.feedReuseLine(
      reuseLine(300, 1, "CorpusEliteShieldDroneAvatar10", "AlloyPlate", 100, 50000, 50, 200),
      300,
    );
    // Pre-wrap R1 entities (openX 20000..20200).
    for (let i = 0; i < 6; i++) {
      tracker.feedReuseLine(
        reuseLine(
          301 + i,
          10 + i,
          `GasEliteSpacemanAvatar${100 + i}`,
          "AlloyPlate",
          110 + i,
          50010 + i,
          60,
          20000 + i * 20,
        ),
        301 + i,
      );
    }
    tracker.feedReuseLine(
      reuseLine(307, 20, "CorpusEliteShieldDroneAvatar110", "AlloyPlate", 120, 50020, 65, 20140),
      307,
    );
    // Gap across pause [150, 170]: R2 entities start at openX 40000..40120.
    for (let i = 0; i < 5; i++) {
      tracker.feedReuseLine(
        reuseLine(
          308 + i,
          30 + i,
          `GasEliteSpacemanAvatar${200 + i}`,
          "AlloyPlate",
          130 + i,
          50030 + i,
          70,
          40000 + i * 20,
        ),
        308 + i,
      );
    }
    tracker.feedReuseLine(
      reuseLine(313, 40, "CorpusEliteShieldDroneAvatar210", "AlloyPlate", 140, 50040, 75, 40120),
      313,
    );

    const res = tracker.finalize({
      startSec: 100,
      rewardTimestamps: [150, 350],
      pauseIntervals: [{ start: 150, end: 170 }],
    });
    expect(res).not.toBeNull();
    // Pre-load drone #10 dropped; R1 drone #110 and R2 drone #210 kept.
    expect(res?.drones).toBe(2);
    expect(res?.totalEnemies).toBe(13);
    expect(res?.droneTimestamps[0]).toBeGreaterThanOrEqual(100);
    expect(res?.droneTimestamps[0]).toBeLessThanOrEqual(150);
    expect(res?.droneTimestamps[1]).toBeGreaterThanOrEqual(170);
    expect(res?.droneTimestamps[1]).toBeLessThanOrEqual(300);
    // First rotation fell before firstReuseTs (300) so its saturation share is null.
    expect(res?.rotationSaturationPct[0]).toBeNull();
  });

  it("returns null when no enemy reuse lines were seen", () => {
    const tracker = createClientNetTracker();
    tracker.feedReuseLine(reuseLine(100, 1, "AlloyPlate", "HealthIncrease", 10, 100, 5, 50), 100);
    expect(tracker.hasData()).toBe(false);
    expect(tracker.finalize({ startSec: 0, rewardTimestamps: [], pauseIntervals: [] })).toBeNull();
  });
});
