<script lang="ts">
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import CatalogItemRow from "./CatalogItemRow.svelte";
  import SearchBox from "../SearchBox.svelte";
  import SegmentedControl from "../SegmentedControl.svelte";
  import ThemedButton from "../ThemedButton.svelte";
  import ThemedPanel from "../ThemedPanel.svelte";
  import { locale, tr as t } from "../../lib/i18n.js";
  import type { ResourceGoalConfig } from "../../lib/resourceGoals/configs.js";
  import type { DemandContribution } from "../../lib/resourceGoals/requirements.js";
  import {
    CATALOG_DOMAINS,
    CATALOG_SUBTABS,
    type CatalogDomainId,
    type CatalogIndex,
    type CatalogItem,
    type SubtabId,
  } from "../../lib/resourceGoals/taxonomy.js";

  const PAGE_SIZE = 80;

  interface Props {
    catalog: CatalogIndex;
    config: Readonly<ResourceGoalConfig>;
    editable: boolean;
    ownership: ReadonlyMap<string, number>;
    pendingOutputs: ReadonlyMap<string, number>;
    activeDojoColorResearch: string | null;
    masteredSet: ReadonlySet<string>;
    autoDemand: ReadonlyMap<string, { units: number; sources: DemandContribution[] }>;
    onSetManualCount: (id: string, count: number) => void;
    onBulkSetManualCounts: (updates: Array<{ id: string; count: number }>) => void;
    onToggleSubtab: (subtab: SubtabId) => void;
    onSetPresetFilters: (patch: {
      includeVaultedPrimes?: boolean;
      includeLoginEventMr?: boolean;
    }) => void;
    onToggleExclude: (id: string) => void;
    onToggleDojoCompleted: (id: string) => void;
    onCustomizeCopy: () => void;
    onInspect: (item: CatalogItem) => void;
  }

  let {
    catalog,
    config,
    editable,
    ownership,
    pendingOutputs,
    activeDojoColorResearch,
    masteredSet,
    autoDemand,
    onSetManualCount,
    onBulkSetManualCounts,
    onToggleSubtab,
    onSetPresetFilters,
    onToggleExclude,
    onToggleDojoCompleted,
    onCustomizeCopy,
    onInspect,
  }: Props = $props();

  let activeDomain = $state<CatalogDomainId>("mastery");
  let activeSubtab = $state<SubtabId>("1A");
  let search = $state("");
  let statusFilter = $state<"all" | "unowned" | "selected">("all");
  let labFilter = $state("all");
  let vaultFilter = $state<"all" | "unvaulted" | "vaulted">("all");
  let themeFilter = $state("all");
  let dryDockFilter = $state<"all" | "fabrication" | "research">("all");
  let page = $state(0);

  const manualPickMap = $derived.by(() => {
    const map = new SvelteMap<string, number>();
    for (const pick of config.items) map.set(pick.uniqueName, pick.count);
    return map;
  });

  const enabledSubtabSet = $derived(new SvelteSet<SubtabId>(config.enabledSubtabs));
  const excludedSet = $derived(new SvelteSet<string>(config.excludedItemIds));
  const completedDojoSet = $derived(new SvelteSet<string>(config.completedDojoIds));

  const query = $derived(search.trim().toLowerCase());

  const domainMeta = $derived(
    CATALOG_DOMAINS.find((d) => d.id === activeDomain) ?? CATALOG_DOMAINS[0],
  );
  const subtabMeta = $derived(CATALOG_SUBTABS[activeSubtab]);

  function matchesSearch(item: CatalogItem): boolean {
    if (!query) return true;
    const text = (item.displayName || item.name).toLowerCase();
    return text.includes(query) || item.name.toLowerCase().includes(query);
  }

  function ownedFor(item: CatalogItem): number {
    return item.resultType ? (ownership.get(item.resultType) ?? 0) : 0;
  }

  function pendingFor(item: CatalogItem): number {
    return item.resultType ? (pendingOutputs.get(item.resultType) ?? 0) : 0;
  }

  function masteredFor(item: CatalogItem): boolean {
    return item.resultType ? masteredSet.has(item.resultType) : false;
  }

  function manualFor(item: CatalogItem): number {
    return manualPickMap.get(item.id) ?? 0;
  }

  function autoFor(item: CatalogItem): { units: number; sources: DemandContribution[] } {
    const byId = autoDemand.get(item.id);
    if (byId) return byId;
    if (item.resultType) {
      const byRt = autoDemand.get(item.resultType);
      if (byRt) return byRt;
    }
    return { units: 0, sources: [] };
  }

  const subtabCounts = $derived.by(() => {
    const counts = new SvelteMap<SubtabId, number>();
    for (const [id, list] of catalog.bySubtab) {
      counts.set(id, query ? list.filter(matchesSearch).length : list.length);
    }
    return counts;
  });

  const domainCounts = $derived.by(() => {
    const counts = new SvelteMap<CatalogDomainId, number>();
    for (const dom of CATALOG_DOMAINS) {
      let total = 0;
      for (const sid of dom.subtabs) total += subtabCounts.get(sid) ?? 0;
      counts.set(dom.id, total);
    }
    return counts;
  });

  const availableLabs = $derived.by(() => {
    const set = new SvelteSet<string>();
    for (const item of catalog.bySubtab.get(activeSubtab) ?? []) {
      if (item.lab) set.add(item.lab);
    }
    return [...set].sort();
  });

  const availableThemes = $derived.by(() => {
    const set = new SvelteSet<string>();
    for (const item of catalog.bySubtab.get("5C") ?? []) {
      if (item.theme) set.add(item.theme);
    }
    return [...set].sort();
  });

  const filteredItems = $derived.by(() => {
    const list = catalog.bySubtab.get(activeSubtab) ?? [];
    return list.filter((item) => {
      if (!matchesSearch(item)) return false;
      if (statusFilter === "selected") {
        if (manualFor(item) <= 0 && autoFor(item).units <= 0) return false;
      } else if (statusFilter === "unowned") {
        if (item.source === "dojo") {
          if (completedDojoSet.has(item.id)) return false;
        } else if (item.domain === "mastery") {
          if (masteredFor(item) || ownedFor(item) > 0 || pendingFor(item) > 0) return false;
        } else if (ownedFor(item) > 0 || pendingFor(item) > 0) {
          return false;
        }
      }
      if ((activeSubtab === "1B" || activeSubtab === "5A") && labFilter !== "all") {
        if (item.lab !== labFilter) return false;
      }
      if (activeSubtab === "1C" && vaultFilter !== "all") {
        if (vaultFilter === "vaulted" && !item.isVaulted) return false;
        if (vaultFilter === "unvaulted" && item.isVaulted) return false;
      }
      if (activeSubtab === "5C" && themeFilter !== "all") {
        if (item.theme !== themeFilter) return false;
      }
      if (activeSubtab === "5E" && dryDockFilter !== "all") {
        if (item.dojoKind !== dryDockFilter) return false;
      }
      return true;
    });
  });

  const totalPages = $derived(Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE)));
  const safePage = $derived(Math.min(page, totalPages - 1));
  const pagedItems = $derived(
    filteredItems.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
  );

  const statusOptions = $derived<Array<{ value: "all" | "unowned" | "selected"; label: string }>>([
    { value: "all", label: $t("common.all") },
    { value: "unowned", label: $t("goals.filterUnowned") },
    { value: "selected", label: $t("goals.filterSelected") },
  ]);

  const vaultOptions = $derived<Array<{ value: "all" | "unvaulted" | "vaulted"; label: string }>>([
    { value: "all", label: $t("common.all") },
    { value: "unvaulted", label: $t("common.unvaulted") },
    { value: "vaulted", label: $t("common.vaulted") },
  ]);

  const dryDockOptions = $derived<
    Array<{ value: "all" | "fabrication" | "research"; label: string }>
  >([
    { value: "all", label: $t("common.all") },
    { value: "fabrication", label: $t("goals.dryDockFab") },
    { value: "research", label: $t("goals.dryDockResearch") },
  ]);

  function selectDomain(domainId: CatalogDomainId): void {
    activeDomain = domainId;
    const dom = CATALOG_DOMAINS.find((d) => d.id === domainId);
    if (dom && !dom.subtabs.includes(activeSubtab)) {
      activeSubtab = dom.subtabs[0];
    }
    labFilter = "all";
    vaultFilter = "all";
    themeFilter = "all";
    dryDockFilter = "all";
    page = 0;
  }

  function selectSubtab(subtabId: SubtabId): void {
    activeSubtab = subtabId;
    labFilter = "all";
    vaultFilter = "all";
    themeFilter = "all";
    dryDockFilter = "all";
    page = 0;
  }

  function addUnownedVisible(): void {
    if (!editable) return;
    const updates: Array<{ id: string; count: number }> = [];
    for (const item of filteredItems) {
      if (manualFor(item) > 0) continue;
      const done =
        item.source === "dojo"
          ? completedDojoSet.has(item.id)
          : item.domain === "mastery"
            ? masteredFor(item) || ownedFor(item) > 0 || pendingFor(item) > 0
            : ownedFor(item) > 0 || pendingFor(item) > 0;
      if (!done) updates.push({ id: item.id, count: 1 });
    }
    if (updates.length > 0) onBulkSetManualCounts(updates);
  }

  function clearSubtabPicks(): void {
    if (!editable) return;
    const updates: Array<{ id: string; count: number }> = [];
    for (const item of catalog.bySubtab.get(activeSubtab) ?? []) {
      if (manualFor(item) > 0) updates.push({ id: item.id, count: 0 });
    }
    if (updates.length > 0) onBulkSetManualCounts(updates);
  }

  const selectClass =
    "h-6 cursor-pointer rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-bg-surface px-1.5 text-xs text-text-primary";
