# Changelog

All notable changes, architectural updates, and QA fixes for **PlanarMTO** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [2.21.0] - 2027-01-01 — Site Deck Structural Framing, Deck Height & Guardrail Auto-Flip, Shared Utility Trench & Catalogue Export Standardization

### Release Candidate (`v2.21.0`, Baseline `staging` `e33905668e221f817dc2747434ab98427a186ab2`)

- **Scope & Verification Baseline:** Succeeds live production release **`v2.20.0`** (`main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`, tag `v2.20.0`, [PR #83](https://github.com/homeextent/planarmto/pull/83)–[PR #84](https://github.com/homeextent/planarmto/pull/84)) and bundles four integrated `staging` PRs: **Material Catalogue CSV Export Filename Standardization** ([PR #85](https://github.com/homeextent/planarmto/pull/85) `29dbe63`, `chore/catalog-export-filename` @ `67ef32b`), **Priority 1 Site Deck & Porch Structural Framing** ([PR #86](https://github.com/homeextent/planarmto/pull/86) `d421eb9`, `feature/site-deck-structural-framing` @ `e33cbbc`), **Site Deck Height Above Ground & One-Shot `>= 24"` Neutral Guardrail Auto-Flip** ([PR #87](https://github.com/homeextent/planarmto/pull/87) `8ee4189`, `feature/deck-height-above-ground` @ `f812c21`), and **Site Shared Utility Trench & Service Lines** ([PR #88](https://github.com/homeextent/planarmto/pull/88) `641b485a3a94f16b805b6cd527cca383646aa8ec`, `feature/site-shared-utility-trench` @ `a48b114`). Expands the Master Material Catalogue to **`213` canonical variants** (indices `0..197` preserved byte-for-byte — `114` core retail-sync keys + `43` Site + `6` Foundation CMU/Piers + `21` Floor Wet-Room & Tile + `14` Site Deck Framing — plus `15` Site Shared Utility Trench Service Lines, zero `unmapped::`), extends Schema `v3` additively (`SiteMetadata.deckFraming` & `SiteMetadata.sharedServices`; zero HVAC stamp changes), keeps `FLR-05B` framing math (`wallMeasurements.ts`) and `foundationPier` untouched, and preserves the protected 20-column TIG Estimating CSV handoff contract. Verified automated CI baseline: **19 mandatory Node test suites (`571/571`)** + **14 Playwright Chromium spec files (`84/84`)** = **`655/655`** + Stage 5 isolated WordPress integration. *(Deferred / not yet shipped: deck stair openings, `fix/floor-selection-ux-polish`, and Priority 2 MEP Equipment & Plumbing Trim Schedules.)*

### Site Shared Utility Trench & Service Lines (`PR #88`)

- **Site Shared Utility Trench & Service Lines ([PR #88](https://github.com/homeextent/planarmto/pull/88), `staging` `641b485a3a94f16b805b6cd527cca383646aa8ec`, `feature/site-shared-utility-trench` @ `a48b114` retained):**
  - Extended Schema `v3` additively with `SiteMetadata.sharedServices` (`SiteTrenchSharedServicesSpec`) restricted strictly to `siteLine` trench entities (`measurementTypes.ts`, `projectDocument.ts`).
  - Defaulted new utility trenches to **General Utility Trench** (`site.trench.general.cy` / `.lf`) with single shared-trench excavation (zero double-excavation) and multi-service toggles for **Water, Sanitary, Storm, Hydro, and Gas** (`LF`) with pre-selected defaults, toggle memory, `Unspecified` (`null`) unquantified guard, `Shared Trench` badges in Site Quantities and `C.2` Takeoff Report, and endpoint/polyline reshape + atomic Undo/Redo.
  - Appended **`15` Site Shared Utility Service Line canonical variants** (`198 → 213`, indices `0..197` preserved byte-for-byte, zero `unmapped::`) while preserving the protected 20-column TIG Estimating CSV handoff contract.

### Site Deck Height Above Ground & `>= 24"` Neutral Guardrail Auto-Flip (`PR #87`)

- **Site Deck Height Above Ground & `>= 24"` Neutral Guardrail Auto-Flip ([PR #87](https://github.com/homeextent/planarmto/pull/87), `staging` `8ee4189`, `feature/deck-height-above-ground` @ `f812c21` retained):**
  - Extended `SiteDeckFramingSpec` additively with `heightAboveGroundFt` (`16"` default), `postHeightAuto`, and `guardrailAutoApplied`.
  - Added Post Height auto-sync/override/reset, Geometry readout, and one-shot neutral Option B guardrail auto-flip when deck height reaches `>= 24"` (flipping `'open'` perimeter edges to `'railing'` with atomic Undo while preserving ledger/explicit edges; **deck stair openings** remain deferred / not yet shipped).

### Priority 1: Site Deck & Porch Structural Framing (`PR #86`)

- **Site Deck & Porch Structural Framing ([PR #86](https://github.com/homeextent/planarmto/pull/86), `staging` `d421eb9`, `feature/site-deck-structural-framing` @ `e33cbbc` retained):**
  - Extended Schema `v3` additively with `SiteMetadata.deckFraming` (`SiteDeckFramingSpec`) on `siteRegion` decks (`measurementTypes.ts`, `projectDocument.ts`).
  - Added opt-in `SiteDeckCard` structural framing controls and engine takeoff (`siteMeasurements.ts`, `siteTakeoff.ts`) for joists (`2x8`/`2x10`/`2x12` PT @ `12"`/`16"`/`24"` O.C., auto/ledger-synced or manual orientation), synced ledger/rim board deduction, drop/flush multi-ply beams, `4x4`/`6x6` PT posts, concrete Sonotube piers (`CY`), Foundation `foundationPier` helical pier coordination, unquantified guards, atomic Undo/Redo, and `C.2` Takeoff Report / TIG CSV integration.
  - Appended **`14` Site Deck Framing canonical variants** (`184 → 198`, indices `0..183` preserved byte-for-byte, zero `unmapped::`).

### Material Catalogue CSV Export Filename Standardization (`PR #85`)

- **Material Catalogue CSV Export Filename ([PR #85](https://github.com/homeextent/planarmto/pull/85), `staging` `29dbe63`, `chore/catalog-export-filename` @ `67ef32b` retained):**
  - Standardized `MaterialCatalogueModal.tsx` CSV export filename to `catalog_planarmto_current.csv`.

---

## [2.20.0] - 2026-12-31 — Floor Wet-Room & Tile Package (WETROOM-R1), Partition Corner Rendering Decoupling & Retail Sync UX Polish

### Production Release (`v2.20.0`, `main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`, Baseline `staging` `f6603628fa8e82180a6943202ca93b8f692a77be`)

- **Scope & Verification Baseline:** Succeeds production release **`v2.19.0`** (`main` `d7bae2b`) and bundles three integrated `staging` PRs: **Retail Price Sync UX Polish & Audit Advisory Fixes** ([PR #80](https://github.com/homeextent/planarmto/pull/80) `2ff451a`, `feature/retail-sync-ux-polish` @ `a50dfef`), **Floor Wet-Room & Tile Package (`WETROOM-R1`)** ([PR #81](https://github.com/homeextent/planarmto/pull/81) `c6c3b4f`, `feature/floor-wet-room-tile-package` @ `8687b3b`, pre-merge CI [`53006959117`](https://github.com/homeextent/planarmto/actions/runs/53006959117), post-merge CI [`53007980610`](https://github.com/homeextent/planarmto/actions/runs/53007980610)), and **Floor Interior Partition Corner Rendering Decoupling** ([PR #82](https://github.com/homeextent/planarmto/pull/82) `f6603628fa8e82180a6943202ca93b8f692a77be`, `fix/floor-partition-corner-rendering` @ `0dbad80`, pre-merge CI [`53012357872`](https://github.com/homeextent/planarmto/actions/runs/53012357872), post-merge CI [`53013424458`](https://github.com/homeextent/planarmto/actions/runs/53013424458)). Expands the Master Material Catalogue to **`184` canonical variants** (`114` core retail-sync keys preserved byte-for-byte + `43` Site + `6` Foundation CMU/Piers + `21` Floor Wet-Room & Tile, zero `unmapped::`), preserves additive Schema `v3` (zero HVAC stamp or Site deck changes), keeps `FLR-05B` framing math (`wallMeasurements.ts`) untouched, and preserves the protected 20-column TIG Estimating CSV handoff contract. Verified automated CI baseline: **19 mandatory Node test suites (`566/566`)** + **14 Playwright Chromium spec files (`81/81`)** = **`647/647`** + Stage 5 isolated WordPress integration.

### Floor Interior Partition Corner Rendering Decoupling (`PR #82`)

- **Floor Interior Partition Corner Rendering Decoupling ([PR #82](https://github.com/homeextent/planarmto/pull/82), `staging` `f6603628fa8e82180a6943202ca93b8f692a77be`, `fix/floor-partition-corner-rendering` @ `0dbad80` retained; pre-merge CI [`53012357872`](https://github.com/homeextent/planarmto/actions/runs/53012357872), post-merge CI [`53013424458`](https://github.com/homeextent/planarmto/actions/runs/53013424458)):**
  - Added pure canvas visual helper `computePartitionVisualEndpointOffsets` (`src/components/floor/floorWallVisuals.ts`) and wired `CadCanvas.tsx` to render clean, gap-free interior partition corners and T-junctions visually without modifying underlying framing quantities.
  - Strictly decoupled visual endpoint offsets from **`FLR-05B` framing math (`src/engine/measurements/floor/wallMeasurements.ts` untouched)**, preserving zero regressions across wall lengths, stud/plate counts, drywall deductions, and Schema `v3`.

### Floor Wet-Room & Tile Package (`WETROOM-R1`, `PR #81`)

- **Floor Wet-Room & Tile Package (`WETROOM-R1`, [PR #81](https://github.com/homeextent/planarmto/pull/81), `staging` `c6c3b4f`, `feature/floor-wet-room-tile-package` @ `8687b3b` retained; pre-merge CI [`53006959117`](https://github.com/homeextent/planarmto/actions/runs/53006959117), post-merge CI [`53007980610`](https://github.com/homeextent/planarmto/actions/runs/53007980610)):**
  - Extended Schema `v3` additively (`src/types.ts`, `src/engine/projectDocument.ts`) with optional `RoomPolygon` tile underlayment/heated floor fields (`tileUnderlaymentMode`, `heatedFloorCoveragePct`, `heatedFloorDedicated240v`) and optional `CadStamp` parametric custom shower fields (`showerMode`, `showerWidth`, `showerDepth`, `showerWallCount`, `showerTileHeight`, `showerTileCeiling`, `showerPanType`, `showerDrainType`, `showerCurbType`, `showerWaterproofing`, `showerIncludeTileEdge`, `showerGlassType`, `showerGlassHeight`, `showerNicheCount`, `showerCornerShelfCount`, `showerBenchType`) with zero HVAC stamp or Site deck changes.
  - Upgraded Floor measurement engines (`roomFinishMeasurements.ts`, `fixtureMeasurements.ts`, `floorCategoryRegistry.ts`, `floorMeasurementTypes.ts`, `measureFloor.ts`), `FloorRoomCard.tsx`, `FloorFixtureCard.tsx`, and `CadCanvas.tsx` to quantify Schluter/Ditra uncoupling membrane, heated-floor cable/mat/thermostat and opt-in dedicated 240V electrical callout, and full parametric custom-tiled shower assemblies (tile area, ceiling tile, pan/drain/curb, waterproofing membrane, tile edge trim, custom glass enclosures, niches, corner shelves, and benches).
  - Appended **`21` Floor Wet-Room & Tile canonical variants** to `standardMaterialCatalog.ts` (`163 → 184` canonical Master Material Catalogue variants: `114` core retail-sync keys preserved byte-for-byte + `43` Site + `6` Foundation CMU/Piers + `21` Floor Wet-Room & Tile, zero `unmapped::`), wired canonical catalogue mappings in `materialCatalogue.ts`, preserved the protected 20-column TIG Estimating CSV handoff contract, and expanded Node & Chromium regression coverage (`tests/floor-measurements.test.ts`, `tests/project-document.test.ts`, `tests/material-catalogue-pricing.test.ts`, `tests/project-settings-and-catalog.test.ts`, `tests/browser/floor-interactions.spec.ts`).

### Retail Price Sync UX Polish & Audit Advisory Fixes (`PR #80`)

- **Retail Price Sync UX Polish & Dependency Audit Maintenance ([PR #80](https://github.com/homeextent/planarmto/pull/80), `staging` `2ff451a`, `feature/retail-sync-ux-polish` @ `a50dfef` retained):**
  - Streamlined `Sync Retail Prices` into a 1-step save flow (`MaterialCatalogueModal.tsx`, `MaterialCsvReviewPanel.tsx`, `retailSyncHelpers.ts`) with a `>30d` freshness pill surfaced in `TakeoffReportView.tsx` and expanded Node & Playwright tests (`tests/material-catalogue-pricing.test.ts`, `tests/browser/takeoff-reporting.spec.ts`).
  - Resolved transitive `ws`/`protobufjs`/`semver` `npm audit` advisories in `package-lock.json`.

---

## [2.19.0] - 2026-12-29 — Site Workspace (C.1D-A/B & Open Polylines), Foundation CMU Block Walls & Helical Piers, Rigid Select & Move & CSV Photo Provenance

### Production Release (`v2.19.0`, `main` `d7bae2b`, Baseline `staging` `7b61e2e`)

- **Scope & Verification Baseline:** Bundles six integrated `staging` PRs since prior production release `v2.18.0` (`6c24d01`): [PR #73](https://github.com/homeextent/planarmto/pull/73) (`63a9456`), [PR #74](https://github.com/homeextent/planarmto/pull/74) (`2e5145e`), [PR #75](https://github.com/homeextent/planarmto/pull/75) (`c824233`), [PR #76](https://github.com/homeextent/planarmto/pull/76) (`f082783`), [PR #77](https://github.com/homeextent/planarmto/pull/77) (`b6266a7`), and [PR #78](https://github.com/homeextent/planarmto/pull/78) (`7b61e2e`). Expands the Master Material Catalogue to **`163` canonical variants** (`114` original retail-sync keys preserved byte-for-byte + `43` Site + `6` Foundation CMU/Piers, zero `unmapped::`) while preserving the protected 20-column TIG Estimating CSV handoff contract. Verified automated CI baseline: **19 mandatory Node test suites (`556/556`)** + **14 Playwright Chromium spec files (`79/79`)** = **`635/635`** + Stage 5 isolated WordPress integration.

### Foundation Concrete Block Walls (CMU) & Helical Piers (`FND-BLK-PIER-R1`, `PR #78`)

- **Foundation Concrete Block Walls (CMU) & Helical Piers (`FND-BLK-PIER-R1`, [PR #78](https://github.com/homeextent/planarmto/pull/78), `staging` `7b61e2e`, `feature/foundation-block-and-piers` @ `5a1582d` retained):**
  - Extended Foundation Option B walls (`foundationWall`) with a **Poured Concrete | Concrete Block (CMU)** `Wall Construction` selector inside existing `FoundationToolbar.tsx` Tool Options and `FoundationWallsCard.tsx` (preserving mixed poured+CMU multi-selections cleanly and reusing the full 2D wall graph, trace justification, mitered corners, T-junction splitting, parametric `wallOpenings[]` deductions, 1-click closed-loop interior slabs, waterproofing, vertical insulation, perimeter drainage, and `CAD-EDIT-R1` rigid drag without redundant wall tools).
  - Locked attached strip footings under CMU walls to `'poured concrete'` (`foundationGraphController.ts`) so `foundation.footing.strip.concrete` (`CY`) continues measuring accurately while CMU walls emit zero `foundation.wall.concrete` `CY` and instead emit width-typed net masonry face area (`foundation.wall.cmu.8in.sf`, `10in.sf`, `12in.sf`, and custom fallback `custom.sf`) with subtle clipped `16"` modular masonry course-joint ticks on the canvas.
  - Added additive Schema `v3` Foundation Helical Pier entity (`kind: 'foundationPier'`, `purpose: 'helicalPier'`, whole-integer `count >= 1`, `scopeApplicability`) with 3 residential specs (`Standard Residential 2-7/8" Shaft`, `Heavy-Duty Structural 3-1/2" Shaft`, `Deck / Porch Light-Duty 2-3/8" Shaft`), single-click placement (`Place helical pier` under `FOUNDATION COMPONENTS`) reusing `DraftingSnapEngine` OSNAP/OST/Grid/`Hold-S` with Option A1 idle `Dimensions` HUD hidden, priority hit-testing & Layer 2b rigid drag via `RigidDragMath.ts`, `FoundationPierCard.tsx`, and `UX-HIST-01` Foundation history selection retention (`historySelection.ts` & `App.tsx`).
  - Completed Floor helical pier migration: de-wired `stamp_pier` placement in `CadCanvas.tsx`, removed legacy `st4`–`st7` helical pier stamps from `createGarageWorkshop()` (`samplePlans.ts`), and preserved read-tolerant Schema `v3` deserialization, canvas rendering/deletion, and a non-fatal migration notice in `FloorFixtureCard.tsx` with zero Floor `C.1E`/`C.2` emission and zero regressions to legacy `estimator.ts`.
  - Added `cmu_blocks` 4-stage downstream-once purchasing conversion (`1.125 blocks/SF`, 5% default waste, `pricingBasisUnit: 'EA'`, Option A continuous `pricingQuantity = exactBlocks` with `finalPurchaseQuantity = Math.ceil(exactBlocks)` in `blocks (16"×8")`) and appended 6 Foundation CMU & Helical Pier variants to `standardMaterialCatalog.ts` (`157 → 163`, preserving all `114` core retail-sync + `43` Site keys and the protected 20-column TIG Estimating CSV handoff contract byte-for-byte).

### Continuous Open Polylines for Standalone Site Linear Tools (`SITE-POLY-R1`, `PR #77`)

- **Continuous Open Polylines for Standalone Site Linear Tools (`SITE-POLY-R1`, [PR #77](https://github.com/homeextent/planarmto/pull/77), `staging` `b6266a7`, `feature/site-poly-r1` @ `e68a01b` retained):**
  - Added a reusable Stage 1 open `'polyline'` primitive (`DraftSessionController.ts`: `commit_polyline`, `canFinishPolyline`, `finishPolyline()`, `cleanDraftPolylinePoints()`) honoring `Ortho 90°`, `Shift`, OSNAP/OST, Grid, `Hold-S`, sequential keyboard `Length` entry via `DimensionInputController`, fast/slow double-click micro-vertex guard, `Enter`, top-center HUD **`Finish run`** button, clean `Escape` cancellation, and post-commit return to `Select & Move [V]` with zero regressions to `'line'`, `'rectangle'`, or `'polygon'`.
  - Extended Schema `v3` `siteLine` additively with optional `points?: Point[]` and canonical `getSiteLinePoints()` (`measurementTypes.ts`) keeping `start = points[0]` and `end = points[last]` synced, permitting closed-loop standalone runs (`points.length >= 3` with every consecutive segment `> 1e-6` ft), and enforcing a strict 2-point lock on Deck child perimeter edges (`ledger` / `railing` / `open`).
  - Updated authoritative Site linear math (`siteMeasurements.ts`: `siteLineLength()`) so multi-bend sloped trenches compute one continuous trapezoidal prism (`L_total × W × ((D_start + D_end) / 2) / 27` `CY`) with unified `Start ↔ End` `Swap`, and retaining walls, fencing, curbs, and drainage measure exact total polyline length without altering `C.2` codes, `standardMaterialCatalog.ts`, or the 20-column TIG Estimating CSV contract.
  - Upgraded Site rendering, editing & inspector (`siteController.ts`, `siteCanvasAdapter.ts`, `siteCanvasRenderer.ts`, `SiteEarthworksCard.tsx`, `SiteLinearStructureCard.tsx`, `SiteInspector.tsx`, `SiteOverviewCard.tsx`, `CadCanvas.tsx`, `App.tsx`) with zero-overlap mitered/round-join continuous trench ribbons (`buildPolylineRibbonPolygon()`), single longest-leg `LF` callout pill, single `Start` / `End` sloped trench badges at `points[0]` / `points[last]`, multi-vertex Layer 2a direct handle dragging (`moveSiteLineVertex()`, excluding dragged vertex + incident segments from self-snap), Layer 2b rigid drag/hit-test/marquee across all vertices, segment/vertex readouts, and per-purpose sibling Construction cards so mixed earthwork or linear multi-selections never merge across types.

### Site Workspace Phase 2 (`SITE-C1D-B`, `PR #76`)

- **Site Workspace Phase 2 (`SITE-C1D-B`, [PR #76](https://github.com/homeextent/planarmto/pull/76), `staging` `f082783`, `feature/site-c1d-phase2` @ `e040543` retained):**
  - Added optional **Sloped Trench Depth (`Uniform | Sloped (Start → End)`)** on `siteLine` (`depthMode`, `startDepthFt`, `endDepthFt`) with exact trapezoidal prism math (`L × W × ((D_start + D_end) / 2) / 27` `CY`), 1-click Start ↔ End depth **Swap**, subtle `Start` / `End` canvas labels on selected sloped trenches, and explicit `unquantified` states when either end depth is missing (reusing existing Phase 1 trench `CY` + `LF` codes).
  - Added **Site Linear Structures** via Stage 1 Shared 2D CAD Core (`siteCanvasAdapter.ts`): **Retaining Walls** (`Concrete`, `Interlock / Segmental Block`, `Timber / Armour Stone` — required `heightFt`, purchasable face area `SF`, and non-additive `LF` run routed strictly to `informationalRows`), **Fencing** (`Wood Privacy`, `Chain-Link`, `Ornamental / Aluminum`, `Vinyl` — `LF` with optional `heightFt` surfaced in geometry/attributes without blocking takeoff), **Curbs & Edging** (`Poured Concrete Curb`, `Landscape / Interlock Edging` — `LF`), and **Site Drainage & Swales** (`French Drain / Perforated Pipe`, `Solid Storm / Downspout Pipe`, `Graded Drainage Swale` — `LF`), all supporting direct endpoint handle dragging, rigid `Select & Move`, `Hold-S`, Ortho, OSNAP/OST, and atomic Undo/Redo.
  - Added **Site Point Features (`siteCount`)** with single-click OSNAP/OST/Grid/`Hold-S` placement, Layer 2b rigid `Select & Move` drag via `RigidDragMath.ts`, whole-integer `count` editing (`EA`), and presets for **Catch Basin / Yard Drain**, **Fence / Gate / Site Post**, and **Bollard**.
  - Added **Site Decks (`siteRegion`, `purpose: 'deck'`) & Synchronized Perimeter Edges** (`Pressure-Treated Wood Deck`, `Composite / PVC Decking`, `Cedar Deck` in `SF`) auto-generating explicit child `siteLine` perimeter edges (`parentId = deck.id`, defaulting to **`'open'`** per `SYSTEM_BIBLE.md` no-silent-assumptions rules) with dual-path classification (`SiteDeckCard` hover-highlight + 1-click `Set Open → Railing` AND sticky canvas `Classify Deck Edge` tool) and strict atomic parent-child synchronization across rigid translation, corner-vertex reshaping, deletion, and scope applicability (blocking standalone child edge detachment).
  - Extended `SiteToolbar.tsx` (`UWS-GUI-15`, 3 new collapsed-by-default groups with active-tool dots), `SiteInspector.tsx` (`SiteLinearStructureCard`, `SitePointFeatureCard`, `SiteDeckCard`), scoped legacy `materialCatalogue.ts:558` `.drainage.` matching to `foundation.` so `site.drainage.*` routes cleanly to `site_manual`, preserved all `137` existing Master Catalogue keys byte-for-byte while appending `20` purchasable Phase 2 Site variants (`157` total, zero `unmapped::`), preserved the protected 20-column TIG Estimating CSV Handoff Contract, and expanded `tests/site-measurements.test.ts`, `tests/project-settings-and-catalog.test.ts`, `tests/material-catalogue-pricing.test.ts`, `tests/browser/site-workspace.spec.ts`, and `tests/browser/palette-symmetry.spec.ts`.

### Site Workspace Phase 1 & Earthworks Migration (`SITE-C1D-A`, `PR #75`)

- **Site Workspace Phase 1 & Earthworks Migration (`SITE-C1D-A`, [PR #75](https://github.com/homeextent/planarmto/pull/75), `staging` `c824233`, `feature/site-c1d-earthworks` @ `3fa5796` retained):**
  - Implemented the modular Site Phase 1 measurement & direct-commit controller engine (`src/engine/measurements/site/*`: `siteMeasurements.ts`, `siteTakeoff.ts`, `siteController.ts`) supporting Area Excavation (Bulk/Basement `CY`, Topsoil Strip `CY` + informational `SF` reference), Trench Excavation (Water, Sanitary/Storm, Hydro/Gas, General `CY` + `LF`), Backfill & Site Granular/Fill (Native Backfill, Imported Structural Fill, Granular 'A'/'B', 3/4" Clear Stone, Topsoil `CY`), Hardscape & Paving (Asphalt `SF`, Concrete `SF` + opt-in `CY`, Interlock Pavers `SF`, Gravel `CY` + informational `SF` reference, plus opt-in derived Sub-Base Granular `CY`), and Grading/Landscape (Sod/Seeded Lawn `SF`, Mulch/Planting Bed `SF`, plus opt-in derived Topsoil `CY`).
  - Enforced `UWS-DRF-02` section-depth units (`in`/`mm` for shallow thicknesses — Topsoil Strip, Concrete slab, Gravel depth, Sub-Base Granular, Landscape Topsoil; `ft`/`m` for deep earthworks — Bulk Excavation, Fill, Trench width/depth) stored in canonical feet internally with full Float64 precision and explicit `unquantified` states for missing inputs.
  - Built `UWS-GUI-14` / `UWS-GUI-15` `SiteToolbar.tsx` (`w-64`), docked `w-80` `SiteInspector.tsx` (`Construction | Geometry | Quantities`, collapsed-by-default `<details>` cards), and `src/components/site/siteCanvasAdapter.ts` + `siteCanvasRenderer.ts` reusing Stage 1 Shared 2D CAD Core (`src/components/cad/*`) with Layer 2 rigid `Select & Move` drag (`RigidDragMath.ts`), direct corner-vertex & trench-endpoint handle dragging (with `simplePolygon` / zero-length validation), `UTM-R1` Tape Measure snapping, Option A1 idle `Dimensions` HUD hygiene, and `UX-HIST-01` `'site'` history selection retention.
  - Cleanly migrated Area Excavation, Trench Excavation, and Backfill out of Foundation Option B (retaining Foundation Concrete, Under-Slab Granular Base, Perimeter Weeping-Tile Drainage, Waterproofing, Insulation, and `CAD-EDIT-R1` rigid drag untouched; legacy dev-era Foundation earthwork entities emit a non-fatal migration warning and zero earthwork rows to prevent double-counting).
  - Wired Site workspaces into `C.2` consolidated reporting (`projectTakeoffEngine.ts`), routed `site.excavation.topsoil_strip.sf` and `site.hardscape.gravel.sf` to `informationalRows`, preserved all 114 existing Retail-Sync CSV keys byte-for-byte while appending 23 purchasable Site variants (`137` total in `standardMaterialCatalog.ts`, zero `unmapped::`), preserved the protected 20-column TIG Estimating CSV Handoff Contract, and added `tests/site-measurements.test.ts` (19th mandatory CI Node suite) + `tests/browser/site-workspace.spec.ts`.

### Rigid `Select & Move` for Foundation & Roof, Roof `Edit vertex` Scoping & Idle `Dimensions` Cleanup (`CAD-EDIT-R1`, `PR #74`)

- **Rigid `Select & Move` for Foundation & Roof, Roof `Edit vertex` Scoping & Idle `Dimensions` Cleanup (`CAD-EDIT-R1`, [PR #74](https://github.com/homeextent/planarmto/pull/74), `staging` `2e5145e`, `feature/cad-edit-r1` @ `af97793` retained):**
  - Added shared rigid-drag snap math (`src/components/cad/RigidDragMath.ts`), atomic Foundation translation (`resolveFoundationMovingIds` / `translateFoundationEntities` in `src/engine/measurements/foundation/foundationGraphController.ts`), and atomic Roof translation & vertex-editability helpers (`isRoofVertexEditable` / `resolveRoofMovingIds` / `translateRoofEntities` in `src/engine/measurements/roofEditing.ts`).
  - Wired Layer 2 rigid `Select & Move` (`V`) drag for Foundation Option B and Roof `C.1S-B1` in `CadCanvas.tsx` mirroring `ELEV-R1-C` (`4px` threshold, hover/drag cursors, translucent ghost preview with ΔX/ΔY badge, vertex/edge/grid/Ortho/`Hold-S` snapping, `Escape` mid-drag cancellation, single Undo/Redo transaction, non-detachable Foundation attached children, full Roof `roofGroupId` assembly expansion including `derivation.exclusions` bounds, and contained solo `roofOpening` slide) while preserving `UWS-SEL-01` Layer 1 annotation and Layer 3 unlocked underlay drag priority.
  - Removed both native `window.alert()` calls from Roof `Edit vertex` (`roof_vertex`), routing feedback to the inline `roofDraftError` banner, scoping corner handles and edits to standalone manual polygons (manual `roofPlane`, manual `roofSurface`, `roofOpening`), and supporting direct clicks on eligible polygons without pre-selection.
  - Hid the idle bottom-right `Dimensions (ft/m)` form across Floor, Foundation, and Roof when neither `dimensionStart` nor `recent` is active, matching Elevation `ELEV-R1-C` HUD hygiene; updated `UWS-SEL-01` in `docs/universal-workspace-standard.md`.

### Takeoff CSV `ELEV-PHOTO-R1` Provenance & TIG Estimating Handoff Contract (`PR #73`)

- **Takeoff CSV `ELEV-PHOTO-R1` Provenance & TIG Estimating Handoff Contract ([PR #73](https://github.com/homeextent/planarmto/pull/73), `staging` `63a9456`, `feature/takeoff-csv-photo-provenance` @ `07e8e26` retained):** Adds `ELEV-PHOTO-R1` site photo underlay provenance metadata and Section 5 disclosures to `C.2` Takeoff CSV export (`src/utils/takeoffCsvExport.ts`) and documents the protected Downstream TIG Estimating Handoff Contract in `SYSTEM_BIBLE.md`.

---

## [2.18.0] - 2026-12-28 — Unified 2D CAD Core, Foundation Option B, Roof Floor-Style UI & Click-an-Edge Hip ↔ Gable Flip

### Production Release (`PR #71` & `PR #72`, Tag `v2.18.0`)

- **Released to Production `main`:** Version bump, changelog & 18th CI Node suite ([PR #71](https://github.com/homeextent/planarmto/pull/71), `staging` `5e553c053000d0a67d3d6b5567e8e45ad5bad449`, `release/v2.18.0` @ `66c256b` retained, pre-merge CI [Run `52337759211`](https://github.com/homeextent/planarmto/actions/runs/52337759211) & post-merge `staging` CI [Run `52338926798`](https://github.com/homeextent/planarmto/actions/runs/52338926798)) and production promotion ([PR #72](https://github.com/homeextent/planarmto/pull/72), `main` `6c24d011b1bcb26be24601628d59c7cc4657638b`, annotated tag `v2.18.0` `b61a279`, pre-merge CI [Run `52340038117`](https://github.com/homeextent/planarmto/actions/runs/52340038117), **18 Node suites = `539` Node + `73` Chromium = `612/612` + isolated WordPress integration**). SiteGround deployment (`Deploy Production Plugin`, [Run `52340768625`](https://github.com/homeextent/planarmto/actions/runs/52340768625)) succeeded, and owner confirmed live production verification passed on `https://theinnovativegroup.ca/planarmto/` (WordPress Admin Plugins verified at **PlanarMTO `2.18.0`**, December 28, 2026).

### Roof Option B & Click-an-Edge Hip ↔ Gable Flip (`PR #70`)

- **Deterministic Click-an-Edge Roof Flip Engine (`src/engine/measurements/roofEndFlip.ts`):** Added `inspectRoofEndFlip` and `flipRoofAssemblyEnd` supporting rectangular, square, half-hip, full-gable, and irregular orthogonal (`L`/`T`/`U`) roof assemblies. Reconciles planes, exterior/interior edges, inherited `physicalOverhang` depths, and v1/v2 derived soffit & thermal insulation footprints (`reconcileDerivedSurfacesForTopologyChange` in `src/engine/measurements/roofDerivation.ts`) in a single atomic transaction (`Ctrl+Z` undo), applying residential defaults on flipped gable rakes (`fascia`/`soffit: 'included'`, `gutter: 'excluded'`) while preserving overrides on unaffected edges.
- **Dual UX Entry Points & Takeoff Ergonomics:** Added sticky **`Flip Hip ↔ Gable`** canvas tool (`roof_flip_end`) with hover glow/pill in `RoofToolbar.tsx` and `CadCanvas.tsx`, plus inline **`Flip End to Gable` / `Flip End to Hip`** button in `RoofPerimeterCard.tsx`. Removed legacy 3D `"junction elevation not verified"` and optional `"Insulation area not quantified"` audit warnings in `src/engine/measurements/roofMeasurements.ts` (and scoped `"No classified edges measured"` / `"Soffit area not quantified"`), added 1-click **`Apply 16" Overhang & Soffit`** (`applyStandalonePlaneOverhang`) for standalone rectangular planes in `RoofSoffitCard.tsx`, formatted `roof.soffit.area` as **`Roof soffit area`** in `RoofQuantitiesPanel.tsx`, suppressed vertex-edit handles on derived `roofSurface` overlays, and added `tests/roof-end-flip.test.ts` (imported via `tests/roof-measurements.test.ts`). Merged into `staging` at `ef83724` (`847a353`, CI [Run `52332417433`](https://github.com/homeextent/planarmto/actions/runs/52332417433), 539 Node across 18 suites + 73 Chromium + isolated WordPress integration).

### Stage 3 Complete — Roof Workspace Floor-Style UI Overhaul (`PR #69`)

- **Wired Roof onto Stage 1 Shared 2D CAD Core & Direct-Commit Controllers (`PR #69`):** Added `src/components/roof/roofCanvasAdapter.ts` (bridging Roof drafting and Roof Tape Measure onto `src/components/cad/*` with synced `'ortho_locked'` HUD for orthogonal polygon hip assemblies) and `src/components/roof/roofDirectController.ts` with direct-commit residential assembly defaults (exterior eaves `fascia`/`gutter`/`soffit: 'included'`, interior/rake `'excluded'`, automatic `16"` derived horizontal soffit in one atomic Undo/Redo commit, thermal insulation left unspecified by default) and `surfaceBasis: 'horizontal'` (`pitchRise: 0`) defaults for manual roof surfaces.
- **Modular `UWS-GUI-15` Toolbar, Collapsed-by-Default Inspector & Live-Preview Polish:** Replaced legacy `RoofWorkspace.tsx`, `RoofAssemblyPitch.tsx`, `roofPolygonDraft.ts`, and `roofPolygonSession.ts` with `src/components/RoofToolbar.tsx` (inline `Direct Commit` Tool Options) and modular collapsed-by-default `src/components/roof/*` inspector cards (`RoofInspector`, `RoofOverviewCard`, `RoofPlanesCard`, `RoofPerimeterCard`, `RoofSoffitCard`, `RoofInsulationCard`, `RoofQuantitiesPanel`). Added prioritized hit-testing (`roofEdge` → `roofOpening` → manual `roofSurface` → `roofPlane` → derived `roofSurface`; `roof_opening` skips all `roofSurface` overlays), sticky `Classify edge`, inline standalone edge classification with adjacent-plane `ridge`/`hip`/`valley` detection & canvas hover highlighting, `Included`/`Excluded`-only UI dropdowns, and outward rotated edge/soffit/insulation labels. Preserved all protected `C.1S-B1` measurement, reporting, and Schema `v3` paths zero-diff; added `tests/roof-direct-controller.test.ts` (18 Node suites total). Merged into `staging` at `ef44d5f` (`7853594`, CI [Run `52216304397`](https://github.com/homeextent/planarmto/actions/runs/52216304397), 533 Node + 72 Chromium + isolated WordPress integration).

### Stage 2 Complete — Foundation Option B 2D Wall-Graph Engine, Modular Floor-Style UI, Wall Trace Justification & `C.2` Concrete Split (`PR #67` & `PR #68`)

- **Replaced Legacy `R5.12` Foundation Engine (`PR #67`):** Retired 17 legacy `R5.12` 3D orthogonal-prism collision and Preview/Apply UI files and replaced them with the Floor-style **Foundation Option B** 2D wall-graph engine (`src/engine/measurements/foundation/*`: `foundationWallGraph.ts`, `foundationCornerMath.ts`, `foundationGraphController.ts`) supporting arbitrary wall angles, L/T/X junctions, 3-wall additions, 1-click closed-loop interior slabs, per-wall attached strip footings (with step drops), waterproofing, vertical insulation, and perimeter drainage, mitered 2D wall corner polygons, and inside-corner / inside-wall-face snap nodes. Paired with the modular Floor-style `FoundationToolbar.tsx` (inline Tool Options) and collapsed-by-default `src/components/foundation/*` inspector cards. Merged into `staging` at `6db70c1` (`feature/foundation-2d-wall-graph` @ `b552fc1` retained).
- **Added Wall `Trace Justification` & Split Foundation Concrete in `C.2` (`PR #68`):** Exposed `Trace Justification` (`Exterior face` / `Centreline` / `Interior face`) in `FoundationToolbar.tsx` when `Draw foundation wall` (`W`) is active, added `offsetWallSegmentByReference` in `foundationGraphController.ts` with live rubber-band wall thickness band and justified centerline preview in `CadCanvas.tsx`, and split Foundation poured concrete in `src/engine/reporting/materialCatalogue.ts` and `src/engine/reporting/standardMaterialCatalog.ts` into three distinct canonical `Takeoff Report` (`C.2`) rows with deterministic retail pricing and zero `unmapped::` entries: **Foundation Footing Concrete** (`foundation.footing.strip.concrete` & `foundation.footing.pad.concrete`), **Foundation Wall Concrete** (`foundation.wall.concrete`), and **Foundation Slab Concrete** (`foundation.slab.concrete`). Merged into `staging` at `303abe1` (`190f41b`).

### Stage 1 Complete — Shared 2D Drafting Core (`PR #66`)

- **Added (`src/components/cad/*`):** Extracted the shared 2D CAD drafting core (`DraftingModifierController`, `DraftingSnapEngine`, `DraftSessionController`, `DimensionInputController`) unifying `Ortho 90°`, `Hold-S`, `OST` dual-ray intersections, and polygon closure across workspaces, with unit regression suite `tests/cad-drafting-core.test.ts` added as the 17th mandatory CI Node suite in `.github/workflows/validate.yml`. Merged into `staging` at `90fc929` (`feature/cad-shared-drafting-core` @ `e136e79` retained).
- **CI Qualification Alignment:** Added `tests/roof-direct-controller.test.ts` as the 18th mandatory CI Node suite in `.github/workflows/validate.yml` and updated `.agents/skills/validate-planarmto/SKILL.md`.

---

## [2.17.0] - 2026-12-15 — Unified Drawing Import, Elevation Site Photo Rectification, Quick-Start Onboarding & Floor HUD HVAC Layer

### Production Release (`PR #64` & `PR #65`, Tag `v2.17.0`)

- **Released to Production `main`:** Version bump & governing docs ([PR #64](https://github.com/homeextent/planarmto/pull/64), `staging` `57395c7`, `release/v2.17.0` @ `e7f3a68` retained, pre-merge CI [Run `49625566398`](https://github.com/homeextent/planarmto/actions/runs/49625566398) & post-merge `staging` CI [Run `49628733887`](https://github.com/homeextent/planarmto/actions/runs/49628733887)) and production promotion ([PR #65](https://github.com/homeextent/planarmto/pull/65), `main` `600f2ef02c748e04ef702a0de7daf87a006229e6`, tag `v2.17.0`, pre-merge CI [Run `49628837479`](https://github.com/homeextent/planarmto/actions/runs/49628837479), **16 Node suites = `664` Node + `204` Chromium = `868/868` + isolated WordPress integration**). SiteGround deployment (`Deploy Production Plugin`, [Run `49630519008`](https://github.com/homeextent/planarmto/actions/runs/49630519008)) succeeded, and owner confirmed live smoke tests passed on `https://theinnovativegroup.ca/planarmto/` (December 15, 2026).

### Floor HUD `HVAC & Mechanical` Layer Visibility & Hit-Test Isolation (`PR #63`)

- **Added (Floor HUD Layer Filter):** Added `'hvac_mechanical'` (`HVAC & Mechanical`) to `FloorLayerVisibility` (`src/types.ts`) and the Floor HUD layer visibility toolbar in `src/components/CadCanvas.tsx`, isolating `hvac_*` stamps from `framing_finishes` and guarding single-click `hitStamp` selection with `isStampVisibleInLayer` so hidden trade stamps cannot be accidentally selected.
- **Evidence:** [PR #63](https://github.com/homeextent/planarmto/pull/63) merged into `staging` at `409ab7cbd34ab4b8648291d832e03bf2dee7dc68` (`feature/floor-hud-hvac-layer` @ `4261979` retained; pre-merge [CI `49618981840`](https://github.com/homeextent/planarmto/actions/runs/49618981840) & post-merge `staging` [CI `49620833540`](https://github.com/homeextent/planarmto/actions/runs/49620833540); **16 Node suites = `664` Node + `204` Chromium = `868/868` + isolated WordPress integration**).

### Start Project Quick-Start Card, Starter Auto-Pruning & 3-Zone Header Realignment (`START-UX-R1`, `PR #62`)

- **Added (Quick-Start & Starter Workspace Lifecycle):** Added pristine starter workspace detection (`isUntouchedStarterWorkspace`), atomic starter replacement (`replaceUntouchedStarterWorkspace`), and batch-import starter auto-pruning (`pruneUntouchedStarter`) in `src/engine/workspaceController.ts` (eliminating false Floor + Elevation authority prompts on Elevation-only imports while preserving Schema `v3` `workspaces.length >= 1`), plus the centered non-blocking `Step 1 · Start Your Takeoff` card (`src/components/StartProjectCard.tsx`) with modal-cancel auto-restore.
- **Improved (Header & Terminology):** Realigned `src/components/HeaderBar.tsx` into 3 balanced zones with zero overflow at `1280×720` and aligned visible labels to `Import Drawing / Photo` and `Underlay Options` while preserving protected `title` attributes.
- **Evidence:** [PR #62](https://github.com/homeextent/planarmto/pull/62) merged into `staging` at `b6aaaf4d2827110be6092d09fa8ac2623757dea4` (`feature/start-project-and-header-ux` @ `b33a3e9` retained; pre-merge [CI `49561409947`](https://github.com/homeextent/planarmto/actions/runs/49561409947) & post-merge `staging` [CI `49564878541`](https://github.com/homeextent/planarmto/actions/runs/49564878541); `664` Node + `203` Chromium = `867/867` + isolated WordPress integration).

### Exterior Elevation Site Photo Import & 4-Point Perspective Rectification (`ELEV-PHOTO-R1-A` & `ELEV-PHOTO-R1-B`, `PR #60` & `PR #61`)

- **Added (Homography Engine & Photo Importer — `R1-A`):** Added zero-dependency 3×3 projective homography (`src/engine/imagePerspectiveTransform.ts`), adaptive storage-budget photo importer (`src/utils/photoUnderlayImporter.ts`, `JPG`/`PNG`/`WebP` with actionable `HEIC` guidance), additive Schema `v3` `UnderlayImage.photoSource` provenance and `'photo_rectification'` calibration validation, and `tests/elevation-photo-import.test.ts` (16th Node suite in `.github/workflows/validate.yml`).
- **Added (Rectification Modal, Elevation Import & Disclosures — `R1-B`):** Added `PhotoPerspectiveRectifyModal.tsx` (`168×168` stage-relative 3× loupe, `1×`/`2×`/`3×` zoom/pan, `ft/in` & `m/mm` + feet-inches reference Width × Height, optional crop, `Skip Deskew` bypass), Elevation-only batch & single-photo import, `UWS-PRJ-08` Tape Measure scale verification gating, Inspector and `C.2` Takeoff Report (screen, print, native vector `jsPDF`) Site Photo plane-accuracy disclosures, and `tests/browser/elevation-photo-import.spec.ts`.
- **Evidence:** [PR #60](https://github.com/homeextent/planarmto/pull/60) (`staging` `fc26dfdb557cd132a7b5521c01ddc84b55532c7b`, `feature/elev-photo-r1-a` @ `a2fa293` retained, CI `49419017095` / `49420967146`, `857/857`) & [PR #61](https://github.com/homeextent/planarmto/pull/61) (`staging` `17afa7d01880fc1e23395b91a4133a801c0fbb5e`, `feature/elev-photo-r1-b` @ `f7ada08` retained, pre-merge [CI `49441878275`](https://github.com/homeextent/planarmto/actions/runs/49441878275) & post-merge `staging` [CI `49443296327`](https://github.com/homeextent/planarmto/actions/runs/49443296327), `661` Node + `199` Chromium = `860/860` + isolated WordPress integration).

### Unified Vertical Row-Per-Sheet Drawing Import Redesign (`IMPORT-UX-R1`, `PR #59`)

- **Improved (Drawing Import UX):** Redesigned `ProjectDrawingImportModal.tsx` into a vertical row-per-sheet layout with click-to-enlarge lightbox thumbnails, 2-part dependent `Workspace type` → `Workspace name` selector with smart auto-defaults & `Skip page`, compact residential scale dropdown preserving all 26 presets, duplicate-workspace protection, and an extensible `pdf_page | photo` row contract with zero Schema `v3` or formula changes.
- **Evidence:** [PR #59](https://github.com/homeextent/planarmto/pull/59) merged into `staging` at `2f2e86f97c5b87bfbdb05ff69c9d5d85131aa942` (`feature/import-ux-r1` @ `2ae0430` retained; pre-merge [CI `49382860118`](https://github.com/homeextent/planarmto/actions/runs/49382860118) & post-merge `staging` [CI `49397878395`](https://github.com/homeextent/planarmto/actions/runs/49397878395); `652` Node + `196` Chromium = `848/848` + isolated WordPress integration).

### Exterior Envelope Authority UX Simplification (`PR #58`)

- **Improved (Authority Reconciliation):** Removed legacy `elevationCoverage` gating so `UWS-PRJ-08` Tape Measure scale verification is the sole underlay eligibility gate, slimmed the reconciliation engine, and added 1-click recommended Floor/Elevation split controls.
- **Evidence:** [PR #58](https://github.com/homeextent/planarmto/pull/58) merged into `staging` at `68b0683c73fae04c92e1d1d9b89b63b992083c05` (`refactor/simplify-exterior-envelope-authority` @ `a9c16bb` retained).

---

## [2.16.3] - 2026-12-13 — Canonical Retail Pricing Resolution & Updated Default Feed URL

### 2-Tier Canonical Retail Pricing Resolution & Default Retail Feed Update (`PR #55`)

- **Fixed (Pricing Resolution):** Added deterministic 2-tier canonical pricing resolution (`resolveStandardCatalogueVariantForRow` in `src/engine/reporting/standardMaterialCatalog.ts` + Tier 1 / Tier 2 lookup in `src/engine/reporting/materialPricing.ts`) so drafted Floor `C.1E`, Roof, Foundation, and Exterior Elevation rows with parameterized `specification` strings automatically inherit their matching 114-row `STANDARD_MATERIAL_CATALOGUE_VARIANTS` rate (strictly `pricingBasisUnit`-guarded) while Tier 1 exact `row.materialVariantKey` overrides always win. Zero changes to the 114-row CSV keys or `planarmto-retail-takeoff`.
- **Improved (Catalogue UI):** Updated `MaterialCatalogueModal.tsx` so drafted project rows inheriting a canonical rate display that rate and supplier cleanly with a `standard rate` badge instead of appearing blank/unpriced in **Show Project Items Only**; editing a project row writes a Tier 1 `project override` without mutating the standard entry.
- **Updated (Default Retail Feed URL):** Updated `PLANARMTO_DEFAULT_RETAIL_FEED_URL` in `planar-mto.php` to the latest published 9-column Ontario Google Sheets `CSV_EXPORT` URL (`gid=1378142829`).
- **Tests & Acceptance:** Added 4-wall Floor `C.1E` box end-to-end pricing test (`15/15` priced automatically, Tier 1 override precedence, unit-mismatch blocking) and cross-workspace resolution test in `tests/material-catalogue-pricing.test.ts` (`652` Node + `196` Chromium = `848/848` + isolated WordPress integration). Owner staging preview test passed (`Complete (15/15 priced)` at `$24,717.78`).
- **Evidence:** [PR #55](https://github.com/homeextent/planarmto/pull/55) merged into `staging` at `6def06682131975a352b103a3753c540dacc3a7f` (`feature/canonical-pricing-resolution` @ `abed551` retained; pre-merge [CI `49154844793`](https://github.com/homeextent/planarmto/actions/runs/49154844793) & post-merge `staging` [CI `49163411700`](https://github.com/homeextent/planarmto/actions/runs/49163411700)).

---

## [2.16.2] - 2026-12-13 — `Sync Retail Prices` (`RETAIL-SYNC-R1`)

### `Sync Retail Prices` Allowlisted WP Proxy & Manual-Override Protection (`PR #52`)

- **Added (WordPress Proxy & Admin Setting):** Added `planarmto_retail_feed_url` (`wp_options`, defaulting to the verified 9-column Ontario Google Sheets `CSV_EXPORT` URL; editable/clearable in **WordPress Admin → PlanarMTO**), strict SSRF allowlisting (`https://docs.google.com/spreadsheets/d/e/...output=csv`), server-side REST proxy `GET /wp-json/planarmto/v1/retail-feed` (logged-in WP users & Beta Passcode guest cookie holders; `wp_safe_remote_get`, 15 s timeout, 2 MB cap, non-HTML & `Material Variant Key` validation), and boolean `retailFeedConfigured` in `window.planarMTOConfig` (never exposing the raw feed URL).
- **Added (Manual-Override Protection & Sync UI):** Added `preserveManualOverrides` to `previewMaterialCatalogueCsvImport()` (`preserved_manual_override` disposition + badge), `src/utils/retailFeedSync.ts`, and **`Sync Retail Prices`** button in `MaterialCatalogueModal.tsx` opening the pre-apply Diff Review panel with **`[✓] Preserve my manual overrides`** checked by default and reactive when toggled.
- **Added (Documentation & Tests):** Added `docs/RETAIL_PRICE_SYNC_GUIDE.md` runbook, 2 Node unit tests in `tests/material-catalogue-pricing.test.ts` (`preserveManualOverrides` + 114-row Ontario sample CSV), and a Playwright Chromium test in `tests/browser/takeoff-reporting.spec.ts` (`15` Node suites = `650` Node + `196` Chromium = `846/846` + isolated WordPress integration).
- **Evidence:** [PR #52](https://github.com/homeextent/planarmto/pull/52) merged into `staging` at `d79345ee8736d3e4fd12dd2cf5905e64c2cf8ce0` (`feature/retail-sync-r1` @ `5cc7ba9` retained; pre-merge [CI `49137355471`](https://github.com/homeextent/planarmto/actions/runs/49137355471) & post-merge `staging` [CI `49138543123`](https://github.com/homeextent/planarmto/actions/runs/49138543123)). Zero changes to Schema `v3`, Foundation `R5.12`, Roof `C.1S-B1`, Floor `C.1E`, `materialPricing.ts`, `rates.ts`, or `estimator.ts`.

---

## [2.16.1] - 2026-12-11 — C.2C Material Catalogue Seed Alignment

### Production Release (`PR #50` & `PR #51`, Tag `v2.16.1`)

- **Released to Production `main`:** Version bump ([PR #50](https://github.com/homeextent/planarmto/pull/50), `staging` `994611f792594d051dbc7f55f20d067a109b7a09`, `release/v2.16.1` @ `a48881d` retained, pre-merge CI [Run `48790932452`](https://github.com/homeextent/planarmto/actions/runs/48790932452) & post-merge `staging` CI [Run `48857630157`](https://github.com/homeextent/planarmto/actions/runs/48857630157)) and production promotion ([PR #51](https://github.com/homeextent/planarmto/pull/51), `main` `437f79cf3f8ec447adcfe4141bfc9db189673da2`, tag `v2.16.1`, pre-merge CI [Run `48857669672`](https://github.com/homeextent/planarmto/actions/runs/48857669672), 15 Node suites = `648` Node + `195` Chromium = `843/843` + isolated WordPress integration). SiteGround deployment (`Deploy Production Plugin`, [Run `48863939483`](https://github.com/homeextent/planarmto/actions/runs/48863939483)) succeeded, and owner verified the live 114-row Material Catalogue CSV export on `https://theinnovativegroup.ca/planarmto/` (December 13, 2026).

### C.2C Material Catalogue Seed Alignment (`PR #49`)

- **Fixed:** `R-14 Interior Sound Attenuation Batts` pre-seed now uses the emitted Floor code `floor.wall.insulation.acoustic.sf` and resolves to canonical `insulation.interior_acoustic` under `Insulation & Thermal` (previously fell through to `unmapped::` under `Site & Manual`). The Floor insulation catalogue rule also defensively accepts `.acoustic_insulation.` codes.
- **Changed:** Pre-seeded Standard Material Catalogue expanded from 95 to 114 variants with zero `unmapped::` / `Site & Manual` rows, adding emitted Floor `C.1E` variants: closed-cell spray foam (wall R-22, floor R-31), `Brickmold + Subsill`, `Bifold Single` / `Bifold Double` closet doors (replacing the single bifold seed), `Cased Opening (Trim & Jamb)`, 100A/400A main panels, 60A/100A/125A subpanels, 3-way switch, exterior coach light, soffit/eaves light, ceiling fan, spot exhaust fan, range hood vent, and 40-gal / 50-gal / hybrid heat pump water heaters.
- **Preserved:** `Stair Risers` (`EA`) and the roof covering variant key (`::SF`, `SQ` pricing unit); no measurement engine, schema `v3`, `rates.ts` or `estimator.ts` changes.
- **Tests:** Added catalogue alignment regression and a full 114-row Material CSV export → import round-trip (0 unit mismatches, 0 skipped) in `tests/project-settings-and-catalog.test.ts`.
- **Evidence:** Merged into `staging` December 10, 2026 at `de1f2750a6a75a9d85dab9b28d2ea4e1ef066b0b`; pre-merge [CI #48630708662](https://github.com/homeextent/planarmto/actions/runs/48630708662) / job `149453565993` and post-merge [CI #48633806638](https://github.com/homeextent/planarmto/actions/runs/48633806638) / job `149464567869` passed 648 Node + 195 Chromium = 843/843 + isolated WordPress integration. `feature/c2c-catalogue-seed-alignment` @ `922c1b1` retained.

---

## [2.16.0] - 2026-12-08 — Increments B and C.1A–C.1E + UTM-R1 + PDF-ASSIGN-R1 + RIM-ENV-R1 + GABLE-ENV-R1 + Floor/Gable Polish (#30–#32) + ELEV-R1-A–C + EXT-AUTH-R1-A + UX-POLISH-R1 + C.2A–C.2C + QA Batch 1–2 (#41–#42) + UWS-GUI-15 + UWS-ANN-01 + UWS-SEL-01 + Workspace Bar Polish

### Production Release (`PR #47` & `PR #48`, Tag `v2.16.0`)

- **Released to Production `main`:** Version bump ([PR #47](https://github.com/homeextent/planarmto/pull/47), `staging` `11cfa3d9f0f479fc8504fe760cfc0c0633afc633`, pre-merge CI [Run `48193222609`](https://github.com/homeextent/planarmto/actions/runs/48193222609) & post-merge `staging` CI [Run `48204096231`](https://github.com/homeextent/planarmto/actions/runs/48204096231)) and production promotion ([PR #48](https://github.com/homeextent/planarmto/pull/48), `main` `a958ef6c8da41d195801584fd8e2106fe54ded9e`, tag `v2.16.0`, pre-merge CI [Run `48204198523`](https://github.com/homeextent/planarmto/actions/runs/48204198523), 15 Node suites = `647` Node + `195` Chromium = `842/842` + isolated WordPress integration). SiteGround deployment (`Deploy Production Plugin`, [Run `48205565892`](https://github.com/homeextent/planarmto/actions/runs/48205565892), job `147968477893`) succeeded in 35s with Dynamic Cache flush, and owner confirmed live smoke tests passed on `https://theinnovativegroup.ca/planarmto/`.

### Workspace Bar Polish & Pre-`v2.16.0` Banner Cleanup (`PR #46`)

- **Integrated on `staging` (`PR #46`):** Merged into `staging` on December 8, 2026 at `ab132a80b022b0bf90b609d859c7bb7d37c6f09f` (feature branch `feature/uws-workspace-bar-polish` @ `11f36d5d9752f6ed5f8f4256486c21435f326e72` retained). Pre-merge CI ([run `48187256831`](https://github.com/homeextent/planarmto/actions/runs/48187256831), job `147905503168`) and post-merge `staging` CI ([run `48188779626`](https://github.com/homeextent/planarmto/actions/runs/48188779626), job `147910797734`) passed all stages including 15 Node suites (`647` Node tests), `195` Chromium Playwright tests (`842` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Workspace Bar & Banner Cleanup (`WorkspaceBar.tsx`, `App.tsx`, `tests/browser/workspace-bar.spec.ts`):** Reformatted workspace tabs to `Type: Name` (`Floor: Level 1`, `Roof: ...`, `Foundation: ...`, `Elevation: ...`), grouped `Move left/right`, `Rename`, and `Delete` into a right-aligned bordered action cluster with Lucide icons, replaced the inline add form with a centered backdrop-blurred `Add Workspace` modal dialog (`Escape` close, auto-focus), and removed the obsolete pre-`C.2` amber preview banner in `App.tsx` while preserving `canReportProjectEstimate === false` and all legacy guards untouched.

### UWS-SEL-01 — Universal 3-Layer `Select & Move` & `V`/`T` Shortcuts (`PR #45`)

- **Integrated on `staging` (`PR #45`):** Merged into `staging` on December 8, 2026 at `89a9bbaef9759763b60d61f11b10c86fab9911f2` (feature branch `feature/uws-sel-01-select-move` @ `0dbe26a641fd6f79e44d3ab096cc81956fe530e0` retained). Pre-merge CI ([run `48176832983`](https://github.com/homeextent/planarmto/actions/runs/48176832983), job `147868997845`) and post-merge `staging` CI ([run `48178563332`](https://github.com/homeextent/planarmto/actions/runs/48178563332), job `147875052192`) passed all stages including 15 Node suites (`647` Node tests), `194` Chromium Playwright tests (`841` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **3-Layer Universal `Select & Move` & Shared Pill Geometry (`src/engine/annotationGeometry.ts`, `src/components/CadCanvas.tsx`, `RoofWorkspace.tsx`, `FoundationWorkspace.tsx`, `docs/universal-workspace-standard.md`):** Extracted shared pure `280px` multiline pill layout and rotated hit-test geometry; established Layer 1 top-priority annotation select/drag (even over domain geometry or active Foundation drafts), unaltered Layer 2 workspace geometry (Floor/Elevation movable, Roof/Foundation precision-locked), Layer 3 unlocked Blueprint Underlay drag across all four workspaces, universal `Select & Move` (`[V]`) and `Text Label / Note` (`[T]`) labels/shortcuts, `UWS-SEL-01` documentation, and `tests/browser/select-move.spec.ts`.

### UWS-ANN-01 — Universal Text Label / Note Tool & Properties Popover (`PR #44`)

- **Integrated on `staging` (`PR #44`):** Merged into `staging` on December 8, 2026 at `9b2e64a123256309bfe29754f0ac5d696c14a1bd` (feature branch `feature/uws-ann-01-text-label` @ `d14e049add4daa33723e7bb8cf7d36792b1ced8c` retained). Pre-merge CI ([run `48166389204`](https://github.com/homeextent/planarmto/actions/runs/48166389204), job `147832304326`) and post-merge `staging` CI ([run `48168605724`](https://github.com/homeextent/planarmto/actions/runs/48168605724), job `147840153785`) passed all stages including 15 Node suites (`647` Node tests), `191` Chromium Playwright tests (`838` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Universal Annotation Popover & Multiline Wrapping (`AnnotationPropertiesPopover.tsx`, `App.tsx`, `FloorInspector.tsx`, `ElevationInspector.tsx`, `InspectorPanel.tsx`, `CadCanvas.tsx`, `docs/universal-workspace-standard.md`):** Extracted the floating `Text Annotation Properties` popover (`45°` rotation, 5 font-size presets, 6 accent colors, multiline `Note Text`, delete) and mounted it universally across Floor, Elevation, Roof, and Foundation; removed duplicate `Plan Note` (Floor) and `Drawing Note` (Elevation) cards; added `280px` max-width word wrapping alongside explicit `\n` breaks on canvas annotation pills; codified `UWS-ANN-01` and added `tests/browser/text-annotations.spec.ts`.

### UWS-GUI-15 — Platform-Wide Left Canvas Tool Palette Symmetry (`PR #43`)

- **Integrated on `staging` (`PR #43`):** Merged into `staging` on December 8, 2026 at `7f755da13d7b05621e58d4b914b31015863da6ee` (feature branch `feature/uws-palette-symmetry` @ `19ed6a76a298b1da45edee84501e97e0b26e7077` retained). Pre-merge CI ([run `48154193843`](https://github.com/homeextent/planarmto/actions/runs/48154193843), job `147789036753`) and post-merge `staging` CI ([run `48156415517`](https://github.com/homeextent/planarmto/actions/runs/48156415517), job `147796895397`) passed all stages including 15 Node suites (`647` Node tests), `190` Chromium Playwright tests (`837` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Universal Left Palette Standard (`docs/universal-workspace-standard.md`, `src/components/paletteStyles.ts`, `RoofWorkspace.tsx`, `FoundationWorkspace.tsx`, `Toolbar.tsx`, `ElevationToolbar.tsx`):** Codified `UWS-GUI-15` and aligned Roof (`Roof Tool Palette`) and Foundation (`Foundation Tool Palette`) to the shared `w-64` left rail with `DRAFTING & GEOMETRY` first, `Annotation` renamed to `Text Label / Note` in Group 1 utilities, and separate collapsed `ROOF COMPONENTS` / `FOUNDATION COMPONENTS` and specialist groups, with zero changes to measurement engines, inspectors, or Schema `v3`. Added `tests/browser/palette-symmetry.spec.ts`.

### Pre-Production QA Batch 2 — Siding Profiles, Window Styles & Balanced PDF Storage Target (`PR #42`)

- **Integrated on `staging` (`PR #42`):** Merged into `staging` on December 8, 2026 at `10e436d87e030e0f7d64febc99903a9aae8c6ce5` (feature branch `feature/qa-batch2-materials-and-pdf-budget` @ `525fd242f2e39262682dcd5234a43f37ace3c701` retained).
- **Materials & PDF Storage Budget (`types.ts`, `exteriorEnvelope.ts`, `openingMeasurements.ts`, `elevationModel.ts`, `standardMaterialCatalog.ts`, `pdfScaleCalibration.ts`, `ProjectDrawingImportModal.tsx`, `pdfUnderlayImporter.ts`):** Split vinyl siding into distinct `Vinyl Siding (Horizontal)` vs. `Vinyl Siding (Board & Batten)` options across Floor, Elevation, and the pre-seeded Master Material Catalogue; added `Single-Hung`, `Double-Hung`, and `Awning` window styles with deterministic schedule/catalogue parity; and added a `Balanced` PDF storage target budget in multi-page drawing import with unit, catalogue, and Chromium E2E coverage.

### Pre-Production QA Batch 1 — Aperture Drag Alignment, Non-Shifting Storage Warning & Clearable Opening Inputs (`PR #41`)

- **Integrated on `staging` (`PR #41`):** Merged into `staging` on December 8, 2026 at `040601e036992954a45db41fb30316c80e4b4e18` (feature branch `fix/qa-batch1-aperture-drag-viewport-inputs` @ `8532c615a8dffdeb7a22eeaa1d56535f82707937` retained).
- **Floor Drafting & UI Ergonomics (`CadCanvas.tsx`, `cadMath.ts`, `App.tsx`, `FloorOpeningCard.tsx`):** Fixed Floor aperture drag alignment along host walls, converted the `storageWarning` banner to a non-shifting overlay so canvas coordinates stay stable, made Floor opening width/height numeric inputs cleanly clearable while typing, and added Floor unit and Chromium E2E regression tests.

### C.2C — Pre-Seeded Master Material Catalogue, 3-Tab Project Settings & Branding, Quick Reference & Native Vector PDF Export (`PR #40`)

- **Integrated on `staging` (`PR #40`):** Merged into `staging` on December 7, 2026 at `bd04a8338045b50a70a9192797aece45d405bf7d` (feature branch `feature/c2c-catalogue-and-settings` @ `1fe03441a2327adf39d467671b110cb42c5b069c` retained; owner practical acceptance `PA-C2C-01`–`PA-C2C-05` passed). Pre-merge CI ([run `47941008282`](https://github.com/homeextent/planarmto/actions/runs/47941008282), job `147054205685`) and post-merge `staging` CI ([run `47945387601`](https://github.com/homeextent/planarmto/actions/runs/47945387601), job `147069410527`) passed all stages including 15 Node suites (`639` Node tests), `187` Chromium Playwright tests (`826` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Pre-Seeded Master Material Catalogue (`standardMaterialCatalog.ts`, `masterCatalogueStorage.ts`, `MaterialCatalogueModal.tsx`):** Pre-seeded the canonical Master Material Catalogue with standard PlanarMTO variants across Floor, Roof, Foundation, and Elevation grouped under their real **Trade Packages** (eliminating generic ungrouped buckets), with optional auto-seeding / 1-click `Sync from Master` on brand-new projects while strictly preserving snapshot isolation on existing saved projects.
- **Redesigned 3-Tab `Project Settings & Branding` & `Quick Reference & Shortcuts` (`ProjectSettingsModal.tsx`, `HelpModal.tsx`, `HeaderBar.tsx`, `App.tsx`):** Replaced legacy 5-tab `GlobalProjectSettingsModal` in active UI with a Floor-aligned 3-tab modal (`Project Info & Company Branding`, `Drafting & Engine Defaults`, `Takeoff Purchasing Defaults`), kept `Material Catalogue & Pricing` in its dedicated modal (removing the duplicate top-header icon), and replaced obsolete `HelpModal` copy with an accurate multi-workspace **PlanarMTO Quick Reference & Shortcuts** guide.
- **Native Vector `jsPDF` Export & `@media print` Polish (`takeoffPdfExport.ts`, `TakeoffPrintDocument.tsx`, `TakeoffReportView.tsx`):** Replaced `html2canvas` rasterization in `takeoffPdfExport.ts` with crisp native vector `jsPDF` generation (resolving Tailwind v4 `oklch(...)` failures on `Download PDF`), hid preview toolbars/report chrome under `@media print`, deduplicated Provenance workspace names, widened the unpriced `STATUS` column, and added `tests/project-settings-and-catalog.test.ts` as the 15th Node suite in `.github/workflows/validate.yml`.

### C.2B — Independent Material Catalogue & Optional Pricing, Canonical CSV Exchange & Trade/Row-Scoped Exports (`PR #39`)

- **Integrated on `staging` (`PR #39`):** Merged into `staging` on December 7, 2026 at `ca399c00001af407c4804d350aea625cbc0d5890` (feature branch `feature/c2b-material-catalogue-pricing` @ `a71772c079241833a32890b64805b7d8f1c401a5` retained; owner practical acceptance `PA-C2B-01`–`PA-C2B-07` passed). Pre-merge CI ([run `47884069861`](https://github.com/homeextent/planarmto/actions/runs/47884069861), job `146856278923`) and post-merge `staging` CI ([run `47890588576`](https://github.com/homeextent/planarmto/actions/runs/47890588576), job `146879432762`) passed all stages including 14 Node suites (`636` Node tests), `186` Chromium Playwright tests (`822` CI tests total), and isolated WordPress integration.
- **Independent Material Pricing, Master/Project Snapshot Isolation & Offline CSV Exchange (`materialPricing.ts`, `masterCatalogueStorage.ts`, `materialCsvExchange.ts`, `MaterialCatalogueModal.tsx`, `MaterialCsvReviewPanel.tsx`):** Added independent optional material-only pricing keyed by composite `materialVariantKey` (preserving legacy `settings.costRates`, `rates.ts`, `estimator.ts`, and `canReportProjectEstimate === false`), project-snapshot isolation from Master updates, missing-rate `Unpriced` disclosures (never silently `$0.00`), and reviewed offline canonical Material CSV import/export (deferring external supplier sync / HD Price Scraper adaptation post-`C.2`).
- **Fixed-Column Alignment, Ceiling Drywall Split & Row-Scoped Exports (`TakeoffReportTable.tsx`, `takeoffCsvExport.ts`, `TakeoffPrintDocument.tsx`, `purchasingConversion.ts`):** Switched trade tables to `table-fixed` with shared `<colgroup>` column rails, split **Ceiling Drywall Sheet Size** (`4'×10'` / 40 SF default) independently from **Wall Drywall Sheet Size** (`4'×8'` / 32 SF default), added transient per-trade and per-row export selection checkboxes with `Filtered Selection (X of Y items)` CSV/PDF disclosures, and added `tests/material-catalogue-pricing.test.ts` as the 14th Node suite in `.github/workflows/validate.yml`.

### C.2A — Consolidated Project Takeoff Engine, Trade Packages, 4-Stage Purchasing Conversions & Sourced Manual Items (`PR #38`)

- **Integrated on `staging` (`PR #38`):** Merged into `staging` on December 7, 2026 at `50a1cc5a7e93e2eeae6d72590de091c5fc720028` (feature branch `feature/c2a-takeoff-reporting` @ `ec991dd7db5bbd5648ad4109665dd00d65b8f41c` retained; owner practical acceptance `PA-C2-01`–`PA-C2-06` passed). Pre-merge CI ([run `47868188215`](https://github.com/homeextent/planarmto/actions/runs/47868188215), job `146800127605`) and post-merge `staging` CI ([run `47870722197`](https://github.com/homeextent/planarmto/actions/runs/47870722197), job `146809113618`) passed all stages including 13 Node suites (`631` Node tests), `185` Chromium Playwright tests (`816` CI tests total), and isolated WordPress integration.
- **Consolidated Multi-Workspace Takeoff Engine & Top-Bar `Takeoff Report` Mode (`projectTakeoffEngine.ts`, `purchasingConversion.ts`, `tradePackages.ts`, `TakeoffReportView.tsx`, `TakeoffReportTable.tsx`, `HeaderBar.tsx`):** Added additive Schema `v3` `ProjectDocument.takeoffReporting` *(erratum: previously written as `takeoffReport`)* (`purchasingRules`, `manualItems`, `materialCatalogue`, `pricingDisplay`), consolidated Floor (`C.1E`), Roof (`C.1S-B1`), Foundation (`R5.12`), Exterior Elevation (`ELEV-R1`), and `EXT-AUTH-R1-A` authoritative exterior envelope outputs into contractor Trade Packages with a transparent 4-stage pipeline (`1. Net Measured` → `2. Waste %` with per-trade & per-row overrides → `3. Adjusted Qty` → `4. Final Purchase` including 16' plate stock snapping and commercial sheet/bundle/roll/gallon conversions), routed non-additive equivalents (`window.area.sf`, `joists.lf`, spray foam `BF`) out of purchasable totals to prevent double-pricing, added sourced manual items & workspace/trade scope filters, and added `tests/project-takeoff-reporting.test.ts` (13th Node suite) and `tests/browser/takeoff-reporting.spec.ts` to `.github/workflows/validate.yml`.

### UX-POLISH-R1 — Drafting & Drawing-Import UX Polish (`PR #37`)

- **Integrated on `staging` (`PR #37`):** Merged into `staging` on December 6, 2026 at `fd5ae9e8f68137be722828c4c1c64de62c04fe04` (feature branch `fix/elevation-rect-and-import-ux` @ `ff07e15705558230e8c5db701fa96a2256efc08c` retained). Pre-merge CI ([run `47735735030`](https://github.com/homeextent/planarmto/actions/runs/47735735030), job `146355236067`) and post-merge `staging` CI ([run `47736822817`](https://github.com/homeextent/planarmto/actions/runs/47736822817), job `146358690653`) passed all stages including 12 Node suites (`624` Node tests), `184` Chromium Playwright tests (`808` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Drafting, Import & Calibration Ergonomics (`elevationCanvasHelpers.ts`, `ProjectDrawingImportModal.tsx`, `App.tsx`, `HeaderBar.tsx`, `CadCanvas.tsx`, `docs/universal-workspace-standard.md`):** Enabled free-form opposite-corner Elevation rectangles without diagonal `Ortho`/`snapAngle` locking, defaulted newly imported blueprints to locked (`isLocked: true`) across all import entry points, scoped the PDF-import Exterior Envelope Authority card to batches targeting Floor/Elevation (or unconfigured projects), auto-opened Underlay Scale Calibration Review on Point 2 during `UTM-R1` scale verification while keeping normal Tape Measure (`M`) non-blocking, and codified `UWS-DRF-07`, `UWS-PRJ-07`, and `UWS-PRJ-11` without altering Schema `v3` or measurement formulas.

### EXT-AUTH-R1-A — Cross-Workspace Exterior Envelope Measurement Authority (`PR #36`)

- **Integrated on `staging` (`PR #36`):** Merged into `staging` on December 6, 2026 at `54fc8534ff7c19d2f149814e897ad2565878c322` (feature branch `feature/ext-auth-r1-a` @ `711cd131ee2f4c6d738f725d8daa8891637f0688` retained; owner practical acceptance PA-01–PA-05 passed). Pre-merge CI ([run `47729658762`](https://github.com/homeextent/planarmto/actions/runs/47729658762), job `146335867782`) and post-merge `staging` CI ([run `47730866685`](https://github.com/homeextent/planarmto/actions/runs/47730866685), job `146339678221`) passed all stages including 12 Node suites (`623` Node tests), `184` Chromium Playwright tests (`807` CI tests total), and isolated WordPress integration.
- **Completed Scope (`EXT-AUTH-R1-A`):** Integrated additive Schema `v3` `ProjectDocument.exteriorEnvelopeAuthority`, split policy model and pure reconciliation engine (`src/engine/models/exteriorEnvelopeAuthority.ts`, `src/engine/measurements/exteriorEnvelopeAuthority.ts`), conditional PDF-import authority setup, `Automatic` vs. `Confirmed` origin, workspace-family aggregation, distinct `measuredSubtotal` vs. `authoritativeTotal`, `UWS-PRJ-08` scale-verification gating, Elevation coverage invalidation, conservative integrated-WRB specification conflict detection, strict `openingTrim` vs. Elevation-exclusive linear routing, and synchronized Floor/Elevation authority UI.
- **Explicit Deferral of `EXT-AUTH-R1-B` (Owner Decision):** `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation) was **explicitly deferred by owner decision** and is **not completed or implemented** in the application. `EXT-AUTH-R1-B` is **not a prerequisite for `C.2`**; `C.2` proceeds as the next development stage using the integrated `EXT-AUTH-R1-A` authority and reconciliation contracts.

### ELEV-R1-C — Elevation `Select & Move` Unification (`PR #35`)

- **Integrated on `staging` (`PR #35`):** Merged into `staging` on December 6, 2026 at `6f6c582aabd9fd9d39ca2a31452f87dd73be5365` (feature branch `feature/elev-r1-c` @ `b1477cf86d66a7fb468a790241f04c8e8dc33d81` retained). Pre-merge CI ([run `47703866396`](https://github.com/homeextent/planarmto/actions/runs/47703866396), job `146253799542`) and post-merge `staging` CI ([run `47704852053`](https://github.com/homeextent/planarmto/actions/runs/47704852053), job `146256922761`) passed all stages including 11 Node suites (`618` Node tests), `183` Chromium Playwright tests (`801` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Unified Direct Drag, Safeguards & Canvas Hygiene:** Unified `Select & Move` (`[V]`) direct click-and-drag movement for Elevation host surfaces, openings, linear features, and marquee/`Shift+click` multi-selections with atomic dependent translation (preventing multi-select double-translation), strict original-host opening containment and unconditional same-host geometric overlap blocking, same-assembly linear `hostSurfaceId` bind/empty-space detach with atomic cross-assembly drop rejection, stationary-only vertex/edge/grid snapping with Hold-`S` override, single atomic Undo/Redo transactions, and inactive `Dimensions` form hiding on the Elevation canvas (zero Schema `v3` changes).

### ELEV-R1-B — Elevation Surface Tracing, Division, Openings, Linear Features & Authoritative Ledger (`PR #34`)

- **Integrated on `staging` (`PR #34`):** Merged into `staging` on December 6, 2026 at `d285e1917916579938fdd23d26502a267636547f` (feature branch `feature/elev-r1-b` @ `b34ff19c9638f1dcf68cd026758e85e4c37312d1` retained). Pre-merge CI ([run `47683761657`](https://github.com/homeextent/planarmto/actions/runs/47683761657), job `146190549458`) and post-merge `staging` CI ([run `47684827746`](https://github.com/homeextent/planarmto/actions/runs/47684827746), job `146193885975`) passed all stages including 11 Node suites (`614` Node tests), `182` Chromium Playwright tests (`796` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Elevation Drafting, Material Division & Authoritative Ledger:** Added additive Schema `v3` `elevationEntities` with host-surface/region/straight-line division workflow (inch/mm split and leaf merge), host-owned opening cutouts with multi-region area allocation and opt-in exterior trim presets, explicit linear feature measurements, assembly-level `Cladding Only` / `Full Envelope` defaults with integrated-WRB duplicate suppression, qualified ear-clipping geometry math, `ObjectSnapTracking` and sticky OSNAP, Floor-aligned inline toolbar and per-assembly `Quantities` filtering, and `tests/elevation-measurements.test.ts` in mandatory CI.

### ELEV-R1-A — Typed Exterior Elevation Workspace & PDF Assignment (`PR #33`)

- **Integrated on `staging` (`PR #33`):** Merged into `staging` on December 4, 2026 at `df56d3a7a8e7f9dda8c1e6b509821bede14066c9` (feature branch `feature/elev-r1-a` @ `5062283ce4b95a5cf4e568320695bc4ce1a9b16c` retained). Pre-merge CI ([run `47403287741`](https://github.com/homeextent/planarmto/actions/runs/47403287741)) and post-merge `staging` CI ([run `47405756864`](https://github.com/homeextent/planarmto/actions/runs/47405756864), job `145295739809`) passed all stages including 10 Node suites (`606` Node tests), `181` Chromium Playwright tests (`787` CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration.
- **Typed Elevation Workspace Shell:** Added the generic typed `elevation` workspace in Schema `v3` with full-page PDF assignment and `UTM-R1` scale calibration, minimal `ElevationAssemblyRecord` contract, strict tool/entity isolation, Floor-aligned `ElevationToolbar` / `ElevationInspector` shell (`UWS-GUI-14`), and `tests/elevation-workspace.test.ts` in mandatory CI.

### Floor & Gable Targeted Polish (`PR #30`, `PR #31`, `PR #32`)

- **FLR-TRIM-R1 — Bounded Window Interior Trim (`PR #32`):** Merged into `staging` on December 3, 2026 at `2bc0238307dcf1e6ba47c16c3502dcb5bf6b5798` (`feature/floor-window-interior-trim` @ `c08cabede4da2aa5c1906255ea83340da730c8da` retained). Added additive Schema `v3` window interior trim configuration (`types.ts`, `projectDocument.ts`, `openingMeasurements.ts`, `FloorOpeningCard.tsx`) with unit, persistence, and Chromium E2E tests.
- **Interior Wall Presets & Cavity Insulation Polish (`PR #31`):** Merged into `staging` on December 3, 2026 at `099ad65384c8a1346eb3c6037349f3471a9f9935` (`feature/floor-interior-wall-polish` @ `cf16415c9cb1b64ae004a85cca0da9dccf757a4d` retained). Removed redundant partition/garage wall presets in favor of structural-only presets, unified the Cavity Insulation dropdown on interior partitions, and simplified drywall notes (`FloorWallCard.tsx`, `InspectorPanel.tsx`).
- **Gable Canvas Indicators & Addition Tie-In Classification (`PR #30`):** Merged into `staging` on December 3, 2026 at `c88fb4fe95bb53a4bedaa54db3e596d1051c884a` (`feature/gable-ux-polish` @ `f90fd1536071bf6ffd80f12e93f09ef8795fcb1b` retained). Added canvas gable indicators, collapsible multi-gable cards, 2-decimal wall lengths, and addition tie-in interior wall classification (`CadCanvas.tsx`, `FloorGableSection.tsx`, `gableMeasurements.ts`, `wallMeasurements.ts`).

### GABLE-ENV-R1 — Floor-Derived Exterior Gable Envelope Measurement (`PR #28`)

- **Integrated on `staging` (`PR #28`):** Merged into `staging` on December 3, 2026 at `2e5b10c32c2a3d1e5fb494428fad331b12b464a7` (feature branch `feature/gable-env-r1` @ `0bfed59d5c1fc99095b9ed8c8633deff1a999f9a` retained). Exact pre-merge CI ([run `47167589320`](https://github.com/homeextent/planarmto/actions/runs/47167589320), job `144471827071`) and post-merge `staging` CI ([run `47169502064`](https://github.com/homeextent/planarmto/actions/runs/47169502064), job `144478648825`) each passed all stages including 9 Node suites (595 Node tests), 178 Chromium Playwright tests (773 CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration. Owner completed all 6/6 practical acceptance checks locally (including subdivided walls, dual non-overlapping partial gables with mixed cladding inheritance/overrides, and complete room-deletion cleanup). Production `main` remains `v2.15.1` (`0423cb605d99d32b6a537f01e7115157388b9ccd`) and project schema remains `v3`.
- **Additive Schema `v3` Floor-Level Gable Records & Save-Safe Persistence (`src/types.ts`, `src/engine/projectDocument.ts`):** Added `ExteriorEnvelopeLayerOverride`, mutually exclusive XOR `FloorGableOpening` (`widthFt × heightFt` OR confirmed `customAreaSf`, per `GABLE-C01` / `GABLE-C01-A1`), `FloorGableSpec`, and optional `FloorplanState.floorGables` with structural validation that enforces opening exclusivity and positive pitch/span while staying save-safe across wall topology edits.
- **Canonical Gable Geometry, Opening Deductions & Topology Reconciliation (`src/engine/measurements/floor/gableMeasurements.ts`, `exteriorEnvelope.ts`, `floorMeasurementTypes.ts`, `floorCategoryRegistry.ts`, `measureFloor.ts`, `App.tsx`, `CadCanvas.tsx`):** Implemented canonical collinear exterior wall-run discovery over closed exterior shells (no unreliable open-shell fallback), exact symmetrical triangular area math above the wall top plate (zero wall/rim height overlap, zero inferred gable framing, zero window/door schedule duplication), confirmed explicit zero net area (`quantity: 0`) vs. excessive deduction `unquantified` guards (`GABLE-C01`), 1D partial-span coverage (`startOffsetFt` + `spanOverrideFt`) with anchor movement detection, cross-subset overlap prevention, covered-wall-segment material consensus & integrated-WRB duplicate suppression (`GABLE-C02`), distinct `floor.gable.envelope.{sheathing,housewrap,cladding}.sf` ledger rows, and `reconcileFloorGablesAfterWallTopology` across wall split/partition/heal/deduplicate and complete room deletion.
- **Floor Inspector Controls & Unified Envelope Breakdown (`FloorWallCard.tsx`, `FloorGableSection.tsx`, `FloorInspector.tsx`, `FloorQuantitiesPanel.tsx`):** Added contractor-facing gable controls inside the Exterior Wall inspector card (pitch presets + custom, Full Run vs. Partial Span, live derived Span/Rise/Gross/Openings/Net summary, XOR gable openings, per-layer material overrides, exclusion & conflict alerts) and extended `FloorQuantitiesPanel` per-material exterior envelope rollups to display inline `Wall + Rim Band + Gable` breakdowns.
- **Validation Coverage (`tests/floor-measurements.test.ts`, `tests/project-document.test.ts`, `tests/browser/floor-interactions.spec.ts`):** Added unit, persistence, and Playwright Chromium E2E coverage for `GABLE-ENV-R1`, `GABLE-C01`/`C01-A1`, and `GABLE-C02` (9 Node suites = 595 Node + 178 Chromium = 773 CI tests total).

### RIM-ENV-R1 — Automatic Rim Joist Exterior Envelope Derivation & Unified Exterior Wall Construction Specifications (`PR #25`)

- **Integrated on `staging` (`PR #25`):** Merged into `staging` on December 2, 2026 at `40614090ebe1af9865113f7b1309dc45a8c613b6` (feature branch `feature/rim-env-r1` @ `81d238f1da3553827a9bd43c9bc4158047140de6` retained). Exact pre-merge CI ([run `47015235160`](https://github.com/homeextent/planarmto/actions/runs/47015235160), job `143942946390`) and post-merge `staging` CI ([run `47020002950`](https://github.com/homeextent/planarmto/actions/runs/47020002950), job `143959017672`) each passed all stages including 9 Node suites (586 Node tests), 177 Chromium Playwright tests (763 CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration. Production `main` remains `v2.15.1` (`0423cb605d99d32b6a537f01e7115157388b9ccd`) and project schema remains `v3`.
- **Shared Exterior Envelope Contract & Framing Depth Resolution (`src/types.ts`, `src/engine/measurements/floor/exteriorEnvelope.ts`, `src/engine/cadMath.ts`):** Added reusable `ExteriorEnvelopeSpec` (6 exterior sheathing substrates + optional product names, weather-resistive barrier modes, and exterior cladding), `FloorRimEnvelopeOverride`, `FloorPlatformSpec.framingDepthInches`, and `CadWall.exteriorEnvelope`. Enforced integrated-WRB duplicate housewrap suppression and explicit `none` cladding exclusion (fixing the silent `vinyl_siding` fallback) inside the measurement engine, and extended `wallsShareConstructionSpec` in `cadMath.ts` so collinear wall healing preserves differing exterior envelope specifications.
- **Authoritative Rim-Band Derivation & Depth-Aware Structural Specs (`src/engine/measurements/floor/platformMeasurements.ts`, `wallMeasurements.ts`, `floorCategoryRegistry.ts`):** Derived rim-band exterior sheathing, WRB, and cladding per closed exterior shell segment using exact mitered `wallExteriorFaceLengths`, automatic nominal depths for `2x10_spf` (`9-1/4"`) and `2x12_spf` (`11-1/4"`), contractor-confirmed depths for `i_joist` and `floor_truss` (preserving structural counts/LF with `Depth Unspecified` until confirmed and reporting dependent rim-band envelope as `unquantified`), and automatic `slab_on_grade` exclusion. Preserved distinct `floor.wall.*` and `floor.platform.rim_envelope.*` provenance within FMTO-R1 Families `06`, `07`, and `08` and renamed `exterior_wall_sheathing` to `Exterior Sheathing`.
- **Contractor Floor UI & Unified Per-Material Quantities Rollup (`CadCanvas.tsx`, `FloorWallCard.tsx`, `FloorPlatformCard.tsx`, `FloorInspector.tsx`, `FloorQuantitiesPanel.tsx`):** Applied `DEFAULT_EXTERIOR_ENVELOPE` consistently across all Floor exterior wall creation tools via `getWallPropertiesFromPreset`; added single- and bulk-edit exterior sheathing/WRB/cladding controls in `FloorWallCard.tsx`; added engineered framing depth presets (`9-1/2"`, `11-7/8"`, `14"`, `16"`, `18"`, Custom), compact Rim-Band Exterior Envelope summary, and progressive-disclosure **Rim-Band Envelope Exceptions** in `FloorPlatformCard.tsx`; and rolled up matching material specifications in `FloorQuantitiesPanel.tsx` into one orderable total per material with inline `Wall + Rim Band` breakdowns.
- **Validation Coverage (`tests/floor-measurements.test.ts`, `tests/project-document.test.ts`, `tests/browser/floor-interactions.spec.ts`):** Added 3 deterministic RIM-ENV-R1 measurement test suites, 1 Schema `v3` persistence round-trip test, and 1 end-to-end Chromium Playwright test (9 Node suites = 586 Node + 177 Chromium = 763 CI tests total).

### PDF-ASSIGN-R1 — Project-Level Drawing Import, Residential Presets & Scale Verification (`PR #23`, Issue #14)

- **Integrated on `staging` (`PR #23`):** Merged into `staging` on December 2, 2026 at `49b25933235676ed1e9736de10dcfb49c467fc6d` (feature branch `feature/pdf-assign-r1` @ `0244b4d6528e7f458f28f741053a0d83c6a31a6e` retained). Exact pre-merge CI ([run `46962747415`](https://github.com/homeextent/planarmto/actions/runs/46962747415), job `143755083510`) and post-merge `staging` CI ([run `46964558741`](https://github.com/homeextent/planarmto/actions/runs/46964558741), job `143761704705`) each passed all stages including 9 Node suites (579 Node tests), 176 Chromium Playwright tests (755 CI tests total), bundled PDF worker `.js` byte parity, and isolated WordPress integration. Owner confirmed all 6/6 practical acceptance checks locally. Production `main` remains `v2.15.1` (`0423cb605d99d32b6a537f01e7115157388b9ccd`) and project schema remains `v3`.
- **Scale Math, Additive Schema `v3` Provenance & Atomic Batch Controller (`src/engine/pdfScaleCalibration.ts`, `src/types.ts`, `src/engine/projectDocument.ts`, `src/engine/workspaceController.ts`, `src/engine/tapeMeasure.ts`, `src/utils/pdfUnderlayImporter.ts`):** Added imperial architectural, metric architectural, engineering/site, and custom scale catalogues; dual-axis PDF-points-to-`feetPerPixel` math with `0.5%` non-uniform distortion rejection; optional additive Schema `v3` `pdfSource` provenance (`sourceDocumentId`, `pageWidthPoints`, `pageHeightPoints`, `rotation`, `userUnit`, `renderScale`, `downsampleRatio`, `pdfTransform`) and `underlay.calibration` metadata (`uncalibrated` / `preset_unverified` / `verified` with `preset_confirmed` vs `two_point` distinction and legacy-absent handling); adaptive per-sheet budgeting within `4,000,000` chars (`180,000` floor, `300,000` headroom); and atomic `applyProjectDrawingAssignments` with freshness checks, replacement approval enforcement, and independent workspace cloning.
- **Unified Project Drawing Import Modal, Verification UI & Guest Storage Reclaim (`ProjectDrawingImportModal.tsx`, `App.tsx`, `HeaderBar.tsx`, `CadCanvas.tsx`, `InspectorPanel.tsx`, `FloorInspector.tsx`, `storage.ts`):** Added multi-PDF/multi-page session browser (up to 8 PDFs / 200 MiB, 12-page lazy thumbnails, residential workspace creation presets + custom labels, independent per-workspace scale/resolution, Review Summary, explicit replacement confirmation, ephemeral in-memory render cache, and deterministic cleanup) while preserving the v2.15.1 / Roof `C.1S-B1` single-page blank-workspace fast path. Wired non-blocking unverified-scale pills and `UTM-R1` Calibration Review preset verification (`preset_verification`, discrepancy %, **Confirm Proposed Scale** within `0.5%` alongside principal **Apply Scale**). Fixed Floor **Blueprint Options** visibility and added bounded guest `localStorage` autosave-reclaim-with-rollback in `src/utils/storage.ts`.
- **Mandatory CI & Validation Coverage (`.github/workflows/validate.yml`, `.agents/skills/validate-planarmto/SKILL.md`, `tests/pdf-scale-calibration.test.ts`, `tests/persistence.test.ts`, `tests/browser/pdf-project-import.spec.ts`):** Added `tests/pdf-scale-calibration.test.ts` (8 tests) to mandatory CI, added guest quota-reclaim + rollback regression coverage in `tests/persistence.test.ts` (18 tests), and added 2 synthetic Playwright Chromium E2E tests (9 Node suites = 579 Node + 176 Chromium = 755 CI tests).

### UTM-R1 — Unified Tape Measure & Non-Blocking Underlay Calibration (`PR #21`)

- **Integrated on `staging` (`PR #21`):** Merged into `staging` on December 2, 2026 at `ab5cacd960d5c2efb08f6d14e062a0dd1c487ef3` (feature branch `feature/utm-r1-unified-tape-measure` @ `4f5b6238ac2ba6319a4f44c63e84499e60c687d8` retained). Exact pre-merge CI ([run `46914852485`](https://github.com/homeextent/planarmto/actions/runs/46914852485), job `143579906204`) and post-merge `staging` CI ([run `46939133597`](https://github.com/homeextent/planarmto/actions/runs/46939133597), job `143668889791`) passed all stages including 174 Chromium Playwright tests (`+4` UTM-R1 acceptance tests) and isolated WordPress integration.
- **Pure Tape Measure & Calibration Engine (`src/engine/tapeMeasure.ts`, `tests/tape-measure.test.ts`):** Added 3-state lifecycle (`idle` → `measuring` → `measured`), repeated measurements without tool switching, 2-stage `Escape`, `1/16"` imperial fraction formatting with carry, `0.001 m` metric formatting, reuse of `parseDimension` (explicit imperial, metric, and active-unit bare decimals), degenerate/missing-underlay guards, and a transient `CalibrationReviewProposal` contract bound to workspace/underlay/transform/scale (stale-review invalidation and future Issue #14 preset-verification readiness without Schema `v3` changes).
- **Cross-Workspace Consolidation & Non-Blocking Calibration Review (`CadCanvas.tsx`, `App.tsx`, `Toolbar.tsx`, `RoofWorkspace.tsx`, `FoundationWorkspace.tsx`, `InspectorPanel.tsx`):** Restored live dashed preview, start/end markers, high-contrast midpoint pill with diagonal `ΔX`/`ΔY`, Ortho/Shift-ortho, universal `M` shortcut across Floor, Roof, and Foundation (respecting active construction drafts and preserving existing selection), and read-only cross-workspace snapping (Floor/Roof OST + `Hold S`, read-only Foundation snap anchors without OST-C). Consolidated contractor-facing `Tape Measure` toolbars (promoting Foundation `Tape Measure` out of Specialist Drawing Tools and removing redundant `Calibrate scale` / `Calibrate Underlay Scale` buttons and legacy `window.prompt()`). Added deliberate **`Underlay Reference (Unsnapped)`** mode, geometry/grid-snapped calibration rejection, and the explicit UTM-D04 committed-geometry non-rescaling notice.
- **CI Housekeeping (`.github/workflows/validate.yml`):** Added `tests/floor-measurements.test.ts` (33 tests) and `tests/tape-measure.test.ts` (5 tests) to the mandatory GitHub CI validation workflow (8 Node suites = 570 Node + 174 Chromium = 744 CI tests).

### Development V13 — Protected Floor Staging Baseline (`OST-B`, `C.1S-B2`, `C.1E` `FLR-01`–`FLR-07C`)

- **Integrated on `staging` & Protected Accepted Baseline (`Floor C.1E`):** Merged into `staging` across PR #18 (`OST-B`), PR #19 (`C.1S-B2`), and [PR #20](https://github.com/homeextent/planarmto/pull/20) (`C.1E` `FLR-01`–`FLR-07C`, December 1, 2026 at 21:54:38 EST, staging HEAD `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`, identical content tree `b5acd63dbbfb41db9c8653f23b45bfa6fe3267ec`). Pre-merge [CI #226](https://github.com/homeextent/planarmto/actions/runs/46797669242) (job `143175673418`, merge-test `7ae6e58822dbcf65946d7250d2b4e2c88fc9f4ef`) and post-merge [CI #227](https://github.com/homeextent/planarmto/actions/runs/46798601671) (job `143178899674`) each passed 532 Node + 170 Chromium (702/702) plus isolated WordPress integration; separate broader local qualification passed 571 Node + 170 Chromium at `2fcad3221a0af4f818458636509223050ba99819`. Includes `ws@8.23.1` lockfile security update (`6b893a5ce9f65f7314dc575984cf9084acf7bf55`, GHSA-37g9-w4hg-h9qr). Floor `C.1E` is now designated a **protected accepted staging baseline** alongside **Foundation `R5.12` (frozen)** and **Roof `C.1S-B1` (protected)**. Production `main` remains `v2.15.1` (`0423cb605d99d32b6a537f01e7115157388b9ccd`) and project schema remains `v3`.
- **OST-B & C.1S-B2 (PR #18 & PR #19):** Added Floor Object Snap Tracking + Hold-`S`, docked right-hand `FloorInspector` (`Construction` / `Geometry` / `Quantities`), `floor_polygon` perimeter tool, consistent `wallJustification` parity across `wall_pen` and `room_box` with `Flip Side (F)`, closed exterior shell detection (`floorShell.ts`), clean tool pruning, collapsed MEP drawers, and `FloorLayerVisibility` toggles.
- **FLR-01–FLR-03 (`PR #20`):** Established the `FMTO-R1` Floor Material Takeoff Requirements Register (`docs/floor-material-takeoff-requirements.md`, finalized at 23 implemented numbered families preserving historical 22-family traceability), built the authoritative `C.1E` Floor measurement ledger (`measureFloor.ts`, `wallMeasurements.ts`), emitted precut/stock wall studs (`resolveStudLengthSpec`, 4.5" plate deduction) and wall plates as primary measured material rows with node-aware corner/junction framing and strict rollup grouping (qualified against Fixture F01: 64 EA studs, 210.00 LF plates, 618.00 SF net envelope), fixed `splitWallAtPoint` UUID generation, and enforced deterministic `FAMILY_ORDER` sorting.
- **FLR-04 — Bounded Platform Framing & Clean Dropdown Inspector (`PR #20`):** Replaced SF-based joist reporting with bounded short-span estimating math emitting actionable joist piece counts (`floor.platform.joists.count`, `EA`, snapped to standard 2-ft commercial stock lengths) and total linear footage (`floor.platform.joists.lf`, `LF`), alongside `floor.platform.subfloor.sf`, `floor.platform.rim_board.lf`, Family 11 elevated floor cavity insulation (`SF` + non-additive informational `BF`), and explicit `Foundation R5.12` exclusion for Slab-on-Grade. Replaced stacked platform preset buttons in `FloorInspector.tsx` with clean Framing System (`2x10 SPF`, `2x12 SPF`, `Engineered I-Joist`, `Floor Truss`, `Slab-on-Grade`), Joist Spacing (`12"`, `16"`, `19.2"`, `24"` O.C.), and Subfloor Material (`3/4"` / `5/8"` T&G OSB & Plywood) dropdowns.
- **FLR-04B — Contextual Drafting Drawer & Independent Multi-Shell Floor Assemblies (`PR #20`):** Redesigned the left-hand `DRAFTING & GEOMETRY` palette (`Toolbar.tsx`) to place the 3 primary drawing tools (`Wall Pen`, `4-Wall Room Box`, `Polygon Perimeter`) at the top with a contextual **Tool Options** drawer (Wall Type dropdown + 3-pill Trace Edge justification) that appears only while a wall-drawing tool is active, defaults new projects to `Exterior Wall (2x6)` + `Exterior` (`exterior_face`), auto-switches to `Centerline` for `Interior Partition (2x4)`, and removes the duplicate justification menu from the Geometry tab. Implemented connected-component multi-shell detection (`detectFloorExteriorShells`) and per-assembly `floorPlatformAssemblies` storage so physically separate boxes/perimeters maintain independent Floor Platform specifications and takeoffs while rooms subdivided by interior partitions stay unified under one assembly.
- **FLR-04C — Wall-Face Geometry Reconciliation, Scalable Accordion Quantities, Modular Multi-Selection Inspector, Polygon Perimeter Fix & Neutral Naming (`PR #20`):** Separated wall takeoff layers onto their true physical faces (mitered exterior face length for sheathing/WRB/cladding, centerline for cavity insulation, net interior face length for drywall); introduced declarative `floorCategoryRegistry.ts`, entity/shell provenance, `filterFloorMeasurementResult` with marquee corner-stud attribution, scope dropdown (`Entire Level` / `Selection` / `Assembly`), and collapsed-by-default category accordions with unit-safe subtotals in `FloorQuantitiesPanel.tsx`; refactored `FloorInspector.tsx` into modular cards (`FloorAssembliesOverviewCard`, `FloorPlatformCard`, `FloorWallCard`, `FloorRoomCard`) with bulk marquee editing and room bounding-wall height control; removed premature `floor_polygon` close-chord preview and fixed keyboard dimension-entry vertex placement in `CadCanvas.tsx`; decoupled editable structural Assembly Names from neutral room auto-naming (`Space 1`, `Room 1`/`Room 2`).
- **FLR-05 — Room Finishes Engine (FMTO-R1 Families 12–16) & Single-Source Wall/Ceiling Height Cleanup (`PR #20`):** Replaced bare numeric wall height inputs with standard framing presets (`8'-0"`, `9'-0"`, `10'-0"`, `12'-0"`, `Custom...`, `Mixed`), hid duplicate bounding-wall height in `FloorRoomCard` whenever `FloorWallCard` is visible, and added `Match Walls` ceiling height sync (`Match Walls (10'-0")` / `Match Walls (Mixed)`). Implemented `roomFinishMeasurements.ts` and shared `computeRoomNetInteriorWallFaces()` helper for Family 12 per-room drywall face precedence (`roomId` provenance, zero double-counting), Family 13 ceiling drywall (`CEILING_MULTIPLIERS`) and primary measured opt-in board-tied resilient channel (`16" O.C.` for `1/2"`, `24" O.C.` for `5/8" Type X`), Family 14 net wall & ceiling paintable `SF`, Family 15 net finish flooring `SF`, and Family 16 net baseboard `LF` deducting floor-level doors and cased openings.
- **FLR-05B — Architectural Canvas Dimensions, Partition Clipping, T-Junction Framing Deduction & Collinear Wall Run Selection (`PR #20`):** Replaced per-wall centerline callouts on closed geometry in `CadCanvas.tsx` with collinear-merged exterior face dimensions strictly outside closed shells and `getNetInteriorPolygon` clear face-to-face dimensions strictly inside rooms; shared `computePartitionEndpointSetbacks()` to clip interior partitions flush at host wall interior faces (suppressing inline exterior T-junction node circles in `Select & Move`) and deduct `hostThickness / 2` from interior partition framing lengths (`26.75 LF` plates, `6` field studs, `80.25 SF` cavity on `10' × 10'` box); added 1-click collinear exterior wall run selection (`Alt+Click` isolates single segment) and automatic collinear wall healing on partition deletion preserving hosted aperture world coordinates (`getCollinearExteriorWallRun`, `healCollinearWallsAtNodes`).
- **FLR-05C — Master Trade Ledger, Explicit Spray Foam Depth, Inspector Polish, Linux Segment Isolation & Baseboard Miter-Spike Fix (`PR #20`):** Fixed runaway miter spikes in `getNetInteriorPolygon` / `getVariableOffsetPolygon` (`cadMath.ts`) on near-collinear stepped split nodes (eliminating the `976.36 LF` baseboard anomaly); organized `FloorQuantitiesPanel.tsx` into two-level collapsible Master Trade accordions (`FLOOR_MASTER_TRADES`) with inline non-additive Spray Foam `BF` inside Insulation; exposed explicit Spray Depth (`in`) controls on wall (`R-22 → 3.5"`) and floor (`R-31 → 5.5"`) spray foam presets; split multi-selection walls into sibling `Exterior Walls` and `Interior Partitions` cards (hiding dead exterior fields on interior partitions); added Multi-Room Target Switcher and 18-preset Room Name dropdown + custom override in `FloorRoomCard.tsx`; added cross-platform `Ctrl/Cmd + Click` single-segment exterior wall isolation in `CadCanvas.tsx`.
- **FLR-06 — Openings, Schedules, Trim, Header/Lintel Ply Math, `FloorOpeningCard`, Preset Audit & Collapsed Construction Cards (`PR #20`):** Implemented the authoritative Openings, Schedules & Trim engine (`openingMeasurements.ts`) covering FMTO-R1 Families `05` (ply-multiplied opening headers with explicit `FloorOpeningHeaderSpec`: `2-Ply 2x6/2x8/2x10/2x12 SPF`, `2-Ply/3-Ply 1-3/4" LVL`, `Span Only`, emitting strictly on exterior/load-bearing/garage-separation walls with `3"` dual jack-stud bearing), `16` (interior door/cased-opening & 4-side window casing `LF`), `17` (`17_windows` schedule `EA` + exact physical `SF` with zero `6.0 SF` billing floor), `18` (`18_doors_cased_openings` schedule `EA` + functional hardware sets excluding cased openings), and `19` (`19_exterior_opening_trim` exterior-only `LF`), wired declaratively into `FLOOR_CATEGORY_REGISTRY` (`window_schedule`, `door_schedule`, `door_hardware`, `exterior_opening_trim`, `structural_headers_beams`) and `filterFloorMeasurementResult` with zero hacks in `FloorQuantitiesPanel.tsx`; fixed the `Passage Door (32")` preset bug (`36"` → exact `32/12'`) and normalized all 9 aperture presets with UUID IDs in `CadCanvas.tsx`; extracted context-aware `FloorOpeningCard.tsx` (hiding Exterior Trim and Header/Lintel on non-bearing interior partitions, supporting single + bulk `Mixed` editing); defaulted all four Construction tab cards (`FloorPlatformCard`, `FloorWallCard`, `FloorRoomCard`, `FloorOpeningCard`) to collapsed with 1-line `<summary>` headers.
- **FLR-07 — MEP & Structural Schedules, `FloorFixtureCard`, Color-Coded Master Trades & Workspace UI Consolidation (`PR #20`):** Implemented the authoritative MEP & Structural schedule engine (`fixtureMeasurements.ts`) covering Carpentry & Structural (`column_post` `EA`, ply-multiplied `beam_segment` `LF` including `3-Ply 2x10 SPF`, `3-Ply 2x12 SPF`, `2-Ply/3-Ply LVL`, `W8 Steel`, `Glulam`, and `stair_run` `EA`), all 16 Electrical & Lighting palette devices across 4 unit-safe `EA` sub-categories (`electrical_switches`, `electrical_outlets`, `electrical_lighting`, `electrical_panels_safety`), and all 5 Plumbing fixtures (`plumbing_fixtures` `EA`) with point-in-polygon room/shell attribution (`<= 0.75'` interior wall and `<= 1.0'` exterior wall fallbacks) and full scope filtering in `filterFloorMeasurementResult`; extracted collapsed-by-default `FloorFixtureCard.tsx` (single + bulk `Mixed` editing, class-specific controls, Rotate 90°, Delete); added high-contrast color-coded Master Trade headers in `FloorQuantitiesPanel.tsx`; added `Flip Hinge` alongside `Flip Swing` inside `FloorOpeningCard.tsx`; suppressed the bottom floating selection bar strictly in Floor mode (`Boolean(foundationEntities || roofEntities)` guard keeping Foundation `R5.12` and Roof `C.1S-B1` untouched); aligned vertical wall aperture callout arrows (`↑` / `↓`) in `CadCanvas.tsx` (both hover preview and selection) and upgraded stamp IDs to UUIDs; removed the legacy `Templates` dropdown from `HeaderBar.tsx` and unused import from `App.tsx`.
- **FLR-07B — True-Scale Stairs, Column Height, Beam Renderer Fix, Door Handing Schedules, HVAC & Mechanical Palette & Workspace HUD Cleanup (`PR #20`):** Removed the legacy duplicate unrotated `beam_segment` draw pass in `CadCanvas.tsx` so rotated beams stay strictly aligned and bounded to `stamp.length` at every angle; upgraded `stair_run` to true architectural scale (`widthFt × ((risers - 1) × treadRunIn / 12)`) with individual tread lines, directional `UP` arrow, rotation-aware hit-testing, and editable Stair Width (`36"`, `42"`, `48"`, `Custom...`), Riser Count (`14`), and Tread Run (`10"`) in `FloorFixtureCard.tsx`; removed `Rotate 90°` on `column_post` and added Post Height presets (`8'-0"`, `9'-0"`, `10'-0"`, `12'-0"`, `Custom...`) embedded in unit-safe `EA` column specs; added the 10-device `HVAC & MECHANICAL` palette group and Orange `hvac_mechanical` Master Trade (`23_hvac_mechanical`, `EA`) with exterior-wall assembly attribution; implemented geometric North American door handing (`resolveDoorHanding`: `LH`/`RH` + `Inswing`/`Outswing`) in `Door & Cased Opening Schedule` and live readout pill in `FloorOpeningCard.tsx`; improved aperture callout pill legibility (`11px`, `padX: 7`, `padY: 4`); relocated `Ortho 90°` from `HeaderBar.tsx` into the single-line floating canvas HUD bar beside `SNAP` and `Sticky: ON` (keeping Roof `C.1S-B1` green); defaulted all non-drafting left palette groups in `Toolbar.tsx` to collapsed.
- **FLR-07C — Color-Coded Left Palette Headers, Verified Keyboard Shortcut Badges & Rotated Vertical Aperture Callouts (`PR #20`):** Mirrored the `Quantities` Master Trade color language onto all 6 left `CAD TOOL PALETTE` section headers in `Toolbar.tsx` (`DRAFTING & GEOMETRY` Sky, `APERTURES & DOORS` Cyan, `CARPENTRY & STRUCTURAL` Amber, `ELECTRICAL & LIGHTING` Yellow, `PLUMBING` Blue, `HVAC & MECHANICAL` Orange) with `aria-expanded` attributes; wired 6 conflict-free Floor-only single-key tool shortcuts (`W` Wall Pen, `R` 4-Wall Room Box, `P` Polygon Perimeter, `V` Select & Move, `M` Measure Ruler, `T` Text Label / Note) in `CadCanvas.tsx` with matching `<kbd>` badges and hover tooltips in `Toolbar.tsx`; rotated vertical (north–south) aperture distance callout pills and arrows `-90°` (reading bottom-to-top) in both hover placement preview and selected aperture overlays in `CadCanvas.tsx`.

### C.1S-B1 — Protected Roof staging baseline

- Integrated the accepted Roof programme through [PR #16](https://github.com/homeextent/planarmto/pull/16) at `5649520401ab4c7d6c7a57aafaffc70ec38768bd`. Pre-merge CI #213 and exact staging CI #214 each passed 645/645 tests and isolated WordPress integration. Roof C.1S-B1 is protected alongside Foundation R5.12. [Protected Roof staging baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline)
- Established [UWS-R1](docs/universal-workspace-standard.md) and its cross-workspace adoption register for subsequent specifications.
- Adopted a proportionate [documentation-only workflow](DEVELOPER.md#proportionate-development-and-documentation-only-changes), including an owner-approved direct-staging exception for qualifying Markdown changes.

### UX-HIST-01 — Local Undo/Redo working-context acceptance

- Retain valid current Roof and Floor selections after Undo and Redo. Clear invalid or partially invalid selections and invalidate incompatible drafts and reviews. Foundation R5.12 retains its existing selection-clearing behavior.
- The owner accepted UX-HIST-01-R1 technically and practically, with HP01 and HP02 passed. The subsequent coordinated Roof integration includes UX-HIST-01. [UX-HIST-01 acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v11-ux-hist-01-final-acceptance)

### DER-F-R1 and DER-F-R2 — Local Roof contractor workflow acceptance

- Accepted contextual perimeter construction, graphical edge identification, nonblocking validation, reviewed combined perimeter and soffit construction, and eligible interior-edge exclusions.
- Corrected complete assembly reselection with associated construction. Successful generation selects the assembly and opens Construction with eligible residential drafts, contextual Soffit and advanced physical-only overhang.
- Recorded owner acceptance of FA01–FA07 and the shared UX-HIST-01 requirement, which had its own authorization at the DER-F checkpoint. [DER-F final acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v10-der-f-final-acceptance)

### DER-E-E01 — Local practical acceptance record

- Documented owner acceptance of principal Roof construction functionality across PA01–PA04, with the usability qualifications and outstanding coordinated closeout. Development V10 carries forward refinement specification and separate authorization gates. [Practical acceptance and handoff](docs/coding-agent-transition.md#development-v10-handoff)

### DER-D-P01 — Local Roof contractor interface checkpoint

- Display Roof construction section dimensions in inches or millimetres and exclusion geometry in feet or metres. Roof unit preferences leave history and canonical construction dimensions intact.
- Offer eligible untouched soffit drafts an editable 16-inch physical overhang. The perimeter, soffit and thermal cards show committed specifications, incomplete inputs and pending drafts separately.
- The owner technically accepted ROOF-UI-03 and ROOF-UI-12 through ROOF-UI-14 following independent portable review and 5/5 file identity verification. DER-D-E01 preserved the accepted local source and evidence. [Checkpoint evidence](docs/c1s-b1-roof-interface-evidence.md#development-v9-der-d-technical-acceptance)

### DER-C and DER-C-F01 — Local Roof insulation checkpoint

- Derive horizontal ceiling or sloped deck insulation from supported irregular orthogonal Roof assemblies with independent thermal insets and deliberately specified rectangular exclusions. The Roof measurement ledger supplies areas, pending quantities and foam board feet.
- Add V2 thermal metadata with independent perimeter inset dimensions and reconstructed source relationships. F01 restores boolean corner confirmation validation for historical V1 rectangular records. V2 soffit and thermal confirmation retain their separate rules.
- Independent review matched all six accepted file identities. The owner accepted DER-C and DER-C-F01 and closed DER-C-OBS-01. DER-C-E01 preserves the application and evidence locally. [Checkpoint evidence](docs/c1s-b1-roof-interface-evidence.md#development-v8-der-c-technical-acceptance)

### DER-B and DER-B-F01 — Local Roof soffit checkpoint

- Derive horizontal soffit from supported generated orthogonal roofs using uniform overhangs or individual segment depths. Finished soffit applicability and independently confirmed thermal geometry retain separate controls.
- Save physical overhang depths on the source edges even when all finished soffit is excluded. Validate complete depths during Roof edits, project transactions and JSON read/write. Schema v3 supports existing rectangular derivation records.
- The owner accepted the independent technical reviews and closed DER-B-OBS-01. DER-B-E01 preserved the accepted application and validation evidence locally. [Checkpoint evidence](docs/c1s-b1-roof-interface-evidence.md#development-v8-der-b-technical-acceptance)

### C.1S-B1 Roof interface R1–R3 and R3-F01

- R1 aligns rectangular and polygon assembly pitch controls and adds selection-aware quantities with shared construction and parent-plane opening attribution.
- R2 defaults new Roof openings to Included and refines uniform depth entry, soffit corner confirmation, copied-depth feedback, explicit thermal confirmation and assignment status.
- R3 shows committed and mixed perimeter assignments, provides explicit non-target exclusions and initializes an untouched thermal inset draft from an unambiguous committed soffit. Saved insulation and deliberate overrides take priority.
- R3-F01 reconciles affected derived soffit during bulk applicability review and Apply. Existing validation, contextual corner confirmation and one undoable transaction protect the confirmed insulation and reviewed construction. The owner accepted R1–R3 and F01 locally and closed R3-OBS-01. [Acceptance evidence](docs/c1s-b1-roof-interface-evidence.md#development-v7-acceptance)

### C.1S-B1 — Roof local review candidate

- Organized the Roof inspector into Construction, Geometry and Quantities while preserving active specialist drafts and existing transaction mechanisms.
- Grouped authoritative Roof ledger rows by compatible saved attributes and distinguished measured requirements, geometry references, equivalents and pending scope. [Local evidence and owner checks](docs/c1s-b1-roof-interface-evidence.md).

- R2 makes Create roof assembly the primary Roof tool, moves configuration into Construction, and makes manual rectangle and polygon tracing directly accessible. [R2 local review](docs/c1s-b1-roof-interface-evidence.md#r2-local-candidate).

- R4-I1 imports the qualified polygon Roof geometry engine and verified source metadata boundary. Contractor integration remains separately gated. [I1 record](docs/c1s-b1-r4-integration.md).

- R4-I2 maps issued verified polygon Roof geometry to existing entities and validates the candidate through the authoritative ledger. The contractor workflow remains separately gated. [I2 record](docs/c1s-b1-r4-integration.md#r4-i2-entity-and-measurement-integration).

- R4-I3 adds orthogonal Polygon tracing, exact segment entry, transient Preview and atomic Apply to Create roof assembly. [I3 workflow evidence](docs/c1s-b1-r4-integration.md#r4-i3-contractor-workflow-integration).

- R4-I3.1-C1A transfers the approved off-grid normalization correction. Functional validation passed on the bounded local implementation. The audited 32-vertex browser path exceeded the main-thread objective at the original C1A checkpoint and triggered a local performance stop. The subsequent representative performance disposition was accepted. I4 and P1B remain deferred. [C1A evidence](docs/c1s-b1-r4-integration.md#r4-i31-c1a-production-normalization-integration).

- C1B-R1 adds exact cross-unit dimensions and keyboard perimeter closure to automatic polygon Roof drafts. D09 enforces the exact compound-inch boundary in that path. [Integration evidence](docs/c1s-b1-r4-integration.md#r4-i31-c1b-exact-keyboard-closure).

- C2A-P-R1 integrates exact confirmed-dimension evidence into polygon Roof Preview and preserves pointer-only dispatch, independent verification, atomic Apply and authoritative ledger parity. F01 removes experimental arithmetic instrumentation while preserving arithmetic and guards. Both are owner-accepted technically at unpublished application checkpoint `8e3a51a0a369b4d7392a2a492bc7d877be68bd7c`. At the V5 checkpoint, coordinated V contractor acceptance and isolated WordPress integration were outstanding. [V5 checkpoint](docs/coding-agent-transition.md#current-checkpoint-and-stop-gates).

### OST-A — Roof-first Object Snap Tracking, owner accepted locally

- Added endpoint hover acquisition, single-reference horizontal and vertical guides, and a hold-S temporary override for supported Roof placement. Exact transient tracking retains confirmed coordinates and uses existing Roof generation and transaction paths.
- OST-A-R1-F01 preserves the distinction between alignment and polygon closure. Browser focus loss clears tracking feedback and releases the temporary override while preserving valid drafting direction.
- The owner accepted OST-A-R1, Amendment A and F01 at `625466d3036c0678f2d878160c19bcd5751506d7` after four practical workflows. Publication and staging integration remain separately gated. [Acceptance evidence](docs/coding-agent-transition.md#ost-a-acceptance-evidence).

### Development workflow — documentation

- Closed the owner-accepted Homeextent Local Repository Access pilot after independent live ChatGPT verification. The private read-only connection supports independent review of approved unpublished source. [Independent local review](DEVELOPER.md#independent-local-review).

### Product direction — documentation
- Established the planned standalone material takeoff and Reporting architecture, C.1S assessment sequence and optional material pricing. Preserved the existing HD Price Scraper, rate synchronization, CSV compatibility and historical labour data, and recorded separately gated TIG interoperability. Earlier estimating scope is archival where superseded. [Governing architecture](SYSTEM_BIBLE.md#material-takeoff-reporting-and-pricing-boundaries).

### C.1C — Owner accepted and staging integrated
- [PR #12](https://github.com/homeextent/planarmto/pull/12) merged into staging at `b4457da23c1e1aa9b899218d7b375b2af8520180`. Exact post-merge [staging CI #206](https://github.com/homeextent/planarmto/actions/runs/45928716470) passed all required stages, including isolated WordPress integration.
- The owner accepted R5.12 and C.1C at `49deaa8d7b7801efd8bc0a89021e3fe4b41b7896`, with 342 reported local regressions and exact-candidate CI #204. Foundation development is frozen at R5.12. [formal acceptance and deferred-refinement register](docs/c1c-local-acceptance.md#formal-owner-acceptance).

Earlier entries below describe their publication checkpoints.
- R5.12 reuses the standard construction editor for unambiguous saved wall and linked-layer selections and standardizes display precision. [R5.12 specification](docs/c1c-r5-12-construction-editor.md).
- R5.11 routes exact canvas assembly selections to confirmed deletion, coordinates initial independent wall layers and preserves full-height versus specified coverage intent. [R5.11 specification](docs/c1c-r5-11-construction-lifecycle.md).
- R5.10 adds confirmed independent wall and pad footing drafts, a local estimating reference for conventional centred wall footings and concrete volume subtotals alongside supplementary pad counts. [R5.10 specification](docs/c1c-r5-10-primary-construction.md).
- R5.9 unifies independent wall and linked-layer editing and groups foundation takeoff by saved material specification. [R5.9 specification](docs/c1c-r5-9-contractor-takeoff.md).
- R5.8 separates foundation inspector tabs, adds progressively disclosed construction layers and makes independent wall and exterior protection workflows more discoverable. [R5.8 specification](docs/c1c-r5-8-contractor-interface.md).
- R5.7 adds progressive construction layers, concrete proposals, complete assembly deletion and slab footprint correction. It retains disjoint concrete quantities when an unrelated incomplete run cannot overlap. [R5.7 closeout](docs/c1c-r5-7-foundation-closeout.md).
- R5.6C keeps construction drafts visible and transaction actions accessible, preserves pending perimeter corrections, and adds coordinated standalone slab construction. R5.6C application candidate `5a6db24aaab462d4dda888a18be08515709df849` retains 322/322 reported local regressions. Independently verified [CI #196](https://github.com/homeextent/planarmto/actions/runs/45825822174) passed, including isolated WordPress integration. Draft PR #12 targets staging. Full R5 practical owner acceptance remains withheld. Schema v3 and production 2.15.1 remain current. [R5.6C workflow](docs/c1c-r5-6c-workflow.md).
- R5.6B routes new perimeter traces to coordinated specification and quantity review, adds direct editing and drafting aids, and records confirmed residential relationships and exterior system order using optional v3 fields. Independent implementation review and owner practical acceptance remain pending.
- Recorded the owner-approved [product design philosophy](SYSTEM_BIBLE.md#governing-product-design-philosophy) and reconciled the [R5.6B usability plan](docs/c1c-r5-6b-usability-plan.md) for independent review. Full R5 acceptance remains withheld. Documentation only.
- R1–R4 foundation geometry, quantities, source-linked assemblies, scope/layers, precision, replacement, persistence and bounded angled runs implemented in draft PR #12. CI #186 at e5e9748, run 45670433567/job 139403930112, 288/288 independently verified.
- Owner calibration and basic rectangle/L walls and strip quantities passed; remaining functional and usability acceptance outstanding. Contractor-first R5 proposal and Codex transition recorded, no application changes in handoff. See docs/coding-agent-transition.md and docs/c1c-functional-findings.md. No merge/release authorization.
- R5.0A restores pointer access to roof polygon completion and canvas zoom, displays the foundation selection count and describes missing explicit scope decisions while preserving stored applicability. Independent source review and owner tests A–C passed at `cd782e7f1728d3e6377853677e29cc9611f08497`. Local regression 289/289, targeted Chromium 5/5, and CI #188 (run 45692683476, job 139481964301, including isolated WordPress) passed. [Acceptance and remaining R5 observations](docs/c1c-functional-findings.md#r50a-formal-acceptance).

- Registered the five [owner-approved R5 packages](docs/c1c-r5-coordinated-specification.md). R5.1–R5.2 are authorized, with a separate R5.3 persistence design review before implementation.

- R5.1 adds graphical foundation rectangles and explicit continuous perimeter tracing with endpoint/closure cues. R5.2 adds construction unit entry and context-sensitive materials inside the existing persisted contract. See [coverage and deferred requirements](docs/c1c-r5-1-r5-2-evidence.md).

- R5.3–R5.5 candidate adds optional v3 foundation assemblies, local presets, source-linked regeneration and a contractor assembly inspector. See the [technical register and remaining acceptance gates](docs/c1c-r5-technical-evidence.md).

- R5.6A adds complete-group detachment and explicit re-adoption, plus bounded graphical trace correction with distinct revision and replacement lineage. The [technical register](docs/c1c-r5-technical-evidence.md) tracks review and actual-plan acceptance.

### C.1B — Staging integrated
- Independent roof planes, pitch/direction, classified boundaries, opening deductions, soffit and insulation measurements; deterministic rectangular hip/gable/shed/flat preview and atomic application. No irregular automatic skeleton, inferred assembly applicability or consolidated pricing.
- Keyboard-first exact floor/roof dimensions, guarded repeated correction, workspace-specific history, polygon closure and actionable geometry diagnostics. Fixed delayed viewport auto-fit following trace-supported investigation.
- R4: contextual drafting and edge slope diagnostics, explicit bulk fascia/eavestrough/soffit assignment, bounded rectangular soffit and horizontal/sloped thermal derivation with exclusions, independent pending applicability, stable validated group metadata, atomic replacement/removal and undo/redo. Roof-only Shift-click and directional marquee selection, complete assembly selection and confirmed dependency closure preserve unrelated geometry. Manual irregular drafting retained; no new runtime dependency or schema bump.
- Owner reported all ten R4-L01–L10 local acceptance checks passed on candidate `fb60747f83183016694f4c54ac2dbc609087f5e5` (2026-11-24 Toronto local date); zero failures or deferred checks reported. A07 and A08 remediation accepted. [CI #129](https://github.com/homeextent/planarmto/actions/runs/45542671356), job 138964708488, passed 127/127 tests (87 engine/contract, 40 Chromium) and all validation stages on that exact commit. Owner authorized documentation-only closeout, staging integration and post-merge CI, subject to final exact-head CI and applicable protections. Production main/v2.15.1 remains separately gated. No application changes after owner-tested source are authorized. C.1B staging integration: owner accepted `fb60747f83183016694f4c54ac2dbc609087f5e5` (10/10 local checks; CI #129, 127/127 tests). Documentation-only head `8d707902adbf7365ef6e78a64bdab90ce634732e` passed [CI #132](https://github.com/homeextent/planarmto/actions/runs/45544873706) (127/127, job 138971962757). [PR #10](https://github.com/homeextent/planarmto/pull/10) merged into staging at `3649f546cbf0a6e19b831753181cc8616330c22c`; owner confirmed clean synchronized local staging and successful post-merge CI #133. Merge and branch identity independently verified; CI #133 is owner-reported, with exact run ID/job logs not independently retrieved because the commit lookup omits push runs. No production promotion; main remains v2.15.1 at `0423cb6`.

### Documentation and roadmap reconciliation
- Created [ROADMAP.md](ROADMAP.md) as milestone authority; reconciled governing documents and established milestone-end review protocol.
- Owner approved deferral of C.1D specialist site drafting beyond v2.16.0; retain optional site schema, existing records and existing floor/deck functionality. Do not require a site workspace for completeness. C.1C includes building-specific excavation/backfill, granular materials, drainage and waterproofing where explicitly measured and specified; detailed design remains subject to scope approval. C.1E must reconcile ownership and completeness including non-drafted applicable site scope; C.2 must support explicitly sourced contractor-entered quantities, allowances and quotations alongside measured geometry, without treating allowances as measured quantities or double counting. Site UI visibility is a future release-design decision, not a current code change. See ROADMAP.md.

### C.1A — Schema v3 and specialist measurement architecture
- Canonical explicit-only document, typed roof/foundation/site entities, quantity contracts and structural validation; assignment separated from completeness and exclusions require reason.
- Retire legacy estimating authority without deleting historical records; bounded explicit v2 preview migration, separate v3 recovery slot and preservation of raw historical directory records. Unsupported records cannot be opened, renamed or duplicated; export retained.
- Preserve floor formulas, CAD workspace isolation and PDF underlays; consolidated pricing/reporting remains gated until C.2. Specialist drafting/measurement engines are sequenced by ROADMAP.md; integrated ownership checks C.1E.
- Owner accepted candidate `8e4a0e6` on 2026-11-24: 14 local checks passed, zero failed, cursor responsiveness N/A/deferred for independent investigation, two historical export checks waived (obsolete records). CI #38 run 45459637724/job 138678390424: 37/37 tests (17 persistence, 8 architecture, 7 lifecycle, 5 measurement), TypeScript/build/audit (zero vulnerabilities)/PHP/PDF worker and isolated WordPress round trip passed. Nonblocking Node url.parse deprecation warning. Owner authorized documentation-only closeout and staging merge subject to final CI; main remains unchanged.

- PR #8 merged into staging at `c1a0bf7` after documentation-only candidate `3d0830e` passed CI #40 ([run 45462442984](https://github.com/homeextent/planarmto/actions/runs/45462442984)). Post-merge staging push [run 45462698052](https://github.com/homeextent/planarmto/actions/runs/45462698052), job 138689310248, completed successfully; owner CLI and job details verified. C.1A formally complete. Production `main` remains v2.15.1 at `0423cb6`.

### Increment B (integrated; schema v2 superseded by C.1A)

### Added
- B.1 canonical schema v2, typed optional workspaces and explicit scope ownership; B.2 workspace management, independent geometry/calibration/history, shared rates, full-document save/export/import and session recovery.
### Fixed
- Clean startup hydration, recovery preservation, structural sharing in CAD updates and removal of unused cost calculations for unquantified typed projects.
### Validation
- B.1 PR #6 accepted; B.2 PR #7 candidate `5d821f7` passed CI #29 (run 45447983433), 29/29 tests, audit and three-workspace WordPress round trip. Owner passed 10/10 functional corrective checks; reported no cursor lag after matching displays near 60 Hz. Owner authorized proceeding; sustained and controlled baseline performance measurement not independently established. Final accepted B.2 candidate `32c1569` passed CI #32 (run 45453385544); PR #7 merged at `99c5985`, with successful post-merge push CI confirmed by owner CLI. No production promotion; specialist takeoff and consolidation remain Increment C.

## [2.15.1] - 2026-11-24 — Production compatibility hotfix

### Fixed
- Publish the unchanged PDF.js module worker bytes under a hashed .js asset name to avoid the missing Content-Type observed for .mjs on SiteGround CDN (HTTP 200).
- Clear prior import errors/notices on new PDF or image imports; guard stale asynchronous image callbacks and report image decoding failures.
- CI verifies emitted worker naming, importer reference, byte integrity and isolated WordPress JavaScript MIME delivery.

Production acceptance of v2.15.0 was suspended after live PDF imports failed. v2.15.1 passed seven owner-confirmed local tests, hotfix CI 45402796354, staging CI 45410797506, and production PR CI 45428422202. PR #4 merged at 25cf167. On 2026-11-24 the owner confirmed all nine live production tests passed, including PDF import, error recovery and persistence. Increment A is functionally complete. The separate deployment workflow result and corrected-worker HTTP GET headers were not independently captured.

## [2.15.0] - 2026-11-24 — PDF blueprint import (Increment A)

### Added
- Client-side PDF.js import, paginated sheet picker, adaptive raster encoding and resolution optimization, source metadata and actual resolution notification.
- High-contrast calibration and wall/room drafting previews; 50% default opacity for newly imported blueprints.
### Fixed
- Avoid duplicated raster data for new PDF underlays; preserve legacy image compatibility.
- Surface browser quota, automatic recovery and WordPress project-save failures rather than falsely acknowledging successful persistence.
- Updated dependency lockfile and scoped Express qs override; local audit previously reported zero findings.

### Validation
- Owner accepted local PDF import, calibration, drafting, persistence, default opacity and unchanged MTO.
- GitHub Actions run 45398914590 at ce10256 passed all eight persistence regressions, build, audit, PHP syntax and isolated WordPress REST/database/worker delivery tests.
- Added independent validation CI. Staging merge 7ab225a passed post-merge CI run 45400095850. Owner authorized production release on 2026-11-24. PR #2 passed CI 45400883528 and merged at 6aa3734. Live PDF acceptance failed; superseded by v2.15.1 hotfix, which passed owner live acceptance.

## [2.14.3] - 2026-11-23

### Added
- **Direct Front-End WordPress Authentication Gate**: Added a prominent "Sign in with WordPress" action to `planarmto_serve_passcode_form()` in `planar-mto.php` routing through `wp_login_url(home_url('/planarmto/'))`, allowing users to authenticate and return directly to the full-page CAD app without ever navigating through `/wp-admin/`.
- **Guest vs. Cloud Sync Clarity**: Added helper text explaining that signing in enables persistent MySQL cloud project directory storage and master-rate syncing, whereas entering a Beta Access Code provides local sandbox guest access.
- **One-Click Guest Mode Sign-In Badge**: Exposed `loginUrl` via `window.planarMTOConfig` and added a compact, interactive "Guest Mode • Sign In" badge in `HeaderBar` (`src/components/HeaderBar.tsx`) when `currentUserId === 0`, enabling estimators to upgrade to their WordPress account in a single click.

---

### Added
- **Automated SiteGround CI/CD Deployment Pipeline**: Added `.github/workflows/deploy.yml` to automatically type-check, build, `rsync` `planar-mto.php` + `dist/` over SSH (`port 18765`), and flush SiteGround Dynamic Cache on every push to `main` or manual `workflow_dispatch`.
- **Documentation Synchronization**: Updated `README.md`, `SYSTEM_BIBLE.md`, and `DEVELOPER.md` with the `staging` → `main` release workflow and CI/CD architecture.

---

## [2.14.1] - 2026-11-23

### Added
- **Direct Cloud Retail Scraper Quick-Launch**: Added an external link button ("Open HD Price Scraper") directly beside the "Sync Live Ontario Rates" button in `RateCustomizerModal` (`src/components/RateCustomizerModal.tsx`), allowing estimators to quickly launch the cloud retail scraper (`https://planarmto-takeoff-sync.ai.studio/`) in a new browser tab to refresh Home Depot Canada prices before pulling updated rates into PlanarMTO.
- **Environment-Configurable Takeoff Sync URL**: Added `VITE_TAKEOFF_SYNC_APP_URL` to `ImportMetaEnv` in `src/types.ts` with fallback to `https://planarmto-takeoff-sync.ai.studio/`.

---

## [2.14.0] - 2026-11-23

### Added
- **Live Google Sheets Ontario Rate Sync**: Integrated a one-click "Sync Live Ontario Rates" feature into `RateCustomizerModal` (`src/components/RateCustomizerModal.tsx`), directly querying live Home Depot Canada material & labor pricing via a Google Apps Script Web App endpoint (`CSV_EXPORT`).
- **CORS-Safe Browser Fetch Pipeline**: Utilized standard headerless browser `fetch()` to handle Google Apps Script 302 redirects to `script.googleusercontent.com` seamlessly without triggering CORS preflight `OPTIONS` rejections.
- **Quote-Normalized Robust Item Matching**: Implemented dual-sided quote stripping fallback to reliably match 100% of rows between Google Sheets item names and internal `RATE_FIELDS` labels (e.g., matching `1/2 Standard Drywall Board"` with `1/2" Standard Drywall Board`).
- **Automated Timestamp Tracking & Interactive UI States**: Automatic updating of `categoryLastUpdated` timestamps across all modified trade categories upon sync, complete with `isSyncing` loading state (`Loader2` animation) and instant feedback banners.

---

## [2.13.0] - 2026-11-21

### Added
- **Planar Graph Crossing Wall Partitioning**: Automatic intersection and splitting of crossing walls into continuous Planar Straight Line Graph (PSLG) sub-edges via `partitionCrossingWalls()`, ensuring accurate half-edge face cycle and room polygon detection.
- **Aperture Smart Boundary Clamping & Overlap Prevention**: Implemented geometric clamping to guarantee a minimum 1" jamb allowance from wall corners/ends during canvas click placement and InspectorPanel offset/preset adjustments. Added automatic overlap detection to prevent stacked apertures.
- **Structural Header Framing Take-Off**: Integrated doubled 2x structural header lumber linear footage (`apertureHeadersLf`) for all rough openings into Carpentry & Framing take-off metrics, live MTO matrix, and contractor bid exports.
- **Deck Ledger Edge-Detection Engine**: Added `computeDeckLedger()` to detect deck polygon edges parallel to and within $0.75\text{ ft}$ of exterior building walls, automatically separating structural ledger board attachment linear footage from open, freestanding perimeter guardrailing (`deckPerimeterRailingLf`).
- **Deck Inspector Metrics**: Added real-time House Ledger LF and Open Railing LF status cards to the Timber Deck inspector panel.

### Fixed
- **OSNAP Loop Closure & Termination**: Ending a wall chain back onto the starting vertex commits the wall cycle and terminates the drafting pen cleanly without trailing rubber-band micro-segments.
- **Drag History Stack Debouncing**: Repaired undo/redo stack flushing during canvas element dragging; drag frames update without polluting the undo stack, committing a single transaction on mouse-up.
- **Universal Aperture Offset Controls**: Unlocked wall position and offset slider controls for all aperture types, allowing fine-tuned placement of windows and doors alike.

## [2.12.0] - 2026-08-29

### Added
- **CAD Origin Axis Rendering**: Visualized red horizontal ($X$-axis, $Y=0$) and green vertical ($Y$-axis, $X=0$) CAD origin crosshairs with explicit $(0,0)$ labeling on canvas.
- **Interactive Blueprint Alignment**: Added real-time drag-and-move canvas positioning for unlocked blueprints and a one-click "Center on Screen" action in the Inspector Panel.

### Fixed
- **Blueprint World Axis Alignment & Scale Persistence**: Anchored underlay raster images strictly to CAD World Coordinates (`worldX`, `worldY`, `feetPerPixel`). Isolated auto-scaling to initial file uploads, eliminating post-calibration image inflation and misalignment upon project reload.
- **Dual-Write Storage Engine & "Save As" Directory Registration**: Refactored project storage architecture to separate master project metadata (`PLANAR_MTO_PROJECTS_LIST`) from full payload storage (`PLANAR_MTO_PROJECT_<id>`). Fixed "Save As" project directory index registration, persistence, and modal rehydration.

## [2.11.0] - 2026-08-25

### Added
- **Thermal Envelope & Insulation Engine**: Multi-tier insulation system covering exterior walls, cathedral hot roofs, blown attic spaces, sound partitions, and elevated floor assemblies.
- **Board Foot Volume Engine**: Real-time board foot calculations ($\text{BF} = \text{SF} \times \text{Depth}_{\text{in}}$) for open and closed-cell spray foam assemblies with custom depth sliders.
- **Southern Ontario Defaults**: Set default exterior wall insulation to Fiberglass Batt R-20 and default floor insulation to Uninsulated (`'none'`).
- **Global Settings & Local Inspector Overrides**: Central configuration in Global Settings with segment-level overrides on individual Wall and Room Inspector cards.

### Fixed
- **MTO Matrix & PDF Report Itemization**: Dynamic itemization of active $/SF$ and $/BF$ insulation line items with non-zero filtering to hide uninsulated assemblies.

## [2.10.0] - 2026-08-24

### Added
- **OSNAP Sticky Node Locking & Hysteresis**: Implemented a sticky node capture ($15\text{px}$) and breakout ($30\text{px}$) hysteresis mechanism for drawing tools, keeping endpoints bound to target vertices until explicitly pulled beyond the threshold.
- **Visual Node Lock Indicators**: Rendered bright green glowing target rings and a "LOCKED" indicator on canvas whenever an endpoint actively captures a vertex.

### Fixed
- **Decoupled Grid and Object Snapping (OSNAP)**: Separated background grid snap (1', 6", 1") from OSNAP node/endpoint snapping. Turning off grid snap now allows free-form wall lengths while retaining vertex-to-vertex snapping.
- **Tooltip Clarification**: Updated canvas snap banner tooltip to explicitly reflect `Grid Snap: ON/OFF (Node snap remains active)`.

## [2.9.0] - 2026-08-24

### Added
- **Shift-Key Ortho Lock for Scale Calibration**: Supported 360° free-floating reference line selection by default to handle skewed blueprint scans, with an optional `Shift`-key constraint for locking calibration lines to exact 90° horizontal or vertical axes.
- **Automatic Grid Snap Bypass**: Automatic bypass of all node, wall, and grid snapping while the scale calibration tool is active or when grid snap is toggled off (`isSnapEnabled === false`), ensuring pixel-perfect calibration.

### Fixed
- **Blueprint Underlay Persistence & Rehydration**: Fully preserved blueprint image URLs, visibility, opacity, position offsets, scale factor, and lock states across WordPress database and LocalStorage save/load cycles.
- **Streamlined Underlay Settings UI**: Cleaned up the Blueprint Underlay Inspector card to 5 mistake-proof controls (Opacity Slider, Visibility Toggle, Lock Toggle, Re-Calibrate Scale, Remove Image), eliminating raw floating-point numeric input fields.
- **Underlay Selection & Canvas Interactivity**: Reconnected canvas click hit-testing for rehydrated blueprint underlays, allowing instant selection, moving, scaling, and visibility toggling upon reopening saved projects.

## [2.8.0] - 2026-08-24

### Added
- **Expanded Door Subtype Rate Card**: Added explicit rate keys and Master Customizer inputs for Single Bifolds ($110 Mat / $75 Lab), Double Bifolds ($190 Mat / $110 Lab), Patio Sliders ($750 Mat / $400 Lab), and Cased Openings ($45 Mat / $45 Lab).
- **Dynamic Matrix Inclusion Toggles**: Integrated inclusion toggle switches (eye icons) for Patio Sliders, Bifold Closet Doors, and Cased Openings in the Live MTO Matrix sidebar.

### Fixed
- **Unified Fenestration Schedule & PDF Alignment**: Extracted Section 3 itemization into `getFenestrationItemizedRows()`, populating missing unit rates, material subtotals, labor subtotals, and waste adjustments for bifolds and patio sliders across modal previews, PDF exports, and CSV spreadsheets.
- **Exterior Door Trim Cost Isolation**: Fixed trim cost routing in `estimator.ts` to ensure exterior door capping and brickmold accumulate strictly into Exterior Doors subtotals rather than window totals.
- **Default Window Preset Dimensions**: Updated standard window stamp initial placement defaults to 36" W × 48" H.

## [2.7.0] - 2026-08-24

### Added
- **4-Tier Water Heater Takeoff Engine & CAD Stamp**: Integrated dedicated "Water Heater / Boiler" CAD stamp with 4 equipment tiers (40-Gal Tank, 50-Gal Tank, Tankless Gas/Electric, Hybrid Heat Pump Tank) itemized in the live MTO matrix sidebar and PDF estimates.
- **Dynamic Window Finish & Operation Multipliers**: Added inspector controls for Window Styles (Slider 1.0x, Fixed Picture 0.85x, Casement Crank 1.25x) and Exterior Color Finishes (White Vinyl 1.0x, Black Exterior 1.175x) scaling directly against master $/SF rates.
- **Exterior Trim & Capping Takeoff Engine**: Added dynamic linear foot (LF) exterior opening trim calculations for Windows and Exterior Doors:
  - Standard Nailing Fin ($0.00/LF)
  - 2" Vinyl Brickmold ($5.00/LF)
  - Aluminum Site-Brake Capping ($13.00/LF)
  - Vinyl Brickmold + Sub-Sill Nose ($7.00/LF)
- **Rate Customizer Integration**: Added editable material and labor rate fields for all exterior trim options in the Master Rate Customizer.
- **Universal Aperture Type Switcher & Inch Presets**: Integrated an Aperture Type switcher allowing instant conversion between door and window types, with inch-based dimension inputs (width/height in inches) and common architectural quick size presets.

### Fixed
- **Clean Bid Schedule Filtering**: Added dynamic zero-quantity (`quantity === 0`) and $0.00 value filtering across modal previews, PDF exports, HTML print documents, and CSV spreadsheets to suppress inactive trade line items and empty category headers.
- **Exterior Door Trim Cost Isolation**: Isolated exterior door trim calculations from window totals in `estimator.ts` so door trim changes register strictly under Exterior Doors in the MTO matrix.
- **Clean Canvas Label Formatting**: Formatted CAD canvas aperture labels in rounded whole inches (e.g., `D32"x80"`, `W36"x48"`) instead of raw unformatted floating-point feet.

## [2.6.0] - 2026-08-23

### Added
- **Independent Wall & Ceiling Drywall Thickness Selection**: Added room-level inspector dropdowns for Wall Drywall (`1/2" Standard`, `5/8" Type X Fire-Rated`, `1/2" Moisture Board / Greenboard`) and Ceiling Drywall (`1/2" Standard`, `5/8" Type X Fire-Rated`), mapped to independent rate keys in `DEFAULT_UNIT_COST_RATES`.
- **Resilient Channel (RC-1) Ceiling Grid Integration**: Added acoustic/fire ceiling metal framing calculation ($\text{Ceiling SF} \times 0.90\text{ LF/SF}$) with a master rate key (`resilientChannelPerLf`), set to toggle ON by default whenever ceiling drywall is enabled.
- **Dynamic Area-Based Window Pricing ($\text{\$/SF}$)**: Upgraded standard window stamps from flat unit costs to dynamic square-foot pricing with an automated $6.0\text{ SF}$ minimum billing floor per unit, maintaining independent linear feet perimeter calculations for interior/exterior casing trim.

### Fixed
- **Complete Rate Card Coverage**: Audited and restored missing rate fields (`switchDimmer`, `outlet240v`, `waterHeaterPerUnit`, and differentiated drywall thicknesses) across the customizer modal, print schedules, and subcontractor CSV exports.
- **Canvas Passive Event Listener Warnings**: Registered native `{ passive: false }` wheel and touch listeners in `CadCanvas.tsx` to prevent console `preventDefault` warnings during canvas pan and zoom interactions.
- **Vite Production Build Exports**: Exported `DEFAULT_UNIT_COST_RATES` explicitly from `estimator.ts` to resolve Rollup module resolution failures during production bundling.
- **Clean Bid Schedule Filtering**: Added dynamic zero-quantity and $0.00 value filtering across the report preview modal, PDF exports, HTML print documents, and CSV spreadsheets, automatically hiding unused line items and empty trade category headers.

## [2.5.0] - 2026-08-23

### Added
- **Subcontractor Rate CSV Export/Import & Category Timestamps**: Added trade-specific CSV export, print RFQ sheets, and CSV rate importing in `RateCustomizerModal` with independent per-category `categoryLastUpdated` timestamp tracking.
- **Granular Electrical Panel Amperage Tiers**: Added 6 distinct rate tiers (Main Panel 100A, 200A, 400A and Subpanel 60A, 100A, 125A) with dynamic configuration dropdowns in the Inspector card.
- **Lighting & Device Stamp Suite Expansion**: Added CAD stamps and rate models for 3-Way Switches ($3W), Wall Sconces/Interior Fixtures, Exterior Coach Lights, and Soffit/Eaves Downlights.
- **Itemized PDF & Print Take-Off Reports**: Updated `PrintReportModal.tsx` to itemize every active electrical device, light fixture, and panel tier with material/labor subtotals instead of collapsing them into summary rows.

### Fixed
- **Live MTO Matrix Cost Visibility**: Ensured all active electrical items and panel breakdown tiers display both unit counts and calculated dollar amounts ($) in the sidebar.
- **Electrical Panel Placement & Safety**: Resolved canvas placement white screen crash by adding default property initialization (`panelType: 'main'`, `panelAmperage: '200A'`) and fallback rate key lookups.
- **Sconce & Exterior Light Canvas Placement**: Fixed tool handlers in `CadCanvas.tsx` to enable direct canvas click placement for all light fixture stamps.
- **Passive Event Listener Fix**: Registered native { passive: false } event listeners on the canvas container for wheel and touchmove events to eliminate browser console preventDefault warnings during pan and zoom interactions.
- **Missing Rate Fields Sync**: Added missing switchDimmer, outlet240v, and waterHeaterPerUnit field configurations to RateCustomizerModal.tsx and the estimation engine, ensuring 100% field coverage across trade rate cards, print schedules, and CSV exports.

---

## [2.4.0] - 2026-08-22

### Added
- **Ceiling Profiles & Area Multipliers**: Added support for Flat (1.00x), Vaulted (1.18x), Tray (1.25x), Coffered (1.45x), and Custom ceiling profiles in the Room Face Properties inspector, automatically scaling ceiling drywall sheet and paint gallon takeoffs.
- **Marquee Box Selection**: Enabled click-and-drag box selection across canvas entities (walls, vertices, rooms, apertures, stamps, annotations) with multi-item group dragging.
- **SketchUp-Style Modifier Keys**: Integrated Shift (Toggle/Invert), Ctrl/Cmd (Add), and Ctrl+Shift/Cmd+Shift (Subtract) selection modifier behaviors.
- **CAD Clipboard Engine**: Added global keyboard shortcuts for Cut (`Ctrl+X`), Copy (`Ctrl+C`), Paste (`Ctrl+V`), Duplicate (`Ctrl+D`), and Delete (`Delete`/`Backspace`) with automatic UUID regeneration and spatial offsets.
- **Custom Canvas Context Menu**: Implemented a dark-themed, floating right-click context menu on the CAD canvas for rapid clipboard and item management.

### Fixed
- **Single-Click Room Inspector**: Preserved explicit single-room entity selection (`type: 'room'`) on single clicks without modifiers to immediately open the Room Face Properties card.
- **Initialization Order**: Reordered helper callbacks in `App.tsx` to resolve hoisting runtime exceptions during keyboard shortcut mounting.

---

## [2.3.0] - 2026-08-21

### Added
- **Global Master Rate Persistence**: Added `GET` and `POST` REST API routes (`planarmto/v1/rates`) to store tenant master unit pricing in `wp_usermeta` (`planarmto_global_rates`) with local fallback.
- **Enhanced Rate Customizer Modal**: Integrated "Sync Master", "Save as Master Template", and "Apply to Project" actions directly into `RateCustomizerModal`.
- **Top Header "+ New Project" Button**: Added a direct action button in the main header bar for instant canvas resets.
- **Two-Step Project Deletion**: Added a confirmation dialog overlay in `ProjectDirectoryModal` before deleting saved plans.

### Changed
- **Toolbar Streamlining**: Removed duplicate Settings, Rates, and Print buttons from `MtoMatrixPanel`, consolidating document controls exclusively into the Top Header Bar.
- **Default Startup View**: Set default app mounting state to open directly to a clean, interactive blank canvas.
- **Rate State Isolation**: Separated frozen project rate snapshots (`wp_planarmto_projects.project_state`) from active master rate templates (`wp_usermeta`).

### Fixed
- **Rate Hydration on Canvas Reset**: Fixed new project creation and canvas clearing so new drawings inherit active `masterRates` instead of static hardcoded defaults.
- **Project Deletion API Sync**: Fixed asynchronous deletion handling in `storage.ts` and `ProjectDirectoryModal` to ensure database records are removed upon confirmation.

---

## [2.1.1] - 2026-08-20

### Added
- **Beta Passcode Protection Gate**: Implemented an access gate (`PLANARMTO_BETA_PASSCODE`) restricting unauthenticated visitors to a guest sandbox environment behind a passcode.
- **Interactive Password Visibility Toggle**: Integrated an inline eye/eye-off SVG toggle button in `planarmto_serve_passcode_form()` to switch input types between hidden password and visible text.
- **Cache-Bypass Directives**: Added `nocache_headers()` and `define('DONOTCACHEPAGE', true)` in `planar-mto.php` to prevent SiteGround Optimizer and Nginx servers from caching guest access screens and redirect loops.

### Changed
- **Instant Guest Authentication**: Updated passcode validation in `planar-mto.php` to instantly hydrate `$has_access = true` and set the root cookie (`planarmto_guest_access`), rendering the React CAD app without relying on cached HTTP redirects.

---

## [2.1.0] - 2026-08-20

### Added
- **Multi-Tenant MySQL Database Storage**: Integrated custom `wp_planarmto_projects` database table using `dbDelta()` to persist CAD floor plans, project metrics, and user logs scoped strictly by WordPress `tenant_id` (`user_id`).
- **REST API Endpoint Engine**: Implemented `planarmto/v1` namespace with authenticated `GET`, `POST`, and `DELETE` endpoints for projects and user-specific company branding.
- **Async Storage Abstraction Layer**: Refactored `src/utils/storage.ts` with `wpFetch` and `isWP()` helpers, enabling seamless auto-switching between WordPress REST API persistence and browser `localStorage` fallbacks for local dev.
- **Directory Loading UI State**: Added asynchronous loading spinners in `ProjectDirectoryModal.tsx` for real-time visual feedback during database queries.

### Changed
- **Branding & Settings Hydration**: Updated `App.tsx`, `HeaderBar.tsx`, and `GlobalProjectSettingsModal.tsx` to handle async promise resolutions when loading company branding and custom rate profiles.

---

## [2.0.0] - 2026-08-20

### Added
- **WordPress Full-Page Endpoint Architecture**: Registered a custom rewrite rule (`/planarmto`) in `planar-mto.php` to serve the React CAD application on a clean, dedicated domain endpoint that bypasses WordPress themes, page builders (Elementor), and headers/footers.
- **WordPress Admin Dashboard Integration**: Added a dedicated WP Admin sidebar menu item ("PlanarMTO") rendering a management card with a single-click "Launch PlanarMTO" action button.
- **Automated Plugin Packaging Pipeline**: Added `scripts/zip-plugin.js` and the terminal command `npm run build:zip` to compile production assets and automatically bundle `planar-mto.zip` directly into the parent directory (`../planar-mto.zip`).
- **Dynamic Asset Resolution Engine**: Implemented direct HTML string replacement inside the `template_redirect` hook to map relative Vite asset paths (`./assets/`) to absolute WordPress plugin directory URLs (`plugin_dir_url`).

### Changed
- **Vite Build Base Path**: Updated `vite.config.ts` configuration to use relative asset pathing (`base: './'`).
- **Plugin Version**: Bumped version metadata to `2.0.0` across plugin headers and system files.

---

## [1.9.0] - 2026-08-17

### Added
- **2D Blueprint Underlay & Scale Calibration**: Integrated floor plan image import (`.png`, `.jpg`, `.webp`, `.svg`) with 2-point reference scale calibration (pixel-to-foot mapping), opacity controls, canvas position locking, and a persistent "Blueprint Options" control button in the header bar.
- **Bifold Closet Doors (Single & Double)**: Added 30" Single and 60" Double Bifold Door aperture presets featuring parametric chevron vector rendering, fold side controls (`flipSwing`), and trim takeoff calculations.
- **Cased Wall Openings / Archways**: Added `cased_opening` preset to create wall passages that deduct wall drywall and stud framing while preserving complete room polygon topology for flooring, ceiling, and net area calculations.
- **Pocket Door Slide Direction Toggle**: Added `pocketDirection` state property and UI toggle in `InspectorPanel.tsx` to flip the sliding pocket frame direction along the wall segment.
- **In-Place Project Overwrite Workflow**: Implemented `activeProjectId` tracking and in-place `localStorage` updates in `storage.ts`. Added keyboard shortcuts (`Ctrl+S` for Quick Save, `Ctrl+Shift+S` for Save As) and a reactive `isDirty` unsaved changes indicator (`*` and pulsing orange dot) in `HeaderBar.tsx`.

### Changed
- **Default Calculation Mode**: Set default project initialization and sample plan calculation mode to `'interior_finish'` (Drywall & Trade Focus).
- **Project Manager Persistence**: Saved projects now update their existing records in the project directory instead of creating duplicate timestamped entries.

### Fixed
- **Double Bifold Chevron Symmetry**: Fixed inverted normal vector calculations for `door_bifold_double`, ensuring both $30"$ leaf pairs fold symmetrically toward the same side of the wall.
- **Locked Underlay Access**: Ensured blueprint underlay opacity, visibility, and lock settings remain accessible via the header bar even when the image is locked on the canvas.

---

## [1.8.0] - 2026-08-16

### Added
- **Dynamic Foundation & Footing MTO Controls**: Integrated interactive room-level slab thickness, foundation wall height/thickness, and footing dimensions in `InspectorPanel.tsx`. Updated `estimator.ts` to dynamically evaluate Poured Concrete CY and Slab Insulation SF.
- **Contextual Header Bar Height Sync**: Bounded header wall height dropdown to be selection-aware—updates selected room `ceilingHeight` when a room is selected, or sets default height for new rooms when unselected. Added ceiling height input to `InspectorPanel.tsx`.
- **Max-Height Merge Inheritance**: Merging rooms via wall deletion now automatically inherits the maximum ceiling height (`Math.max(...parentHeights)`) across parent room polygons.
- **Multi-Corner Drag Anchoring & Magnetic Snapping**: Enabled room dragging via specific corner anchor nodes with multi-corner magnetic snapping (`calculateMultiCornerSnap()`) and visual snap ring indicators.
- **Orthogonal Rectangular Corner Resizing**: Constrained corner dragging on 4-node rectangular rooms to automatically adjust adjacent perpendicular nodes, preserving 90° wall joins without polygon skewing.
- **Automatic Wall Preset Thickness Sync**: Selecting wall presets (2x4 Partition, 2x6 Exterior, 10" Foundation) now instantly updates assembly thickness and exterior finish settings.

### Changed
- **Two-Phase Graph Topology Cleanup**: Implemented `mergeCoincidentNodes` (unifying node IDs within spatial threshold) followed by `deduplicateWalls` (merging shared wall segments and remapping room `wallIds` references). Joined $10'\times10'$ rooms now correctly collapse 8 walls to 7, reducing framing from $84.33\text{ LF}$ to $73.79\text{ LF}$.
- **Mode-Specific Trade Scoping**: Calibrated `estimator.ts` trade rules for *Interior Finish Mode* vs *Exterior Framing Mode* (handling $+t$ corner wraps for siding/sheathing, rim-to-rim subfloor decking, and eave/soffit projections).
- **Header Bar Snap Increment Integration**: Bounded all drawing, wall offset, node movement, and room resizing logic to strictly respect `state.settings.gridSnapSize` ($1'$, $6"$, $1"$).
- **Interior Face Hover Dimensioning**: Projected hover dimension overlays onto net interior face boundaries to measure clear distances from interior corners rather than centerline endpoints.

### Fixed
- **Orphan Node Cleanup**: Automatically purge degree-0 nodes from `state.nodes` when attached walls or rooms are deleted.
- **JSX Escape Render Crash**: Fixed React runtime render crash on the "Calculation Engine Mode" settings tab by removing raw LaTeX escape backslashes from JSX text nodes.

---

## [1.7.0] - 2026-08-16

### Added
- **Wall Justification System**: New `interior_face` default mode allows for true interior clear space drafting by pushing nodes outward by $+t/2$ using full assembly thickness.

### Changed
- **Dual-Geometry Pipeline Transition**: Refactored the MTO estimator to a Dual-Geometry pipeline, decoupling structural framing from architectural finish surfaces.
- **Precision OSB Subfloor Decking**: Subfloor now accurately calculates to the outer structural rim joist face instead of matching interior flooring.

### Fixed
- **Assembly Synchronization**: Synchronized wall thickness properties ($t/2$) between node expansion and inset shrinkage to prevent 1-inch estimation gaps.
- **Numerical Stability Patch**: Resolved IEEE 754 floating-point "dust" and grid-snap drift in 1-inch snap modes by enforcing pre-expansion inch-rounding and 4-decimal math utility limits.
- **Reactive Global State**: Wall Height global dropdown state is now fully reactive and instantly updates interior drywall matrix calculations.
- **Canvas Fidelity**: Canvas room text labels and wall dimensions now perfectly reflect net interior clear area and exact face-to-face dimensions.

---

## [1.6.1] - 2026-08-16

### Fixed
- **Foundation Footprint Leakage Patch**:
  - Eliminated **Ceiling Drywall & Paint Leak**: Rooms bounded by foundation walls now correctly report $0\text{ sq ft}$ for ceiling finishes.
  - Eliminated **OSB Subfloor Decking Leak**: Foundation rooms are now excluded from wood subfloor rollups, correctly assuming concrete slab construction.
  - Eliminated **Auto-Derived Roofing Leak**: Foundation-only footprints no longer contribute to automatic roofing area projections.
  - Eliminated **Flooring Package Leak**: Foundation rooms with polished concrete finishes are now excluded from interior finish flooring rollups.
- **Baseboard Deduction Correction**: Ensured foundation wall lengths are strictly subtracted from room perimeters for baseboard take-offs.

### Added
- **Explicit Foundation Engine (Iteration 12)**:
  - Shifted to explicit, foundation-driven estimation.
  - New **Foundation Dimensions** (Wall Height, Footing Width/Thickness, Slab Thickness) in Inspector Panel.
  - Foundation walls now automatically stripped from: Net Drywall, Insulation, Siding, Baseboard, and Stud Framing.
  - Concrete volume (CY) is now calculated strictly from explicit foundation wall and room parameters.
- **Automatic Foundation Room Detection**: New rooms formed by foundation walls automatically preset to "Basement / Foundation Space" with uncoated polished concrete and no ceiling drywall.

### Updated
- **Documentation**: Synchronized `README.md` and `SYSTEM_BIBLE.md` with explicit foundation logic and material exclusion rules.

---

## [1.5.0] - 2026-08-16

### Added
- **Pre-Drafting Tool Selectors (Wall Pen & Room Box)**:
  - New **Active Wall Type Preset Selector** in the CAD tool palette.
  - Supported Presets: **Interior Partition (2x4)**, **Exterior Wall (2x6)**, and **Foundation Wall (10")**.
  - Drafting workflow optimization: Newly drawn walls and 4-wall boxes now inherit selected assembly properties (thickness, framing, and cladding) instantly upon creation.
- **Repository Maintenance Protocol**:
  - Established a mandatory documentation synchronization rule.
  - Automated updates for `README.md`, `SYSTEM_BIBLE.md`, and `CHANGELOG.md` following feature completion.

---

## [1.4.0] - 2026-08-16

### Added
- **Financial Multipliers & Waste Factor Controls**:
  - Global project Waste/Scrap % factor applied directly to material and labor quantities.
  - Commercial Markups: Project Management, Project Contingency, Company Overhead, and Company Profit percentages.
  - New "Waste & Markups" settings tab for granular financial control.
- **Smart Wall Assembly Defaults**:
  - Intelligent preset logic based on Wall Framing Type selection in the Inspector Panel.
  - **Foundation Wall**: New framing type with 10" default thickness and damp-proofing label logic.
  - **Partition 2x4**: Automatically defaults exterior cladding skin to "None".
  - **Exterior 2x6**: Automatically defaults assembly thickness to 6.5".
- **Hierarchical Financial Rollup**:
  - New rollup hierarchy in MTO Matrix and PDF Reports: Base Direct Cost (w/ Waste) -> Indirect Costs -> Gross Margin -> Contractor Grand Total / Bid Price.

### Updated
- **Cost Estimation Engine**: Refactored `estimator.ts` to support global settings injection for waste and markup calculations.
- **Documentation**: Updated `README.md`, `SYSTEM_BIBLE.md`, and `CHANGELOG.md` with latest feature specifications and mathematical formulations.

---

## [1.3.0] - 2026-08-15

### Added
- **Direct Client-Side PDF Generation (`pdfGenerator.ts`)**: Integrated `jspdf` and `html2canvas` pipeline to stream and save multi-page PDF documents directly to the client's device without requiring a physical printer connection or pop-up blocker permissions.
- **In-App Project Directory Manager (`ProjectDirectoryModal.tsx`)**:
  - Multi-project persistent storage inside browser `localStorage`.
  - Live metric summaries for each saved project (Room count, Gross SF, Estimated Material + Labor total).
  - Project search, duplication, inline renaming, JSON archive export, and single-click workspace loading.
  - Automatic background draft recovery banner.
- **Global Company Branding Persistence (`storage.ts`)**:
  - Saved company name, address, phone, email, lead estimator, and logo data URL in `localStorage`.
  - Automatic hydration of branding on new blank project creation and template selection.
- **Comprehensive System Documentation**:
  - Created `README.md`, `CHANGELOG.md`, and `SYSTEM_BIBLE.md`.

### Fixed
- **Print / Save PDF Action Handler**: Fixed unresponsive button behavior by providing direct "Download / Save PDF" execution with high-resolution canvas scaling (`scale: 1.8`) and isolated iframe print fallback.
- **HTML Export Data Completeness**:
  - Restored Material Unit Rates and Labor Unit Rates columns for every line item in the exported HTML document.
  - Pushed the complete Room Finish Schedule (Flooring type, Ceiling drywall, Wall paint, Baseboard LF) into the exported standalone HTML file.
- **Room Finish Schedule Data Mapping Bug**: Fixed issue where Ceiling Drywall incorrectly displayed as "No" for all rooms despite being enabled in room properties.
- **Blank Canvas Branding Wipe**: Prevented company branding and firm credentials from being cleared when switching or clearing canvas state.

---

## [1.2.0] - 2026-08-14

### Added
- **Trade Category Inclusions & Cost Toggles**:
  - Real-time toggling of 7 construction divisions: Architectural Finishes, Carpentry & Structural Framing, Fenestration & Enclosures, Electrical & Life Safety, Plumbing & Civil Infrastructure, Concrete Foundations, and Roofing & Building Envelope.
  - Individual item exclusion checkboxes with instantaneous real-time recalculation.
- **Global Project Settings Modal (`GlobalProjectSettingsModal.tsx`)**:
  - Wall height cascading across all existing wall segments.
  - Default slab thickness, roof pitch multiplier, waste factors, and stud spacing selection.
  - Full company branding and logo image asset uploader.
- **Material & Labor Unit Rate Customizer (`RateCustomizerModal.tsx`)**:
  - Granular split rate controls for materials ($) and labor ($) across every single line item.
  - Quick-preset adjustments (+10%, +25%, -10%, Reset to Default).

---

## [1.1.0] - 2026-08-13

### Added
- **Parametric Aperture & Stamp Hosting**:
  - Doors (Passage, Pocket, Exterior Entry, Overhead Garage) and Windows hosted along wall vectors.
  - Plumbing, electrical, and appliance stamps with dynamic clearance envelopes and fixture-to-wall snapping.
- **Deck & Hardscape Modeling**:
  - Outer structural zones calculating composite decking, ledger boards, deck footings, 2x8 joists, and concrete driveway paving.
- **Dimensioning & Annotation Tools**:
  - Aligned linear dimension strings and text leader callouts on canvas.

---

## [1.0.0] - 2026-08-12

### Added
- **Core 2D CAD Canvas Engine**:
  - Planar Straight Line Graph (PSLG) node and wall vertex management.
  - Half-edge face cycle traversal and Shoelace formula polygon area calculation.
  - Real-time collinear node snapping and 90° Ortho mode lock.
  - 3 pre-built architectural templates: Modern 2-Bedroom Rancher, Studio Living Suite, and 2-Bay Garage Workshop.
