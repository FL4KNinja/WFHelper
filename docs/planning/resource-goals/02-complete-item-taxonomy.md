# 02 — Complete Item Taxonomy & Full Reconciliation

> Part of the [Resource Goals Redesign Plan](./README.md).
> Source of truth: `warframe-public-export-plus@0.6.14` (`ExportRecipes.json`, `ExportDojoRecipes.json`, `dict.en.json`, `ExportVendors.json`) + `src/data/dojoResearch.json` + `@wfcd/items`.
> Every single entry across both exports (**5,357 / 5,357**) is explicitly placed or explicitly excluded below—**zero silent drops**.

---

## Master Reconciliation Summary

### `ExportRecipes.json` — Personal Foundry (`2,025 / 2,025`)

| Domain | Subtabs | Count | Notes |
| --- | --- | ---: | --- |
| **Domain 1 — Mastery (MR)** | `1A`–`1H` (8 subtabs) | **659** | Personal levelable frames, weapons, companions, archwings, necramechs, modular strikes/chambers/prisms/heads |
| **Domain 2 — Cosmetics, Ship & Permanent Gear** | `2A`–`2J` (10 subtabs) | **315** | One-time non-MR craftables (alt helmets, operator suits, ephemeras, skins, attachments, fish trophies, orbiter decos, ships/segments, extractors/keys, tools) |
| **Domain 3 — Upgrades, Refined & Sub-Parts** | `3A`–`3J` (10 subtabs) | **748** | Forma/potatoes, Focus lenses, Incarnons, refined gems/alloys, Clan Tech mats, modular non-MR parts, sub-parts, opt-in conversions |
| **Domain 4 — Consumables & Gear** | `4A`–`4D` (4 subtabs) | **83** | Pizzas (all batch variants), ciphers/air support/mission gear, specters, bait & open-world consumables |
| **Domain 6A — Misc** | `6A` (1 subtab) | **6** | Verbatim disclosed below |
| **Domain 6B — Legacy & Retired** | `6B` (partial) | **30** | 27 Legacy Arcane Helmets + 3 retired Void Offerings |
| **Excluded (Internal / Dev / Pseudo)** | — | **184** | Verbatim bucket table below |
| **TOTAL** | | **2,025** | **100.0% accounted** |

### `ExportDojoRecipes.json` — Clan Dojo & Dry Dock (`3,332 / 3,332`)

| Domain / Section | Subtabs | Count | Scaling |
| --- | --- | ---: | --- |
| **Domain 5A — Dojo Lab Research** | `5A` | **242** | **Clan Tier Moon-scaled** (`1×`/`3×`/`10×`/`30×`/`100×`) — 173 paid Lab Research + 8 free-on-build Dagath's Hollow + 53 Dry Dock Sigma Research + 8 NPC Placeables Research |
| **Domain 5B — Dojo Rooms** | `5B` | **60** | **Clan Tier Moon-scaled** |
| **Domain 5C — Dojo Design Parts (Decorations)** | `5C` | **2,676** | **Clan Tier Moon-scaled** (17 themes) |
| **Domain 5D — Dojo Pigments & Skyboxes** | `5D` | **52** | **Clan Tier Moon-scaled** (40 Pigments + 12 Skyboxes in `research`) |
| **Domain 5E — Railjack Dry Dock (Personal)** | `5E` | **203** | **1× Personal (NOT Clan-Tier scaled)** — 6 Rising Tide + 53 Sigma Fabrications + 144 Wreckage Repairs |
| **Domain 6B — Legacy & Retired (Dojo)** | `6B` (partial) | **24** | 5 Dark Sector Solar Rail/Spectre Army + 19 legacy 2013/scrapped rooms |
| **Excluded (Free / Dev)** | — | **23** | 21 zero-cost Obstacle Course pieces + 2 dev test rooms |
| **Paired Metadata (`colours` + `backdrops`)** | *(joins to `5D`)* | **52** | 40 colour swatches + 12 skybox icons/names (not separate recipes) |
| **TOTAL** | | **3,332** | **100.0% accounted** |

**Grand Total Verified:** `2,025 + 3,332 = 5,357 / 5,357` (**100.0%**)

---

## Domain 1 — Mastery (MR) (`8 subtabs · 659 recipes`)

