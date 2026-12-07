# PlanarMTO — Residential Material Takeoff and Reporting

**PlanarMTO** is a browser-based tool for residential contractors to calibrate architectural drawings, trace construction and quantify specified materials. Its measurement workspaces support independently measured construction and are being developed toward workspace and consolidated material reporting. Current production and staging capabilities differ. See the [governing product design philosophy](SYSTEM_BIBLE.md#governing-product-design-philosophy).

---

## Development status

Increment B and C.1A–C.1C are integrated into staging. See [ROADMAP.md](ROADMAP.md) for the authoritative development sequence. C.1A establishes canonical schema v3, explicit-only scope assignments (unquantified, assigned, excluded with reason), specialist entity and quantity contracts, independent workspace geometry/calibration, shared settings/rates and validated complete-project persistence. Assignment is not measurement completeness. Historical legacy/unversioned projects are retired; unsupported saved records remain export-only, without automatic deletion. Bounded explicit v2 preview migration is supported without guessing specialist geometry. Existing floor formulas are retained; roof measurement is integrated, foundation C.1C is integrated into staging, C.1D site drafting is deferred, the C.1S-A read-only Floor and Roof alignment assessment is complete, C.1E coordinates material measurement and C.2 plans dedicated material reporting with optional pricing. The feature descriptions below include existing floor engine capabilities, not an assertion that consolidated reporting is currently enabled. See [C.1A specification and acceptance](docs/c1a-measurement-architecture.md). Production remains v2.15.1; v2.16.0 is separately gated.

Foundation `R5.12` (frozen), Roof `C.1S-B1` (protected), and Floor `C.1E` (protected) are the accepted workspace baselines in `staging`. PR #16 integrated Roof at `5649520401ab4c7d6c7a57aafaffc70ec38768bd` (staging CI #214 passed). PR #18 (`OST-B`), PR #19 (`C.1S-B2`), and [PR #20](https://github.com/homeextent/planarmto/pull/20) (`C.1E` `FLR-01`–`FLR-07C`) integrated Floor at `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e` (pre-merge [CI #226](https://github.com/homeextent/planarmto/actions/runs/46797669242) and post-merge [CI #227](https://github.com/homeextent/planarmto/actions/runs/46798601671) each passed 532 Node + 170 Chromium = 702/702 plus isolated WordPress integration). **UTM-R1** ([PR #21](https://github.com/homeextent/planarmto/pull/21), merged December 2, 2026 at `ab5cacd960d5c2efb08f6d14e062a0dd1c487ef3`, pre-merge [CI #46914852485](https://github.com/homeextent/planarmto/actions/runs/46914852485) & post-merge [CI #46939133597](https://github.com/homeextent/planarmto/actions/runs/46939133597)) restored the unified SketchUp-style **Tape Measure** (`M`) and non-blocking **Underlay Scale Calibration Review** across Floor, Roof, and Foundation without mutating Schema `v3` or specialist engines. **PDF-ASSIGN-R1** ([PR #23](https://github.com/homeextent/planarmto/pull/23), Issue #14, merged December 2, 2026 at `49b25933235676ed1e9736de10dcfb49c467fc6d`, pre-merge [CI #46962747415](https://github.com/homeextent/planarmto/actions/runs/46962747415) & post-merge [CI #46964558741](https://github.com/homeextent/planarmto/actions/runs/46964558741), 579 Node + 176 Chromium = 755/755 + isolated WordPress integration) added project-level multi-PDF/multi-page drawing import, residential workspace creation presets + custom labels, verified architectural/metric/engineering/custom scale presets integrated with `UTM-R1` Tape Measure verification, replacement safeguards, and additive Schema `v3` provenance/calibration metadata. **RIM-ENV-R1** ([PR #25](https://github.com/homeextent/planarmto/pull/25), merged December 2, 2026 at `40614090ebe1af9865113f7b1309dc45a8c613b6`, pre-merge [CI #47015235160](https://github.com/homeextent/planarmto/actions/runs/47015235160) & post-merge [CI #47020002950](https://github.com/homeextent/planarmto/actions/runs/47020002950), 586 Node + 177 Chromium = 763/763 + isolated WordPress integration) added automatic rim joist exterior envelope derivation, depth-aware structural floor framing specifications, a unified exterior wall envelope contract with engine-enforced integrated-WRB duplicate suppression, and per-material exterior envelope rollups with inline `Wall + Rim Band` breakdowns. **GABLE-ENV-R1** ([PR #28](https://github.com/homeextent/planarmto/pull/28), merged December 3, 2026 at `2e5b10c32c2a3d1e5fb494428fad331b12b464a7`, pre-merge [CI #47167589320](https://github.com/homeextent/planarmto/actions/runs/47167589320) & post-merge [CI #47169502064](https://github.com/homeextent/planarmto/actions/runs/47169502064), 595 Node + 178 Chromium = 773/773 + isolated WordPress integration) added Floor-derived symmetrical triangular gable exterior envelope measurement anchored to collinear exterior wall runs (full-run and partial-span coverage with overlap prevention, XOR gable-only opening deductions with explicit zero support, per-layer overrides with integrated-WRB suppression, topology reconciliation, and `Wall + Rim Band + Gable` ledger breakdowns). **ELEV-R1-A** ([PR #33](https://github.com/homeextent/planarmto/pull/33), merged December 4, 2026 at `df56d3a7a8e7f9dda8c1e6b509821bede14066c9`, 606 Node + 181 Chromium = 787/787), **ELEV-R1-B** ([PR #34](https://github.com/homeextent/planarmto/pull/34), merged December 6, 2026 at `d285e1917916579938fdd23d26502a267636547f`, 614 Node + 182 Chromium = 796/796), and **ELEV-R1-C** ([PR #35](https://github.com/homeextent/planarmto/pull/35), merged December 6, 2026 at `6f6c582aabd9fd9d39ca2a31452f87dd73be5365`, pre-merge [CI #47703866396](https://github.com/homeextent/planarmto/actions/runs/47703866396) & post-merge [CI #47704852053](https://github.com/homeextent/planarmto/actions/runs/47704852053), 618 Node + 183 Chromium = 801/801 + isolated WordPress integration; `feature/elev-r1-c` @ `b1477cf86d66a7fb468a790241f04c8e8dc33d81` retained) integrated the typed Exterior Elevation workspace, surface tracing/division, host-owned opening cutouts, explicit linear features, OST/OSNAP, authoritative local Elevation ledger, and unified `Select & Move` direct drag with strict host/assembly/overlap safeguards. **EXT-AUTH-R1-A** ([PR #36](https://github.com/homeextent/planarmto/pull/36), merged December 6, 2026 at `54fc8534ff7c19d2f149814e897ad2565878c322`, pre-merge [CI #47729658762](https://github.com/homeextent/planarmto/actions/runs/47729658762) & post-merge [CI #47730866685](https://github.com/homeextent/planarmto/actions/runs/47730866685), 623 Node + 184 Chromium = 807/807 + isolated WordPress integration; `feature/ext-auth-r1-a` @ `711cd131ee2f4c6d738f725d8daa8891637f0688` retained) integrated cross-workspace exterior envelope measurement authority across Floor and Exterior Elevation workspaces (conditional PDF-import authority setup, single project-level `layers` policy with `Automatic` vs. `Confirmed` origin, workspace-family aggregation, distinct `measuredSubtotal` vs. `authoritativeTotal`, `UWS-PRJ-08` scale-verification gating, Elevation coverage invalidation, conservative integrated-WRB specification conflict detection, and synchronized Floor/Elevation authority controls). Production `main` remains `v2.15.1` (`0423cb605d99d32b6a537f01e7115157388b9ccd`) and project schema remains `v3`. [Protected Roof staging baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline) · [Development V13 handoff](docs/coding-agent-transition.md#development-v13-handoff-c1e-floor-closeout)

The owner accepted Roof-first Universal Object Snap Tracking (OST-A-R1, Amendment A and F01) at application checkpoint `625466d3036c0678f2d878160c19bcd5751506d7` after four practical contractor workflows passed. Hover over an endpoint to acquire one reference for horizontal or vertical tracking. Hold unmodified **S** to bypass optional snapping temporarily. Roof-first adoption is included in staging through PR #16. [Acceptance evidence](docs/coding-agent-transition.md#ost-a-acceptance-evidence)

The owner accepted Roof interface R1–R3 and R3-F01 locally. These refinements align assembly pitch entry, organize quantities by selection, and streamline perimeter, opening, soffit and insulation specifications. Bulk edge assignments reconcile affected derived soffit while preserving confirmed insulation. DER-B and DER-B-F01 are technically accepted locally. The Roof workspace can derive horizontal soffit from supported generated orthogonal assemblies and retain physical overhang depths when finished soffit is excluded. DER-C and DER-C-F01 are technically accepted locally. Automatic thermal derivation supports rectangular and eligible irregular orthogonal Roof assemblies, with independent insets, deliberate rectangular exclusions and horizontal or sloped measurement basis. The technically accepted local DER-D inspector adds contractor-scaled construction dimensions, an eligible editable 16-inch soffit draft, and graphical Roof perimeter, Soffit and Thermal insulation cards. DER-D is closed. The owner accepted DER-E principal construction functionality across four workflows with recorded usability qualifications. DER-F-R1 and R2 passed all seven practical workflows locally. The accepted inspector adds contextual construction, coordinated perimeter and soffit review, reliable assembly reselection and eligible residential drafts. The staging baseline also includes UX-HIST-01, which retains valid Roof and Floor selections through Undo and Redo. [DER-F acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v10-der-f-final-acceptance) · [DER-E practical acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v9-der-e-practical-acceptance) · [Roof acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v7-acceptance) · [DER-B checkpoint](docs/c1s-b1-roof-interface-evidence.md#development-v8-der-b-technical-acceptance) · [DER-C checkpoint](docs/c1s-b1-roof-interface-evidence.md#development-v8-der-c-technical-acceptance) · [DER-D checkpoint](docs/c1s-b1-roof-interface-evidence.md#development-v9-der-d-technical-acceptance) · [Roadmap](ROADMAP.md#subsequent-roof-and-tracking-work)

The [Universal Workspace Design & Interaction Standard (UWS-R1)](docs/universal-workspace-standard.md) guides workspace specifications. `OST-B` (PR #18), `C.1S-B2` (PR #19), and **C.1E (`FLR-01`–`FLR-07C`, [PR #20](https://github.com/homeextent/planarmto/pull/20))** are integrated on `staging` (`3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`), establishing **Floor `C.1E`** as a protected accepted baseline covering all **23 implemented numbered `FMTO-R1` families** (`01`–`23`, preserving historical 22-family traceability: bounded short-span platform framing with joist piece counts/stock lengths/rim board, multi-shell assemblies, wall-face geometry separation, primary measured studs & plates, T-junction partition clipping/deduction & collinear run auto-heal, room finishes & primary measured resilient channel, openings/ply-multiplied headers/North American `LH`/`RH` door handing, MEP/structural schedules with true-scale stairs & column height, `HVAC & Mechanical` Family `23`, collapsed-by-default modular Construction cards, color-coded left palette & two-level Master Trade `Quantities` ledger, and single-line canvas HUD `Ortho 90°`). Next priority ahead of production promotion: `C.2` consolidated material reporting, purchasing conversions, waste factors, and optional pricing. `EXT-AUTH-R1-B` (ID-backed `Hybrid` physical coverage allocation), `ELEV-R1-D` (Confirmed Derived Siding Accessories), Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`), `OST-C`, `ROOF-DER-03`, and Site `C.1D` remain separately gated.

## C.1C foundation owner acceptance

The owner formally accepted R5.12 and C.1C at `49deaa8d7b7801efd8bc0a89021e3fe4b41b7896`. The documented baseline is 342 local regressions and [CI #204](https://github.com/homeextent/planarmto/actions/runs/45926069625). Application development is frozen. [PR #12](https://github.com/homeextent/planarmto/pull/12) merged into staging at `b4457da23c1e1aa9b899218d7b375b2af8520180`. Exact post-merge [staging CI #206](https://github.com/homeextent/planarmto/actions/runs/45928716470) passed all required stages, including isolated WordPress integration. Production is v2.15.1 and project schema is v3. [formal acceptance and deferred-refinement register](docs/c1c-local-acceptance.md#formal-owner-acceptance). Development history is preserved in the [technical evidence register](docs/c1c-r5-technical-evidence.md) and [agent transition](docs/coding-agent-transition.md).

## C.1B roof measurement (staging integrated)

Merged PR #10 implements roof-specific projected drafting, pitch/direction, classified edges, opening deductions, raw soffit/insulation quantities and deterministic rectangular roof generation. R4 adds direct edge selection, live precision dimensions, explicit bulk assembly assignments, confirmed rectangular soffit and thermal derivation with exclusions, pending applicability, group-controlled editing and dependency-safe roof assembly deletion (Shift-click, window/crossing and whole-assembly selection). Schema v3 is extended additively; legacy roofs are not silently grouped. Irregular outlines retain manual drafting. Owner reported all ten R4-L01–L10 local acceptance checks passed on candidate `fb60747f83183016694f4c54ac2dbc609087f5e5` (2026-11-24 Toronto local date); zero failures or deferred checks reported. A07 and A08 remediation accepted. [CI #129](https://github.com/homeextent/planarmto/actions/runs/45542671356), job 138964708488, passed 127/127 tests (87 engine/contract, 40 Chromium) and all validation stages on that exact commit. Owner authorized documentation-only closeout, staging integration and post-merge CI, subject to final exact-head CI and applicable protections. Production main/v2.15.1 remains separately gated. No application changes after owner-tested source are authorized. See the [R4 acceptance record](docs/c1b-r4-specialist-usability.md#r4-e-formal-owner-acceptance). C.1B staging integration: owner accepted `fb60747f83183016694f4c54ac2dbc609087f5e5` (10/10 local checks; CI #129, 127/127 tests). Documentation-only head `8d707902adbf7365ef6e78a64bdab90ce634732e` passed [CI #132](https://github.com/homeextent/planarmto/actions/runs/45544873706) (127/127, job 138971962757). [PR #10](https://github.com/homeextent/planarmto/pull/10) merged into staging at `3649f546cbf0a6e19b831753181cc8616330c22c`; owner confirmed clean synchronized local staging and successful post-merge CI #133. Merge and branch identity independently verified; CI #133 is owner-reported, with exact run ID/job logs not independently retrieved because the commit lookup omits push runs. No production promotion; main remains v2.15.1 at `0423cb6`. No consolidated reporting until C.2.

## Product direction

Standard drafting focuses on geometry, confirmed construction inputs and measured quantities. Planned Reporting provides workspace and consolidated material takeoff, sourced manual quantities, purchasing adjustments, optional rates, and CSV/PDF exports. Existing rate profiles, CSV exchange, Ontario rate sync and the HD Price Scraper remain supported assets for future compatibility assessment. Legacy features below describe existing functionality. Labour and comprehensive estimating are deferred from the planned release. Future TIG Estimating exchange is optional and separately gated. [Governing architecture](SYSTEM_BIBLE.md#material-takeoff-reporting-and-pricing-boundaries).

## Key Features

### 1. Interactive 2D Vector CAD Canvas
- **Planar Graph Drafting**: Automatic node snapping, collinear vertex intersection, orthogonal locking (90° Ortho), and live dimension overlays.
- **Decoupled Grid & Object Snapping (OSNAP)**: Separated background grid snapping (1', 6", 1") from object vertex snapping (OSNAP). Disabling grid snap allows drafting free-form wall lengths and precise fractional dimensions while retaining magnetic node-to-node snapping.
- **OSNAP Sticky Node Locking & Hysteresis**: Implemented a sticky node capture ($15\text{px}$) and breakout ($30\text{px}$) hysteresis mechanism for drafting tools. Endpoints stay firmly bound to target vertices until intentionally pulled beyond the breakout threshold, accompanied by bright green glowing target rings and a "LOCKED" visual indicator on the canvas.
- **2D Blueprint Underlay & World Coordinate Alignment**: Import floor plan images (`.png`, `.jpg`, `.webp`, `.svg`) with **World Coordinate Bounding Box** anchoring. Underlays are strictly bound to CAD world coordinates (`worldX`, `worldY`, `feetPerPixel`), ensuring they remain perfectly aligned with drafted walls regardless of canvas zoom or pan.
- **Native Pixel Scale Calibration Pipeline**: Establish a precise pixel-to-foot mapping using a 2-point reference scale tool. Features **360° free-floating reference selection** (default) or **Shift-key Ortho locking** for exact 90° axes. Includes **automatic grid snap bypass** during calibration. Auto-scaling is isolated to initial file uploads, preventing post-calibration image inflation during project reloads.
- **Interactive Blueprint Alignment**: Support for real-time drag-and-move canvas positioning for unlocked blueprints and a one-click "Center on Screen" action in the Inspector Panel.
- **Streamlined Underlay Inspector Card**: Replaced complex numeric fields with 5 mistake-proof controls: Opacity Slider, Visibility Toggle, Lock Toggle, Re-Calibrate Scale, and Remove Image.
- **Multi-Corner Drag Anchoring & Magnetic Snapping**: Enhanced room movement via specific corner nodes with multi-corner magnetic snapping and visual snap indicators.
- **Orthogonal Rectangular Corner Resizing**: Constrained corner dragging on 4-node rectangular rooms to automatically adjust adjacent nodes, preserving 90° wall joins.
- **Marquee Box Selection**: Click-and-drag box selection across canvas entities (walls, vertices, rooms, apertures, stamps, annotations) with support for multi-item group dragging.
- **Custom Canvas Context Menu**: A dark-themed, floating right-click context menu on the CAD canvas for rapid clipboard and item management.
- **Sub-Pixel Precision**: Enforces true interior clear-space drafting capabilities via a synchronized dual-geometry pipeline.
- **Active Wall Type Presets**: Pre-selection of wall framing assemblies (Interior 2x4, Exterior 2x6, Foundation 10") prior to drafting, ensuring new segments inherit correct thickness and cladding properties instantly.
- **Universal Aperture Type Switcher & Inch Presets**: Integrated an Aperture Type switcher allowing instant conversion between door and window types, with inch-based dimension inputs (width/height in inches) and common architectural quick size presets.
- **Parametric Apertures & Smart Boundary Clamping**:
  - Doors: Passage, Exterior, Pocket (with slide direction toggle), Bifold Single (30"), Bifold Double (60"), Patio Sliders, and Overhead Garage. Features an **Expanded 8-Tier Door Rate Model** with unique rate keys for each subtype.
  - Windows: Standard, Picture, Slider with dynamic style multipliers (Slider 1.0x, Fixed Picture 0.85x, Casement Crank 1.25x) and exterior color finish scaling (White Vinyl 1.0x, Black Exterior 1.175x). Standard window stamp initial placement defaults to 36" W × 48" H.
  - Openings: Cased wall openings / archways that preserve room topology for flooring and ceiling take-offs.
  - **Boundary Clamping & Overlap Prevention**: Enforces a minimum 1" jamb allowance from corners/ends during placement and property adjustments; automatically pushes overlapping apertures along the wall to maintain physical realism.
  - **Structural Header Framing Take-Off**: Automatically calculates doubled 2x header lumber linear footage (`apertureHeadersLf`) for every window and door rough opening.
- **Exterior Trim & Capping Engine**: Dynamic linear foot (LF) exterior opening trim calculations for Windows and Exterior Doors, supporting Standard Nailing Fin, 2" Vinyl Brickmold, Aluminum Site-Brake Capping, and Vinyl Brickmold + Sub-Sill Nose.
- **Architectural Stamps**: Placed fixtures with automatic clearance envelope visualization (toilets, sinks, bathtubs, kitchen islands, appliances, LED potlights, GFCI receptacles, 240V EV chargers, subpanels, HVAC condensing units). Includes **4-Tier Water Heater Spec Engine** (40-Gal Tank, 50-Gal Tank, Tankless Gas/Electric, Hybrid Heat Pump Tank).
- **Hardscapes & Decks (Ledger vs. Freestanding Railing)**: Outer structural zones including composite decks with automatic house ledger edge detection (`computeDeckLedger`), separating structural ledger board attachment LF from open perimeter railing LF.
- **Dimensioning & Annotations**: Aligned dimension strings and leader text callouts. Canvas aperture labels are formatted in rounded whole inches (e.g., `D32"x80"`, `W36"x48"`) for professional clarity.

### 2. Computational Geometry & Automatic Room Face Detection
- **PSLG Half-Edge Graph Traversal**: Computes interior polygonal cycles from undirected wall segments in real time.
- **Winding Order & Hole Subtraction**: Computes exterior boundary perimeters and interior room boundaries with Shoelace formula and point-in-polygon ray casting.
- **Dynamic Net & Gross Area**: Computes gross building footprint, net interior conditioned area, exterior wall linear footages, and individual room finish schedules.

### 3. Dual-Cost Estimation & Multi-Trade Quantity Surveying
- **Dual-Layer Rate Architecture**: Implements a strict separation between **Global Master Rates** (stored in WordPress user metadata for tenant-wide persistence) and **Project Cost Rates** (frozen snapshots stored within the project state). This allows users to update global pricing without unintentionally altering historically saved project estimates.
- **One-Click Live Ontario Rates Sync & Cloud Scraper Quick-Launch**: Integrated direct live rate synchronization in the Rate Customizer modal (`RateCustomizerModal`) with a quick-launch link button to the **Ontario Retail Takeoff Sync** web app (`https://planarmto-takeoff-sync.ai.studio/` or `VITE_TAKEOFF_SYNC_APP_URL`) for refreshing Home Depot Canada pricing into Google Sheets before pulling updated rates. Establishes a zero-header, CORS-safe browser fetch to a Google Apps Script Web App querying live material & labor unit rates for Ontario, automatically normalizing item names (handling quotes and trade naming variances) and updating trade timestamps without requiring manual CSV exports or uploads.
- **Split Material & Labor Rates**: Configurable unit rates for all items across 7 construction divisions with independent per-category `categoryLastUpdated` timestamp tracking and trade-specific CSV export/import for RFQ distribution. Includes **Dynamic Matrix Inclusion Toggles** (eye icons) for individual line items like Patio Sliders, Bifold Doors, and Cased Openings.
- **Granular Electrical Panel Amperage Tiers**: Support for 6 distinct rate tiers (Main Panel 100A, 200A, 400A and Subpanel 60A, 100A, 125A) with dynamic configuration dropdowns in the Inspector card.
- **Lighting & Device Stamp Suite Expansion**: Added CAD stamps and rate models for 3-Way Switches ($3W), Wall Sconces/Interior Fixtures, Exterior Coach Lights, and Soffit/Eaves Downlights.
- **Dual-Geometry Accuracy**: Synchronized calculation of structural framing vs. interior finishes using independent geometric layers for unmatched take-off precision. Defaults to **Interior Finish Mode** for trade-focused drywall and finish scheduling.
- **Enhanced Rate Customizer**: Integrated "Sync Master", "Save as Master Template", and "Apply to Project" actions for rapid pricing synchronization across multiple projects.
- **Commercial Markups & Financial Rollups**: Built-in logic for Company Overhead, Profit, Project Management, and Contingency percentages.
- **Ceiling Profiles & Area Multipliers**: Support for Flat (1.00x), Vaulted (1.18x), Tray (1.25x), Coffered (1.45x), and Custom ceiling profiles in the Room Face Properties inspector. Automatically scales ceiling drywall and paint quantities based on the selected profile multiplier.
- **Jobsite Waste Factors**: Adjustable Waste/Scrap multipliers applied directly to base quantities prior to markup.
- **Precise Deduction Formulas**:
  - Net Wall Drywall & Paint: Subtracts door/window rough openings and deductions based on interior/exterior wall configurations. Supports independent thickness selection (1/2" Standard, 5/8" Type X Fire-Rated, 1/2" Moisture Board / Greenboard) with mapped unit rates.
  - Stud & Plate Framing: Bottom sole plates, top double plates, corner studs, partition junctions, and jack/king/header timber framing for all openings. Includes integrated Resilient Channel (RC-1) ceiling grid calculation ($\text{Ceiling SF} \times 0.90\text{ LF/SF}$) for acoustic/fire-rated assemblies.
  - Fenestration & Enclosures: Dynamic area-based window pricing ($\text{\$/SF}$) with an automated $6.0\text{ SF}$ minimum billing floor per unit, plus independent linear feet perimeter calculations for interior/exterior casing trim.
  - Historical floor concrete and slab insulation formulas remain regression references. Current foundation quantities come from confirmed specialist geometry and construction specifications. See the [foundation specification](docs/c1c-foundation-measurement.md).
  - Roofing Envelope: Pitch multiplier calculation ($\sqrt{1 + (P/12)^2}$), architectural shingles (bundles/squares), underlayment felt, drip edges, and ridge vents. Auto-roofing projects over non-foundation footprints only. Merging rooms via wall deletion automatically inherits the maximum ceiling height across parent room polygons for consistent roofing elevations.
  - Finishes & Thermal Envelope: Multi-tier insulation system covering exterior walls, cathedral hot roofs, blown attic spaces, sound partitions, and elevated floor assemblies. Supports real-time Board Foot volume calculations ($\text{BF} = \text{SF} \times \text{Depth}_{\text{in}}$) for open-cell and closed-cell spray foam with custom depth sliders. Finish flooring with configurable waste factors (default 10%), interior wall paint (2 coats @ 350 SF/gal), and ceiling drywall (1/2" Standard or 5/8" Type X). Foundation walls and rooms are automatically stripped of interior finishes. Interior face dimensioning provides clear-distance measurements from interior corners rather than centerline endpoints.
- **Thermal Envelope & Insulation Engine**:
  - **Comprehensive Multi-Tier Assemblies**: Covers exterior walls, cathedral ceilings/hot roofs, unconditioned attic flat blown assemblies, interior acoustic partitions (sound batts), and elevated/cantilevered floors.
  - **Board Foot ($\text{BF}$) Volumetric Pricing**: Automatic board-foot calculations ($\text{BF} = \text{SF} \times \text{Depth}_{\text{in}}$) for spray foam assemblies (2 lb Closed-Cell @ wall/floor/roof rates, 0.5 lb Open-Cell) with dynamic thickness depth sliders ($1.0" - 12.0"$).
  - **Southern Ontario Defaults**: Central defaults configured to Fiberglass Batt R-20 for exterior walls and Uninsulated (`'none'`) for floors, matching local building code baselines.
  - **Global-to-Local Override Architecture**: Global project-level defaults in Global Settings seamlessly overridden at the individual segment or room level via Wall and Room Inspector cards.
  - **Dynamic Schedule Itemization**: Real-time line-by-line itemization of active $\text{\$/SF}$ and $\text{\$/BF}$ insulation takeoffs in the MTO matrix, print schedule, and subcontractor exports with non-zero filtering.
  - Electrical & Plumbing: Automated take-offs for fixtures, wiring homerun lengths, piping runs, and life safety devices. Itemized reporting for every active electrical device, light fixture, and panel tier with material/labor subtotals instead of collapsing them into summary rows.
  
- **Professional Export & Reporting Suite**:
  - **Unified Fenestration Print Schedule**: Integrated `getFenestrationItemizedRows()` helper to ensure perfectly aligned unit rates, subtotals, and waste adjustments across modal previews, PDF exports, and CSV spreadsheets.
  - **Clean Bid Schedule Filtering**: Automatically suppresses inactive trade line items (zero-quantity or $0.00 value) and empty category headers across all export formats (PDF, HTML, CSV) for professional clarity.
  - **Single-Source-of-Truth Top Header Bar**: Consolidated document controls (Settings, Rates, Print, Save) into a unified top-level bar, removing duplicate controls from the MTO matrix for a streamlined interface. Includes an instant "+ New Project" canvas reset button.
  - **Direct Client-Side PDF Generation**: High-resolution rasterization to multi-page vector-styled PDF via `jsPDF` and `html2canvas`—no physical printer connection required.
  - **Executive HTML Take-Off & Specification Export**: Standalone formatted HTML document complete with company branding, CSI trade breakdowns, unit costs, and room finish schedules.
  - **In-App Project Directory Manager**: Multi-tenant persistence layer using WordPress MySQL database (via `wp_planarmto_projects`) with browser `localStorage` fallbacks for local development. Supports project duplication, renaming, auto-recovery, two-step deletion confirmation, and JSON exports.
  - **Persistent Company Branding**: Multi-tenant company profile storage mapped to WordPress user metadata, ensuring branding and custom rates follow the user across devices.
  - **Master Rate Customizer Integration**: Direct editing of material and labor rates for all assemblies, including new 4-tier water heaters and exterior trim capping options.

### 5. Multi-Tenant WordPress Persistence & Dual-Write Storage
- **Secure Data Isolation**: Project data is strictly scoped by WordPress `user_id` (`tenant_id`), ensuring estimators only see and manage their own floor plans and project metrics.
- **Dual-Write Storage Architecture**: Refactored storage engine to separate high-frequency project directory metadata (`PLANAR_MTO_PROJECTS_LIST`) from the heavy project payload (`PLANAR_MTO_PROJECT_<id>`). This ensures rapid directory loading and reliable "Save As" registration while maintaining database integrity.
- **MySQL Storage Engine**: Replaces fragile local storage with a robust `wp_planarmto_projects` table for long-term project persistence and cross-device accessibility.
- **REST API Pipeline**: Leverages the `planarmto/v1` namespace for authenticated CRUD operations, secured via `X-WP-Nonce` to prevent unauthorized cross-tenant data access.

---

## Installation & Deployment

### WordPress Plugin Deployment (Recommended)
PlanarMTO is optimized to run as a dedicated WordPress plugin, providing a full-page application experience independent of your WordPress theme.

1. **Automated CI/CD Deployment (`staging` → `main`)**:
   Application development occurs on isolated feature branches from validated `staging`, with PR CI, local production-preview acceptance for visible changes, owner-authorized integration and post-merge validation. Only a separately authorized release PR from staging into main triggers `.github/workflows/deploy.yml`, which runs `npm ci`, `npm run lint`, and `npm run build`, syncs `planar-mto.php` and `dist/` directly into `/wp-content/plugins/planar-mto/` on SiteGround over SSH (`port 18765`), and flushes the SiteGround Dynamic Cache automatically.

2. **First-Time Plugin Activation & Permalinks**:
   The initial `planar-mto` plugin folder must remain installed and active in WordPress. Navigating to **WP Admin > Settings > Permalinks** and clicking **Save Changes** is only required once on initial setup to register the custom rewrite rule for `/planarmto`.

3. **Manual Offline Backup (`npm run build:zip`)**:
   `npm run build:zip` remains available as an offline backup generator (`../../builds/planar-mto.zip`) for manual upload via **WP Admin > Plugins > Add New** if needed.

### Manual / Standard Deployment
For standalone web hosting or local development:

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Development**:
   ```bash
   # Start local development server on port 3000
   npm run dev
   ```

3. **Production Build**:
   ```bash
   # Compile and build production bundle into dist/
   npm run build
   ```

---

## Keyboard Shortcuts (Floor Workspace)

| Shortcut | Action |
| :--- | :--- |
| `W` | Activate Wall Pen (Continuous) |
| `R` | Activate 4-Wall Room Box |
| `P` | Activate Polygon Perimeter / Room |
| `V` / `Escape` | Switch to Select & Move / Cancel Active Draft |
| `M` | Activate Measure Ruler |
| `T` | Activate Text Label / Note |
| `F` | Flip Wall Justification Side (during Wall Pen tracing) |
| `S` (Hold) | Temporarily Bypass Object Snap Tracking (OST-B) |
| `Ctrl+Click` / `Cmd+Click` / `Alt+Click` | Isolate Single Sub-Segment on Split Exterior Walls |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo (retaining valid selection context) |
| `Ctrl+X` / `Cmd+X` | Cut selected entities to clipboard |
| `Ctrl+C` / `Cmd+C` | Copy selected entities to clipboard |
| `Ctrl+V` / `Cmd+V` | Paste entities from clipboard (with offset and new UUIDs) |
| `Ctrl+D` / `Cmd+D` | Duplicate selection instantly |
| `Delete` / `Backspace` | Delete selected entities |
| `Shift` (Hold) | Toggle Selection / Ortho Lock (Drafting) |

---

## Technology Stack
- **Framework**: React 18 with TypeScript
- **Styling**: Tailwind CSS with custom slate CAD theme
- **Icons**: Lucide React
- **PDF Engine**: jsPDF & html2canvas
- **Data Persistence**: Browser localStorage with JSON export/import


## PDF blueprint import (Increment A — v2.15.1 production accepted)

Import a PDF via **Import Blueprint**; single-page files bypass the picker, while multi-page files show paginated thumbnails. Choose a sheet and a target longest edge (3,400 / 5,000 / 6,000 pixels). The browser rasterizes and optimizes the selected sheet locally, displays the actual dimensions, and uses the existing two-point calibration workflow. New PDF and image underlays default to 50% opacity; saved opacity is preserved. Production v2.15.1 supports one underlay per project. Staging schema v3 supports one independently calibrated underlay per workspace; consolidated measurement and pricing remain gated until C.2. See [validation and deployment notes](docs/pdf-blueprint-import.md).

GitHub Actions run 45398914590 at ce1025645d06538d208bb07fe5c7abfd01edc5a0 passed TypeScript, build, dependency audit, PHP syntax, eight persistence regressions and disposable WordPress/MariaDB integration (authenticated REST round trip, guest isolation, forced DB write failure, worker JavaScript MIME and byte equality). Staging commit 7ab225a passed post-merge CI run 45400095850. The owner authorized the v2.15.0 production release on 2026-11-24; v2.15.0 merged to main at 6aa3734. Live PDF import failed; the worker returned HTTP 200 without a Content-Type header on SiteGround. v2.15.1 emits the same module worker bytes as a hashed .js asset and clears stale import notifications. Hotfix PR #3 passed CI 45402796354, staging merge 490ecf1 passed CI 45410797506, and production PR #4 passed CI 45428422202 before merging at 25cf167. Owner confirmed all seven local hotfix tests and all nine live production acceptance tests on 2026-11-24. Increment A is functionally complete; the separate SiteGround deployment workflow result and direct corrected-worker HTTP GET headers have not been independently captured. See the acceptance record for details.
