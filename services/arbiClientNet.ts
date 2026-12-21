import type {
  ArbiEnemyCount,
  ArbiInterval,
  ArbiSaturationBucket,
} from "../config/shared/arbiTypes";
import { ARBI_SATURATION_THRESHOLD, mergeIntervals } from "../config/shared/arbiMath";

export const NET_REUSE_HINT = "Reusing id=";
const NET_REUSE_RE =
  /Reusing id=(\d+), previously had ([^,]*), new object: ([^.]+)\.\s*Packet=(\d+)\s*\(seq=(\d+)\),\s*close xmit id\s*:\s*(\d+),\s*open transmit id\s*:\s*(\d+)/;

const PKT_MOD = 32768;
const PKT_WRAP_JUMP = 10000;
const PKT_TIMELINE_STRIDE = 8;

const AVATAR_SUFFIX = /Avatar(?:Leader|Lead)?$/;
const AGENT_SUFFIX = /Agent$/;
const CLIENT_DRONE_BASE = "CorpusEliteShieldDroneAvatar";
const CLIENT_NON_ENEMY =
  /^(Tenno|AdultOperator|CombatOperator|Operator|Drifter|KubrowPet|CatbrowPet|Kavat|Helminth|Sentinel|MoaPet|HoundPet|RJCrew|MushroomPassiveTenno|Light|Specter|Replicant|VoidClone|PodMinion|Ally|Turret|Dropship|Decoy|Maggot|Rumbler|RollerSpecter)/i;

const MAX_CORPSE_POOL = 10;
const SAT_CLOSE_LAG_SEC = 0.15;
const SAT_MAX_SEGMENT_SEC = 29;
const SAT_BUCKET_WIDTH = 3;
const SAT_MAX_COUNT = 30;
const SAT_WARMUP_SEC = 15;
const SAT_WARMUP_MIN_SPAN_SEC = 60;
const MIN_FLOOR_SAMPLES = 30;

const PRE_LOAD_GAP_SEQ = 15_000;
const PRE_LOAD_MAX_SEQ = 10_000;
const PRE_LOAD_SCAN_LIMIT = 25;
const MIN_SPLIT_GAP_SEQ = 5000;
const SPLIT_GAP_MEDIAN_FACTOR = 20;

interface ClassifiedAvatar {
  unitKey: string;
  isDrone: boolean;
}

interface SlotEntry {
  name: string;
  ts: number;
  pkt: number;
  absPkt: number;
}

interface PacketPoint {
  absPkt: number;
  ts: number;
}

interface EnemyRecord {
  unitKey: string;
  isDrone: boolean;
  spawnTs: number | null;
  absClosePkt: number | null;
  closeTs: number | null;
  openX: number | null;
}

interface ClientNetFinalizeOptions {
  startSec: number;
  rewardTimestamps: readonly number[];
  pauseIntervals: readonly ArbiInterval[];
  bucketWidth?: number;
  maxCount?: number;
  saturationThreshold?: number;
}

interface ClientNetSummary {
  drones: number;
  totalEnemies: number;
  droneTimestamps: number[];
  lastSpawnSec: number;
  saturationBuckets: ArbiSaturationBucket[];
  rotationSaturationPct: (number | null)[];
  enemyComposition: ArbiEnemyCount[];
  saturationStartMin: number;
}

interface ClientNetTracker {
  feedReuseLine(line: string, ts: number): { isEnemy: boolean; isDrone: boolean } | null;
  hasData(): boolean;
  finalize(opts: ClientNetFinalizeOptions): ClientNetSummary | null;
}

export function humanizeUnitName(rawUnitKey: string): string {
  const stripped = rawUnitKey.replace(AVATAR_SUFFIX, "").replace(AGENT_SUFFIX, "");
  return stripped
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .trim();
}

function classifyClientAvatar(rawName: string): ClassifiedAvatar | null {
  const match = rawName.match(/^([A-Za-z_][A-Za-z0-9_]*?)(\d+)$/);
  if (!match) return null;
  const base = match[1];
  if (!AVATAR_SUFFIX.test(base)) return null;
  if (CLIENT_NON_ENEMY.test(base)) return null;
  return {
    unitKey: base.replace(AVATAR_SUFFIX, ""),
    isDrone: base === CLIENT_DRONE_BASE,
  };
}

