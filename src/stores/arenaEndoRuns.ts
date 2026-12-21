import { invoke, on } from "../lib/ipc.js";
import { createRunStore } from "./runStore.js";
import type { ArenaEndoAnnotationPatch } from "../../config/shared/arenaEndoTypes.js";
import type { ArenaEndoRunRecord } from "../types/ipc.js";

const store = createRunStore<ArenaEndoRunRecord>({
  fetch: () => invoke("getArenaEndoRuns"),
  refetch: () => invoke("refreshArenaEndoRuns"),
  subscribeSaved: (onRun) => on("arena-endo-run-saved", onRun),
  removeRun: (id) => invoke("deleteArenaEndoRun", id),
  removeRunLog: (id) => invoke("deleteArenaEndoRunLog", id),
});

export const arenaEndoRuns = store.runs;
export const arenaEndoDiskUsageBytes = store.diskUsageBytes;
export const arenaEndoRunsLoaded = store.loaded;

export const loadArenaEndoRuns = store.load;
export const refreshArenaEndoRuns = store.refresh;
export const subscribeArenaEndoRunSaved = store.subscribeSaved;
export const deleteArenaEndoRun = store.remove;
export const deleteArenaEndoRunLog = store.removeLog;

export async function updateArenaEndoTags(id: string, tags: string[]): Promise<void> {
  store.patch(await invoke("setArenaEndoRunTags", id, tags));
}

export async function updateArenaEndoNotes(id: string, notes: string): Promise<void> {
  store.patch(await invoke("setArenaEndoRunNotes", id, notes));
}

export async function updateArenaEndoAnnotations(
  id: string,
  patch: ArenaEndoAnnotationPatch,
): Promise<void> {
  store.patch(await invoke("setArenaEndoAnnotations", id, patch));
}
