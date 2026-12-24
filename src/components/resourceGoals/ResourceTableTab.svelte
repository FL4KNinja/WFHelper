<script lang="ts">
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import ItemImage from "../ItemImage.svelte";
  import SearchBox from "../SearchBox.svelte";
  import SegmentedControl from "../SegmentedControl.svelte";
  import SortControl from "../SortControl.svelte";
  import ThemedButton from "../ThemedButton.svelte";
  import ThemedPanel from "../ThemedPanel.svelte";
  import type { SortDirection } from "../../types/filters.js";
  import { fallbackNameFromUniqueName } from "../../../config/shared/displayName.js";
  import { locale, tr as t } from "../../lib/i18n.js";
  import { itemLabel } from "../../lib/itemLabel.js";
  import type {
    AdjustmentMode,
    GoalBase,
    GoalRow,
    PrerequisiteMode,
    ResourceGoalConfig,
  } from "../../lib/resourceGoals/configs.js";
  import {
    CLAN_TIERS,
    CLAN_TIER_MULTIPLIER,
    type ClanTier,
  } from "../../lib/resourceGoals/dojoScaling.js";
  import { farmSpotsFor } from "../../lib/resourceGoals/farmSpots.js";
  import type {
    DemandContribution,
    RequirementResult,
  } from "../../lib/resourceGoals/requirements.js";
  import type { ItemDbEntry } from "../../types/inventory.js";

  const SUGGESTION_LIMIT = 8;

  interface Props {
    config: Readonly<ResourceGoalConfig>;
    editable: boolean;
    result: RequirementResult;
    rows: readonly GoalRow[];
    itemDb: Record<string, ItemDbEntry>;
    showClanTier: boolean;
    onSetBase: (base: GoalBase) => void;
    onSetMultiplier: (value: number) => void;
    onSetPrerequisiteMode: (mode: PrerequisiteMode) => void;
    onSetClanTier: (tier: ClanTier) => void;
    onChangeAdjustment: (row: GoalRow, mode: AdjustmentMode | "", value: number) => void;
    onAddResourceTarget: (uniqueName: string) => void;
    onInspectUniqueName: (uniqueName: string) => void;
  }

  let {
    config,
    editable,
    result,
    rows,
    itemDb,
    showClanTier,
    onSetBase,
    onSetMultiplier,
    onSetPrerequisiteMode,
    onSetClanTier,
    onChangeAdjustment,
    onAddResourceTarget,
    onInspectUniqueName,
  }: Props = $props();

  type ResourceStatusFilter = "missing" | "ready" | "all";
  type ResourceSortKey = "missing" | "target" | "needed" | "owned" | "coverage" | "name";

  let search = $state("");
  let statusFilter = $state<ResourceStatusFilter>("missing");
  let sortKey = $state<ResourceSortKey>("missing");
  let sortDir = $state<SortDirection>("desc");
  let resourceQuery = $state("");
  let showSkipped = $state(false);
  const expandedUsedBy = new SvelteSet<string>();

  function exact(value: number, code: string): string {
    return value.toLocaleString(code);
  }

  function label(uniqueName: string): string {
    return itemLabel(itemDb[uniqueName]) || fallbackNameFromUniqueName(uniqueName);
  }

  function toggleUsedBy(uniqueName: string): void {
    if (expandedUsedBy.has(uniqueName)) expandedUsedBy.delete(uniqueName);
    else expandedUsedBy.add(uniqueName);
  }

  const usedByMap = $derived.by(() => {
    const map = new SvelteMap<string, DemandContribution[]>();
    for (const r of result.resources) {
      if (r.usedBy && r.usedBy.length > 0) map.set(r.uniqueName, r.usedBy);
    }
    return map;
  });

  function coveragePct(row: GoalRow): number {
    if (row.target <= 0) return 100;
    return Math.min(100, Math.round((row.owned / row.target) * 100));
  }

  const visibleRows = $derived.by(() => {
    const query = search.trim().toLowerCase();
    const filtered = rows.filter((row) => {
      if (statusFilter === "missing" && row.missing <= 0) return false;
      if (statusFilter === "ready" && row.missing > 0) return false;
      if (query && !label(row.uniqueName).toLowerCase().includes(query)) return false;
      return true;
    });
    const sign = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "name") return sign * label(a.uniqueName).localeCompare(label(b.uniqueName));
      if (sortKey === "target") return sign * (a.target - b.target);
      if (sortKey === "needed") return sign * (a.needed - b.needed);
      if (sortKey === "owned") return sign * (a.owned - b.owned);
      if (sortKey === "coverage") return sign * (coveragePct(a) - coveragePct(b));
      return sign * (a.missing - b.missing);
    });
  });

  const statusOptions = $derived<Array<{ value: ResourceStatusFilter; label: string }>>([
    { value: "missing", label: $t("goals.statusToFarm") },
    { value: "ready", label: $t("common.ready") },
    { value: "all", label: $t("common.all") },
  ]);

  const sortOptions = $derived<ReadonlyArray<readonly [ResourceSortKey, string]>>([
    ["missing", $t("goals.colMissing")],
    ["target", $t("goals.colTarget")],
    ["needed", $t("goals.colNeeded")],
    ["owned", $t("goals.colOwned")],
    ["coverage", $t("goals.sortCoverage")],
    ["name", $t("common.name")],
  ]);

  const baseOptions = $derived<Array<{ value: GoalBase; label: string }>>([
    { value: "everything", label: $t("goals.baseEverything") },
    { value: "one-time", label: $t("goals.presetOneTime") },
    { value: "dojo-solo", label: $t("goals.presetDojoSolo") },
    { value: "items", label: $t("goals.baseItems") },
  ]);

  const prereqOptions = $derived<Array<{ value: PrerequisiteMode; label: string }>>([
    { value: "consume", label: $t("goals.prereqConsume") },
    { value: "keep", label: $t("goals.prereqKeep") },
  ]);

  const modeLabels = $derived<Record<AdjustmentMode, string>>({
    multiply: $t("goals.modeMultiply"),
    add: $t("goals.modeAdd"),
    target: $t("goals.modeTarget"),
  });

  const resourceSuggestions = $derived.by(() => {
    const query = resourceQuery.trim().toLowerCase();
    if (query.length < 2) return [];
    const shown = new SvelteSet(rows.map((row) => row.uniqueName));
    const out: Array<{ uniqueName: string; name: string }> = [];
    for (const [uniqueName, entry] of Object.entries(itemDb)) {
      if (entry.category !== "Resource" || shown.has(uniqueName)) continue;
      if (uniqueName.includes("/Types/Recipes/")) continue;
      const name = itemLabel(entry);
      if (!name || !name.toLowerCase().includes(query)) continue;
      out.push({ uniqueName, name });
      if (out.length >= SUGGESTION_LIMIT) break;
    }
    return out;
  });

  const inputClass =
    "h-6 rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-[var(--ui-control-bg)] px-1.5 text-xs text-text-primary outline-none focus:border-accent-dim";
