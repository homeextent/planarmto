# PlanarMTO Coding Agent Transition and Completion Package

The [material takeoff and reporting architecture](../SYSTEM_BIBLE.md#material-takeoff-reporting-and-pricing-boundaries) and [roadmap](../ROADMAP.md) govern current scope and milestone sequencing. Earlier transition and validation records follow the current handoff.

## Current release checkpoint (`v2.21.0`)

**PlanarMTO `v2.21.0`** (`staging` application baseline `641b485a3a94f16b805b6cd527cca383646aa8ec`) succeeds live production release **`v2.20.0`** (`main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`, tag `v2.20.0`, [PR #83](https://github.com/homeextent/planarmto/pull/83)–[PR #84](https://github.com/homeextent/planarmto/pull/84)) following four integrated feature PRs: **Material Catalogue CSV Export Filename Standardization (`catalog_planarmto_current.csv`)** ([PR #85](https://github.com/homeextent/planarmto/pull/85) `29dbe63`), **Priority 1 Site Deck & Porch Structural Framing** ([PR #86](https://github.com/homeextent/planarmto/pull/86) `d421eb9`), **Site Deck Height Above Ground (`16"` default) & One-Shot `>= 24"` Neutral Guardrail Auto-Flip** ([PR #87](https://github.com/homeextent/planarmto/pull/87) `8ee4189`), and **Site Shared Utility Trench & Service Lines** ([PR #88](https://github.com/homeextent/planarmto/pull/88) `641b485a3a94f16b805b6cd527cca383646aa8ec`).

| Reference | Identity |
| --- | --- |
| Current release baseline (`v2.21.0`, schema `v3`) | `staging` `641b485a3a94f16b805b6cd527cca383646aa8ec` (retained `chore/catalog-export-filename` @ `67ef32b`, `feature/site-deck-structural-framing` @ `e33cbbc`, `feature/deck-height-above-ground` @ `f812c21`, `feature/site-shared-utility-trench` @ `a48b114`) |
| Live production `main` (`PR #84` merge, tag `v2.20.0`) | `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d` (`v2.20.0`, schema `v3`) |
| Master Material Catalogue & CSV Contract | **`213` canonical variants** (indices `0..197` preserved byte-for-byte — `114` core retail-sync keys + `43` Site + `6` Foundation CMU/Piers + `21` Floor Wet-Room & Tile + `14` Site Deck Framing — plus `15` Site Shared Utility Trench Service Lines, zero `unmapped::`); protected 20-column TIG Estimating CSV handoff contract intact |
| Verified CI Baseline (`Validate PlanarMTO`) | **19 mandatory Node test suites (`571/571`) + 14 Playwright Chromium spec files (`84/84`) = `655/655` + Stage 5 isolated WordPress integration** |
| Deferred / not-yet-shipped roadmap items | **Priority 2 MEP (`MEP Equipment & Plumbing Trim Schedules`)**, **Deck Stair Openings**, **`fix/floor-selection-ux-polish`**, Floor Stairs Landings & Turns (`feature/floor-stairs-landings`) + 2D Path-Drawn Railing Tool, Cabinetry & Architectural Millwork, Copy Perimeter from Floor (`feature/copy-perimeter-from-floor`), Floor Electrical Wiring Diagrams (`feature/floor-electrical-wiring-diagrams`), `EXT-AUTH-R1-B`, `ELEV-R1-D`, `UWS-DRF-01`, and `ROOF-DER-03` |

## Prior production checkpoint (`v2.19.0`)

**PlanarMTO `v2.19.0`** (`staging` application baseline `7b61e2e608fa38a248374f79370e1fb8d1bedefd`) succeeds prior production release **`v2.18.0`** (`6c24d011b1bcb26be24601628d59c7cc4657638b`, annotated tag `v2.18.0` `b61a279`) following six integrated feature PRs: **Takeoff CSV `ELEV-PHOTO-R1` Provenance & TIG Estimating Handoff Contract** ([PR #73](https://github.com/homeextent/planarmto/pull/73) `63a9456`), **`CAD-EDIT-R1` Foundation & Roof Rigid `Select & Move`, Scoped Roof `Edit vertex` & Idle `Dimensions` Cleanup** ([PR #74](https://github.com/homeextent/planarmto/pull/74) `2e5145e`), **Site Workspace Phase 1 & Earthworks Migration (`SITE-C1D-A`)** ([PR #75](https://github.com/homeextent/planarmto/pull/75) `c824233`), **Site Workspace Phase 2 (`SITE-C1D-B`)** ([PR #76](https://github.com/homeextent/planarmto/pull/76) `f082783`), **Continuous Open Polylines for Standalone Site Linear Tools (`SITE-POLY-R1`)** ([PR #77](https://github.com/homeextent/planarmto/pull/77) `b6266a7`), and **Foundation CMU Block Walls & Helical Piers (`FND-BLK-PIER-R1`)** ([PR #78](https://github.com/homeextent/planarmto/pull/78) `7b61e2e`).

| Reference | Identity |
| --- | --- |
| Current release baseline (`v2.19.0`, schema `v3`) | `staging` `7b61e2e608fa38a248374f79370e1fb8d1bedefd` (retained `feature/takeoff-csv-photo-provenance` @ `07e8e26`, `feature/cad-edit-r1` @ `af97793`, `feature/site-c1d-earthworks` @ `3fa5796`, `feature/site-c1d-phase2` @ `e040543`, `feature/site-poly-r1` @ `e68a01b`, `feature/foundation-block-and-piers` @ `5a1582d`) |
| Prior production `main` (`PR #72` merge, tag `v2.18.0` `b61a279`) | `6c24d011b1bcb26be24601628d59c7cc4657638b` (`v2.18.0`, schema `v3`) |
| Master Material Catalogue & CSV Contract | **`163` canonical variants** (`114` original retail-sync keys preserved byte-for-byte + `43` Site + `6` Foundation CMU/Piers, zero `unmapped::`); protected 20-column TIG Estimating CSV handoff contract intact |
| Verified CI Baseline (`Validate PlanarMTO`) | **19 mandatory Node test suites (`556/556`) + 14 Playwright Chromium spec files (`79/79`) = `635/635` + Stage 5 isolated WordPress integration** |
| Deferred / separately gated roadmap items | **Copy Perimeter from Floor** (`feature/copy-perimeter-from-floor`), Floor wet-room/tile packages, Floor plumbing fixture detail, Floor stair landings, Floor electrical wiring diagrams, `EXT-AUTH-R1-B`, `ELEV-R1-D`, Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), and `ROOF-DER-03` |

## Prior production checkpoint (`v2.18.0` production release closeout)

**PlanarMTO `v2.18.0`** is live in production on `main` (`6c24d011b1bcb26be24601628d59c7cc4657638b`, annotated tag `v2.18.0` `b61a279`) following five integrated feature PRs since `v2.17.0` (**Stage 1 Shared 2D Drafting Core** [PR #66](https://github.com/homeextent/planarmto/pull/66) `90fc929`, **Stage 2 Foundation Option B 2D Wall-Graph Engine & Modular UI** [PR #67](https://github.com/homeextent/planarmto/pull/67) `6db70c1`, **Foundation Wall Trace Justification & `C.2` Concrete Split** [PR #68](https://github.com/homeextent/planarmto/pull/68) `303abe1`, **Stage 3 Roof Floor-Style UI Overhaul** [PR #69](https://github.com/homeextent/planarmto/pull/69) `ef44d5f`, and **Roof Option B & Click-an-Edge Hip ↔ Gable Flip** [PR #70](https://github.com/homeextent/planarmto/pull/70) `ef83724`), version/changelog/CI prep [PR #71](https://github.com/homeextent/planarmto/pull/71) (`5e553c0`), and production promotion [PR #72](https://github.com/homeextent/planarmto/pull/72) (`6c24d01`). SiteGround deployment succeeded and owner confirmed live production verification passed on `https://theinnovativegroup.ca/planarmto/` (WordPress Admin Plugins verified at **PlanarMTO `2.18.0`**, December 28, 2026). Zero unmerged local or remote branches exist.

| Reference | Identity |
| --- | --- |
| Live production `main` (`PR #72` merge, tag `v2.18.0` `b61a279`) | `6c24d011b1bcb26be24601628d59c7cc4657638b` (`v2.18.0`, schema `v3`) |
| SiteGround deployment (`Deploy Production Plugin`) | Run [`52340768625`](https://github.com/homeextent/planarmto/actions/runs/52340768625) · succeeded |
| Current `staging` application baseline (`PR #73` merge) | `63a9456874cb5a8309e0e1a49583bf0cd4c11d3a` (`feature/takeoff-csv-photo-provenance` @ `07e8e26` retained; `v2.18.0` prep `PR #71` @ `5e553c053000d0a67d3d6b5567e8e45ad5bad449`, `feature/cad-shared-drafting-core` @ `e136e79`, `feature/foundation-2d-wall-graph` @ `b552fc1`, `origin/feature/roof-floor-style-overhaul` @ `7853594`, `release/v2.18.0` @ `66c256b`) |
| Release qualification CI (`Validate PlanarMTO`) | PR #71 [`52337759211`](https://github.com/homeextent/planarmto/actions/runs/52337759211) / `staging` [`52338926798`](https://github.com/homeextent/planarmto/actions/runs/52338926798), PR #72 [`52340038117`](https://github.com/homeextent/planarmto/actions/runs/52340038117) · **18 Node suites (`539` Node) + `73` Chromium = `612/612` + isolated WP integration** |
| Owner live production acceptance | Live verification PASSED on `https://theinnovativegroup.ca/planarmto/` (WP Admin Plugins verified at **PlanarMTO `2.18.0`**, December 28, 2026) |
| Next queued feature on `staging` | **Copy Perimeter from Floor** (and remaining separately gated post-overhaul enhancements) |
| Owner-deferred / separately gated future enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `ROOF-DER-03`, and Site `C.1D` |

## Prior production checkpoint (`v2.17.0` production release closeout)

**PlanarMTO `v2.17.0`** is live in production on `main` (`600f2ef02c748e04ef702a0de7daf87a006229e6`, tag `v2.17.0`) following six integrated PRs since `v2.16.3` (**Exterior Envelope Authority UX Simplification** [PR #58](https://github.com/homeextent/planarmto/pull/58) `68b0683`, **`IMPORT-UX-R1`** [PR #59](https://github.com/homeextent/planarmto/pull/59) `2f2e86f`, **`ELEV-PHOTO-R1-A` & `R1-B`** [PR #60](https://github.com/homeextent/planarmto/pull/60) `fc26dfd` & [PR #61](https://github.com/homeextent/planarmto/pull/61) `17afa7d`, **`START-UX-R1`** [PR #62](https://github.com/homeextent/planarmto/pull/62) `b6aaaf4`, and **Floor HUD `HVAC & Mechanical` Layer** [PR #63](https://github.com/homeextent/planarmto/pull/63) `409ab7c`), version/docs bump [PR #64](https://github.com/homeextent/planarmto/pull/64) (`57395c7`), and production promotion [PR #65](https://github.com/homeextent/planarmto/pull/65) (`600f2ef`). SiteGround deployment succeeded and owner confirmed live smoke tests passed on `https://theinnovativegroup.ca/planarmto/`. Zero unmerged local or remote branches exist.

| Reference | Identity |
| --- | --- |
| Live production `main` (`PR #65` merge, tag `v2.17.0`) | `600f2ef02c748e04ef702a0de7daf87a006229e6` (`v2.17.0`, schema `v3`) |
| SiteGround deployment (`Deploy Production Plugin`) | Run [`49630519008`](https://github.com/homeextent/planarmto/actions/runs/49630519008) · succeeded |
| Release `staging` application baseline (`PR #64` merge) | `57395c7` (retained `refactor/simplify-exterior-envelope-authority` @ `a9c16bb`, `feature/import-ux-r1` @ `2ae0430`, `feature/elev-photo-r1-a` @ `a2fa293`, `feature/elev-photo-r1-b` @ `f7ada08`, `feature/start-project-and-header-ux` @ `b33a3e9`, `feature/floor-hud-hvac-layer` @ `4261979`, `release/v2.17.0` @ `e7f3a68`) |
| Release qualification CI (`Validate PlanarMTO`) | PR #63 [`49618981840`](https://github.com/homeextent/planarmto/actions/runs/49618981840) / `staging` [`49620833540`](https://github.com/homeextent/planarmto/actions/runs/49620833540), PR #64 [`49625566398`](https://github.com/homeextent/planarmto/actions/runs/49625566398) / `staging` [`49628733887`](https://github.com/homeextent/planarmto/actions/runs/49628733887), PR #65 [`49628837479`](https://github.com/homeextent/planarmto/actions/runs/49628837479) · **16 Node suites (`664` Node) + `204` Chromium = `868/868` + isolated WP integration** |
| Owner live production acceptance | Live smoke check PASSED on `https://theinnovativegroup.ca/planarmto/` (December 15, 2026) |
| Owner-deferred / separately gated future enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `OST-C`, `ROOF-DER-03`, and Site `C.1D` |

## Prior production checkpoint (`v2.16.3` production release closeout)

**PlanarMTO `v2.16.3`** is live in production on `main` (`7ae71ffd3e12eb2889b82ba3e1b948d6a6e26ed1`, tag `v2.16.3`) following **`RETAIL-SYNC-R1` (`v2.16.2`)** ([PR #52](https://github.com/homeextent/planarmto/pull/52) `d79345e` → [PR #54](https://github.com/homeextent/planarmto/pull/54) `516d7f0`, Deploy Run [`49141690388`](https://github.com/homeextent/planarmto/actions/runs/49141690388)) and **2-Tier Canonical Retail Pricing Resolution & Default Feed URL Update** ([PR #55](https://github.com/homeextent/planarmto/pull/55) `6def066`, version bump [PR #56](https://github.com/homeextent/planarmto/pull/56) `0a4931d`, and production promotion [PR #57](https://github.com/homeextent/planarmto/pull/57) `7ae71ff`). SiteGround deployment succeeded and owner confirmed live smoke tests passed on `https://theinnovativegroup.ca/planarmto/`. Zero unmerged local or remote branches exist.

| Reference | Identity |
| --- | --- |
| Live production `main` (`PR #57` merge, tag `v2.16.3`) | `7ae71ffd3e12eb2889b82ba3e1b948d6a6e26ed1` (`v2.16.3`, schema `v3`) |
| SiteGround deployment (`Deploy Production Plugin`) | Run [`49169840077`](https://github.com/homeextent/planarmto/actions/runs/49169840077) · succeeded |
| Release `staging` application baseline (`PR #56` merge) | `0a4931dcb41cdd384ab1fd75bcb56b9dc6f03640` (retained `feature/retail-sync-r1` @ `5cc7ba9`, `release/v2.16.2` @ `fcdb4d0`, `feature/canonical-pricing-resolution` @ `abed551`, `release/v2.16.3` @ `6afddf9`) |
| Release qualification CI (`Validate PlanarMTO`) | PR #55 [`49154844793`](https://github.com/homeextent/planarmto/actions/runs/49154844793) / `staging` [`49163411700`](https://github.com/homeextent/planarmto/actions/runs/49163411700), PR #56 [`49167736271`](https://github.com/homeextent/planarmto/actions/runs/49167736271) / `staging` [`49168764306`](https://github.com/homeextent/planarmto/actions/runs/49168764306), PR #57 [`49168790298`](https://github.com/homeextent/planarmto/actions/runs/49168790298) · 652 Node (15 suites) + 196 Chromium = 848/848 + isolated WP integration |
| Owner staging & live production acceptance | Staging `npm run preview` 4-wall box `Complete (15/15 priced)` at `$24,717.78` and live production smoke check PASSED on `https://theinnovativegroup.ca/planarmto/` (December 13, 2026) |
| Owner-deferred / separately gated future enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `OST-C`, `ROOF-DER-03`, and Site `C.1D` |

## Prior production checkpoint (`v2.16.1` production release closeout)

**PlanarMTO `v2.16.1`** is live in production on `main` (`437f79cf3f8ec447adcfe4141bfc9db189673da2`, tag `v2.16.1`) following C.2C Material Catalogue Seed Alignment [PR #49](https://github.com/homeextent/planarmto/pull/49) (`de1f2750a6a75a9d85dab9b28d2ea4e1ef066b0b`), version bump [PR #50](https://github.com/homeextent/planarmto/pull/50) (`994611f792594d051dbc7f55f20d067a109b7a09`), and production promotion [PR #51](https://github.com/homeextent/planarmto/pull/51). SiteGround deployment succeeded and owner verified the live 114-row Material Catalogue CSV export on `https://theinnovativegroup.ca/planarmto/`. Zero unmerged local or remote branches exist.

| Reference | Identity |
| --- | --- |
| Live production `main` (`PR #51` merge, tag `v2.16.1`) | `437f79cf3f8ec447adcfe4141bfc9db189673da2` (`v2.16.1`, schema `v3`) |
| SiteGround deployment (`Deploy Production Plugin`) | Run [`48863939483`](https://github.com/homeextent/planarmto/actions/runs/48863939483) · succeeded |
| Release `staging` application baseline (`PR #50` merge) | `994611f792594d051dbc7f55f20d067a109b7a09` (retained `feature/c2c-catalogue-seed-alignment` @ `922c1b16f20c9da895a043755d09df2f3b292fe9`, `release/v2.16.1` @ `a48881d2a150e9d450d1def9d5e256fef7b5bf5c`) |
| Release qualification CI (`Validate PlanarMTO`) | PR #49 [`48630708662`](https://github.com/homeextent/planarmto/actions/runs/48630708662) / [`48633806638`](https://github.com/homeextent/planarmto/actions/runs/48633806638), PR #50 [`48790932452`](https://github.com/homeextent/planarmto/actions/runs/48790932452), `staging` [`48857630157`](https://github.com/homeextent/planarmto/actions/runs/48857630157), PR #51 [`48857669672`](https://github.com/homeextent/planarmto/actions/runs/48857669672) · 648 Node (15 suites) + 195 Chromium = 843/843 + isolated WP integration |
| Owner live production acceptance | Live 114-row Material Catalogue CSV export verified on `https://theinnovativegroup.ca/planarmto/` (December 13, 2026; 0 `unmapped::` / `Site & Manual` rows) |
| Owner-deferred / separately gated future enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), external supplier sync / HD Price Scraper adaptation, `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `OST-C`, `ROOF-DER-03`, and Site `C.1D` |

## Prior production checkpoint (`v2.16.0` production release closeout)

**PlanarMTO `v2.16.0`** is live in production on `main` (`a958ef6c8da41d195801584fd8e2106fe54ded9e`, tag `v2.16.0`) following version bump [PR #47](https://github.com/homeextent/planarmto/pull/47) (`11cfa3d9f0f479fc8504fe760cfc0c0633afc633`) and production promotion [PR #48](https://github.com/homeextent/planarmto/pull/48). Owner confirmed live smoke tests passed on `https://theinnovativegroup.ca/planarmto/`. Zero unmerged local or remote branches exist.

| Reference | Identity |
| --- | --- |
| Live production `main` (`PR #48` merge, tag `v2.16.0`) | `a958ef6c8da41d195801584fd8e2106fe54ded9e` (`v2.16.0`, schema `v3`) |
| SiteGround deployment (`Deploy Production Plugin`) | Run [`48205565892`](https://github.com/homeextent/planarmto/actions/runs/48205565892) · Job `147968477893` · succeeded in 35s + Dynamic Cache flush |
| Release `staging` application baseline (`PR #47` merge) | `11cfa3d9f0f479fc8504fe760cfc0c0633afc633` (retained `release/v2.16.0` @ `15e491963055ac9f051952ab4af160fcb6a60e66`) |
| Release qualification CI (`Validate PlanarMTO`) | PR #47 [`48193222609`](https://github.com/homeextent/planarmto/actions/runs/48193222609), `staging` [`48204096231`](https://github.com/homeextent/planarmto/actions/runs/48204096231), PR #48 [`48204198523`](https://github.com/homeextent/planarmto/actions/runs/48204198523) · 647 Node (15 suites) + 195 Chromium = 842/842 + isolated WP integration |
| Owner live production acceptance | Live smoke tests PASSED on `https://theinnovativegroup.ca/planarmto/` (December 8, 2026) |
| Owner-deferred / separately gated future enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), external supplier sync / HD Price Scraper adaptation, `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `OST-C`, `ROOF-DER-03`, and Site `C.1D` |

## Prior staging checkpoint (Pre-release governance & UWS polish closeout)

Following `C.2A`–`C.2C` ([PR #38](https://github.com/homeextent/planarmto/pull/38)–[PR #40](https://github.com/homeextent/planarmto/pull/40)), **Pre-Production QA Batch 1 & 2** ([PR #41](https://github.com/homeextent/planarmto/pull/41), [PR #42](https://github.com/homeextent/planarmto/pull/42)) and **Platform-Wide UWS Standardization & Workspace Bar Polish** (`UWS-GUI-15` [PR #43](https://github.com/homeextent/planarmto/pull/43), `UWS-ANN-01` [PR #44](https://github.com/homeextent/planarmto/pull/44), `UWS-SEL-01` [PR #45](https://github.com/homeextent/planarmto/pull/45), and Workspace Bar Polish & Pre-`v2.16.0` Banner Cleanup [PR #46](https://github.com/homeextent/planarmto/pull/46)) are integrated and verified on `staging`. Zero unmerged local or remote branches exist.

| Reference | Identity |
| --- | --- |
| Integrated staging application baseline (`PR #46` merge) | `ab132a80b022b0bf90b609d859c7bb7d37c6f09f` |
| Retained `QA Batch 1–2` branches (`PR #41` → `040601e`, `PR #42` → `10e436d`) | `fix/qa-batch1-aperture-drag-viewport-inputs` @ `8532c615a8dffdeb7a22eeaa1d56535f82707937` · `feature/qa-batch2-materials-and-pdf-budget` @ `525fd242f2e39262682dcd5234a43f37ace3c701` |
| Retained `UWS-GUI-15` feature branch (`feature/uws-palette-symmetry`, PR #43 → `7f755da13d7b05621e58d4b914b31015863da6ee`) | `19ed6a76a298b1da45edee84501e97e0b26e7077` · CI [`48154193843`](https://github.com/homeextent/planarmto/actions/runs/48154193843) & [`48156415517`](https://github.com/homeextent/planarmto/actions/runs/48156415517) (647 Node + 190 Chromium = 837/837 + WP) |
| Retained `UWS-ANN-01` feature branch (`feature/uws-ann-01-text-label`, PR #44 → `9b2e64a123256309bfe29754f0ac5d696c14a1bd`) | `d14e049add4daa33723e7bb8cf7d36792b1ced8c` · CI [`48166389204`](https://github.com/homeextent/planarmto/actions/runs/48166389204) & [`48168605724`](https://github.com/homeextent/planarmto/actions/runs/48168605724) (647 Node + 191 Chromium = 838/838 + WP) |
| Retained `UWS-SEL-01` feature branch (`feature/uws-sel-01-select-move`, PR #45 → `89a9bbaef9759763b60d61f11b10c86fab9911f2`) | `0dbe26a641fd6f79e44d3ab096cc81956fe530e0` · CI [`48176832983`](https://github.com/homeextent/planarmto/actions/runs/48176832983) & [`48178563332`](https://github.com/homeextent/planarmto/actions/runs/48178563332) (647 Node + 194 Chromium = 841/841 + WP) |
| Retained `Workspace Bar Polish` branch (`feature/uws-workspace-bar-polish`, PR #46 → `ab132a80b022b0bf90b609d859c7bb7d37c6f09f`) | `11f36d5d9752f6ed5f8f4256486c21435f326e72` |
| Pre-merge CI (`PR #46`, `Validate PlanarMTO`) | Run [`48187256831`](https://github.com/homeextent/planarmto/actions/runs/48187256831) · Job `147905503168` · 647 Node (15 suites) + 195 Chromium = 842/842 + isolated WP integration |
| Post-merge `staging` CI (`PR #46`, `Validate PlanarMTO`) | Run [`48188779626`](https://github.com/homeextent/planarmto/actions/runs/48188779626) · Job `147910797734` · 647 Node (15 suites) + 195 Chromium = 842/842 + isolated WP integration |
| Next active priority gate | **Integrated acceptance and separately authorized production promotion (`v2.16.0`)** |
| Owner-deferred / separately gated enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), external supplier sync / HD Price Scraper adaptation, `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `OST-C`, `ROOF-DER-03`, and Site `C.1D` |
| Protected production `main` | `0423cb605d99d32b6a537f01e7115157388b9ccd` (`v2.15.1`, schema `v3`) |

## Prior staging checkpoint (`C.2A`–`C.2C` closeout)

Following `C.1E` Floor closeout (V13), `UTM-R1` ([PR #21](https://github.com/homeextent/planarmto/pull/21)), `PDF-ASSIGN-R1` ([PR #23](https://github.com/homeextent/planarmto/pull/23)), `RIM-ENV-R1` ([PR #25](https://github.com/homeextent/planarmto/pull/25)), `GABLE-ENV-R1` ([PR #28](https://github.com/homeextent/planarmto/pull/28)), `ELEV-R1-A`–`C` ([PR #33](https://github.com/homeextent/planarmto/pull/33), [PR #34](https://github.com/homeextent/planarmto/pull/34), [PR #35](https://github.com/homeextent/planarmto/pull/35)), `EXT-AUTH-R1-A` ([PR #36](https://github.com/homeextent/planarmto/pull/36)), and `UX-POLISH-R1` ([PR #37](https://github.com/homeextent/planarmto/pull/37)), the complete **`C.2` Dedicated Consolidated Material Takeoff Reporting, Material Catalogue & Optional Pricing** programme is integrated on `staging` across **`C.2A`** ([PR #38](https://github.com/homeextent/planarmto/pull/38)), **`C.2B`** ([PR #39](https://github.com/homeextent/planarmto/pull/39)), and **`C.2C`** ([PR #40](https://github.com/homeextent/planarmto/pull/40)).

| Reference | Identity |
| --- | --- |
| Integrated staging application baseline (`C.2C` PR #40 merge) | `bd04a8338045b50a70a9192797aece45d405bf7d` |
| Retained `C.2A` feature branch (`feature/c2a-takeoff-reporting`, PR #38 → `50a1cc5a7e93e2eeae6d72590de091c5fc720028`) | `ec991dd7db5bbd5648ad4109665dd00d65b8f41c` · CI [`47868188215`](https://github.com/homeextent/planarmto/actions/runs/47868188215) & [`47870722197`](https://github.com/homeextent/planarmto/actions/runs/47870722197) (631 Node + 185 Chromium = 816/816 + WP) |
| Retained `C.2B` feature branch (`feature/c2b-material-catalogue-pricing`, PR #39 → `ca399c00001af407c4804d350aea625cbc0d5890`) | `a71772c079241833a32890b64805b7d8f1c401a5` · CI [`47884069861`](https://github.com/homeextent/planarmto/actions/runs/47884069861) & [`47890588576`](https://github.com/homeextent/planarmto/actions/runs/47890588576) (636 Node + 186 Chromium = 822/822 + WP) |
| Retained `C.2C` feature branch (`feature/c2c-catalogue-and-settings`, PR #40 → `bd04a8338045b50a70a9192797aece45d405bf7d`) | `1fe03441a2327adf39d467671b110cb42c5b069c` |
| Owner practical acceptance (local production preview) | `PA-C2-01`–`PA-C2-06` (`C.2A`), `PA-C2B-01`–`PA-C2B-07` (`C.2B`), `PA-C2C-01`–`PA-C2C-05` (`C.2C`) PASSED |
| Pre-merge CI (`C.2C` PR #40, `Validate PlanarMTO`) | Run [`47941008282`](https://github.com/homeextent/planarmto/actions/runs/47941008282) · Job `147054205685` · 639 Node (15 suites) + 187 Chromium = 826/826 + isolated WP integration |
| Post-merge `staging` CI (`C.2C`, `Validate PlanarMTO`) | Run [`47945387601`](https://github.com/homeextent/planarmto/actions/runs/47945387601) · Job `147069410527` · 639 Node (15 suites) + 187 Chromium = 826/826 + isolated WP integration |
| Next active priority gate | **Integrated acceptance and separately authorized production promotion (`v2.16.0`)** |
| Owner-deferred / separately gated enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), external supplier sync / HD Price Scraper adaptation, `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `OST-C`, `ROOF-DER-03`, and Site `C.1D` |
| Protected production `main` | `0423cb605d99d32b6a537f01e7115157388b9ccd` (`v2.15.1`, schema `v3`) |

## Prior staging checkpoint (`UX-POLISH-R1` closeout)

Following `C.1E` Floor closeout (V13), `UTM-R1` ([PR #21](https://github.com/homeextent/planarmto/pull/21)), `PDF-ASSIGN-R1` ([PR #23](https://github.com/homeextent/planarmto/pull/23)), `RIM-ENV-R1` ([PR #25](https://github.com/homeextent/planarmto/pull/25)), `GABLE-ENV-R1` ([PR #28](https://github.com/homeextent/planarmto/pull/28)), `ELEV-R1-A` ([PR #33](https://github.com/homeextent/planarmto/pull/33)), `ELEV-R1-B` ([PR #34](https://github.com/homeextent/planarmto/pull/34)), `ELEV-R1-C` ([PR #35](https://github.com/homeextent/planarmto/pull/35)), `EXT-AUTH-R1-A` ([PR #36](https://github.com/homeextent/planarmto/pull/36)), and **`UX-POLISH-R1` — Drafting & Drawing-Import UX Polish** ([PR #37](https://github.com/homeextent/planarmto/pull/37)) are integrated on `staging`.

| Reference | Identity |
| --- | --- |
| Integrated staging application baseline (PR #37 merge) | `fd5ae9e8f68137be722828c4c1c64de62c04fe04` |
| Retained `UX-POLISH-R1` feature branch (`fix/elevation-rect-and-import-ux`) | `ff07e15705558230e8c5db701fa96a2256efc08c` |
| Pre-merge CI (`Validate PlanarMTO`) | Run [`47735735030`](https://github.com/homeextent/planarmto/actions/runs/47735735030) · Job `146355236067` · 624 Node (12 suites) + 184 Chromium = 808/808 + isolated WP integration |
| Post-merge `staging` CI (`Validate PlanarMTO`) | Run [`47736822817`](https://github.com/homeextent/planarmto/actions/runs/47736822817) · Job `146358690653` · 624 Node (12 suites) + 184 Chromium = 808/808 + isolated WP integration |
| Next active priority gate | **`C.2`** (consolidated material reporting, purchasing conversions, stock requirements, material catalogue & optional pricing — proceeds using the integrated `EXT-AUTH-R1-A` authority and reconciliation contracts) |
| Owner-deferred / separately gated enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation — deferred by explicit owner decision, not completed or implemented, and not a prerequisite for `C.2`), `ELEV-R1-D` (Confirmed Derived Siding Accessories), and Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`) |
| Protected production `main` | `0423cb605d99d32b6a537f01e7115157388b9ccd` (`v2.15.1`, schema `v3`) |

## Prior staging checkpoint (`EXT-AUTH-R1-A` closeout)

Following `C.1E` Floor closeout (V13), `UTM-R1` ([PR #21](https://github.com/homeextent/planarmto/pull/21)), `PDF-ASSIGN-R1` ([PR #23](https://github.com/homeextent/planarmto/pull/23)), `RIM-ENV-R1` ([PR #25](https://github.com/homeextent/planarmto/pull/25)), `GABLE-ENV-R1` ([PR #28](https://github.com/homeextent/planarmto/pull/28)), `ELEV-R1-A` ([PR #33](https://github.com/homeextent/planarmto/pull/33)), `ELEV-R1-B` ([PR #34](https://github.com/homeextent/planarmto/pull/34)), `ELEV-R1-C` ([PR #35](https://github.com/homeextent/planarmto/pull/35)), and **`EXT-AUTH-R1-A` — Cross-Workspace Exterior Envelope Measurement Authority** ([PR #36](https://github.com/homeextent/planarmto/pull/36)) are integrated on `staging`.

| Reference | Identity |
| --- | --- |
| Integrated staging application baseline (PR #36 merge) | `54fc8534ff7c19d2f149814e897ad2565878c322` |
| Retained `EXT-AUTH-R1-A` feature branch (`feature/ext-auth-r1-a`) | `711cd131ee2f4c6d738f725d8daa8891637f0688` |
| Owner practical acceptance (local production preview) | PA-01 through PA-05 PASSED |
| Pre-merge CI (`Validate PlanarMTO`) | Run [`47729658762`](https://github.com/homeextent/planarmto/actions/runs/47729658762) · Job `146335867782` · 623 Node (12 suites) + 184 Chromium = 807/807 + isolated WP integration |
| Post-merge `staging` CI (`Validate PlanarMTO`) | Run [`47730866685`](https://github.com/homeextent/planarmto/actions/runs/47730866685) · Job `146339678221` · 623 Node (12 suites) + 184 Chromium = 807/807 + isolated WP integration |
| Next active priority gate | `C.2` (consolidated material reporting, purchasing conversions, stock requirements, material catalogue & optional pricing) |
| Deferred / separately gated Elevation & Authority enhancements | `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), `ELEV-R1-D` (Confirmed Derived Siding Accessories), and Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`) |
| Protected production `main` | `0423cb605d99d32b6a537f01e7115157388b9ccd` (`v2.15.1`, schema `v3`) |

## Prior staging checkpoint (`ELEV-R1-C` closeout)

Following `C.1E` Floor closeout (V13), `UTM-R1` ([PR #21](https://github.com/homeextent/planarmto/pull/21)), `PDF-ASSIGN-R1` ([PR #23](https://github.com/homeextent/planarmto/pull/23)), `RIM-ENV-R1` ([PR #25](https://github.com/homeextent/planarmto/pull/25)), `GABLE-ENV-R1` ([PR #28](https://github.com/homeextent/planarmto/pull/28)), `ELEV-R1-A` ([PR #33](https://github.com/homeextent/planarmto/pull/33)), `ELEV-R1-B` ([PR #34](https://github.com/homeextent/planarmto/pull/34)), and **`ELEV-R1-C` — Elevation `Select & Move` Unification** ([PR #35](https://github.com/homeextent/planarmto/pull/35)) are integrated on `staging`.

| Reference | Identity |
| --- | --- |
| Integrated staging application baseline (PR #35 merge) | `6f6c582aabd9fd9d39ca2a31452f87dd73be5365` |
| Retained `ELEV-R1-C` feature branch (`feature/elev-r1-c`) | `b1477cf86d66a7fb468a790241f04c8e8dc33d81` |
| Pre-merge CI (`Validate PlanarMTO`) | Run [`47703866396`](https://github.com/homeextent/planarmto/actions/runs/47703866396) · Job `146253799542` · 618 Node + 183 Chromium = 801/801 + isolated WP integration |
| Post-merge `staging` CI (`Validate PlanarMTO`) | Run [`47704852053`](https://github.com/homeextent/planarmto/actions/runs/47704852053) · Job `146256922761` · 618 Node + 183 Chromium = 801/801 + isolated WP integration |
| Next active priority gate | `EXT-AUTH-R1` (cross-workspace exterior envelope measurement authority), followed by `C.2` |
| Deferred Elevation enhancements | `ELEV-R1-D` (Confirmed Derived Siding Accessories) and Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`) |
| Protected production `main` | `0423cb605d99d32b6a537f01e7115157388b9ccd` (`v2.15.1`, schema `v3`) |

## Development V13 handoff (C.1E Floor closeout)

The owner accepted and merged the coordinated Floor programme into `staging` across PR #18 (`OST-B` Floor Object Snap Tracking), PR #19 (`C.1S-B2` Floor interface alignment), and [PR #20](https://github.com/homeextent/planarmto/pull/20) (`C.1E` authoritative Floor measurement ledger, modular inspector, and workspace consolidation, `FLR-01` through `FLR-07C`, merged December 1, 2026 at 21:54:38 EST). **Floor `C.1E`** is now designated a **protected accepted staging baseline** alongside **Foundation `R5.12` (frozen)** and **Roof `C.1S-B1` (protected)**.

| Reference | Identity |
| --- | --- |
| Integrated staging application baseline (PR #20 merge) | `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e` |
| First parent — previous staging | `b17649ca1f8cc5b34c71700ba6ef22bc8744041b` |
| Second parent — accepted C.1E feature (`feature/c1e-floor-measurement-ledger`) | `6b893a5ce9f65f7314dc575984cf9084acf7bf55` |
| Identical integrated content tree (feature, merge-test, staging) | `b5acd63dbbfb41db9c8653f23b45bfa6fe3267ec` |
| Pre-merge CI (`Validate PlanarMTO #226`) | Run [`46797669242`](https://github.com/homeextent/planarmto/actions/runs/46797669242) · Job `143175673418` · merge-test `7ae6e58822dbcf65946d7250d2b4e2c88fc9f4ef` · 532 Node + 170 Chromium = 702/702 + isolated WP integration |
| Post-merge CI (`Validate PlanarMTO #227`) | Run [`46798601671`](https://github.com/homeextent/planarmto/actions/runs/46798601671) · Job `143178899674` · checkout `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e` · 532 Node + 170 Chromium = 702/702 + isolated WP integration |
| Broader local qualification (distinct from CI 6-suite count) | 571 Node + 170 Chromium at application checkpoint `2fcad3221a0af4f818458636509223050ba99819` |
| Protected production `main` | `0423cb605d99d32b6a537f01e7115157388b9ccd` (`v2.15.1`, schema `v3`) |

Preserve existing Floor drafting, measurement authority (`23` implemented numbered FMTO-R1 families), construction specifications, modular interface, exterior shells, fixture schedules, history, and persistence, alongside Foundation `R5.12` (frozen), Roof `C.1S-B1` (protected), `src/engine/estimator.ts`, project schema `v3`, supplier synchronization, rate profiles, and production infrastructure. Future changes to accepted functionality require separate authorization.

### Revised priority sequence & validation reconciliation
1. `C.1E` documentation closeout (`C.1E-CLO-01`).
2. **Unified Tape Measure functional restoration and calibration workflow reconciliation** (reclassified as an owner-reported functional defect and proposed shared drafting correction).
3. **Issue #14** — multi-page PDF import, multiple document assignment, workspace creation as needed, and verified architectural scale presets (elevated ahead of substantive `C.2` implementation without introducing a mathematical or architectural dependency between PDF import and `C.2`).
4. **Rim Joist Exterior Envelope Band**.
5. **`C.2` consolidated material reporting**.
6. **`C.2` purchasing conversions, stock requirements, material catalogue, and optional pricing**.
7. **Integrated acceptance and separately authorized production promotion**.

Also preserve a future bounded review of local versus CI Node test inclusion (`571` local vs. `532` six-suite CI) without modifying `.github/workflows/validate.yml` during documentation closeout. Separately gated `OST-C`, `ROOF-DER-03`, Site `C.1D`, and other deferred requirements remain preserved.

## Development V12 handoff

The owner accepted closure of CLO-E01 and CLO-E02 and designated the coordinated C.1S-B1 Roof programme a protected staging baseline alongside frozen Foundation R5.12. CLO-E01 published and qualified the accepted feature. CLO-E02 merged PR #16 and qualified the exact staging application, including isolated WordPress integration. V12-OBS-01 is closed. CLO-E03 preserves the final acceptance and documentation policy without changing the application. [Final Roof acceptance and qualification](c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline)

| Reference | Identity |
| --- | --- |
| Accepted application | `8cb635cfc8ed9ea0ce90832b42b39e9b982e76eb` |
| Preserved feature and documentation checkpoint | `c08b0509bfb2da9406d003e9e90df0861f3c42c2` |
| Integrated staging application baseline | `5649520401ab4c7d6c7a57aafaffc70ec38768bd` |
| Integrated application tree | `5ad16dc2fc3ba7b821c05a58eb9ca5206a49bbb8` |
| Protected main | `0423cb605d99d32b6a537f01e7115157388b9ccd` |

Verify the latest synchronized staging ref, the CLO-E03 documentation commit and its application parent before further execution. Use the execution receipt for the documentation commit identity. Owner-approved documentation preservation uses the [proportionate documentation-only workflow](../DEVELOPER.md#proportionate-development-and-documentation-only-changes), including the bounded direct-staging exception.

Development V13 must reconcile C.1S-B2, OST-B and applicable C.1E material measurement requirements with [UWS-R1 and its adoption register](universal-workspace-standard.md#9-cross-workspace-adoption-register) before Floor implementation. Preserve existing Floor functionality and the protected Foundation and Roof baselines. Floor implementation, OST-C and production promotion require separate authorization. Shared project-level [Issue #14](https://github.com/homeextent/planarmto/issues/14) remains deferred for Increment D or a separately authorized bounded import usability increment. C.1E and C.2 can proceed independently of Issue #14. Production remains v2.15.1 and schema remains v3.

## Development V11 handoff

This section records the V11 checkpoint and gates as they stood before coordinated integration. See the [Development V12 handoff](#development-v12-handoff) for current status.

PlanarMTO is a WordPress plugin for contractor-oriented drawing measurement and material takeoff. **Trace once. Build in construction layers. Automate relationships. Specify exceptions. Quantify continuously.** Prioritize accurate, efficient construction takeoff. Keep general-purpose CAD expansion outside that objective. [Governing product design philosophy](../SYSTEM_BIBLE.md#governing-product-design-philosophy)

### Controlling local baseline

The UX-HIST-01-E03 documentation checkpoint is **Record UX-HIST-01 technical and practical acceptance**. Its exact SHA is preserved in the local E03 execution receipt. Verify the full HEAD and sole parent, active branch, empty index, clean worktree and eight accepted application file hashes before new execution.

| Reference | Identity |
| --- | --- |
| Repository and branch | `homeextent/planarmto` · `feature/c1s-b1-roof-interface-alignment` |
| Local repository | `/media/jeremy/MEDIA/dev/repos/planarmto` |
| Development V10 starting documentation | `b1eb3498959e74ec8c2487431e3c9f46bad3984e` |
| Accepted DER-F-R1 application | `f5baa69cf1413502982d7727fb723fd405de8630` |
| Accepted DER-F-R2 application | `ec99a1c46984eef7739a8a0ad34678e674777097` |
| Development V11 starting documentation (DER-F-R2-E03) | `c49444a78aa76704e97f51174a8c9f27962b6a7f` |
| Accepted UX-HIST-01 application and UX-HIST-01-E03 sole parent | `8cb635cfc8ed9ea0ce90832b42b39e9b982e76eb` |
| Historical published feature reference | `cbe1def02ff25e089dbfd727409201cb44fb59d5` |
| Historical staging reference | `4f83e938439e3e023b7908fec4fb8d1f7c1283a4` |
| Historical main reference | `0423cb605d99d32b6a537f01e7115157388b9ccd` |
| Release context | Draft PR #16 is the existing integration vehicle. Production v2.15.1, project schema v3. |

The recorded remote identities are historical. DER-F-R2-E03 preserved the Roof practical acceptance at the start of V11. UX-HIST-01-E03 preserves the subsequent shared-history acceptance in a separate documentation-only checkpoint. [DER-F acceptance](c1s-b1-roof-interface-evidence.md#development-v10-der-f-final-acceptance) · [UX-HIST-01 acceptance and manifest](c1s-b1-roof-interface-evidence.md#development-v11-ux-hist-01-final-acceptance)

### Completed Roof scope

Carry forward accepted exact dimensional drafting, numerical normalization, qualified polygon Roof geometry integration, Roof-first OST-A and the standing cross-workspace tracking direction. Preserve the accepted Roof interface alignment, independent physical overhang and thermal construction, and the DER-A through DER-F outcomes. DER-F-R1 delivered contextual construction, transient edge identification, nonblocking validation, combined construction and intelligent exclusions. R2 corrected complete assembly reselection and added immediate Construction activation and eligible residential drafts. The owner passed FA01–FA07 (7/7), accepted the FA05 count observation as nonblocking and resolved DER-F-OBS-01. [Final acceptance](c1s-b1-roof-interface-evidence.md#der-f-practical-acceptance-and-observation-register) · [Construction methodology](../SYSTEM_BIBLE.md#accepted-der-f-roof-construction-methodology)

Protect the Roof solver and verifier, quantity ledger, derivation engines, persistent identities and historical metadata, reviewed transactions, shared history, workspace persistence, schema v3, Floor, frozen Foundation R5.12, PDF import and calibration, authentication, existing supplier and financial architecture and production infrastructure.

### Remaining work and authorization sequence

The owner formally accepted UX-HIST-01-R1 after technical qualification and practical PASS dispositions for HP01 and HP02. The bounded Roof and Floor behavior is closed locally. The next gate is independent review of the E03 documentation checkpoint.

Coordinated C.1S-B1 closeout still requires requirement and evidence reconciliation, separate publication authorization, exact-head remote CI and isolated WordPress integration, then separate staging integration and production release authorizations. Docker was unavailable during local qualification. OST-B Floor adoption remains planned, and OST-C Foundation adoption remains separately gated. Deferred Site drafting, ROOF-GEN-01, ROOF-GEN-02, OBS-20C, C2B, I4, P1B, C.1E and C.2 supplier pricing and financial integration boundaries remain in the established roadmap. [Roadmap and gates](../ROADMAP.md#next-authorization-gates)

### Hybrid development and continuity

The owner controls product direction, construction methodology, scope and architecture approval, implementation authorization, practical acceptance, publication, integration and release. ChatGPT coordinates architecture, specifications, independent source and evidence review, candidate identities, sequencing and handoffs. Codex performs authorized local implementation, validation, evidence preservation and explicit repository operations. GitHub remains the authoritative published repository for code, governing documentation and published validation evidence. Local acceptance can precede publication. [Homeextent hybrid development](../DEVELOPER.md#homeextent-hybrid-development)

Keep validation commercially proportionate and practical checks to the minimum necessary. Consolidate Codex instructions in authorized execution packages. Separate implementation, review, acceptance, checkpoint, publication, integration and release authority. Give clear **GO**, **CONDITIONAL GO**, **HOLD** or **NO-GO** dispositions. Update the rolling continuity register at review and authorization gates and recommend a new conversation when continuity becomes a material risk. End substantive development responses with **Final Recommendation**, **Next Step** and **Required Owner Action**.

| Conversation | Preserved result |
| --- | --- |
| V9-20 | DER-E practical acceptance and Development V10 handoff preserved. |
| V10-04 through V10-08 | DER-F-R1 implementation authorization, independent review and 7/7 identities, followed by accepted checkpoint and preview authorization. |
| V10-13 through V10-17 | R2 implementation authorization, independent source review and 7/7 identities, checkpoint verification and isolated preview. |
| V10-19 | Owner accepted R1 and R2 and all seven practical workflows. The FA05 count observation was accepted as nonblocking. E03 documentation preservation and V11 handoff were authorized. |
| V11-01 through V11-05B | Verified DER-F-R2-E03 continuity, assessed and specified UX-HIST-01, and independently reviewed implementation and tests. The owner accepted the alternative transfer method for the last two file hashes. |
| V11-06 and V11-07 | Owner authorized E02. Codex preserved the eight-file application checkpoint and isolated preview. ChatGPT independently confirmed the checkpoint, sole parent and clean repository state. |
| Development V11 owner practical acceptance | HP01 and HP02 passed. The owner formally accepted UX-HIST-01-R1. |
| V11-09 | Owner authorized UX-HIST-01-E03 documentation preservation. Independent documentation checkpoint review remains pending. |

## Development V10 handoff

This section records the historical starting state of Development V10. The completed DER-F scope and remaining gates are in the [Development V11 handoff](#development-v11-handoff).

The proposed controlling checkpoint is the local documentation commit **Record DER-E practical acceptance and Development V10 handoff**, subject to independent ChatGPT verification. Its identity is recorded in the DER-E-E01 receipt. Verify the branch, full HEAD, parent, clean worktree, empty index and the five accepted application identities before any new execution.

| Reference | Checkpoint |
| --- | --- |
| Repository and branch | `homeextent/planarmto` · `feature/c1s-b1-roof-interface-alignment` |
| Accepted application | `2e2032caa867a804c8bb8d03e35761297b77f323` |
| DER-E-E01 parent and DER-E-P01 preview baseline | `4e9ec40fcc11fa2ef4496f1b77d9b29317dcfb17` |
| DER-D starting baseline | `a656fc168691b75b764df706e0075a877a89e042` |
| Previously verified published feature | `cbe1def02ff25e089dbfd727409201cb44fb59d5` |
| Previously verified staging | `4f83e938439e3e023b7908fec4fb8d1f7c1283a4` |
| Previously verified main | `0423cb605d99d32b6a537f01e7115157388b9ccd` |
| Release context | Draft PR #16 is the existing integration vehicle. Production v2.15.1, project schema v3. |

Published references are historical. DER-D is closed. DER-E principal construction functionality is owner accepted after PA01 35/35, PA02 12/12, PA03 13/13 and PA04 12/12, with recorded usability qualifications. Coordinated DER-E milestone closeout remains pending. [Practical acceptance evidence and qualifications](c1s-b1-roof-interface-evidence.md#development-v9-der-e-practical-acceptance)

| Observation | Disposition and Development V10 direction |
| --- | --- |
| DER-E-OBS-01 | Closed. Eavestrough measured 140 LF. The owner corrected the transcription. |
| DER-E-OBS-02 · ROOF-UI-15 | Open. Contextual perimeter controls and explicit selected target scope with full workspace validation and transaction context. |
| DER-E-OBS-03 · ROOF-UI-16 | Open. Identify individual overhang and thermal-inset edges by canvas highlighting, classification and length. |
| DER-E-OBS-04 · UX-HIST-01 | Open and separately gated. Shared Undo/Redo context retention requires its own technical scope. |
| DER-E-OBS-05 · ROOF-UI-17 | Open. Keep normal disclosure navigation available during unresolved input and retain collapsed feedback, drafts and review safeguards. |
| DER-E-OBS-06 | Closed. The eligible untouched rectangular thermal draft initialized to 16 inches after soffit Apply. Preserve independence of confirmed thermal construction. |
| DER-E-OBS-07 · ROOF-UI-18 | Open. Coordinate perimeter and Soffit controls. Assess one reviewed transaction and the simpler automatic disclosure alternative. |
| DER-E-OBS-08 · ROOF-UI-19 | Open. Define eligible default exclusions, per-system scope, conflict protection and classification-appropriate terminology. |

The owner approved product direction. The next Development V10 deliverable is a coordinated technical specification for ROOF-UI-15 through ROOF-UI-19. This handoff carries no authorization for technical execution or application implementation. Under the applicable scope, focus the source assessment on selection and assembly resolution, bulk target scoping with complete workspace transactions, transient canvas highlighting, disclosure and draft lifecycle, perimeter assignment with soffit reconciliation and derivation, combined review feasibility, exclusion eligibility and conflicts, and focused regression and owner reacceptance. [Complete observation register](c1s-b1-roof-interface-evidence.md#der-e-practical-observation-register)

**Trace once. Build in construction layers. Automate relationships. Specify exceptions. Quantify continuously.** Retain the protected Roof authority, independent construction specifications, reviewed transactions, exact drafting and normalization, historical metadata, workspace history and persistence, Floor and frozen Foundation R5.12, PDF, supplier synchronization, rates, labour history, authentication and production infrastructure. Maintain the cross-workspace OST requirement. Preserve the existing deferred register, including ROOF-GEN-01 and ROOF-GEN-02, OST-B, OST-C, OBS-20C, C2B, I4, P1B, Site drafting and C.2 pricing and reporting. Keep accepted numerical qualification closed. [Product and architectural boundaries](../SYSTEM_BIBLE.md#der-e-practical-acceptance-and-refinement-boundaries) · [Deferred work](../ROADMAP.md#subsequent-roof-and-tracking-work)

Maintain commercially proportionate development and validation. Exact-head CI after separately authorized publication and isolated WordPress integration are outstanding. Publication, staging integration and production release retain separate owner gates. The owner controls construction scope, product decisions, practical acceptance and releases. ChatGPT coordinates architecture, specifications and independent review. Codex performs authorized local execution. GitHub is the authoritative published repository, and local repository access supports independent review of unpublished checkpoints. [Homeextent hybrid development](../DEVELOPER.md#homeextent-hybrid-development)

### Rolling conversation continuity register

| Conversation | Preserved result |
| --- | --- |
| V9-03 through V9-07 | Portable DER-D review, independent identity and patch verification, owner acceptance and DER-D-E01 authorization. |
| V9-08 and V9-09 | Independent live committed-source verification, DER-D closure and DER-E preview authorization. |
| V9-20 | Owner acceptance of principal DER-E construction functionality with usability dispositions and authorization to preserve the Development V10 handoff. |
| Development V10 | Begin from the independently verified local checkpoint and prepare the coordinated specification. UX-HIST-01 remains separately gated. |

Keep this register current at review and authorization gates. Recommend a new conversation when continuity becomes a material risk. Conclude substantive development responses with Final Recommendation, Next Step and Required Owner Action.

## Development V9 handoff

The historical DER-E preview baseline was the local documentation commit **Record DER-D-E01 acceptance and DER-E handoff**. Its direct parent is the technically accepted application below. The exact documentation SHA is recorded in the local DER-D-E01 completion receipt.

| Reference | DER-E coordination baseline |
| --- | --- |
| Repository and branch | `homeextent/planarmto` · `feature/c1s-b1-roof-interface-alignment` |
| Accepted DER-D-P01 application | `2e2032caa867a804c8bb8d03e35761297b77f323` |
| Application parent | `a656fc168691b75b764df706e0075a877a89e042` |
| Previously verified published feature head | `cbe1def02ff25e089dbfd727409201cb44fb59d5` |
| Release context | Draft PR #16 remains separately gated. Production v2.15.1. Project schema v3. |

The owner accepted the independent DER-D-P01 technical review, 5/5 source identity match and patch reconstruction in V9-07. The approved portable review pathway covered this increment after the live connector session terminated. DER-D-E01 preserved both evidence archives and verified the accepted application blobs in the index and in the local checkpoints. [Technical acceptance and evidence](c1s-b1-roof-interface-evidence.md#development-v9-der-d-technical-acceptance)

At this checkpoint, DER-E practical contractor acceptance and coordinated closeout were separately gated. The later DER-E-P01 authorization used the local production preview at the exact accepted candidate. Carry forward accepted ROOF-UI-03 and ROOF-UI-12 through ROOF-UI-14, independent physical and thermal specifications, explicit incomplete feedback, confirmed thermal boundaries, and the established review and history controls. The protected architecture and deferred register below remain in force.

Remote publication, exact-head CI after authorized publication, isolated WordPress integration, staging integration and production release retain separate gates. [Execution protocol](../DEVELOPER.md#governing-workflow)

### Development V9 starting baseline (DER-C-E01)

The DER-D starting baseline was `a656fc168691b75b764df706e0075a877a89e042`, the DER-C-E01 documentation checkpoint directly after the accepted DER-C and DER-C-F01 application. Verify the branch, full HEAD, clean worktree and empty index before acting on a new authorization.

| Reference | Development V9 baseline |
| --- | --- |
| Repository and branch | `homeextent/planarmto` · `feature/c1s-b1-roof-interface-alignment` |
| Accepted application | `083de5e2bfb5c7cd79d028a3f7c672dc3c7ae8ac` |
| Application parent | `7832a0964ff7d93d18125490a3d5de91167a8f47` |
| Previously verified published feature head | `cbe1def02ff25e089dbfd727409201cb44fb59d5` |
| Release context | Draft PR #16 remains separately gated. Production v2.15.1. Project schema v3. |

Development V8-13 independently reviewed the corrected source through Homeextent Local Repository Access and matched all six SHA-256 identities. The owner accepted DER-C and DER-C-F01, closed DER-C-OBS-01 and authorized E01 in Development V8-14 and V8-15. [Technical acceptance and preserved evidence](c1s-b1-roof-interface-evidence.md#development-v8-der-c-technical-acceptance)

**DER-D entered Development V9 under these requirements.**

- **ROOF-UI-03.** Display applicable construction dimensions in inches for imperial and millimetres for metric. Preserve canonical feet, full precision, explicit zero, the distinction between blank and zero, and existing exact drafting.
- **ROOF-UI-12.** Initialize eligible untouched soffit drafts to an editable 16-inch physical overhang only when finished soffit is explicitly included. Preserve committed dimensions, deliberate overrides and cleared inputs. Confirmed geometry requires a reviewed change.
- **ROOF-UI-13.** Rename and coordinate the existing Roof perimeter construction inspector for fascia, eavestrough and associated specifications. Retain the distinct soffit and thermal specifications within the established workflow.
- **ROOF-UI-14.** Use the frozen Foundation inspector as the visual reference. Carry forward accents coordinated with Roof canvas construction layers, bordered collapsible cards, visible committed applicability, useful collapsed material and specification summaries, relevant dimensions, and consistent spacing, typography and hierarchy. Distinguish committed construction, pending drafts and unresolved measurements.

Show incomplete physical overhang data as incomplete. Preserve independent uniform and individual thermal insets, automatic thermal derivation with finished soffit excluded, protection of confirmed thermal boundaries from soffit and physical depth changes, and explicit reviewed copying into thermal drafts. Preserve Preview, Apply, Cancel, stale-preview protection, Undo/Redo and persistence. The DER-C-E01 handoff allocated practical contractor acceptance and coordinated closeout to DER-E.

**Trace once. Build in construction layers. Automate relationships. Specify exceptions. Quantify continuously.** Keep the work focused on contractor construction measurement and material takeoff. The Roof solver, independent verifier, quantity ledger, accepted DER-B and DER-C geometry, exact drafting and normalization, OST-A, source identities, schema v3, persistence, PDF workflows, Floor, frozen Foundation R5.12, supplier synchronization, rates, historical labour data and production infrastructure remain protected. Carry forward ROOF-GEN-01, ROOF-GEN-02, OST-B, OST-C, OBS-20C, C2B, I4, P1B and C.2 pricing and reporting in the deferred register. [Roadmap](../ROADMAP.md#subsequent-roof-and-tracking-work)

The DER-C-E01 handoff separately gated DER-D, remote publication, staging integration and production release. Practical owner production-preview acceptance, exact-head CI and isolated WordPress integration remain applicable before the relevant integration and release gates. [Execution protocol](../DEVELOPER.md#governing-workflow)

## Development V8 handoff

Development V8 used the DER-B-E01 documentation checkpoint on `feature/c1s-b1-roof-interface-alignment`. The technically accepted DER-B and DER-B-F01 application is `b24e82c62f803f303c417c03840b3ffbd470ecb2`. Verify the branch, full HEAD and clean index and worktree before acting on a new authorization.

The owner accepted both independent technical reviews and closed DER-B-OBS-01. ChatGPT Development V8-08 independently matched all ten file hashes against the refreshed manifest through Homeextent Local Repository Access. E01 preserved the DER-B and F01 evidence archives and original Chromium diagnostics. At that checkpoint, DER-C was the next separately gated increment, with independent thermal inset inputs and ROOF-UI-14 carried forward. Publication, staging integration and production release retain their separate gates. Practical preview acceptance and exact-head CI remain applicable at their later gates. [Technical acceptance and archive identities](c1s-b1-roof-interface-evidence.md#development-v8-der-b-technical-acceptance)

### Development V8 starting baseline (E06)

The E06 documentation commit `b20ce310cdbd12c984622317bfd5ebd55972ab2f` was the starting point for DER-B. Its parent is the accepted R3-F01 application `c58da0b1864064f7db4c9e92c2f5fadd102ddafa`.

| Reference | Verified at E06 closeout |
| --- | --- |
| Repository and local path | `homeextent/planarmto` · `/media/jeremy/MEDIA/dev/repos/planarmto` |
| Accepted R1 and R2 application commits | `155025aceabddd04668040d69d5d9ea3a6fc8e5c` and `b952ec70fa286d52ef7c4f8326470075e17b2276` |
| Published feature head | `cbe1def02ff25e089dbfd727409201cb44fb59d5` |
| Integrated staging | `4f83e938439e3e023b7908fec4fb8d1f7c1283a4` |
| Main and production | `0423cb605d99d32b6a537f01e7115157388b9ccd` · v2.15.1 |
| PR and schema | [PR #16](https://github.com/homeextent/planarmto/pull/16) is open and draft against staging · project schema v3 |

The owner accepted R1–R3 and R3-F01 and closed R3-OBS-01. Use the [V7 acceptance record](c1s-b1-roof-interface-evidence.md#development-v7-acceptance) for the owner practical sequence, independent review, retained automated evidence and local Docker limitation. The accepted application is the authority for regression comparisons.

The E06 handoff prioritized ROOF-DER-01 and ROOF-DER-02 ahead of expanded Roof generation and called for coordinated Roof inspector refinements. Preserve the Roof ledger, solver and verifier, exact dimensional drafting, OST-A, schema v3 and persistence, PDF calibration, supplier synchronization, rates, historical labour data, Floor functionality and frozen Foundation R5.12. The owner separately authorizes implementation, publication, staging integration and production release. [Upcoming Roof work](../ROADMAP.md#subsequent-roof-and-tracking-work) · [Execution protocol](../DEVELOPER.md#governing-workflow)

## Historical transition record

The original first task, branch cleanup manifest and baseline below describe the 2026-11-25 handoff to the hybrid ChatGPT/Codex model. [Foundation technical evidence](c1c-r5-technical-evidence.md)

## Immediate checkpoint
Repo homeextent/planarmto; local /media/jeremy/MEDIA/dev/repos/planarmto; active feature/c1c-foundation-measurement, draft PR #12 to staging. Pre-handoff HEAD e5e9748c6d8d4ad1ad362863e36f1dceba95ae65; staging a064baeeb13b3ede95faf04e9aad19a7ab413882; main 0423cb605d99d32b6a537f01e7115157388b9ccd; production 2.15.1; future 2.16.0 separately gated. Schema 3. CI #186 run 45670433567 job 139403930112 independently verified exact pre-handoff commit: 17 persistence +23 architecture +7 lifecycle +5 contracts +50 roof +110 foundation +76 Chromium = 288/288, all supplementary stages passed. New docs-only handoff HEAD must be verified independently; do not assume CI result. Local owner actual SHA not independently established. No merge approval.

## Read order
AGENTS.md, DEVELOPER.md, ROADMAP.md, SYSTEM_BIBLE.md, README.md, CHANGELOG.md; then docs/c1c-foundation-measurement.md (approved D01–D14 + R1–R4), docs/c1c-local-acceptance.md (technical L checks), docs/c1c-functional-findings.md (actual owner observations + outstanding checks), docs/c1c-r5-contractor-workflow.md (proposed R5). Earlier detailed specs in docs/pdf-blueprint-import.md, b1-typed-workspace-architecture.md, b2-workspace-management.md, c1a-measurement-architecture.md, c1b-roof-measurement.md and c1b-r4-specialist-usability.md. These and Git history are complete primary historical record; do not reconstruct architectural rules from this index alone.

## History and milestone evidence
Original browser-native CAD floor takeoff evolved from v1.0.0 (2026-08-12) through v1.1 apertures/decks, v1.2 inclusions/settings, v1.3 PDF output/project directory, v1.4 multipliers/assembly defaults, v1.5 tool presets, v1.6.1 foundation leakage/baseboards, v1.7 dual geometry, v1.8 floor foundation inputs, v1.9 image calibration, v2.0 WordPress endpoint, v2.1 tenant storage, v2.1.1 beta gate, v2.3 master rates, v2.4 ceiling profiles/marquee, v2.5 trade CSV/MEP, v2.6 drywall/ceiling, v2.7 water heaters/windows, v2.8 door rate/inclusions, v2.9 calibration snap bypass, v2.10 sticky snapping, v2.11 thermal/BF, v2.12 origin/underlay, v2.13 crossing walls, v2.14 Ontario rates, v2.14.1 scraper link, v2.14.3 WP sign-in. Exact historical changes/limitations in CHANGELOG. Those floor formulas are regression references, not current consolidated estimate authority.
A: PDF.js import PR #1, v2.15.0 release #2, live worker MIME issue fixed v2.15.1 #3/#4, #5 docs; owner 9/9 live checks, deployment headers/workflow not independently captured. B.1 #6 and B.2 #7 typed workspace lifecycle, v2 schema superseded; B.2 10/10 owner corrective checks, CI #32. C.1A #8 schema v3/explicit scope, owner 14 checks pass, cursor deferred and historical export waived; #9 docs. C.1B #10 independent roof, R4 precision/selection/derivation, exact fb60747 owner 10/10 CI #129 127/127; staging merge 3649f54, #11 roadmap docs staging a064bae. #134 independently verified 127/127, #135 owner reported.
C.1C #12 approved D01–D14; initial geometry through #158 214/214, audit F01–F09 and irregular mandatory. R1 #159–166 exact orthogonal ring, polygon drafting, assembly/junctions, top/base, signed isolated strips, references; #166 235. R2 #167–172 scope, layer stack, foam, irregular envelope/drainage, integration; #172 257. R3 #173–181 continuous/snap/focus, generation guard, source consistency, replacement, manifests, coordinated edit and persisted reference; #181 280. #178 TypeScript defects fixed; #179 incorrect extended T fixture corrected to 356 CF, not 360. R4 #183–185 bounded angled geometry, browser/persistence, residual tool/scope/legacy state; #185 288. #186 docs exact baseline. Owner basic rectangle/L and footings passed; other checks incomplete or blocked. Current UI not accepted for contractor workflow. See findings. R5 proposed; preserve baseline and clarify before implementing.

## Architecture navigation
React/TypeScript/Vite canvas, PHP WordPress plugin, Node 22, pinned Playwright. src/components/CadCanvas.tsx, FoundationWorkspace.tsx and src/App.tsx UI; src/engine/measurements/ specialist files (foundationGeometry, foundationPerimeterGeometry, foundationMeasurements, foundationDetails, foundationDerivation, foundationEnvelopeDerivation, foundationDrainageDerivation, foundationExteriorRoute, foundationLayers, foundationCoverage, foundationManualCoverage, foundationGeneration, foundationTopology, foundationAssembly, foundationApplicability, foundationSelection, foundationSnap, foundationDrafting, measurementTypes); src/engine/projectDocument.ts and workspaceController.ts persistence/history; src/utils/storage.ts guest/WP; existing floor estimator protected. Verify exact paths locally. Canonical feet, source geometry rather than authoritative cached totals; no implicit structural inputs. Separate floor/roof/foundation/site workspaces with shared rates, isolated calibration/history. Legacy retired/export-only, bounded v2 preview conversion, no deletion, separate recovery key. WP REST user-scoped, no guest fallback on auth failures. Existing rate sync/production infrastructure retained, not in scope.

## Agent workflow
Owner defines scope/acceptance; ChatGPT architecture/spec/independent review; Codex local implementation and tests; GitHub source/CI; owner final decision. Local-first debugging, no endless remote CI iterations. Read actual source and reproduce before changes. Stage intended files, inspect diff, logical commits; final exact HEAD CI, owner local preview acceptance, five root docs reconciliation, explicit staging merge, post-merge CI and local sync. Separate release authorization. No autonomous changes to main/staging. No production credentials, new spending or dependencies. If agent lacks a tool, report blocker and concrete safe fallback. Do not run parallel agents on same branch.

### Independent review in Development V5

The owner accepted the Homeextent Local Repository Access pilot after independent live ChatGPT verification in the infrastructure conversation and PlanarMTO Development V5. The private repository connection uses OpenAI Secure MCP Tunnel and a persistent user-level systemd service. Startup at login is configured, and operation after terminal closure and automatic daemon recovery were verified. Actual logout/login and reboot verification remain outstanding. The owner-held infrastructure README contains operational details. ChatGPT can inspect approved unpublished local source and diffs and reconcile them against retained execution evidence. Codex continues to work through direct local repository access. [Independent local review](../DEVELOPER.md#independent-local-review).

## Local launch and validation

The commands below describe the original C.1C workflow. Preserve the active V5 worktree and obtain separate authorization for branch operations or publication.
```bash
cd /media/jeremy/MEDIA/dev/repos/planarmto
git status --short
git fetch origin
git switch feature/c1c-foundation-measurement
git pull --ff-only origin feature/c1c-foundation-measurement
git status --short
git log -1 --oneline
node --version
npm ci
npm run lint
npx --no-install tsx --test tests/persistence.test.ts tests/project-document.test.ts tests/workspace-controller.test.ts tests/measurement-contracts.test.ts tests/roof-measurements.test.ts tests/foundation-measurements.test.ts
npm run build
npm audit --audit-level=high
npx --no-install playwright install chromium
npx --no-install playwright test
php -l planar-mto.php
```
Stop on dirty tree or mismatch; use tracking branch if local missing. Node 22; npm ci when fresh/lock changed. Playwright starts its own preview at 4173, stop existing server first. Read actual .github/workflows/validate.yml for PDF worker byte/name/reference checks and bash tests/wordpress-integration.sh; run if local environment supports, report blockers. For manual preview after automated browser suite: npm run preview -- --host 127.0.0.1 --port 4173 --strictPort. Use disposable projects. Do not deploy. Use gh run list/view exact head, not old green badge.

## Guarded branch cleanup manifest
Remote audit confirmed PR #12 only open; all other listed PRs merged and all ten historical branch tips are ancestors of staging AND pre-handoff feature. Connector has no branch-delete action; nothing deleted yet. Owner requested cleanup. Re-fetch and verify exact tip, merged PR, no open PR using branch and ancestor of staging before each deletion. Preserve main/staging/active branch. If any mismatch, skip and report. Use lease-protected deletion (git push --force-with-lease=refs/heads/<branch>:<expected-sha> origin :refs/heads/<branch>) ONLY for this explicitly audited deletion list; this is not permission to force-update any ref. If policy prohibits lease deletion or rejects, stop; no unguarded fallback. Keep local branches unless separately reviewed, no git branch -D. Fetch --prune after successful remote deletions. Merged commit history remains reachable via staging.

| Branch | Expected SHA | Merged PR |
|---|---|---|
| docs/c1a-system-synchronization | af94a161d4557284203eb78cffd5c3d299ceba8d | 9 |
| docs/c1b-closeout-roadmap | 4a44a3f3517c761258e4e3b6ce70a8bc4fd1773f | 11 |
| docs/increment-a-closeout | 1da4a0fe1a68a54be2e52683769e0435d6689ea4 | 5 |
| feature/b1-typed-workspace-architecture | 7377dd7b9287daed0b4c62d5f83d1252d50de8fa | 6 |
| feature/b2-workspace-management | 32c1569c55907f98141ab5788fc054bcf0fe800e | 7 |
| feature/c1a-measurement-architecture | 3d0830e224d1cf4f2b22596656cd3b54ca8b5fc5 | 8 |
| feature/c1b-roof-measurement | 8d707902adbf7365ef6e78a64bdab90ce634732e | 10 |
| feature/pdf-blueprint-import | 1a0f324ea9fbbf399efbafc678a520202f6c887a | 1 |
| hotfix/v2.15.1 | c9122dc62312d026c057a03267dfa909e0cfb137 | 3 |
| release/v2.15.0 | a2c36ec3ad9c58e728881ffc00c8e8b504a6604e | 2 |

## Current checkpoint and stop gates

This section records the historical Development V5 checkpoint and its stop gates. The [Development V9 handoff](#development-v9-handoff) governs the current local baseline.

The owner technically accepted C2A-P-R1 and F01 at unpublished application checkpoint `8e3a51a0a369b4d7392a2a492bc7d877be68bd7c`. The local application commit preserves the exact accepted 16-path implementation, with direct parent `beabdcd37ccabe5a9555ede5bad57ad299cd98ae`. Retain the original C2A-P-R1 and F01 archives as distinct evidence, with content-identity verification in the V5 closeout review package. Foundation R5.12 remains frozen. The historical C.1C cleanup manifest and first-task instructions remain archival.

The owner approved the V5 documentation closeout. OST-A was accepted at `625466d3036c0678f2d878160c19bcd5751506d7` on `feature/c1s-b1-roof-interface-alignment`. Its direct parent is the V5 documentation checkpoint `12d147a9e260d120ff397db9151c53f44a3a3811`. Independent ChatGPT closeout review preceded separately authorized remote publication. Staging integration and production release retain separate gates.

Foundation R5.12 remains frozen. Floor functionality, the authoritative Roof ledger, solver, topology verifier, persistence and schema v3 remain protected. Production remains v2.15.1. OBS-20C remains open and deferred. C2B, I4 and P1B remain deferred, and historical mathematical qualification remains closed. [OST architecture](../SYSTEM_BIBLE.md#universal-object-snap-tracking). [Subsequent work](../ROADMAP.md#subsequent-roof-and-tracking-work).

## OST-A acceptance evidence

The owner formally accepted OST-A-R1, Amendment A and OST-A-R1-F01, including all four practical contractor workflows. Codex matched the seven local candidate files and the committed blobs to the final SHA-256 inventory. Independent ChatGPT source review used the private repository connector and, after its session terminated, the supplied F01 corrective diff. The reviewer accepted F01. Codex supplied the final candidate hash inventory. Independent comparison of that inventory against the live files was outstanding at acceptance.

The accepted milestone passed 480 Node tests and 125 Chromium tests. All four focused F01 Chromium cases passed. TypeScript, the production build, npm audit, PHP lint and PDF worker checks passed. Isolated WordPress integration remains outstanding because Docker was unavailable locally. Closeout reused the accepted validation and checked source identity, staged paths, whitespace and documentation consistency.

| Workflow | Owner acceptance |
|---|---|
| V01 — Irregular Roof assembly | Passed. Projected area 928.00 SF, gross sloped area 1,037.54 SF, eave perimeter 136.00 LF and roofing squares 10.38 SQ. |
| V02 — Rectangular alignment | Passed. |
| V03 — Hold-S temporary override | Passed. |
| V04-R1 — Exact dimensional precedence | Passed. Reference rectangle 20 ft × 10 ft (200.00 SF). Test rectangle 19 ft 7 in × 10 ft (195.83 SF). Combined projected area 395.83 SF, gross sloped area at 6:12 of 442.56 SF and roofing squares equivalent of 4.43 SQ. The intentional five-inch difference was preserved. |

## Archived first Codex task
Read AGENTS.md and the transition package plus linked governing documents. Inspect current repository, verify branch/cleanliness/exact head and CI. Complete safe merged branch housekeeping per manifest if permissions permit. Reproduce baseline functional tests using local build and Playwright, recording exact source, selected kinds, actual quantities, diagnostics and evidence. Do not change production application code yet. Return baseline results, confirmed defects vs usability findings, remaining gaps and a bounded R5.0 implementation plan with the unresolved default/material/ownership decisions for owner/ChatGPT review. Preserve draft PR #12, staging and main. Stop at review gate.
