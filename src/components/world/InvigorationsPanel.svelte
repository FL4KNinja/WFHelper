<script lang="ts">
  import type { InvigorationOffering } from "../../../config/shared/invigorations.js";
  import { tr } from "../../lib/i18n.js";
  import { invoke } from "../../lib/ipc.js";
  import { persistedBoolean, readStorage, writeStorage } from "../../lib/persistence.js";
  import {
    buildBaseWarframeOptions,
    extractInventoryInvigorationState,
    formatInvigorationUpgrade,
    mergeCurrentWeekOfferings,
    resolveWarframeForBaseSuit,
  } from "../../lib/world/invigorations.js";
  import { inventoryData, itemDb } from "../../stores/data.js";
  import { marketSession } from "../../stores/market.js";
  import ItemImage from "../ItemImage.svelte";
  import ThemedButton from "../ThemedButton.svelte";
  import ThemedInput from "../ThemedInput.svelte";
  import ThemedPanel from "../ThemedPanel.svelte";

  const ENABLED_KEY = "wf_invigorations_enabled_v1";
  const USERNAME_KEY = "wf_invigorations_username_v1";

  const enabled = persistedBoolean(ENABLED_KEY, false);

  let username = $state(readStorage(USERNAME_KEY) ?? "");
  let userEditedUsername = $state((readStorage(USERNAME_KEY) ?? "").trim().length > 0);
  let visitedThisWeek = $state(false);
  let suitSlots = $state<[string, string, string]>(["", "", ""]);
  let initializedFromInventory = $state(false);
  let autoFilledFromInventory = $state(false);

  let loading = $state(false);
  let errorKey = $state<"http" | "failed" | "username" | null>(null);
  let errorDetail = $state("");
  let currentOfferings = $state<InvigorationOffering[] | null>(null);
  let nextOfferings = $state<InvigorationOffering[] | null>(null);
  let lastRequestPeek = $state(false);
  let lastRequestSuitsCount = $state(0);
  let lastRequestName = $state("");
  let lastFetchedKey = $state("");

  const warframeOptions = $derived(buildBaseWarframeOptions($itemDb));
  const invState = $derived(extractInventoryInvigorationState($inventoryData));

  $effect(() => {
    if (!userEditedUsername && !username && $marketSession.userName) {
      username = $marketSession.userName.split("#")[0].trim();
    }
  });

  $effect(() => {
    if (!initializedFromInventory && invState.hasData) {
      initializedFromInventory = true;
      visitedThisWeek = invState.visitedThisWeek;
      suitSlots = [invState.suits[0] ?? "", invState.suits[1] ?? "", invState.suits[2] ?? ""];
      autoFilledFromInventory = invState.suits.length > 0;
    }
  });

  function enableFeature(): void {
    enabled.set(true);
  }

  function disableFeature(): void {
    enabled.set(false);
    currentOfferings = null;
    nextOfferings = null;
    errorKey = null;
    errorDetail = "";
    lastFetchedKey = "";
  }

  function handleUsernameInput(): void {
    userEditedUsername = true;
    writeStorage(USERNAME_KEY, username);
  }

  function updateSuit(index: 0 | 1 | 2, value: string): void {
    autoFilledFromInventory = false;
    const next: [string, string, string] = [...suitSlots];
    next[index] = value;
    suitSlots = next;
  }

  function currentRequestKey(): string {
    const cleanName = username.split("#")[0].trim();
    const suits = suitSlots.filter(Boolean);
    return `${cleanName}|${visitedThisWeek ? 1 : 0}|${suits.join(",")}`;
  }

  async function calculate(force = false): Promise<void> {
    if (!$enabled) return;
    const cleanName = username.split("#")[0].trim();
    if (!cleanName) {
      errorKey = "username";
      errorDetail = "";
      return;
    }
    const suits = suitSlots.filter(Boolean);
    const reqKey = `${cleanName}|${visitedThisWeek ? 1 : 0}|${suits.join(",")}`;
    const hasResults = visitedThisWeek ? Boolean(nextOfferings) : Boolean(currentOfferings);
    if (!force && reqKey === lastFetchedKey && hasResults) return;

    loading = true;
    errorKey = null;
    errorDetail = "";
    try {
      if (visitedThisWeek) {
        const [nextRes, curRes] = await Promise.all([
          invoke("fetchInvigorations", {
            username: cleanName,
            suits,
            peek: true,
          }),
          invoke("fetchInvigorations", {
            username: cleanName,
            suits: [],
            peek: false,
          }),
        ]);
        if (!nextRes.ok) {
          currentOfferings = null;
          nextOfferings = null;
          if (nextRes.error.startsWith("http_")) {
            errorKey = "http";
            errorDetail = nextRes.error.slice(5);
          } else if (nextRes.error === "invalid_username") {
            errorKey = "username";
          } else {
            errorKey = "failed";
          }
          return;
        }
        nextOfferings = nextRes.offerings;
        currentOfferings = curRes.ok
          ? mergeCurrentWeekOfferings(suitSlots, curRes.offerings)
          : null;
      } else {
        const result = await invoke("fetchInvigorations", {
          username: cleanName,
          suits,
          peek: false,
        });
        if (!result.ok) {
          currentOfferings = null;
          nextOfferings = null;
          if (result.error.startsWith("http_")) {
            errorKey = "http";
            errorDetail = result.error.slice(5);
          } else if (result.error === "invalid_username") {
            errorKey = "username";
          } else {
            errorKey = "failed";
          }
          return;
        }
        currentOfferings = result.offerings;
        nextOfferings = null;
      }
      lastRequestPeek = visitedThisWeek;
      lastRequestSuitsCount = suits.length;
      lastRequestName = cleanName;
      lastFetchedKey = reqKey;
    } catch {
      currentOfferings = null;
      nextOfferings = null;
      errorKey = "failed";
    } finally {
      loading = false;
    }
  }

  // Auto-calculate once when enabled with both username and inventory data ready.
  $effect(() => {
    if (
      $enabled &&
      !loading &&
      !currentOfferings &&
      !nextOfferings &&
      !errorKey &&
      autoFilledFromInventory &&
      username.trim().length > 0 &&
      lastFetchedKey === ""
    ) {
      const key = currentRequestKey();
      if (key !== lastFetchedKey) void calculate(true);
    }
  });