| Subtab | Count | Exact Contents & Inline Filters |
| --- | ---: | --- |
| **`1A: Market MR`** | **162** | Credit-buyable Market blueprints: **20 Warframes** (Ash, Caliban, Ember, Equinox, Excalibur, Frost, Gauss, Grendel, Hydroid, Loki, Mag, Mesa, Nekros, Nova, Nyx, Oberon, Rhino, Saryn, Trinity, Valkyr), **6 Sentinels** (Carrier, Dethcube, Diriga, Shade, Taxon, Wyrm), **34 Primary**, **38 Secondary**, **55 Melee**, **4 Archgun**, **5 Archmelee**. *(Note: Market frames whose parts drop from quests/bosses/modes—like Equinox, Mesa, Gauss, Grendel—live here because their main BP is on the Market; recursive sub-parts sit in `3G`.)* |
| **`1B: Dojo MR`** | **107** | Personal Foundry crafts for Clan Tech levelable gear (distinct from `5A` Lab Research costs!). Inline **Lab sub-filter**: **Tenno Lab (41)** (*Banshee, Nezha, Volt, Wukong, Zephyr, Amesha, Elytron, Itzal, Dark Split-Sword, Akstiletto, Anku, Attica, Baza, Cassowar, Castanas, Daikyu, Dual Raza, Endura, Fluctus, Gazal Machete, Guandao, Gunsen, Lacera, Larkspur, Masseter, Nami Skyla, Nikana, Okina, Pyrana, Scourge, Shaku, Silva & Aegis, Sybaris, Talons, Tenora, Tonbo, Veldt, Velocitus, Venato, Venka, Zakti*), **Energy Lab (26)** (*Helios, Amprex, Arca Plasmor, Arca Scisco, Battacor, Convectrix, Cyanex, Cycron, Dera, Dual Cestra, Falcor, Ferrox, Flux Rifle, Glaxion, Komorex, Kreska, Lanka, Lenz, Ocucor, Opticor, Prova, Quanta, Serro, Spectra, Staticor, Supra*), **Bio Lab (19)** (*Djinn, Hema, Bubonico, Acrid, Catabolyst, Caustacyst, Cerata, Dual Ichor, Dual Toxocyst, Embolist, Mios, Mutalist Quanta, Paracyst, Phage, Pox, Pupacyst, Scoliac, Synapse, Torid*), **Chem Lab (18)** (*Ignis Wraith, Ignis, Knux, Ack & Brunt, Argonak, Buzlok, Grattler, Grinlok, Jat Kittag, Jat Kusar, Javlok, Kesheg, Kohmak, Marelok, Nukor, Ogris, Sydon, Twin Krohkur*), **Dagath's Hollow (2)** (*Dagath, Dorrclave*), **Ventkids' Bash Lab (1)** (*Ghoulsaw*). |
| **`1C: Prime & Relics MR`** | **164** | **51 Prime Warframes**, **34 Primary**, **30 Secondary**, **40 Melee**, **6 Prime Sentinels**, **2 Prime Archguns**, **1 Prime Archwing** (*Odonata Prime*). Inline filter: `Unvaulted` / `Vaulted`. |
| **`1D: Modular & Companion MR`** | **40** | Masterable modular bases & incubations: **Zaw Strikes**, **Kitgun Chambers** (incl. *Sporelacer*, *Vermisplicer*), **Amp Prisms**, **MOA Heads** (*Lambeo, Nychus, Oloro, Para*), **Hound Heads** (*Bhaira, Dorma, Hec*), **K-Drive Boards** (*Bad Baby, Feverspine, Flatbelly, Needlenose, Runway*), **Necramechs** (*Voidrig, Bonewidow*), and **Companion Incubation recipes** (*Sahasa Kubrow, Adarza Kavat, Moa, Vizier Predasite*). |
| **`1E: Syndicate & Hub Vendors MR`** | **76** | Open-world, Zariman, Duviri, Sanctum, 1999/Höllvania, Kahl, Simaris & Pity-Shop frames/weapons/companions: *Aegrit, Afentis, Aksondol, Amanata, Arbucep, Argo & Vel, Azothane, Baruuk, Cantare, Cedo, Citrine, Cortege, Corufell, Cryotra, Cyte-09, Dante, Dual Viciss, Edun, EFV-5 Jupiter, EFV-8 Mars, Ekhein, Enkaus, Evensong, Felarx, Follie, Harmony, Heliocor, Helstrum, Higasa, Hildryn, Innodem, Jade, Keratinos, Kompressa, Koumei, Kullervo, Laetum, Lavos, Morgha, Narin, Nokko, Nunchasa, Onos, Oraxia, Oxylus, Perigale, Phenmor, Praedos, Pride, Purgator 1, Rauta, Reconifex, Riot-848, Ruvox, Sampotes, Sarofang, Scyotid, Sepulcrum, Simulor, Sirius & Orion, Slaytra, Spinnerex, Steflos, Styanax, Syam, Tazicor, Temple, Thalys, Trumna, Uriel, Vesper 77, Vinquibus, Voruna, Vulcax, Wrath, Zymos*. |
| **`1F: Quests & Story MR`** | **32** | Story/quest frames & weapons (+ Simaris re-craft BPs): *Atlas, Chroma, Excalibur Umbra, Gara, Garuda, Harrow, Inaros, Limbo, Mirage, Nidus, Octavia, Protea, Qorvex, Revenant, Sevagoth, Titania, Xaku, Yareli, `<ARCHWING>` Odonata, `<ARCHWING>` Veritux, Imperator, Broken Scepter, Broken War, Ether Daggers, Grimoire, Orvius, Paracesis, Skiajati, Sun & Moon, Thornbak, Vitrica, Xoris*. |
| **`1G: Bosses, Missions & Assassins MR`** | **47** | Boss/mission/Spy/Onslaught/Railjack/Granum Void/Stalker/G3/Zanuka/Wolf drops: *Ivara, Khora, Gyre, Wisp, Nautilus, Acceltra, Akarius, Aeolak, Alternox, Ambassador, Arum Spinosa, Athodai, Boar, Brakk, Braton Vandal, Carmine Penta, Cinta, Cronus, Despair, Detron, Dread, Epitaph, Gorgon, Hate, Hespar, Korrudo, Korumm, Lato Vandal, Mandonel, Miter, Nepheri, Pathocyst, Pennant, Quartakk, Quassus, Quellor, Seer, Shedu, Sporothrix, Stahlta, Stropha, Stubba, Twin Gremlins, Twin Kohmak, Verdilac, War, Wolf Sledge*. |
| **`1H: Nightwave, Invasions, Events & Login MR`** | **31** | **Nightwave (10):** *Vauban, Ceramic Dagger, Dark Dagger, Dark Sword, Glaive, Heat Dagger, Heat Sword, Jaw Sword, Pangolin Sword, Plasma Sword*. **Invasions / Wraith / Vandal (11):** *Dera Vandal, Furax Wraith, Gorgon Wraith, Imperator Vandal, Karak Wraith, Latron Wraith, Sheev, Snipetron Vandal, Spectra Vandal, Strun Wraith, Twin Vipers Wraith*. **Events (6):** *AX-52, Basmu, Ceti Lacera, Snipetron, Tak & Lug, Tonkkatt*. **Daily Tribute Login (4):** *Azima, Sigma & Octantis, Zenistar, Zenith*. |

