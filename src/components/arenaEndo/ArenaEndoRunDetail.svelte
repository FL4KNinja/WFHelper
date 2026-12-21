<script lang="ts">
  import {
    ARENA_ENDO_MODIFIER_FULL_NAMES,
    ARENA_ENDO_MODIFIER_LABELS,
    ARENA_ENDO_MODIFIERS,
    effectiveArenaEndoModifier,
    formatArenaEndoNode,
    type ArenaEndoModifier,
    type ArenaEndoRunRecord,
  } from "../../../config/shared/arenaEndoTypes.js";
  import { formatDateTime } from "../../lib/dateFormat.js";
  import {
    arenaEndoBenchmark,
    arenaEndoStratTag,
    estimateHostExpectedEndo,
    formatArenaDuration,
  } from "../../lib/arenaEndoStats.js";
  import { confirmWithDialog, invoke } from "../../lib/ipc.js";
  import { locale, tr as t } from "../../lib/i18n.js";
  import { dateFormat } from "../../stores/preferences.js";
  import {
    deleteArenaEndoRun,
    deleteArenaEndoRunLog,
    updateArenaEndoAnnotations,
    updateArenaEndoNotes,
    updateArenaEndoTags,
  } from "../../stores/arenaEndoRuns.js";
  import ThemedButton from "../ThemedButton.svelte";
  import ThemedPanel from "../ThemedPanel.svelte";

  interface Props {
    run: ArenaEndoRunRecord;
    orderedRuns: ArenaEndoRunRecord[];
    allRuns: ArenaEndoRunRecord[];
    onBack: () => void;
    onNavigate: (id: string) => void;
  }

  const { run, orderedRuns, allRuns, onBack, onNavigate }: Props = $props();

  let endoDraft = $state("");
  let modifierDraft = $state<ArenaEndoModifier | "">("");
  let styleDraft = $state("");
  let tagDraft = $state("");
  let notesDraft = $state("");
  let busy = $state(false);
  let lastSyncedId = $state("");
  let primerInfoOpen = $state(false);

  $effect(() => {
    if (run.id !== lastSyncedId) {
      lastSyncedId = run.id;
      endoDraft = run.ocr?.endoTotal !== undefined ? String(run.ocr.endoTotal) : "";
      modifierDraft = run.ocr?.modifier && run.ocr.modifier !== "UNKNOWN" ? run.ocr.modifier : "";
      styleDraft = run.endoStyle ?? "";
      tagDraft = (run.tags ?? []).join(", ");
      notesDraft = run.notes ?? "";
    }
  });

  const idx = $derived(orderedRuns.findIndex((r) => r.id === run.id));
  const prevRun = $derived(idx > 0 ? orderedRuns[idx - 1] : null);
  const nextRun = $derived(idx >= 0 && idx < orderedRuns.length - 1 ? orderedRuns[idx + 1] : null);
  const benchmark = $derived(arenaEndoBenchmark(run, allRuns));
  const expectedEndo = $derived(estimateHostExpectedEndo(run));
  const stratTag = $derived(arenaEndoStratTag(run));
  const displayModifier = $derived(effectiveArenaEndoModifier(run));

  const primerSummary = $derived.by(() => {
    const p = run.primerTelemetry;
    if (!p || p.burstDurationsSec.length === 0) return null;
    const sum = p.burstDurationsSec.reduce((a, b) => a + b, 0);
    return {
      avg: sum / p.burstDurationsSec.length,
      min: Math.min(...p.burstDurationsSec),
      max: Math.max(...p.burstDurationsSec),
    };
  });

  async function saveAnnotations(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const trimmed = endoDraft.trim();
      const parsedEndo = trimmed === "" ? null : Number(trimmed);
      const endoTotal =
        parsedEndo === null
          ? null
          : Number.isFinite(parsedEndo) && parsedEndo >= 0
            ? Math.round(parsedEndo)
            : null;
      const modifier: ArenaEndoModifier | null = modifierDraft === "" ? null : modifierDraft;
      const endoStyle = styleDraft.trim() || null;
      await updateArenaEndoAnnotations(run.id, { endoTotal, modifier, endoStyle });
    } finally {
      busy = false;
    }
  }

  async function saveTagsAndNotes(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const tags = tagDraft
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      await updateArenaEndoTags(run.id, tags);
      await updateArenaEndoNotes(run.id, notesDraft);
    } finally {
      busy = false;
    }
  }

  async function handleDeleteLog(): Promise<void> {
    const ok = await confirmWithDialog($t("arenaEndo.confirmDeleteLog"), $t);
    if (!ok) return;
    await deleteArenaEndoRunLog(run.id);
  }

  async function handleDeleteRun(): Promise<void> {
    const ok = await confirmWithDialog($t("arbi.confirmDeleteRun"), $t);
    if (!ok) return;
    await deleteArenaEndoRun(run.id);
    onBack();
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape" && primerInfoOpen) primerInfoOpen = false;
  }}
