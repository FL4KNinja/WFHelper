<script lang="ts">
  import ItemImage from "../ItemImage.svelte";
  import ThemedButton from "../ThemedButton.svelte";
  import { locale, tr as t } from "../../lib/i18n.js";
  import { scaleDojoCost, type ClanTier } from "../../lib/resourceGoals/dojoScaling.js";
  import type { DemandContribution } from "../../lib/resourceGoals/requirements.js";
  import type { CatalogItem } from "../../lib/resourceGoals/taxonomy.js";

  interface Props {
    item: CatalogItem;
    manualCount: number;
    autoUnits: number;
    autoSources: readonly DemandContribution[];
    editable: boolean;
    inActivePreset: boolean;
    excluded: boolean;
    completedDojo: boolean;
    ownedCount: number;
    pendingCount: number;
    mastered: boolean;
    clanTier: ClanTier;
    onSetManualCount: (id: string, count: number) => void;
    onToggleExclude: (id: string) => void;
    onToggleDojoCompleted: (id: string) => void;
    onInspect: (item: CatalogItem) => void;
  }

  let {
    item,
    manualCount,
    autoUnits,
    autoSources,
    editable,
    inActivePreset,
    excluded,
    completedDojo,
    ownedCount,
    pendingCount,
    mastered,
    clanTier,
    onSetManualCount,
    onToggleExclude,
    onToggleDojoCompleted,
    onInspect,
  }: Props = $props();

  const label = $derived(item.displayName || item.name);
  const selected = $derived(manualCount > 0);
  const totalBatchUnits = $derived(manualCount * Math.max(1, item.perCraft));
  const scaledCredits = $derived(
    item.source === "dojo"
      ? scaleDojoCost(item.buildPrice, clanTier, !item.dojoScaled)
      : item.buildPrice,
  );
  const autoTitle = $derived.by(() => {
    if (autoSources.length === 0) return "";
    return autoSources
      .slice(0, 5)
      .map((s) => `${s.sourceName} x${s.amount}`)
      .join(", ");
  });

  function togglePick(): void {
    if (!editable) return;
    onSetManualCount(item.id, selected ? 0 : 1);
  }

  function step(delta: number): void {
    if (!editable) return;
    const next = Math.max(0, Math.min(999, manualCount + delta));
    onSetManualCount(item.id, next);
  }

  function handleInput(raw: string): void {
    if (!editable) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    if (parsed <= 0) onSetManualCount(item.id, 0);
    else onSetManualCount(item.id, Math.min(999, Math.round(parsed)));
  }

  const stepperBtnClass =
    "flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[color:var(--ui-control-border)] bg-[var(--ui-control-bg)] text-xs font-bold text-text-primary hover:border-accent-dim disabled:cursor-not-allowed disabled:opacity-40";
</script>

<div
  class="flex flex-wrap items-center gap-2 border-t border-border px-2 py-1.5 text-sm transition-colors hover:bg-bg-surface/60 {excluded
    ? 'opacity-55'
    : ''}"
  data-catalog-row={item.id}
