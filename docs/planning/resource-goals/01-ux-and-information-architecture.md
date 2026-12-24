# 01 — UX & Information Architecture

> Part of the [Resource Goals Redesign Plan](./README.md).
> See [02-complete-item-taxonomy.md](./02-complete-item-taxonomy.md) for the exact item list inside every subtab and [04-json-io-and-visual-polish.md](./04-json-io-and-visual-polish.md) for ASCII wireframes and component reuse.

---

## 1. Top-Level View Tabs (`<HeaderTabs>`)

Following `MasteryView.svelte`, Resource Goals uses **3 top-level tabs**, all persisted and hotkey-bindable via `SUBTABS_BY_VIEW.goals`:

| Tab | Purpose | Primary Actions |
| --- | --- | --- |
| **`Resources`** | Live farming shopping list (raw resources + credits + farm spots) | Switch config/preset, adjust Clan Tier, toggle `Prerequisite Weapons`, search/sort/filter, open *"Used by"* reverse-lookup drawer, add custom raw resource adjustment, JSON Import/Export |
| **`Catalog`** | Universal visual browser & picker for every Foundry blueprint and Clan Dojo item in Warframe | Browse 6 Domains → 39 focused subtabs, global cross-subtab search with live match counts, check items to open inline `− [N] +` stepper, inspect `Auto ×N` recursive selections, optional section include/add/clear controls |
| **`Crafting Tree`** | Pooled & hierarchical view of every intermediate build (refined gems/alloys, Clan Tech mats, sub-parts, lenses, Forma, prerequisite weapons) | Verify recursive math at a glance, spot **Ready to Craft Now** batches, toggle per-weapon `"Keep mine"` locks, inspect `Auto` vs `Manual` demand, `Owned`, `In Foundry`, `Crafts to run`, and `Used by` |

---

## 2. Two-Tier Catalog Navigation (6 Domains → 39 Subtabs)

Rather than dumping 1,800+ blueprints or 2,676 Dojo decorations into giant scrolling tabs, the `Catalog` tab uses **2-tier navigation**:

1. **Tier 1 — Domain Selector** (compact top pill strip or left rail headers):
   - `Mastery (MR)` — 8 subtabs · 659 recipes
   - `Cosmetics, Ship & Gear` — 10 subtabs · 315 recipes
   - `Upgrades, Refined & Parts` — 10 subtabs · 748 recipes
   - `Consumables & Gear` — 4 subtabs · 83 recipes
   - `Clan Dojo` — 5 subtabs · 3,233 active recipes (+ 52 paired metadata)
   - `Misc & Legacy` — 2 subtabs · 60 entries (6 Misc + 54 Legacy)
2. **Tier 2 — Focused Subtab Rail** (collapsible left sidebar on wide screens, dropdown/drawer on narrow screens):
   - Shows every subtab inside the active domain with:
     - **Subtab name** (plain Warframe terms: *Dojo MR*, *Market MR*, *Fish Trophies*, *Dojo Design Parts*, etc.)
     - **Active selection badge** (e.g., `12 / 107` selected, or subtle dot if included in preset)
     - **Live search match count** during global search (e.g., searching `"Forma"` lights up `Forma, Potatoes & Adapters (4)`, `Dojo Rooms (58)`, etc., and auto-jumps to the best match if the current subtab has 0 hits)
   - **Sub-filters inside large subtabs** (so even large sections stay effortless to scan):
     - `1B: Dojo MR` → inline **Lab pills**: `All` | `Tenno` | `Energy` | `Bio` | `Chem` | `Dagath's Hollow` | `Ventkids' Bash`
     - `1C: Prime & Relics MR` → inline **Vault status pills**: `All` | `Unvaulted` | `Vaulted`
     - `5A: Dojo Lab Research` → inline **Lab pills**: `All` | `Tenno` | `Energy` | `Bio` | `Chem` | `Orokin` | `Ventkids'` | `Dagath's` | `Dry Dock Sigma` | `NPC`
     - `5C: Dojo Design Parts` → inline **17-Theme pills**: `All` | `Orokin` | `Grineer` | `Natural` | `1999` | `Ostron` | `Duviri` | `Corpus` | `Solaris` | `Infested` | `Zariman` | `Event Trophies` | `Classic Tenno/Zen` | `Sentient` | `FX` | `Modern Tenno` | `Festivities` | `NPC`
     - `5E: Railjack Dry Dock (Personal)` → inline **Group pills**: `All` | `Rising Tide (6)` | `Sigma Fabrications (53)` | `Wreckage Repairs (144)`

