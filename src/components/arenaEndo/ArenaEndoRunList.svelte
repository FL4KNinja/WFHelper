<script lang="ts">
  import {
    ARENA_ENDO_MODIFIER_FULL_NAMES,
    ARENA_ENDO_MODIFIER_LABELS,
    effectiveArenaEndoModifier,
    type ArenaEndoRunRecord,
  } from "../../../config/shared/arenaEndoTypes.js";
  import { formatDateTime } from "../../lib/dateFormat.js";
  import { arenaEndoBenchmark, formatArenaDuration } from "../../lib/arenaEndoStats.js";
  import { confirmWithDialog } from "../../lib/ipc.js";
  import { locale, tr as t } from "../../lib/i18n.js";
  import { deleteArenaEndoRun } from "../../stores/arenaEndoRuns.js";
  import { dateFormat } from "../../stores/preferences.js";

  interface Props {
    runs: ArenaEndoRunRecord[];
    allRuns: ArenaEndoRunRecord[];
    onSelect: (id: string) => void;
    selected?: Set<string> | null;
    onToggleSelect?: (id: string) => void;
    onToggleSelectAll?: () => void;
  }

  const {
    runs,
    allRuns,
    onSelect,
    selected = null,
    onToggleSelect = () => {},
    onToggleSelectAll = () => {},
  }: Props = $props();

  const allSelected = $derived(
    !!selected && runs.length > 0 && runs.every((run) => selected.has(run.id)),
  );

  async function handleDelete(id: string): Promise<void> {
    const ok = await confirmWithDialog($t("arbi.confirmDeleteRun"), $t);
    if (!ok) return;
    await deleteArenaEndoRun(id);
  }
</script>

