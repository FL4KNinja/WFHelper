# 05 — Tracking Checklist & Future Roadmap

> Part of the [Resource Goals Redesign Plan](./README.md).
> Living progress tracker. **Phase 0** must be checked off before starting any SWE branch or editing source code.

---

## Phase 0 — Design Sign-Off (Approved — Proceeded to SWE Phase)

Review the companion docs and confirm or request tweaks on each item:

- [x] **Taxonomy & 39 Subtabs** ([02-complete-item-taxonomy.md](./02-complete-item-taxonomy.md)): Confirm the 6 Domains → 39 subtabs split feels intuitive and uncluttered.
- [x] **`6A: Misc` (6 items) placement**: Confirm *Jahu Gargoyle, Mandachord, Grustrag Bolt Release, Relay Strut Component, Ascaris Negator, Hunhow's Trinket* are good in `Misc` (or move quest crafts into a quest-items group).
- [x] **Decision #4 (`Prerequisite Weapons`)**: Confirm the `SegmentedControl` wording (**`Consume fodder`** *(Default)* \| **`Keep a copy of each`** + per-weapon **`"Keep mine"`** lock) with strict **`mastered && owned`** check.
- [x] **Decision #6 (`Clan Dojo`)**: Confirm `5A` Lab Research, `5B` Rooms, `5C` Design Parts (17 themes), `5D` Pigments & Skyboxes (Moon `100×` → Ghost `1×` scaling) + `5E` Personal Dry Dock (`1×` unscaled) + local `completedDojoIds` tracking.
- [x] **Built-in Presets**: Confirm defaults for `All Mastery (MR)`, `All One-Time Craftables`, `Solo Clan Dojo Completion`, and `Custom Config`.
- [x] **Visual Wireframes & JSON Schemas** ([04-json-io-and-visual-polish.md](./04-json-io-and-visual-polish.md)): Confirm `Resources` \| `Catalog` \| `Crafting Tree` layout, inline `− [N] +` stepper (`= M units` for batches), and JSON v2 config / v1 table schemas.

---

## Future SWE Phases (IN PROGRESS — Branch 1)

> Branch ordering (#1) will be finalized after design approval. Planned logical slices:

### Slice A — `feat/resource-goals-catalog` (Engine, Ownership, Dojo & Catalog)
- [ ] Fix `services/itemDatabase.ts` recipe index keyed by `blueprintUniqueName` (all 57 dupes preserved)
- [ ] Expose `marketBuyable`, `marketCredits`, `dojoResearch`, `dojoLab`, `recipeVariants`, and normalized `ExportDojoRecipes` slice to renderer
- [ ] Expand `componentOwnership.ts` with all 12 missing collections + `PendingRecipes` outputs + `ActiveDojoColorResearch`
- [ ] Build pure `dojoScaling.ts` helper (`ghost`/`shadow`/`storm`/`mountain`/`moon` + `1×` personal guard)
- [ ] Unify `requirements.ts`: manual + auto refined pooling, cycle guard (45 Incarnons), 14 Necramech/Entrati parts, `isKeptResource()` fix, `multiplier` fix, `prerequisiteWeapons: "consume" | "keep"` + `keepWeaponIds`, `usedBy` provenance graph
- [ ] Implement static taxonomy classifier covering 100% of `ExportRecipes` (2,025) & `ExportDojoRecipes` (3,332) with unit test asserting 0 unclassified items
- [ ] Build 2-tier `Catalog` view (6 Domains → 39 subtabs, global search match counts, Checkbox → Pop-Open `− [N] +` stepper, `Auto ×N` recursive badges)
- [ ] Build `Crafting Tree` view (`Ready to Craft` badges, `Keep mine` lock, provenance expansion)
- [ ] Wire built-in presets (`All Mastery`, `All One-Time Craftables`, `Solo Clan Dojo Completion`) + Custom Configs + per-item exclusions

### Slice B — `feat/resource-goals-json-io` (Config Export/Import & Table Export)
- [ ] Implement pure `src/lib/resourceGoals/portable.ts` (`configs` v2 export/import + v1 migration + `table` v1 export-only)
- [ ] Add 2 MB cap, schema validation, duplicate-name suffixing, unknown-ID warning toast
- [ ] Wire toolbar Import/Export dropdowns (`Blob` download + hidden `<input type="file">`) + `addToast` / `confirmWithDialog`
- [ ] Add `tests/renderer/lib/resourceGoalsPortable.test.ts`

### Slice C — `feat/resource-goals-ui-polish` (Cohesive Redesign & Polish)
- [ ] Full-width `.view-header` + circular completion ring + `SummaryStrip` + `<HeaderTabs>`
- [ ] Register `SUBTABS_BY_VIEW.goals` hotkeys + `persistedString` + `pendingSubtabNavigation`
- [ ] Sticky filters (`SearchBox` + `SortControl` + status pills) + `MasteryPlanner`-style inline coverage bars
- [ ] Fixed-box `<ItemImage>` wrappers + always-visible item names across all 3 tabs
- [ ] Full `en.json` + `de.json` + `zh.json` translations reusing `common.*`
- [ ] Update `e2e/resource-goals.spec.ts` Playwright coverage

---

## Standing Repo & Commit Discipline (When SWE Phase Starts)

- **Branching:** Separate `feat/...` branches, never committing feature work straight to `main`.
- **Microcommits:** Heavy, atomic microcommits pushed frequently (every few commits).
- **Commit format:** Single-line `[tag] - lowercase phrase` (`<= 72` chars, no body, zero AI/Claude trailers, author `Layton Palowitch <laytonpalo.vids@gmail.com>`).
- **HyDE bash caveat:** Prefix git commits/rebases with `env -i HOME="$HOME" PATH="$PATH" git ...` so exported shell functions don't trip `.husky/commit-msg`.

---

## CI Verification Gates (Required Green Per Branch)

- [ ] `pnpm run format:check`
- [ ] `pnpm run typecheck`
- [ ] `pnpm run check` (`svelte-check`)
- [ ] `pnpm run lint`
- [ ] `pnpm run check:colors` (0 raw colors / palette classes)
- [ ] `pnpm run audit:deadcode`
- [ ] `pnpm run check:comments`
- [ ] `pnpm test` (`i18n`, `i18nGameTerms`, `docsGuides`, `viewRegistry`, `navigationHotkeys`, all `resourceGoals` tests)
- [ ] `pnpm run build`
- [ ] Playwright E2E (`e2e/resource-goals.spec.ts`)
