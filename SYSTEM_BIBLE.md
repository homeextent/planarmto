# PlanarMTO System Architecture & Mathematical Specification ("System Bible")

---

## Governing Product Design Philosophy

The [Universal Workspace Design & Interaction Standard (UWS-R1)](docs/universal-workspace-standard.md) supplements this System Bible with detailed common workspace requirements and an adoption register. **Foundation Option B** (Stage 2, [PR #67](https://github.com/homeextent/planarmto/pull/67) & [PR #68](https://github.com/homeextent/planarmto/pull/68), superseding retired `R5.12`; extended with `CAD-EDIT-R1` [PR #74](https://github.com/homeextent/planarmto/pull/74), earthworks migration [PR #75](https://github.com/homeextent/planarmto/pull/75), and `FND-BLK-PIER-R1` CMU block walls & `foundationPier` helical piers [PR #78](https://github.com/homeextent/planarmto/pull/78)), **Roof `C.1S-B1` with Stage 3 Floor-Style UI Overhaul, Roof Option B / Click-an-Edge Hip ↔ Gable Flip & `CAD-EDIT-R1`** ([PR #69](https://github.com/homeextent/planarmto/pull/69), [PR #70](https://github.com/homeextent/planarmto/pull/70), [PR #74](https://github.com/homeextent/planarmto/pull/74), preserving `C.1S-B1` math, Schema `v3`, and `C.2` reporting zero-diff), **Floor `C.1E`** (protected; extended with `WETROOM-R1` [PR #81](https://github.com/homeextent/planarmto/pull/81) & partition corner rendering decoupling [PR #82](https://github.com/homeextent/planarmto/pull/82) while keeping `FLR-05B` `wallMeasurements.ts` math untouched), **Exterior Elevation `ELEV-R1-A`–`C`**, and **Site `C.1D`** (`SITE-C1D-A/B` & `SITE-POLY-R1`, [PR #75](https://github.com/homeextent/planarmto/pull/75)–[PR #77](https://github.com/homeextent/planarmto/pull/77); extended with Deck & Porch Structural Framing [PR #86](https://github.com/homeextent/planarmto/pull/86), Deck Height Above Ground `16"` default & `>= 24"` neutral guardrail auto-flip [PR #87](https://github.com/homeextent/planarmto/pull/87), and Shared Utility Trench & Service Lines [PR #88](https://github.com/homeextent/planarmto/pull/88)) are the current accepted staging baselines (`staging` `641b485a3a94f16b805b6cd527cca383646aa8ec`, prepared for `v2.21.0`, succeeding live production `v2.20.0` @ `main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`). Existing specialist engines retain measurement authority, and adoption requires its applicable scope and owner authorization. [Protected Roof staging baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline)

### 1. Product identity and purpose

PlanarMTO is a standalone, drawing-driven precision material takeoff and reporting application for residential construction professionals. It translates architectural drawings and confirmed construction specifications into accurate, traceable, material-specific quantities.

Its purpose is to enable contractors to interpret architectural and structural drawings, establish construction geometry, specify applicable materials and construction systems, and produce accurate, traceable material quantities efficiently.

PlanarMTO is not intended to replace architectural drafting software, structural engineering software, general-purpose CAD applications or detailed digital building modelling platforms.

### 2. Governing design principle

**Expose the inputs that determine material quantities. Automate conventional geometric relationships. Request additional information only when it affects measurement accuracy, scope or the physical interpretation of the construction.**

Technical sophistication shall reduce contractor workload rather than increase it.

### 3. Layered construction model

The primary contractor interaction model is:

**Trace once. Build in construction layers. Automate relationships. Specify exceptions. Quantify continuously.**

The contractor establishes the primary construction geometry from calibrated drawings or explicitly confirmed dimensions.

Applicable construction systems are then added to that geometry through familiar material and construction specifications.

Each construction system is independently configurable, with its geometry derived from confirmed source geometry or an appropriate dependent construction footprint wherever supported.

Construction systems shall be presented according to how contractors describe and build residential construction rather than according to the internal organization of the measurement engine.

The layered construction model is dependency-driven. It does not impose an artificial requirement to configure unrelated or inapplicable construction systems in a fixed sequence.

Independent geometry remains available wherever construction cannot appropriately be derived from an existing reference.

### 4. Three levels of functionality

#### Level 1 — Standard contractor workflow

Prioritize efficient, intuitive residential construction estimating.

Expose only the information ordinarily required to specify construction materials, dimensions, coverage and applicable scope.

Automatically establish confirmed conventional geometric relationships.

Provide consistent construction specification workflows for primary construction objects.

Routine estimating shall not require the contractor to manage internal coordinates, elevation references, mathematical offsets, component identities, geometric topology or calculation dependencies.

#### Level 2 — Advanced construction controls

Retain supported advanced capabilities for nonstandard geometry, engineered construction details, custom coverage, explicitly specified elevations, offsets, local overrides and unusual physical relationships.

Make advanced functionality discoverable without unnecessarily complicating the standard workflow.

Request exceptional inputs when they materially affect measurement validity, construction scope or the resulting quantities.

Advanced functionality remains subject to approved technical capabilities and development scope.

#### Level 3 — Measurement and calculation engine

Preserve the sophistication, precision and integrity of the underlying measurement architecture.

The engine remains responsible for:

- Geometric calculations and construction relationships.
- Source geometry and dependency management.
- Component ownership and stable identities.
- Quantity generation and reconciliation.
- Duplicate and overlap protection.
- Applicability and unresolved specification tracking.
- Historical provenance and persistence.
- Validated atomic transactions.
- Undo and redo.

A simplified contractor interface shall not justify reducing mathematical accuracy, weakening validation or discarding supported technical capabilities.

### 5. Standard construction workflow

**Trace → Confirm geometry → Specify construction → Preview → Apply.** This is the interface standard for current and future primary construction drawing tools. Confirm the reference and permit supported exact corrections before construction commitment. Keep geometry and specifications in a draft until validated Apply.

Where applicable, the contractor workflow shall follow this model:

1. Import and calibrate architectural drawings.
2. Trace or identify primary construction geometry.
3. Include the applicable construction systems.
4. Specify the materials, dimensions, coverage and scope.
5. Automatically establish supported conventional relationships.
6. Review traceable quantities and disclosed estimating assumptions.
7. Apply validated construction specifications.
8. Modify existing construction without unnecessary redrafting or duplicate quantities.

Uncommitted geometry shall remain visible throughout specification entry and review.

Primary Preview, Apply and Cancel actions shall remain accessible while construction specifications are being edited.

Confirmed changes shall be applied atomically using the existing validated transaction architecture.

Construction assemblies follow a complete lifecycle. Create and specify the primary geometry, add or remove applicable systems, edit geometry and specifications, review quantities, delete with validated ownership checks, and support undo and redo. The same lifecycle guides future workspaces within their approved technical scope.

#### Standard workspace interface

Use the drawing toolbar for geometry creation and specialist drawing. Organize specifications and dependent construction around the selected geometry in the inspector. Progressively disclose construction layers and show only inputs relevant to the material, measurement basis, scope or a necessary physical relationship. Use distinct Construction, Geometry and Quantities views where applicable. Keep material totals and completeness separately reviewable, and preserve drafts and previews while navigating. Keep Preview, Apply and Cancel available during construction editing. Automate supported conventional relationships and retain discoverable advanced controls. The standard workflow requires no knowledge of internal ownership or record identifiers. **Equivalent construction operations must use consistent terminology, interface presentation, transaction controls and lifecycle behaviour, regardless of how the original geometry was created.** This requirement applies across current and future measurement workspaces. **The interface used to specify and create a construction component or assembly is also its standard editor after commitment.** Creation and editing are states of the same editor. Keep advanced measurement and geometry controls accessible through progressive disclosure and collapsed by default. The lifecycle is **Trace → Specify → Preview → Apply → Select → Modify**. Geometry confirmation remains part of tracing and specifying.

### 6. Construction system dependencies

Dependent construction systems shall use the appropriate confirmed source geometry.

For foundation construction, examples include:

- Foundation walls derived from the confirmed perimeter trace.
- Strip footings derived from applicable foundation wall geometry.
- Exterior waterproofing and insulation derived from applicable exterior wall faces.
- Perimeter drainage derived from a supported confirmed route.
- Interior slabs derived from confirmed inside-wall geometry.
- Under-slab insulation and granular base derived from the applicable slab footprint.

These examples establish the interaction and dependency model, not automatic authorization to implement unsupported construction systems.

Optional systems shall not be silently included.

Independent or locally modified construction shall remain available where the drawings specify conditions that cannot be represented by common assembly specifications.

### 7. Conventional relationships and estimating assumptions

Automatically establish supported conventional construction relationships after the contractor confirms their applicability.

Do not require routine manual elevations or offsets where an internal reference and confirmed construction convention are sufficient.

Distinguish internal computational references from actual surveyed, architectural or structural elevations.

Use clearly disclosed estimating conventions where they provide an appropriate material takeoff basis.

For example, supported conventional slab assemblies may use confirmed full-footprint estimating coverage for under-slab materials without requiring detailed vertical modelling of every footing projection.

Do not represent an estimating coverage convention as an independently verified exact net installed quantity.

Do not infer structural dimensions, material specifications, excavation, imported fill, backfill or other unconfirmed construction requirements.

Retain advanced relationships and coverage adjustments where required and supported.

Known conflicts and materially unresolved physical relationships must remain subject to the existing measurement safeguards.

### 8. Measurement integrity

Preserve architect-specified geometry, confirmed dimensions, applicable construction scope, material specifications, estimating assumptions and independent measurements.

Preserve source geometry, canonical units, full internal precision, historical compatibility, stable physical identities and measurement provenance.

Missing information shall not be treated as zero.

Pending, excluded and included scope shall remain distinguishable.

Automatically regenerate dependent quantities when confirmed construction specifications change.

Prevent duplicate material contributions and unsupported overlap reconciliation.

Preserve independently valid quantities wherever possible when another construction relationship remains unresolved.

Unsupported conditions shall be identified explicitly rather than silently approximated.

Workspace takeoff groups authoritative net measurement rows by actual material specification, purchasing attributes and applicable construction use. Preserve the link to component and specification evidence. Group compatible units at full precision and identify absent attributes as unspecified. Keep known partial quantities and outstanding requirements visible.

Routine contractor-facing quantities show at most two decimal places. Display concrete and granular volume to two places and counts as whole numbers. Display areas, lengths and informational board feet to up to two places. Compute compatible-unit subtotals from authoritative unrounded values and round only for presentation. Category subtotals summarize detail rows of compatible units and contribute no additional quantity. Concrete volume remains subtotalled when supplementary construction counts are available. Reference figures and informational derivatives such as eligible insulation board feet remain separate from purchasing totals. Dedicated material takeoff reporting, purchasing adjustments and optional material pricing belong to separately authorized C.2 scope.

### 9. Application across all workspaces

The layered construction philosophy governs all current and future PlanarMTO measurement workspaces and subsequent material reporting functionality.

Examples include foundation assemblies, floor systems, wall systems, roof assemblies and interior finishes derived from their appropriate source geometry.

Each workspace remains subject to its approved specialist measurement authority, technical scope and release gates.

This philosophy does not independently authorize new measurement systems, structural design functionality or changes to the approved roadmap.

### 10. Mandatory design review criteria

Before authorizing a new measurement capability or interface change, evaluate:

- Whether the contractor routinely needs the proposed input or control.
- Whether it materially affects material quantities or construction scope.
- Whether the existing engine can establish it automatically from confirmed information.
- Whether it belongs in the standard workflow or advanced construction tools.
- Whether it reduces unnecessary contractor interaction.
- Whether it preserves existing measurement accuracy, provenance and safeguards.
- Whether the capability can reuse existing geometry, calculation and transaction architecture.

A feature shall not be introduced into the standard workflow solely because the underlying engine is capable of exposing it.

### 11. Documentation authority

This section is the authoritative PlanarMTO product design contract.

All active governing documents, technical specifications, development instructions and future workspace designs shall conform to it.

Earlier contradictory interaction requirements are superseded and shall be reconciled rather than retained as competing active instructions.

Historical proposals, technical evidence and previously accepted mathematical contracts may be preserved for traceability, provided their current authority and limitations are explicitly identified.

Technical implementation, scope expansion, acceptance, integration and release remain subject to the established owner authorization process.

**Powerful underneath. Simple on the surface. Advanced when necessary.**

## Development review authority

The Product Owner decides construction requirements, commercial objectives, product direction and development scope, gives practical acceptance and authorizes production releases. The Architectural Reviewer coordinates architecture, prepares specifications and independently reviews implementation. The Coding Agent performs authorized local implementation, testing, evidence preparation and repository operations (`GEMINI.md` governs the active Gemini / Google Antigravity operating rules). GitHub is authoritative for published source, accepted documentation and published development evidence. Identify local, unpublished evidence explicitly. [Independent local review](DEVELOPER.md#independent-local-review).

## Universal Object Snap Tracking

Object Snap Tracking applies to relevant geometric placement tools. Temporary snap override is mandatory. The owner accepted the shared tracker and its Roof-first integration at local application checkpoint `625466d3036c0678f2d878160c19bcd5751506d7`. The tracker accepts eligible workspace endpoint references, acquires a single reference after a 250 ms hover, and displays an acquired marker and dashed horizontal or vertical guide. Roof endpoint capture and breakout are 15 and 30 screen pixels. Tracking guide capture and release are 12 and 18 screen pixels. Direct endpoints and edges have priority over tracking, and tracking has priority over grid placement.

Hold unmodified **S** to bypass optional endpoint, edge, grid and tracking snaps. Mandatory orthogonal constraints and explicit dimensions retain authority. Key release restores snapping. Browser blur and hidden-document transitions clear tracking feedback and release the override while preserving the last valid drafting direction. Acquisition is transient and scoped to the active placement context.

Preview and click placement use the same resolver for supported Roof assembly, manual plane, opening, soffit, insulation and specialist vertex destinations. Tracking alone cannot close a polygon. Direct endpoint capture, grid-assisted closure and explicit closure continue through existing validation. Existing selection, calibration, derivation, topology and history controls remain authoritative.

Exact polygon drafts record tracking as a transient step that copies the exact ordinate along the direction of travel from an earlier vertex in the same draft. The perpendicular ordinate comes from the preceding vertex. Strict snapshot admission, immutable detachment, independent backward replay and Preview freshness preserve this evidence. A draft with tracking and pointer evidence alone uses world-only generation. Confirmed dimensional evidence continues to select exact dimensional generation. Existing Apply, Undo/Redo, persisted representations and ledger calculations retain authority. [Acceptance evidence](docs/coding-agent-transition.md#ost-a-acceptance-evidence).

Floor adoption is integrated on `staging` via PR #18 (`OST-B`), Elevation adoption via PR #34, and Foundation adoption via Stage 1 & Stage 2 (`PR #66`–`#67`, `foundationCanvasAdapter.ts` wired onto `DraftingSnapEngine` + `Hold-S`). [Subsequent Roof and tracking work](ROADMAP.md#subsequent-roof-and-tracking-work).

## Material takeoff, reporting and pricing boundaries

These are governing requirements for later, separately authorized specifications. Existing production and staging capabilities retain their current behavior.

- **Drafting workspaces** own geometry, confirmed construction specifications, material selection, assembly lifecycle and measurement review. Standard canvas and inspector views exclude financial totals. Valid committed changes update quantities automatically. Temporary geometry and previews remain distinguishable from committed measurement authority. Avoid full takeoff recalculation during pointer movement.
- **Measurement engines** own authoritative net material quantities at full precision, classification, scope, completeness and source provenance. C.1E coordinates cross-workspace identities, compatible material specifications and units, and duplicate prevention. Rates, waste and purchasing adjustments cannot change authoritative measurements.
- **Dedicated Reporting (`C.2A`–`C.2C`, integrated on `staging` via [PR #38](https://github.com/homeextent/planarmto/pull/38), [PR #39](https://github.com/homeextent/planarmto/pull/39), and [PR #40](https://github.com/homeextent/planarmto/pull/40)):** Supports individual/selected workspaces and consolidated project takeoff via the top-bar `Drafting | Takeoff Report` mode switch, trade-package grouping, 4-stage purchasing/waste conversions (`1. Net Measured` → `2. Waste %` with per-trade & per-row overrides → `3. Adjusted Qty` → `4. Final Purchase` including 16' plate stock snapping and independent wall `4'×8'` / ceiling `4'×10'` drywall sheet sizes), sourced manual quantities, workspace provenance breakdowns, completeness/unresolved/exclusion disclosures, independent optional material pricing (`materialVariantKey`-keyed pre-seeded Master Material Catalogue with project-snapshot isolation and offline canonical Material CSV exchange; missing rates remain explicitly `Unpriced`; the `213`-variant Master Material Catalogue (indices `0..197` preserved byte-for-byte — `114` core retail-sync keys per [PR #49](https://github.com/homeextent/planarmto/pull/49) + `43` Site variants per [PR #75](https://github.com/homeextent/planarmto/pull/75)–[PR #76](https://github.com/homeextent/planarmto/pull/76) + `6` Foundation CMU/Pier variants per [PR #78](https://github.com/homeextent/planarmto/pull/78) + `21` Floor Wet-Room & Tile variants per [PR #81](https://github.com/homeextent/planarmto/pull/81) + `14` Site Deck Framing variants per [PR #86](https://github.com/homeextent/planarmto/pull/86) — plus `15` Site Shared Utility Trench Service Line variants per [PR #88](https://github.com/homeextent/planarmto/pull/88), with zero `unmapped::` rows; CSV exported as `catalog_planarmto_current.csv` per [PR #85](https://github.com/homeextent/planarmto/pull/85))), and trade/row-scoped CSV and native vector `jsPDF` / `@media print` exports. Purchasing adjustments apply once; measured quantities, adjusted purchasing quantities, non-additive informational equivalents (`window.area.sf`, `joists.lf`, spray foam `BF`), and optional financial calculations remain strictly separated. Unpriced reports remain usable offline and independently of external systems. Legacy `settings.costRates`, `src/constants/rates.ts`, `src/engine/estimator.ts`, `RateCustomizerModal.tsx`, `MtoMatrixPanel.tsx`, `PrintReportModal.tsx`, `GlobalProjectSettingsModal.tsx`, and `canReportProjectEstimate === false` remain preserved and isolated; external supplier sync / HD Price Scraper adaptation is deferred post-`C.2`.
- **Release boundary.** Labour pricing and productivity, crew modelling, equipment costs, subcontractor financial quotations, financial allowances, overhead, profit and comprehensive budgeting are deferred. Preserve historical code, rate profiles and project data until a separately authorized dependency and compatibility assessment supports safe adaptation or retirement. The old Live MTO Matrix requires assessment of its quantity-review capability separately from pricing and labour.

### Existing supplier pricing and future rate integrity

Historically, production v2.15.1 retained the Contractor Cost Model and Unit Rate Customizer, default rates, master and project-specific profiles, global adjustments, material and labour CSV exchange, **Open HD Price Scraper** and **Sync Live Ontario Rates**; current production `v2.20.0` (`main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`) runs `RETAIL-SYNC-R1` (`v2.16.2`–`v2.16.3` + `PR #80` 1-step save & `>30d` freshness pill) live alongside these preserved legacy rate assets (with `PR #85` `catalog_planarmto_current.csv` export filename integrated on `staging` for `v2.21.0`). The PlanarMTO-side integration is in `src/components/RateCustomizerModal.tsx` with defaults in `src/constants/rates.ts`. The live synchronization code consumes Google Sheets web application CSV with material and labour fields. The owner confirms the existing external HD Price Scraper converts Home Depot Ontario shelf prices to PlanarMTO estimating-unit rates upstream before CSV export. External operation, prices and conversion accuracy were not independently verified. Home Depot is the first optional supplier source with partial market coverage.

C.2 should assess safe adaptation of the existing UI into **Material Catalogue & Pricing**, retaining specifications, units, manual and global material adjustments, material CSV exchange, master/project profiles, supplier synchronization and the scraper access point. The future active workflow excludes labour controls and preserves historical labour data and profiles. C.1S must assess legacy catalogue mappings across Floor, Roof and Foundation, rate persistence, Google Sheets/CSV and historical labour dependencies, and whether an adapter or revised material-only contract is needed. Verify normalized estimating-unit semantics using existing documentation or sanitized fixtures. Preserve current mappings pending assessment.

Future imports validate material identity, specification, currency and compatible units. Treat provider rates as already normalized. Apply any justified downstream conversion explicitly and exactly once. Retain available supplier/product reference, selling and measuring/purchasing units, verified conversion, retrieved price, normalized rate, market, retrieval date, source and override approval. Preserve calculation precision. Represent stale, unavailable, fallback, unmatched and overridden prices explicitly. Missing prices never become zero or silently replace saved rates. Review imports before applying and protect existing project snapshots from master updates. Future specifications must address historical reproducibility and supplier permitted use, availability and reliability. Manual and supplier-specific rates remain available options, with additional providers separately authorized.

### Future estimating interoperability

PlanarMTO remains the material measurement authority. TIG Estimating is the prospective comprehensive estimating authority. Future optional exchange may carry project/workspace IDs, stable material and measurement identities, specifications, units, net quantities, purchasing adjustments and adjusted quantities, source geometry/drawing references, completeness, exclusions and unresolved requirements. Priced schedules may include optional rates, material costs, date/source and pricing gaps. A receiving estimator may reconcile or replace rates while preserving measured quantities and preventing duplicate quantities, waste, pricing and other adjustments. Direct connectivity, APIs, shared data models or infrastructure, and platform consolidation require separate review and authorization. Interoperability carries no binding milestone or release dependency.

#### Downstream TIG Estimating Handoff Contract

**TIG Estimating** (`engine/planarmto_import.py`) directly consumes the `C.2` Takeoff CSV export (`src/utils/takeoffCsvExport.ts`), reading:
- **Section 1 (Metadata Header Block):** Project/report metadata including `Site Photo Underlays`.
- **Section 2 (Main Material Schedule):** Exact 15-column base schedule headers and 20-column priced schedule headers (columns 1–20).
- **Section 4 (`Explicit Exclusions (With Reasons)`):** Explicit workspace and manual scope exclusions.
- **Section 5 (`Unresolved Requirements, Scale Gates & Conflicts`):** Structured disclosures including `UWS-PRJ-08`, `EXT-AUTH-R1-A`, and `ELEV-PHOTO-R1`.

**Protected Downstream Contract:** The exact column order of columns 1–20 in Section 2 and the Section 5 disclosure structure (`Severity`, `Code`, `Workspace`, `Message`) are a **protected downstream contract**. Any new metadata rows or disclosures added to the `C.2` Takeoff CSV export must remain strictly additive without reordering, renaming, or removing existing columns or disclosure fields.

## Architectural direction and governing principles — C.1C staging

This section governs all subsequent development and takes precedence over older engine descriptions below. Historically, production v2.15.1 was a separate baseline; current production `main` is live at **`v2.20.0`** (`724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`, bundling Retail Sync UX Polish `PR #80`, `WETROOM-R1` `PR #81`, and Floor Interior Partition Corner Rendering Decoupling `PR #82` atop `v2.19.0`), while **`staging` (`641b485a3a94f16b805b6cd527cca383646aa8ec`) is prepared for `v2.21.0`** adding `catalog_planarmto_current.csv` export filename (`PR #85`), Site Deck & Porch Structural Framing (`PR #86`), Site Deck Height Above Ground (`16"` default) & One-Shot `>= 24"` Neutral Guardrail Auto-Flip (`PR #87`), and Site Shared Utility Trench & Service Lines (`PR #88`). Preserve valid historical floor formulas and untouched `FLR-05B` framing math (`wallMeasurements.ts`) as regression references; do not infer roof, foundation or site quantities from floor gross area. Roof-specific, Foundation Option B, Exterior Elevation, and Site `C.1D` specialist measurements are integrated on `staging`.

- Five optional typed workspaces (`floor`, `roof`, `foundation`, `elevation`, `site`), each with independent geometry, calibration and source evidence; project-level settings and rates shared. No automatic cross-sheet spatial registration. Project-level multi-PDF/multi-page drawing import and proposed architectural scale calibration (`PDF-ASSIGN-R1`, [PR #23](https://github.com/homeextent/planarmto/pull/23), Issue #14) extend Schema `v3` additively with optional `pdfSource` provenance and `underlay.calibration` metadata (`uncalibrated`, `preset_unverified`, `verified`), preserving independent workspace ownership, `UTM-R1` Tape Measure verification authority, and `4,000,000`-character project storage limits without introducing a persistent shared-document library. Automatic rim joist exterior envelope derivation and unified exterior wall construction specifications (`RIM-ENV-R1`, [PR #25](https://github.com/homeextent/planarmto/pull/25)) extend Schema `v3` additively with optional `FloorPlatformSpec.framingDepthInches`, `FloorPlatformSpec.rimEnvelope`, and `CadWall.exteriorEnvelope` contracts, enforcing integrated-WRB duplicate suppression and explicit cladding exclusion in the measurement engine while preserving distinct wall vs. rim-band provenance for future `C.2` reporting and Exterior Elevations. Floor-derived exterior gable envelope measurement (`GABLE-ENV-R1`, [PR #28](https://github.com/homeextent/planarmto/pull/28)) extends Schema `v3` additively with optional Floor-level `FloorplanState.floorGables` records anchored to closed collinear exterior wall runs (supporting full-run and partial-span coverage with overlap prevention, mutually exclusive gable-only opening deductions with explicit confirmed-zero support, covered-wall material inheritance/overrides, and distinct `floor.gable.envelope.*` provenance above wall top plates without inferring structural gable framing or duplicating Floor window/door schedules). Typed Exterior Elevation workspace infrastructure (`ELEV-R1-A`, [PR #33](https://github.com/homeextent/planarmto/pull/33)) extends Schema `v3` additively with the vertical-plane `elevation` workspace type and optional `EstimatingWorkspace.elevationAssemblies` (`{ id, name, note?, defaultEnvelope? }`) records while keeping `ScopeKind` (`roof | foundation | site`) unchanged and reusing `PDF-ASSIGN-R1` full-page assignment and `UTM-R1` calibration untouched. Elevation surface tracing, division, openings, linear measurements, and authoritative ledger (`ELEV-R1-B`, [PR #34](https://github.com/homeextent/planarmto/pull/34)) extends Schema `v3` additively with optional `EstimatingWorkspace.elevationEntities` (`ElevationSurfaceEntity` with coherent partitioned `regions` and deterministic `divisions`, host-owned `ElevationOpeningEntity` with per-layer deductions and opt-in exterior trim, and `ElevationLinearEntity`), reusing Floor's `ExteriorEnvelopeSpec` and `resolveExteriorEnvelope()` with assembly-level `Cladding Only`/`Full Envelope` defaults, integrated-WRB suppression, qualified ear-clipping geometry math, shared `ObjectSnapTracking`, and strict local-only workspace totals (`EXT-AUTH-R1` cross-workspace authority remains separately gated). Elevation `Select & Move` unification (`ELEV-R1-C`, [PR #35](https://github.com/homeextent/planarmto/pull/35)) adds direct click-and-drag translation for Elevation host surfaces (atomically moving regions, divisions, hosted openings, and hosted linear features without multi-select double-translation), independent openings (enforcing strict original-host containment and unconditional same-host geometric overlap blocking while recomputing multi-region deductions), and independent linear features (reconciling same-assembly `hostSurfaceId`, detaching in empty space, and atomically blocking foreign-assembly drops) with stationary-only snapping, Hold-`S` override, `Shift+click` multi-selection, single atomic Undo/Redo, and Floor-aligned `UWS-GUI-14` canvas hygiene without altering Schema `v3` or measurement formulas (`ELEV-R1-D` derived siding accessories remains deferred and separately gated). Cross-workspace exterior envelope measurement authority (`EXT-AUTH-R1-A`, [PR #36](https://github.com/homeextent/planarmto/pull/36)) extends Schema `v3` additively with optional `ProjectDocument.exteriorEnvelopeAuthority` (`layers` map for `cladding`, `sheathing`, `wrb`, `openingTrim`; legacy `elevationCoverage` removed in [PR #58](https://github.com/homeextent/planarmto/pull/58)), separating policy model (`src/engine/models/exteriorEnvelopeAuthority.ts`) from pure reconciliation (`src/engine/measurements/exteriorEnvelopeAuthority.ts`), aggregating all applicable workspaces per authoritative family, distinguishing `Automatic` vs. `Confirmed` origin and `measuredSubtotal` vs. `authoritativeTotal` (`null` unless fully `eligible`), enforcing `UWS-PRJ-08` scale-verification ineligibility and Elevation coverage invalidation on drawing-set changes, conservatively flagging project-level integrated-WRB construction-specification conflicts, and routing `openingTrim` strictly separately from Elevation-exclusive non-opening linear features (`EXT-AUTH-R1-A` is the integrated and completed exterior-envelope authority milestone; `EXT-AUTH-R1-B` ID-backed `Hybrid` physical coverage allocation is deferred by explicit owner decision, not completed or implemented in the application, and not a prerequisite for `C.2` — `C.2` proceeds using the integrated `EXT-AUTH-R1-A` authority and reconciliation contracts). Drafting & drawing-import UX polish (`UX-POLISH-R1`, [PR #37](https://github.com/homeextent/planarmto/pull/37)) establishes free-form opposite-corner Elevation rectangles without diagonal `Ortho`/`snapAngle` locking, defaults newly imported blueprints to locked (`isLocked: true`) across all import entry points, scopes the PDF-import Exterior Envelope Authority card to batches targeting Floor or Elevation (or unconfigured projects), auto-opens Underlay Scale Calibration Review on Point 2 during `UTM-R1` scale verification while keeping normal Tape Measure (`M`) non-blocking, and codifies `UWS-DRF-07`, `UWS-PRJ-07`, and `UWS-PRJ-11` without altering Schema `v3` or measurement formulas. Dedicated consolidated material takeoff reporting, Material Catalogue & optional pricing (`C.2A` [PR #38](https://github.com/homeextent/planarmto/pull/38), `C.2B` [PR #39](https://github.com/homeextent/planarmto/pull/39), `C.2C` [PR #40](https://github.com/homeextent/planarmto/pull/40)) extends Schema `v3` additively with optional `ProjectDocument.takeoffReporting` (`purchasingRules`, `manualItems`, `materialCatalogue`, `pricingDisplay`), consolidates Floor/Roof/Foundation/Elevation and `EXT-AUTH-R1-A` outputs into Trade Packages with 4-stage purchasing/waste conversions, adds an independent pre-seeded Master Material Catalogue with project-snapshot isolation and offline canonical Material CSV exchange, provides trade/row-scoped CSV and native vector `jsPDF` exports, replaces the legacy 5-tab settings modal with a 3-tab `Project Settings & Branding` modal and updated `Quick Reference & Shortcuts` modal, and leaves legacy `settings.costRates`, `estimator.ts`, `canReportProjectEstimate === false`, and external supplier sync / HD Price Scraper adaptation untouched and isolated. Targeted Floor/Gable polish ([PR #30](https://github.com/homeextent/planarmto/pull/30)–[PR #32](https://github.com/homeextent/planarmto/pull/32): canvas gable indicators, structural-only interior wall presets, and `FLR-TRIM-R1` bounded window interior trim) and Pre-Production QA Batch 1 & 2 ([PR #41](https://github.com/homeextent/planarmto/pull/41) `040601e` & [PR #42](https://github.com/homeextent/planarmto/pull/42) `10e436d`: aperture drag alignment, non-shifting `storageWarning` overlay, clearable opening inputs, Vinyl Horizontal vs. Board & Batten siding split, Single-Hung/Double-Hung/Awning windows, and Balanced PDF storage target) refine Floor, Elevation, Catalogue, and PDF import ergonomics without weakening measurement authority. Platform-wide left canvas tool palette symmetry (`UWS-GUI-15`, [PR #43](https://github.com/homeextent/planarmto/pull/43)) standardizes the `w-64` left rail, sticky `<Workspace> Tool Palette` header, `DRAFTING & GEOMETRY`-first hierarchy with `Text Label / Note`, and collapsed component/specialist groups across Floor, Exterior Elevation, Roof, and Foundation via `src/components/paletteStyles.ts` without altering measurement engines, inspectors, or Schema `v3`. Universal Text Label / Note editing and rendering (`UWS-ANN-01`, [PR #44](https://github.com/homeextent/planarmto/pull/44)) mounts a single floating `AnnotationPropertiesPopover` (`45°` rotation, 5 font-size presets, 6 accent colors, multiline `Note Text`, delete) across all four workspaces, removes duplicate Floor `Plan Note` and Elevation `Drawing Note` cards, and adds `280px` max-width multiline canvas pill wrapping in `CadCanvas.tsx` without altering measurement engines, pointer/drag state machines (Phase 2), or Schema `v3`. Universal 3-Layer `Select & Move` (`UWS-SEL-01`, [PR #45](https://github.com/homeextent/planarmto/pull/45)) extracts shared pure pill layout and rotated hit-test geometry (`src/engine/annotationGeometry.ts`), establishes top-layer universal annotation select/drag (even over domain geometry or active Foundation drafts), preserves Layer 2 workspace-governed geometry (Floor/Elevation movable, Roof/Foundation precision-locked), adds Layer 3 unlocked Blueprint Underlay drag across all four workspaces, and binds universal `Select & Move` (`[V]`) and `Text Label / Note` (`[T]`) shortcuts without altering measurement engines, inspectors, or Schema `v3`. Workspace Bar Polish & Pre-`v2.16.0` Banner Cleanup ([PR #46](https://github.com/homeextent/planarmto/pull/46)) upgrades `WorkspaceBar.tsx` to `Type: Name` tabs, a right-aligned bordered action cluster, and a centered `Add Workspace` modal dialog, and removes the obsolete pre-`C.2` amber preview banner in `App.tsx` while keeping `canReportProjectEstimate === false` and all legacy estimator/reporting guards intact.
- Floor retains existing valid framing, finishes, apertures, MEP, siding, and `WETROOM-R1` wet-room/tile inputs (with helical piers relocated from Floor to Foundation in `FND-BLK-PIER-R1` [PR #78](https://github.com/homeextent/planarmto/pull/78), `WETROOM-R1` tile underlayment/heated-floor & parametric custom shower takeoff added in [PR #81](https://github.com/homeextent/planarmto/pull/81), and interior partition visual corner strokes decoupled from untouched `FLR-05B` `wallMeasurements.ts` framing math in [PR #82](https://github.com/homeextent/planarmto/pull/82)). Roof owns independently drafted planes, classified edges, openings, soffit/fascia/eavestrough and roof thermal envelope quantities. **Foundation vs. Site (`C.1D`) earthworks & deck-pier boundary:** Live in production `v2.20.0` (`main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`) and extended on `staging` (`641b485a3a94f16b805b6cd527cca383646aa8ec`, prepared for `v2.21.0`). **Site `C.1D`** (`SITE-C1D-A/B`, `SITE-POLY-R1`, [PR #86](https://github.com/homeextent/planarmto/pull/86)–[PR #88](https://github.com/homeextent/planarmto/pull/88)) owns area excavation, uniform/sloped trenching (including **Shared Utility Trench & Service Lines** via additive `SiteMetadata.sharedServices` — General Utility Trench default, zero double-excavation, multi-service Water/Sanitary/Storm/Hydro/Gas `LF`, and `Unspecified` unquantified guard), backfill & granular fill, hardscape/paving (+ opt-in sub-base), grading/landscape (+ opt-in topsoil), retaining walls, fencing, curbs, drainage/swales, point features (`siteCount`), and decks with synchronized perimeter edges plus opt-in **Deck & Porch Structural Framing** (`SiteMetadata.deckFraming`: joists, beams, ledger/rim deduction, posts, concrete Sonotube piers, and Foundation `foundationPier` helical pier coordination) and **Deck Height Above Ground** (`16"` default, Post Height auto-sync/override/reset, and one-shot `>= 24"` neutral Option B guardrail auto-flip on `'open'` edges with atomic Undo; **deck stair openings** remain deferred / not yet shipped). **Foundation Option B** owns structural concrete & masonry (poured concrete & `8"`/`10"`/`12"` CMU block walls, poured strip & pad footings, interior slabs), 3-spec helical piers (`foundationPier`), under-slab granular base, perimeter weeping-tile drainage, waterproofing, and foundation insulation. *(Legacy dev-era Foundation earthwork entities emit a non-fatal migration warning and zero earthwork rows to prevent double-counting.)*
- Persist source geometry and identities rather than authoritative derived totals. Canonical feet; pitch rise per 12. Quantities carry code, unit, basis, source and stable physical/assembly identity. Missing inputs remain unquantified; exclusions require reason; assignment is not completeness. Distinct layers may share physical features but duplicate contributions to the same assembly/code must be prevented. No structural design, automatic topographic modeling or unsupported geometric assumptions.
- Specialist engines must identify unsupported topology or incomplete inputs rather than invent quantities. Integrated cross-workspace ownership and completeness are C.1E; compatible material identities, specifications and units are part of C.1E. Purchasing adjustments, applied once, optional rates and dedicated reporting are C.2.
- Historical unsupported projects remain preserved. Rate synchronization and historical labour compatibility require read-only assessment before any separately authorized adaptation. Preserve data safeguards. Legacy `canReportProjectEstimate === false` guards remain intact while dedicated consolidated material takeoff reporting is delivered through `C.2A`–`C.2C` on `staging`.
- Development follows [DEVELOPER.md](DEVELOPER.md); documentation and tests are part of every accepted increment.
- **Unified Vertical Drawing Import & Elevation Site Photo Architecture (`IMPORT-UX-R1` [PR #59] & `ELEV-PHOTO-R1` [PR #60, PR #61] — integrated on `staging` `17afa7d`, post-merge CI `49443296327`, `860/860` + isolated WP):** `IMPORT-UX-R1` upgrades `ProjectDrawingImportModal` to a unified vertical row-per-sheet layout with a 2-part dependent `Workspace type` -> `Workspace name` selector, smart auto-defaults, click-to-enlarge thumbnails, duplicate-workspace protection, and an extensible `pdf_page | photo` row contract while preserving `PDF-ASSIGN-R1`, `UWS-PRJ-08`, `UWS-PRJ-11`, and PR #58 Exterior Envelope Authority behavior. `ELEV-PHOTO-R1` (`R1-A` & `R1-B`) is strictly scoped to Exterior Elevation (`elevation`) workspaces, extends Schema `v3` additively with optional `UnderlayImage.photoSource` provenance and `'photo_rectification'` calibration method (persisting only the final budget-fitted underlay, never double-storing raw photos), requires known reference rectangle Width x Height (`ft/in`, `m/mm`, or feet-inches strings) for isotropic 4-point projective homography without external dependencies (`168×168` stage-relative loupe, `1×/2×/3×` zoom/pan, optional crop, `Skip Deskew` bypass), gates authoritative eligibility through `UWS-PRJ-08` `UTM-R1` scale verification, and surfaces explicit Site Photo Underlay plane-accuracy disclosures in the Elevation Inspector and `C.2` Takeoff Reports (screen, print, and native vector `jsPDF` export). [Specification](docs/elev-photo-r1-specification.md)
- **Start Project Quick-Start, Starter Auto-Pruning, 3-Zone Header & Floor HUD HVAC Layer (`START-UX-R1` [PR #62] & Floor HUD HVAC [PR #63] — integrated on `staging` `409ab7c`, post-merge CI `49620833540`, `868/868` + isolated WP):** `START-UX-R1` adds pristine starter workspace detection (`isUntouchedStarterWorkspace`), atomic starter replacement (`replaceUntouchedStarterWorkspace`), and unassigned starter auto-pruning (`pruneUntouchedStarter`) in `workspaceController.ts` while preserving Schema `v3` (`workspaces.length >= 1`), surfaces a centered non-blocking `Step 1 · Start Your Takeoff` card (`StartProjectCard.tsx`) that auto-restores on modal cancel, realigns `HeaderBar.tsx` into 3 balanced zones (`1280px`-safe), and aligns visible import labels to `Import Drawing / Photo` and `Underlay Options`. PR #63 adds `'hvac_mechanical'` (`HVAC & Mechanical`) to Floor HUD `FloorLayerVisibility` in `CadCanvas.tsx`, separating `hvac_*` stamps from `framing_finishes` and guarding single-click `hitStamp` selection against hidden trade stamps.
- **Unified 2D CAD Canvas, Workspace Parity & Roof Option B (`v2.18.0` Live on Production `main` `6c24d01`):** Stage 1 ([PR #66](https://github.com/homeextent/planarmto/pull/66), `staging` `90fc929`) extracted the shared 2D drafting core (`src/components/cad/*`: `DraftingModifierController`, `DraftingSnapEngine`, `DraftSessionController`, `DimensionInputController`) and added `tests/cad-drafting-core.test.ts` (17th mandatory CI Node suite). Stage 2 ([PR #67](https://github.com/homeextent/planarmto/pull/67) `6db70c1` & [PR #68](https://github.com/homeextent/planarmto/pull/68) `303abe1`) retired legacy `R5.12` (17 legacy files removed) and replaced it with the Foundation Option B 2D wall-graph engine (`src/engine/measurements/foundation/*`), modular Floor-style `FoundationToolbar` + `src/components/foundation/*` cards, `Trace Justification` (`Exterior face` / `Centreline` / `Interior face`) on `Draw foundation wall`, mitered wall corners + inside-corner snap nodes, and `C.2` Takeoff Report splitting Foundation concrete into **Foundation Footing Concrete** (`foundation.footing.strip.concrete` & `foundation.footing.pad.concrete`), **Foundation Wall Concrete** (`foundation.wall.concrete`), and **Foundation Slab Concrete** (`foundation.slab.concrete`) with deterministic canonical pricing and zero `unmapped::` rows. Stage 3 ([PR #69](https://github.com/homeextent/planarmto/pull/69), `staging` `ef44d5f`, exact head `7853594`, CI [Run `52216304397`](https://github.com/homeextent/planarmto/actions/runs/52216304397)) wired Roof drafting and Roof Tape Measure onto Stage 1 `src/components/cad/*` (`src/components/roof/roofCanvasAdapter.ts`), replaced the legacy `RoofWorkspace.tsx` monolith with `RoofToolbar.tsx` + collapsed-by-default `src/components/roof/*` inspector cards, added direct-commit controllers (`roofDirectController.ts`) with residential eave defaults + automatic `16"` derived horizontal soffit (thermal insulation left unspecified) and horizontal manual surface defaults, preserved all `C.1S-B1` math and `C.2` reporting zero-diff, and added `tests/roof-direct-controller.test.ts` (wired as the 18th mandatory CI Node suite in [PR #71](https://github.com/homeextent/planarmto/pull/71)). **Roof Option B & Click-an-Edge Hip ↔ Gable Flip** ([PR #70](https://github.com/homeextent/planarmto/pull/70), `staging` `ef83724`) added deterministic `src/engine/measurements/roofEndFlip.ts` with atomic derived soffit/insulation reconciliation and single `Ctrl+Z` undo, sticky `Flip Hip ↔ Gable` canvas tool + inline `RoofPerimeterCard` button, 1-click `Apply 16" Overhang & Soffit`, and `Roof soffit area` display formatting. Promoted to **production `main` as `v2.18.0`** ([PR #71](https://github.com/homeextent/planarmto/pull/71) `5e553c0` → [PR #72](https://github.com/homeextent/planarmto/pull/72) `main` `6c24d011b1bcb26be24601628d59c7cc4657638b`, annotated tag `v2.18.0` `b61a279`, CI `52337759211` / `52338926798` / `52340038117`, 18 Node suites `539/539` + `73/73` Chromium = `612/612` + isolated WP integration, SiteGround deploy [Run `52340768625`](https://github.com/homeextent/planarmto/actions/runs/52340768625), owner live verification passed December 28, 2026).
- **Site `C.1D`, `CAD-EDIT-R1` & Foundation CMU/Helical Piers (`v2.19.0` Live on Production `main` `d7bae2b`):** Six integrated PRs (`PR #73`–`#78`, `staging` `7b61e2e` → [PR #79](https://github.com/homeextent/planarmto/pull/79) `main` `d7bae2b`) delivered CSV photo provenance, `CAD-EDIT-R1`, Site `C.1D-A/B` & `SITE-POLY-R1`, and `FND-BLK-PIER-R1` (`163` canonical variants, `635/635` CI + Stage 5 WP).
- **Floor Wet-Room & Tile Package (`WETROOM-R1`), Partition Corner Rendering Decoupling & Retail Sync UX Polish (`v2.20.0` Live on Production `main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`):** Released via [PR #83](https://github.com/homeextent/planarmto/pull/83)–[PR #84](https://github.com/homeextent/planarmto/pull/84) (tag `v2.20.0`) bundling Retail Price Sync UX Polish ([PR #80](https://github.com/homeextent/planarmto/pull/80) `2ff451a`), `WETROOM-R1` ([PR #81](https://github.com/homeextent/planarmto/pull/81) `c6c3b4f`, additive `RoomPolygon` & `CadStamp` fields; zero HVAC stamp changes), and Floor Interior Partition Corner Rendering Decoupling ([PR #82](https://github.com/homeextent/planarmto/pull/82) `f660362`, keeping `FLR-05B` `wallMeasurements.ts` framing math untouched; `184` variants, `647/647` CI + Stage 5 WP).
- **Site Deck Framing, Deck Height & `>= 24"` Neutral Guardrail Auto-Flip, Shared Utility Trench & Catalogue Export Filename (`v2.21.0` Release Candidate, `staging` `641b485a3a94f16b805b6cd527cca383646aa8ec`):** Succeeds live production `v2.20.0` (`main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`) with four integrated PRs: **Catalogue CSV Export Filename (`catalog_planarmto_current.csv`)** ([PR #85](https://github.com/homeextent/planarmto/pull/85) `29dbe63`, `chore/catalog-export-filename` @ `67ef32b`), **Priority 1 Site Deck & Porch Structural Framing** ([PR #86](https://github.com/homeextent/planarmto/pull/86) `d421eb9`, `feature/site-deck-structural-framing` @ `e33cbbc`), **Site Deck Height Above Ground (`16"` default) & One-Shot `>= 24"` Neutral Guardrail Auto-Flip** ([PR #87](https://github.com/homeextent/planarmto/pull/87) `8ee4189`, `feature/deck-height-above-ground` @ `f812c21`), and **Site Shared Utility Trench & Service Lines** ([PR #88](https://github.com/homeextent/planarmto/pull/88) `641b485a3a94f16b805b6cd527cca383646aa8ec`, `feature/site-shared-utility-trench` @ `a48b114`). Extends Schema `v3` additively (`SiteMetadata.deckFraming` & `SiteMetadata.sharedServices`; zero HVAC stamp changes; `FLR-05B` `wallMeasurements.ts` and `foundationPier` preserved), expands the Master Material Catalogue to **`213` canonical variants** (indices `0..197` preserved byte-for-byte — `114` core + `43` Site + `6` Foundation CMU/Piers + `21` Floor Wet-Room & Tile + `14` Site Deck Framing — plus `15` Site Shared Utility Trench Service Lines, zero `unmapped::`), preserves the protected 20-column TIG Estimating CSV handoff contract, and establishes the verified automated CI baseline of **19 mandatory Node suites (`571/571`) + 14 Playwright Chromium spec files (`84/84`) = `655/655` + Stage 5 isolated WordPress integration**.
- **Post–Priority 1 Priority Order (Separately Gated — Non-Authorizing; Not Yet Shipped):** ~~(1) **Deck & Porch Structural Framing** (Site `C.1D` — complete in PR #86–#87; **deck stair openings** deferred / not yet shipped)~~; **(2) MEP Equipment & Plumbing Trim Schedules** (`feature/floor-plumbing-fixtures-detail` + Floor `23_hvac_mechanical` audit for RFQ-ready turnkey sub-trade schedules: faucets/trim, heat pumps, mini-split cassettes/head units, furnaces, AC units, exhaust fans — next queued, not yet shipped); **(3) Floor Stairs Landings & Turns (`feature/floor-stairs-landings`) + 2D Path-Drawn Railing Tool** (mid-flight landings, L/U/winder turns, guardrail/handrail LF, post counts EA); **(4) Cabinetry & Architectural Millwork** (opt-in linear-foot/module cabinetry, vanity, and countertop takeoff). **Explicitly Deferred (Low Direct Scope-Cost Impact / Not Yet Shipped):** Linear MEP Distribution; Fasteners & Installation Consumables; **Deck Stair Openings** (splitting/deducting Site deck guardrail edges for stair openings); Workflow & Drafting Convenience Tools (`feature/copy-perimeter-from-floor`, Selectable Project Framing Presets, `feature/floor-electrical-wiring-diagrams`, `UWS-DRF-01`, `fix/floor-selection-ux-polish`); and Deferred Specialist & Long-Term Items (`ROOF-GEN-01`/`ROOF-GEN-02`, `ROOF-DER-03`, `EXT-AUTH-R1-B`, `ELEV-R1-D`, external supplier sync / HD Price Scraper adaptation, and Milestones D–F). See [ROADMAP.md](ROADMAP.md#post-overhaul-high-value-enhancements-completed--revised-priority-register) without altering Schema `v3` or `C.2` invariants.

The authoritative milestone sequence and release gates are in [ROADMAP.md](ROADMAP.md). Site `C.1D` (`SITE-C1D-A/B` & `SITE-POLY-R1`) is live in production `v2.20.0` (`main` `724b9d0cfee6c66c19a4474e588d4ca0c5a5036d`) and extended on `staging` (`641b485a3a94f16b805b6cd527cca383646aa8ec`, prepared for `v2.21.0`) with PR #86–#88; retain optional site workspace contracts (do not require a site workspace for completeness). `C.2` consolidates Site `C.1D` measurements alongside Floor, Roof, Foundation, and Exterior Elevation, and continues supporting explicitly sourced manual material quantities, pending requirements, and exclusions with reasons. Deferred financial allowances never substitute for material quantities. See ROADMAP.md.

C.1B staging integration: owner accepted `fb60747f83183016694f4c54ac2dbc609087f5e5` (10/10 local checks; CI #129, 127/127 tests). Documentation-only head `8d707902adbf7365ef6e78a64bdab90ce634732e` passed [CI #132](https://github.com/homeextent/planarmto/actions/runs/45544873706) (127/127, job 138971962757). [PR #10](https://github.com/homeextent/planarmto/pull/10) merged into staging at `3649f546cbf0a6e19b831753181cc8616330c22c`; owner confirmed clean synchronized local staging and successful post-merge CI #133. Merge and branch identity independently verified; CI #133 is owner-reported, with exact run ID/job logs not independently retrieved because the commit lookup omits push runs. Historical checkpoint note: no production promotion at C.1B merge (`main` was v2.15.1 at `0423cb6`; current production `main` is `v2.20.0` at `724b9d0`).

PR #8 merged into staging at `c1a0bf7` after documentation-only candidate `3d0830e` passed CI #40 ([run 45462442984](https://github.com/homeextent/planarmto/actions/runs/45462442984)). Post-merge staging push [run 45462698052](https://github.com/homeextent/planarmto/actions/runs/45462698052), job 138689310248, completed successfully; owner CLI and job details verified. C.1A formally complete (historical checkpoint note: `main` was v2.15.1 at `0423cb6` at merge; current production `main` is `v2.20.0` at `724b9d0`).

## C.1C foundation authority and integration boundary

Historically, the owner accepted C.1C at R5.12 ([PR #12](https://github.com/homeextent/planarmto/pull/12), `b4457da23c1e1aa9b899218d7b375b2af8520180`, [staging CI #206](https://github.com/homeextent/planarmto/actions/runs/45928716470)); legacy `R5.12` was later superseded on `staging` and production `v2.18.0` by Stage 2 **Foundation Option B** ([PR #67](https://github.com/homeextent/planarmto/pull/67) & [PR #68](https://github.com/homeextent/planarmto/pull/68)). The existing specialist measurement contracts, canonical feet, source-linked ownership, optional v3 assembly records, and atomic history remain authoritative. Historical R5.6A separated non-owning detachment audit from live ownership and recorded trace corrections independently of specifications. The product and interface rules above govern all subsequent work. [formal acceptance and deferred-refinement register](docs/c1c-local-acceptance.md#formal-owner-acceptance).

## Typed project architecture — C.1A

Canonical ProjectDocument schema v3 supersedes B schema v2 and removes legacy calculation mode. Project owns identity, settings and rates; workspaces own calibrated geometry, annotations and typed specialist measurement entities. Existing floor CAD adapter retains immutable structural sharing, independent histories and committed geometry checks. Specialist contracts use feet, stable entity/physical/assembly identifiers and source references; contributions carry quantity code, unit, basis and measured or unquantified status. Explicit scope assignments are unquantified, assigned (matching workspace IDs), or excluded with reason. Assignment never establishes completeness. Duplicate physical contribution keys and same-workspace specialist identities are rejected by validation; geometry topology, cross-workspace ownership enforcement and specialist calculations are subsequent increments. No authoritative project cost/print output until C.2. Existing floor calculation formulas remain available internally; mathematical descriptions below document existing engine formulas, not active consolidated estimates.

Historical unversioned and legacy-mode records are unsupported for active estimation; explicit v2 previews may migrate only within bounded validation (no generic specialist geometry interpretation, old exclusions reset to unquantified). Retain original historical records and recovery slot; v3 recovery uses a separate key. Saved directory writes preserve unrelated raw entries; unsupported records cannot be opened, renamed or duplicated. Application overwrite safeguards are not a new server-side security boundary. Full document validation at persistence; provisional 850,000-character blueprint and 4,000,000-character document limits remain. Historical export UI testing waived; cursor performance investigated independently by owner, not established as an application regression. See [C.1A acceptance](docs/c1a-measurement-architecture.md). (Historical C.1A checkpoint note: production v2.15.1 was unchanged at C.1A merge; current production `main` is `v2.20.0` at `724b9d0`.)

## 1. Graph Data Model & Planar Topology

PlanarMTO models an architectural floorplan as an embedded **Planar Straight Line Graph (PSLG)** $G = (V, E)$, where:
- **Vertices (Nodes) $V$**: Set of points $v_i = (x_i, y_i) \in \mathbb{R}^2$ representing wall intersections, corners, and free endpoints.
- **Edges (Walls) $E$**: Set of line segments $e_{ij} = (v_i, v_j)$ with assigned geometric thickness $T_w$, height $H_w$, and framing specifications.

### 1.1 Collinear Snapping, OSNAP & Node Merging
When drafting or moving a node $v_{\text{new}}$ within a threshold radius $\epsilon_{\text{snap}} = 0.5\text{ ft}$ of an existing node $v_k$, $v_{\text{new}}$ is merged into $v_k$. 

#### 1.1.0 Decoupled Grid vs. Object Snapping (OSNAP) Hierarchy
PlanarMTO decouples background grid quantization from geometric object snapping (OSNAP), executing in a strict priority pipeline:
1. **Calibration Bypass**: All snapping logic (grid and OSNAP) is bypassed entirely during 2-Point Reference Scale Calibration to ensure pixel-perfect alignment against blueprint underlays.
2. **OSNAP (Node & Wall Centerline)**: Always active during drawing tools (`wall_pen`, `wall_rect`, `room_box`, apertures, stamps, measurements) regardless of background grid snap setting. Turning off grid snap allows free-form wall lengths while retaining vertex-to-vertex magnetic snapping.
3. **Background Grid Snapping**: When `state.settings.gridSnap` is active (`true`), coordinates quantize to the configured `gridSnapSize` ($1'$, $6"$, or $1"$).
4. **Free-Floating Fallback**: When grid snap is disabled and no OSNAP target is captured, the cursor operates with raw, unconstrained floating-point coordinates.

#### 1.1.1 Sticky Node Locking & Hysteresis Mechanics
To eliminate cursor jitter and accidental snap detachment during drafting, vertex OSNAP employs a stateful hysteresis loop:
- **Capture Threshold ($R_{\text{capture}} = 15\text{px}$)**: In world space, $\epsilon_{\text{capture}} = \frac{15}{\text{scale}}\text{ ft}$. When the cursor falls within $R_{\text{capture}}$ of node $v_k$, the system captures and locks onto $v_k$ (`lockedSnapNodeRef.current = v_k`).
- **Breakout Threshold ($R_{\text{breakout}} = 30\text{px}$)**: Once locked to $v_k$, the endpoint remains rigidly bound to $v_k$ as long as the screen-space displacement satisfies:
  $$d_{\text{px}} = \|p_{\text{cursor}} - v_k\| \times \text{scale} \le R_{\text{breakout}}$$
- **Hysteresis State Transition**: The lock is only severed when the user deliberately moves the cursor beyond $30\text{px}$ ($d_{\text{px}} > 30\text{px}$), resetting the locked node reference to `null`.
- **Visual Feedback**: The canvas renders glowing concentric green target rings and a "LOCKED" badge over the anchored vertex whenever active.

#### 1.1.2 Collinear Wall Partitioning & Topology Cleanup
When a node falls within $\epsilon_{\text{snap}}$ of a wall segment $(v_a, v_b)$, the wall is partitioned at the orthogonal projection point:
$$t = \frac{(v_{\text{new}} - v_a) \cdot (v_b - v_a)}{\|v_b - v_a\|^2}, \quad t \in [0, 1]$$
The original edge $(v_a, v_b)$ is replaced by two sub-edges $(v_a, v_{\text{new}})$ and $(v_{\text{new}}, v_b)$.

To maintain graph integrity during complex room merges:
1. **`mergeCoincidentNodes`**: Unifies disparate node IDs within spatial threshold $\epsilon_{\text{snap}}$.
2. **`deduplicateWalls`**: Merges shared wall segments and remaps room `wallIds` references, ensuring topological consistency (e.g., collapsing 8 walls to 7 when merging $10'\times10'$ rooms).
3. **Orphan Cleanup**: Automatically purges degree-0 nodes from $V$ when attached walls or rooms are deleted.

### 1.2 Half-Edge Data Structure & Face Traversal
Planar rooms (faces) are identified by converting undirected edges $E$ into paired directed half-edges $\vec{e}_{ij}$ and $\vec{e}_{ji}$.
1. For each node $v_i$, incoming and outgoing half-edges are sorted radially by polar angle:
   $$\theta = \text{atan2}(y_j - y_i, x_j - x_i)$$
2. The traversal executes the **"Next Counter-Clockwise (CCW) Edge"** rule: upon traversing $\vec{e}_{ij}$, the next edge selected from $v_j$ is the one immediately CCW from $\vec{e}_{ji}$.
3. Closed cycles $C = (v_1, v_2, \dots, v_k, v_1)$ are extracted.
4. **Merge Inheritance**: Merging rooms via wall deletion preserves structural metadata by inheriting the maximum ceiling height ($H_{\text{merge}} = \max(H_1, H_2, \dots, H_n)$) across parent polygons.

### 1.3 Polygon Area & Winding Order
The signed area $A$ of cycle $C$ is computed via the **Shoelace Formula (Gauss's Area Formula)**:
$$A(C) = \frac{1}{2} \sum_{i=1}^{k} (x_i y_{i+1} - x_{i+1} y_i), \quad \text{where } (x_{k+1}, y_{k+1}) = (x_1, y_1)$$
- **Positive Signed Area ($A > 0$)**: Counter-clockwise interior room face.
- **Negative Signed Area ($A < 0$)**: Clockwise exterior boundless perimeter (discarded or used for exterior building envelope bounds).
- **Minimum Enclosed Threshold**: Cycles with $|A| < 4\text{ sq ft}$ are discarded as topological artifacts.

### 1.4 Selection & Multi-Item Interaction
PlanarMTO supports complex entity selection and group manipulation:
- **Marquee Box Selection**: Implemented via `calculateBoxSelection(startPoint, endPoint)`, which performs AABB (Axis-Aligned Bounding Box) intersection checks against all canvas entities.
- **Selection Modifiers**:
  - **`Shift`**: Toggles/inverts selection state of clicked or marquee-contained items.
  - **`Ctrl` / `Cmd`**: Additive selection mode.
  - **`Ctrl+Shift` / `Cmd+Shift`**: Subtractive selection mode.
- **Group Dragging**: Selected entities maintain relative spatial offsets during movement, with magnetic snapping applied to the primary anchor node of the selection group.

### 1.5 Clipboard Engine & UUID Regeneration
The CAD Clipboard Engine (`copyToClipboard`, `pasteFromClipboard`) manages entity serialization:
- **Deep Cloning**: All copied entities are deep-cloned into a memory buffer.
- **UUID Regeneration**: To prevent ID collisions, new UUIDs are generated for all pasted entities.
- **Spatial Offset**: Pasted items are offset by a fixed distance (e.g., $10', 10'$) from their original position to provide visual separation.
- **Relationship Mapping**: Parent-child relationships (e.g., apertures hosted on walls) are remapped to the newly generated UUIDs during the paste operation to maintain assembly integrity.

---

## 2. Parametric Aperture & Stamp Hosting

### 2.1 Aperture Vector Coordinates
Doors and windows are hosted parametrically along a parent wall $e = (v_a, v_b)$. An aperture's position is defined by normalized scalar offset $t \in [0, 1]$, where:
$$\mathbf{p}_{\text{aperture}} = v_a + t \cdot (v_b - v_a)$$
The local orientation angle $\theta_{\text{aperture}} = \text{atan2}(v_b.y - v_a.y, v_b.x - v_a.x)$.

### 2.2 Aperture Rough Opening Deductions
Each aperture has geometric width $W_a$ and height $H_a$. The rough opening area deducted from the wall surface is:
$$A_{\text{deduct}} = W_a \times H_a$$

### 2.3 Specialized Aperture Rendering & Logic
- **Bifold Doors (Single/Double)**: Features parametric chevron vector rendering. Single bifold (30") and Double bifold (60") use a `flipSwing` boolean to control fold direction. Double bifolds enforce leaf symmetry via mirrored normal vector calculations.
- **Cased Openings**: Non-door passages (`cased_opening`) that deduct framing and drywall but do not break room polygon cycles, ensuring continuous flooring and ceiling take-offs.
- **Pocket Doors**: Includes a `pocketDirection` toggle to determine which side of the wall segment hosts the sliding pocket frame.
- **Expanded Door Subtype Rate Model**: Doors are itemized by specific subtype (Passage, Exterior, Pocket, Bifold Single, Bifold Double, Patio Slider, Cased Opening, Overhead Garage) with independent rate keys.
- **Universal Aperture Type Switcher & Inch Presets**: Integrated switcher allowing instant conversion between door and window types. Supports inch-based dimension inputs (Width/Height) with automated architectural quick size presets. Standard window stamp initial placement defaults to 36" W × 48" H.
- **Canvas Label Formatting**: Professional CAD labels are formatted in rounded whole inches (e.g., `D32"x80"`, `W36"x48"`) derived from floating-point feet coordinates.

### 2.4 Aperture Boundary Clamping & Overlap Prevention
To prevent impossible architectural geometry (such as openings floating off wall corners or overlapping each other):
- **Jamb Clearance Clamp**: Enforces a minimum clearance $\epsilon_{\text{jamb}} = 1" = \frac{1}{12}\text{ ft}$ from wall endpoints $v_a$ and $v_b$:
  $$\text{Offset}_{\text{min}} = \epsilon_{\text{jamb}}, \quad \text{Offset}_{\text{max}} = L_{\text{wall}} - W_a - \epsilon_{\text{jamb}}$$
- **Dynamic Overlap Avoidance**: When placing an aperture along an edge with existing openings $[O_i, O_i + W_i]$, interval intersection is resolved by shifting the candidate opening to the nearest collision-free interval.

### 2.5 Structural Header Framing Take-Off
Every wall rough opening requires a doubled dimensional lumber header ($2\times10$ or $2\times12$) supported by jack studs on either jamb. The structural header lumber linear footage is modeled as:
$$L_{\text{header}} = 2 \times (W_a + 2 \times T_{\text{jack}}) = 2 \times (W_a + 0.5\text{ ft})$$
where $0.5\text{ ft} = 6"$ accounts for $2 \times 1.5"$ jack stud bearings plus end allowances.

---

## 3. Dual-Geometry Pipeline & Wall Justification

PlanarMTO employs a **Dual-Geometry Pipeline** to separate structural framing data from architectural finish surfaces, ensuring sub-pixel precision for both trades.

### 3.1 Wall Justification & Coordinate Translation
The engine maintains a 1D PSLG of `CadNode` and `CadWall` centerlines for structural framing while allowing users to draft using "clear space" dimensions.
- **`interior_face` (Default)**: User input acts as the clear interior space. The engine automatically executes `convertInputToCenterlineNodes`, pushing nodes outward by $+t/2$ (using full assembly thickness).
- **`centerline`**: User input matches the underlying PSLG nodes.
- **`exterior_face`**: User input acts as the outer envelope. Nodes are pulled inward by $-t/2$.

### 3.2 Derived Geometric Polygons
- **Inset Interior Polygon**: Derived via `getNetInteriorPolygon()`. This generates an inward parallel offset (shrunken by $t/2$) from the centerline cycle for strictly architectural finish calculations.
- **Variable Offset (Outer Envelope)**: Derived via `getVariableOffsetPolygon()`. Used for structural elements that wrap the framing core (e.g., OSB subfloor reaching the outer rim joist face).

### 3.3 Trade Calculation Matrix
Quantities are derived from specific geometric layers based on trade requirements:

| Trade / Material | Geometry Layer Used | Calculation Logic |
| :--- | :--- | :--- |
| **Finishes (Flooring, Paint, Drywall)** | Inset Clear Face (`getNetInteriorPolygon`) | Strict interior surface area and perimeter minus apertures. Hover overlays measure clear face distances. |
| **Carpentry (Studs, Plates, Headers)** | Centerline PSLG | Linear run of framing core regardless of cladding. Mode-specific rules for Interior vs Exterior (corner $+t$ wraps). |
| **Subfloor (OSB Decking)** | Outer Rim Envelope (`getVariableOffsetPolygon`) | Expanded to outer structural face on exterior walls; centerline on shared walls. |
| **Siding / Envelope** | Outer Rim Envelope | Wraps the entire exterior structural framing core. |

---

## 4. Take-Off Mathematical Formulations

Every take-off line item computes both **Material Cost** and **Labor Cost** with an adjustable **Waste Factor**:
$$\text{Cost}_{\text{Line}} = Q \times (1 + \text{Waste}_{\text{site}}) \times (\text{Rate}_{\text{Material}} + \text{Rate}_{\text{Labor}})$$
where $Q$ is the calculated engineering quantity and $\text{Waste}_{\text{site}}$ is the global project waste percentage.

### 4.1 Division 06 — Carpentry & Structural Framing

#### A. Wall Stud Quantity
For a wall of length $L$ (ft) with stud on-center spacing $S_{\text{oc}}$ (inches, default 16"):
$$N_{\text{studs, linear}} = \left\lceil \frac{L \times 12}{S_{\text{oc}}} \right\rceil + 1$$
Corner and junction stud additions:
$$N_{\text{studs, corners}} = 2 \times N_{\text{corners}} + 1 \times N_{\text{T-junctions}}$$
Aperture framing posts (2 king studs + 2 jack studs per opening):
$$N_{\text{studs, apertures}} = 4 \times N_{\text{apertures}}$$
Total Stud Count:
$$N_{\text{studs, total}} = N_{\text{studs, linear}} + N_{\text{studs, corners}} + N_{\text{studs, apertures}}$$

#### B. Resilient Channel (RC-1) Ceiling Grid
Acoustic and fire-rated ceiling assemblies utilize RC-1 channels spaced at $12"$-$16"$ on center. The engine approximates linear footage based on ceiling area:
$$L_{\text{RC-1}} = A_{\text{net\_interior}} \times 0.90\text{ LF/SF}$$

#### C. OSB Subfloor Decking
Subfloor is detached from net interior area to account for area under wall plates.
- **Interior/Shared Walls**: Offset = 0 (Centerline).
- **Exterior Walls**: Offset = $-(\text{CoreThickness} / 2)$ (Outer Rim Face).
$$A_{\text{subfloor}} = \text{Area}(\text{getVariableOffsetPolygon}(C, \text{offsets}))$$

#### D. Ceiling Surface Area (Profiles & Multipliers)
Ceiling take-offs support non-flat profiles using an area multiplier $M_{\text{ceil}}$:
- **Flat**: $M = 1.00$
- **Vaulted**: $M = 1.18$
- **Tray**: $M = 1.25$
- **Coffered**: $M = 1.45$
- **Custom**: User-defined scalar.

The net ceiling drywall and paint quantities are calculated as:
$$A_{\text{ceil, modified}} = A_{\text{net\_interior}} \times M_{\text{ceil}}$$

### 4.2 Division 08 — Fenestration & Enclosures

#### A. Window Pricing Model
Standard window units ($A_{\text{window}}$) are priced dynamically by square footage with a style and finish multiplier matrix:
$$P_{\text{window}} = \max(A_{\text{window}}, 6.0\text{ SF}) \times \text{Rate}_{\text{\$/SF}} \times M_{\text{style}} \times M_{\text{finish}}$$

**Style Multipliers ($M_{\text{style}}$):**
- **Slider**: 1.00x
- **Fixed Picture**: 0.85x
- **Casement Crank**: 1.25x

**Finish Multipliers ($M_{\text{finish}}$):**
- **White Vinyl**: 1.00x
- **Black Exterior**: 1.175x

#### B. Exterior Trim & Capping Engine
Linear foot (LF) exterior opening trim calculations are applied to Windows and Exterior Doors:
- **Standard Nailing Fin**: $0.00/LF
- **2" Vinyl Brickmold**: $5.00/LF
- **Aluminum Site-Brake Capping**: $13.00/LF
- **Vinyl Brickmold + Sub-Sill Nose**: $7.00/LF

Exterior door trim costs are isolated from window totals in `estimator.ts` to ensure independent trade categorization in the MTO matrix.

#### C. Unified Fenestration Itemization
The system utilizes `getFenestrationItemizedRows()` to extract and format Section 3 (Fenestration) data. This helper function:
- Iterates through all active door and window stamps.
- Applies subtype-specific material and labor unit rates.
- Calculates subtotals including waste adjustments.
- Synchronizes output across the Live MTO Matrix, PDF Export, and CSV spreadsheets.

#### D. Casing Trim
Interior and exterior casing trim linear footage is calculated as the rough opening perimeter:
$$L_{\text{trim}} = 2 \times (W_a + H_a)$$

### 4.3 Division 07 — Thermal Envelope & Insulation Engine

PlanarMTO implements a multi-tier thermal envelope takeoff engine covering exterior walls, cathedral hot roofs, vented attic spaces, sound partitions, and elevated/cantilevered floors.

#### A. Board Foot ($\text{BF}$) Volumetric Engine
For spray foam insulation assemblies (closed-cell and open-cell), pricing is quantified volumetrically in **Board Feet** ($1\text{ BF} = 1\text{ ft} \times 1\text{ ft} \times 1\text{ in} = \frac{1}{12}\text{ ft}^3$):
$$\text{BF} = A_{\text{surface}} \times D_{\text{in}}$$
where $A_{\text{surface}}$ is the net surface area in square feet ($\text{SF}$) and $D_{\text{in}}$ is the specified insulation application depth in inches ($1.0" - 12.0"$).

#### B. Multi-Tier Assembly Takeoffs & Formulas

1. **Exterior Wall Cavity Insulation**:
   - Calculated across all exterior wall segments using net exterior wall area ($A_{\text{ext, net}} = A_{\text{gross}} - A_{\text{aperture}}$).
   - Area-based ($\text{SF}$): $\text{Cost} = A_{\text{ext, net}} \times (1 + \text{Waste}) \times (\text{Rate}_{\text{mat, SF}} + \text{Rate}_{\text{lab, SF}})$ for Fiberglass Batt R-20 and Mineral Wool Batt R-22.
   - Volume-based ($\text{BF}$): $\text{Cost} = (A_{\text{ext, net}} \times D_{\text{in}}) \times (1 + \text{Waste}) \times (\text{Rate}_{\text{mat, BF}} + \text{Rate}_{\text{lab, BF}})$ for 2 lb Closed-Cell and 0.5 lb Open-Cell spray foam.

2. **Roof & Attic Insulation**:
   - **Cathedral Ceiling / Hot Roof (Closed-Cell Spray Foam)**: Calculated across sloped roof area incorporating pitch multiplier $M_{\text{pitch}} = \sqrt{1 + (P/12)^2}$:
     $$\text{BF}_{\text{roof}} = A_{\text{roof, proj}} \times M_{\text{pitch}} \times D_{\text{in}}$$
   - **Vented Flat Attic (Blown Cellulose R-50 / R-60)**: Calculated across projected horizontal footprint:
     $$A_{\text{attic}} = A_{\text{roof, proj}}$$

3. **Elevated & Cantilevered Floor Assemblies**:
   - Applied to rooms configured with elevated/crawlspace floor structures over unconditioned spaces ($A_{\text{floor}}$):
     - Fiberglass Batt R-31: Area-based $\text{SF}$ takeoff.
     - 2 lb Closed-Cell Floor Spray Foam: Volumetric $\text{BF} = A_{\text{floor}} \times D_{\text{in}}$ takeoff.

4. **Interior Acoustic Sound Partitions**:
   - Applied to interior walls flagged with `soundInsulated: true` or `insulationType: 'sound_batt'`:
     $$A_{\text{sound}} = A_{\text{gross}}$$
     priced per square foot using `insulationSoundBattPerSf`.

#### C. Rate Structure & Granular Keys
The engine maps distinct material and labor rates in `costRates` and `masterRates`:
- `insulationFiberglassBattPerSf`: Fiberglass Batt R-20 ($\text{\$/SF}$)
- `insulationMineralWoolBattPerSf`: Mineral Wool Batt R-22 ($\text{\$/SF}$)
- `insulationClosedCellWallPerBf`: 2 lb Closed-Cell Wall Foam ($\text{\$/BF}$)
- `insulationClosedCellFloorPerBf`: 2 lb Closed-Cell Floor Foam ($\text{\$/BF}$)
- `insulationClosedCellRoofPerBf`: 2 lb Closed-Cell Hot Roof Foam ($\text{\$/BF}$)
- `insulationOpenCellFoamPerBf`: 0.5 lb Open-Cell Foam ($\text{\$/BF}$)
- `insulationBlownCellulosePerSf`: Blown Attic Cellulose R-50/R-60 ($\text{\$/SF}$)
- `insulationSoundBattPerSf`: Sound Batt Partition ($\text{\$/SF}$)
- `insulationFiberglassFloorBattPerSf`: Fiberglass Floor Batt R-31 ($\text{\$/SF}$)

#### D. Global-to-Local Override Architecture & Ontario Baselines
The system applies a cascading inheritance hierarchy:
1. **Global Baseline**: Configured in `GlobalProjectSettingsModal` (`defaultWallInsulationType`, `defaultFloorInsulationType`, `defaultAtticInsulationType`).
   - Default Exterior Wall: **Fiberglass Batt R-20** (`fiberglass_batt_r20`)
   - Default Elevated Floor: **Uninsulated** (`'none'`)
   - Default Attic Assembly: **Blown Cellulose R-60** (`blown_cellulose_r60`)
2. **Local Inspector Overrides**: Individual `CadWall` segments and `CadRoom` polygons can override insulation type and depth directly in the Wall/Room Inspector panel.
   $$\text{Type}_{\text{effective}} = \text{Entity}.\text{insulationType} \parallel \text{Settings}.\text{defaultType} \parallel \text{Fallback}$$
3. **Suppression & Filtering**: Assemblies evaluated as `'none'` or `'uninsulated'`, or with zero area/volume, are automatically filtered from matrix rollups, PDF exports, and subcontract CSV schedules.

### 4.4 Division 09 — Finishes

#### A. Drywall Thickness Matrix
The engine supports a 3-tier drywall thickness matrix for wall and ceiling surfaces, mapping to independent rate keys:
- **Walls**: `1/2" Standard`, `5/8" Type X Fire-Rated`, `1/2" Moisture Board / Greenboard`.
- **Ceilings**: `1/2" Standard`, `5/8" Type X Fire-Rated`.

### 4.5 Division 03 — Historical floor concrete regression reference
These formulas document the historical floor estimator. The [specialist foundation specification](docs/c1c-foundation-measurement.md) governs current foundation takeoff. Preserve the historical formulas for regression coverage. Unrelated floor rooms and walls are outside the specialist quantity basis.
- **Slab Volume**: $V_{\text{slab}} = A_{\text{room}} \times T_{\text{slab}}$
- **Foundation Wall Volume**: $V_{\text{fnd}} = \sum (L_i \times T_i \times H_i)$
- **Footing Volume**: $V_{\text{ftg}} = \sum (L_i \times W_{\text{ftg}} \times T_{\text{ftg}})$
- **Total Poured Concrete (CY)**: $V_{\text{total, CY}} = \frac{V_{\text{slab}} + V_{\text{fnd}} + V_{\text{ftg}}}{27}$
- **Slab Insulation**: $A_{\text{insul}} = A_{\text{room}}$ (SF)

### 4.6 Division 26 — Electrical & Life Safety
The electrical take-off engine supports granular itemization for devices and service equipment.

#### A. Granular Panel Amperage Tiers
Rate models for electrical panels are categorized by type and amperage:
- **Main Panels**: 100A, 200A, 400A
- **Subpanels**: 60A, 100A, 125A

Each tier is tracked as a distinct line item with dedicated material/labor unit rates, rather than a generic "Panel" rollup.

#### B. Lighting & Device Expansion
Expanded stamp suite includes specialized rate calculations for:
- **3-Way Switches ($3W)**: Itemized separately from standard single-pole switches.
- **Sconces & Interior Fixtures**: Dedicated labor rates for wall-mounted lighting.
- **Exterior Coach Lights**: Integrated with building envelope trade rules.
- **Soffit/Eaves Downlights**: Calculated based on placement within roof/eave projections.

#### C. Itemized Reporting Logic
In `PrintReportModal.tsx`, electrical items are itemized line-by-line. The aggregator bypasses generic category rollups for the Electrical division to ensure that different panel tiers and device types are clearly visible in the final contract document.

### 4.7 Division 22 — Plumbing & Civil Infrastructure

#### A. 4-Tier Water Heater Takeoff Engine
The system supports itemized equipment takeoffs for water heating units via a dedicated CAD stamp:
- **40-Gal Tank**
- **50-Gal Tank**
- **Tankless Gas/Electric**
- **Hybrid Heat Pump Tank**

Each tier maps to independent material and labor unit rates in the Master Rate Customizer.

### 4.8 Division 07/32 — Decks, Ledger Boards & Guardrails

#### A. Automated Deck Ledger Edge Detection
Decks attached to exterior residential walls are fastened via pressure-treated ledger boards with flashing and structural lag screws, eliminating the need for freestanding guardrails along those sides.
- **Edge-Wall Proximity & Orientation Filter (`computeDeckLedger`)**:
  For each edge $(p_i, p_{i+1})$ of a deck polygon with midpoint $m$ and unit direction $\vec{u}_{\text{deck}}$:
  1. The edge midpoint $m$ must project orthogonally onto an exterior wall segment within proximity threshold $d_{\text{ledger}} \le 0.75\text{ ft} = 9"$.
  2. The deck edge and wall segment must be collinear/parallel within angular divergence $\le 10^\circ$:
     $$|\vec{u}_{\text{deck}} \cdot \vec{u}_{\text{wall}}| \ge 0.985$$
  3. Matched edges contribute their linear footage directly to Ledger Board linear footage ($L_{\text{ledger}}$).
- **Freestanding Guardrail Perimeter**:
  $$L_{\text{railing, open}} = \max(0, P_{\text{deck}} - L_{\text{ledger}})$$
  ensuring open-air guardrail costs are never billed along building facade attachments.

---

## 5. Numerical Stability & Precision

To prevent 1-inch estimation gaps and grid-snap drift, the engine enforces:
- **Inch-Rounding**: Pre-expansion coordinates are rounded to the nearest inch ($1/12\text{ ft}$).
- **Precision Limits**: Math utilities (`distance`, `area`) are capped at 4 decimal places.
- **Unified Thickness**: Both node expansion and inset shrinkage utilize `getWallThickness()` to synchronize $t/2$ offsets perfectly.

---

## 6. PDF Generation & Client-Side Export Pipeline

```
[DOM Element / PrintReportModal]
            │
            ▼
[html2canvas Capture (scale: 1.8, useCORS: true, backgroundColor: #0B1120)]
            │
            ▼
[High-Res HTML5 2D Canvas Bitmap (Width: W_px, Height: H_px)]
            │
            ▼
[jsPDF Document Instance (format: 'letter' / 'a4', orientation: 'portrait')]
            │
            ├─ Calculate aspect ratio: imgHeight = (imgWidth / W_px) * H_px
            ├─ Apply Clean Bid Schedule Filtering:
            │    Suppress lines where (quantity === 0 || value === 0)
            ├─ Multi-page vertical slice calculation:
            │    position = 0
            │    while (heightLeft > 0):
            │       pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight)
            │       heightLeft -= pageHeight
            │       if (heightLeft > 0) pdf.addPage()
            ▼
[pdf.save("Architectural_MTO_Report_[JobRef].pdf")] (Direct File Stream Download)
```

---

## 7. Storage Schema & Local State Hydration

Persistent records are serialized to JSON in browser `localStorage`. The system tracks an `activeProjectId` to enable in-place overwrites via "Quick Save" (`Ctrl+S`) while allowing "Save As" (`Ctrl+Shift+S`) to fork new entries.

```typescript
interface SavedProjectEntry {
  id: string;
  name: string;
  projectNumber?: string;
  createdAt: number;
  updatedAt: number;
  grossSf: number;
  state: FloorplanState;
}
```

---

## 10. Multi-Tenant Data Architecture & REST API Pipeline

To support professional enterprise usage, PlanarMTO implements a multi-tenant storage architecture that transitions from client-side `localStorage` to a centralized WordPress MySQL backend.

### 10.1 Persistence Layers & Dual-Write Architecture
PlanarMTO utilizes a multi-layered storage strategy to balance project-level integrity with tenant-wide preferences. The system implements a **Dual-Write Storage Engine** to optimize performance:

1. **`PLANAR_MTO_PROJECTS_LIST` (Metadata Index)**: A lightweight index stored in `wp_usermeta` or `localStorage` containing project headers (IDs, names, timestamps). This allows for rapid population of the Project Directory without loading heavy geometric payloads.
2. **`PLANAR_MTO_PROJECT_<id>` (Full Payload)**: The complete serialized project state JSON blob.
3. **"Save As" Directory Registration**: When forking a project, the system ensures atomic registration in both the metadata index and the payload store, fixing historical issues with directory index desynchronization.
4. **`wp_planarmto_projects` Table**: (WordPress Mode) Stores serialized project states, metrics, and UUIDs strictly scoped by `tenant_id`.
5. **`wp_usermeta` (Global Metadata)**: Stores tenant-wide configuration independent of specific projects:
   - **`planarmto_company_branding`**: Persists company identity (name, logo, contact info) across all projects.
   - **`planarmto_global_rates` (Master Rates)**: Stores the single-source-of-truth unit price template for materials and labor.
   - **Per-Category Timestamps**: Tracks `categoryLastUpdated` for each trade division (e.g., Electrical, Framing) within the master rate object, enabling granular tracking of pricing expiration.

### 10.2 Dual-Layer Rate Architecture
The system maintains a strict separation between global templates and project-specific costs:
- **Master Rates (`masterRates`)**: The active template stored in `wp_usermeta`. These are the baseline prices applied to all new projects.
- **Project Cost Rates (`costRates`)**: A frozen snapshot of rates saved within the `project_state` JSON blob. This ensures that historical project estimates remain accurate even if global market material rates are updated later.
- **Matrix Inclusion Toggles**: Individual line items can be dynamically toggled (eye icon) to include/exclude them from cost rollups. This state is persisted within the `project_state`.
- **Synchronization Pipeline**: Users can manually "Sync Master" to pull current global pricing into an old project, or "Save as Master" to push a project's custom rates to the global template.

### 10.3 Live Google Sheets Rate Sync Pipeline & CORS-Safe Fetch
To pull live Home Depot Canada material & labor unit rates directly without downloading or uploading CSV files:
- **Cloud Retail Scraper Quick-Launch**: An environment-configurable external launcher button (`DEFAULT_TAKEOFF_SYNC_APP_URL` with optional `VITE_TAKEOFF_SYNC_APP_URL` override, defaulting to `https://planarmto-takeoff-sync.ai.studio/`) directly beside the sync action in `RateCustomizerModal` opens the Ontario Retail Takeoff Sync web app in a separate browser tab to refresh Home Depot Canada pricing into Google Sheets prior to initiating rate synchronization.
- **Endpoint**: Google Apps Script Web App URL (`DEFAULT_GSHEET_WEBAPP_URL` with optional `VITE_GSHEET_WEBAPP_URL` override) querying `?sheet=CSV_EXPORT` and returning `{ ok: true, values: string[][] }`.
- **CORS Preflight Bypass**: Direct browser `fetch()` is dispatched without custom request headers (`Content-Type`, `Authorization`, etc.), allowing Google Apps Script's 302 HTTP redirect chain to `script.googleusercontent.com` to succeed cleanly in the browser without triggering CORS preflight `OPTIONS` errors.
- **Quote-Normalized Fallback Matching**: Normalizes quotes (stripping `"` characters) and trims whitespace on both sides when comparing spreadsheet item labels against internal `RATE_FIELDS` (e.g., mapping `1/2 Standard Drywall Board"` reliably to `1/2" Standard Drywall Board`).
- **Timestamp Tracking**: Automatically stamps `categoryLastUpdated` with the current ISO timestamp across all updated trade divisions upon sync.
- **CSV Export/Import Utility**: `RateCustomizerModal` additionally implements a CSV serialization layer for exporting trade-specific price sheets (e.g., for RFQ distribution to subcontractors) and re-importing updated unit rates.

### 10.4 REST API Endpoint Specification
The system exposes a custom namespace `planarmto/v1` for authenticated communication:
- **`GET /projects`**: Retrieves all projects belonging to the current `tenant_id`.
- **`POST /projects`**: Upserts a project entry (creates new or updates existing based on ID).
- **`DELETE /projects/{id}`**: Permanently removes a project record.
- **`GET /rates`**: Retrieves the global master rate template from user metadata.
- **`POST /rates`**: Updates the global master rate template.

### 10.5 Authorization & X-WP-Nonce
To prevent Cross-Site Request Forgery (CSRF) and ensure tenant isolation:
1. **Nonce Verification**: Every request must include an `X-WP-Nonce` header generated via `wp_create_nonce('wp_rest')`.
2. **REST Authentication**: The API utilizes the built-in WordPress cookie authentication (`is_user_logged_in()`).
3. **Tenant Enforcement**: The backend controller explicitly retrieves the current user's ID via `get_current_user_id()` and injects it into all SQL `WHERE` clauses, preventing users from accessing projects belonging to other IDs even if the project UUID is known.

### 10.6 Async Storage Abstraction Layer
The frontend `storage.ts` utility implements an isomorphic interface:
- **`isWP()` Check**: Detects if the app is running within the WordPress environment (checks for `wpApiSettings`).
- **`wpFetch` Wrapper**: Standardizes error handling and nonce injection for all REST calls.
- **Fallback Logic**: If `isWP()` is false, the system transparently falls back to `localStorage` for zero-configuration local development.

---

## 11. WordPress Deployment Layer & Guest Passcode Gate

To protect beta deployments from unauthorized public access while allowing a sandbox "Guest" experience, PlanarMTO implements a server-side passcode gate.

### 11.1 Passcode Verification Pipeline
The gate is enforced within the `template_redirect` hook in `planar-mto.php` before any React assets are served:
1. **Unauthenticated Check**: If a visitor is not a logged-in WordPress user, the system checks for a valid `planarmto_guest_access` cookie.
2. **Passcode Challenge & WordPress Authentication**: If no cookie is present, the visitor is served the `planarmto_serve_passcode_form()` gate instead of the CAD application. The gate presents two clear entry paths:
   - **Direct WordPress Sign-In**: A prominent "Sign in with WordPress" action linking directly to `wp_login_url(home_url('/planarmto/'))`. Authenticating redirects users immediately back to the PlanarMTO frontend without ever exposing `/wp-admin/`, automatically enabling cloud MySQL project directory persistence and master-rate syncing (`currentUserId > 0`).
   - **Beta Passcode Entry**: Allows local guest access via `PLANARMTO_BETA_PASSCODE`. Submitting the code creates a 30-day `planarmto_guest_access` cookie for sandboxed local storage operation (`currentUserId = 0`).
3. **Instant Hydration**: Upon submitting the correct passcode (matching `PLANARMTO_BETA_PASSCODE`), the server instantly sets the root cookie and hydrates `$has_access = true`, allowing the app to render in the same request lifecycle.
4. **Guest Mode Indicator & One-Click Cloud Upgrade**: When running in guest mode (`currentUserId === 0`), `planar-mto.php` provides `loginUrl` inside `window.planarMTOConfig`. The client `HeaderBar` displays a compact **"Guest Mode • Sign In"** link badge so estimators can switch to their authenticated WordPress account in one click.

### 11.2 Cookie Persistence & Security
- **Cookie Name**: `planarmto_guest_access`
- **Scope**: Root path (`/`) to ensure access persists across all potential project endpoints.
- **Duration**: 7 days (default).
- **Verification**: The server verifies the presence of this cookie on every non-authenticated request to determine whether to serve the App or the Gate.

### 11.3 Cache-Bypass Architecture
Aggressive caching layers (SiteGround Optimizer, Nginx, Varnish) can often cache the passcode gate or redirect loops. To ensure the gate functions reliably:
- **`DONOTCACHEPAGE`**: The constant `define('DONOTCACHEPAGE', true)` is set globally within the plugin to signal to most WordPress caching plugins to skip the PlanarMTO endpoint.
- **`nocache_headers()`**: WordPress native `nocache_headers()` are issued to send standard HTTP headers (`Cache-Control: no-cache, must-revalidate, max-age=0`) to the browser and edge CDN layers.

### 11.4 Automated CI/CD Deployment & Cache Invalidation Pipeline
Production deployments are automated via GitHub Actions (`.github/workflows/deploy.yml`):
- **Staging to Main Promotion Trigger**: Pushing commits or merging pull requests from `staging` into `main` (or triggering manual `workflow_dispatch`) initiates the production deployment pipeline.
- **Concurrency Serialization**: Employs `group: deploy-planarmto-prod` with `cancel-in-progress: false` to ensure all production deployments queue and execute deterministically in sequential order without canceling ongoing transfers.
- **Verification & Build**: Executes clean dependency installation (`npm ci`), TypeScript type verification (`npm run lint`), and production compilation (`npm run build`).
- **Atomic Asset Synchronization**: Utilizes `rsync -avz --delete` over SSH port `18765` to atomically synchronize `planar-mto.php` and the compiled `dist/` bundle directly into the active WordPress plugin directory (`/wp-content/plugins/planar-mto/`) on SiteGround.
- **Automated Dynamic Cache Invalidation**: Following asset transfer, triggers SiteGround's server CLI (`site-tools-client domain update id=1 flush_cache=1`) over SSH to invalidate the SiteGround Dynamic Cache, guaranteeing immediate availability of the updated release without manual server administration.

---

## 8. Blueprint Underlay & Scale Calibration Pipeline

### 8.1 World Coordinate Bounding Box & Alignment
Blueprint underlays are anchored strictly to **CAD World Coordinates** (`worldX`, `worldY`, `feetPerPixel`) within the `FloorplanState.underlay` object. This ensures that the underlay remains stationary relative to the architectural geometry even when the canvas is panned or zoomed. 

To ensure seamless session restoration, the pipeline preserves:
- **`url`**: The absolute or relative source of the image.
- **`worldX`, `worldY`**: The top-left anchor point of the image in CAD feet.
- **`feetPerPixel`**: The native scale factor derived from calibration.
- **`opacity` & `isVisible`**: Rendering state properties.
- **`isLocked`**: Interaction state preventing accidental dragging.

### 8.2 Native Pixel Scale Calibration Pipeline
The calibration tool establishes a mapping $M: \text{pixel} \to \text{foot}$ by measuring a reference segment of known length $L_{\text{ref}}$.
- **Auto-Scaling Isolation**: Image auto-scaling logic is strictly isolated to initial file uploads. Post-calibration, the `feetPerPixel` property becomes the single source of truth, eliminating image inflation or misalignment during project reloads.
- **Free-Floating Selection**: By default, the tool allows 360° rotation for the reference line to accommodate skewed scans.
- **Shift-Key Ortho Lock**: Holding `Shift` constrains the calibration vector to the nearest 90° cardinal axis ($0^\circ, 90^\circ, 180^\circ, 270^\circ$).
- **Calibration Formula**:
  $$\text{scale} = \frac{L_{\text{ref}}}{\|P_2 - P_1\|_{\text{pixel}}}$$

### 8.3 Interaction & Hit-Testing
Rehydrated underlays maintain full interactivity.
- **Interactive Alignment**: Unlocked blueprints support real-time drag-and-move positioning on the canvas.
- **Center on Screen**: A dedicated action in the Inspector Panel calculates the viewport centroid and translates the underlay `worldX/worldY` to align the image center with the current view.
- **Hit-Testing**: Hit-testing is reconnected on project load, allowing for selection and transformation of the blueprint image until `isLocked` is enabled.

---

## 9. UI Architecture & Document Controls

### 9.1 Single-Source-of-Truth Top Header Bar
To streamline the user experience, all document-level controls are consolidated into the **Top Header Bar**:
- **Consolidated Control**: Global Settings, Master Rates, Printing, and Saving are managed exclusively from the header, removing duplicate action buttons from the MTO Matrix Panel.
- **Canvas Lifecycle Management**: Includes a dedicated **"+ New Project"** button that triggers a hard canvas reset and hydrates the new project with active **Master Rates**.

### 9.2 Blueprint Underlay Inspector (5-Control UI)
The underlay management interface is constrained to 5 primary functional controls to prevent configuration errors:
1. **Opacity Slider**: Granular Alpha blending.
2. **Visibility Toggle**: Instant layer suppression.
3. **Lock Toggle**: Prevents spatial transformation.
4. **Re-Calibrate Scale**: Re-triggers the 2-point calibration tool.
5. **Remove Image**: Purges the underlay from state.

### 9.3 Canvas Context Menu & Clipboard UI
A dedicated context menu provides rapid access to clipboard operations:
- **Floating Menu**: Dark-themed overlay triggered on `contextmenu` events within the `CadCanvas` viewport.
- **Selection Awareness**: Menu options (Cut, Copy, Duplicate, Delete) are dynamically enabled/disabled based on the current selection state.
- **Global Shortcut Sync**: Context menu actions dispatch the same internal commands as keyboard shortcuts (`Ctrl+X/C/V/D/Delete`), ensuring consistent application state logic.
- **Initialization Order**: Helper callbacks in `App.tsx` are ordered to prevent hoisting exceptions during keyboard and context menu event listener mounting.


## PDF blueprint import — Increment A (v2.15.1 production accepted)

The import adapter (`src/utils/pdfUnderlayImporter.ts`) lazy-loads a bundled PDF.js worker and renders only the chosen sheet at full resolution. Thumbnail batches contain at most 12 pages. Targets are 3,400/5,000/6,000 px with a 24-million-pixel raster cap, 80 MiB input cap and adaptive compression/downsampling to an 850,000-character data URI budget. At Increment A, the serialized project cap was 2,000,000 characters; the current staging cap is 4,000,000; browser quota preflight is not a persistence guarantee. New PDF underlays use canonical `src` and retain filename/page/raster dimensions; legacy URL fallback remains supported. New imports start at 50% opacity, and existing saved values are preserved. Existing world-coordinate calibration and MTO formulas are unchanged. Authenticated WordPress writes require server acknowledgement; guest/local saves surface quota errors. This Increment A description is historical; B and C.1A now supply independent workspace states and schema v3 on staging, while consolidation remains pending. Isolated WordPress/MariaDB integration passed in GitHub Actions run 45398914590 at ce10256, including authenticated REST round trip, guest isolation, forced database write failure and PDF worker JavaScript MIME and byte equality. Eight persistence regression tests also passed. This establishes isolated server-side persistence and HTTP asset delivery, not actual browser worker execution on SiteGround. SiteGround browser import and authenticated save/reload remain mandatory smoke tests following separately authorized production deployment.

Staging integration at 7ab225a was validated by post-merge CI run 45400095850. Owner authorized v2.15.0 production promotion on 2026-11-24. Production v2.15.0 merged at 6aa3734; live PDF import failed with a missing worker Content-Type response header. The v2.15.1 release retains PDF.js module semantics and changes only the emitted worker asset extension to .js. All new import requests clear earlier errors/notices and invalidate superseded asynchronous callbacks. Hotfix CI 45402796354, staging CI 45410797506 and production PR CI 45428422202 passed. PR #4 merged to main at 25cf167. Owner confirmed seven local and nine live production tests passed on 2026-11-24, including single/multi-page PDF execution, error clearance, calibration/MTO, authenticated and guest persistence, and existing project compatibility. The independent deployment workflow result and direct corrected-worker HTTP GET headers were not captured; live functional acceptance is owner-reported. Increment A is functionally complete. Increment B and C.1A are complete on staging; subsequent C increments remain pending.

## Evidence-driven interaction validation — governing standard

For all subsequent increments, browser interaction correctness is a distinct validation layer alongside mathematical, topology, persistence and server integration contracts. Follow the evidence-driven debugging and browser regression protocol in DEVELOPER.md. Reproduce defects, inspect actual traces/screenshots/state, identify evidence-supported causes, make bounded corrections, preserve regression assertions and verify exact-commit results before claiming resolution. Never substitute speculative edits or weakened assertions for demonstrated correctness. Use synthetic fixtures and isolated browser contexts; protect real project records.

C.1B-R3.8 established a verified feature baseline at f5d8bef (CI #78, run 45515709731, 9/9 Chromium tests and all existing validation stages passed). A delayed viewport auto-fit displaced an in-progress polygon's displayed starting vertex; removing the delay resolved the original unchanged closure test. This baseline does not establish full R3.8 coverage, staging integration, production acceptance or release authorization. Owner visual acceptance remains mandatory for interactive changes.

### C.1B roof engine — owner accepted and staging integrated

The roof engine on draft PR #10 uses canonical projected polygon geometry, optional pitch/direction/elevation, classified single physical edges, explicit opening deductions and separate soffit/insulation quantities. Rectangular generators are deterministic and preview-only until atomic apply; general irregular automatic skeleton generation is deferred. The shared precision command preserves anchor/quadrant and replaces the most recent eligible history transaction; unsafe connected edits are refused. Specialist quantities remain raw, without consolidated rates or reports. R4 derives disjoint horizontal soffit strips and explicitly confirmed horizontal/sloped insulation footprints from reconciled rectangular source boundaries, with bounded thermal exclusions. Pending strips persist without measured quantity; source references and reconstructed geometry are validated on mutation/import/history restore. Derived groups are revised atomically; invalid dependency changes are refused. Roof-only selection and confirmed deletion use a dependency closure that preserves unrelated geometry and other workspaces. Additive v3 metadata separates roof group IDs, derivation group IDs and quantity IDs; legacy groups are not inferred. Nonfoam CF is informational only. Owner reported all ten R4-L01–L10 local acceptance checks passed on candidate `fb60747f83183016694f4c54ac2dbc609087f5e5` (2026-11-24 Toronto local date); zero failures or deferred checks reported. A07 and A08 remediation accepted. [CI #129](https://github.com/homeextent/planarmto/actions/runs/45542671356), job 138964708488, passed 127/127 tests (87 engine/contract, 40 Chromium) and all validation stages on that exact commit. Owner authorized documentation-only closeout, staging integration and post-merge CI, subject to final exact-head CI and applicable protections. Production main/v2.15.1 remains separately gated. No application changes after owner-tested source are authorized. See docs/c1b-r4-specialist-usability.md. Staging integration completed; see ROADMAP.md for final evidence.

## C.1S-B1 R4-I3.1 C2A production-code integration (historical checkpoint)

The owner technically accepted C2A-P-R1 and F01 at application checkpoint `8e3a51a0a369b4d7392a2a492bc7d877be68bd7c`. Polygon Roof Preview admits and detaches an immutable snapshot of the closed draft, including any exact confirmed segment or closing dimensions. The snapshot is transient and stays outside saved entities, serialized history and exports. Pointer-only inputs keep world-only generation. Confirmed dimensions dispatch to bounded exact reconstruction and generation. Invalid evidence, a mismatch with the traced ring, or verification failure rejects Preview without falling back to pointer-only generation.

Independent backward replay verifies dimensional support identities and event ordering while sharing the arithmetic and entry grammar. Existing geometric and topology checks still apply. The engine uses private runtime issuance of verified geometry and associates dimensional results with independently reconstructed support correspondence. Preview freshness checks project and workspace identity, entity state, calibration, revision, pitch, ring and exact evidence. The existing App Apply path consumes fresh verified geometry through the existing atomic transaction, with its established Undo/Redo and persistence behaviour.

The existing adapter and authoritative Roof ledger remain the measurement path. Schema v3, Floor functionality and Foundation R5.12 remain protected. F01 removed experimental arithmetic counters and observation state. Arithmetic operations, 32,768-bit bounds, pre-allocation guards and controlled rejection semantics were preserved.

The pointer-only symmetric L retains the near-distinct event rejection. OBS-20C is open and deferred. C2B remains deferred unless demonstrated practical need warrants it. I4 and P1B are deferred, and prior mathematical qualification remains closed. At the C2A-P checkpoint, coordinated V practical contractor acceptance and isolated WordPress integration were outstanding. Technical acceptance applied to that local candidate. The subsequent coordinated Roof integration passed staging qualification. Production promotion remains separately gated. [Subsequent OST-A acceptance](docs/coding-agent-transition.md#ost-a-acceptance-evidence).

## Roof construction specifications and dependent surfaces

R1–R3 and R3-F01 are owner accepted at the local Roof interface checkpoint. Rectangular and polygon assembly workflows share a pitch control. Roof quantity scopes project the complete authoritative ledger using explicit selection and recorded relationships. Shared physical construction is counted once when the scope contains its source planes. A directly selected physical edge shows its own quantity. Opening deduction rows remain aggregated at the parent-plane level.

Bulk perimeter controls display committed or mixed assignments for the current edge classification. Proposed updates and explicit exclusions on other classified edges are reviewed before Apply. R3-F01 reconciles affected derived soffit groups through recorded edge IDs. A mixed-applicability proposal requests corner confirmation when applicable. Apply validates the complete reviewed candidate and records the edge and surface updates in one undoable transaction.

Physical overhang depths govern soffit geometry. Finished soffit applicability governs included and pending finished quantities. The technically accepted local DER-B checkpoint stores optional physical depths in canonical feet on classified exterior edges. Explicit zero is a specified dimension. Missing entries leave the specification incomplete. All-excluded finished soffit retains the physical depths without creating finished surfaces. Subsequent inclusion after complete exclusion requires a fresh reviewed soffit Apply to create finished quantities.

Automatic horizontal soffit supports V1 rectangular records and V2 segment-associated records for supported generated orthogonal Roof assemblies. The orthogonal source requires a complete classified exterior loop and verified source-plane coverage. Deterministic strips partition the inset ring, with applicable mixed corner allocation reviewed before Apply. DER-B-F01 independently validates complete physical specifications at committed edit and persistence boundaries, including physical-only records. Unsupported geometry requires deliberate resolution or manual drafting.

Automatic thermal derivation supports V1 rectangles and V2 supported irregular orthogonal Roof assemblies. Both use independent uniform and individual thermal insets, including explicit zero, regardless of finished soffit applicability. Complete eligible physical depths may initialize an untouched draft or be copied deliberately for review. Incomplete physical dimensions remain unspecified. Confirmed thermal boundaries, geometry, material and quantities are preserved when soffit applicability or physical depth changes.

Rectangular thermal exclusions must lie within the actual confirmed footprint. Roof openings remain separate. Horizontal insulation measures the net projected footprint. Sloped insulation clips that footprint to source Roof planes and uses their actual pitches. The Roof ledger supplies authoritative quantities. DER-C-F01 retains boolean corner confirmation for V1 rectangular records and V2 soffit. V2 irregular insulation uses independent thermal boundary confirmation. [DER-C technical acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v8-der-c-technical-acceptance) · [Derivation roadmap](ROADMAP.md#subsequent-roof-and-tracking-work)

The technically accepted local DER-D inspector presents applicable construction sections in inches or millimetres and thermal exclusion geometry in feet or metres. Canonical feet and unedited precision are preserved. Blank, invalid and explicit zero remain distinct, and Roof unit preference changes add no history entry. Manual insulation thickness requires explicit confirmation.

The DER-D contract established an eligible untouched `16 / 12` canonical-foot soffit draft where finished soffit was explicitly included. DER-F extends initialization to eligible reviewable residential proposals. Committed values and partial records, deliberate overrides, cleared fields and zero retain precedence. Roof perimeter construction governs fascia, eavestrough and finished soffit run applicability. Soffit and Thermal insulation retain independent construction specifications and reviewed Apply transactions. The cards distinguish committed specifications, incomplete physical overhangs and pending drafts, with review and validation feedback kept visible. [DER-D technical acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v9-der-d-technical-acceptance)

### DER-E practical acceptance and refinement boundaries

The owner accepted principal DER-E construction functionality, with coordinated milestone closeout pending. Physical overhang, finished soffit applicability and thermal specifications stay independent. Complete committed physical depths may initialize an eligible untouched thermal draft. Confirmed thermal specifications change only through deliberate reviewed actions. Retain canonical feet, exact drafting, OST, the Roof solver and independent verifier, authoritative ledger, normalization, V1 and V2 compatibility, schema v3, workspace isolation, history and save/reopen behavior.

The DER-E product direction called for contextual perimeter assignment, graphical identification of the edges behind individual inputs, disclosure navigation during incomplete input, coordinated perimeter and Soffit construction, and eligible default exclusions with exception protection. Selected assignment targets must preserve the full transaction and validation context. DER-F completed the approved Roof refinements under separate technical and implementation authorization. Preserve Floor, frozen Foundation R5.12, PDF import and calibration, supplier synchronization, rates and historical labour data, authentication and production infrastructure. [Owner acceptance and observations](docs/c1s-b1-roof-interface-evidence.md#development-v9-der-e-practical-acceptance)

### Accepted DER-F Roof construction methodology

Trace the rectangular or supported irregular perimeter, specify pitch and review geometry Preview and Apply. Successful geometry Apply commits geometry only, selects the committed structural assembly and activates Construction with the applicable perimeter and Soffit controls. Review eligible residential defaults, specify exceptions, then Preview and Apply coordinated construction. Specify thermal insulation independently. Existing or otherwise ineligible construction retains the reviewed sequential route.

Eligible untouched conventional generated hip assemblies propose included exterior-eave fascia, eavestrough and finished soffit, an eligible editable 16-inch overhang and exclusions on eligible interior hips, ridges and valleys. The physical dimension is `16 / 12` canonical feet (406.4 mm). Eligibility is evaluated by system against supported classified geometry. Confirmed applicability, physical depths, derived construction, deliberate exceptions, explicit zero, incomplete drafts and deliberately unspecified choices retain precedence. Reviewed Apply commits through the complete workspace transaction and preserves unrelated assemblies and workspaces.

Ordinary Soffit follows effective finished soffit inclusion. **Enclosed / Finished soffit**, **Open eaves / No finished soffit** and **Unspecified** map to the existing included, excluded and unspecified applicability values. Open eaves and unspecified finish retain deliberate access to the same editor through **Advanced physical overhang**. Confirmed excluded finish creates no finished soffit quantity. Fascia, eavestrough and thermal construction remain independent. Confirmed thermal specifications survive physical depth and finished soffit changes. Schema remains v3.

Assembly selection supports successful generation Apply, ordinary canvas bounding-box selection and the existing **Select entire roof assembly** action. Construction scope resolves persistent structural members and verified associated derived soffit, thermal and opening records. Partial selections retain conservative assignment limits and unrelated or unowned geometry prevents ambiguous bulk scope. Actual canvas selection and deletion behavior retain their own contracts. Individual edge identification is transient, and incomplete draft feedback supports disclosure navigation without relaxing stale-preview or reviewed Apply safeguards. [Accepted decisions and practical evidence](docs/c1s-b1-roof-interface-evidence.md#development-v10-der-f-final-acceptance)

### Accepted Roof and Floor working context through Undo and Redo

After successful restoration, reconcile the current selection against persistent identities in the active workspace. Retain valid individual selections and valid complete multi-entity selections. Clear invalid and partially invalid selections in full. An existing complete Roof assembly must still represent the same applicable structural plane membership. Roof retains its active inspector view and resolves construction controls and quantities from restored committed records. Floor property controls continue to read restored values. Foundation R5.12 retains selection clearing.

The shared restoration path keeps the existing authoritative snapshot, history and Redo stacks, transaction cardinality, workspace isolation, schema v3 and save/recovery contract. Selection state stays transient and historical selections are never replayed. A transient history revision resets affected source-dependent editors and previews, so a Roof disclosure can return to its initial state and an obsolete review requires fresh Preview. [UX-HIST-01 technical and practical acceptance](docs/c1s-b1-roof-interface-evidence.md#development-v11-ux-hist-01-final-acceptance)

---

## C.1E Authoritative Floor Measurement Ledger & Modular Workspace Architecture (`FLR-01`–`FLR-07C`) — Protected Staging Baseline

Stage `C.1E` is integrated on `staging` via PR #18 (`OST-B`), PR #19 (`C.1S-B2`), and [PR #20](https://github.com/homeextent/planarmto/pull/20) (`3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`; tree `b5acd63dbbfb41db9c8653f23b45bfa6fe3267ec`; CI #226 `46797669242` & CI #227 `46798601671`, 532 Node + 170 Chromium = 702/702 + isolated WordPress integration) and is designated a **protected accepted staging baseline** alongside **Foundation `R5.12` (frozen)** and **Roof `C.1S-B1` (protected)**. It establishes the authoritative, full-precision physical Floor measurement ledger across **23 implemented numbered `FMTO-R1` families** (`01`–`23`, preserving historical 22-family traceability; see [FMTO-R1](docs/floor-material-takeoff-requirements.md)) in canonical feet (`EA`, `LF`, `SF`, plus explicitly tagged non-additive informational `BF` for spray foam), strictly separated from legacy financial rates, waste factors, and `src/engine/estimator.ts` (which remain protected until `C.2`).

### Modular Floor Measurement Engine (`src/engine/measurements/floor/`)
- **`measureFloor.ts`**: Orchestrator computing connected-component closed exterior shells (`floorShell.ts`), invoking all domain engines, enforcing deterministic `FAMILY_ORDER` rollup grouping (keyed strictly by product/sizing rule), and providing `filterFloorMeasurementResult()` for `Entire Level`, `Assembly`, and live `Selection` scoping (with automatic corner-node stud, room-facing drywall, wall-hosted opening, and point-in-polygon room/shell fixture attribution).
- **`platformMeasurements.ts`** (Families `01`, `02`, `11`): Bounded short-span platform convention (not an engineered framing layout) emitting bounded joist piece counts (`floor.platform.joists.count`, `EA`, snapped to 2-ft commercial stock lengths with stock-length specs), net joist linear footage (`floor.platform.joists.lf`, `LF`), subfloor `SF`, rim board `LF`, elevated floor cavity insulation (`SF` + explicitly non-additive informational `BF`), and explicit `Foundation R5.12` exclusion for Slab-on-Grade.
- **`wallMeasurements.ts`** (Families `03`, `04`, `06`–`10`, `12`): True physical face separation (mitered exterior face length for sheathing/WRB/cladding, T-junction-deducted clear framing length for primary measured plates `LF` and primary measured studs `EA` plus cavity insulation `SF` / non-additive spray foam `BF`, shared `computeRoomNetInteriorWallFaces()` for per-room drywall face precedence with zero double-counting), commercial precut/stock stud length resolution (`4.5"` plate deduction), and node-aware corner/junction studs.
- **`roomFinishMeasurements.ts`** (Families `13`–`16`): Ceiling drywall (`CEILING_MULTIPLIERS`), primary measured opt-in board-tied resilient channel (`LF`, `16" O.C.` for `1/2"`, `24" O.C.` for `5/8"` Type X), net wall & ceiling paintable `SF` (1:1 with drywall), net finish flooring `SF`, and net baseboard `LF` deducting floor-level openings (with miter-spike protection via `computeSafeMiterOffset` in `cadMath.ts`).
- **`openingMeasurements.ts`** (Families `05` headers, `16` casing, `17_windows`, `18_doors_cased_openings`, `19_exterior_opening_trim`): Ply-multiplied structural headers (`FloorOpeningHeaderSpec`, `3"` dual jack-stud bearing, strictly exterior/load-bearing/garage-separation walls), window schedule (`17_windows`, `EA` + exact physical `SF`, zero `6.0 SF` billing floor), door/cased-opening schedule (`18_doors_cased_openings`, `EA`) with deterministic North American `LH`/`RH` + `Inswing`/`Outswing` handing (`resolveDoorHanding`) and functional hardware sets, interior door/window casing `LF`, and exterior-only opening trim (`19_exterior_opening_trim`, `LF`).
- **`fixtureMeasurements.ts`** (Families `05` beams/columns, `20_stairs_railings`, `21_electrical_lighting`, `22_plumbing_fixtures`, `23_hvac_mechanical`): Support columns (`EA` with height in spec), ply-multiplied structural beams (`3-Ply 2x10/2x12 SPF`, `2-Ply/3-Ply LVL`, `W8 Steel`, `Glulam`), true-scale stair flights (`EA`; guard/handrail `LF` deferred), 16 Electrical & Lighting devices across 4 unit-safe sub-categories, 5 Plumbing fixtures, and 10 `HVAC & Mechanical` units (`23_hvac_mechanical`, `EA`) with point-in-polygon room/shell attribution (`<= 0.75'` interior wall and `<= 1.0'` exterior wall fallbacks).
- **`floorCategoryRegistry.ts`**: Declarative two-level Master Trade (`FLOOR_MASTER_TRADES`, 9 color-coded trades) → Category (`FLOOR_CATEGORY_REGISTRY`) registry with unit-safe subtotal aggregation (`aggregateCategorySubtotals`).

### Modular Floor Inspector & Additive Schema `v3` Contract
- **Modular Cards (`src/components/floor/`):** `FloorAssembliesOverviewCard`, `FloorPlatformCard`, `FloorWallCard` (split Exterior vs. Interior), `FloorRoomCard` (Multi-Room Target Switcher + 18-preset Room Name dropdown + `Match Walls` ceiling sync), `FloorOpeningCard` (context-aware Header/Lintel & Exterior Trim + `Flip Swing`/`Flip Hinge` + live Handing pill), `FloorFixtureCard`, and `FloorQuantitiesPanel` (two-level Master Trade accordions). All Construction cards default to collapsed with 1-line `<summary>` headers.
- **Additive Schema `v3` Fields (`src/types.ts`):** All `C.1E` fields (`CadWall.studLengthOverride`, `CadWall.insulationDepthInches`, `RoomPolygon.ceilingHeightMode`, `RoomPolygon.includeResilientChannel`, `RoomPolygon.floorInsulationDepthInches`, `Aperture.headerSpec`, `CadStamp.columnSpec`, `CadStamp.columnHeight`, `CadStamp.beamSpec`, `CadStamp.stairTreadRunInches`, `FloorplanState.floorPlatformAssemblies`) are strictly optional and additive; `src/engine/projectDocument.ts`, `src/engine/estimator.ts`, Foundation `R5.12`, and Roof `C.1S-B1` remain protected baselines.

---

## UTM-R1 Unified Tape Measure & Non-Blocking Underlay Calibration

Integrated on `staging` via [PR #21](https://github.com/homeextent/planarmto/pull/21) (`ab5cacd960d5c2efb08f6d14e062a0dd1c487ef3`; pre-merge [CI #46914852485](https://github.com/homeextent/planarmto/actions/runs/46914852485) & post-merge [CI #46939133597](https://github.com/homeextent/planarmto/actions/runs/46939133597)).

- **Unified Utility & State Machine (`src/engine/tapeMeasure.ts`, `src/components/CadCanvas.tsx`):** One contractor-facing **`Tape Measure`** utility (`M` shortcut) across Floor, Roof, and Foundation with an explicit 3-state lifecycle (`idle` → `measuring` → `measured`), live dashed preview, start/end markers, high-contrast midpoint label (`1/16"` imperial fractions with carry; `0.001 m` metric; diagonal `ΔX`/`ΔY`), repeated measurement on Click 3, and 2-stage `Escape`. Preserves full canonical feet precision, active construction draft guards, existing selection, and read-only cross-workspace snapping (Floor/Roof OST + `Hold S`, read-only Foundation snap anchors without OST-C). Measuring causes zero geometry, history, construction, or quantity mutations.
- **Explicit Underlay Calibration Review (`UTM-D02`–`UTM-D04`):** Replaces legacy blocking `window.prompt()` calibration with a deliberate **`Underlay Reference (Unsnapped)`** acquisition mode and non-blocking **Underlay Scale Calibration Review** reusing `parseDimension`. Rejects missing/unavailable underlays, geometry/grid-snapped reference points, degenerate segments, invalid inputs, and stale reviews whose workspace/underlay/transform/scale context changed. Displays the governing non-rescaling notice when committed geometry exists, updates only the active workspace underlay via existing history/Undo/Redo, preserves `pdfSource` provenance and Roof I3 calibration freshness, and exposes a transient `CalibrationReviewProposal` (`source: 'manual_measurement' | 'preset_verification'`) ready for future Issue #14 integration with zero Schema `v3` changes.
