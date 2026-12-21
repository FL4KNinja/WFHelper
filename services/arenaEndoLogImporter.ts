import { withScope } from "./logger";
import { createArenaEndoParser } from "./arenaEndoParser";
import type { ArenaEndoParsedRun } from "./arenaEndoParser";
import { addImportedArenaEndoRunFromFile } from "./arenaEndoTracker";
import { importEeLogSegments } from "./eeLogSegmentImporter";
import type { SegmentImportOptions } from "./eeLogSegmentImporter";
import type {
  ArenaEndoImportResult,
  ArenaEndoRunEndReason,
  ArenaEndoRunRecord,
} from "../config/shared/arenaEndoTypes";

const log = withScope("arenaEndoLogImporter");

export async function importArenaEndoLog(
  filePath: string,
  options: SegmentImportOptions = {},
): Promise<ArenaEndoImportResult> {
  return importEeLogSegments<ArenaEndoParsedRun, ArenaEndoRunEndReason, ArenaEndoRunRecord>(
    filePath,
    {
      log,
      label: "[ArenaEndo]",
      tempPrefix: "wfhelper-arena-endo-import-",
      defaultReason: "imported",
      createParser: createArenaEndoParser,
      runStartSec: (parsed) => parsed.runStartSec,
      addRun: addImportedArenaEndoRunFromFile,
    },
    options,
  );
}
