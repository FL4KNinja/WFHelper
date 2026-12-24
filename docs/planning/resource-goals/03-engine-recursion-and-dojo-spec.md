# 03 — Engine, Recursion, Ownership & Clan Dojo Spec

> Part of the [Resource Goals Redesign Plan](./README.md).
> Documents every verified bug/gap found in the current implementation (`src/lib/resourceGoals/`, `services/itemDatabase.ts`, `config/shared/componentOwnership.ts`) and the exact technical rules that will drive the redesigned UX.

---

## 1. Eight Verified Engine & Data Bugs to Fix

| # | Bug / Gap | Exact Evidence in Repo | Fix Specification |
| --- | --- | --- | --- |
| **1** | **57 duplicate `resultType` overwrites** | `services/itemDatabase.ts:861` stores `recipesByResultType[item.resultType] = ...`, silently overwriting earlier variants. Corrupts **Large Squad Restores** (`×10` overwritten by `×100`), **Ciphers** (`×1`/`×100` overwritten by `×10`), **Air Support** (`×10` overwritten by `×100`), **Brakk**, **Detron**, **Dragon Nikana**, **Sheev**, **all 5 Eidolon Lenses**, **Arcane Scorpion Helmet**, and **Sagek Prime Barrel**. | Key recipes by **`blueprintUniqueName`** (preserving all valid variants separately!). Maintain a preferred default mapping per `resultType` for legacy single-recipe lookups, while exposing `recipeVariants[]` for Catalog and recursion. |
| **2** | **Manual refined picks bypass pooling & ownership** | Manually targeting a refined item like *Esher Devar* (`num=10`) calls `buildUnits()` directly, bypassing `refinedDemand`, ownership subtraction, batch pooling, `result.refined`, and `viaCrafting`. Adding it via raw adjustments sets `needed: 0` and never expands raw *Devar*. | Route **manual** and **auto-recursive** demand for any refined/intermediate item through one unified pooling pass: `netDemand = max(0, (autoUnits + manualUnits) - owned - pendingInFoundry)`, `crafts = ceil(netDemand / batchNum)`, expand raw ingredients once. |
| **3** | **No cycle guard in `settleRefined()`** | All **45 Incarnon Genesis** recipes list their own `unlocker` / self-loop in `ExportRecipes.json`. Without cycle detection, expanding them risks infinite loops or bad counts. | Add visited-set cycle guard + treat Incarnon unlocker items as external prerequisites (never recursively self-expanded). |
| **4** | **14 Necramech & Entrati Archgun parts misclassified** | Parts under `/Lotus/Types/Gameplay/InfestedMicroplanet/Resources/Mechs/...` (*Voidrig, Bonewidow, Cortege, Morgha*) miss `isGearOrPart()`, landing in Refined Crafts and dumping `Damaged Necramech Casing` into Raw Resources (and even multiplying it!). | Classify these 14 paths explicitly as gear sub-parts (`3I: VehicleAndShipSubParts`) with proper ownership lookup and non-scalable part semantics. |
| **5** | **`isKeptResource()` has 11 false positives & 2 false negatives** | `src/lib/resourceGoals/requirements.ts:52-70` blocks real craftables under `/MiscItems/` (*Omni/Umbra/Stance Forma, Orokin Catalyst/Reactor, Exilus Warframe/Weapon Adapter, Gravimag, Synthula, Eidolon/Lua Lens*) while failing to block opt-in conversions (*Exceptional Sentient Core*, *Ayatan Amber Star*, + 12 Railjack resource conversions). | Replace prefix heuristic with explicit allow/deny categorization aligned with Domain `3A`/`3B`/`3E`/`3J` in [02-complete-item-taxonomy.md](./02-complete-item-taxonomy.md). **`3J: Resource Conversions` is NEVER auto-expanded.** |
| **6** | **Active Foundry `PendingRecipes` only credited at top level** | In-progress sub-parts (e.g., *Garuda Systems*) and refined batches (*Forma*, *Adramal Alloy*) are double-counted, inflating remaining farm totals. | Aggregate `PendingRecipes` outputs (`count * recipe.num`) into the ownership ledger and subtract from both top-level and intermediate demand, surfaced as a distinct `Building ×N` badge. |
| **7** | **`config.multiplier` only scales raw resources** | `goalRows()` multiplies `result.resources` by `config.multiplier` without scaling `result.refined` or `result.credits`. | Apply multiplier cleanly at the top-level target calculation step (before pooling/rounding) so `refined`, `credits`, and `raw` stay 100% mathematically consistent. |
| **8** | **Renderer lookup strips acquisition metadata & drops 84 recipes** | `getRendererLookup()` (`services/itemDatabase.ts:1352-1407`) omits `dojoResearch`, `marketBuyable`, `marketCredits`, and drops 84 `ExportRecipes` entries whose `resultType` isn't in `itemsByUniqueName`. `ExportDojoRecipes.json` is not indexed for goals at all. | Expose `marketBuyable`, `marketCredits`, `dojoResearch`, `dojoLab`, `recipeVariants`, and a dedicated normalized Dojo catalog slice (`ExportDojoRecipes.json` + `colours` + `backdrops` metadata) to the renderer. |

