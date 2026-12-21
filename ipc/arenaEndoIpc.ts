import { assertMainRendererSender, handleAuthorized } from "./ipcSecurity";
import { asRunId, registerRunTrackerIpc } from "./runTrackerIpc";
import * as arenaEndoTracker from "../services/arenaEndoTracker";
import { importArenaEndoLog } from "../services/arenaEndoLogImporter";
import {
  ARENA_ENDO_MODIFIERS,
  type ArenaEndoAnnotationPatch,
  type ArenaEndoImportResult,
  type ArenaEndoModifier,
  type ArenaEndoRunsPayload,
} from "../config/shared/arenaEndoTypes";
import {
  ARENA_ENDO_GET_RUNS,
  ARENA_ENDO_REFRESH_RUNS,
  ARENA_ENDO_SET_TAGS,
  ARENA_ENDO_SET_NOTES,
  ARENA_ENDO_SET_ANNOTATIONS,
  ARENA_ENDO_DELETE_RUN,
  ARENA_ENDO_DELETE_LOG,
  ARENA_ENDO_EXPORT_LOG,
  ARENA_ENDO_IMPORT_LOG,
  ARENA_ENDO_SHOW_LOG_IN_FOLDER,
} from "../config/shared/ipcChannels";
import { withScope } from "../services/logger";

const MAX_ENDO = 1_000_000;
const MAX_ENDO_STYLE_LEN = 48;
const VALID_MODIFIERS = new Set<string>([...ARENA_ENDO_MODIFIERS, "UNKNOWN"]);

function register(): void {
  registerRunTrackerIpc<ArenaEndoRunsPayload, ArenaEndoImportResult>({
    log: withScope("arenaEndoIpc"),
    label: "[ArenaEndo]",
    channels: {
      getRuns: ARENA_ENDO_GET_RUNS,
      refreshRuns: ARENA_ENDO_REFRESH_RUNS,
      setTags: ARENA_ENDO_SET_TAGS,
      setNotes: ARENA_ENDO_SET_NOTES,
      deleteRun: ARENA_ENDO_DELETE_RUN,
      deleteLog: ARENA_ENDO_DELETE_LOG,
      exportLog: ARENA_ENDO_EXPORT_LOG,
      importLog: ARENA_ENDO_IMPORT_LOG,
      showLogInFolder: ARENA_ENDO_SHOW_LOG_IN_FOLDER,
    },
    tracker: {
      getRuns: arenaEndoTracker.getArenaEndoRuns,
      getDiskUsageBytes: arenaEndoTracker.getArenaEndoDiskUsageBytes,
      awaitPendingSaves: arenaEndoTracker.awaitPendingArenaEndoSaves,
      setRunTags: arenaEndoTracker.setArenaEndoRunTags,
      setRunNotes: arenaEndoTracker.setArenaEndoRunNotes,
      deleteRun: arenaEndoTracker.deleteArenaEndoRun,
      deleteRunLog: arenaEndoTracker.deleteArenaEndoRunLog,
      getRunLogPath: arenaEndoTracker.getArenaEndoRunLogPath,
    },
    importLog: importArenaEndoLog,
    exportBaseName: (id) => `arena-endo_${id}`,
  });

  handleAuthorized(
    ARENA_ENDO_SET_ANNOTATIONS,
    assertMainRendererSender,
    (_event, id: unknown, rawPatch: unknown) => {
      const runId = asRunId(id);
      if (!runId || !rawPatch || typeof rawPatch !== "object" || Array.isArray(rawPatch)) {
        return null;
      }
      const record = rawPatch as Record<string, unknown>;
      const patch: ArenaEndoAnnotationPatch = {};

      if ("endoTotal" in record) {
        const value = record.endoTotal;
        if (value === null) {
          patch.endoTotal = null;
        } else if (
          typeof value === "number" &&
          Number.isFinite(value) &&
          value >= 0 &&
          value <= MAX_ENDO
        ) {
          patch.endoTotal = Math.round(value);
        } else {
          return null;
        }
      }

      if ("modifier" in record) {
        const value = record.modifier;
        if (value === null) {
          patch.modifier = null;
        } else if (typeof value === "string" && VALID_MODIFIERS.has(value)) {
          patch.modifier = value as ArenaEndoModifier;
        } else {
          return null;
        }
      }

      if ("endoStyle" in record) {
        const value = record.endoStyle;
        if (value === null) {
          patch.endoStyle = null;
        } else if (typeof value === "string" && value.trim().length <= MAX_ENDO_STYLE_LEN) {
          patch.endoStyle = value.trim() || null;
        } else {
          return null;
        }
      }

      return arenaEndoTracker.setArenaEndoAnnotations(runId, patch);
    },
  );
}

export { register };