function resolvePacketTimestamp(timeline: readonly PacketPoint[], target: number): number | null {
  const last = timeline.length - 1;
  if (last < 0 || target < timeline[0].absPkt || target > timeline[last].absPkt) return null;
  let lo = 0;
  let hi = last;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid].absPkt < target) lo = mid + 1;
    else hi = mid;
  }
  const hiPt = timeline[lo];
  if (lo === 0 || hiPt.absPkt === target) return hiPt.ts;
  const loPt = timeline[lo - 1];
  const span = hiPt.absPkt - loPt.absPkt;
  if (span <= 0) return hiPt.ts;
  return loPt.ts + ((target - loPt.absPkt) / span) * (hiPt.ts - loPt.ts);
}

function buildActiveSegments(
  startSec: number,
  endSec: number,
  pauses: readonly ArbiInterval[],
): ArbiInterval[] {
  const merged = mergeIntervals(pauses, { start: startSec, end: endSec });
  const segments: ArbiInterval[] = [];
  let cursor = startSec;
  for (const pause of merged) {
    if (pause.start > cursor) segments.push({ start: cursor, end: pause.start });
    cursor = Math.max(cursor, pause.end);
  }
  if (endSec > cursor) segments.push({ start: cursor, end: endSec });
  return segments;
}

function mapActiveOffset(segments: readonly ArbiInterval[], offsetSec: number): number {
  let remaining = Math.max(0, offsetSec);
  for (const seg of segments) {
    const len = seg.end - seg.start;
    if (remaining <= len) return seg.start + remaining;
    remaining -= len;
  }
  return segments[segments.length - 1].end;
}

function reconstructPreWrapTimestamps(
  enemies: Iterable<EnemyRecord>,
  firstReuseTs: number,
  firstReuseSeq: number,
  startSec: number,
  pauseIntervals: readonly ArbiInterval[],
): void {
  const preWrap: Array<EnemyRecord & { openX: number }> = [];
  for (const enemy of enemies) {
    if (enemy.spawnTs === null && enemy.openX !== null && enemy.openX < firstReuseSeq) {
      preWrap.push(enemy as EnemyRecord & { openX: number });
    }
  }
  if (preWrap.length === 0) return;

  preWrap.sort((a, b) => a.openX - b.openX);

  let preStartIdx = 0;
  const scanEnd = Math.min(PRE_LOAD_SCAN_LIMIT, preWrap.length);
  for (let i = 1; i < scanEnd; i++) {
    if (
      preWrap[i - 1].openX < PRE_LOAD_MAX_SEQ &&
      preWrap[i].openX - preWrap[i - 1].openX > PRE_LOAD_GAP_SEQ
    ) {
      preStartIdx = i;
    }
  }
  const active = preWrap.slice(preStartIdx);
  if (active.length === 0) return;

  const preEnd = Math.max(startSec, firstReuseTs);
  const prePauses = mergeIntervals(pauseIntervals, { start: startSec, end: preEnd });
  const timeSegs = buildActiveSegments(startSec, preEnd, prePauses);
  if (timeSegs.length === 0) {
    for (const enemy of active) enemy.spawnTs = startSec;
    return;
  }

  const splitIndices: number[] = [];
  if (prePauses.length > 0 && active.length > 10 && timeSegs.length === prePauses.length + 1) {
    const gaps: Array<{ idx: number; dx: number }> = [];
    for (let i = 1; i < active.length; i++) {
      gaps.push({ idx: i, dx: active[i].openX - active[i - 1].openX });
    }
    gaps.sort((a, b) => b.dx - a.dx);
    const medDx = Math.max(1, gaps[Math.floor(gaps.length / 2)].dx);
    const threshold = Math.max(MIN_SPLIT_GAP_SEQ, medDx * SPLIT_GAP_MEDIAN_FACTOR);
    for (const gap of gaps.slice(0, prePauses.length)) {
      if (gap.dx >= threshold) splitIndices.push(gap.idx);
    }
    splitIndices.sort((a, b) => a - b);
  }

  if (splitIndices.length === prePauses.length && timeSegs.length === splitIndices.length + 1) {
    const bounds = [0, ...splitIndices, active.length];
    for (let s = 0; s < timeSegs.length; s++) {
      const seg = timeSegs[s];
      const slice = active.slice(bounds[s], bounds[s + 1]);
      if (slice.length === 0) continue;
      const x0 = slice[0].openX;
      const x1 = s === timeSegs.length - 1 ? firstReuseSeq : slice[slice.length - 1].openX;
      const spanX = Math.max(1, x1 - x0);
      for (const enemy of slice) {
        enemy.spawnTs = seg.start + ((enemy.openX - x0) / spanX) * (seg.end - seg.start);
      }
    }
    return;
  }

  const totalActive = timeSegs.reduce((sum, seg) => sum + (seg.end - seg.start), 0);
  const x0 = active[0].openX;
  const spanX = Math.max(1, firstReuseSeq - x0);
  for (const enemy of active) {
    const frac = Math.max(0, Math.min(1, (enemy.openX - x0) / spanX));
    enemy.spawnTs = mapActiveOffset(timeSegs, frac * totalActive);
  }
}