---

## 3. Browse-First + Toggle-Optional Subtabs

Opening a subtab **never** forces you to enable or disable the whole category in your goal.

- **Default interaction = browse & pick:** Click `Dojo Design Parts`, filter to `Orokin`, and check just 12 pillars and 4 banners. The other 2,660 decorations stay untouched.
- **Optional subtab header controls** (for preset/bulk users):
  - **`Include in goal`** toggle pill — Turns the entire subtab's eligible items on/off inside a preset-backed config (e.g., toggling `Fish Trophies` ON in a clone of `All One-Time Craftables`).
  - **`+ Add unowned (N)` / `+ Add unmastered (N)`** — One-click bulk add for just that focused section.
  - **`Clear section`** — Removes manual picks in that subtab (with confirm dialog if `> 10` items).

---

## 4. Checkbox → Pop-Open Stepper (`− [ typed N ] +`)

Every item row/card in the Catalog follows a consistent, fast two-state interaction:

### Unselected State
```
[ ]  [icon]  Esher Devar                  [Batch ×10]  [Owned ×40]
             Refined Gem · Cetus
```
- Fixed icon box (`h-7 w-7 shrink-0` flex container, `max-h-7 max-w-7 object-contain`) — fixes the oversized `ItemImage` bug permanently.
- **Always-visible name** (never hidden behind an icon or truncated to nothing).
- Compact, scannable pills: `Mastered`, `Owned ×N`, `Building ×N`, `Vaulted`, `Lab`, `Batch ×N`, `1× Personal` (for Dry Dock items), `Legacy`.

