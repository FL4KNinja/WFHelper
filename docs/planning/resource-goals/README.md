# Resource Goals Redesign — Master Design & Tracking Index

> **Status:** Design Phase (Phase 0 — awaiting sign-off before any code edits or feature branches)
> **Owner:** Layton Palowitch (`FL4KNinja/WFHelper`)
> **Target:** Personal daily-driver workflow first, upstream PR-presentable quality for WFHelper

This folder holds the complete, verified design specification and living tracker for the **Resource Goals** overhaul. Every recipe count and classification has been reconciled directly against the bundled Warframe public exports (`warframe-public-export-plus@0.6.14`: `ExportRecipes.json` [2,025 entries] and `ExportDojoRecipes.json` [3,332 entries] = **5,357 / 5,357 entries accounted for**).

---

## Document Map

| Doc | Focus | What's Inside |
| --- | --- | --- |
| [01-ux-and-information-architecture.md](./01-ux-and-information-architecture.md) | UX & IA | 3 top view tabs, 2-tier Domain → Subtab Catalog navigation, Checkbox → Pop-Open `− [N] +` stepper, live recursive auto-selection, preset composition, QoL matrix |
| [02-complete-item-taxonomy.md](./02-complete-item-taxonomy.md) | Taxonomy | Complete 6 Domains → 39 Subtabs breakdown, exact verified counts, verbatim list of all 6 `Misc` items, `Legacy & Retired` (54), `Excluded` pseudo-recipes (207), full 5,357-entry reconciliation |
| [03-engine-recursion-and-dojo-spec.md](./03-engine-recursion-and-dojo-spec.md) | Engine & Dojo | 8 verified engine/data bugs, missing ownership collections, exact Dojo Moon-tier `100×` → Ghost `1×` scaling math, 1× personal Dry Dock split, `usedBy` provenance graph |
| [04-json-io-and-visual-polish.md](./04-json-io-and-visual-polish.md) | JSON I/O & UI | Versioned JSON Config Export/Import + Table Export-Only schemas, ASCII wireframes modeled on `StatsView`/`MasteryView`/`MasteryPlanner`, component reuse, color-token & i18n rules |
| [05-tracking-checklist.md](./05-tracking-checklist.md) | Tracker | Phase 0 design sign-off checkboxes, future SWE branch tracker (locked until approval), microcommit rules, full CI verification checklist |

---

## Vision & Design Philosophy

1. **Player-first ergonomics:** Built around how experienced Warframe players actually plan grinds—distinguishing one-time MR & collectibles from repeatable sinks (Energy Pizzas, Ciphers, Specters, Bait), personal Foundry crafting from Clan Dojo tiers, and fodder weapons from keepers.
2. **More focused subtabs beats crowded walls:** Every item sits in a crisp, recognizable subtab (e.g., *Dojo MR* vs *Market MR* vs *Dojo Lab Research* vs *Dojo Design Parts* vs *Fish Trophies* vs *Orbiter Decos*). Subtabs are **browse-first**—you open them to pick items individually, with optional section-level include/add toggles when you want bulk presets.
3. **Total transparency:** Zero silently dropped recipes. Recursive requirements auto-select visibly with exact batch math and provenance (`Auto: 2 crafts from Trumna ×1, Voidrig ×1`), and every item that doesn't fit a real category is explicitly disclosed in `Misc` (6 items total).
4. **Cohesive WFHelper craft:** Matches `StatsView`, `MasteryView`, and `MasteryPlanner` visual language, uses semantic theme tokens exclusively (`check:colors` clean), supports `en`/`de`/`zh` localization, and stays strictly PR-ready.

---

## Scope Overview (3 Initiatives)

### Thing #1 — Deep Recursive Engine, Presets & Universal Craft + Dojo Catalog
- **Presets:** `All Mastery (MR)`, `All One-Time Craftables`, `Solo Clan Dojo Completion`, and `Custom Configs`.
- **Universal Catalog:** All **6 Domains → 39 focused subtabs** covering **100%** of personal Foundry blueprints (`ExportRecipes.json`) AND Clan Dojo research, rooms, decorations, pigments, skyboxes, and Railjack Dry Dock items (`ExportDojoRecipes.json`).
- **Selection UX:** Checkbox expands inline **`− [ typed N ] +`** stepper showing Foundry crafts (plus `= M units` for batch recipes), with live recursive auto-selection for sub-parts and refined materials AND freedom to manually pick standalone refined crafts (e.g., *Esher Devar*).
- **Reverse Lookup & QoL:** *"Used by"* breakdown on every resource/refined item, *Ready to Craft Now* badges, per-item preset exclusions, per-weapon `"Keep mine"` locks, and click-to-open existing WFHelper detail modals.

