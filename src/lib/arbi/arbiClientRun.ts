import { isClientRun, isUnmeasuredClientRun } from "../../../config/shared/arbiTypes.js";
import type { ArbiRunRecord } from "../../types/ipc.js";

export { isClientRun, isUnmeasuredClientRun };

/** Stands in for any number only the host's log can supply. Same dash the
 * list already uses for a missing Vitus value. */
const ARBI_HOST_ONLY_PLACEHOLDER = "–";

/** A drone or enemy count, or the placeholder when a client run has no net telemetry. */
export function arbiHostCount(run: ArbiRunRecord, value: number): string {
  return isUnmeasuredClientRun(run) ? ARBI_HOST_ONLY_PLACEHOLDER : value.toLocaleString();
}

type ArbiKpiKey = "drones" | "enemies" | "kpd" | "duration" | "interval" | "vpm" | "vitus";

/** Summary tiles for the run detail, in display order. An unmeasured client run keeps only
 * what its own log measured, so it gets no tile that would read as zero; the Vitus the
 * player typed in is theirs and adds a total and, with a duration, a rate. */
export function arbiKpiKeys(run: ArbiRunRecord): ArbiKpiKey[] {
  if (isUnmeasuredClientRun(run)) {
    if (run.vitusActual === null) return ["duration"];
    return run.durationSec > 0 ? ["duration", "vitus", "vpm"] : ["duration", "vitus"];
  }
  if (run.stats) return ["drones", "enemies", "kpd", "duration", "interval", "vpm"];
  // Survival and Excavation hosts get no model, but the Vitus typed in still has a rate.
  if (run.vitusActual === null) return ["drones", "enemies", "duration"];
  return run.durationSec > 0
    ? ["drones", "enemies", "duration", "vitus", "vpm"]
    : ["drones", "enemies", "duration", "vitus"];
}

/** Which blocks of the run detail apply. */
export function arbiDetailSections(run: ArbiRunRecord): {
  /** Charts and panels built from enemy telemetry (host or client net logs). */
  charts: boolean;
  /** The note explaining where counts came from. */
  confidence: boolean;
  /** The note explaining why enemy telemetry blocks are missing. */
  clientNotice: boolean;
  /** The panel where the player records the Vitus the run earned. Every run gets it: a run
   * with no stats (an unmeasured client run, a host Survival) has no model to compare it with,
   * but its total still feeds the list, the filter and Compare. */
  vitusEntry: boolean;
} {
  const unmeasured = isUnmeasuredClientRun(run);
  return {
    charts: !unmeasured && run.stats !== null,
    confidence: !unmeasured,
    clientNotice: unmeasured,
    vitusEntry: true,
  };
}
