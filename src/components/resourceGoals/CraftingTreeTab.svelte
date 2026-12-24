<script lang="ts">
  import { SvelteSet } from "svelte/reactivity";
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
  import type { PrerequisiteMode, ResourceGoalConfig } from "../../lib/resourceGoals/configs.js";
  import type {
    DemandContribution,
    RequirementResult,
  } from "../../lib/resourceGoals/requirements.js";
  import type { ItemDbEntry } from "../../types/inventory.js";

  type TreeFilter = "all" | "toCraft" | "ready" | "auto" | "manual";
  type RefinedSortKey = "crafts" | "needed" | "name";

  interface Props {
    result: RequirementResult;
    config: Readonly<ResourceGoalConfig>;
    editable: boolean;
    itemDb: Record<string, ItemDbEntry>;
    onSetPrerequisiteMode: (mode: PrerequisiteMode) => void;
    onToggleKeepWeapon: (weaponUniqueName: string) => void;
    onInspectUniqueName: (uniqueName: string) => void;
  }

  let {
    result,
    config,
    editable,
    itemDb,
    onSetPrerequisiteMode,
    onToggleKeepWeapon,
    onInspectUniqueName,
  }: Props = $props();

  let search = $state("");
  let filter = $state<TreeFilter>("all");
  let sortKey = $state<RefinedSortKey>("crafts");
  let sortDir = $state<SortDirection>("desc");
  const expandedUsedBy = new SvelteSet<string>();

  const query = $derived(search.trim().toLowerCase());
  const keepSet = $derived(new SvelteSet(config.keepWeaponIds));

  function label(uniqueName: string): string {
    return itemLabel(itemDb[uniqueName]) || fallbackNameFromUniqueName(uniqueName);
  }

  function toggleUsedBy(key: string): void {
    if (expandedUsedBy.has(key)) expandedUsedBy.delete(key);
    else expandedUsedBy.add(key);
  }

  const prereqOptions = $derived<Array<{ value: PrerequisiteMode; label: string }>>([
    { value: "consume", label: $t("goals.prereqConsume") },
    { value: "keep", label: $t("goals.prereqKeep") },
  ]);

  const filterOptions = $derived<Array<{ value: TreeFilter; label: string }>>([
    { value: "all", label: $t("common.all") },
    { value: "toCraft", label: $t("goals.treeToCraft") },
    { value: "ready", label: $t("goals.treeReady") },
    { value: "auto", label: $t("goals.treeAuto") },
    { value: "manual", label: $t("goals.treeManual") },
  ]);

  const visiblePrereqs = $derived(
    result.prerequisites.filter((row) => {
      if (query && !label(row.uniqueName).toLowerCase().includes(query)) return false;
      if (filter === "toCraft") return row.toCraft > 0;
      if (filter === "ready") return false;
      if (filter === "manual") return false;
      return true;
    }),
  );

  const sortOptions = $derived<ReadonlyArray<readonly [RefinedSortKey, string]>>([
    ["crafts", $t("goals.colCrafts")],
    ["needed", $t("goals.colNeeded")],
    ["name", $t("common.name")],
  ]);

  const visibleRefined = $derived.by(() => {
    const filtered = result.refined.filter((row) => {
      if (query && !label(row.uniqueName).toLowerCase().includes(query)) return false;
      if (filter === "toCraft") return row.crafts > 0;
      if (filter === "ready") return row.crafts > 0 && row.readyToCraft;
      if (filter === "auto") return row.autoUnits > 0;
      if (filter === "manual") return row.manualUnits > 0;
      return true;
    });
    const sign = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "name") return sign * label(a.uniqueName).localeCompare(label(b.uniqueName));
      if (sortKey === "needed") return sign * (a.needed - b.needed);
      return sign * (a.crafts - b.crafts);
    });
  });

  const visibleParts = $derived(
    result.parts.filter((row) => {
      if (query && !label(row.uniqueName).toLowerCase().includes(query)) return false;
      if (filter === "ready" || filter === "manual") return false;
      return true;
    }),
  );
</script>