### Thing #2 — Versioned JSON Export & Import
- **Configs (Export & Import):** Versioned JSON envelope (`kind: "wfhelper-resource-goals-configs"`, `version: 2`) supporting single-config or bundle export/import, duplicate-name auto-suffixing, schema validation, and graceful handling of retired/unknown IDs after game patches.
- **Resource Table (Export-Only):** Versioned JSON snapshot (`kind: "wfhelper-resource-goals-table"`, `version: 1`) capturing `resource`, `stillToFarm`, `target`, `buildsNeed`, `manualAdjustment`, `owned`, `pendingInFoundry`, `coveragePct`, `usedBy[]`, and `farmSpots[]`. Core game resource definitions are never imported.

### Thing #3 — Visual Redesign & UX Polish
- Top chrome modeled on `StatsView.svelte` and `MasteryView.svelte`: full-width `.view-header`, circular progress ring, `SummaryStrip`, `<HeaderTabs>` (`Resources` | `Catalog` | `Crafting Tree`), sticky filter bar (`SearchBox` + `SortControl` + status pills), `MasteryPlanner`-style inline coverage bars, and fixed-box `<ItemImage>` wrappers with always-visible item names.

---

## Resolved Design Decisions Log

Every design choice confirmed or redirected during design review is locked below:

| # | Decision Topic | Status | Resolution |
| --- | --- | --- | --- |
| **#1** | Branch / SWE Implementation Order | Deferred | Intentionally paused while in Designer mode. Will be scheduled once Phase 0 design sign-off is complete. |
| **#2** | Batch Stepper Unit | Approved | Stepper counts **Foundry crafts/runs** (`1, 2, 3...`) with **`= M units`** rendered inline next to it (e.g., *Esher Devar*: `2 crafts = 20 units`). Matches how Warframe's Foundry works—you cannot craft half a batch. |
| **#3** | Subtab Granularity (replacing single Fish Trophies toggle) | Redesigned per feedback | Replaced single Fish Trophies toggle with **6 Domains → 39 focused, uncluttered subtabs** (*Dojo MR*, *Market MR*, *Prime & Relics MR*, *Fish Trophies*, *Orbiter Decos*, *Dojo Lab Research*, *Dojo Rooms*, *Dojo Design Parts*, *Dojo Pigments & Skyboxes*, etc.). Browse-first with optional section toggles. |
| **#4** | Prerequisite Weapons (fixing backwards toggle) | Redesigned per feedback | Replaced unintuitive boolean (*"Reuse mastered weapons as ingredients"*, default OFF) with an explicit 2-option **`SegmentedControl`** labeled **`Prerequisite Weapons`** (hint: `e.g. Bolto → Akbolto → Akjagara`): **`Consume fodder`** *(Default — use mastered/owned copy as ingredient, no duplicate craft)* vs **`Keep a copy of each`** *(craft an extra prerequisite copy to keep in Arsenal)*. Plus per-weapon **`"Keep mine"`** lock override to protect favorites (e.g., 5-Forma *Tipedo*/*Miter*/*Nikana*) while staying in `Consume fodder` mode. |
| **#5** | Top-Level View Tabs | Approved | 3 top `<HeaderTabs>`: **`Resources`** \| **`Catalog`** \| **`Crafting Tree`**, hotkey-bindable via `SUBTABS_BY_VIEW.goals`. |
| **#6** | Clan Dojo Scope (`ExportDojoRecipes.json`) | Included per feedback | Full first-class inclusion of `ExportDojoRecipes.json` separated cleanly via dedicated subtabs (*Dojo MR* for personal levelable Clan Tech gear vs *Dojo Lab Research*, *Dojo Rooms*, *Dojo Design Parts*, *Dojo Pigments & Skyboxes*, and *Railjack Dry Dock (Personal)*), with a **Clan Tier Selector** (`Ghost 1×` \| `Shadow 3×` \| `Storm 10×` \| `Mountain 30×` \| `Moon 100×`). |

---

## Verified Data Snapshot

- **Personal Foundry (`ExportRecipes.json`):** `2,025` entries (`1,811` active catalog items + `30` legacy + `184` excluded dev/pseudo-recipes).
- **Clan Dojo (`ExportDojoRecipes.json`):** `3,332` entries (`3,233` active recipes + `52` paired `colours`/`backdrops` metadata entries + `24` legacy + `23` excluded obstacle/test entries).
  - *Note on active Dojo totals:* `5A` Lab Research (`242`) + `5B` Rooms (`60`) + `5C` Design Parts (`2,676`) + `5D` Pigments & Skyboxes (`52` research entries) + `5E` Personal Dry Dock (`203`) = `3,233` active Dojo recipes (`+ 52` paired metadata = `3,285`, `+ 24` legacy + `23` excluded = `3,332`).
- **Grand Total:** `5,357 / 5,357` entries verified (0 silently omitted).
- **Items in `Misc` (`6A`):** **6 items** total (listed verbatim in [02-complete-item-taxonomy.md](./02-complete-item-taxonomy.md#6a-misc-6-items--full-verbatim-disclosure)).
