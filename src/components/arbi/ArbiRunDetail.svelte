<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { toBlob } from "html-to-image";

  import { tr } from "../../lib/i18n.js";
  import { dateFormat } from "../../stores/preferences.js";
  import { confirmWithDialog, invoke } from "../../lib/ipc.js";
  import { log } from "../../lib/log.js";
  import ThemedButton from "../ThemedButton.svelte";
  import ThemedPanel from "../ThemedPanel.svelte";
  import SummaryStrip, { type SummaryStripItem } from "../SummaryStrip.svelte";
  import ArbiVitusPanel from "./ArbiVitusPanel.svelte";
  import ArbiSaturationChart from "./ArbiSaturationChart.svelte";
  import ArbiClearMap from "./ArbiClearMap.svelte";
  import ArbiDpmChart from "./ArbiDpmChart.svelte";
  import ArbiRotationGrid from "./ArbiRotationGrid.svelte";
  import ArbiTimeline from "./ArbiTimeline.svelte";
  import ArbiDroneCadenceChart from "./ArbiDroneCadenceChart.svelte";
  import ArbiEnemyComposition from "./ArbiEnemyComposition.svelte";
  import ArbiSpawnMap from "./ArbiSpawnMap.svelte";
  import type { ArbiRunRecord } from "../../types/ipc.js";
  import { deleteArbiRun, updateArbiNotes, updateArbiTags } from "../../stores/arbiRuns.js";
  import {
    ARBI_COPY_CARD_KEYS,
    arbiCopyImageCards,
    hideAnalyzerNames,
    type ArbiCopyCardKey,
  } from "../../lib/arbi/analyzerPrefs.js";
  import {
    formatDuration,
    formatRunDate,
    isFiveMinuteIntervalRun,
    missionKindLabel,
    saturationThresholdFor,
  } from "../../lib/arbi/arbiChartData.js";
  import { ARBI_MISSION_TYPE_KEYS } from "../../lib/arbi/arbiLabels.js";
  import { hasCadenceData } from "../../lib/arbi/arbiCadence.js";
  import { isIncompleteRun } from "../../lib/arbi/arbiCompare.js";
  import {
    arbiDetailSections,
    arbiKpiKeys,
    isClientRun,
    isUnmeasuredClientRun,
  } from "../../lib/arbi/arbiClientRun.js";
  import { arbiPersonalBest, type ArbiTrendMetric } from "../../lib/arbi/arbiTrends.js";
  import type { MessageKey } from "../../lib/i18n.js";
  import type { ArbiRunEndReason } from "../../../config/shared/arbiTypes.js";

  export let run: ArbiRunRecord;
  export let onBack: () => void;
  /** Runs in the list's current filter/sort order; drives previous/next. */
  export let orderedRuns: ArbiRunRecord[] = [];
  /** Every known run, for the personal-best pool. */
  export let allRuns: ArbiRunRecord[] = [];
  export let onNavigate: (id: string) => void = () => {};

  let captureEl: HTMLElement | null = null;
  let copyState: "idle" | "busy" | "done" = "idle";
  let saveBusy = false;
  let copySettingsOpen = false;
  let copySettingsWrap: HTMLElement | null = null;
  // The exported image gets a title header the on-screen view already shows above.
  let capturing = false;

  const COPY_CARD_LABEL_KEYS: Record<ArbiCopyCardKey, MessageKey> = {
    kpi: "arbi.copyCard.kpi",
    vitus: "arbi.vitus.title",
    saturation: "arbi.saturation.title",
    dpm: "arbi.dpm.title",
    rotations: "arbi.rotations.title",
    timeline: "arbi.cadence.title",
    cadence: "arbi.droneCadence.title",
    clearMap: "arbi.clearMap.rotation.title",
    composition: "arbi.composition.title",
    spawnMap: "arbi.spawnMap.title",
  };

  function toggleCopyCard(key: ArbiCopyCardKey, checked: boolean): void {
    arbiCopyImageCards.update((current) => ({ ...current, [key]: checked }));
  }

  function handleWindowClick(e: MouseEvent): void {
    if (!copySettingsOpen || !copySettingsWrap) return;
    if (e.target instanceof Node && !copySettingsWrap.contains(e.target)) {
      copySettingsOpen = false;
    }
  }

  function handleWindowKeydown(e: KeyboardEvent): void {
    if (copySettingsOpen && e.key === "Escape") {
      copySettingsOpen = false;
    }
  }

  $: stats = run.stats;
  $: intervalMode = isFiveMinuteIntervalRun(run);
  $: saturationThreshold = saturationThresholdFor(run);
  $: visibleCards = $arbiCopyImageCards;
  $: shown = {
    kpi: !capturing || visibleCards.kpi,
    vitus: !capturing || visibleCards.vitus,
    saturation: !capturing || visibleCards.saturation,
    dpm: !capturing || visibleCards.dpm,
    rotations: !capturing || visibleCards.rotations,
    timeline: !capturing || visibleCards.timeline,
    cadence: !capturing || visibleCards.cadence,
    clearMap: !capturing || visibleCards.clearMap,
    composition: !capturing || visibleCards.composition,
    spawnMap: !capturing || visibleCards.spawnMap,
  };
  $: showTopChartGrid = shown.vitus || shown.saturation || shown.dpm || shown.rotations;
  $: showLowerChartGrid = shown.cadence || shown.clearMap;

  $: runIndex = orderedRuns.findIndex((entry) => entry.id === run.id);
  $: prevRun = runIndex > 0 ? orderedRuns[runIndex - 1] : null;
  $: nextRun =
    runIndex >= 0 && runIndex < orderedRuns.length - 1 ? orderedRuns[runIndex + 1] : null;

  $: pbRows = arbiPersonalBest(run, allRuns);

  $: typeLabel = missionKindLabel(run) ?? $tr(ARBI_MISSION_TYPE_KEYS[run.missionType]);

  const END_REASON_KEYS: Record<ArbiRunEndReason, MessageKey> = {
    "mission-end": "arbi.end.mission-end",
    aborted: "arbi.end.aborted",
    "new-mission": "arbi.end.new-mission",
    "log-truncated": "arbi.end.log-truncated",
    "app-quit": "arbi.end.app-quit",
    inactivity: "arbi.end.inactivity",
    imported: "common.imported",
  };
  $: endReasonLabel = $tr(END_REASON_KEYS[run.endReason]);

  $: vitusPerMin =
    run.vitusActual !== null && run.durationSec > 0
      ? (run.vitusActual / (run.durationSec / 60)).toFixed(2)
      : null;

  $: sections = arbiDetailSections(run);

  $: kpiItems = ((): SummaryStripItem[] => {
    const items: SummaryStripItem[] = [];
    for (const key of arbiKpiKeys(run)) {
      if (key === "drones") {
        items.push({ key, label: $tr("arbi.kpi.drones"), value: run.drones.toLocaleString() });
      } else if (key === "enemies") {
        items.push({
          key,
          label: $tr("arbi.kpi.totalEnemies"),
          value: run.totalEnemies.toLocaleString(),
        });
      } else if (key === "duration") {
        items.push({
          key,
          label: $tr("common.duration"),
          value: formatDuration(run.durationSec),
          subtext: `${run.rotations} rot.`,
        });
      } else if (key === "vitus") {
        items.push({
          key,
          label: $tr("arbi.col.vitus"),
          value: (run.vitusActual ?? 0).toLocaleString(),
          tone: "success",
        });
      } else if (key === "vpm" && !stats) {
        // A client run has no modelled rate, only the one from the Vitus the player entered.
        items.push({
          key,
          label: $tr("arbi.kpi.vitusPerMin"),
          value: vitusPerMin ?? "–",
          tone: vitusPerMin ? "success" : "default",
        });
      } else if (stats) {
        if (key === "kpd") {
          items.push({
            key,
            label: $tr("arbi.kpi.killsPerDrone"),
            value: run.drones > 0 ? stats.killsPerDrone.toFixed(2) : "–",
          });
        } else if (key === "interval") {
          items.push({
            key,
            label: $tr("arbi.kpi.avgInterval"),
            value:
              stats.avgDroneIntervalSec !== null ? `${stats.avgDroneIntervalSec.toFixed(2)}s` : "–",
          });
        } else {
          items.push({
            key,
            label: $tr("arbi.kpi.vitusPerMin"),
            value: vitusPerMin ?? `≈${stats.vitusPerMin.toFixed(2)}`,
            tone: vitusPerMin ? "success" : "default",
          });
        }
      }
    }
    return items;
  })();

  // Minimal/border/glass surface styles lose their panels in snapshots
  // (transparent bg; backdrop-filter is not rendered), so pin solid surfaces.
  const CAPTURE_SURFACE_VARS: Array<[string, string]> = [
    ["--ui-panel-bg", "var(--bg-surface)"],
    ["--ui-panel-border", "var(--border-strong)"],
    ["--ui-panel-shadow", "none"],
    ["--ui-control-bg", "var(--bg-raised)"],
    ["--ui-control-border", "var(--border)"],
    ["--ui-backdrop-blur", "none"],
  ];

  async function captureImage(): Promise<Blob | null> {
    if (!captureEl) return null;
    capturing = true;
    await tick();
    // Await fonts so the snapshot doesn't reflow to fallback metrics.
    await document.fonts.ready;
    const bg = getComputedStyle(document.body).backgroundColor || "#101418";
    for (const [name, value] of CAPTURE_SURFACE_VARS) captureEl.style.setProperty(name, value);
    try {
      return await toBlob(captureEl, { backgroundColor: bg, pixelRatio: 2 });
    } finally {
      for (const [name] of CAPTURE_SURFACE_VARS) captureEl.style.removeProperty(name);
      capturing = false;
    }
  }

  async function copyImage(): Promise<void> {
    if (copyState === "busy") return;
    copyState = "busy";
    try {
      const blob = await captureImage();
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      copyState = "done";
      setTimeout(() => (copyState = "idle"), 2000);
      return;
    } catch (err) {
      log.warn("[Arbi] copy image failed", String(err));
    }
    copyState = "idle";
  }

  async function saveImage(): Promise<void> {
    if (saveBusy) return;
    saveBusy = true;
    try {
      const blob = await captureImage();
      if (blob) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        await invoke("saveArbiRunImage", run.id, bytes);
      }
    } catch (err) {
      log.warn("[Arbi] save image failed", String(err));
    } finally {
      saveBusy = false;
    }
  }

  async function exportLog(): Promise<void> {
    await invoke("exportArbiRunLog", run.id);
  }

  async function showInFolder(): Promise<void> {
    await invoke("showArbiRunLogInFolder", run.id);
  }

  async function onDelete(): Promise<void> {
    if (!(await confirmWithDialog($tr("arbi.confirmDeleteRun"), $tr))) return;
    await deleteArbiRun(run.id);
    onBack();
  }

  let tagDraft = "";
  $: tags = run.tags ?? [];

  let notesDraft = run.notes ?? "";
  let notesRunId = run.id;
  let notesTimer: ReturnType<typeof setTimeout> | null = null;

  // Previous/next swaps the run in place, so the draft has to follow it.
  $: reseedNotes(run.id, run.notes);

  function reseedNotes(id: string, notes: string | undefined): void {
    if (id === notesRunId) return;
    notesRunId = id;
    notesDraft = notes ?? "";
    if (notesTimer) {
      clearTimeout(notesTimer);
      notesTimer = null;
    }
  }

  function saveNotes(): void {
    void updateArbiNotes(notesRunId, notesDraft).catch((err) =>
      log.warn("[Arbi] notes save failed", String(err)),
    );
  }

  function onNotesInput(): void {
    if (notesTimer) clearTimeout(notesTimer);
    notesTimer = setTimeout(() => {
      notesTimer = null;
      saveNotes();
    }, 600);
  }

  /** Navigating or unmounting inside the debounce window would drop the edit. */
  function flushNotes(): void {
    if (!notesTimer) return;
    clearTimeout(notesTimer);
    notesTimer = null;
    saveNotes();
  }

  onDestroy(flushNotes);

  function navigate(target: ArbiRunRecord | null): void {
    if (!target) return;
    flushNotes();
    onNavigate(target.id);
  }

  function deltaLabel(pct: number): string {
    return `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`;
  }

  const PB_METRIC_KEYS: Record<ArbiTrendMetric, MessageKey> = {
    dronesPerMin: "arbi.metric.dronesPerMin",
    expectedVitusPerMin: "arbi.metric.expectedVitusPerMin",
  };

  async function addTag(): Promise<void> {
    const value = tagDraft.trim();
    if (!value) return;
    tagDraft = "";
    // normalizeRunTags (main side) dedupes case-insensitively and caps the list.
    await updateArbiTags(run.id, [...tags, value]);
  }

  async function removeTag(tag: string): Promise<void> {
    await updateArbiTags(
      run.id,
      tags.filter((t) => t !== tag),
    );
  }

  function onTagKeydown(e: KeyboardEvent): void {
    if (e.key === "Enter") {
      e.preventDefault();
      void addTag();
    }
  }