/>

<div class="flex flex-col gap-3" data-arena-endo-detail>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <div class="flex items-center gap-2">
      <ThemedButton onClick={onBack}>{$t("common.back")}</ThemedButton>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="btn-secondary btn-sm"
          disabled={!prevRun}
          onclick={() => prevRun && onNavigate(prevRun.id)}
        >
          ←
        </button>
        <button
          type="button"
          class="btn-secondary btn-sm"
          disabled={!nextRun}
          onclick={() => nextRun && onNavigate(nextRun.id)}
        >
          →
        </button>
      </div>
      <div class="flex flex-col">
        <h2 class="m-0 font-display text-lg font-bold text-text-primary">
          {formatArenaEndoNode(run.node)} · {formatDateTime(run.startedAt, $dateFormat, $locale)}
        </h2>
        <span class="text-xs text-text-muted">
          {run.role} · {ARENA_ENDO_MODIFIER_LABELS[displayModifier]}{#if stratTag}
            · {stratTag}{/if} · {run.outcome}{#if run.players && run.players.length > 0}
            · {run.players.join(", ")}{/if}
        </span>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-1.5">
      {#if run.logFile}
        <button
          type="button"
          class="btn-secondary btn-sm"
          onclick={() => void invoke("exportArenaEndoRunLog", run.id)}
        >
          {$t("arbi.exportLog")}
        </button>
        <button
          type="button"
          class="btn-secondary btn-sm"
          onclick={() => void invoke("showArenaEndoRunLogInFolder", run.id)}
        >
          {$t("arbi.showInFolder")}
        </button>
        <button type="button" class="btn-secondary btn-sm" onclick={() => void handleDeleteLog()}>
          {$t("arbi.deleteLog")}
        </button>
      {/if}
      <button
        type="button"
        class="cursor-pointer rounded border border-danger/40 bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger hover:bg-danger/20"
        onclick={() => void handleDeleteRun()}
      >
        {$t("common.delete")}
      </button>
    </div>
  </div>

  {#if run.role === "CLIENT"}
    <div
      class="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning"
      data-arena-client-notice
    >
      {$t("arenaEndo.clientNotice")}
    </div>
  {/if}

  <div class="grid grid-cols-6 gap-2.5 max-[1100px]:grid-cols-3 max-[640px]:grid-cols-2">
    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("arenaEndo.col.duration")}
      </span>
      <span class="font-display text-lg font-semibold text-text-primary">
        {formatArenaDuration(run.durationSec)}
      </span>
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("arenaEndo.col.modifier")}
      </span>
      <span
        class="font-display text-lg font-semibold {displayModifier === 'TE'
          ? 'text-info'
          : displayModifier === 'RAD'
            ? 'text-warning'
            : displayModifier === 'REIN'
              ? 'text-success'
              : 'text-text-primary'}"
        title={ARENA_ENDO_MODIFIER_FULL_NAMES[displayModifier]}
      >
        {ARENA_ENDO_MODIFIER_LABELS[displayModifier]}
      </span>
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("arenaEndo.col.outcome")}
      </span>
      <span
        class="font-display text-lg font-semibold {run.outcome === 'SUCCEEDED'
          ? 'text-success'
          : 'text-danger'}"
      >
        {run.outcome === "SUCCEEDED"
          ? $t("arenaEndo.outcome.succeeded")
          : $t("arenaEndo.outcome.aborted")}
      </span>
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("arenaEndo.booster")}
      </span>
      <span class="font-display text-lg font-semibold text-text-primary">
        {run.boosterDetectedLocal ? $t("arenaEndo.yes") : $t("arenaEndo.no")}
      </span>
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span
        class="cursor-help text-[0.65rem] uppercase tracking-wide text-text-muted"
        title={$t("arenaEndo.expectedEndoHint")}
      >
        {$t("arenaEndo.expectedEndo")}
      </span>
      <span class="font-display text-lg font-semibold text-text-primary">
        {expectedEndo ? `≈${expectedEndo.expected.toLocaleString($locale)}` : "—"}
      </span>
      {#if expectedEndo}
        <span class="text-[0.7rem] text-text-muted">
          {expectedEndo.low.toLocaleString($locale)}–{expectedEndo.high.toLocaleString($locale)}
          {#if expectedEndo.deltaPct !== null}
            <span class="ml-1 {expectedEndo.deltaPct >= 0 ? 'text-success' : 'text-danger'}">
              {expectedEndo.deltaPct >= 0 ? "+" : ""}{expectedEndo.deltaPct}%
            </span>
          {/if}
        </span>
      {/if}
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("arenaEndo.col.endo")}
      </span>
      <span class="font-display text-lg font-semibold text-accent">
        {run.ocr?.endoTotal !== undefined ? run.ocr.endoTotal.toLocaleString($locale) : "—"}
      </span>
      {#if benchmark && benchmark.sampleSize >= 2}
        <span class="text-[0.7rem] text-text-muted">
          {$t("arenaEndo.benchmark", {
            median: benchmark.medianEndo.toLocaleString($locale),
            pct: String(benchmark.percentile),
            n: String(benchmark.sampleSize),
          })}
        </span>
      {/if}
    </ThemedPanel>
  </div>

  <ThemedPanel className="flex flex-wrap items-end gap-3 p-3">
    <label class="flex flex-col gap-1 text-xs text-text-secondary">
      <span class="flex items-center gap-1.5">
        {$t("arenaEndo.endoInput")}
        {#if run.ocr?.endoSource === "ocr"}
          <span
            class="rounded border border-info/40 bg-info/10 px-1 py-px text-[0.6rem] font-semibold uppercase text-info"
          >
            OCR
          </span>
        {/if}
      </span>
      <input
        type="number"
        min="0"
        max="1000000"
        bind:value={endoDraft}
        placeholder="e.g. 3850"
        class="h-8 w-36 rounded border border-border bg-bg-surface px-2 text-sm text-text-primary outline-none focus:border-accent-dim"
      />
    </label>

    <label class="flex flex-col gap-1 text-xs text-text-secondary">
      <span class="flex items-center gap-1.5">
        {$t("arenaEndo.col.modifier")}
        {#if displayModifier !== "UNKNOWN"}
          <span
            title={ARENA_ENDO_MODIFIER_FULL_NAMES[displayModifier]}
            class="cursor-help rounded border px-1 py-px text-[0.6rem] font-semibold {displayModifier ===
            'TE'
              ? 'border-info/40 bg-info/10 text-info'
              : displayModifier === 'RAD'
                ? 'border-warning/40 bg-warning/10 text-warning'
                : 'border-success/40 bg-success/10 text-success'}"
          >
            {ARENA_ENDO_MODIFIER_LABELS[displayModifier]}
          </span>
        {/if}
        {#if run.ocr?.modifierSource === "ocr"}
          <span
            class="rounded border border-info/40 bg-info/10 px-1 py-px text-[0.6rem] font-semibold uppercase text-info"
          >
            OCR
          </span>
        {/if}
      </span>
      <select
        bind:value={modifierDraft}
        class="h-8 rounded border border-border bg-bg-surface px-2 text-sm text-text-primary outline-none focus:border-accent-dim"
      >
        <option value="">—</option>
        {#each ARENA_ENDO_MODIFIERS as mod (mod)}
          <option value={mod} title={ARENA_ENDO_MODIFIER_FULL_NAMES[mod]}>
            {ARENA_ENDO_MODIFIER_LABELS[mod]}
          </option>
        {/each}
      </select>
    </label>

    <label class="flex flex-col gap-1 text-xs text-text-secondary">
      <span>{$t("arenaEndo.styleLabel")}</span>
      <input
        type="text"
        maxlength="48"
        bind:value={styleDraft}
        placeholder={stratTag || $t("arenaEndo.stylePlaceholder")}
        class="h-8 w-44 rounded border border-border bg-bg-surface px-2 text-sm text-text-primary outline-none focus:border-accent-dim"
      />
    </label>

    <ThemedButton disabled={busy} onClick={() => void saveAnnotations()}>
      {$t("common.save")}
    </ThemedButton>

    {#if run.firstEndoIconSec !== null}
      <span class="ml-auto text-xs text-text-muted">
        {$t("arenaEndo.firstEndoIcon", { sec: run.firstEndoIconSec.toFixed(1) })}
      </span>
    {/if}
  </ThemedPanel>

  {#if run.spawns}
    <ThemedPanel className="flex flex-col gap-2.5 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2" data-arena-spawns>
        <h3 class="m-0 font-display text-sm font-semibold text-text-primary">
          {$t("arenaEndo.spawnsTitle")}
        </h3>
        <div class="flex flex-wrap items-center gap-1.5 text-[0.7rem]">
          <span
            class="cursor-help rounded border border-border px-1.5 py-0.5 text-text-secondary"
            title={$t("arenaEndo.spawnsHint")}
          >
            {$t("arenaEndo.totalChamps", { count: String(run.spawns.totalChamps) })}
          </span>
          <span class="rounded border border-border px-1.5 py-0.5 text-text-secondary">
            {$t("arenaEndo.zuraCount", { count: String(run.spawns.zuraCount) })}
          </span>
          {#if run.spawns.optimalWaveCount > 0}
            <span
              class="rounded border px-1.5 py-0.5 {run.spawns.waveEfficiencyDelta <= 0
                ? 'border-success/40 bg-success/10 text-success'
                : 'border-warning/40 bg-warning/10 text-warning'}"
            >
              {$t("arenaEndo.waveEfficiency", {
                actual: String(run.spawns.waves.length),
                optimal: String(run.spawns.optimalWaveCount),
                delta:
                  run.spawns.waveEfficiencyDelta >= 0
                    ? `+${run.spawns.waveEfficiencyDelta}`
                    : String(run.spawns.waveEfficiencyDelta),
              })}
            </span>
          {/if}
          {#if run.spawns.prekillCandidate}
            <span class="rounded border border-info/40 bg-info/10 px-1.5 py-0.5 text-info">
              {$t("arenaEndo.prekillFlag")}
            </span>
          {/if}
          {#if run.spawns.minBuggedKills > 0}
            <span class="rounded border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-danger">
              {$t("arenaEndo.buggedFloor", { count: String(run.spawns.minBuggedKills) })}
            </span>
          {/if}
          {#if run.spawns.highAddBugRisk}
            <span class="rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-warning">
              {$t("arenaEndo.highAddRisk")}
            </span>
          {/if}
        </div>
      </div>

      <div class="flex flex-wrap gap-3 text-xs text-text-secondary">
        <span
          >Hyekkas: <strong class="text-text-primary">{run.spawns.subSpawns.hyekkas}</strong></span
        >
        <span>Drones: <strong class="text-text-primary">{run.spawns.subSpawns.drones}</strong></span
        >
        <span>Decoys: <strong class="text-text-primary">{run.spawns.subSpawns.decoys}</strong></span
        >
        <span
          >Turrets: <strong class="text-text-primary">{run.spawns.subSpawns.turrets}</strong></span
        >
      </div>

      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-left text-xs">
          <thead>
            <tr class="border-b border-border-subtle uppercase text-text-muted">
              <th class="px-2 py-1.5">Wave</th>
              <th class="px-2 py-1.5 text-right">Start</th>
              <th class="px-2 py-1.5 text-right">Count</th>
              <th class="px-2 py-1.5 text-right">TTK</th>
              <th class="px-2 py-1.5 text-right" title={$t("arenaEndo.trueTtkHint")}>
                {$t("arenaEndo.col.trueTtk")}
              </th>
              <th class="px-2 py-1.5 text-center" title={$t("arenaEndo.killSpreadHint")}>
                {$t("arenaEndo.col.killCleanliness")}
              </th>
              <th class="px-2 py-1.5 text-right">Monitored</th>
              <th class="px-2 py-1.5">Archetypes</th>
            </tr>
          </thead>
          <tbody>
            {#each run.spawns.waves as wave (wave.index)}
              <tr class="border-b border-border-subtle/50 {wave.disrupted ? 'bg-warning/10' : ''}">
                <td class="px-2 py-1.5 font-semibold text-text-primary">
                  W{wave.index}
                  {#if wave.disrupted}
                    <span class="ml-1 text-[0.65rem] text-warning">!</span>
                  {/if}
                </td>
                <td class="px-2 py-1.5 text-right font-mono text-text-secondary">
                  {(wave.startSec - run.t0).toFixed(1)}s
                </td>
                <td class="px-2 py-1.5 text-right font-mono text-text-primary">
                  {wave.champCount}
                </td>
                <td class="px-2 py-1.5 text-right font-mono text-text-primary">
                  {wave.ttkSec !== null ? `${wave.ttkSec.toFixed(1)}s` : "—"}
                </td>
                <td class="px-2 py-1.5 text-right font-mono text-text-primary">
                  {wave.trueTtkSec != null ? `${wave.trueTtkSec.toFixed(2)}s` : "—"}
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 text-center">
                  {#if wave.killSpreadSec == null}
                    <span class="text-text-muted">—</span>
                  {:else if wave.killSpreadSec <= 0.15}
                    <span
                      class="rounded border border-success/40 bg-success/10 px-1.5 py-0.5 text-[0.65rem] font-semibold text-success"
                    >
                      {$t("arenaEndo.killClean")}
                    </span>
                  {:else}
                    <span
                      class="rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-[0.65rem] font-semibold text-warning"
                    >
                      {$t("arenaEndo.killDelayed", { sec: wave.killSpreadSec.toFixed(2) })}
                    </span>
                  {/if}
                </td>
                <td class="px-2 py-1.5 text-right font-mono text-text-secondary">
                  {wave.firstMonitoredTicking}
                </td>
                <td class="px-2 py-1.5 text-text-secondary">{wave.archetypes.join(", ")}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </ThemedPanel>
  {/if}

  {#if run.loadoutAudit}
    <ThemedPanel className="flex flex-col gap-2 p-3">
      <h3 class="m-0 font-display text-sm font-semibold text-text-primary" data-arena-loadout>
        {$t("arenaEndo.loadoutTitle")}
      </h3>
      {#if run.players && run.players.length > 0}
        <p class="m-0 text-xs text-text-secondary">
          {$t("arenaEndo.squad")}: <span class="text-text-primary">{run.players.join(", ")}</span>
        </p>
      {/if}
      <div class="flex flex-wrap gap-1.5 text-xs">
        <span class="rounded border border-border px-2 py-0.5 text-text-secondary">
          Despoil: <strong class="text-text-primary">{run.loadoutAudit.despoilCount}</strong>
        </span>
        <span class="rounded border border-border px-2 py-0.5 text-text-secondary">
          Arcane Grace:
          <strong class="text-text-primary">
            {run.loadoutAudit.nekrosRegenEquipped.length === 0
              ? "—"
              : run.loadoutAudit.nekrosRegenEquipped[0]
                ? $t("arenaEndo.yes")
                : $t("arenaEndo.no")}
          </strong>
        </span>
        <span class="rounded border border-border px-2 py-0.5 text-text-secondary">
          Pilfering Dome:
          <strong class="text-text-primary">
            {run.loadoutAudit.pilferingDome ? $t("arenaEndo.yes") : $t("arenaEndo.no")}
          </strong>
        </span>
        <span class="rounded border border-border px-2 py-0.5 text-text-secondary">
          Prisma Skana:
          <strong class="text-text-primary">
            {run.loadoutAudit.hasPrismaSkana ? $t("arenaEndo.yes") : $t("arenaEndo.no")}
          </strong>
        </span>
        <span class="rounded border border-border px-2 py-0.5 text-text-secondary">
          Akarius + Ripkas:
          <strong class="text-text-primary">
            {run.loadoutAudit.hasAkariusRipkas ? $t("arenaEndo.yes") : $t("arenaEndo.no")}
          </strong>
        </span>
        <span class="rounded border border-border px-2 py-0.5 text-text-secondary">
          Reave:
          <strong class="text-text-primary">
            {run.loadoutAudit.hasReave ? $t("arenaEndo.yes") : $t("arenaEndo.no")}
          </strong>
        </span>
        <span class="rounded border border-border px-2 py-0.5 text-text-secondary">
          Arcane Acceleration:
          <strong class="text-text-primary">
            {run.loadoutAudit.arcaneAcceleration ? $t("arenaEndo.yes") : $t("arenaEndo.no")}
          </strong>
        </span>
      </div>
      {#if run.loadoutAudit.warnings.length > 0}
        <ul class="m-0 list-disc pl-5 text-xs text-warning">
          {#each run.loadoutAudit.warnings as warning (warning)}
            <li>{warning}</li>
          {/each}
        </ul>
      {/if}
    </ThemedPanel>
  {/if}

  {#if run.primerTelemetry}
    <ThemedPanel className="flex flex-col gap-2 p-3">
      <div class="flex items-center gap-1.5" data-arena-primer>
        <h3 class="m-0 font-display text-sm font-semibold text-text-primary">
          {$t("arenaEndo.primerTitle")}
        </h3>
        <button
          type="button"
          data-arena-primer-info
          aria-label={$t("arenaEndo.primerInfoTitle")}
          title={$t("arenaEndo.primerInfoTitle")}
          class="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-border text-[0.65rem] font-semibold text-text-muted transition-colors hover:border-accent hover:text-accent"
          onclick={() => (primerInfoOpen = true)}
        >
          ?
        </button>
      </div>
      <div class="flex flex-wrap gap-3 text-xs text-text-secondary">
        <span
          >Bursts: <strong class="text-text-primary">{run.primerTelemetry.burstCount}</strong></span
        >
        {#if primerSummary}
          <span>
            Avg Latency:
            <strong class="text-text-primary">{primerSummary.avg.toFixed(2)}s</strong>
            ({primerSummary.min.toFixed(2)}s – {primerSummary.max.toFixed(2)}s)
          </span>
        {/if}
        <span>
          Plateau:
          <strong class="text-text-primary">
            {Math.round(run.primerTelemetry.plateauReachedRatio * 100)}%
          </strong>
        </span>
        {#if run.primerTelemetry.avgEffectiveMultiplier !== null}
          <span>
            Avg Mult:
            <strong class="text-text-primary">{run.primerTelemetry.avgEffectiveMultiplier}x</strong>
          </span>
        {/if}
      </div>
    </ThemedPanel>
  {/if}

  {#if run.deaths.length > 0}
    <ThemedPanel className="flex flex-col gap-2 p-3">
      <h3 class="m-0 font-display text-sm font-semibold text-text-primary" data-arena-deaths>
        {$t("arenaEndo.deathsTitle", { count: String(run.deaths.length) })}
      </h3>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-left text-xs">
          <thead>
            <tr class="border-b border-border-subtle uppercase text-text-muted">
              <th class="px-2 py-1.5 text-right">Time</th>
              <th class="px-2 py-1.5">Victim</th>
              <th class="px-2 py-1.5">Killer</th>
              <th class="px-2 py-1.5">Weapon</th>
              <th class="px-2 py-1.5 text-right">Damage</th>
            </tr>
          </thead>
          <tbody>
            {#each run.deaths as death, i (`${i}-${death.tsSec}`)}
              <tr class="border-b border-border-subtle/50">
                <td class="px-2 py-1.5 text-right font-mono text-text-secondary">
                  {death.tsSec.toFixed(1)}s
                </td>
                <td class="px-2 py-1.5 text-text-primary">{death.victim}</td>
                <td class="px-2 py-1.5 text-text-secondary">{death.killer}</td>
                <td class="px-2 py-1.5 text-text-muted">{death.weapon}</td>
                <td class="px-2 py-1.5 text-right font-mono text-danger">
                  {death.damage.toLocaleString($locale)} / {death.maxDamage.toLocaleString($locale)}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </ThemedPanel>
  {/if}

  <ThemedPanel className="flex flex-col gap-2 p-3">
    <label class="flex flex-col gap-1 text-xs text-text-secondary">
      <span>{$t("arenaEndo.col.tags")}</span>
      <input
        type="text"
        bind:value={tagDraft}
        placeholder="tag1, tag2"
        class="h-8 rounded border border-border bg-bg-surface px-2 text-sm text-text-primary outline-none focus:border-accent-dim"
      />
    </label>
    <label class="flex flex-col gap-1 text-xs text-text-secondary">
      <span>{$t("arbi.notes.label")}</span>
      <textarea
        rows="2"
        bind:value={notesDraft}
        placeholder={$t("arbi.notes.placeholder")}
        class="rounded border border-border bg-bg-surface p-2 text-sm text-text-primary outline-none focus:border-accent-dim"
      ></textarea>
    </label>
    <div>
      <ThemedButton disabled={busy} onClick={() => void saveTagsAndNotes()}>
        {$t("common.save")}
      </ThemedButton>
    </div>
  </ThemedPanel>

  {#if primerInfoOpen}
    <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        class="fixed inset-0 cursor-default border-0 bg-bg-deep/75"
        aria-label={$t("common.close")}
        onclick={() => (primerInfoOpen = false)}
      ></button>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="arena-primer-info-title"
        class="relative z-10 flex w-full max-w-lg flex-col gap-3 rounded-[var(--radius-md)] border border-border bg-bg-surface p-4 shadow-xl"
      >
        <h3
          id="arena-primer-info-title"
          class="m-0 font-display text-base font-semibold text-text-primary"
        >
          {$t("arenaEndo.primerInfoTitle")}
        </h3>
        <p class="m-0 text-xs leading-relaxed text-text-secondary">
          {$t("arenaEndo.primerInfoHow")}
        </p>
        <ul class="m-0 flex flex-col gap-1.5 pl-4 text-xs leading-relaxed text-text-secondary">
          <li>{$t("arenaEndo.primerInfoBursts")}</li>
          <li>{$t("arenaEndo.primerInfoLatency")}</li>
          <li>{$t("arenaEndo.primerInfoPlateau")}</li>
          <li>{$t("arenaEndo.primerInfoMult")}</li>
        </ul>
        <div class="flex justify-end">
          <ThemedButton onClick={() => (primerInfoOpen = false)}>{$t("common.close")}</ThemedButton>
        </div>
      </div>
    </div>
  {/if}
</div>
