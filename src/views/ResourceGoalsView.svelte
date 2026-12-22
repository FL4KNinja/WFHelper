<script lang="ts">
  import ItemImage from "../components/ItemImage.svelte";
  import SearchBox from "../components/SearchBox.svelte";
  import SegmentedControl from "../components/SegmentedControl.svelte";
  import SummaryStrip, { type SummaryStripItem } from "../components/SummaryStrip.svelte";
  import ThemedButton from "../components/ThemedButton.svelte";
  import ThemedPanel from "../components/ThemedPanel.svelte";
  import { CREDITS_ICON_URL } from "../lib/assetUrls.js";
  import { fallbackNameFromUniqueName } from "../../config/shared/displayName.js";
  import { locale, tr as t } from "../lib/i18n.js";
  import { itemLabel } from "../lib/itemLabel.js";
  import {
    DEFAULT_CONFIG_ID,
    configTargets,
    everythingTargets,
    goalRows,
    type AdjustmentMode,
    type GoalBase,
    type GoalRow,
    type ResourceGoalConfig,
  } from "../lib/resourceGoals/configs.js";
  import { farmSpotsFor } from "../lib/resourceGoals/farmSpots.js";
  import { computeRequirements } from "../lib/resourceGoals/requirements.js";
  import { componentOwnership, foundryData, inventoryData, itemDb } from "../stores/data.js";
  import { masteryData } from "../stores/mastery.js";
  import {
    activeGoalConfigId,
    deleteConfig,
    findConfig,
    resourceGoalConfigs,
    saveConfigAs,
    setAdjustment,
    updateConfig,
  } from "../stores/resourceGoals.js";

  const SUGGESTION_LIMIT = 8;

  let search = $state("");
  let onlyMissing = $state(true);
  let newName = $state("");
  let itemQuery = $state("");
  let resourceQuery = $state("");
  let showSkipped = $state(false);

  const config = $derived(findConfig($resourceGoalConfigs, $activeGoalConfigId));
  const editable = $derived(config.id !== DEFAULT_CONFIG_ID);

  const inFoundry = $derived(
    new Set(
      $foundryData.building
        .map((build) => build.productUniqueName)
        .filter((uniqueName): uniqueName is string => typeof uniqueName === "string"),
    ),
  );
  const everything = $derived(everythingTargets($masteryData?.items ?? [], inFoundry));
  const targets = $derived(configTargets(config, everything));
  const result = $derived(computeRequirements(targets, $itemDb, $componentOwnership));
  const rows = $derived(goalRows(config, result.resources, $componentOwnership));

  const ownedCredits = $derived.by(() => {
    const raw = ($inventoryData as { RegularCredits?: unknown } | null)?.RegularCredits;
    return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
  });

  // Exact counts: a compact "1.3M" hides the difference this view exists to show.
  function exact(value: number, code: string): string {
    return value.toLocaleString(code);
  }

  function label(uniqueName: string): string {
    return itemLabel($itemDb[uniqueName]) || fallbackNameFromUniqueName(uniqueName);
  }

  const visibleRows = $derived.by(() => {
    const query = search.trim().toLowerCase();
    return rows.filter(
      (row) =>
        (!onlyMissing || row.missing > 0) &&
        (!query || label(row.uniqueName).toLowerCase().includes(query)),
    );
  });

  const summary = $derived<SummaryStripItem[]>([
    {
      key: "items",
      label: $t("goals.summaryItems"),
      value: exact(result.costed, $locale),
    },
    {
      key: "short",
      label: $t("goals.summaryShort"),
      value: exact(rows.filter((row) => row.missing > 0).length, $locale),
      tone: "warning",
    },
    {
      key: "credits",
      label: $t("goals.summaryCredits"),
      value: exact(Math.max(0, result.credits - ownedCredits), $locale),
      icon: CREDITS_ICON_URL,
      subtext: $t("goals.creditsOfTotal", {
        owned: exact(ownedCredits, $locale),
        total: exact(result.credits, $locale),
      }),
    },
    {
      key: "skipped",
      label: $t("goals.summarySkipped"),
      value: exact(result.skipped.length, $locale),
    },
  ]);

  const configOptions = $derived([
    { id: DEFAULT_CONFIG_ID, name: $t("goals.defaultConfig") },
    ...$resourceGoalConfigs.map((saved) => ({ id: saved.id, name: saved.name })),
  ]);

  const baseOptions = $derived<Array<{ value: GoalBase; label: string }>>([
    { value: "everything", label: $t("goals.baseEverything") },
    { value: "items", label: $t("goals.baseItems") },
  ]);

  const modeLabels = $derived<Record<AdjustmentMode, string>>({
    multiply: $t("goals.modeMultiply"),
    add: $t("goals.modeAdd"),
    target: $t("goals.modeTarget"),
  });

  const itemSuggestions = $derived.by(() => {
    const query = itemQuery.trim().toLowerCase();
    if (query.length < 2) return [];
    const picked = new Set(config.items.map((item) => item.uniqueName));
    const out: Array<{ uniqueName: string; name: string }> = [];
    for (const item of $masteryData?.items ?? []) {
      const uniqueName = item.uniqueName || item.internalName;
      if (!uniqueName || picked.has(uniqueName) || !$itemDb[uniqueName]?.recipe) continue;
      const name = itemLabel(item);
      if (!name.toLowerCase().includes(query)) continue;
      out.push({ uniqueName, name });
      if (out.length >= SUGGESTION_LIMIT) break;
    }
    return out;
  });

  const resourceSuggestions = $derived.by(() => {
    const query = resourceQuery.trim().toLowerCase();
    if (query.length < 2) return [];
    const shown = new Set(rows.map((row) => row.uniqueName));
    const out: Array<{ uniqueName: string; name: string }> = [];
    for (const [uniqueName, entry] of Object.entries($itemDb)) {
      if (entry.category !== "Resource" || shown.has(uniqueName)) continue;
      if (uniqueName.includes("/Types/Recipes/")) continue;
      const name = itemLabel(entry);
      if (!name || !name.toLowerCase().includes(query)) continue;
      out.push({ uniqueName, name });
      if (out.length >= SUGGESTION_LIMIT) break;
    }
    return out;
  });

  function selectConfig(id: string): void {
    activeGoalConfigId.set(id);
  }

  function saveAsNew(): void {
    if (saveConfigAs(config, newName)) newName = "";
  }

  function edit(change: (draft: ResourceGoalConfig) => ResourceGoalConfig): void {
    updateConfig(config.id, change);
  }

  function setBase(base: GoalBase): void {
    edit((draft) => ({ ...draft, base }));
  }

  function setMultiplier(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    edit((draft) => ({ ...draft, multiplier: value }));
  }

  function addItem(uniqueName: string): void {
    edit((draft) => ({ ...draft, items: [...draft.items, { uniqueName, count: 1 }] }));
    itemQuery = "";
  }

  function setItemCount(uniqueName: string, count: number): void {
    if (!Number.isFinite(count) || count < 1) return;
    edit((draft) => ({
      ...draft,
      items: draft.items.map((item) =>
        item.uniqueName === uniqueName ? { ...item, count: Math.round(count) } : item,
      ),
    }));
  }

  function removeItem(uniqueName: string): void {
    edit((draft) => ({
      ...draft,
      items: draft.items.filter((item) => item.uniqueName !== uniqueName),
    }));
  }

  function changeAdjustment(row: GoalRow, mode: AdjustmentMode | "", raw: number): void {
    if (mode === "") {
      setAdjustment(config.id, row.uniqueName, null);
      return;
    }
    const value = Number.isFinite(raw) && raw >= 0 ? raw : mode === "multiply" ? 1 : 0;
    setAdjustment(config.id, row.uniqueName, { mode, value });
  }

  function addResourceTarget(uniqueName: string): void {
    setAdjustment(config.id, uniqueName, { mode: "target", value: 0 });
    resourceQuery = "";
  }

  const inputClass =
    "h-6 rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-[var(--ui-control-bg)] px-1.5 text-xs text-text-primary outline-none focus:border-accent-dim";