---

## 2. Complete Ownership Ledger Audit (`config/shared/componentOwnership.ts`)

`$inventoryData` already receives the full raw `inventory.json`, but `aggregateComponentOwnership()` currently skips **12 collections** needed for accurate non-MR & Dojo goals:

| Inventory JSON Key | Currently Indexed? | Covers |
| --- | :---: | --- |
| `MiscItems`, `Recipes`, 15 built gear arrays | Yes | Resources, Blueprints, Frames, Weapons, Sentinels, Archwings, Necramechs |
| **`WeaponSkins`** | **No (Missing)** | **All 225 active craftable cosmetics** (`2A`–`2E`: Warframe has no `SuitSkins` key—helmets, skins, ephemeras, syandanas, armor, Operator suits, K-Drive scrawls, collar all live here!) |
| **`Consumables`** | **No (Missing)** | All 83 consumables (`4A`–`4D`) + 10 permanent gear tools (`2J`: mining lasers, fishing spears, Antiserum Injector) |
| **`Ships`** | **No (Missing)** | 5 craftable Landing Crafts (`Mantis, Scimitar, Xiphos, Nightwave, Parallax`) |
| **`ShipDecorations`** | **No (Missing)** | 41 Fish Trophies (`2F`) + 8 Orbiter Decos (`2G`) |
| **`Drones`** | **No (Missing)** | 4 Resource Extractors (`Titan, Distilling, Titan Prime, Distilling Prime`) |
| **`LevelKeys`** & **`QuestKeys`** | **No (Missing)** | 10 craftable keys + 3 Limbo Theorem part keys (`2I`) |
| **`FusionTreasures`** | **No (Missing)** | *Ayatan Amber Star* (`3J`) |
| **`Arcanes`** / `RawUpgrades` / `Upgrades` | **No (Missing)** | Craftable Kitgun Arcanes (*Pax Charge, Pax Bolt, Pax Soar*) |
| **`CrewShipWeapons`** & **`CrewShipWeaponSkins`** | **No (Missing)** | Personal Railjack Dry Dock Sigma fabrications & House repairs (`5E`) |
| **`DrifterMelee`** | **No (Missing)** | Duviri Drifter melee ownership |
| **`PendingRecipes`** (outputs) | **Partial** | Credit in-progress sub-parts & refined batches (not just top-level targets) |
| **`ActiveDojoColorResearch`** | **No (Missing)** | Single string naming the Clan's currently active pigment research (highlights matching row in `5D`) |

> **Important Warframe API Reality:** Personal `inventory.json` does **not** contain the Clan Vault, built Dojo rooms, placed decorations, or completed Lab Research list. Dojo completion state is therefore tracked **locally per config** via `completedDojoIds: string[]`, with quick-complete buttons per lab/room group.

---

## 3. Clan Dojo Scaling Math (`ExportDojoRecipes.json`)