> **Sub-note:** Kuva Lich & Tenet Sister weapons have zero-ingredient placeholder recipes in `ExportRecipes.json` (they drop pre-built from Nemesis vanquish/Perrin shop), so they are listed under **Excluded → Pre-built Lich/Sister/Starter Drops (42)** rather than falsely consuming resources.

---

## Domain 2 — Cosmetics, Ship & Permanent Gear (`10 subtabs · 315 recipes`)

| Subtab | Count | Ownership Source | Exact Contents |
| --- | ---: | --- | --- |
| **`2A: Warframe Alt Helmets`** | **103** | `WeaponSkins` | All statless alternate Warframe helmets (Nightwave Cred shop). |
| **`2B: Operator & Drifter Suits`** | **48** | `WeaponSkins` | Ceno, Vahd, Zauba, Hawk Bishamo, Haztech, Smelter, Outrider, Vent Rat, Vent Pobber, Kubrodon Ventkid, and Wolf Hood. |
| **`2C: Ephemeras`** | **10** | `WeaponSkins` | Naberus, Bleeding Body, Smoking Body, Eidolon, Shocking Step, Blazing Step, Freezing Step, Seeding Step, Raptwing, Seraphayre. |
| **`2D: Weapon & Warframe Skins`** | **40** | `WeaponSkins` | **37 Weapon Skins** (Desert-Camo, Shock-Camo, Forest-Camo, Solstice, Synoid, Dagger-Axe, Manticore, Brokk) + **3 Warframe Immortal Skins** (Ember, Excalibur, Frost). |
| **`2E: Armor, Syandanas & Attachments`** | **24** | `WeaponSkins` | **9 Armor pieces** (Daedalus, Edo, Eos), **4 Syandanas** (Asa, Jade's Victory, Uru, Yomo), **3 Sugatras** (Daman, Pazza, Tantu), **4 Loid Sentinel parts**, **3 Ventkids K-Drive Scrawls** (*GREEDY MILK, HANG TENNO, PUPPETEER*), **1 Kavasa Prime Kubrow Collar**. |
| **`2F: Fish Trophies`** | **41** | `ShipDecorations` | All Plains of Eidolon, Orb Vallis, and Cambion Drift craftable fish trophies. |
| **`2G: Orbiter / Ship Decos`** | **8** | `ShipDecorations` | *Vitus Illumina* + **7 Nokko/Deepmines Cave Art decos** (*Deep Roots, Fairy Ring, Undermind Whispers, The Prince, Root Maze, Lookout, Adventure Walk*). |
| **`2H: Landing Craft & Orbiter Segments`** | **14** | `Ships` / `ShipFeatureItems` | **5 Landing Crafts** (Mantis, Scimitar, Xiphos, Nightwave, Parallax) + **9 Segments** (Helminth, Helminth Invigoration, Helminth Archon Shard, Helminth Coalescent, Kavat Incubator Upgrade, Nutrio Incubator Upgrade, Landing Craft Foundry, Personal Quarters, Railjack Cephalon). |
| **`2I: Extractors & Quest/Boss Keys`** | **17** | `Drones` / `LevelKeys` / `QuestKeys` | **4 Extractors** (Titan, Distilling, Titan Prime, Distilling Prime) + **10 Craftable Keys** (Clan Key, Mutalist Alad V Assassinate, Patient Zero, The Silver Grove, The Jordas Precept, The Limbo Theorem, Hidden Messages, Sands of Inaros, Corpus Void Key, Tethra Shield Cipher) + **3 Limbo Theorem part keys** (Chassis/Neuroptics/Systems Theorem). |
| **`2J: Open-World & Permanent Gear Tools`** | **10** | `Consumables` | **4 Mining Lasers** (Nosam, Focused Nosam, Advanced Nosam, Sunpoint Plasma Drill), **5 Fishing Spears** (Lanzo, Tulok, Peram, Shockprod, Stunna), **Antiserum Injector**. |

---

## Domain 3 — Upgrades, Refined & Sub-Parts (`10 subtabs · 748 recipes`)

| Subtab | Count | Recursive Behavior | Exact Contents |
| --- | ---: | --- | --- |
| **`3A: Forma, Potatoes & Adapters`** | **9** | Auto-expanded when required (e.g., *Forma* in Dojo/Weapons) & manually pickable | Forma, Omni Forma, Stance Forma, Umbra Forma, Orokin Catalyst, Orokin Reactor, Exilus Warframe Adapter, Exilus Weapon Adapter, Gravimag. |
| **`3B: Focus Lenses`** | **15** | Auto-expanded (`Lua → Eidolon → Greater → Forma`) & manually pickable | 5 Greater, 5 Eidolon, 5 Lua Lenses (Madurai, Vazarin, Zenurik, Naramon, Unairu). |
| **`3C: Incarnon Genesis`** | **45** | Cycle-guarded (self-unlocker treated as prerequisite, not recursion) | All 45 Cavalero Incarnon Genesis adapter installs (tracks Pathos Clamps, Tasoma Extract, Yao Shrub, Connla Sprout, Maw Fang, Rune Marrow, etc.). |
| **`3D: Refined Gems & Alloys`** | **30** | **Pooled auto + manual** | All 30 Cetus/Fortuna/Deimos cut gems & alloys (*Esher Devar, Adramal Alloy, Marquise Thyst, Heart Nyth, Thaumic Distillate*, etc.). |
| **`3E: Clan Tech & Utility Materials`** | **11** | Pooled auto + manual | Fieldron, Detonite Injector, Mutagen Mass, Incubator Power Core, Genetic Code Template, Synthula, Eidolon Phylaxis, Infested Catalyst, and 3 craftable Kitgun Arcanes (*Pax Charge, Pax Bolt, Pax Soar*). |
| **`3F: Modular Parts & Pet Mutagens`** | **127** | Manual / browseable | Non-MR Zaw Grips & Links, Kitgun Grips & Loaders (incl. Deimos *Arcroid, Macro Arcroid, Thymoid, Macro Thymoid, Palmaris, Ulnaris*), Amp Scaffolds & Braces, MOA Brackets/Cores/Gyros, Hound Parts, K-Drive Engines/Jets/Noses/Reactors, and 16 Deimos Vulpaphyla/Predasite Antigens & Mutagens. |
| **`3G: Warframe Sub-Parts`** | **359** | Pooled auto + manual | Chassis, Neuroptics, Systems, Equinox Day/Night Aspects. |
| **`3H: Weapon Sub-Parts`** | **88** | Pooled auto + manual | Craftable Barrels, Receivers, Stocks, Blades, Hilts, Strings, Limbs, etc. |
| **`3I: Vehicle & Ship Sub-Parts`** | **44** | Pooled auto + manual | **15 Archwing parts**, **15 Landing Craft parts**, **14 Necramech & Entrati Archgun parts** (*Voidrig, Bonewidow, Cortege, Morgha* — fixes the `/InfestedMicroplanet/Resources/Mechs/...` misclassification bug). |
| **`3J: Resource Conversions`** | **20** | **STRICTLY OPT-IN — never auto-expanded** | **6 Market rare-resource BPs** (*Control Module, Gallium, Morphics, Neural Sensors, Neurodes, Orokin Cell*), *Ayatan Amber Star*, *Exceptional Sentient Core*, and **12 Railjack conversions** (*Aucrux Capacitors, Bracoid, Carbides, Copernics, Cubic Diodes, Fresnels, Gallos Rods, Isos, Kesslers, Komms, Pustrels, Trachons*). |

---

## Domain 4 — Consumables & Gear (`4 subtabs · 83 recipes`)

| Subtab | Count | Exact Contents (All Duplicate Batch Variants Preserved!) |
| --- | ---: | --- |
| **`4A: Squad Restores ("Pizzas")`** | **29** | Small ×1 / ×10 / ×50 (**12**), Medium ×1 / ×10 (**8**), Large ×10 / ×100 (**8**) across Energy, Health, Ammo, and Shield — plus *Health Restore (Large)* (**1**). |
| **`4B: Ciphers, Air Support & Mission Gear`** | **27** | Ciphers ×1 / ×10 / ×100 (**3**), Air Support Charges ×10 / ×100 (**2**), 4 Dragon Keys (*Bleeding, Decaying, Extinguished, Hobbled*), 3 Silver Grove Apothics (*Sunrise, Nightfall, Twilight*), 6 Earth Sabotage Antitoxins (*Beryl, Citrine, Amethyst, Topaz, Lapis, Vermillion*), 4 Stims (*Adrenal, Calcifin, Clotra, Refract*), *Fomorian Disruptor, Razorback Cipher, Pherliac Pods, Potent Pherliac Pods, Vasca Curative*. |
| **`4C: Specters`** | **14** | 4 Tenno Specters (*Vapor, Phase, Force, Cosmic*) + 10 Syndicate/Allied Specters (*Clem Clone, Stalker, Ancient Protector, Charger, Corrupted Bombard, Corrupted Lancer, Moa, Roller, Shield Osprey, Surge Eximus*). |
| **`4D: Fishing Bait & Open-World Consumables`** | **13** | 8 Fishing Baits (*Peppered, Twilight, Murkray, Norg, Cuthol, Glappid, Processed Fass Residue, Processed Vome Residue*), *Luminous Dye, Pharoma, Fosfor Blau, Fosfor Rahd, Loc-Pin*. |

---

## Domain 5 — Clan Dojo (`ExportDojoRecipes.json` — `5 subtabs · 3,233 active + 52 metadata`)

| Subtab | Count | Scaling | Exact Contents & Inline Sub-Filters |
| --- | ---: | --- | --- |
| **`5A: Dojo Lab Research`** | **242** | **Moon → Tier (`1/3/10/30/100×`)** | Clan lab research costs themselves (NOT personal Foundry builds). Inline **Lab filter**: **Tenno Lab (77)** *(incl. `Air Support Charges ×100`)*, **Energy Lab (34)**, **Bio Lab (24)**, **Chem Lab (22)**, **Ventkids' Bash Lab (11)**, **Orokin Lab (4)**, **Dagath's Hollow (1 paid + 8 auto-unlocked on room build)**, **Dry Dock Sigma Research (53)**, **NPC Placeables Research (8)**. |
| **`5B: Dojo Rooms`** | **60** | **Moon → Tier (`1/3/10/30/100×`)** | All active buildable rooms: Clan/Great/Greater/Grand/Grandest/Inspiration Hall, Connectors & Elevators, Reactors, Research Labs (Oracle, Tenno, Bio, Chem, Energy, Orokin, Ventkids', Dagath's Hollow), Dry Dock, Observatory, Crimson Branch, Temple of Honor, Dueling Room, Obstacle Course Architect, Water & Sand Gardens, Themed Open Chambers (Open Space, Starlight Market, Earth Forest, Kuva Asteroid, Galleon, Uranus, Infested, Orokin Tower, Ostron Cove, Entrati Audience Chamber, Duviri Cave / Courtier's Bliss / Harbinger's Pass), Barracks (Shadow/Storm/Mountain/Moon). |
| **`5C: Dojo Design Parts (Decorations)`** | **2,676** | **Moon → Tier (`1/3/10/30/100×`)** | Inline **17-Theme filter**: Orokin (**386**), Grineer (**358**), Natural (**340**), 1999 / Höllvania (**272**), Ostron / Cetus (**222**), Duviri (**208**), Corpus (**193**), Solaris / Fortuna (**122**), Infested / Deimos (**113**), Zariman (**101**), Clan Event Trophies (**100**), Classic Tenno / Zen / Kiosks (**93** — incl. Trading Post, Treasury, Transporters, Drums, Bells, Statues), Sentient (**56**), Atmospheric FX (**47**), Modern Tenno (**39**), Festivities (**18**), NPC Placeables (**8**). |
| **`5D: Dojo Pigments & Skyboxes`** | **52** *(+52 meta)* | **Moon → Tier (`1/3/10/30/100×`)** | **40 Polychrome Pigments** (paired with `ExportDojoRecipes.colours`; auto-highlights your live `ActiveDojoColorResearch` from inventory) + **12 Skybox Backdrops** (paired with `ExportDojoRecipes.backdrops`). |
| **`5E: Railjack Dry Dock (Personal)`** | **203** | **1× Personal (NOT tier-scaled)** | Personal Railjack Dry Dock builds: **Rising Tide Quest Parts (6)** *(Fuselage, Engine Cowling, Propulsion Systems, Port/Starboard Nacelles, Tail Section — actual costs from Dojo export)*, **Sigma Fabrications (53)**, and **House Lavan / Vidar / Zetki Wreckage Repairs (144)**. |

---

## Domain 6 — Misc & Legacy (`2 subtabs · 60 entries`)

### `6A: Misc` (**6 items** — Full Verbatim Disclosure)

Every single recipe in the entire game that did not cleanly belong in Domains 1–5 (or `6B: Legacy`) is listed below verbatim:

| # | Item Name | Recipe Key (`ExportRecipes.json`) | Why It's Here |
| --- | --- | --- | --- |
| 1 | **Jahu Gargoyle** | `GargoyleRecipeItem` | One-off Clan event sculpture from *Operation: Gargoyle's Cry* |
| 2 | **Mandachord** | `BardQuestSequencerBlueprint` | Unique quest craft from *Octavia's Anthem* |
| 3 | **Grustrag Bolt Release** | `BrandRemovalBlueprint` | Emergency removal item if captured by the Grustrag Three |
| 4 | **Relay Strut Component** | `RelayThermicStrutBlueprint` | One-off community event component from *The Pyrus Project* relay rebuild |
| 5 | **Ascaris Negator** | `VorBoltRemoverBlueprint` | Tutorial quest craft from *Vor's Prize* |
| 6 | **Hunhow's Trinket** | `HunhowTrinketBlueprint` | Quest craft from *Jade Shadows* |

> **Design Note:** Notice there are **zero** mystery items left—every single one of these 6 is either a one-off quest craft or a one-off event item. If you'd prefer *Mandachord*, *Ascaris Negator*, and *Hunhow's Trinket* folded into a "Quest Items" bucket, say the word during Phase 0 review!

### `6B: Legacy & Retired` (**54 entries** — Opt-In Only, Badged `Legacy`)

Excluded from **all** built-in presets, still browseable/selectable in Catalog for collectors or players with legacy blueprints:

- **27 Legacy Arcane Warframe Helmets** (`ExportRecipes`) — Retired 2014 stat helmets; tradable/craftable if legacy BP is owned.
- **3 False Profit Void Offerings** (`ExportRecipes`) — *Humble*, *Faithful*, and *Passionate Void Offering* (retired 2015 event).
- **5 Dark Sector Solar Rail & Spectre Army Research** (`ExportDojoRecipes`) — *BasicSolarRailBlueprint* + Bronze/Silver/Gold/Platinum Spectre Armies (Armistice).
- **19 Legacy 2013 / Scrapped Dojo Rooms** (`ExportDojoRecipes`) — Old Orokin-style connectors/halls (`ClanHallARecipe`, `ClanConnector*ARecipe`, `ClanGrand*HallARecipe`, `ClanObstacleCourseARecipe`, `ClanPowerRoomARecipe`, `ClanStorageARecipe`, `DojoChallengeRoomA`, `DojoDuelRoomARecipe`, `Fabricator*Recipe`).

---

## Excluded Internal / Dev / Pseudo-Recipes (`207 entries` — Full Transparency)

Never shown as craftable goals in the Catalog (zero user confusion):

### From `ExportRecipes.json` (**184 entries**)

| Bucket | Count | Examples / Reason |
| --- | ---: | --- |
| Helminth Ability Infusions | 80 | `/Abilities/*`, `/PowersuitAbilities/*` — Helminth feed costs, not Foundry blueprints |
| Pre-built Lich / Sister / Starter Drops | 42 | Zero-ingredient Kuva/Tenet/Hound/Braton/Lato drops + *Tenet Agendus* (`Salvage: 1` dummy) |
| Arcane Helmet Conversions | 27 | `Conversion*` recipes that strip stats from legacy Arcane Helmets |
| Gilding / Training / Distill Pseudo-Recipes | 10 | `*Gild*`, `OperatorTrainingAmpBlueprint`, `DistillPrintRecipe` |
| Rising Tide Zero-Ingredient Placeholders | 6 | Actual build costs live in `ExportDojoRecipes.json` → `5E: Railjack Dry Dock (Personal)` |
| Duplicate Focus Lens Convert BPs | 5 | `*LensOstronConvertBlueprint` duplicates of `3B` Eidolon Lenses |
| Legacy Duplicate Weapon BPs | 4 | `GrineerHandcannonBlueprint` (Brakk), `CorpusHandcannonBlueprint` (Detron), `LowKatanaBlueprint` (Dragon Nikana), `GrineerCombatKnifeBlueprint` (Sheev) |
| Broken DE Export Duplicates | 3 | `OperatorWolfHoodBlueprint` (overwrites Arcane Scorpion Helmet), `MonkeyKingAltBHelmetBlueprint` (dup Wukong Macak), `SagekPrimeStockBlueprint` (overwrites Sagek Prime Barrel) |
| Duplicate Incubation Recipes | 3 | `CatbrowPetUpgradedRecipe`, `KubrowPetUpgradedRecipe`, `KubrowQuestPetRecipe` |
| Generic Schoolless Focus Lens Templates | 2 | `GenericLensOstronBlueprint`, `GenericLensLuaBlueprint` |
| Dev Test Item | 1 | `TEST FORMA` (`FormaOmegaBlueprint`) |
| Scrapped / Unreleased Item | 1 | `Echoes Of Umbra` (`UmbraEchoesBlueprint`) |

### From `ExportDojoRecipes.json` (**23 entries**)

| Bucket | Count | Examples / Reason |
| --- | ---: | --- |
| Free Custom Obstacle Course Pieces | 21 | Zero credits & zero ingredients (`CustomObstacleCoursePlaceables/*`) |
| Dojo Dev Test Rooms | 2 | `HubSchemaTestSpawnRecipe`, `TennoHubRentalLargeRecipe` |
