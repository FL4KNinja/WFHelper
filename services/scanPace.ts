import { performance } from "node:perf_hooks";

import {
  DEFAULT_SCAN_PROFILE,
  SCAN_REST_RATIO,
  type ScanProfile,
} from "../config/shared/scanProfile";

/** One rest never runs longer than this, so a stalled read cannot park a scan. */
export const MAX_REST_MS = 500;

let profile: ScanProfile = DEFAULT_SCAN_PROFILE;

export function setScanProfile(next: ScanProfile): void {
  profile = next;
}

interface ScanPacer {
  /** Call after each chunk. Rests in proportion to the work since the last call;
   *  a full-speed profile returns without waiting. */
  rest(): Promise<void>;
}

/** The profile is read on every rest, so a change applies to a scan in flight. */
export function createScanPacer(
  now: () => number = () => performance.now(),
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): ScanPacer {
  let since = now();
  return {
    async rest() {
      const ratio = SCAN_REST_RATIO[profile];
      const worked = now() - since;
      if (ratio > 0 && worked > 0) await sleep(Math.min(MAX_REST_MS, worked * ratio));
      since = now();
    },
  };
}