function overlapsPause(start: number, end: number, pauses: readonly ArbiInterval[]): boolean {
  for (const p of pauses) {
    if (p.start < end && p.end > start) return true;
  }
  return false;
}

function emptySaturationBuckets(bucketWidth: number, maxCount: number): ArbiSaturationBucket[] {
  const count = Math.ceil(maxCount / bucketWidth);
  const out: ArbiSaturationBucket[] = [];
  for (let i = 0; i < count; i++) {
    const lo = i * bucketWidth;
    const isLast = i === count - 1;
    out.push({
      minCount: lo,
      label: isLast ? `${lo}+` : `${lo}-${lo + bucketWidth - 1}`,
      seconds: 0,
      pct: 0,
    });
  }
  return out;
}

function computeEstimatedSaturation(
  activeEnemies: readonly EnemyRecord[],
  firstReuseTs: number,
  rewardTimestamps: readonly number[],
  pauseIntervals: readonly ArbiInterval[],
  bucketWidth = SAT_BUCKET_WIDTH,
  maxCount = SAT_MAX_COUNT,
  saturationThreshold = ARBI_SATURATION_THRESHOLD,
): {
  buckets: ArbiSaturationBucket[];
  rotationSaturationPct: (number | null)[];
} {
  const buckets = emptySaturationBuckets(bucketWidth, maxCount);
  const rotTotal = new Array<number>(rewardTimestamps.length).fill(0);
  const rotAbove = new Array<number>(rewardTimestamps.length).fill(0);

  const events: Array<{ t: number; kind: 0 | 1 | 2 | 3 }> = [];
  let maxClosedSpawn = -Infinity;
  for (const enemy of activeEnemies) {
    if (
      enemy.spawnTs === null ||
      enemy.spawnTs < firstReuseTs ||
      enemy.closeTs === null ||
      enemy.closeTs < enemy.spawnTs
    ) {
      continue;
    }
    const closeT = Math.max(enemy.spawnTs, enemy.closeTs - SAT_CLOSE_LAG_SEC);
    if (enemy.spawnTs > maxClosedSpawn) maxClosedSpawn = enemy.spawnTs;
    // 0: non-drone spawn, 1: non-drone close, 2: drone spawn, 3: drone close
    events.push({ t: enemy.spawnTs, kind: enemy.isDrone ? 2 : 0 });
    events.push({ t: closeT, kind: enemy.isDrone ? 3 : 1 });
  }

  const warmup = maxClosedSpawn - firstReuseTs > SAT_WARMUP_MIN_SPAN_SEC ? SAT_WARMUP_SEC : 0;
  const satStart = firstReuseTs + warmup;
  if (events.length === 0 || !(maxClosedSpawn > satStart)) {
    return {
      buckets,
      rotationSaturationPct: rewardTimestamps.map(() => null),
    };
  }

  events.sort((a, b) => a.t - b.t);
  const pauses = mergeIntervals(pauseIntervals, { start: firstReuseTs, end: maxClosedSpawn });

  // Auto-detect the client corpse ring-buffer floor from the low tail of active non-drone slots.
  let ndFloor = 0;
  let evFloorIdx = 0;
  const floorSamples: number[] = [];
  for (let t = satStart; t < maxClosedSpawn; t += 1) {
    while (evFloorIdx < events.length && events[evFloorIdx].t <= t) {
      const k = events[evFloorIdx].kind;
      if (k === 0) ndFloor++;
      else if (k === 1) ndFloor--;
      evFloorIdx++;
    }
    if (ndFloor > 0 && !overlapsPause(t, t + 0.001, pauses)) floorSamples.push(ndFloor);
  }
  let corpseFloor = 0;
  if (floorSamples.length >= MIN_FLOOR_SAMPLES) {
    floorSamples.sort((a, b) => a - b);
    corpseFloor = Math.min(MAX_CORPSE_POOL, floorSamples[Math.floor(floorSamples.length * 0.05)]);
  }

  // Sample at non-drone spawns before increment to mirror host MonitoredTicking.
  let nd = 0;
  let dr = 0;
  const ndSamples: Array<{ t: number; val: number }> = [];
  const allSamples: Array<{ t: number; val: number }> = [];
  for (const ev of events) {
    if (ev.t >= satStart && ev.t <= maxClosedSpawn) {
      if (ev.kind === 0) ndSamples.push({ t: ev.t, val: Math.max(0, nd - corpseFloor) });
      if (ev.kind === 0 || ev.kind === 2) {
        allSamples.push({ t: ev.t, val: Math.max(0, nd - corpseFloor) + dr });
      }
    }
    if (ev.kind === 0) nd++;
    else if (ev.kind === 1) nd--;
    else if (ev.kind === 2) dr++;
    else dr--;
  }
  const samples = ndSamples.length >= 2 ? ndSamples : allSamples;

  let totalSec = 0;
  let rotIdx = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    const start = samples[i].t;
    const end = samples[i + 1].t;
    const dt = end - start;
    if (dt <= 0 || dt > SAT_MAX_SEGMENT_SEC) continue;
    if (overlapsPause(start, end, pauses)) continue;
    const val = samples[i].val;
    const bIdx = Math.min(buckets.length - 1, Math.floor(val / bucketWidth));
    buckets[bIdx].seconds += dt;
    totalSec += dt;

    const mid = (start + end) / 2;
    while (rotIdx < rewardTimestamps.length && rewardTimestamps[rotIdx] < mid) rotIdx++;
    if (rotIdx < rewardTimestamps.length) {
      rotTotal[rotIdx] += dt;
      if (val >= saturationThreshold) rotAbove[rotIdx] += dt;
    }
  }

  if (totalSec > 0) {
    for (const bucket of buckets) bucket.pct = (bucket.seconds / totalSec) * 100;
  }

  return {
    buckets,
    rotationSaturationPct: rewardTimestamps.map((_, i) =>
      rotTotal[i] > 0 ? (rotAbove[i] / rotTotal[i]) * 100 : null,
    ),
  };
}

