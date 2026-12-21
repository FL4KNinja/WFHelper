<script lang="ts">
  import { tr } from "../../lib/i18n.js";
  import ThemedPanel from "../ThemedPanel.svelte";
  import type { ArbiRunStats } from "../../types/ipc.js";

  const { stats }: { stats: ArbiRunStats } = $props();

  const rows = $derived(stats.enemyComposition ?? []);
</script>

{#if rows.length > 0}
  <ThemedPanel className="flex flex-col p-5">
    <h3 class="m-0 text-sm font-semibold uppercase tracking-wide text-text-secondary">
      {$tr("arbi.composition.title")}
    </h3>
    <p class="mb-3 mt-1 text-xs text-text-muted">{$tr("arbi.composition.desc")}</p>

    <div class="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2" data-arbi-enemy-composition>
      {#each rows as row (row.name)}
        <div class="flex items-center justify-between gap-2 border-b border-border/40 py-1 text-xs">
          <span class="truncate text-text-secondary">{row.name}</span>
          <span class="shrink-0 font-mono font-semibold text-text-primary">
            {row.count.toLocaleString()}
          </span>
        </div>
      {/each}
    </div>
  </ThemedPanel>
{/if}