</script>

<svelte:window on:click={handleWindowClick} on:keydown={handleWindowKeydown} />

<div class="flex flex-col gap-4">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex items-center gap-3">
      <ThemedButton onClick={onBack}>{$tr("arbi.back")}</ThemedButton>
      <div class="flex items-center gap-1">
        <button
          type="button"
          data-arbi-prev
          class="cursor-pointer rounded border border-border px-2 py-1 text-sm text-text-secondary transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!prevRun}
          title={$tr("arbi.nav.previous")}
          aria-label={$tr("arbi.nav.previous")}
          on:click={() => navigate(prevRun)}>‹</button
        >
        <button
          type="button"
          data-arbi-next
          class="cursor-pointer rounded border border-border px-2 py-1 text-sm text-text-secondary transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!nextRun}
          title={$tr("arbi.nav.next")}
          aria-label={$tr("arbi.nav.next")}
          on:click={() => navigate(nextRun)}>›</button
        >
      </div>
      <div class="flex flex-col">
        <span class="text-lg font-bold leading-tight text-text-primary">{run.node}</span>
        <span class="text-xs text-text-muted">
          {formatRunDate(run.startedAt, $dateFormat)} · {typeLabel} · {endReasonLabel}
          {#if run.source === "imported"}· {$tr("common.imported")}{/if}
          {#if isClientRun(run)}
            ·
            <span
              data-arbi-client
              title={isUnmeasuredClientRun(run) ? $tr("arbi.client.explain") : undefined}
              >{$tr("arbi.client.badge")}</span
            >
          {/if}
          {#if !$hideAnalyzerNames && (run.players ?? []).length > 0}· {(run.players ?? []).join(
              ", ",
            )}{/if}
        </span>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-analyzer-hide-names
        aria-pressed={$hideAnalyzerNames}
        class="cursor-pointer rounded border px-3 py-1.5 text-xs font-semibold transition-colors {$hideAnalyzerNames
          ? 'border-accent bg-accent/10 text-accent'
          : 'border-border bg-bg-raised text-text-secondary hover:border-border-strong hover:text-text-primary'}"
        on:click={() => hideAnalyzerNames.update((v) => !v)}
      >
        {$hideAnalyzerNames ? $tr("arbi.showNames") : $tr("arbi.hideNames")}
      </button>
      <div class="relative inline-flex items-stretch gap-1" bind:this={copySettingsWrap}>
        <ThemedButton onClick={copyImage} disabled={copyState === "busy"}>
          {copyState === "done" ? $tr("common.copied") : $tr("arbi.copyImage")}
        </ThemedButton>
        <button
          type="button"
          data-arbi-copy-settings
          aria-expanded={copySettingsOpen}
          aria-label={$tr("arbi.copyImageSettings")}
          title={$tr("arbi.copyImageSettings")}
          class="flex cursor-pointer items-center justify-center rounded border px-2 transition-colors {copySettingsOpen
            ? 'border-accent bg-accent/10 text-accent'
            : 'border-border bg-bg-raised text-text-secondary hover:border-border-strong hover:text-text-primary'}"
          on:click={() => (copySettingsOpen = !copySettingsOpen)}
        >
          <svg
            viewBox="0 0 24 24"
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path
              d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            />
          </svg>
        </button>
        {#if copySettingsOpen}
          <div
            data-arbi-copy-settings-popover
            class="absolute right-0 top-full z-50 mt-1.5 w-64 rounded-[var(--radius-md)] border border-border-strong bg-bg-surface p-3 shadow-[var(--ui-panel-shadow)]"
          >
            <div class="mb-2 text-xs font-semibold uppercase tracking-wide text-text-secondary">
              {$tr("arbi.copyImageSettings")}
            </div>
            <div class="flex flex-col gap-1.5">
              {#each ARBI_COPY_CARD_KEYS as key (key)}
                <label
                  class="flex cursor-pointer items-center gap-2 text-xs text-text-primary hover:text-accent"
                >
                  <input
                    type="checkbox"
                    checked={visibleCards[key]}
                    on:change={(e) => toggleCopyCard(key, e.currentTarget.checked)}
                  />
                  <span>{$tr(COPY_CARD_LABEL_KEYS[key])}</span>
                </label>
              {/each}
            </div>
          </div>
        {/if}
      </div>
      <ThemedButton onClick={saveImage} disabled={saveBusy}>{$tr("arbi.saveImage")}</ThemedButton>
      {#if run.logFile}
        <ThemedButton onClick={exportLog}>{$tr("arbi.exportLog")}</ThemedButton>
        <ThemedButton onClick={showInFolder}>{$tr("arbi.showInFolder")}</ThemedButton>
      {/if}
      <ThemedButton onClick={onDelete} className="hover:!border-danger hover:!text-danger">
        {$tr("arbi.deleteRun")}
      </ThemedButton>
    </div>
  </div>

  <div class="flex flex-wrap items-center gap-2">
    <span class="text-xs font-semibold uppercase tracking-wide text-text-muted"
      >{$tr("common.tags")}</span
    >
    {#each tags as tag (tag)}
      <span
        class="inline-flex items-center gap-1 rounded border border-info/40 bg-info/10 px-2 py-0.5 text-xs font-semibold text-info"
      >
        {tag}
        <button
          type="button"
          class="cursor-pointer leading-none text-info/70 hover:text-info"
          title={$tr("arbi.tags.remove")}
          aria-label={$tr("arbi.tags.remove")}
          on:click={() => removeTag(tag)}>×</button
        >
      </span>
    {/each}
    <input
      class="w-40 rounded border border-border bg-bg-raised px-2 py-0.5 text-xs text-text-primary outline-none focus:border-info"
      type="text"
      maxlength="32"
      placeholder={$tr("arbi.tags.add")}
      bind:value={tagDraft}
      on:keydown={onTagKeydown}
      on:blur={addTag}
    />
  </div>

  {#if pbRows.some((row) => row.poolSize > 1)}
    <div
      class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-md)] border border-border/60 bg-bg-raised/40 px-3 py-2 text-xs"
    >
      <span class="flex items-center gap-2">
        <span class="uppercase tracking-wide text-text-muted">{$tr("arbi.pb.title")}</span>
        <span class="text-text-muted"
          >{$tr("arbi.pb.pool", { node: run.node, type: typeLabel })}</span
        >
      </span>
      {#each pbRows as row (row.metric)}
        {#if row.poolSize > 1}
          <span class="flex items-center gap-1.5">
            <span class="text-text-secondary">{$tr(PB_METRIC_KEYS[row.metric])}</span>
            <span class="font-mono font-semibold text-text-primary">{row.value.toFixed(2)}</span>
            {#if row.isPb}
              <span
                class="rounded border border-success/40 bg-success/10 px-1.5 py-0.5 font-semibold text-success"
                >{$tr("arbi.pb.badge")}</span
              >
              {#if row.vsSecondPct !== null}
                <span class="text-success"
                  >{$tr("arbi.pb.vsSecond", { delta: deltaLabel(row.vsSecondPct) })}</span
                >
              {/if}
            {:else if row.vsBestPct !== null}
              <span class="text-warning"
                >{$tr("arbi.pb.vsBest", { delta: deltaLabel(row.vsBestPct) })}</span
              >
            {/if}
            <span class="text-text-muted"
              >{$tr("arbi.pb.rank", {
                rank: String(row.rank),
                count: String(row.poolSize),
              })}</span
            >
          </span>
        {/if}
      {/each}
    </div>
  {/if}

  <label class="flex flex-col gap-1">
    <span class="text-xs font-semibold uppercase tracking-wide text-text-muted"
      >{$tr("arbi.notes.label")}</span
    >
    <textarea
      data-arbi-notes
      class="min-h-[4.5rem] w-full resize-y rounded border border-border bg-bg-raised px-2 py-1.5 text-sm text-text-primary outline-none focus:border-info"
      maxlength="2000"
      placeholder={$tr("arbi.notes.placeholder")}
      bind:value={notesDraft}
      on:input={onNotesInput}
      on:blur={flushNotes}></textarea>
  </label>

  <div bind:this={captureEl} class="flex flex-col gap-4">
    {#if capturing}
      <div class="flex flex-col gap-0.5 px-1">
        <span class="text-lg font-bold leading-tight text-text-primary">
          {run.node} · {typeLabel}
        </span>
        <span class="text-xs text-text-muted">
          {formatRunDate(run.startedAt, $dateFormat)}{!$hideAnalyzerNames &&
          (run.players ?? []).length > 0
            ? ` · ${(run.players ?? []).join(", ")}`
            : ""}
        </span>
      </div>
    {/if}
    {#if shown.kpi}
      <SummaryStrip items={kpiItems} variant="grid" />
    {/if}

    {#if sections.confidence || isIncompleteRun(run)}
      <p class="m-0 flex flex-wrap items-center gap-2 px-1 text-xs text-text-muted">
        {#if sections.confidence}
          <span
            class="cursor-help rounded border border-border px-1.5 py-0.5 uppercase tracking-wide"
            data-arbi-confidence
            title={$tr("arbi.confidence.hint")}>{$tr("arbi.confidence.label")}</span
          >
          <span>{$tr("arbi.confidence.summary")}</span>
        {/if}
        {#if isIncompleteRun(run)}
          <span class="text-warning">{$tr("arbi.incompleteHint")}</span>
        {/if}
      </p>
    {/if}

    {#if sections.charts && stats}
      {#if showTopChartGrid}
        <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {#if shown.vitus}
            <ArbiVitusPanel {run} />
          {/if}
          {#if shown.saturation}
            <ArbiSaturationChart {stats} threshold={saturationThreshold} />
          {/if}
          {#if shown.dpm}
            <ArbiDpmChart {stats} {intervalMode} />
          {/if}
          {#if shown.rotations}
            <ArbiRotationGrid {stats} {intervalMode} />
          {/if}
        </div>
      {/if}
      {#if hasCadenceData(stats) && shown.timeline}
        <ArbiTimeline {stats} />
      {/if}
      {#if showLowerChartGrid}
        <div class="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {#if shown.cadence}
            <ArbiDroneCadenceChart {stats} />
          {/if}
          {#if shown.clearMap}
            <ArbiClearMap {stats} missionType={run.missionType} {saturationThreshold} />
          {/if}
        </div>
      {/if}
      {#if shown.composition}
        <ArbiEnemyComposition {stats} />
      {/if}
      {#if shown.spawnMap}
        <ArbiSpawnMap {stats} {run} />
      {/if}
    {:else if sections.clientNotice}
      <ThemedPanel className="p-5">
        <p class="m-0 text-sm text-text-muted" data-arbi-client-notice>
          {$tr("arbi.client.explain")}
        </p>
      </ThemedPanel>
      {#if sections.vitusEntry && shown.vitus}
        <ArbiVitusPanel {run} />
      {/if}
    {:else}
      <ThemedPanel className="p-5">
        <p class="m-0 text-sm text-text-muted">{$tr("arbi.noStats")}</p>
      </ThemedPanel>
      {#if sections.vitusEntry && shown.vitus}
        <ArbiVitusPanel {run} />
      {/if}
    {/if}
  </div>
</div>