{#snippet usedByBlock(key: string, sources: readonly DemandContribution[])}
  {#if sources.length > 0 && expandedUsedBy.has(key)}
    <div class="mt-1 flex flex-wrap gap-1 text-xs text-text-muted">
      {#each sources.slice(0, 12) as src (`${key}:${src.sourceId}`)}
        <span class="rounded-[var(--radius-sm)] border border-border bg-bg-base px-1.5 py-0.5">
          {src.sourceName}
          <span class="tabular-nums text-text-secondary">x{src.amount.toLocaleString($locale)}</span
          >
        </span>
      {/each}
      {#if sources.length > 12}
        <span>{$t("common.moreCount", { count: sources.length - 12 })}</span>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet itemButton(uniqueName: string)}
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
      class="min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-left font-medium text-text-primary hover:text-accent hover:underline"
      title={label(uniqueName)}
      onclick={() => onInspectUniqueName(uniqueName)}
    >
      {label(uniqueName)}
    </button>
  </span>
{/snippet}

<div class="flex flex-col gap-4" data-crafting-tree-tab>
  <ThemedPanel className="view-sticky-filters flex flex-wrap items-center gap-3 p-4">
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-xs font-medium text-text-secondary">{$t("goals.prereqLabel")}</span>
      <SegmentedControl
        value={config.prerequisiteWeapons}
        options={prereqOptions}
        disabled={!editable}
        onChange={onSetPrerequisiteMode}
      />
    </div>
    <SegmentedControl value={filter} options={filterOptions} onChange={(v) => (filter = v)} />
    <SortControl
      value={sortKey}
      options={sortOptions}
      direction={sortDir}
      onSelect={(key) => (sortKey = key as RefinedSortKey)}
      onToggleDirection={() => (sortDir = sortDir === "asc" ? "desc" : "asc")}
    />
    <SearchBox bind:value={search} class="ml-auto min-w-[12rem] w-60" />
  </ThemedPanel>

  {#if visiblePrereqs.length > 0}
    <ThemedPanel className="flex flex-col gap-2 p-4">
      <h3 class="m-0 font-display text-base font-semibold text-text-primary">
        {$t("goals.prereqLabel")}
      </h3>
      <p class="m-0 text-xs text-text-muted">{$t("goals.prereqHint")}</p>
      <div class="flex flex-col divide-y divide-border">
        {#each visiblePrereqs as row (row.uniqueName)}
          {@const key = `prereq:${row.uniqueName}`}
          {@const pinned = keepSet.has(row.uniqueName)}
          <div class="py-2 text-sm">
            <div class="flex flex-wrap items-center gap-2">
              <div class="min-w-[12rem] flex-1">{@render itemButton(row.uniqueName)}</div>

              <span
                class="rounded-[var(--radius-sm)] border px-1.5 text-xs {row.mastered
                  ? 'border-success/30 bg-success/10 text-success'
                  : 'border-warning/30 bg-warning/10 text-warning'}"
              >
                {row.mastered ? $t("common.mastered") : $t("common.notMastered")}
              </span>

              <span class="text-xs tabular-nums text-text-secondary">
                {$t("common.owned")}: {row.owned.toLocaleString($locale)}
              </span>

              {#if row.pending > 0}
                <span class="text-xs tabular-nums text-warning">
                  {$t("foundry.status.building")}: {row.pending.toLocaleString($locale)}
                </span>
              {/if}

              <span class="text-xs tabular-nums text-text-secondary">
                {$t("goals.treeNeededLabel", { count: row.needed.toLocaleString($locale) })}
              </span>

              <span
                class="rounded-[var(--radius-sm)] border px-1.5 text-xs font-semibold tabular-nums {row.toCraft >
                0
                  ? 'border-warning/30 bg-warning/10 text-warning'
                  : 'border-success/30 bg-success/10 text-success'}"
              >
                {row.toCraft > 0
                  ? $t("goals.treeToCraftCount", { count: row.toCraft.toLocaleString($locale) })
                  : $t("goals.treeSatisfied")}
              </span>

              {#if editable && config.prerequisiteWeapons === "consume"}
                <ThemedButton
                  size="compact"
                  active={pinned}
                  onClick={() => onToggleKeepWeapon(row.uniqueName)}
                >
                  {pinned ? $t("goals.keepMineLocked") : $t("goals.keepMine")}
                </ThemedButton>
              {/if}

              {#if row.usedBy.length > 0}
                <ThemedButton size="compact" onClick={() => toggleUsedBy(key)}>
                  {$t("goals.usedByCount", { count: row.usedBy.length })}
                </ThemedButton>
              {/if}
            </div>
            {@render usedByBlock(key, row.usedBy)}
          </div>
        {/each}
      </div>
    </ThemedPanel>
  {/if}

  {#if visibleRefined.length > 0}
    <ThemedPanel className="flex flex-col gap-2 p-4">
      <h3 class="m-0 font-display text-base font-semibold text-text-primary">
        {$t("goals.refined")}
      </h3>
      <p class="m-0 text-xs text-text-muted">{$t("goals.refinedHint")}</p>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="text-left text-xs uppercase tracking-[0.05em] text-text-muted">
              <th class="py-1 pr-3 font-normal">{$t("goals.colResource")}</th>
              <th class="py-1 pr-3 text-right font-normal">{$t("goals.colCrafts")}</th>
              <th class="py-1 pr-3 text-right font-normal">{$t("goals.colPerCraft")}</th>
              <th class="py-1 pr-3 text-right font-normal">{$t("goals.colNeeded")}</th>
              <th class="py-1 pr-3 text-right font-normal">{$t("goals.colOwned")}</th>
              <th class="py-1 font-normal">{$t("goals.colStatus")}</th>
            </tr>
          </thead>
          <tbody>
            {#each visibleRefined as craft (craft.uniqueName)}
              {@const key = `refined:${craft.uniqueName}`}
              <tr class="border-t border-border align-middle">
                <td class="min-w-[14rem] py-1.5 pr-3">
                  {@render itemButton(craft.uniqueName)}
                  <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                    {#if craft.autoUnits > 0}
                      <span class="text-accent">
                        {$t("goals.badgeAuto", { count: craft.autoUnits.toLocaleString($locale) })}
                      </span>
                    {/if}
                    {#if craft.manualUnits > 0}
                      <span>
                        {$t("goals.manualUnits", {
                          count: craft.manualUnits.toLocaleString($locale),
                        })}
                      </span>
                    {/if}
                    {#if craft.usedBy.length > 0}
                      <button
                        type="button"
                        class="cursor-pointer border-0 bg-transparent p-0 text-xs text-text-secondary underline hover:text-accent"
                        onclick={() => toggleUsedBy(key)}
                      >
                        {$t("goals.usedByCount", { count: craft.usedBy.length })}
                      </button>
                    {/if}
                  </div>
                  {@render usedByBlock(key, craft.usedBy)}
                </td>
                <td class="py-1.5 pr-3 text-right tabular-nums"
                  >{craft.crafts.toLocaleString($locale)}</td
                >
                <td class="py-1.5 pr-3 text-right tabular-nums text-text-secondary">
                  {craft.perCraft.toLocaleString($locale)}
                </td>
                <td class="py-1.5 pr-3 text-right tabular-nums text-text-secondary">
                  {craft.needed.toLocaleString($locale)}
                </td>
                <td class="py-1.5 pr-3 text-right tabular-nums text-text-secondary">
                  {craft.owned.toLocaleString($locale)}
                  {#if craft.pending > 0}
                    <span class="ml-1 text-xs text-warning">(+{craft.pending})</span>
                  {/if}
                </td>
                <td class="py-1.5">
                  {#if craft.crafts === 0}
                    <span class="text-xs text-success">{$t("goals.treeSatisfied")}</span>
                  {:else if craft.readyToCraft}
                    <span
                      class="rounded-[var(--radius-sm)] border border-success/30 bg-success/10 px-1.5 text-xs text-success"
                    >
                      {$t("goals.treeReady")}
                    </span>
                  {:else}
                    <span class="text-xs text-text-muted">{$t("goals.treeWaiting")}</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </ThemedPanel>
  {/if}

  {#if visibleParts.length > 0}
    <ThemedPanel className="flex flex-col gap-2 p-4">
      <h3 class="m-0 font-display text-base font-semibold text-text-primary">
        {$t("goals.parts")}
      </h3>
      <p class="m-0 text-xs text-text-muted">{$t("goals.partsHint")}</p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-2 text-sm">
        {#each visibleParts as part (part.uniqueName)}
          {@const key = `part:${part.uniqueName}`}
          <div class="rounded-[var(--radius-md)] border border-border bg-bg-base p-2">
            <div class="flex min-w-0 items-center gap-2">
              <div class="min-w-0 flex-1">{@render itemButton(part.uniqueName)}</div>
              <span class="shrink-0 tabular-nums text-text-secondary">
                x{part.missing.toLocaleString($locale)}
              </span>
              {#if (part.usedBy?.length ?? 0) > 0}
                <button
                  type="button"
                  class="cursor-pointer border-0 bg-transparent p-0 text-xs text-text-muted underline hover:text-accent"
                  onclick={() => toggleUsedBy(key)}
                >
                  {part.usedBy?.length}
                </button>
              {/if}
            </div>
            {@render usedByBlock(key, part.usedBy ?? [])}
          </div>
        {/each}
      </div>
    </ThemedPanel>
  {/if}

  {#if visiblePrereqs.length === 0 && visibleRefined.length === 0 && visibleParts.length === 0}
    <ThemedPanel className="p-8">
      <p class="m-0 text-center text-sm text-text-muted">{$t("goals.treeEmpty")}</p>
    </ThemedPanel>
  {/if}
</div>