</script>

<div class="flex flex-col gap-3" data-catalog-tab>
  {#if !editable}
    <ThemedPanel className="flex flex-wrap items-center gap-3 px-4 py-2.5">
      <p class="m-0 text-xs text-text-secondary">{$t("goals.readOnlyPresetBanner")}</p>
      <ThemedButton size="compact" className="ml-auto" onClick={onCustomizeCopy}>
        {$t("goals.customizeCopy")}
      </ThemedButton>
    </ThemedPanel>
  {/if}

  <ThemedPanel className="flex flex-col gap-3 p-4">
    <div class="flex flex-wrap items-center gap-2">
      <SearchBox
        bind:value={search}
        placeholder={$t("goals.catalogSearch")}
        class="min-w-[14rem] flex-1"
        onValueChange={() => (page = 0)}
      />
      <SegmentedControl
        value={statusFilter}
        options={statusOptions}
        onChange={(v) => {
          statusFilter = v;
          page = 0;
        }}
      />
    </div>

    <div class="flex flex-wrap gap-1.5 border-b border-border pb-2" role="tablist">
      {#each CATALOG_DOMAINS as dom (dom.id)}
        <button
          type="button"
          role="tab"
          aria-selected={activeDomain === dom.id}
          class="cursor-pointer rounded-[var(--radius-md)] border px-2.5 py-1 text-xs font-medium transition-colors {activeDomain ===
          dom.id
            ? 'border-accent bg-accent text-text-on-accent'
            : 'border-border bg-bg-surface text-text-secondary hover:text-text-primary'}"
          onclick={() => selectDomain(dom.id)}
        >
          {$t(`goals.domain.${dom.id}`)}
          <span class="ml-1 tabular-nums opacity-75">
            {(domainCounts.get(dom.id) ?? 0).toLocaleString($locale)}
          </span>
        </button>
      {/each}
    </div>

    <div class="flex flex-wrap gap-1.5">
      {#each domainMeta.subtabs as sid (sid)}
        {@const included = config.base !== "items" && enabledSubtabSet.has(sid)}
        <button
          type="button"
          data-catalog-subtab={sid}
          class="cursor-pointer rounded-[var(--radius-md)] border px-2 py-1 text-xs transition-colors {activeSubtab ===
          sid
            ? 'border-accent bg-accent/15 font-semibold text-accent'
            : 'border-border bg-bg-base text-text-secondary hover:text-text-primary'}"
          onclick={() => selectSubtab(sid)}
        >
          {#if included}
            <span class="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-success align-middle"></span>
          {/if}
          {$t(`goals.subtab.${sid}`)}
          <span class="ml-1 tabular-nums text-text-muted">
            {(subtabCounts.get(sid) ?? 0).toLocaleString($locale)}
          </span>
        </button>
      {/each}
    </div>

    <div class="flex flex-wrap items-center gap-2 border-t border-border pt-2">
      <div class="flex flex-col">
        <span class="font-display text-sm font-semibold text-text-primary">
          {$t(`goals.subtab.${activeSubtab}`)}
        </span>
        <span class="text-xs text-text-muted">
          {$t("goals.catalogShowing", {
            shown: filteredItems.length.toLocaleString($locale),
            total: (catalog.bySubtab.get(activeSubtab)?.length ?? 0).toLocaleString($locale),
          })}
          {#if subtabMeta.optInOnly}
            - {$t("goals.optInOnlyNote")}
          {/if}
        </span>
      </div>

      <div class="ml-auto flex flex-wrap items-center gap-2">
        {#if (activeSubtab === "1B" || activeSubtab === "5A") && availableLabs.length > 0}
          <select
            class={selectClass}
            value={labFilter}
            aria-label={$t("goals.filterLab")}
            onchange={(e) => {
              labFilter = e.currentTarget.value;
              page = 0;
            }}
          >
            <option value="all">{$t("goals.allLabs")}</option>
            {#each availableLabs as lab (lab)}
              <option value={lab}>{lab}</option>
            {/each}
          </select>
        {/if}

        {#if activeSubtab === "1C"}
          {#if editable && config.base !== "items"}
            <label class="flex cursor-pointer items-center gap-1.5 text-xs text-text-secondary">
              <input
                type="checkbox"
                class="h-3.5 w-3.5 accent-accent"
                checked={config.presetFilters.includeVaultedPrimes}
                onchange={(e) =>
                  onSetPresetFilters({ includeVaultedPrimes: e.currentTarget.checked })}
              />
              {$t("goals.includeVaulted")}
            </label>
          {/if}
          <SegmentedControl
            value={vaultFilter}
            options={vaultOptions}
            onChange={(v) => {
              vaultFilter = v;
              page = 0;
            }}
          />
        {/if}

        {#if activeSubtab === "1H" && editable && config.base !== "items"}
          <label class="flex cursor-pointer items-center gap-1.5 text-xs text-text-secondary">
            <input
              type="checkbox"
              class="h-3.5 w-3.5 accent-accent"
              checked={config.presetFilters.includeLoginEventMr}
              onchange={(e) => onSetPresetFilters({ includeLoginEventMr: e.currentTarget.checked })}
            />
            {$t("goals.includeLoginEvent")}
          </label>
        {/if}

        {#if activeSubtab === "5C" && availableThemes.length > 0}
          <select
            class={selectClass}
            value={themeFilter}
            aria-label={$t("goals.filterTheme")}
            onchange={(e) => {
              themeFilter = e.currentTarget.value;
              page = 0;
            }}
          >
            <option value="all">{$t("goals.allThemes")}</option>
            {#each availableThemes as theme (theme)}
              <option value={theme}>{theme}</option>
            {/each}
          </select>
        {/if}

        {#if activeSubtab === "5E"}
          <SegmentedControl
            value={dryDockFilter}
            options={dryDockOptions}
            onChange={(v) => {
              dryDockFilter = v;
              page = 0;
            }}
          />
        {/if}

        {#if editable && config.base !== "items"}
          <ThemedButton
            size="compact"
            active={enabledSubtabSet.has(activeSubtab)}
            onClick={() => onToggleSubtab(activeSubtab)}
          >
            {enabledSubtabSet.has(activeSubtab)
              ? $t("goals.subtabIncluded")
              : $t("goals.subtabInclude")}
          </ThemedButton>
        {/if}

        {#if editable}
          <ThemedButton size="compact" onClick={addUnownedVisible}>
            {$t("goals.addUnowned")}
          </ThemedButton>
          <ThemedButton size="compact" onClick={clearSubtabPicks}>
            {$t("goals.clearSubtab")}
          </ThemedButton>
        {/if}
      </div>
    </div>

    <div class="overflow-hidden rounded-[var(--radius-md)] border border-border">
      {#each pagedItems as item (item.id)}
        {@const auto = autoFor(item)}
        <CatalogItemRow
          {item}
          manualCount={manualFor(item)}
          autoUnits={auto.units}
          autoSources={auto.sources}
          {editable}
          inActivePreset={config.base !== "items" && enabledSubtabSet.has(item.subtab)}
          excluded={excludedSet.has(item.id) ||
            Boolean(item.resultType && excludedSet.has(item.resultType))}
          completedDojo={completedDojoSet.has(item.id)}
          ownedCount={ownedFor(item)}
          pendingCount={pendingFor(item) ||
            (activeDojoColorResearch !== null &&
            (item.dojoKey === activeDojoColorResearch ||
              item.resultType === activeDojoColorResearch)
              ? 1
              : 0)}
          mastered={masteredFor(item)}
          clanTier={config.clanTier}
          {onSetManualCount}
          {onToggleExclude}
          {onToggleDojoCompleted}
          {onInspect}
        />
      {:else}
        <p class="m-0 py-8 text-center text-sm text-text-muted">{$t("goals.catalogEmpty")}</p>
      {/each}
    </div>

    {#if totalPages > 1}
      <div class="flex items-center justify-center gap-3 pt-1 text-xs text-text-secondary">
        <ThemedButton
          size="compact"
          disabled={safePage <= 0}
          onClick={() => (page = Math.max(0, safePage - 1))}
        >
          {$t("common.back")}
        </ThemedButton>
        <span class="tabular-nums">
          {$t("goals.pageOf", {
            page: (safePage + 1).toLocaleString($locale),
            total: totalPages.toLocaleString($locale),
          })}
        </span>
        <ThemedButton
          size="compact"
          disabled={safePage >= totalPages - 1}
          onClick={() => (page = Math.min(totalPages - 1, safePage + 1))}
        >
          {$t("common.next")}
        </ThemedButton>
      </div>
    {/if}
  </ThemedPanel>
</div>
