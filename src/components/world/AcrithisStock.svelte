<script lang="ts">
  import { onMount } from "svelte";

  import {
    isAcrithisStockReported,
    type AcrithisStockDoc,
    type WeeklyWikiVendor,
  } from "../../../config/shared/acrithisStock.js";
  import { formatNamedDate } from "../../lib/dateFormat.js";
  import { nextWeeklyResetUtc, timeTo } from "../../lib/format.js";
  import { locale, tr } from "../../lib/i18n.js";
  import { send } from "../../lib/ipc.js";
  import { log } from "../../lib/log.js";
  import { buildParsedItemFromDb } from "../../lib/parsedItemFromDb.js";
  import { relicGroupForUniqueName } from "../../lib/relic.js";
  import { clockStore } from "../../lib/timers.js";
  import {
    loadAcrithisStock,
    loadNatahgasaStock,
    resolveAcrithisItems,
  } from "../../lib/world/acrithisStock.js";
  import { componentOwnership, itemDb } from "../../stores/data.js";
  import { activeItem, activeRelic } from "../../stores/modals.js";
  import { dateFormat } from "../../stores/preferences.js";
  import { relicDb } from "../../stores/relics.js";
  import IconButtonCard from "./IconButtonCard.svelte";

  const VENDOR_CONFIG: Readonly<
    Record<
      WeeklyWikiVendor,
      {
        wikiUrl: string;
        load: (force?: boolean) => Promise<AcrithisStockDoc | null>;
        notReportedHintKey: "world.acrithisNotReportedHint" | "world.natahgasaNotReportedHint";
        logScope: string;
      }
    >
  > = {
    acrithis: {
      wikiUrl: "https://wiki.warframe.com/w/Acrithis/Current_Offerings",
      load: loadAcrithisStock,
      notReportedHintKey: "world.acrithisNotReportedHint",
      logScope: "AcrithisStock",
    },
    natahgasa: {
      wikiUrl: "https://wiki.warframe.com/w/Natahgasa/Current_Offerings",
      load: loadNatahgasaStock,
      notReportedHintKey: "world.natahgasaNotReportedHint",
      logScope: "NatahgasaStock",
    },
  };

  interface Props {
    variant?: "row" | "section";
    vendor?: WeeklyWikiVendor;
  }

  const { variant = "row", vendor = "acrithis" }: Props = $props();
  const config = $derived(VENDOR_CONFIG[vendor]);

  const clock = clockStore(60_000);
  let doc = $state<AcrithisStockDoc | null>(null);
  let loading = $state(false);

  const nowMs = $derived($clock);
  const reported = $derived(isAcrithisStockReported(doc, nowMs));
  const resolvedItems = $derived(reported && doc ? resolveAcrithisItems(doc.items, $itemDb) : []);
  const observedLabel = $derived(
    doc ? formatNamedDate(doc.observedUtcMs, $dateFormat, $locale, { year: true, utc: true }) : "",
  );
  const resetsInLabel = $derived(timeTo(nextWeeklyResetUtc(new Date(nowMs)), nowMs));

  async function refresh(force = false): Promise<void> {
    loading = true;
    try {
      const loaded = await config.load(force);
      if (loaded) doc = loaded;
    } catch (e: unknown) {
      log.warn(`[${config.logScope}] refresh failed:`, e);
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void refresh(false);
  });

  function openItem(uniqueName: string): void {
    if (!uniqueName) return;
    const relicGroup = relicGroupForUniqueName($relicDb, uniqueName);
    if (relicGroup) {
      activeRelic.set(relicGroup);
      return;
    }
    const entry = $itemDb[uniqueName];
    if (!entry) return;
    activeItem.set(buildParsedItemFromDb(uniqueName, entry, $componentOwnership));
  }

  function openWiki(): void {
    send("open-external", config.wikiUrl);
  }
</script>

<div
  class={variant === "section"
    ? "flex flex-col gap-2.5 py-1"
    : "flex flex-col gap-2 pb-2.5 pl-[2.05rem] pr-3 pt-1"}
  data-acrithis-stock={vendor === "acrithis" ? "" : undefined}
  data-natahgasa-stock={vendor === "natahgasa" ? "" : undefined}
  data-vendor-stock={vendor}
>
  {#if !doc && loading}
    <p class="m-0 text-xs text-text-muted">{$tr("common.loading")}</p>
  {:else if !reported}
    <div
      class="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning"
      data-acrithis-not-reported
    >
      <div class="flex min-w-0 flex-col gap-0.5">
        <span class="font-semibold">{$tr("profile.unavailable")}</span>
        <span class="text-text-secondary">{$tr(config.notReportedHintKey)}</span>
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        <button type="button" class="btn-secondary btn-sm" onclick={openWiki}>
          {$tr("common.wiki")}
        </button>
        <button
          type="button"
          class="btn-secondary btn-sm"
          disabled={loading}
          onclick={() => void refresh(true)}
        >
          {loading ? $tr("common.loading") : $tr("common.refresh")}
        </button>
      </div>
    </div>
  {:else}
    <div class="flex flex-wrap items-start gap-2">
      {#each resolvedItems as item, index (`${index}-${item.name}`)}
        <IconButtonCard
          name={item.name}
          imageUrl={item.imageUrl || null}
          owned={false}
          size={80}
          borderWidth="1.5"
          wrapLabel={true}
          onClick={() => openItem(item.uniqueName)}
        />
      {/each}
    </div>

    <div
      class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-text-muted"
    >
      <span>
        {$tr("world.acrithisReportedOn", { date: observedLabel })}
        · {$tr("dailies.resetsIn", { time: resetsInLabel })}
      </span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 text-xs text-accent underline-offset-2 hover:underline"
          onclick={openWiki}
        >
          {$tr("common.wiki")}
        </button>
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 text-xs text-text-secondary underline-offset-2 hover:text-text-primary hover:underline disabled:opacity-50"
          disabled={loading}
          onclick={() => void refresh(true)}
        >
          {loading ? $tr("common.loading") : $tr("common.refresh")}
        </button>
      </div>
    </div>
  {/if}
</div>
