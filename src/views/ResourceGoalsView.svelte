<script lang="ts">
  import { onMount } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import CatalogTab from "../components/resourceGoals/CatalogTab.svelte";
  import CraftingTreeTab from "../components/resourceGoals/CraftingTreeTab.svelte";
  import HeaderTabs from "../components/HeaderTabs.svelte";
  import ResourceTableTab from "../components/resourceGoals/ResourceTableTab.svelte";
  import SummaryStrip, { type SummaryStripItem } from "../components/SummaryStrip.svelte";
  import ThemedButton from "../components/ThemedButton.svelte";
  import ThemedPanel from "../components/ThemedPanel.svelte";
  import { fallbackNameFromUniqueName } from "../../config/shared/displayName.js";
  import { CREDITS_ICON_URL } from "../lib/assetUrls.js";
  import { locale, tr as t } from "../lib/i18n.js";
  import { confirmWithDialog } from "../lib/ipc.js";
  import { itemLabel } from "../lib/itemLabel.js";
  import { buildParsedItemFromDb } from "../lib/parsedItemFromDb.js";
  import {
    DEFAULT_CONFIG_ID,
    DOJO_SOLO_CONFIG_ID,
    ONE_TIME_CONFIG_ID,
    defaultSubtabsForBase,
    goalRows,
    isBuiltinConfigId,
    resolveConfigTargets,
    type AdjustmentMode,
    type GoalBase,
    type GoalRow,
    type PrerequisiteMode,
    type ResourceGoalConfig,
  } from "../lib/resourceGoals/configs.js";
  import type { ClanTier } from "../lib/resourceGoals/dojoScaling.js";
  import { farmSpotsFor } from "../lib/resourceGoals/farmSpots.js";
  import {
    RESOURCE_GOALS_MAX_IMPORT_BYTES,
    exportConfigsJson,
    exportResourceTableJson,
    importConfigsJson,
  } from "../lib/resourceGoals/portable.js";
  import { computeRequirements } from "../lib/resourceGoals/requirements.js";
  import {
    buildCatalogIndex,
    type CatalogItem,
    type SubtabId,
  } from "../lib/resourceGoals/taxonomy.js";
  import {
    activeDojoColorResearch,
    componentOwnership,
    foundryData,
    inventoryData,
    itemDb,
    pendingCraftOutputs,
  } from "../stores/data.js";
  import { dojoCatalog, ensureDojoCatalog } from "../stores/dojoCatalog.js";
  import { masteryData } from "../stores/mastery.js";
  import { activeItem } from "../stores/modals.js";
  import {
    activeGoalConfigId,
    deleteConfig,
    findConfig,
    importConfigs,
    resourceGoalConfigs,
    saveConfigAs,
    setAdjustment,
    setClanTier,
    setManualPick,
    setPrerequisiteMode,
    setPresetFilters,
    toggleDojoCompleted,
    toggleExcludeItem,
    toggleKeepWeapon,
    toggleSubtab,
    updateConfig,
  } from "../stores/resourceGoals.js";
  import { addToast } from "../stores/toasts.js";

  type GoalsTab = "resources" | "catalog" | "tree";

  let activeTab = $state<GoalsTab>("resources");
  let newName = $state("");
  let importInput = $state<HTMLInputElement | null>(null);

  onMount(() => {
    void ensureDojoCatalog();
  });

  const config = $derived(findConfig($resourceGoalConfigs, $activeGoalConfigId));
  const editable = $derived(!isBuiltinConfigId(config.id));

  const catalog = $derived(buildCatalogIndex($itemDb, $dojoCatalog.data));

  const inFoundry = $derived(
    new SvelteSet(
      $foundryData.building
        .map((build) => build.productUniqueName)
        .filter((uniqueName): uniqueName is string => typeof uniqueName === "string"),
    ),
  );

  // Strict mastery check: only explicitly mastered items qualify for fodder reuse.
  const masteredSet = $derived.by(() => {
    const set = new SvelteSet<string>();
    for (const item of $masteryData?.items ?? []) {
      if (item.status !== "mastered") continue;
      const un = item.uniqueName || item.internalName;
      if (un) set.add(un);
    }
    return set;
  });

  const targets = $derived(
    resolveConfigTargets(
      config,
      catalog,
      $masteryData?.items ?? [],
      $componentOwnership,
      $pendingCraftOutputs,
      inFoundry,
    ),
  );

  const result = $derived(
    computeRequirements(targets, $itemDb, $componentOwnership, {
      catalog,
      pendingOutputs: $pendingCraftOutputs,
      masteredSet,
      prerequisiteWeapons: config.prerequisiteWeapons,
      keepWeaponIds: new SvelteSet(config.keepWeaponIds),
      clanTier: config.clanTier,
    }),
  );

  const rows = $derived(goalRows(config, result.resources, $componentOwnership));

  const showClanTier = $derived(
    config.enabledSubtabs.some(
      (sid) => sid === "5A" || sid === "5B" || sid === "5C" || sid === "5D",
    ) || config.items.some((pick) => pick.uniqueName.startsWith("dojo:")),
  );

  const ownedCredits = $derived.by(() => {
    const raw = ($inventoryData as { RegularCredits?: unknown } | null)?.RegularCredits;
    return typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
  });

  function exact(value: number, code: string): string {
    return value.toLocaleString(code);
  }

  function presetDisplayName(id: string): string {
    if (id === DEFAULT_CONFIG_ID) return $t("goals.defaultConfig");
    if (id === ONE_TIME_CONFIG_ID) return $t("goals.presetOneTime");
    if (id === DOJO_SOLO_CONFIG_ID) return $t("goals.presetDojoSolo");
    return config.name;
  }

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
    { id: ONE_TIME_CONFIG_ID, name: $t("goals.presetOneTime") },
    { id: DOJO_SOLO_CONFIG_ID, name: $t("goals.presetDojoSolo") },
    ...$resourceGoalConfigs.map((saved) => ({ id: saved.id, name: saved.name })),
  ]);

  const tabOptions = $derived([
    { key: "resources", label: $t("nav.resources") },
    { key: "catalog", label: $t("goals.tabCatalog") },
    { key: "tree", label: $t("detail.craftingTree") },
  ]);

  function selectConfig(id: string): void {
    activeGoalConfigId.set(id);
  }

  function saveAsNew(): void {
    if (saveConfigAs(config, newName)) newName = "";
  }

  function customizeCopy(): void {
    const baseName = presetDisplayName(config.id);
    const created = saveConfigAs(config, `${baseName} (${$t("common.custom")})`);
    if (created) {
      addToast({ level: "success", message: $t("goals.copyCreatedToast") });
    }
  }

  function edit(change: (draft: ResourceGoalConfig) => ResourceGoalConfig): void {
    updateConfig(config.id, change);
  }

  function setBase(base: GoalBase): void {
    edit((draft) => ({ ...draft, base, enabledSubtabs: defaultSubtabsForBase(base) }));
  }

  function setMultiplier(value: number): void {
    if (!Number.isFinite(value) || value < 0) return;
    edit((draft) => ({ ...draft, multiplier: value }));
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
  }

  function handleBulkSetManualCounts(updates: Array<{ id: string; count: number }>): void {
    edit((draft) => {
      const drop = new SvelteSet(updates.map((u) => u.id));
      const nextItems = draft.items.filter((item) => !drop.has(item.uniqueName));
      for (const u of updates) {
        if (Number.isFinite(u.count) && u.count >= 1) {
          nextItems.push({ uniqueName: u.id, count: Math.round(u.count) });
        }
      }
      return { ...draft, items: nextItems };
    });
  }

  function inspectUniqueName(uniqueName: string): void {
    const entry = $itemDb[uniqueName];
    if (!entry) return;
    activeItem.set(buildParsedItemFromDb(uniqueName, entry, $componentOwnership));
  }

  function inspectCatalogItem(item: CatalogItem): void {
    if (item.resultType && $itemDb[item.resultType]) {
      inspectUniqueName(item.resultType);
    }
  }

  function handleSetPrerequisiteMode(mode: PrerequisiteMode): void {
    setPrerequisiteMode(config.id, mode);
  }

  function handleSetClanTier(tier: ClanTier): void {
    setClanTier(config.id, tier);
  }

  function handleToggleSubtab(subtab: SubtabId): void {
    toggleSubtab(config.id, subtab);
  }

  function downloadJson(filename: string, contents: string): void {
    const blob = new Blob([contents], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function safeSlug(name: string): string {
    return (
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "config"
    );
  }

  function handleExportConfig(): void {
    const displayName = presetDisplayName(config.id);
    const snapshot = editable ? config : { ...config, name: displayName };
    const json = exportConfigsJson([snapshot]);
    const date = new Date().toISOString().slice(0, 10);
    downloadJson(`wfhelper-goal-${safeSlug(displayName)}-${date}.json`, json);
    addToast({ level: "success", message: $t("goals.exportedConfigToast") });
  }

  function handleExportAllConfigs(): void {
    const json = exportConfigsJson($resourceGoalConfigs);
    const date = new Date().toISOString().slice(0, 10);
    downloadJson(`wfhelper-goals-all-${date}.json`, json);
    addToast({ level: "success", message: $t("goals.exportedConfigToast") });
  }

  function handleExportTable(): void {
    const displayName = presetDisplayName(config.id);
    const usedByMap = new Map(result.resources.map((r) => [r.uniqueName, r.usedBy ?? []]));
    const json = exportResourceTableJson({
      configName: displayName,
      base: config.base,
      clanTier: config.clanTier,
      prerequisiteWeapons: config.prerequisiteWeapons,
      multiplier: config.multiplier,
      creditsNeeded: result.credits,
      creditsOwned: ownedCredits,
      rows: rows.map((row) => ({
        uniqueName: row.uniqueName,
        name: itemLabel($itemDb[row.uniqueName]) || fallbackNameFromUniqueName(row.uniqueName),
        stillToFarm: row.missing,
        target: row.target,
        buildsNeed: row.needed,
        viaCrafting: row.viaCrafting,
        owned: row.owned,
        adjustment: row.adjustment,
        usedBy: usedByMap.get(row.uniqueName) ?? [],
        farmSpots: farmSpotsFor(row.uniqueName),
      })),
    });
    const date = new Date().toISOString().slice(0, 10);
    downloadJson(`wfhelper-resources-${safeSlug(displayName)}-${date}.json`, json);
    addToast({ level: "success", message: $t("goals.exportedTableToast") });
  }

  async function handleImportFile(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > RESOURCE_GOALS_MAX_IMPORT_BYTES) {
      addToast({ level: "error", message: $t("goals.importError.tooLarge") });
      return;
    }
    const existingNames = new Set($resourceGoalConfigs.map((c) => c.name));
    const parsed = importConfigsJson(await file.text(), existingNames, catalog);
    if (!parsed.ok) {
      addToast({ level: "error", message: $t(`goals.importError.${parsed.reason}`) });
      return;
    }
    const { added, skippedLimit } = importConfigs(parsed.configs);
    if (added > 0) {
      addToast({ level: "success", message: $t("goals.importSuccess", { count: added }) });
    }
    if (parsed.unknownItemCount > 0) {
      addToast({
        level: "warning",
        message: $t("goals.importUnknownWarn", { count: parsed.unknownItemCount }),
      });
    }
    if (skippedLimit > 0) {
      addToast({
        level: "warning",
        message: $t("goals.importLimitWarn", { count: skippedLimit }),
      });
    }
  }

  async function handleDeleteConfig(): Promise<void> {
    if (!editable) return;
    if (!(await confirmWithDialog($t("goals.deleteConfirm", { name: config.name }), $t))) return;
    deleteConfig(config.id);
  }

  const inputClass =
    "h-6 rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-[var(--ui-control-bg)] px-1.5 text-xs text-text-primary outline-none focus:border-accent-dim";
</script>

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
          <ThemedButton size="compact" onClick={handleDeleteConfig}>
            {$t("common.delete")}
          </ThemedButton>
        {/if}
        <ThemedButton size="compact" onClick={handleExportConfig}>
          {$t("goals.exportConfig")}
        </ThemedButton>
        {#if $resourceGoalConfigs.length > 1}
          <ThemedButton size="compact" onClick={handleExportAllConfigs}>
            {$t("goals.exportAll")}
          </ThemedButton>
        {/if}
        <ThemedButton size="compact" onClick={() => importInput?.click()}>
          {$t("goals.importJson")}
        </ThemedButton>
        <ThemedButton size="compact" onClick={handleExportTable}>
          {$t("goals.exportTable")}
        </ThemedButton>
        <input
          class="hidden"
          type="file"
          accept=".json,application/json"
          bind:this={importInput}
          onchange={handleImportFile}
        />
      </div>
    </header>

    <div class="border-b border-border">
      <HeaderTabs
        options={tabOptions}
        activeKey={activeTab}
        tabAttribute="data-goals-tab"
        tabRole={true}
        onSelect={(key) => (activeTab = key as GoalsTab)}
      />
    </div>

    {#if !$masteryData && activeTab !== "catalog"}
      <ThemedPanel className="flex flex-wrap items-center gap-3 px-4 py-3">
        <p class="m-0 text-sm text-text-muted">{$t("goals.noInventory")}</p>
        <ThemedButton size="compact" className="ml-auto" onClick={() => (activeTab = "catalog")}>
          {$t("goals.tabCatalog")}
        </ThemedButton>
      </ThemedPanel>
    {/if}

    <SummaryStrip items={summary} />

    {#if activeTab === "resources"}
      <ResourceTableTab
        {config}
        {editable}
        {result}
        {rows}
        itemDb={$itemDb}
        {showClanTier}
        onSetBase={setBase}
        onSetMultiplier={setMultiplier}
        onSetPrerequisiteMode={handleSetPrerequisiteMode}
        onSetClanTier={handleSetClanTier}
        onChangeAdjustment={changeAdjustment}
        onAddResourceTarget={addResourceTarget}
        onInspectUniqueName={inspectUniqueName}
      />
    {:else if activeTab === "catalog"}
      <CatalogTab
        {catalog}
        {config}
        {editable}
        ownership={$componentOwnership}
        pendingOutputs={$pendingCraftOutputs}
        activeDojoColorResearch={$activeDojoColorResearch}
        {masteredSet}
        autoDemand={result.autoDemand}
        onSetManualCount={(id, count) => setManualPick(config.id, id, count)}
        onBulkSetManualCounts={handleBulkSetManualCounts}
        onToggleSubtab={handleToggleSubtab}
        onSetPresetFilters={(patch) => setPresetFilters(config.id, patch)}
        onToggleExclude={(id) => toggleExcludeItem(config.id, id)}
        onToggleDojoCompleted={(id) => toggleDojoCompleted(config.id, id)}
        onCustomizeCopy={customizeCopy}
        onInspect={inspectCatalogItem}
      />
    {:else}
      <CraftingTreeTab
        {result}
        {config}
        {editable}
        itemDb={$itemDb}
        onSetPrerequisiteMode={handleSetPrerequisiteMode}
        onToggleKeepWeapon={(id) => toggleKeepWeapon(config.id, id)}
        onInspectUniqueName={inspectUniqueName}
      />
    {/if}
  </div>
</section>
