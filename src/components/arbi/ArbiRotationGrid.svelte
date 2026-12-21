<script lang="ts">
  import { tr } from "../../lib/i18n.js";
  import ThemedPanel from "../ThemedPanel.svelte";
  import type { ArbiRunStats } from "../../types/ipc.js";
  import {
    dronesPerRotation,
    fiveMinuteIntervals,
    formatDuration,
    relativePerformanceHue,
    rotationClearCells,
  } from "../../lib/arbi/arbiChartData.js";

  export let stats: ArbiRunStats;
  export let intervalMode = false;

  $: intervals = intervalMode ? fiveMinuteIntervals(stats) : [];
  $: counts = intervalMode ? intervals.map((b) => b.drones) : dronesPerRotation(stats);
  $: durations = intervalMode
    ? intervals.map((b) => ({ durationSec: b.durationSec }))
    : rotationClearCells(stats);
  $: minVal = counts.length ? Math.min(...counts) : 0;
  $: maxVal = counts.length ? Math.max(...counts) : 0;
  $: avgVal = counts.length ? counts.reduce((sum, c) => sum + c, 0) / counts.length : 0;

  function color(count: number): string {
    if (count === maxVal) return "#00ff22";
    return `hsl(${relativePerformanceHue(count, minVal, maxVal)}, 100%, 50%)`;
  }
</script>

<ThemedPanel className="flex flex-col p-5">
  <h3 class="m-0 text-sm font-semibold uppercase tracking-wide text-text-secondary">
    {$tr("arbi.rotations.title")}
  </h3>
  <p class="mb-3 mt-1 text-xs text-text-muted">{$tr("arbi.rotations.desc")}</p>

  {#if counts.length === 0}
    <p class="py-4 text-center text-sm text-text-muted">–</p>
  {:else}
    <div
      class="grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-1.5"
      data-arbi-rotation-grid
    >
      {#each counts as count, i (i)}
        <div
          class="flex flex-col items-center justify-center rounded-sm bg-bg-raised px-1.5 py-1.5 leading-tight"
          title={intervalMode && intervals[i]
            ? intervals[i].label
            : $tr("arbi.rotations.round", { n: String(i + 1) })}
        >
          <span class="text-[10px] text-text-muted">
            {intervalMode && intervals[i] ? intervals[i].label : `R${i + 1}`}
          </span>
          <span class="text-sm font-bold" style="color:{color(count)}">{count}</span>
          {#if durations[i]}
            <span class="font-mono text-[10px] text-text-muted">
              {formatDuration(durations[i].durationSec)}
            </span>
          {/if}
        </div>
      {/each}
    </div>
    <p class="mt-3 text-xs text-text-muted">
      {$tr("arbi.rotations.summary", {
        low: String(minVal),
        avg: avgVal.toFixed(1),
        high: String(maxVal),
      })}
    </p>
  {/if}
</ThemedPanel>