</script>

{#snippet resourceName(uniqueName: string)}
  <span class="flex min-w-0 items-center gap-2">
    <span class="flex h-6 w-6 shrink-0 items-center justify-center">
      <ItemImage
        src={$itemDb[uniqueName]?.imageUrl ?? null}
        alt={label(uniqueName)}
        cls="max-h-6 max-w-6 object-contain"
      />
    </span>
    <span class="min-w-0 truncate" title={label(uniqueName)}>{label(uniqueName)}</span>
  </span>
{/snippet}

{#snippet suggestionList(
  list: Array<{ uniqueName: string; name: string }>,
  pick: (uniqueName: string) => void,
)}
  {#if list.length > 0}
    <ul class="m-0 flex list-none flex-col gap-1 p-0">
      {#each list as suggestion (suggestion.uniqueName)}
        <li>
          <ThemedButton size="compact" onClick={() => pick(suggestion.uniqueName)}>
            + {suggestion.name}
          </ThemedButton>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

<section class="view active" data-resource-goals-view>
  <div class="mx-auto flex w-full max-w-[1280px] flex-col gap-4 py-4">
    <header class="view-header mb-0 flex-wrap items-end gap-3">
      <div class="flex flex-col gap-1">
        <h2>{$t("nav.resourceGoals")}</h2>
        <p class="m-0 text-sm text-text-secondary">{$t("goals.subtitle")}</p>
      </div>
      <div class="ml-auto flex flex-wrap items-center gap-2">
        <select
          class="h-6 cursor-pointer rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-bg-surface px-1.5 text-xs text-text-primary"
          value={config.id}
          aria-label={$t("goals.configLabel")}
          data-goal-config-select
          onchange={(event) => selectConfig(event.currentTarget.value)}
        >
          {#each configOptions as option (option.id)}
            <option value={option.id}>{option.name}</option>
          {/each}
        </select>
        <input
          class={inputClass}
          placeholder={$t("goals.newConfigName")}
          bind:value={newName}
          data-goal-new-name
          onkeydown={(event) => event.key === "Enter" && saveAsNew()}
        />
        <ThemedButton size="compact" disabled={!newName.trim()} onClick={saveAsNew}>
          {$t("goals.saveAsNew")}
        </ThemedButton>
        {#if editable}
          <ThemedButton size="compact" onClick={() => deleteConfig(config.id)}>
            {$t("common.delete")}
          </ThemedButton>
        {/if}
      </div>
    </header>

    {#if !$masteryData}
      <ThemedPanel className="p-8">
        <p class="m-0 text-center text-sm text-text-muted">{$t("goals.noInventory")}</p>
      </ThemedPanel>
    {:else}
      <SummaryStrip items={summary} />

      {#if editable}
        <ThemedPanel className="flex flex-col gap-3 p-4">
          <div class="flex flex-wrap items-center gap-3">
            <SegmentedControl value={config.base} options={baseOptions} onChange={setBase} />
            <label class="flex items-center gap-2 text-xs text-text-secondary">
              {$t("goals.multiplier")}
              <input
                type="number"
                min="0"
                step="0.25"
                class="{inputClass} w-20"
                value={config.multiplier}
                data-goal-multiplier
                onchange={(event) => setMultiplier(Number(event.currentTarget.value))}
              />
            </label>
            <span class="text-xs text-text-muted">{$t("goals.multiplierHint")}</span>
          </div>

          <div class="grid gap-3 min-[900px]:grid-cols-2">
            <div class="flex flex-col gap-2">
              <h3 class="m-0 font-display text-sm font-semibold text-text-primary">
                {config.base === "items" ? $t("goals.pickedItems") : $t("goals.extraItems")}
              </h3>
              {#each config.items as item (item.uniqueName)}
                <div class="flex items-center gap-2 text-sm">
                  {@render resourceName(item.uniqueName)}
                  <input
                    type="number"
                    min="1"
                    class="{inputClass} ml-auto w-16"
                    value={item.count}
                    aria-label={$t("goals.copies")}
                    onchange={(event) =>
                      setItemCount(item.uniqueName, Number(event.currentTarget.value))}
                  />
                  <ThemedButton size="compact" onClick={() => removeItem(item.uniqueName)}>
                    {$t("goals.removeItem")}
                  </ThemedButton>
                </div>
              {/each}
              <SearchBox bind:value={itemQuery} placeholder={$t("goals.addItem")} />
              {@render suggestionList(itemSuggestions, addItem)}
            </div>
            <div class="flex flex-col gap-2">
              <h3 class="m-0 font-display text-sm font-semibold text-text-primary">
                {$t("goals.addResource")}
              </h3>
              <p class="m-0 text-xs text-text-muted">{$t("goals.addResourceHint")}</p>
              <SearchBox bind:value={resourceQuery} placeholder={$t("goals.searchResource")} />
              {@render suggestionList(resourceSuggestions, addResourceTarget)}
            </div>
          </div>
        </ThemedPanel>
      {:else}
        <p class="m-0 text-sm text-text-secondary" data-goal-default-note>
          {$t("goals.defaultNote")}
        </p>
      {/if}

      <ThemedPanel className="flex flex-col gap-3 p-4">
        <div class="flex flex-wrap items-center gap-3">
          <h3 class="m-0 font-display text-base font-semibold text-text-primary">
            {$t("nav.resources")}
          </h3>
          <SearchBox bind:value={search} class="ml-auto w-64" />
          <ThemedButton
            size="compact"
            active={onlyMissing}
            onClick={() => (onlyMissing = !onlyMissing)}
          >
            {$t("goals.onlyMissing")}
          </ThemedButton>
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
                <tr class="border-t border-border align-middle" data-goal-row={row.uniqueName}>
                  <td class="min-w-[12rem] py-1.5 pr-3">{@render resourceName(row.uniqueName)}</td>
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
                            changeAdjustment(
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
                              changeAdjustment(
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

      {#if result.refined.some((craft) => craft.crafts > 0)}
        <ThemedPanel className="flex flex-col gap-2 p-4">
          <h3 class="m-0 font-display text-base font-semibold text-text-primary">
            {$t("goals.refined")}
          </h3>
          <p class="m-0 text-xs text-text-muted">{$t("goals.refinedHint")}</p>
          <table class="w-full border-collapse text-sm">
            <thead>
              <tr class="text-left text-xs uppercase tracking-[0.05em] text-text-muted">
                <th class="py-1 pr-3 font-normal">{$t("goals.colResource")}</th>
                <th class="py-1 pr-3 text-right font-normal">{$t("goals.colCrafts")}</th>
                <th class="py-1 pr-3 text-right font-normal">{$t("goals.colPerCraft")}</th>
                <th class="py-1 pr-3 text-right font-normal">{$t("goals.colNeeded")}</th>
                <th class="py-1 text-right font-normal">{$t("goals.colOwned")}</th>
              </tr>
            </thead>
            <tbody>
              {#each result.refined.filter((craft) => craft.crafts > 0) as craft (craft.uniqueName)}
                <tr class="border-t border-border">
                  <td class="min-w-[12rem] py-1.5 pr-3">{@render resourceName(craft.uniqueName)}</td
                  >
                  <td class="py-1.5 pr-3 text-right tabular-nums">{exact(craft.crafts, $locale)}</td
                  >
                  <td class="py-1.5 pr-3 text-right tabular-nums text-text-secondary"
                    >{exact(craft.perCraft, $locale)}</td
                  >
                  <td class="py-1.5 pr-3 text-right tabular-nums text-text-secondary"
                    >{exact(craft.needed, $locale)}</td
                  >
                  <td class="py-1.5 text-right tabular-nums text-text-secondary"
                    >{exact(craft.owned, $locale)}</td
                  >
                </tr>
              {/each}
            </tbody>
          </table>
        </ThemedPanel>
      {/if}

      {#if result.parts.length > 0}
        <ThemedPanel className="flex flex-col gap-2 p-4">
          <h3 class="m-0 font-display text-base font-semibold text-text-primary">
            {$t("goals.parts")}
          </h3>
          <p class="m-0 text-xs text-text-muted">{$t("goals.partsHint")}</p>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-x-4 gap-y-1 text-sm">
            {#each result.parts as part (part.uniqueName)}
              <div class="flex min-w-0 items-center gap-2">
                {@render resourceName(part.uniqueName)}
                <span class="ml-auto shrink-0 tabular-nums text-text-secondary"
                  >×{part.missing}</span
                >
              </div>
            {/each}
          </div>
        </ThemedPanel>
      {/if}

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
    {/if}
  </div>
</section>
