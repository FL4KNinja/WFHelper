<script lang="ts">
  import { onMount } from "svelte";

  import { formatDate } from "../../lib/dateFormat.js";
  import { activeWindow, timeTo } from "../../lib/format.js";
  import { locale, tr as t, type MessageKey } from "../../lib/i18n.js";
  import { buildParsedItemFromDb } from "../../lib/parsedItemFromDb.js";
  import {
    analyzeBaroMods,
    filterAndSortBaroMods,
    type BaroModPattern,
    type BaroModReturnStatus,
    type BaroModRow,
    type BaroModSortKey,
  } from "../../lib/stats/baroModsAnalysis.js";
  import { clockStore } from "../../lib/timers.js";
  import {
    baroHistory,
    baroHistoryError,
    baroHistoryLoading,
    loadBaroHistory,
  } from "../../stores/baro.js";
  import { componentOwnership, inventoryData, itemDb } from "../../stores/data.js";
  import { activeItem } from "../../stores/modals.js";
  import { dateFormat } from "../../stores/preferences.js";
  import { worldData } from "../../stores/world.js";
  import ThemedButton from "../ThemedButton.svelte";
  import ThemedInput from "../ThemedInput.svelte";
  import ThemedPanel from "../ThemedPanel.svelte";

  const PATTERN_LABEL_KEYS: Readonly<Record<BaroModPattern, MessageKey>> = {
    consistent: "analysis.baroMods.pattern.consistent",
    moderate: "analysis.baroMods.pattern.moderate",
    irregular: "analysis.baroMods.pattern.irregular",
    singleGap: "analysis.baroMods.pattern.singleGap",
    insufficient: "analysis.baroMods.pattern.insufficient",
  };

  const clock = clockStore(60_000);

  let query = $state("");
  let patternFilter = $state<"all" | BaroModPattern>("all");
  let statusFilter = $state<"all" | "sellSoon" | BaroModReturnStatus>("all");
  let ownedOnly = $state(false);
  let primedOnly = $state(false);
  let sortBy = $state<BaroModSortKey>("urgency");
  let sortDir = $state<"asc" | "desc">("asc");
  let expandedKey = $state<string | null>(null);
  let showMethod = $state(false);

  onMount(() => {
    void loadBaroHistory();
  });

  const nowMs = $derived($clock);
  const currentVisit = $derived($worldData?.voidTrader);
  const baroActive = $derived(activeWindow(currentVisit?.activation, currentVisit?.expiry, nowMs));
  const baroCountdown = $derived.by(() => {
    if (baroActive) {
      const exp = Date.parse(currentVisit?.expiry ?? "");
      return Number.isFinite(exp) && exp > nowMs ? timeTo(new Date(exp), nowMs) : "";
    }
    const act = Date.parse(currentVisit?.activation ?? "");
    return Number.isFinite(act) && act > nowMs ? timeTo(new Date(act), nowMs) : "";
  });

  const analysis = $derived(
    analyzeBaroMods($baroHistory, currentVisit, $inventoryData, $itemDb, nowMs),
  );
  const filteredRows = $derived(
    filterAndSortBaroMods(analysis.rows, {
      query,
      pattern: patternFilter,
      status: statusFilter,
      ownedOnly,
      primedOnly,
      sortBy,
      sortDir,
    }),
  );

  const multiVisitCount = $derived(
    analysis.consistentCount + analysis.moderateCount + analysis.irregularCount,
  );
  const coverageDate = $derived(
    analysis.coverageStart === null ? null : formatDate(analysis.coverageStart, $dateFormat),
  );

  function toggleSort(key: BaroModSortKey): void {
    if (sortBy === key) {
      sortDir = sortDir === "asc" ? "desc" : "asc";
    } else {
      sortBy = key;
      sortDir = key === "appearances" || key === "owned" ? "desc" : "asc";
    }
  }

  function sortIndicator(key: BaroModSortKey): string {
    if (sortBy !== key) return "";
    return sortDir === "asc" ? " ▲" : " ▼";
  }

  function patternBadgeClass(pattern: BaroModPattern): string {
    if (pattern === "consistent") return "border-success/40 bg-success/10 text-success";
    if (pattern === "moderate") return "border-info/40 bg-info/10 text-info";
    if (pattern === "irregular") return "border-warning/40 bg-warning/10 text-warning";
    return "border-border text-text-muted";
  }

  function statusBadgeClass(status: BaroModReturnStatus): string {
    if (status === "overdue") return "border-danger/40 bg-danger/10 text-danger";
    if (status === "dueSoon") return "border-warning/40 bg-warning/10 text-warning";
    if (status === "watch") return "border-info/40 bg-info/10 text-info";
    if (status === "availableNow") return "border-success/40 bg-success/10 text-success";
    return "border-border text-text-secondary";
  }

  function signalText(row: BaroModRow): string {
    if (row.status === "availableNow") return $t("baro.availableNow");
    if (row.daysUntilNext === null || row.status === "unknown") {
      return $t("analysis.baroMods.status.unknown");
    }
    if (row.daysUntilNext <= 0) {
      return $t("analysis.baroMods.signal.overdueBy", {
        days: String(Math.abs(row.daysUntilNext)),
      });
    }
    if (row.daysUntilNext <= 28) {
      const weeks = Math.max(1, Math.ceil(row.daysUntilNext / 7));
      return $t("analysis.baroMods.signal.sellWithinWeeks", { weeks: String(weeks) });
    }
    if (row.daysUntilNext >= 21) {
      return $t("analysis.baroMods.signal.inWeeks", {
        weeks: String(Math.round(row.daysUntilNext / 7)),
      });
    }
    return $t("analysis.baroMods.signal.inDays", { days: String(row.daysUntilNext) });
  }

  function patternTooltip(row: BaroModRow): string {
    if (row.medianDays === null || row.madDays === null || row.relMad === null) {
      return $t(PATTERN_LABEL_KEYS[row.pattern]);
    }
    return $t("analysis.baroMods.patternSpreadTooltip", {
      median: String(row.medianDays),
      mad: String(row.madDays),
      pct: String(Math.round(row.relMad * 100)),
    });
  }

  function openModDetail(uniqueName: string): void {
    const db = $itemDb[uniqueName];
    if (!db) return;
    activeItem.set(buildParsedItemFromDb(uniqueName, db, $componentOwnership));
  }