{#if runs.length === 0}
  <p class="m-0 px-3 py-8 text-center text-sm text-text-muted">{$t("arenaEndo.empty")}</p>
{:else}
  <div class="overflow-x-auto" data-arena-endo-list>
    <table class="w-full border-collapse text-left text-sm">
      <thead>
        <tr class="border-b border-border-subtle text-xs uppercase tracking-wide text-text-muted">
          {#if selected}
            <th class="w-8 px-2.5 py-2">
              <input
                type="checkbox"
                checked={allSelected}
                title={$t("common.selectAll")}
                aria-label={$t("common.selectAll")}
                onchange={onToggleSelectAll}
              />
            </th>
          {/if}
          <th class="px-2.5 py-2">{$t("arenaEndo.col.date")}</th>
          <th class="px-2.5 py-2">{$t("arenaEndo.col.role")}</th>
          <th class="px-2.5 py-2">{$t("arenaEndo.col.modifier")}</th>
          <th class="px-2.5 py-2">{$t("arenaEndo.col.outcome")}</th>
          <th class="px-2.5 py-2 text-right">{$t("arenaEndo.col.duration")}</th>
          <th class="px-2.5 py-2 text-right" title={$t("arenaEndo.spawnsHint")}>
            {$t("arenaEndo.col.spawns")}
          </th>
          <th class="px-2.5 py-2 text-right">{$t("arenaEndo.col.endo")}</th>
          <th class="px-2.5 py-2">{$t("arenaEndo.col.tags")}</th>
          <th class="px-2.5 py-2 text-right"></th>
        </tr>
      </thead>
      <tbody>
        {#each runs as run (run.id)}
          {@const bench = arenaEndoBenchmark(run, allRuns)}
          {@const mod = effectiveArenaEndoModifier(run)}
          <tr
            class="cursor-pointer border-b border-border-subtle/50 transition-colors hover:bg-bg-raised/60"
            data-arena-endo-row={run.id}
            onclick={() => onSelect(run.id)}
          >
            {#if selected}
              <td class="px-2.5 py-2">
                <input
                  type="checkbox"
                  checked={selected.has(run.id)}
                  aria-label={$t("arbi.selectRun")}
                  onclick={(e) => e.stopPropagation()}
                  onchange={() => onToggleSelect(run.id)}
                />
              </td>
            {/if}
            <td class="whitespace-nowrap px-2.5 py-2 text-text-secondary">
              {formatDateTime(run.startedAt, $dateFormat, $locale)}
            </td>
            <td class="whitespace-nowrap px-2.5 py-2">
              <span
                class="rounded border px-1.5 py-0.5 text-[0.65rem] font-semibold {run.role ===
                'HOST'
                  ? 'border-accent/40 bg-accent/10 text-accent'
                  : 'border-border text-text-muted'}"
              >
                {run.role}
              </span>
            </td>
            <td class="whitespace-nowrap px-2.5 py-2">
              {#if mod !== "UNKNOWN"}
                <span
                  title={ARENA_ENDO_MODIFIER_FULL_NAMES[mod]}
                  class="cursor-help rounded border px-1.5 py-0.5 text-[0.65rem] font-semibold {mod ===
                  'TE'
                    ? 'border-info/40 bg-info/10 text-info'
                    : mod === 'RAD'
                      ? 'border-warning/40 bg-warning/10 text-warning'
                      : 'border-success/40 bg-success/10 text-success'}"
                >
                  {ARENA_ENDO_MODIFIER_LABELS[mod]}
                </span>
              {:else}
                <span class="text-text-muted">—</span>
              {/if}
            </td>
            <td class="whitespace-nowrap px-2.5 py-2">
              <span
                class="rounded border px-1.5 py-0.5 text-[0.65rem] font-semibold {run.outcome ===
                'SUCCEEDED'
                  ? 'border-success/40 bg-success/10 text-success'
                  : 'border-danger/40 bg-danger/10 text-danger'}"
              >
                {run.outcome === "SUCCEEDED"
                  ? $t("arenaEndo.outcome.succeeded")
                  : $t("arenaEndo.outcome.aborted")}
              </span>
            </td>
            <td class="whitespace-nowrap px-2.5 py-2 text-right font-mono text-text-primary">
              {formatArenaDuration(run.durationSec)}
            </td>
            <td class="whitespace-nowrap px-2.5 py-2 text-right text-text-secondary">
              {#if run.spawns}
                {run.spawns.totalChamps} / {run.spawns.waves.length}w
              {:else}
                —
              {/if}
            </td>
            <td class="whitespace-nowrap px-2.5 py-2 text-right font-mono">
              {#if run.ocr?.endoTotal !== undefined}
                <span class="font-semibold text-accent">
                  {run.ocr.endoTotal.toLocaleString($locale)}
                </span>
                {#if bench && bench.sampleSize >= 2}
                  <span class="ml-1 text-xs {bench.deltaPct >= 0 ? 'text-success' : 'text-danger'}">
                    {bench.deltaPct >= 0 ? "+" : ""}{bench.deltaPct}%
                  </span>
                {/if}
              {:else}
                <span class="text-text-muted">—</span>
              {/if}
            </td>
            <td class="px-2.5 py-2">
              <div class="flex flex-wrap gap-1">
                {#each run.tags ?? [] as tag (tag)}
                  <span
                    class="rounded border border-border-subtle bg-bg-raised px-1.5 py-0.5 text-[0.65rem] text-text-secondary"
                  >
                    {tag}
                  </span>
                {/each}
              </div>
            </td>
            <td class="whitespace-nowrap px-2.5 py-2 text-right">
              <button
                type="button"
                data-arena-endo-delete={run.id}
                aria-label={$t("common.delete")}
                title={$t("common.delete")}
                class="cursor-pointer rounded border border-transparent bg-transparent px-1.5 py-0.5 text-danger/60 transition-colors duration-100 hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
                onclick={(e) => {
                  e.stopPropagation();
                  void handleDelete(run.id);
                }}
              >
                <svg
                  class="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 6h18" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <path d="M10 11v6" />
                  <path d="M14 11v6" />
                </svg>
              </button>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
