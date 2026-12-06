# PlanarMTO — Development roadmap

## Authority and vision

Owner-approved development direction. Deliver accurate drawing-driven material takeoff and practical residential material reporting before expanding CAD breadth. This is the authoritative milestone sequence and status register; [SYSTEM_BIBLE.md](SYSTEM_BIBLE.md) governs [product design philosophy](SYSTEM_BIBLE.md#governing-product-design-philosophy), architecture and formulas, [DEVELOPER.md](DEVELOPER.md) governs development and validation, [README.md](README.md) describes current capabilities, [CHANGELOG.md](CHANGELOG.md) records changes, and milestone specifications in docs/ govern approved detailed scope. Conflicts must be reconciled before implementation. A roadmap entry is not authorization to implement a new milestone.

## Current baseline and evidence

**Floor `C.1E`**, **Roof `C.1S-B1`**, and **Foundation `R5.12`** are the three protected accepted staging workspace baselines:

- **Floor `C.1E` (protected):** Integrated on `staging` through PR #18 (`OST-B`), PR #19 (`C.1S-B2`), and [PR #20](https://github.com/homeextent/planarmto/pull/20) (`C.1E` `FLR-01`–`FLR-07C`, merged December 1, 2026 at 21:54:38 EST at `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`; identical content tree `b5acd63dbbfb41db9c8653f23b45bfa6fe3267ec`). Pre-merge [CI #226](https://github.com/homeextent/planarmto/actions/runs/46797669242) (job `143175673418`, merge-test `7ae6e58822dbcf65946d7250d2b4e2c88fc9f4ef`) and post-merge [CI #227](https://github.com/homeextent/planarmto/actions/runs/46798601671) (job `143178899674`) each passed 532 Node + 170 Chromium (702/702) plus isolated WordPress integration. Separate broader local qualification passed 571 Node + 170 Chromium at `2fcad3221a0af4f818458636509223050ba99819` (kept distinct from six-suite CI totals). [Development V13 handoff](docs/coding-agent-transition.md#development-v13-handoff-c1e-floor-closeout)
- **Roof `C.1S-B1` (protected):** Locally accepted, published, integrated, qualified and protected at staging application baseline `5649520401ab4c7d6c7a57aafaffc70ec38768bd`. PR #16 and exact CI #213 and #214 passed, including isolated WordPress integration. [Protected Roof staging baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline)
- **Foundation `R5.12` (frozen):** Owner accepted and integrated through PR #12 (`b4457da23c1e1aa9b899218d7b375b2af8520180`, CI #206).

C.1S-B1 Roof interface R1–R3 and R3-F01 are owner accepted locally at application checkpoint `c58da0b1864064f7db4c9e92c2f5fadd102ddafa`. R3-OBS-01 is closed. The Development V7 documentation closeout supplied the starting baseline for Development V8. DER-B and DER-B-F01 are technically accepted at `b24e82c62f803f303c417c03840b3ffbd470ecb2`. The owner closed DER-B-OBS-01 and authorized DER-B-E01 local preservation. [DER-B evidence](docs/c1s-b1-roof-interface-evidence.md#development-v8-der-b-technical-acceptance) · [V7 acceptance record](docs/c1s-b1-roof-interface-evidence.md#development-v7-acceptance) · [Development V8 handoff](docs/coding-agent-transition.md#development-v8-handoff)

DER-C and DER-C-F01 are technically accepted at `083de5e2bfb5c7cd79d028a3f7c672dc3c7ae8ac`. The owner closed DER-C-OBS-01 after independent review and 6/6 file identity verification. [DER-C evidence](docs/c1s-b1-roof-interface-evidence.md#development-v8-der-c-technical-acceptance) · [Development V9 handoff](docs/coding-agent-transition.md#development-v9-handoff)

DER-D-P01 is technically accepted at `2e2032caa867a804c8bb8d03e35761297b77f323` after approved portable independent review and 5/5 file identity verification. DER-D-E01 preserves the local checkpoint and evidence. DER-D is closed. DER-E principal construction functionality is owner accepted. [DER-D evidence](docs/c1s-b1-roof-interface-evidence.md#development-v9-der-d-technical-acceptance)

DER-F-R1 and R2 are technically and practically accepted locally at the controlling R2 application `ec99a1c46984eef7739a8a0ad34678e674777097`. FA01–FA07 passed and DER-F-OBS-01 is resolved. [DER-F evidence](docs/c1s-b1-roof-interface-evidence.md#development-v10-der-f-final-acceptance)

C.1B staging integration: owner accepted `fb60747f83183016694f4c54ac2dbc609087f5e5` (10/10 local checks; CI #129, 127/127 tests). Documentation-only head `8d707902adbf7365ef6e78a64bdab90ce634732e` passed [CI #132](https://github.com/homeextent/planarmto/actions/runs/45544873706) (127/127, job 138971962757). [PR #10](https://github.com/homeextent/planarmto/pull/10) merged into staging at `3649f546cbf0a6e19b831753181cc8616330c22c`; owner confirmed clean synchronized local staging and successful post-merge CI #133. Merge and branch identity independently verified; CI #133 is owner-reported, with exact run ID/job logs not independently retrieved because the commit lookup omits push runs. No production promotion; main remains v2.15.1 at `0423cb6`.

C.1C owner accepted R5.12 at `49deaa8d7b7801efd8bc0a89021e3fe4b41b7896`, with 342 reported local cases and [CI #204](https://github.com/homeextent/planarmto/actions/runs/45926069625). [formal acceptance and deferred-refinement register](docs/c1c-local-acceptance.md#formal-owner-acceptance).

The owner technically accepted C2A-P-R1 and F01 at application checkpoint `8e3a51a0a369b4d7392a2a492bc7d877be68bd7c`. Production remains v2.15.1 and schema v3 remains in force. Foundation R5.12 remains frozen and Floor functionality remains protected. The owner accepted OST-A-R1, Amendment A and OST-A-R1-F01 at application checkpoint `625466d3036c0678f2d878160c19bcd5751506d7` after all four practical contractor checks passed. OBS-20C remains open and deferred. C2B, I4 and P1B remain deferred. [OST-A acceptance](docs/coding-agent-transition.md#ost-a-acceptance-evidence)

## Milestone register

| ID | Scope and dependency | Status |
|---|---|---|
| A | PDF blueprint import | Production released in v2.15.1. [Evidence](docs/pdf-blueprint-import.md) |
| B | Workspace management | Owner accepted and staging integrated |
| C.1A | Measurement architecture | Established and staging integrated. [Record](docs/c1a-measurement-architecture.md) |
| C.1B | Roof drafting and measurement | Owner accepted and staging integrated. [Record](docs/c1b-roof-measurement.md) |
| C.1C | Foundation drafting and measurement | Complete. Owner accepted at R5.12 and integrated through PR #12. [staging CI #206](https://github.com/homeextent/planarmto/actions/runs/45928716470) passed |
| C.1D | Site drafting and measurement | Deferred |
| C.1S | Cross-workspace standardization | C.1S-A assessment complete. C2A-P-R1 and its F01 technically accepted locally. [R1 specification](docs/c1s-b-cross-workspace-interface-alignment.md) |
| C.1S-B1 | Coordinated Roof interface, construction and interaction | Accepted, integrated, qualified and protected. [Protected Roof staging baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline) |
| C.1S-B2 | Coordinated Floor interface | Integrated on `staging` via PR #18 & PR #19 (`OST-B`, docked FloorInspector, closed exterior shells, layer visibility). |
| DER-B | Orthogonal Roof soffit and independent physical overhangs | Technically accepted locally with DER-B-F01 and preserved under DER-B-E01 |
| DER-C | Irregular orthogonal Roof thermal insulation and independent thermal specifications | Technically accepted locally with DER-C-F01 and preserved under DER-C-E01 |
| DER-D | Coordinated Roof contractor construction inspector | Closed. ROOF-UI-03 and ROOF-UI-12 through ROOF-UI-14 technically accepted locally. |
| OST-A | Universal Object Snap Tracking, Roof-first | Owner accepted and integrated into staging with PR #16 |
| C.1E | Authoritative Floor measurement ledger, modular inspector & workspace consolidation (`FLR-01`–`FLR-07C`) | **Accepted, integrated, qualified and protected** on `staging` via [PR #20](https://github.com/homeextent/planarmto/pull/20) (`3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`; CI #226 & #227 702/702 + isolated WP integration; 23 implemented numbered `FMTO-R1` families, zero waste/pricing). [Development V13 handoff](docs/coding-agent-transition.md#development-v13-handoff-c1e-floor-closeout) |
| C.2 | Dedicated material takeoff reporting and optional material pricing | Planned: consolidated material reporting, purchasing conversions (including 16' plate stock snapping), stock requirements, waste factors, CSV/PDF, Material Catalogue & Pricing, and safe supplier synchronization adaptation. |
| v2.16.0 | Standalone material takeoff production release, with C.1D deferred | Separately authorized following integrated acceptance |
| D | Drawing library and revisions | Planned future |
| E | Drawing overlays | Planned future |
| F | Optional 3D visualization | Future consideration only |

## Scope and architectural boundaries

Floor, roof, foundation and site remain optional typed workspaces with independently calibrated geometry and histories, shared project settings/rates, and explicit measurement ownership. Existing valid floor formulas remain protected. Roof quantities are independent of floor gross area. Foundation quantities must derive from explicit geometry and specified assembly inputs, not inferred structural design.

C.1D remains deferred beyond v2.16.0. Retain optional site schema and existing records. Applicable site materials may be manually quantified with provenance, left explicitly pending, or excluded with a reason. Missing site quantities never become zero.

The System Bible governs [material takeoff, reporting and pricing](SYSTEM_BIBLE.md#material-takeoff-reporting-and-pricing-boundaries). C.2 supersedes the earlier comprehensive estimating scope. Labour, equipment, subcontractor quotations, financial allowances, overhead, profit and budgeting remain deferred. The existing supplier sync and historical rate data are preserved. Potential TIG Estimating exchange is separately gated and carries no release dependency.

Multi-page PDF import, multiple document assignment, workspace creation as needed, and verified architectural scale presets under shared project-level [Issue #14](https://github.com/homeextent/planarmto/issues/14) are elevated as a higher-priority shared project setup enhancement ahead of substantive `C.2` implementation. This prioritization does not introduce a mathematical or architectural dependency between PDF import and `C.2`; `C.2` planning may proceed independently. [UWS-PRJ](docs/universal-workspace-standard.md#3-uws-prj--universal-project-setup-drawing-import-and-calibration)

## Deferred scope

General irregular automatic roof skeleton generation, complex thermal boundaries and unsupported soffit geometry remain manual; no new runtime dependency or approximate fallback. General site grading, cut/fill, hardscape and landscaping drafting are future C.1D work. Preserve source data and optional workspace contracts; no destructive migration or automatic deletion. No structural engineering design, automatic topographic model, procurement claims or new hosting commitments implied.

### Deferred future Floor material integration opportunities

Documented as future integration opportunities in [FMTO-R1 Section 3](docs/floor-material-takeoff-requirements.md#3-deferred-future-floor-material-integration-opportunities) (not currently authorized application development; no engineering design, automatically inferred service routing, or unsupported structural assumptions):

- **Mechanical, electrical and plumbing distribution:** explicit electrical cable/conduit routing; water supply, sanitary, vent and gas piping; HVAC ductwork and distribution components; refrigerant and condensate routes; route-dependent fittings, supports and accessories; hydronic and electric radiant heating assemblies.
- **Cabinetry and architectural millwork:** cabinet module schedules; countertops and finished edges; cabinet panels, fillers, shelving and hardware; built-in storage and architectural millwork; advanced cabinetry manufacturing quantities if subsequently justified.
- **Advanced structural framing:** explicit joist direction and framing layout; irregular framing spans; multiple bearing lines; framed openings and associated trimmers; blocking, bridging and connectors; detailed framing member schedules; advanced lumber cutting and purchasing optimization *(retaining the currently accepted bounded short-span platform convention without describing it as a complete engineered framing layout)*.
- **Fasteners and installation materials:** framing and connector fasteners; sheathing and drywall fastening schedules; adhesives, tapes and sealants; membrane overlaps and seams; tile mortars and grout; product-specific application coverage.
- **Specialty construction systems:** expanded stairs and deck construction; detailed wet-area waterproofing assemblies; additional wall systems and specialty finishes; additional supported material quantities arising from contractor requirements.

## Subsequent Roof and tracking work

The owner prioritized ROOF-DER-01 and ROOF-DER-02 ahead of expanded Roof generation. DER-B and DER-C deliver bounded ROOF-DER-01 and ROOF-DER-02 at local technical checkpoints. Subsequent work requires its own authorized scope. Retain automatic initial thermal insets, deliberate overrides and explicit thermal boundary confirmation. Thermal insulation remains independent of finished soffit inclusion.

| ID | Scope |
|---|---|
| ROOF-DER-01 | Automatic horizontal soffit derivation from supported generated irregular orthogonal Roof perimeters. Technically accepted locally in DER-B and DER-B-F01. |
| ROOF-DER-02 | Automatic horizontal and sloped thermal insulation derivation from supported irregular orthogonal Roof footprints. Technically accepted locally in DER-C and DER-C-F01. |
| ROOF-UI-03 | Technically accepted in DER-D. Applicable construction dimensions display in inches or millimetres with canonical feet, precision, explicit zero and exact drafting preserved. |
| ROOF-UI-12 | Technically accepted in DER-D. Eligible untouched soffit drafts offer 16 inches when finished soffit is explicitly included. Confirmed depths, overrides and deliberately cleared inputs retain precedence. |
| ROOF-UI-13 | Technically accepted in DER-D. Roof perimeter construction coordinates fascia, eavestrough and finished soffit run alongside independent soffit and thermal workflows. |
| ROOF-UI-14 | Technically accepted in DER-D. Foundation-aligned Roof construction cards show committed applicability and dimensions, incomplete physical depths and pending drafts. |
| DER-E | Principal construction functionality owner accepted across PA01–PA04. DER-F resolved its Roof usability follow-ups. |
| DER-F | R1 and R2 scope complete. FA01–FA07 owner accepted locally. |
| ROOF-UI-15 | Accepted in R1. Contextual perimeter controls and selected assignment scope with complete workspace context. |
| ROOF-UI-16 | Accepted in R1. Canvas edge identification for individual overhangs and thermal insets. |
| ROOF-UI-17 | Accepted in R1. Disclosure navigation during unresolved inputs and feedback in collapsed summaries. |
| ROOF-UI-18 | Accepted in R1. Combined perimeter and Soffit review where eligible with reviewed sequential fallback. |
| ROOF-UI-19 | Accepted in R1. Eligible per-system exclusions and confirmed exception protection. |
| DER-F-OBS-01 | Resolved and practically accepted in R2. Canvas selection recognizes complete assemblies with verified associated construction. |
| ROOF-UI-20 | Accepted in R2. Successful generation selects the committed assembly and opens Construction. |
| ROOF-UI-21 | Accepted in R2. Eligible residential drafts, contextual Soffit and advanced physical-only overhang. |
| UX-HIST-01 | Shared Undo/Redo working-context retention in Roof and Floor. Technically and practically accepted locally with HP01 and HP02 passed. [Acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v11-ux-hist-01-final-acceptance) |
| ROOF-GEN-01 | Specify automatic intersecting gable generation as a future capability. |
| ROOF-GEN-02 | Specify automatic mixed hip/gable generation as a separate future capability. |
| OST-B | Integrated on `staging` via PR #18 — shared Object Snap Tracking and hold-`S` override in Floor drafting. |
| OST-C | Adopt the shared tracker in Foundation under separate authorization. Foundation R5.12 remains frozen. |

## Release and closure protocol

Use feature branches and PRs for application integration, with exact-head CI, technical review and applicable owner production-preview acceptance. Approved documentation-only publication follows the proportionate procedure in DEVELOPER.md, including the narrow exception for synchronized staging. Preserve exact accepted source and integration evidence and distinguish verified evidence from owner reports. Production v2.15.1 remains in place until separately authorized promotion and live verification. [Documentation-only methodology](DEVELOPER.md#proportionate-development-and-documentation-only-changes)

## Next authorization gates

All three active measurement workspaces are now protected staging baselines: **Foundation `R5.12` (frozen)**, **Roof `C.1S-B1` (protected)**, and **Floor `C.1E` (protected)** (`staging` `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`, PR #20, CI #226 & #227 702/702 + isolated WordPress integration). **UTM-R1** (Unified Tape Measure & non-blocking underlay calibration, [PR #21](https://github.com/homeextent/planarmto/pull/21)) is integrated on `staging` at `ab5cacd960d5c2efb08f6d14e062a0dd1c487ef3` (pre-merge [CI #46914852485](https://github.com/homeextent/planarmto/actions/runs/46914852485) & post-merge [CI #46939133597](https://github.com/homeextent/planarmto/actions/runs/46939133597)). **PDF-ASSIGN-R1** (Issue #14 project-level multi-page PDF import, residential presets & verified architectural scale presets, [PR #23](https://github.com/homeextent/planarmto/pull/23)) is integrated on `staging` at `49b25933235676ed1e9736de10dcfb49c467fc6d` (pre-merge [CI #46962747415](https://github.com/homeextent/planarmto/actions/runs/46962747415) & post-merge [CI #46964558741](https://github.com/homeextent/planarmto/actions/runs/46964558741), 579 Node + 176 Chromium = 755/755 + isolated WordPress integration). **RIM-ENV-R1** (Automatic Rim Joist Exterior Envelope Derivation & Unified Exterior Wall Construction Specifications, [PR #25](https://github.com/homeextent/planarmto/pull/25)) is integrated on `staging` at `40614090ebe1af9865113f7b1309dc45a8c613b6` (pre-merge [CI #47015235160](https://github.com/homeextent/planarmto/actions/runs/47015235160) & post-merge [CI #47020002950](https://github.com/homeextent/planarmto/actions/runs/47020002950), 586 Node + 177 Chromium = 763/763 + isolated WordPress integration). **GABLE-ENV-R1** (Floor-Derived Exterior Gable Envelope Measurement, [PR #28](https://github.com/homeextent/planarmto/pull/28)) is integrated on `staging` at `2e5b10c32c2a3d1e5fb494428fad331b12b464a7` (pre-merge [CI #47167589320](https://github.com/homeextent/planarmto/actions/runs/47167589320) / job `144471827071` & post-merge [CI #47169502064](https://github.com/homeextent/planarmto/actions/runs/47169502064) / job `144478648825`, 595 Node + 178 Chromium = 773/773 + isolated WordPress integration). **ELEV-R1-A** (Typed Exterior Elevation workspace, full-page PDF assignment & Floor-aligned UI shell, [PR #33](https://github.com/homeextent/planarmto/pull/33)) is integrated on `staging` at `df56d3a7a8e7f9dda8c1e6b509821bede14066c9` (pre-merge [CI #47403287741](https://github.com/homeextent/planarmto/actions/runs/47403287741) & post-merge [CI #47405756864](https://github.com/homeextent/planarmto/actions/runs/47405756864) / job `145295739809`, 606 Node + 181 Chromium = 787/787 + isolated WordPress integration). **ELEV-R1-B** (Elevation surface tracing, straight-line division, assembly-to-region envelope inheritance, host-owned opening cutouts with multi-region allocation, explicit linear measurements, OST & authoritative Elevation ledger, [PR #34](https://github.com/homeextent/planarmto/pull/34)) is now integrated on `staging` at `d285e1917916579938fdd23d26502a267636547f` (pre-merge [CI #47683761657](https://github.com/homeextent/planarmto/actions/runs/47683761657) / job `146190549458` & post-merge [CI #47684827746](https://github.com/homeextent/planarmto/actions/runs/47684827746) / job `146193885975`, 614 Node + 182 Chromium = 796/796 + isolated WordPress integration).

### Revised development priority sequence
1. ~~**`C.1E` documentation closeout (`C.1E-CLO-01`)**~~ — **Complete** (`staging` `0e847d08bbbdef17f56a6ab3a057ea35b907c106`).
2. ~~**Unified Tape Measure functional restoration and calibration workflow reconciliation (`UTM-R1`)**~~ — **Complete** ([PR #21](https://github.com/homeextent/planarmto/pull/21), `staging` `ab5cacd960d5c2efb08f6d14e062a0dd1c487ef3`; `tests/floor-measurements.test.ts` and `tests/tape-measure.test.ts` added to `.github/workflows/validate.yml`).
3. ~~**Issue #14 (`PDF-ASSIGN-R1`)**~~ — **Complete** ([PR #23](https://github.com/homeextent/planarmto/pull/23), `staging` `49b25933235676ed1e9736de10dcfb49c467fc6d`; multi-PDF/multi-page workspace assignment, residential workspace presets, verified architectural scale presets, replacement safeguards, and `tests/pdf-scale-calibration.test.ts` added to `.github/workflows/validate.yml`).
4. ~~**Rim Joist Exterior Envelope Band (`RIM-ENV-R1`)**~~ — **Complete** ([PR #25](https://github.com/homeextent/planarmto/pull/25), `staging` `40614090ebe1af9865113f7b1309dc45a8c613b6`; automatic wood-framed rim-band exterior envelope derivation, depth-aware structural framing specs, unified exterior wall envelope contract, engine-enforced integrated-WRB suppression, and per-material UI rollups with inline `Wall + Rim Band` breakdowns).
5. ~~**Floor-Derived Exterior Gable Envelope (`GABLE-ENV-R1`)**~~ — **Complete** ([PR #28](https://github.com/homeextent/planarmto/pull/28), `staging` `2e5b10c32c2a3d1e5fb494428fad331b12b464a7`; Floor-level `floorGables` anchored to collinear exterior wall runs, full-run and partial-span coverage with overlap prevention, XOR gable opening deductions with confirmed-zero support, covered-wall material inheritance/overrides, topology reconciliation, and `Wall + Rim Band + Gable` breakdowns).
6. ~~**`ELEV-R1-A` — Typed Exterior Elevation workspace and PDF assignment**~~ — **Complete** ([PR #33](https://github.com/homeextent/planarmto/pull/33), `staging` `df56d3a7a8e7f9dda8c1e6b509821bede14066c9`; generic typed `elevation` workspace in Schema `v3`, full-page PDF assignment & `UTM-R1` scale calibration, minimal `ElevationAssemblyRecord` contract, strict tool/entity isolation, Floor-aligned `ElevationToolbar`/`ElevationInspector`, and `tests/elevation-workspace.test.ts` added to `.github/workflows/validate.yml`).
7. ~~**`ELEV-R1-B` — Elevation surface tracing, material specifications, openings and linear measurements**~~ — **Complete** ([PR #34](https://github.com/homeextent/planarmto/pull/34), `staging` `d285e1917916579938fdd23d26502a267636547f`; additive Schema `v3` `elevationEntities`, host/region/division workflow with inch/mm split & leaf merge, host-owned multi-region opening deductions & opt-in trim presets, assembly-level `Cladding Only`/`Full Envelope` defaults with integrated-WRB suppression, qualified ear-clipping geometry math, `ObjectSnapTracking` & sticky OSNAP, Floor-aligned inline toolbar & per-assembly `Quantities` filtering, and `tests/elevation-measurements.test.ts` added to `.github/workflows/validate.yml`).
8. **`EXT-AUTH-R1` — Cross-workspace exterior envelope measurement authority** *(Next)* (layer-level and coverage-level authority, duplicate prevention across Floor & Elevation, integrated-WRB conflict detection).
9. **`C.2` consolidated material reporting, purchasing conversions, stock requirements, material catalogue, and optional pricing** (including 16' plate stock snapping, waste factors, and safe supplier synchronization adaptation).
10. **Integrated acceptance and separately authorized production promotion (`v2.16.0`)**.

`.github/workflows/validate.yml` now executes 11 Node suites (`614` Node tests) + `182` Chromium tests (`796` CI tests total) plus isolated WordPress integration. Separately gated `OST-C` (Foundation tracker adoption), `ROOF-DER-03`, Site `C.1D`, future Roof/Foundation Floor-baseline UI restyling, and other deferred requirements retain their independent gates. [Development V13 handoff](docs/coding-agent-transition.md#development-v13-handoff-c1e-floor-closeout)