</script>

<div class="flex flex-col gap-3" data-analysis-baro-mods>
  <div class="grid grid-cols-4 gap-2.5 max-[960px]:grid-cols-2">
    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("analysis.baroMods.trackedMods")}
      </span>
      <span class="font-display text-lg font-semibold text-text-primary">
        {analysis.rows.length}
      </span>
      <span class="text-xs text-text-muted">
        {$t("analysis.baroMods.visitsCoverage", { count: String(analysis.visitCount) })}
      </span>
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("analysis.baroMods.sellWindow")}
      </span>
      <span class="font-display text-lg font-semibold text-warning">
        {analysis.overdueCount + analysis.dueSoonCount}
      </span>
      <span class="text-xs text-text-muted">
        {#if analysis.ownedSellSoonCount > 0}
          {$t("analysis.baroMods.ownedInWindow", { count: String(analysis.ownedSellSoonCount) })}
        {:else}
          {analysis.overdueCount}
          {$t("analysis.baroMods.status.overdue")} · {analysis.dueSoonCount}
          {$t("analysis.baroMods.status.dueSoon")}
        {/if}
      </span>
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
        {$t("analysis.baroMods.patternDetectable")}
      </span>
      <span class="font-display text-lg font-semibold text-success">
        {analysis.consistentCount + analysis.moderateCount}
      </span>
      <span class="text-xs text-text-muted">
        {$t("analysis.baroMods.ofMultiVisit", { total: String(multiVisitCount) })}
      </span>
    </ThemedPanel>

    <ThemedPanel className="flex flex-col gap-0.5 p-3">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[0.65rem] uppercase tracking-wide text-text-muted">
          {$t("world.baroKiteer")}
        </span>
        <ThemedButton disabled={$baroHistoryLoading} onClick={() => void loadBaroHistory(true)}>
          {$baroHistoryLoading ? $t("common.loading") : $t("common.refresh")}
        </ThemedButton>
      </div>
      <span
        class="font-display text-base font-semibold {baroActive
          ? 'text-success'
          : 'text-text-primary'}"
      >
        {#if baroActive}
          {$t("baro.availableNow")}
        {:else if baroCountdown}
          {$t("analysis.baroMods.nextVisit", { time: baroCountdown })}
        {:else}
          —
        {/if}
      </span>
      {#if $baroHistoryError}
        <span class="text-xs text-warning">{$t("baro.cachedHistory")}</span>
      {/if}
    </ThemedPanel>
  </div>

  <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
    <span>
      {#if coverageDate}
        {$t("baro.coverage", { date: coverageDate })}
      {:else}
        {$t("baro.coverageEmpty")}
      {/if}
    </span>
    <button
      type="button"
      data-baro-mods-method-toggle
      class="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-transparent text-[0.7rem] font-semibold text-text-secondary transition-colors hover:border-accent hover:text-accent"
      aria-label={$t("analysis.baroMods.methodTitle")}
      title={$t("analysis.baroMods.methodTitle")}
      onclick={() => (showMethod = !showMethod)}
    >
      ?
    </button>
  </div>

  {#if showMethod}
    <ThemedPanel className="flex flex-col gap-1.5 border-info/40 p-3 text-xs text-text-secondary">
      <div class="flex items-center justify-between gap-2">
        <strong class="text-text-primary">{$t("analysis.baroMods.methodTitle")}</strong>
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 text-xs text-text-muted hover:text-text-primary"
          onclick={() => (showMethod = false)}
        >
          {$t("common.close")}
        </button>
      </div>
      <p class="m-0 leading-relaxed">{$t("analysis.baroMods.methodNote")}</p>
    </ThemedPanel>
  {/if}

  <div class="flex flex-wrap items-end gap-3 text-xs">
    <div class="min-w-[14rem] flex-1 max-w-xs">
      <ThemedInput
        type="search"
        bind:value={query}
        placeholder={$t("orderModal.searchItemsPlaceholder")}
        className="w-full !py-1 !text-xs"
      />
    </div>

    <label class="flex flex-col gap-1">
      <span class="uppercase tracking-wide text-text-muted">
        {$t("analysis.baroMods.filterUrgency")}
      </span>
      <select
        bind:value={statusFilter}
        data-baro-mods-status-filter
        class="rounded border border-border bg-bg-raised px-2 py-1 text-text-primary outline-none focus:border-accent"
      >
        <option value="all">{$t("common.all")}</option>
        <option value="sellSoon">{$t("analysis.baroMods.sellSoonOption")}</option>
        <option value="overdue">{$t("analysis.baroMods.status.overdue")}</option>
        <option value="dueSoon">{$t("analysis.baroMods.status.dueSoon")}</option>
        <option value="watch">{$t("analysis.baroMods.status.watch")}</option>
        <option value="lowRisk">{$t("analysis.baroMods.status.lowRisk")}</option>
        <option value="availableNow">{$t("baro.availableNow")}</option>
        <option value="unknown">{$t("analysis.baroMods.status.unknown")}</option>
      </select>
    </label>

    <label class="flex flex-col gap-1">
      <span class="uppercase tracking-wide text-text-muted">
        {$t("analysis.baroMods.filterPattern")}
      </span>
      <select
        bind:value={patternFilter}
        data-baro-mods-pattern-filter
        class="rounded border border-border bg-bg-raised px-2 py-1 text-text-primary outline-none focus:border-accent"
      >
        <option value="all">{$t("common.all")}</option>
        <option value="consistent">{$t("analysis.baroMods.pattern.consistent")}</option>
        <option value="moderate">{$t("analysis.baroMods.pattern.moderate")}</option>
        <option value="irregular">{$t("analysis.baroMods.pattern.irregular")}</option>
        <option value="singleGap">{$t("analysis.baroMods.pattern.singleGap")}</option>
        <option value="insufficient">{$t("analysis.baroMods.pattern.insufficient")}</option>
      </select>
    </label>

    <label class="flex cursor-pointer items-center gap-1.5 self-end pb-1">
      <input type="checkbox" bind:checked={ownedOnly} data-baro-mods-owned-only />
      <span class="text-text-secondary">{$t("analysis.baroMods.ownedOnly")}</span>
    </label>

    <label class="flex cursor-pointer items-center gap-1.5 self-end pb-1">
      <input type="checkbox" bind:checked={primedOnly} data-baro-mods-primed-only />
      <span class="text-text-secondary">{$t("analysis.baroMods.primedOnly")}</span>
    </label>
  </div>

  <ThemedPanel className="p-2">
    {#if filteredRows.length === 0}
      <p class="m-0 px-3 py-8 text-center text-sm text-text-muted">
        {$baroHistoryLoading ? $t("common.loading") : $t("baro.noMatches")}
      </p>
    {:else}
      <div class="overflow-x-auto" data-baro-mods-table>
        <table class="w-full border-collapse text-left text-sm">
          <thead>
            <tr
              class="border-b border-border-subtle text-xs uppercase tracking-wide text-text-muted"
            >
              <th class="w-6 px-1.5 py-2"></th>
              <th class="px-2.5 py-2">
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 font-semibold uppercase tracking-wide text-text-muted hover:text-text-primary"
                  onclick={() => toggleSort("name")}
                >
                  {$t("analysis.baroMods.col.mod")}{sortIndicator("name")}
                </button>
              </th>
              <th class="px-2.5 py-2">
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 font-semibold uppercase tracking-wide text-text-muted hover:text-text-primary"
                  onclick={() => toggleSort("urgency")}
                >
                  {$t("analysis.baroMods.col.signal")}{sortIndicator("urgency")}
                </button>
              </th>
              <th class="px-2.5 py-2">
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 font-semibold uppercase tracking-wide text-text-muted hover:text-text-primary"
                  onclick={() => toggleSort("pattern")}
                >
                  {$t("analysis.baroMods.col.pattern")}{sortIndicator("pattern")}
                </button>
              </th>
              <th class="px-2.5 py-2 text-right">
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 font-semibold uppercase tracking-wide text-text-muted hover:text-text-primary"
                  onclick={() => toggleSort("medianInterval")}
                >
                  {$t("analysis.baroMods.col.interval")}{sortIndicator("medianInterval")}
                </button>
              </th>
              <th class="px-2.5 py-2 text-right">
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 font-semibold uppercase tracking-wide text-text-muted hover:text-text-primary"
                  onclick={() => toggleSort("lastSeen")}
                >
                  {$t("analysis.baroMods.col.lastSeen")}{sortIndicator("lastSeen")}
                </button>
              </th>
              <th class="px-2.5 py-2 text-right">
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 font-semibold uppercase tracking-wide text-text-muted hover:text-text-primary"
                  onclick={() => toggleSort("appearances")}
                >
                  {$t("analysis.baroMods.col.visits")}{sortIndicator("appearances")}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {#each filteredRows as row (row.uniqueName)}
              {@const isExpanded = expandedKey === row.uniqueName}
              <tr
                class="cursor-pointer border-b border-border-subtle/50 transition-colors hover:bg-bg-raised/60"
                data-baro-mod-row={row.uniqueName}
                onclick={() => (expandedKey = isExpanded ? null : row.uniqueName)}
              >
                <td class="px-1.5 py-2 text-xs text-text-muted">
                  {isExpanded ? "▾" : "▸"}
                </td>
                <td class="px-2.5 py-2">
                  <div class="flex items-center gap-2">
                    {#if row.imageUrl}
                      <img
                        src={row.imageUrl}
                        alt=""
                        class="h-8 w-8 shrink-0 rounded border border-border-subtle object-cover"
                        loading="lazy"
                      />
                    {/if}
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          class="cursor-pointer border-0 bg-transparent p-0 text-left font-medium text-text-primary hover:text-accent hover:underline"
                          onclick={(e) => {
                            e.stopPropagation();
                            openModDetail(row.uniqueName);
                          }}
                        >
                          {row.name}
                        </button>
                        {#if row.ownedCount > 0}
                          <span
                            class="rounded border border-accent/40 bg-accent/10 px-1 py-px text-[0.65rem] font-semibold text-accent"
                          >
                            ×{row.ownedCount}
                          </span>
                        {/if}
                      </div>
                      {#if row.ducats !== null}
                        <span class="text-[0.7rem] text-text-muted">
                          {$t("analysis.baroMods.ducats", {
                            value: row.ducats.toLocaleString($locale),
                          })}
                        </span>
                      {/if}
                    </div>
                  </div>
                </td>
                <td class="whitespace-nowrap px-2.5 py-2">
                  <div class="flex flex-col items-start gap-0.5">
                    <span
                      class="rounded border px-1.5 py-0.5 text-[0.65rem] font-semibold {statusBadgeClass(
                        row.status,
                      )}"
                    >
                      {signalText(row)}
                    </span>
                    {#if row.estimatedNextMs !== null && row.status !== "availableNow"}
                      <span class="text-[0.7rem] text-text-muted">
                        ~{formatDate(row.estimatedNextMs, $dateFormat)}
                      </span>
                    {/if}
                  </div>
                </td>
                <td class="whitespace-nowrap px-2.5 py-2">
                  <span
                    title={patternTooltip(row)}
                    class="cursor-help rounded border px-1.5 py-0.5 text-[0.65rem] font-semibold {patternBadgeClass(
                      row.pattern,
                    )}"
                  >
                    {$t(PATTERN_LABEL_KEYS[row.pattern])}
                  </span>
                </td>
                <td class="whitespace-nowrap px-2.5 py-2 text-right font-mono">
                  {#if row.medianDays !== null}
                    <div class="text-text-primary">
                      {row.medianDays}d
                      <span class="text-xs text-text-muted">
                        (~{Math.round(row.medianDays / 7)}w)
                      </span>
                    </div>
                    {#if row.minDays !== null && row.maxDays !== null && row.intervalsDays.length > 1}
                      <div class="text-[0.7rem] text-text-muted">
                        {$t("analysis.baroMods.intervalRange", {
                          min: String(row.minDays),
                          max: String(row.maxDays),
                        })}
                      </div>
                    {/if}
                  {:else}
                    <span class="text-text-muted">—</span>
                  {/if}
                </td>
                <td class="whitespace-nowrap px-2.5 py-2 text-right">
                  <div class="text-text-secondary">{formatDate(row.lastSeenMs, $dateFormat)}</div>
                  <div class="text-[0.7rem] text-text-muted">
                    {$t("analysis.baroMods.daysAgo", { days: String(row.daysSinceLastSeen) })}
                  </div>
                </td>
                <td class="whitespace-nowrap px-2.5 py-2 text-right font-mono text-text-primary">
                  {row.appearances}
                </td>
              </tr>
              {#if isExpanded}
                <tr class="border-b border-border-subtle/50 bg-bg-raised/40">
                  <td colspan="7" class="px-4 py-3 text-xs">
                    <div class="flex flex-col gap-2">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="font-semibold text-text-primary">
                          {$t("analysis.baroMods.visitTimeline")}
                        </span>
                        {#if row.windowStartMs !== null && row.windowEndMs !== null}
                          <span class="text-text-secondary">
                            {$t("analysis.baroMods.expectedWindow", {
                              start: formatDate(row.windowStartMs, $dateFormat),
                              end: formatDate(row.windowEndMs, $dateFormat),
                            })}
                          </span>
                        {/if}
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5">
                        {#each row.visitDates as visitTs, idx (`${row.uniqueName}-${visitTs}`)}
                          <span
                            class="rounded border border-border bg-bg-surface px-2 py-0.5 font-mono text-text-primary"
                          >
                            {formatDate(visitTs, $dateFormat)}
                          </span>
                          {#if idx < row.intervalsDays.length}
                            <span class="font-mono text-text-muted">
                              +{row.intervalsDays[idx]}d →
                            </span>
                          {/if}
                        {/each}
                      </div>
                      <div class="flex justify-end">
                        <ThemedButton
                          disabled={!$itemDb[row.uniqueName]}
                          onClick={() => openModDetail(row.uniqueName)}
                        >
                          {$t("analysis.baroMods.openMarketItem")}
                        </ThemedButton>
                      </div>
                    </div>
                  </td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </ThemedPanel>
</div>
