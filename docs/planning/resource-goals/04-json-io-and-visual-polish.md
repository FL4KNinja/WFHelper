# 04 — JSON Export/Import & Visual Redesign Spec

> Part of the [Resource Goals Redesign Plan](./README.md).
> Covers **Thing #2** (JSON Export & Import) and **Thing #3** (Visual Redesign cohesive with `StatsView.svelte`, `MasteryView.svelte`, and `MasteryPlanner.svelte`).

---

## 1. Thing #2 — JSON Export & Import (`src/lib/resourceGoals/portable.ts`)

Follows WFHelper's existing **Pattern A** for renderer-owned `localStorage` data (matching `src/lib/customCss/portable.ts`):
- Pure, side-effect-free parser & serializer module (`portable.ts`).
- Download via `Blob` + temporary `<a download>`, import via hidden `<input type="file" accept=".json,application/json">`.
- Strict **2 MB file size cap**, versioned `{ kind, version, ... }` envelope, `normalizeConfigs`, duplicate-name auto-suffixing (e.g., `"My Build (2)"`), `confirmWithDialog` (NEVER `window.confirm`), and `addToast` feedback.
- **No resource-definition import:** Only **configs** are imported/exported. The resource table is **export-only** since `$itemDb` owns Warframe's resource catalog.

### A. Configs Export & Import Schema

```json
{
  "kind": "wfhelper-resource-goals-configs",
  "version": 2,
  "exportedAt": "2026-12-23T22:15:00.000Z",
  "appVersion": "2.2.3",
  "configs": [
    {
      "id": "cfg-custom-1",
      "name": "MR + Solo Dojo Grind",
      "basePreset": "custom",
      "multiplier": 1,
      "prerequisiteWeapons": "consume",
      "keepWeaponIds": [
        "/Lotus/Weapons/Tenno/Melee/Tipedo"
      ],
      "clanTier": "ghost",
      "enabledSubtabs": [
        "1A", "1B", "1C", "1D", "1E", "1F", "1G", "1H",
        "5A", "5D"
      ],
      "presetFilters": {
        "includeVaultedPrimes": false,
        "includeLoginEventMr": true
      },
      "manualPicks": [
        {
          "blueprintUniqueName": "/Lotus/Types/Recipes/Gems/CommonGemBCutABlueprint",
          "crafts": 3
        },
        {
          "blueprintUniqueName": "/Lotus/Levels/ClanDojo/ComponentPropRecipes/OrokinPlaceables/...",
          "crafts": 12
        }
      ],
      "excludedItemIds": [
        "/Lotus/Weapons/ClanTech/Bio/InfestedLichPrimary"
      ],
      "completedDojoIds": [
        "/Lotus/Types/Recipes/Weapons/IgnisBlueprint"
      ],
      "rawAdjustments": [
        {
          "uniqueName": "/Lotus/Types/Items/MiscItems/Cryotic",
          "targetDelta": 30000
        }
      ]
    }
  ]
}
```

- Supports **single-config export** AND **export-all bundle**.
- On import: validates `kind` and `version`, supports migrating `version: 1` legacy configs if encountered, rejects malformed JSON cleanly with toast error, warns (without crashing) about any unknown/retired `blueprintUniqueName` after a Warframe patch.

### B. Resource Table Export-Only Schema

```json
{
  "kind": "wfhelper-resource-goals-table",
  "version": 1,
  "exportedAt": "2026-12-23T22:15:00.000Z",
  "metadata": {
    "configName": "MR + Solo Dojo Grind",
    "clanTier": "ghost",
    "prerequisiteWeapons": "consume",
    "multiplier": 1,
    "inventorySyncedAt": "2026-12-21T19:04:12.000Z"
  },
  "summary": {
    "totalResources": 118,
    "readyCount": 74,
    "remainingCount": 44,
    "creditsNeeded": 14850000,
    "creditsOwned": 9200000,
    "creditsRemaining": 5650000
  },
  "rows": [
    {
      "uniqueName": "/Lotus/Types/Items/MiscItems/Cryotic",
      "name": "Cryotic",
      "category": "Resource",
      "stillToFarm": 14200,
      "target": 38500,
      "buildsNeed": 38500,
      "manualAdjustment": 0,
      "owned": 24300,
      "pendingInFoundry": 0,
      "coveragePct": 63.1,
      "usedBy": [
        { "name": "Sibear", "amount": 30000, "sourceKind": "preset" },
        { "name": "Vauban Prime Systems", "amount": 9000, "sourceKind": "preset" }
      ],
      "farmSpots": ["Excavation — Hieracon (Pluto)", "Excavation — Cholistan (Europa)"]
    }
  ]
}
```

- Explicitly **export-only**: no "Import Table" button exists, keeping `$itemDb` clean and authoritative.

---

## 2. Thing #3 — Visual Redesign & Component Architecture

Matches the polished rhythm of `StatsView.svelte`, `MasteryView.svelte`, and `MasteryPlanner.svelte`:

### A. Top Chrome (Shared Across All 3 Tabs)

```
+-----------------------------------------------------------------------------+
|  RESOURCE GOALS                         [Config v] [Export v] [Import JSON] |
|  -------------------------------------------------------------------------  |
|  ( 64% )   [ 74 / 118 Ready ] [ 44 To Farm ] [ 5.65M cr Left ] [ 19 Auto ]  |
|                                                                             |
|  [ Resources ]  [ Catalog ]  [ Crafting Tree ]                              |
+-----------------------------------------------------------------------------+
```