export function createClientNetTracker(): ClientNetTracker {
  const pktTimeline: PacketPoint[] = [];
  const slots = new Map<number, SlotEntry>();
  const enemies = new Map<string, EnemyRecord>();

  let firstReuseTs: number | null = null;
  let firstReuseSeq = 0;
  let prevPkt = -1;
  let pktEpoch = 0;
  let lastPktPoint: PacketPoint | null = null;

  function getOrCreateEnemy(name: string, info: ClassifiedAvatar): EnemyRecord {
    let rec = enemies.get(name);
    if (!rec) {
      rec = {
        unitKey: info.unitKey,
        isDrone: info.isDrone,
        spawnTs: null,
        absClosePkt: null,
        closeTs: null,
        openX: null,
      };
      enemies.set(name, rec);
    }
    return rec;
  }

  function feedReuseLine(line: string, ts: number): { isEnemy: boolean; isDrone: boolean } | null {
    const match = line.match(NET_REUSE_RE);
    if (!match) return null;

    const id = parseInt(match[1], 10);
    const prev = match[2].trim();
    const next = match[3].trim();
    const pkt = parseInt(match[4], 10);
    const seq = parseInt(match[5], 10);
    const closeX = parseInt(match[6], 10);
    const openX = parseInt(match[7], 10);

    if (firstReuseTs === null && ts > 0) {
      firstReuseTs = ts;
      firstReuseSeq = seq;
    }

    if (prevPkt !== -1 && pkt < prevPkt - PKT_WRAP_JUMP) pktEpoch += PKT_MOD;
    const absPkt = pktEpoch + pkt;
    prevPkt = pkt;

    if (ts > 0) {
      const point: PacketPoint = { absPkt, ts };
      lastPktPoint = point;
      const last = pktTimeline[pktTimeline.length - 1];
      if (!last || absPkt - last.absPkt >= PKT_TIMELINE_STRIDE) pktTimeline.push(point);
    }

    let isEnemy = false;
    let isDrone = false;

    const prevSlot = slots.get(id);
    if (prev) {
      const prevInfo = classifyClientAvatar(prev);
      if (prevInfo) {
        isEnemy = true;
        if (prevInfo.isDrone) isDrone = true;
        const rec = getOrCreateEnemy(prev, prevInfo);
        if (prevSlot && prevSlot.name === prev) {
          const deltaPkt = (closeX - prevSlot.pkt + PKT_MOD) % PKT_MOD;
          rec.absClosePkt = prevSlot.absPkt + deltaPkt;
        } else if (rec.spawnTs === null) {
          rec.openX = openX;
        }
      }
    }

    const nextInfo = next ? classifyClientAvatar(next) : null;
    if (nextInfo) {
      isEnemy = true;
      if (nextInfo.isDrone) isDrone = true;
      slots.set(id, { name: next, ts, pkt, absPkt });
      const rec = getOrCreateEnemy(next, nextInfo);
      if (ts > 0) rec.spawnTs = ts;
      rec.openX = seq;
    } else {
      slots.delete(id);
    }

    return { isEnemy, isDrone };
  }

  function hasData(): boolean {
    return enemies.size > 0 && firstReuseTs !== null;
  }

  function finalize(opts: ClientNetFinalizeOptions): ClientNetSummary | null {
    if (firstReuseTs === null || enemies.size === 0) return null;

    if (lastPktPoint) {
      const tail = pktTimeline[pktTimeline.length - 1];
      if (!tail || lastPktPoint.absPkt > tail.absPkt) pktTimeline.push(lastPktPoint);
    }

    for (const enemy of enemies.values()) {
      if (enemy.absClosePkt !== null) {
        enemy.closeTs = resolvePacketTimestamp(pktTimeline, enemy.absClosePkt);
      }
    }

    reconstructPreWrapTimestamps(
      enemies.values(),
      firstReuseTs,
      firstReuseSeq,
      opts.startSec,
      opts.pauseIntervals,
    );

    const activeEnemies: EnemyRecord[] = [];
    const droneTimestamps: number[] = [];
    const comp = new Map<string, number>();
    let lastSpawnSec = firstReuseTs;

    for (const enemy of enemies.values()) {
      if (enemy.spawnTs === null) continue;
      activeEnemies.push(enemy);
      if (enemy.spawnTs > lastSpawnSec) lastSpawnSec = enemy.spawnTs;
      if (enemy.isDrone) droneTimestamps.push(enemy.spawnTs);
      const label = humanizeUnitName(enemy.unitKey);
      comp.set(label, (comp.get(label) ?? 0) + 1);
    }

    if (activeEnemies.length === 0) return null;

    droneTimestamps.sort((a, b) => a - b);

    const enemyComposition: ArbiEnemyCount[] = [...comp.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    const { buckets, rotationSaturationPct } = computeEstimatedSaturation(
      activeEnemies,
      firstReuseTs,
      opts.rewardTimestamps,
      opts.pauseIntervals,
      opts.bucketWidth,
      opts.maxCount,
      opts.saturationThreshold,
    );

    return {
      drones: droneTimestamps.length,
      totalEnemies: activeEnemies.length,
      droneTimestamps,
      lastSpawnSec,
      saturationBuckets: buckets,
      rotationSaturationPct,
      enemyComposition,
      saturationStartMin: Math.max(0, Math.round((firstReuseTs - opts.startSec) / 60)),
    };
  }

  return { feedReuseLine, hasData, finalize };
}