Verified directly against `node_modules/warframe-public-export-plus/README.md` and live values (e.g., *Dagath's Hollow*, *Grand Hall*, *Cross Connector*, *Hema*, *Dry Dock*):

### Rule A — Moon-Tier Baseline (Applies to `5A`, `5B`, `5C`, `5D`)
All `price` (credits), `skipTimePrice` (platinum), and `ingredients[].ItemCount` values in `ExportDojoRecipes.json` (`research` [excluding Rising Tide], `rooms`, `decos`, `colours`/`backdrops` research) are stored at **Moon Clan (`100×`)** values.

```ts
export type ClanTier = "ghost" | "shadow" | "storm" | "mountain" | "moon";

export const CLAN_TIER_MULTIPLIER: Record<ClanTier, number> = {
  ghost: 1,     // 1–10 members (1/100 of Moon)
  shadow: 3,    // 11–30 members
  storm: 10,    // 31–100 members
  mountain: 30, // 101–300 members
  moon: 100,    // 301–1,000 members (raw export baseline)
};

export function scaleDojoCost(moonRaw: number, tier: ClanTier): number {
  if (moonRaw <= 0) return 0;
  return Math.max(1, Math.floor((moonRaw * CLAN_TIER_MULTIPLIER[tier]) / 100));
}
```

**Spot-check verification:**
- *Dagath's Hollow* (`Cryotic: 10000`, `Circuits: 20000`, `AlloyPlate: 50000`, `Forma: 10`):
  - **Ghost (`1×`):** `100` Cryotic, `200` Circuits, `500` Alloy Plate, `1` Forma (matches Warframe Wiki!).
  - **Moon (`100×`):** `10,000` Cryotic, `20,000` Circuits, `50,000` Alloy Plate, `10` Forma.
- *Cross Connector* (`Forma: 5`, `Salvage: 65000`):
  - **Ghost (`1×`):** `1` Forma (`floor(5 * 1 / 100) = 0 → clamped to 1`), `650` Salvage.

> **Known Forma Nuance:** Verify during SWE tests whether any room/deco Forma counts diverge from `floor(raw * tier / 100)` at Shadow/Storm/Mountain (Warframe applies a slightly softer floor on Forma in a handful of legacy rooms); keep the multiplier helper isolated in one pure module so overrides are trivial to unit-test.

### Rule B — 1× Personal Dry Dock (Applies to `5E` ONLY — NEVER Tier-Scaled)
- **6 Rising Tide Quest Parts** (`RailjackHoodBraceFeatureItemBlueprint`, etc.)
- **53 Sigma Dry Dock Fabrications** (`dojo.fabrications`)
- **144 House Lavan / Vidar / Zetki Wreckage Repairs** (`dojo.research` under `/Railjack/` matching house names)

Every item in `5E` displays a **`1× Personal`** badge and ignores the Clan Tier selector completely.

---

## 4. `usedBy` Provenance Graph

To power both the Catalog's **`Auto ×N`** tooltip and the `Resources` tab's **`Used by`** reverse-lookup drawer, every calculation pass records directed contribution edges:

```ts
export interface DemandContribution {
  sourceId: string;           // blueprintUniqueName or dojo recipe key
  sourceName: string;         // display name
  sourceKind: "preset" | "manual" | "dojo";
  targetCount: number;        // top-level crafts/copies requested
  amount: number;             // exact units of this resource/refined item demanded
  viaPath?: string[];         // e.g. ["Lua Madurai Lens", "Eidolon Madurai Lens", "Greater Madurai Lens"]
}
```

- Aggregated per resource and per intermediate/refined craft, sorted descending by `amount`.
- Works across **multi-level chains** (e.g., *Lua Lens → Eidolon Lens → Greater Lens → Forma → Morphics*; *Trumna → Adramal Alloy → Adramium / Pustrels*; *Akjagara → Akbolto → 2× Bolto → Lato*).
- Respects `prerequisiteWeapons: "consume" | "keep"` and per-weapon `keepWeaponIds`.

---

## 5. Prerequisite Weapon Fodder Truth Table (`mastered && owned`)

For masterable weapon/gear prerequisites (`GEAR_PATHS`), **BOTH** `mastered === true` **AND** `owned >= 1` (or `pending >= 1`) must hold before an existing copy can satisfy an ingredient slot without crafting another:

| `mastered` | `available = owned + pending` | `consume` (not pinned) | `keep` or pinned `"Keep mine"` |
| :---: | :---: | --- | --- |
| `true` | `>= 1` | `usable = available` (consume mastered copies, no extra craft up to `available`) | `usable = max(0, available - 1)` (reserve 1 copy in Arsenal) |
| `true` | `0` (sold after mastering) | `usable = 0` (**MUST craft**) | `usable = 0` (**MUST craft**) |
| `false` | `>= 1` (unmastered copy held) | `usable = 0` (**MUST craft** — never treat unmastered gear as free fodder) | `usable = 0` (**MUST craft**) |
| `false` | `0` | `usable = 0` (**MUST craft**) | `usable = 0` (**MUST craft**) |

Non-masterable sub-parts (`isRecipePartPath` / `isInfestedMechPart`) draw from `owned + pending` normally.