- Full-width `.view-header` (NOT constrained to `max-w-[1280px]`).
- Left circular SVG completion ring (matching `MasteryView`).
- `SummaryStrip` (`variant="grid"` or `"stats"`) summarizing `Ready`, `Still to Farm`, `Credits Left`, and `Active Builds / Refined`.
- `<HeaderTabs>` inside `border-b border-border-subtle` wired to `SUBTABS_BY_VIEW.goals` + `persistedString` + `pendingSubtabNavigation`.

### B. `Resources` Tab Wireframe

```
+-----------------------------------------------------------------------------+
| [SearchBox: Find resource...]  [Sort: Remaining v]  [All|To Farm|Ready]     |
| Prerequisite Weapons: [Consume fodder | Keep a copy of each]  Tier: [Ghost] |
+-----------------------------------------------------------------------------+
| Resource                  | Still to Farm | Target | Builds | Owned | Used  |
|---------------------------+---------------+--------+--------+-------+-------|
| [img] Cryotic      [63%]  |    14,200     | 38,500 | 38,500 | 24.3k | (4) v |
|   ████████████░░░░░░░     |                                                 |
|   └─ Used by: Sibear (30,000), Vauban Prime Systems (9,000) ...             |
|      Farm: Hieracon (Pluto) · Cholistan (Europa)                            |
|---------------------------+---------------+--------+--------+-------+-------|
| [img] Rubedo       [100%] |      0        | 18,000 | 18,000 | 92.4k | (11)  |
|   ███████████████████     |                                                 |
+-----------------------------------------------------------------------------+
```

- Sticky filter bar (`.view-sticky-filters`) with `SearchBox`, `SortControl`, status pills (`All` / `To Farm` / `Ready`), `Prerequisite Weapons` `SegmentedControl`, and `Clan Tier` `ThemedSelect` (visible whenever any Dojo item/subtab is active).
- `MasteryPlanner`-style inline coverage bar under each resource name using `color-mix(in oklab, var(--warning|success) 26%, transparent)`.
- Fixed-box `<ItemImage>` (`h-6 w-6 shrink-0` flex wrapper, `cls="max-h-6 max-w-6 object-contain"`).

### C. `Catalog` Tab Wireframe

```
+------------------------+----------------------------------------------------+
| [Search all 5,098...]  |  1B: Dojo MR  (107)         [Include in goal]      |
|                        |  [All|Tenno|Energy|Bio|Chem|Dagath|Ventkids]       |
| ▸ Mastery (MR)    659  |  [+ Add unmastered (14)]  [Clear section]          |
|   1A Market MR    162  |----------------------------------------------------|
|  >1B Dojo MR      107  |  [✓] [img] Hema         [−][ 1 ][+]   Bio · Unmast |
|   1C Prime/Relic  164  |  [ ] [img] Ignis Wraith               Chem · Mast  |
|   1D Modular/Comp  40  |  [◐] [img] Nikana       [Auto ×1]     Tenno · Keep |
|   ...                  |       └─ Auto: 1 craft from Dragon Nikana ×1       |
| ▸ Cosmetics/Ship  315  |                                                    |
| ▸ Upgrades/Parts  748  |  (Example batch item in 3D: Refined Gems & Alloys) |
| ▸ Consumables      83  |  [✓] [img] Esher Devar  [−][ 2 ][+] = 20 units     |
| ▸ Clan Dojo     3,233  |       Refined Gem · Own 40 · Batch ×10             |
| ▸ Misc & Legacy    60  |                                                    |
+------------------------+----------------------------------------------------+
```

### D. `Crafting Tree` Tab Wireframe

```
+-----------------------------------------------------------------------------+
| [Search intermediate...]  [All|To Craft|Ready Now|Auto|Manual]  [Sort v]    |
+-----------------------------------------------------------------------------+
| Item                     | Auto | Manual | Own | Build | Crafts | Status    |
|--------------------------+------+--------+-----+-------+--------+-----------|
| [img] Adramal Alloy ×20  |  40  |   20   |  20 |   20  |   1    | Ready     |
|   └─ 40 from Trumna ×1 · 20 manual extra                                    |
| [img] Bolto              |   2  |    0   |   1 |    0  |   1    | [Keep 🔓] |
|   └─ Consumed by Akbolto ×1 (Consume fodder mode)                           |
+-----------------------------------------------------------------------------+
```

---

## 3. Component Reuse, Theme Tokens & i18n Constraints

- **Reuse existing Svelte 5 components:** `SummaryStrip`, `HeaderTabs`, `ThemedPanel`, `ThemedButton`, `SegmentedControl`, `SearchBox`, `ThemedInput`, `ThemedSelect`, `ThemedControlCard`, `ItemImage`, `ItemTile`, `CollapsibleSection`, `SortControl`, `ModalShell`, `ToastHost`.
- **Do NOT use:** `LayoutGrid.svelte` (legacy Svelte 4 slots) or `window.confirm`.
- **Color-token gate (`pnpm run check:colors`):**
  - Zero Tailwind palette classes (`red-500`, `slate-400`, etc.).
  - Zero `#hex`, `rgba()`, `oklch()` literals, or `bg-black/50`.
  - Semantic tokens only (`bg-accent/15`, `border-warning/30`, `bg-success-bg`, `color-mix(in oklab, var(--token) ...)`).
- **i18n gate (`tests/main/i18n.test.ts`):**
  - Every new key added to **all 3** locale files (`en.json`, `de.json`, `zh.json`).
  - Zero unused keys, matching `{placeholders}`, ASCII `...`, and NO duplicate English/German values outside `ALLOWED_TWINS` (reuse `common.*` keys wherever possible).