>
  <input
    type="checkbox"
    class="h-4 w-4 shrink-0 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-45"
    checked={selected}
    disabled={!editable}
    title={editable ? $t("goals.pickItemHint") : $t("goals.readOnlyPresetHint")}
    aria-label={label}
    onchange={togglePick}
  />

  <span class="flex h-7 w-7 shrink-0 items-center justify-center">
    <ItemImage
      src={item.imageUrl}
      fallbackSrc={item.imageFallbackUrl}
      alt={label}
      cls="max-h-7 max-w-7 object-contain"
    />
  </span>

  {#if item.colourHex}
    <span
      class="h-4 w-4 shrink-0 rounded-full border border-border"
      style="background-color: {item.colourHex}"
      title={item.colourHex}
      aria-hidden="true"
    ></span>
  {/if}

  <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
    <button
      type="button"
      class="min-w-0 max-w-full cursor-pointer truncate border-0 bg-transparent p-0 text-left font-medium text-text-primary hover:text-accent hover:underline"
      title={label}
      onclick={() => onInspect(item)}
    >
      {label}
    </button>

    {#if item.perCraft > 1}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-border px-1 text-xs tabular-nums text-text-muted"
      >
        x{item.perCraft}
      </span>
    {/if}

    {#if item.lab}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-border px-1 text-xs text-text-muted"
      >
        {item.lab}
      </span>
    {:else if item.theme && item.subtab === "5C"}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-border px-1 text-xs text-text-muted"
      >
        {item.theme}
      </span>
    {/if}

    {#if item.source === "dojo" && !item.dojoScaled}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-border px-1 text-xs text-text-muted"
      >
        {$t("goals.badgePersonal")}
      </span>
    {/if}

    {#if item.isVaulted}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-border px-1 text-xs text-text-muted"
      >
        {$t("common.vaulted")}
      </span>
    {/if}

    {#if item.isLegacy}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-border px-1 text-xs text-text-muted"
      >
        {$t("goals.badgeLegacy")}
      </span>
    {/if}

    {#if mastered}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-success/30 bg-success/10 px-1 text-xs text-success"
      >
        {$t("common.mastered")}
      </span>
    {/if}

    {#if ownedCount > 0}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-border bg-bg-surface px-1 text-xs tabular-nums text-text-secondary"
      >
        {$t("common.owned")}
        {ownedCount > 1 ? ` x${ownedCount.toLocaleString($locale)}` : ""}
      </span>
    {/if}

    {#if pendingCount > 0}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-warning/30 bg-warning/10 px-1 text-xs tabular-nums text-warning"
      >
        {$t("foundry.status.building")}
      </span>
    {/if}

    {#if completedDojo}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-success/30 bg-success/10 px-1 text-xs text-success"
      >
        {$t("goals.badgeDone")}
      </span>
    {/if}

    {#if autoUnits > 0}
      <span
        class="shrink-0 rounded-[var(--radius-sm)] border border-accent/40 bg-accent/15 px-1.5 text-xs font-semibold tabular-nums text-accent"
        title={autoTitle || $t("goals.badgeAutoHint")}
      >
        {$t("goals.badgeAuto", { count: autoUnits.toLocaleString($locale) })}
      </span>
    {/if}
  </div>

  <div class="ml-auto flex shrink-0 items-center gap-2">
    {#if scaledCredits > 0}
      <span class="hidden text-xs tabular-nums text-text-muted sm:inline">
        {scaledCredits.toLocaleString($locale)} Cr
      </span>
    {/if}

    {#if selected && editable}
      <span class="inline-flex items-center gap-1" data-catalog-stepper={item.id}>
        <button
          type="button"
          class={stepperBtnClass}
          aria-label={$t("goals.decreaseQty")}
          onclick={() => step(-1)}>-</button
        >
        <input
          type="number"
          min="1"
          max="999"
          class="h-6 w-14 rounded-[var(--radius-sm)] border border-[color:var(--ui-control-border)] bg-[var(--ui-control-bg)] px-1 text-center text-xs tabular-nums text-text-primary outline-none focus:border-accent-dim"
          value={manualCount}
          aria-label={$t("goals.copies")}
          onchange={(e) => handleInput(e.currentTarget.value)}
        />
        <button
          type="button"
          class={stepperBtnClass}
          aria-label={$t("goals.increaseQty")}
          onclick={() => step(1)}>+</button
        >
        {#if item.perCraft > 1}
          <span class="text-xs tabular-nums text-text-muted">
            {$t("goals.batchTotal", { count: totalBatchUnits.toLocaleString($locale) })}
          </span>
        {/if}
      </span>
    {/if}

    {#if item.source === "dojo" && editable}
      <ThemedButton
        size="compact"
        active={completedDojo}
        onClick={() => onToggleDojoCompleted(item.id)}
      >
        {completedDojo ? $t("goals.dojoMarkTodo") : $t("goals.dojoMarkDone")}
      </ThemedButton>
    {/if}

    {#if inActivePreset && editable}
      <ThemedButton size="compact" active={excluded} onClick={() => onToggleExclude(item.id)}>
        {excluded ? $t("goals.presetRestore") : $t("goals.presetSkip")}
      </ThemedButton>
    {/if}
  </div>
</div>