</script>

{#snippet resourceName(uniqueName: string)}
  <span class="flex min-w-0 items-center gap-2">
    <span class="flex h-6 w-6 shrink-0 items-center justify-center">
      <ItemImage
        src={itemDb[uniqueName]?.imageUrl ?? null}
        alt={label(uniqueName)}
        cls="max-h-6 max-w-6 object-contain"
      />
    </span>
    <button
      type="button"
      class="min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-text-primary hover:text-accent hover:underline"
      title={label(uniqueName)}
      onclick={() => onInspectUniqueName(uniqueName)}
    >
      {label(uniqueName)}
    </button>
  </span>
{/snippet}

<div class="flex flex-col gap-4">
  {#if editable}
    <ThemedPanel className="flex flex-col gap-3 p-4">
      <div class="flex flex-wrap items-center gap-3">
        <SegmentedControl value={config.base} options={baseOptions} onChange={onSetBase} />
        <label class="flex items-center gap-2 text-xs text-text-secondary">
          {$t("goals.multiplier")}
          <input
            type="number"
            min="0"
            step="0.25"
            class="{inputClass} w-20"
            value={config.multiplier}
            data-goal-multiplier
            onchange={(event) => onSetMultiplier(Number(event.currentTarget.value))}
          />
        </label>
        <span class="text-xs text-text-muted">{$t("goals.multiplierHint")}</span>
      </div>

      <div class="flex flex-wrap items-center gap-4">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs text-text-secondary">{$t("goals.prereqLabel")}</span>
          <SegmentedControl
            value={config.prerequisiteWeapons}
            options={prereqOptions}
            onChange={onSetPrerequisiteMode}
          />
        </div>

        {#if showClanTier}
          <label class="flex items-center gap-2 text-xs text-text-secondary">
            {$t("goals.clanTier")}
            <select
              class="h-6 cursor-pointer rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-bg-surface px-1.5 text-xs text-text-primary"
              value={config.clanTier}
              data-goal-clan-tier
              onchange={(e) => onSetClanTier(e.currentTarget.value as ClanTier)}
            >
              {#each CLAN_TIERS as tier (tier)}
                <option value={tier}>
                  {$t(`goals.tier.${tier}`)} (x{CLAN_TIER_MULTIPLIER[tier]})
                </option>
              {/each}
            </select>
          </label>
        {/if}
      </div>

      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold text-text-primary">{$t("goals.addResource")}</span>
          <span class="text-xs text-text-muted">{$t("goals.addResourceHint")}</span>
        </div>
        <SearchBox bind:value={resourceQuery} placeholder={$t("goals.searchResource")} />
        {#if resourceSuggestions.length > 0}
          <ul class="m-0 flex list-none flex-wrap gap-1 p-0">
            {#each resourceSuggestions as suggestion (suggestion.uniqueName)}
              <li>
                <ThemedButton
                  size="compact"
                  onClick={() => {
                    onAddResourceTarget(suggestion.uniqueName);
                    resourceQuery = "";
                  }}
                >
                  + {suggestion.name}
                </ThemedButton>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </ThemedPanel>
  {:else}
    <p class="m-0 text-sm text-text-secondary" data-goal-default-note>
      {$t("goals.defaultNote")}
    </p>
  {/if}

  <ThemedPanel className="flex flex-col gap-3 p-4">
    <div class="view-sticky-filters flex flex-wrap items-center gap-3">
      <h3 class="m-0 font-display text-base font-semibold text-text-primary">
        {$t("nav.resources")}
      </h3>
      <SearchBox bind:value={search} class="ml-auto w-60" />
      <SortControl
        value={sortKey}
        options={sortOptions}
        direction={sortDir}
        onSelect={(key) => (sortKey = key as ResourceSortKey)}
        onToggleDirection={() => (sortDir = sortDir === "asc" ? "desc" : "asc")}
      />
      <SegmentedControl
        value={statusFilter}
        options={statusOptions}
        onChange={(v) => (statusFilter = v)}
      />
    </div>

    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-sm" data-goal-table>
        <thead>
          <tr class="text-left text-xs uppercase tracking-[0.05em] text-text-muted">
            <th class="py-1 pr-3 font-normal">{$t("goals.colResource")}</th>
            <th class="py-1 pr-3 text-right font-normal">{$t("goals.colMissing")}</th>
            <th class="py-1 pr-3 text-right font-normal">{$t("goals.colTarget")}</th>
            <th class="py-1 pr-3 text-right font-normal">{$t("goals.colNeeded")}</th>
            <th class="py-1 pr-3 text-right font-normal">{$t("goals.colOwned")}</th>
            {#if editable}
              <th class="py-1 pr-3 font-normal">{$t("goals.colAdjust")}</th>
            {/if}
            <th class="py-1 font-normal">{$t("goals.colWhere")}</th>
          </tr>
        </thead>
        <tbody>
          {#each visibleRows as row (row.uniqueName)}
            {@const usedBy = usedByMap.get(row.uniqueName) ?? []}
            <tr class="border-t border-border align-middle" data-goal-row={row.uniqueName}>
              <td class="min-w-[12rem] py-1.5 pr-3">
                {@render resourceName(row.uniqueName)}
                <div class="ml-8 mt-1 flex items-center gap-2">
                  <div class="h-1 w-24 overflow-hidden rounded-full bg-bg-base">
                    <div
                      class="h-full rounded-full transition-[width] duration-200 {row.missing > 0
                        ? 'bg-warning'
                        : 'bg-success'}"
                      style="width: {coveragePct(row)}%"
                    ></div>
                  </div>
                  <span class="text-[11px] tabular-nums text-text-muted">{coveragePct(row)}%</span>
                </div>
                {#if usedBy.length > 0}
                  <button
                    type="button"
                    class="ml-8 cursor-pointer border-0 bg-transparent p-0 text-xs text-text-muted underline hover:text-accent"
                    onclick={() => toggleUsedBy(row.uniqueName)}
                  >
                    {$t("goals.usedByCount", { count: usedBy.length })}
                  </button>
                  {#if expandedUsedBy.has(row.uniqueName)}
                    <div class="ml-8 mt-1 flex flex-wrap gap-1 text-xs text-text-muted">
                      {#each usedBy.slice(0, 10) as src (`${row.uniqueName}:${src.sourceId}`)}
                        <span
                          class="rounded-[var(--radius-sm)] border border-border bg-bg-base px-1.5 py-0.5"
                        >
                          {src.sourceName} x{exact(src.amount, $locale)}
                        </span>
                      {/each}
                      {#if usedBy.length > 10}
                        <span>{$t("common.moreCount", { count: usedBy.length - 10 })}</span>
                      {/if}
                    </div>
                  {/if}
                {/if}
              </td>
              <td
                class="py-1.5 pr-3 text-right tabular-nums {row.missing > 0
                  ? 'text-warning'
                  : 'text-success'}">{exact(row.missing, $locale)}</td
              >
              <td class="py-1.5 pr-3 text-right tabular-nums">{exact(row.target, $locale)}</td>
              <td
                class="py-1.5 pr-3 text-right tabular-nums text-text-secondary"
                title={row.viaCrafting > 0
                  ? $t("goals.viaCrafting", { count: exact(row.viaCrafting, $locale) })
                  : undefined}>{exact(row.needed, $locale)}</td
              >
              <td class="py-1.5 pr-3 text-right tabular-nums text-text-secondary"
                >{exact(row.owned, $locale)}</td
              >
              {#if editable}
                <td class="py-1.5 pr-3">
                  <span class="flex items-center gap-1">
                    <select
                      class="h-6 rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-bg-surface px-1 text-xs text-text-primary"
                      value={row.adjustment?.mode ?? ""}
                      aria-label={$t("goals.colAdjust")}
                      onchange={(event) =>
                        onChangeAdjustment(
                          row,
                          event.currentTarget.value as AdjustmentMode | "",
                          row.adjustment?.value ?? NaN,
                        )}
                    >
                      <option value="">{$t("common.none")}</option>
                      {#each Object.entries(modeLabels) as [mode, modeLabel] (mode)}
                        <option value={mode}>{modeLabel}</option>
                      {/each}
                    </select>
                    {#if row.adjustment}
                      <input
                        type="number"
                        min="0"
                        step={row.adjustment.mode === "multiply" ? "0.25" : "1"}
                        class="{inputClass} w-24"
                        value={row.adjustment.value}
                        aria-label={modeLabels[row.adjustment.mode]}
                        onchange={(event) =>
                          onChangeAdjustment(
                            row,
                            row.adjustment?.mode ?? "",
                            Number(event.currentTarget.value),
                          )}
                      />
                    {/if}
                  </span>
                </td>
              {/if}
              <td class="py-1.5 text-xs text-text-secondary">
                {#each farmSpotsFor(row.uniqueName) as spot (spot.place)}
                  <div class="mb-1">
                    <span class="font-semibold text-text-primary">{spot.place}</span>
                    <span
                      class="ml-1 rounded-[var(--radius-sm)] border border-border px-1 text-text-muted"
                      >{spot.style === "meta"
                        ? $t("goals.styleMeta")
                        : $t("goals.styleCasual")}</span
                    >
                    <div>{spot.method}</div>
                  </div>
                {/each}
              </td>
            </tr>
          {:else}
            <tr>
              <td colspan="7" class="py-6 text-center text-text-muted">
                {$t("goals.nothingShort")}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </ThemedPanel>

  {#if result.skipped.length > 0}
    <ThemedPanel className="flex flex-col gap-2 p-4">
      <div class="flex items-center gap-3">
        <p class="m-0 text-sm text-text-secondary">
          {$t("goals.skippedNote", { count: exact(result.skipped.length, $locale) })}
        </p>
        <ThemedButton
          size="compact"
          className="ml-auto"
          onClick={() => (showSkipped = !showSkipped)}
        >
          {showSkipped ? $t("goals.hideSkipped") : $t("goals.showSkipped")}
        </ThemedButton>
      </div>
      {#if showSkipped}
        <p class="m-0 text-xs text-text-muted">
          {result.skipped.map((uniqueName) => label(uniqueName)).join(", ")}
        </p>
      {/if}
    </ThemedPanel>
  {/if}
</div>