</script>

{#if !$enabled}
  <ThemedPanel className="mx-auto max-w-2xl p-6">
    <div class="flex flex-col gap-4" data-invigorations-gate>
      <div>
        <h3 class="m-0 font-display text-xl font-bold text-text-primary">
          {$tr("world.invigorations.title")}
        </h3>
        <p class="m-0 mt-1 text-sm text-text-secondary">
          {$tr("world.invigorations.gateIntro")}
        </p>
      </div>

      <div
        class="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-xs text-text-secondary"
      >
        <div class="mb-1.5 font-semibold text-warning">
          {$tr("world.invigorations.gateNoticeTitle")}
        </div>
        <p class="m-0 mb-2 leading-relaxed">
          {$tr("world.invigorations.gateNoticeBody")}
        </p>
        <ul class="m-0 grid gap-1 pl-4 text-text-primary">
          <li>{$tr("world.invigorations.gateDataUsername")}</li>
          <li>{$tr("world.invigorations.gateDataSuits")}</li>
          <li>{$tr("world.invigorations.gateDataWeek")}</li>
        </ul>
      </div>

      <div class="flex items-center justify-end gap-2">
        <span data-invigorations-enable>
          <ThemedButton onClick={enableFeature}>
            {$tr("world.invigorations.enable")}
          </ThemedButton>
        </span>
      </div>
    </div>
  </ThemedPanel>
{:else}
  {#snippet offeringsRow(
    title: string,
    subtitle: string,
    items: InvigorationOffering[],
    rowKey: string,
  )}
    <div class="flex flex-col gap-1.5" data-invigorations-row={rowKey}>
      <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h4 class="m-0 font-display text-sm font-semibold text-text-primary">{title}</h4>
        {#if subtitle}
          <p class="m-0 text-[0.7rem] text-text-muted">{subtitle}</p>
        {/if}
      </div>

      <div class="grid grid-cols-3 gap-2.5 max-[860px]:grid-cols-1">
        {#each items as offering, idx (`${rowKey}-${idx}-${offering.suit}`)}
          {@const frame = resolveWarframeForBaseSuit(offering.suit, $itemDb)}
          {@const offensiveText = formatInvigorationUpgrade(offering.offensiveUpgrade)}
          {@const utilityText = formatInvigorationUpgrade(offering.defensiveUpgrade)}
          <ThemedPanel className="flex items-center gap-2.5 p-2.5">
            <div
              class="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border-subtle bg-bg-raised/60 p-1"
              data-invigoration-card
            >
              <ItemImage src={frame.imageUrl} alt={frame.name} cls="h-full w-full object-contain" />
            </div>

            <div class="flex min-w-0 flex-1 flex-col gap-1">
              <div
                class="truncate font-display text-sm font-semibold text-text-primary"
                title={frame.name}
              >
                {frame.name}
              </div>

              <div
                class="truncate rounded border border-danger/35 bg-danger/10 px-2 py-0.5 text-xs font-medium text-danger"
                title={`${$tr("world.invigorations.offensive")}: ${offensiveText}`}
              >
                {offensiveText}
              </div>

              <div
                class="truncate rounded border border-info/35 bg-info/10 px-2 py-0.5 text-xs font-medium text-info"
                title={`${$tr("world.invigorations.utility")}: ${utilityText}`}
              >
                {utilityText}
              </div>
            </div>
          </ThemedPanel>
        {/each}
      </div>
    </div>
  {/snippet}

  <div class="flex flex-col gap-3" data-invigorations-panel>
    <ThemedPanel className="flex flex-col gap-2.5 p-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 class="m-0 font-display text-base font-bold text-text-primary">
            {$tr("world.invigorations.title")}
          </h3>
          <p class="m-0 mt-0.5 text-xs text-text-muted">
            {$tr("world.invigorations.poweredBy")}
          </p>
        </div>
        <button
          type="button"
          class="btn-secondary btn-sm"
          data-invigorations-disable
          onclick={disableFeature}
        >
          {$tr("world.invigorations.disable")}
        </button>
      </div>

      <div class="grid gap-2">
        <div class="flex flex-wrap items-end gap-3">
          <label class="flex min-w-[220px] flex-1 flex-col gap-1 text-xs text-text-secondary">
            <span>{$tr("world.invigorations.usernameLabel")}</span>
            <ThemedInput
              bind:value={username}
              placeholder={$tr("world.invigorations.usernamePlaceholder")}
              onInput={handleUsernameInput}
              className="w-full"
            />
          </label>

          <label class="flex h-8 cursor-pointer items-center gap-2 text-xs text-text-primary">
            <input type="checkbox" bind:checked={visitedThisWeek} />
            <span>{$tr("world.invigorations.visitedThisWeek")}</span>
          </label>

          <span data-invigorations-calculate>
            <ThemedButton
              disabled={loading || !username.trim()}
              onClick={() => void calculate(true)}
            >
              {loading ? $tr("common.loading") : $tr("world.invigorations.calculate")}
            </ThemedButton>
          </span>
        </div>

        <div class="flex flex-col gap-1">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <span class="text-xs font-semibold uppercase tracking-wide text-text-muted">
              {visitedThisWeek
                ? $tr("world.invigorations.currentOfferingsInput")
                : $tr("world.invigorations.previousOfferingsInput")}
            </span>
            {#if autoFilledFromInventory}
              <span class="text-xs text-success">
                {$tr("world.invigorations.autoFilled")}
              </span>
            {/if}
          </div>
          <div class="grid grid-cols-3 gap-2 max-[720px]:grid-cols-1">
            {#each [0, 1, 2] as idx (idx)}
              {@const slotIndex = idx as 0 | 1 | 2}
              <select
                class="h-8 w-full min-w-0 cursor-pointer rounded-[var(--radius-md)] border border-[color:var(--ui-control-border)] bg-bg-surface px-2.5 text-sm text-text-primary outline-none focus:border-accent-dim"
                aria-label={$tr("world.invigorations.slotAria", { index: idx + 1 })}
                value={suitSlots[slotIndex]}
                onchange={(e) =>
                  updateSuit(slotIndex, (e.currentTarget as HTMLSelectElement).value)}
              >
                <option value="">---</option>
                {#each warframeOptions as option (option.baseSuit)}
                  <option value={option.baseSuit}>{option.name}</option>
                {/each}
              </select>
            {/each}
          </div>
        </div>
      </div>
    </ThemedPanel>

    {#if errorKey}
      <div
        class="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
        data-invigorations-error
      >
        {#if errorKey === "username"}
          {$tr("world.invigorations.errorUsername")}
        {:else if errorKey === "http"}
          {$tr("world.invigorations.errorHttp", { status: errorDetail })}
        {:else}
          {$tr("world.invigorations.errorFailed")}
        {/if}
      </div>
    {/if}

    {#if currentOfferings && currentOfferings.length > 0}
      {@const currentSubtitle = lastRequestPeek
        ? ""
        : lastRequestSuitsCount < currentOfferings.length
          ? $tr("world.invigorations.explainNoPrev", { name: lastRequestName })
          : $tr("world.invigorations.explainCurrent", { name: lastRequestName })}
      {@render offeringsRow(
        $tr("world.invigorations.resultsCurrentWeek"),
        currentSubtitle,
        currentOfferings,
        "current",
      )}
    {/if}

    {#if nextOfferings && nextOfferings.length > 0}
      {@const nextSubtitle =
        lastRequestSuitsCount < nextOfferings.length
          ? $tr("world.invigorations.explainNoPrev", { name: lastRequestName })
          : $tr("world.invigorations.explainPeek", { name: lastRequestName })}
      {@render offeringsRow(
        $tr("world.invigorations.resultsNextWeek"),
        nextSubtitle,
        nextOfferings,
        "next",
      )}
    {/if}
  </div>
{/if}
