import { get, readonly, writable } from "svelte/store";
import type { DojoCatalogPayload } from "../../config/shared/dojoCatalogTypes.js";
import { invoke, on } from "../lib/ipc.js";

interface DojoCatalogState {
  status: "idle" | "loading" | "ready" | "error";
  data: DojoCatalogPayload | null;
  error: string | null;
}

const state = writable<DojoCatalogState>({ status: "idle", data: null, error: null });
export const dojoCatalog = readonly(state);

let inFlight: Promise<void> | null = null;
let invalidated = false;

async function pull(): Promise<void> {
  do {
    invalidated = false;
    try {
      const data = await Promise.resolve().then(() => invoke("getDojoCatalog"));
      if (invalidated) continue;
      inFlight = null;
      state.set({ status: "ready", data, error: null });
    } catch (error) {
      if (invalidated) continue;
      inFlight = null;
      state.set({
        status: "error",
        data: null,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  } while (invalidated);
}

function load(): Promise<void> {
  inFlight = pull();
  state.set({ status: "loading", data: null, error: null });
  return inFlight;
}

export function ensureDojoCatalog(): Promise<void> {
  if (inFlight) return inFlight;
  const { status } = get(state);
  if (status === "ready") return Promise.resolve();
  if (status === "idle") {
    on("item-db-updated", () => {
      if (inFlight) invalidated = true;
      else void load();
    });
  }
  return load();
}