### Selected State (Checkbox Toggled ON)
```
[✓]  [icon]  Esher Devar    [ − ] [ 2 ] [ + ]  = 20 units
             Refined Gem · Cetus · Owned ×40 · 100 cr/craft
```
- Checking the box accents the row and pops open the inline **`− [ N ] +`** stepper immediately in place (zero modal hop).
- The center number field is **directly typeable** (`type="number"` / numeric keyboard, select-all on focus, `ArrowUp`/`ArrowDown` increments, `Enter` commits).
- **Batch clarity (Decision #2):** Stepper always counts **Foundry crafts/runs**, and whenever `num > 1`, `= M units` renders right beside it:
  - *Esher Devar* (`num = 10`): `− [ 3 ] +  = 30 units`
  - *Adramal Alloy* (`num = 20`): `− [ 2 ] +  = 40 units`
  - *Squad Energy Restore (Large) ×100*: `− [ 5 ] +  = 500 units`
- Typing `0` or unchecking the checkbox cleanly deselects the manual pick.
- **Note on Dojo items:** For `5B: Dojo Rooms` and `5C: Dojo Design Parts`, the stepper counts **room/decoration copies to build** (e.g., `Cross Connector ×6`, `Orokin Pillar ×12`), scaled by the active Clan Tier multiplier. For `5A: Dojo Lab Research` and `5D: Pigments & Skyboxes`, it's a single checkbox (`0` or `1` research project).

---

## 5. Live Recursive Auto-Selection & Standalone Refined Picking

The user explicitly asked that selecting a blueprint like `BP AB` (requiring `2× Baz`) visibly auto-selects `Baz` at the exact required rate—so you can *see* the engine calculating recursively—while still letting you manually pick standalone refined items like *Esher Devar*.

### Visual States for Child / Intermediate Items

| State | Badge / Visual | Stepper Behavior |
| --- | --- | --- |
| **Auto-selected only** | Subtle accent tint + **`Auto ×2`** pill (e.g., `Auto: 2 crafts = 20 units`) | Checkbox shows indeterminate/linked icon; tooltip lists parent demand (`From Trumna ×1, Voidrig ×1`). Clicking `+` converts to **Auto + Manual**. |
| **Manual only** (standalone *Esher Devar*) | Solid accent tint + **`Manual`** | Full `− [ N ] +` stepper; enters the **exact same** ownership subtraction, batch pooling, and raw expansion pipeline as auto demand. |
| **Auto + Manual** | Solid accent tint + **`Auto ×2 + Manual ×1`** | Shows total crafts (`= 30 units`) and net remaining after `Owned` and `PendingRecipes` (`Building`). |
| **Already satisfied** | Muted success tint + **`Covered`** | Owned/in-Foundry count already meets recursive demand (`Need 10, Own 40 → 0 crafts to run`). |
| **Opt-in conversion** (`3J`) | Neutral badge **`Never auto-expanded`** | Rare-resource conversion BPs (`Orokin Cell BP`, `Amber Star BP`, Railjack conversions) are **never** recursively expanded into raw materials unless the user explicitly checks them. |

### Quick Hover / Click Provenance Tooltip
Hovering an `Auto ×N` pill (or expanding the row in `Crafting Tree`) reveals:
```
Adramal Alloy — Need 60 units (Own 20, Building 20 → Craft 1 batch = 20)
  • 40 units from Trumna (1×)
  • 20 units from Voidrig Casing (1×)
  + 0 manual extra
```

---

## 6. Redesigned #4: `Prerequisite Weapons` (Fixing the Backwards Toggle)

Previously, *"Reuse mastered weapons as ingredients"* (default OFF) read backwards and confused players about what ON vs OFF actually does to their shopping list.

### New Control: Explicit 2-Option `SegmentedControl`
Placed cleanly in the config settings bar on both `Resources` and `Crafting Tree`:

- **Label:** `Prerequisite Weapons`
- **Inline hint:** `e.g. Bolto → Akbolto → Akjagara`
- **Options:**
  1. **`Consume fodder`** *(Default)*
     - Helper copy: *"Use your mastered and owned copy as the crafting ingredient (no duplicate craft needed)."*
     - **Strict `mastered && owned` rule:** A prerequisite weapon only satisfies an ingredient slot when you **both** have it **mastered** AND **currently own a copy** (or have one building). If you mastered and sold it (`mastered && !owned`), or bought/built it without mastering it yet (`!mastered && owned`), the engine **still** plans a copy to craft so you never accidentally consume unmastered gear or assume a sold weapon is in your Arsenal.
     - Player mental model: standard MR grinding—you level *Lato* → fold it into *Bolto* → level *Bolto* → fold two *Bolto* into *Akbolto* → level *Akbolto* → fold into *Akjagara*.
  2. **`Keep a copy of each`**
     - Helper copy: *"Craft an extra copy of prerequisite weapons so you keep one in your Arsenal."*
     - Player mental model: living-dex / collector mode—every intermediate weapon stays in your inventory after its upgrade finishes (1 mastered + owned copy is always reserved).

### Per-Weapon **`"Keep mine"`** Override
Even in `Consume fodder` mode, nobody wants to feed a 5-Forma *Miter* into *Panthera*, or their potatoed *Nikana* into *Dragon Nikana*. Any weapon used as an ingredient shows a 1-click **`Keep mine`** lock button in `Catalog` / `Crafting Tree` (stored per config in `keepWeaponIds: string[]`), forcing the engine to plan a fresh copy for that specific weapon while still consuming regular MR fodder elsewhere.

---

## 7. Built-In Presets & Custom Configs

| Preset | Enabled Subtabs | Default Filters | What It Excludes by Default |
| --- | --- | --- | --- |
| **`All Mastery (MR)`** | All 8 MR subtabs (`1A`–`1H`) | Unmastered & unowned only; `Prerequisite Weapons: Consume fodder`; toggleable `Include Vaulted Primes` & `Include Login/Event MR` | Cosmetics, Fish Trophies, Orbiter Decos, Segments, Tools, Consumables, Upgrades, Clan Dojo, Legacy |
| **`All One-Time Craftables`** | All 8 MR subtabs (`1A`–`1H`) + all 10 Cosmetics/Ship/Permanent Gear subtabs (`2A`–`2J`) | Unmastered/unowned only (checking `WeaponSkins`, `Consumables`, `Ships`, `ShipDecorations`, `Drones`, `LevelKeys`, `QuestKeys`, `PendingRecipes`) | Repeatable consumables (`4A`–`4D`), repeatable upgrades/conversions (`3A`–`3F`, `3J`), Clan Dojo (`5A`–`5E`), Misc/Legacy (`6A`–`6B`) |
| **`Solo Clan Dojo Completion`** | `5A` Dojo Lab Research + `5D` Pigments & Skyboxes + essential `5B` Rooms (1 of each Lab, Oracle, Dry Dock, Observatory, Crimson Branch, Hall chain) | `Clan Tier: Ghost (1×)` default; excludes already-checked `completedDojoIds` | The 2,676 optional aesthetic `5C` Dojo Design Parts, `5E` personal Dry Dock items, Legacy Dark Sector/2013 rooms |
| **`Custom Config`** | Blank slate OR *"Duplicate as Custom"* from any preset | Full per-subtab, per-item, and per-resource freedom | Nothing locked—mix personal MR targets, *Esher Devar*, Energy Pizzas ×100, and 12 Orokin Dojo pillars in one config |

> **Rule:** Built-in presets are read-only templates. Toggling a subtab, locking `"Keep mine"`, or checking/excluding an item offers an instant *"Save as Custom"* flow (or edits a cloned custom copy seamlessly without destroying the preset).

---

## 8. QoL & Ergonomics Matrix

| Feature | Why Warframe Players Love It | Behavior |
| --- | --- | --- |
| **`Used by` reverse lookup** | *"Why do I need 38,000 Cryotic and 140 Mutagen Samples?!"* | Expand any resource row (or click `Used by (N)`) to see exact sorted contributors (`Sibear: 30,000`, `Vauban Prime Systems: 9,000`, ...) with jump-links to Catalog/Tree. |
| **Ready to Craft Now badge** | Instant Foundry queue planning | Items in `Catalog` / `Crafting Tree` whose direct ingredients are 100% owned light up with a crisp `Ready` badge + optional filter pill. |
| **Per-item preset exclusion** | Skip items you're buying with Plat or already farmed externally (e.g., *Hema* or *Sibear*) | Hover/row action `Exclude from preset` hides the item's demand from this config without editing core presets; shown in a collapsible `Excluded (N)` drawer to restore anytime. |
| **Active Foundry awareness** | Stop double-counting items already building for 12h–72h | `PendingRecipes` outputs are credited as `Building ×N` for both top-level items and nested sub-parts/refined batches. |
| **Existing Item Detail Modal** | Reuse WFHelper's rich drop tables, relic info & market links | Clicking an item name/icon (outside checkbox/stepper) opens WFHelper's standard item detail modal. |
| **Keyboard & quick workflows** | Power-user speed during long farming sessions | Global view hotkeys (`SUBTABS_BY_VIEW.goals`), `/` focuses `SearchBox`, `ArrowUp`/`ArrowDown` in stepper, `Esc` clears drawer/focus. |
| **Clan Vault disclaimer** | Avoid confusion between personal inventory & Clan Vault | Every Dojo-scaled row clearly notes `Clan Tier: <Tier> (<N>×)` and reminds users that Warframe's API exports **personal** inventory, not the Clan Vault or Dojo build progress (which is tracked locally via `completedDojoIds`). |
| **Clean empty/loading states** | Feels native, never broken | Friendly guidance when no inventory is synced yet (still lets you browse/pick/plan manually!) and when a preset hits 100% complete. |
