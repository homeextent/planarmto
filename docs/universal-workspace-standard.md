# PlanarMTO — Universal Workspace Design & Interaction Standard

**Standard:** UWS-R1

**Authority:** Owner-approved governing product requirements

**Scope:** Current and future PlanarMTO measurement workspaces and shared project infrastructure

## 1. Purpose and authority

The Universal Workspace Design & Interaction Standard establishes applicable common product requirements for Foundation, Roof, Floor, Site and future typed estimating workspaces.

It supplements the governing product design philosophy, architecture and measurement integrity requirements established in SYSTEM_BIBLE.md.

The governing product philosophy is:

**Trace once. Build in construction layers. Automate relationships. Specify exceptions. Quantify continuously.**

The standard shall:

- Preserve established contractor-facing design and interaction conventions.
- Carry accepted drafting and construction methodologies into subsequent workspace development.
- Distinguish universal requirements from specialist workspace capabilities.
- Identify implementation, adoption, acceptance and authorization status independently.
- Protect previously accepted workspace baselines.
- Prevent unnecessary architectural duplication and redevelopment.

A universal requirement does not independently authorize implementation.

Consistent contractor-facing functionality does not require identical internal implementations, identical geometric representations or a universal persisted construction assembly model.

Existing accepted measurement engines retain their respective authority.

## 2. Applicability and adoption

Every applicable workspace development specification shall reconcile its proposed functionality against this standard.

Classify each requirement as appropriate:

- Accepted: supported by an accepted implementation or governing evidence.
- Partial: some applicable functionality exists, but complete adoption has not been established.
- Pending reconciliation: implementation status requires targeted confirmation.
- Deferred: recorded future development without current implementation authorization.
- Not applicable: the requirement does not apply to the relevant workspace or specialist operation.

Distinguish adoption status from implementation authority.

A deferred, partial or unreconciled requirement does not constitute a defect in an accepted protected workspace.

Do not require retrospective adoption merely because a requirement becomes universal.

## 3. UWS-PRJ — Universal Project Setup, Drawing Import and Calibration

### UWS-PRJ-01 — Single-package drawing import

Support the intended future contractor workflow of uploading a multi-page architectural drawing package once.

### UWS-PRJ-02 — Page identification

Provide individual PDF page thumbnails and sufficient identification to support deliberate drawing assignments.

### UWS-PRJ-03 — Typed workspace assignment

Support direct drawing-page assignment to existing or newly created typed workspaces, including Foundation, Main Floor, Second Floor, Roof and Site.

### UWS-PRJ-04 — Multiple assignments

Permit the same source PDF page to be assigned to multiple workspaces where appropriate.

### UWS-PRJ-05 — Independent calibration

Preserve independent drawing assignment and workspace calibration. Do not apply one calibration indiscriminately across a drawing package.

### UWS-PRJ-06 — Architectural scale presets

Support applicable imperial and metric architectural scales, including conventional imperial drawing scales and metric scale ratios.

### UWS-PRJ-07 — Custom and manual calibration

Support custom scales and preserve manual two-point calibration via the Unified Tape Measure (`UTM-R1`).

When Tape Measure is entered through an explicit scale-verification or calibration trigger (`Verify`, `Verify Scale`, `Re-Calibrate Scale`, or `Acquire Underlay Reference Points`, where unsnapped Underlay Reference mode is active), completing Point 2 automatically opens the Underlay Scale Calibration Review dialog for explicit known-distance confirmation; normal Tape Measure (`M`) remains non-blocking, and the `Calibrate Underlay…` HUD action remains available to re-open review after cancellation.

### UWS-PRJ-08 — Verified measurement authority

Treat architectural scale presets as proposed calibration, not proof of drawing accuracy.

Require confirmation against a known dimension or scale bar before treating a proposed scale as verified.

Do not infer authoritative scale from thumbnail pixels.

### UWS-PRJ-09 — Drawing provenance

Preserve source drawing identity, PDF page identity, original page dimensions, page rotation, applicable raster transformations and independent workspace calibration.

### UWS-PRJ-10 — Drawing variability

Account for scanned, resized, downsampled, mixed-scale and not-to-scale drawings.

Unresolved or unsupported calibration conditions must remain explicit.

### UWS-PRJ-11 — Existing drawing protection

Protect existing drawings, established calibration and measured geometry against unintended replacement.

Require explicit review and confirmation of consequential drawing replacement.

Newly imported blueprint underlays (multi-page PDF batch import, single-page PDF import, and image upload) default to locked (`isLocked: true`) to prevent accidental repositioning with `Select & Move` during tracing or editing, while preserving an explicit Unlock toggle in Blueprint Options / Underlay Inspector for intentional repositioning.

### UWS-PRJ-12 — Persistence and resource safeguards

Preserve existing storage budgets, cancellation, save/reopen and recovery safeguards.

### UWS-PRJ-13 — Batch import integrity

Provide explicit assignment results and feedback for unsuccessful or incomplete batch import operations.

Do not permit silent partial changes or unreviewed replacement of calibrated geometry.

### UWS-PRJ-14 — Existing capability preservation

Preserve accepted PDF import and calibration functionality throughout future development.

### UWS-PRJ-15 — Vertical row-per-sheet import & Exterior Elevation site photo underlays *(Integrated — `IMPORT-UX-R1` [PR #59] & `ELEV-PHOTO-R1` [PR #60, PR #61])*

Multi-sheet drawing import presents each sheet or photo as a self-contained vertical row (clickable zoom thumbnail, concise `Assign workspace` defaulting to `Skip`, and sheet-appropriate calibration/deskew controls) while preventing duplicate workspace assignments and preserving existing `UWS-PRJ-08` / `UWS-PRJ-11` safeguards.

Site photo underlay ingestion (`JPG`, `PNG`, `WebP`) and 4-point projective perspective rectification are restricted to **Exterior Elevation (`elevation`)** workspaces. Perspective rectification requires contractor-confirmed reference rectangle **Width x Height** to guarantee isotropic X/Y scaling across the full surrounding facade, persists only the final budget-fitted underlay within existing `850,000`-char / `4,000,000`-char storage limits, starts as `preset_unverified` (or `uncalibrated` when deskew is skipped) requiring `UWS-PRJ-08` `UTM-R1` Tape Measure verification before authoritative totals are eligible, and surfaces explicit single-plane photo provenance disclosures in the Elevation Inspector and `C.2` Takeoff Reports. [Specification](elev-photo-r1-specification.md)

### Governing adoption disposition

Existing PDF import, thumbnail selection, independent workspace calibration and manual calibration remain protected.

Multi-page workspace assignment and architectural scale presets ([GitHub Issue #14](https://github.com/homeextent/planarmto/issues/14)) are **integrated** on `staging` and production `v2.18.0` via `PDF-ASSIGN-R1` ([PR #23](https://github.com/homeextent/planarmto/pull/23)), refined by `UX-POLISH-R1` ([PR #37](https://github.com/homeextent/planarmto/pull/37)), `IMPORT-UX-R1` ([PR #59](https://github.com/homeextent/planarmto/pull/59)), and `ELEV-PHOTO-R1` ([PR #60](https://github.com/homeextent/planarmto/pull/60)–[PR #61](https://github.com/homeextent/planarmto/pull/61)).

Increment D (drawing library and revisions) remains planned future work.

No unapproved implementation, dependency change, schema modification or release is authorized by UWS-R1.

## 4. UWS-GUI — Common graphical interface

### UWS-GUI-01 — Workspace organization

Use applicable Construction, Geometry and Quantities organization, with clear distinctions between geometry creation, construction specification and quantity review.

### UWS-GUI-02 — Construction component accents

Use consistent colour-coded graphical accents to identify construction components and related controls.

### UWS-GUI-03 — Construction cards

Use consistent bordered, collapsible construction cards for applicable construction systems.

### UWS-GUI-04 — Applicability

Display committed construction applicability clearly, distinguishing included, excluded, pending and unresolved conditions where applicable.

### UWS-GUI-05 — Collapsed summaries

Present relevant committed material, dimension and construction specification summaries within collapsed controls.

### UWS-GUI-06 — Visual hierarchy

Maintain consistent spacing, typography, graphical hierarchy and control organization across applicable workspace interfaces.

### UWS-GUI-07 — Contextual selection

Present construction controls relevant to the selected geometry or verified construction scope.

Do not infer ownership or construction relationships solely from geometric coincidence.

### UWS-GUI-08 — Progressive disclosure

Prioritize standard contractor inputs and retain discoverable advanced controls for exceptional conditions.

### UWS-GUI-09 — Graphical geometry identification

Graphically identify corresponding canvas geometry when reviewing applicable construction components, individual edges or dependent systems.

### UWS-GUI-10 — Committed versus pending state

Distinguish committed specifications and quantities from uncommitted drafts and proposals.

### UWS-GUI-11 — Nonblocking navigation

Permit appropriate inspector and disclosure navigation during incomplete construction specification entry.

Incomplete inputs shall prevent invalid commitment, not unnecessarily trap the contractor within a control.

### UWS-GUI-12 — Validation feedback

Present appropriate validation, unresolved construction conditions and outstanding required specifications.

### UWS-GUI-13 — Creation and editing consistency

Use consistent applicable controls for creation and subsequent modification of the same construction component.

Preserve the established lifecycle:

Trace → Specify → Preview → Apply → Select → Modify.

Retain simpler validated direct editing where appropriate to the underlying operation.

### UWS-GUI-14 — Platform-wide Floor workspace styling baseline

The accepted Floor workspace (`Toolbar.tsx` and `FloorInspector.tsx`) is the controlling visual and interaction styling baseline for all PlanarMTO workspaces—adopted across Exterior Elevation (`ELEV-R1-A` / `ELEV-UI-01`, [PR #33](https://github.com/homeextent/planarmto/pull/33)–[PR #35](https://github.com/homeextent/planarmto/pull/35)), Foundation Option B (Stage 2, [PR #67](https://github.com/homeextent/planarmto/pull/67)–[PR #68](https://github.com/homeextent/planarmto/pull/68)), Roof (Stage 3, [PR #69](https://github.com/homeextent/planarmto/pull/69)), and Site `C.1D` (`SITE-C1D-A/B`, [PR #75](https://github.com/homeextent/planarmto/pull/75)–[PR #76](https://github.com/homeextent/planarmto/pull/76)).

New workspaces shall adopt the established Floor visual conventions:

- **Left tool palette (`w-64`):** Sticky uppercase palette header, colour-coded collapsible tool groups with `border-l-4` trade accents, `bg-sky-600` / `ring-1 ring-sky-400` active tool highlighting, monospace `<kbd>` shortcut badges, and dark inset contextual Tool Options panels where applicable.
- **Docked right inspector (`w-80`):** Uppercase sky-accented workspace header, 3-column `Construction | Geometry | Quantities` segmented tablist, bordered collapsible `<details>` cards (`rounded-xl border-slate-700 border-l-4`) collapsed by default with committed-specification summaries, and expandable categorized `Quantities` views.
- **Contractor-oriented copy:** Present clear construction terminology without exposing inactive placeholder tools or internal development milestone identifiers as permanent UI copy.

Existing protected workspace baselines (Floor `C.1E`, Roof `C.1S-B1` + Stage 3 / Option B, Foundation Option B, and Exterior Elevation) shall not be restyled without separate explicit authorization.

### UWS-GUI-15 — Universal Left Canvas Tool Palette Standard

Every current and future PlanarMTO canvas workspace (Floor, Exterior Elevation, Roof, Foundation, and future typed workspaces such as Site) shall maintain a symmetric left canvas tool palette governed by the shared styling tokens in `src/components/paletteStyles.ts`:

- **Fixed `w-64` shell & sticky header:** Docked `<aside>` (`w-64 shrink-0 bg-slate-900 border-r border-slate-800`) with an explicit `aria-label` and a sticky top header (`bg-slate-950/60 border-b border-slate-800`) displaying the uppercase `<Workspace> Tool Palette` title (`CAD Tool Palette`, `Elevation Tool Palette`, `Roof Tool Palette`, `Foundation Tool Palette`).
- **`DRAFTING & GEOMETRY` always first:** Group 1 is always `DRAFTING & GEOMETRY` with the sky accent (`border-l-sky-400 bg-sky-950/35 text-sky-200`), expanded by default.
- **Canonical internal ordering within `DRAFTING & GEOMETRY`:**
  1. Primary geometry / creation tools at top (e.g., Floor walls/rooms/polygon; Elevation surface rect/polygon/divide; Roof assembly & rect/polygon planes; Foundation rect/polygon perimeter & wall).
  2. Inline contextual `Tool Options` dark inset panel immediately below primary tools when the active tool exposes pre-draft options.
  3. Hairline divider (`border-t border-slate-800/80 my-1`).
  4. Standard utility tools in consistent order: `Select` / `Select & Move`, `Tape Measure` (universal `[M]` badge), and `Text Label / Note`.
- **Colour-coded collapsible domain / component & specialist groups:** Secondary workspace component tools (e.g., `APERTURES & DOORS`, `OPENINGS & LINEAR`, `ROOF COMPONENTS`, `FOUNDATION COMPONENTS`) and specialist/advanced drawing tools (`SPECIALIST DRAWING TOOLS`) follow below `DRAFTING & GEOMETRY` as collapsible `<div data-palette-group="...">` sections with `aria-expanded` header buttons, `border-l-4` semantic trade accents, and `ChevronRight` / `ChevronDown` indicators. High-volume, component, and specialist groups default to collapsed; if a collapsed group contains the active tool (such as Roof `Edit vertex`), its header surfaces an explicit active-tool indicator.
- **Consistent tool button anatomy & honest shortcuts:** Full-width `px-3 py-2 rounded-lg text-xs` rows with `w-4 h-4` semantic Lucide icons, truncated contractor-oriented labels, `aria-label`, `aria-pressed`, active `bg-sky-600 ring-1 ring-sky-400` highlighting, explicit disabled styling when a construction draft blocks drawing, and monospace `<kbd>` badges rendered only for shortcuts actually bound in the active workspace.
- **Pure presentation boundary:** Left palette styling and grouping changes shall never alter underlying tool IDs, drafting lifecycles, measurement authority, persistence, or right-inspector contracts.

### UWS-ANN-01 — Universal Text Label / Note Tool & Properties Popover

Every current and future PlanarMTO canvas workspace (Floor, Exterior Elevation, Roof, Foundation, and future typed workspaces such as Site) shall provide a single, symmetric `Text Label / Note` (`text_label`) creation, editing, and rendering experience backed by Schema `v3` `CadAnnotation` records:

- **Immediate floating properties popover (`AnnotationPropertiesPopover.tsx`):** Selecting or placing a `Text Label / Note` in any workspace opens the shared floating `Text Annotation Properties` dialog (`role="dialog"`, `aria-label="Text annotation properties"`) positioned cleanly to the left of the docked right inspector without duplicating stripped-down per-workspace note cards.
- **Canonical annotation controls:** Multiline `Note Text` `<textarea>`, five `Font Size` presets (`11px`, `14px`, `18px`, `24px`, `32px`), `45°` incremental `Orientation` rotation aligned with the canvas selection action bar, six-swatch `Text Accent Color` picker (`#38bdf8`, `#a78bfa`, `#fbbf24`, `#34d399`, `#f8fafc`, `#fb7185`), `Delete Text`, and close (`×`).
- **Multiline pill canvas rendering:** `CadCanvas.tsx` splits `annotation.text` on explicit `\n` breaks and automatically word-wraps long paragraphs within a capped maximum screen-space text width (`280px`, with character-break fallback for unbroken long tokens), sizing the rotated rounded pill around the widest wrapped line and full line-height stack without altering any workspace's measurement engine or persistence schema.
- **Scope boundary with Phase 2 (`Universal Select & Move`):** `UWS-ANN-01` governs the universal annotation editor and multiline renderer; cross-workspace top-layer hit-testing and drag semantics for re-selecting annotations and unlocked underlays are governed under `UWS-SEL-01` below.

### UWS-SEL-01 — Universal Select & Move 3-Layer Interaction Standard

Every current and future PlanarMTO canvas workspace (Floor, Exterior Elevation, Roof, Foundation, and future typed workspaces such as Site) shall expose a unified **`Select & Move`** (`select`, shortcut `V`) tool operating across a deterministic 3-layer hit-test and interaction stack in `CadCanvas.tsx`:

- **Layer 1 (Top — Universal Overlays):** Rotated, multiline `280px`-wrapped `CadAnnotation` pills are hit-tested first (in reverse draw order) using the shared pure layout/hit-test helper in `src/engine/annotationGeometry.ts` so visual pill bounds and clickable hit areas never drift apart. Annotations remain selectable and movable across all workspaces—even when placed directly on top of roof planes, elevation surfaces, or foundation slabs, or while a Foundation construction draft blocks new drawing—with a 4px drag threshold, hover `cursor-move` / drag `cursor-grabbing` feedback, single Undo/Redo transaction commit, and `Escape` mid-drag cancellation.
- **Layer 2 (Middle — Workspace-Governed Geometry):** Each workspace retains its authoritative domain geometry semantics:
  - **Floor & Exterior Elevation:** Movable geometry via existing Floor drag and `ELEV-R1-C` atomic host/dependent drag.
  - **Foundation Option B & Roof `C.1S-B1` (`CAD-EDIT-R1`):** Atomic rigid `Select & Move` (`V`) translation mirroring `ELEV-R1-C` (`4px` drag threshold, `cursor-move`/`cursor-grabbing`, live ghost preview, vertex/edge/grid/Ortho/`Hold-S` snap via shared `resolveRigidDragDelta`, `Escape` mid-drag cancel, and one atomic Undo/Redo commit). Foundation drags resolve attached child clicks up to their parent wall/slab and translate all attached children (`attachedToWallId`) and world-space detail polygons (`slabOpenings`, `slabThickenings`, `perimeterReference`) together while keeping unlinked interior slabs independent unless selected together. Roof drags expand any generated `roofGroupId` assembly member atomically (all planes, edges, openings, derived soffit/insulation surfaces, and world-space `derivation.exclusions` bounds), move standalone manual planes with their dependents, allow contained single-`roofOpening` slides inside parent planes, and validate via `validateCommittedRoofTopology` before commit. Roof `Edit vertex` (`roof_vertex`) is scoped explicitly to standalone manual polygons (manual `roofPlane` without `roofGroupId`, manual `roofSurface` without `derivation`, and `roofOpening`) with inline canvas feedback and zero native `window.alert()` dialogs. Empty-canvas drags continue to perform directional window/crossing marquee selection.
- **Layer 3 (Bottom — Universal Unlocked Underlay):** When Layer 1 and Layer 2 miss (and `Shift` is not held), an unlocked, visible Blueprint Underlay is selectable and draggable across all workspaces (Floor, Elevation, Roof, Foundation) as a single Undo/Redo transaction before falling back to the workspace's selection marquee.
- **Universal Utility Shortcuts (`V`, `M`, `T`):** `V` (`Select & Move`), `M` (`Tape Measure`), and `T` (`Text Label / Note`, guarded by active Foundation `draftBlocksDrawing`) are bound universally across all workspaces with honest `<kbd>` badges in every left tool palette. `Escape` cleanly cancels active overlay drags or Roof/Foundation marquees, or clears selection when idle.

## 5. UWS-DRF — Common drafting and interaction

### UWS-DRF-01 — Exact dimensional drafting

Preserve applicable exact keyboard dimensional drafting, including supported imperial and metric input conventions.

Maintain numerical normalization, dimensional authority and validated geometric closure.

### UWS-DRF-02 — Dimension presentation

Use consistent applicable construction dimension and geometric measurement conventions.

Preserve canonical stored quantities and full internal precision.

Use inches or millimetres for applicable construction section dimensions and feet or metres for applicable geometric dimensions, subject to approved workspace requirements.

### UWS-DRF-03 — Universal Object Snap Tracking

Object Snap Tracking is a universal product requirement for applicable drawing tools across current and future workspaces.

Preserve the accepted OST-A methodology:

- Hover acquisition.
- Visible acquired reference identification.
- Horizontal and vertical alignment tracking.
- Endpoint capture and breakout.
- Tracking capture and release.
- Exact dimensional precedence.
- Focus-loss and visibility cleanup.
- Applicable geometric closure safeguards.

Reuse accepted tracking contracts where applicable rather than introducing inconsistent tool-specific alternatives.

Roof (`OST-A` + Stage 3 `PR #69`), Floor (`OST-B`, `PR #18`), Exterior Elevation (`ELEV-R1-B`, `PR #34`), and Foundation Option B (Stage 1 & Stage 2, `PR #66`–`#67`) adoption is accepted on the shared OST / Stage 1 CAD drafting core (`src/components/cad/*`).

### UWS-DRF-04 — Temporary snap override

Preserve the established temporary unmodified hold-S override for applicable optional snapping and tracking behavior.

### UWS-DRF-05 — Selection and editing

Maintain consistent applicable selection, geometry editing and contextual property behavior.

Preserve actual selection identity separately from resolved construction scope.

### UWS-DRF-06 — Undo and Redo working context

Retain valid current selection through successful history restoration where approved.

Do not resurrect historical selections.

Clear invalid or partially invalid selections conservatively and invalidate incompatible source-dependent drafts and previews.

Roof, Floor, Exterior Elevation, Site, and Foundation Option B adoption is accepted (`UX-HIST-01`, `ELEV-R1-B`/`C`, `SITE-C1D-A/B`, and `FND-BLK-PIER-R1` in `src/engine/historySelection.ts`).

### UWS-DRF-07 — Primitive Drawing Tool Geometry & Snapping Contracts

Standardize placement geometry and snapping contracts across applicable workspace drawing and measurement primitives:

- **Two-Point Rectangular Tools:** Opposite-corner rectangle placement (e.g., Floor `4-Wall Room Box`, Elevation `Trace Surface (Rect)` and `Trace Opening (Rect)`) permits free-form `(width, height)` sizing without diagonal `Ortho 90°` or `snapAngle` (`15°`) locking between corner 1 and corner 2, while preserving sticky vertex OSNAP, edge snap, OST alignment guides, grid snap, and temporary Hold-`S` snap override.
- **Multi-Point Polygon Tools:** Segment-by-segment placement honors `Ortho 90°`, `snapAngle`, sticky vertex OSNAP, OST alignment guides, and Hold-`S` override. Closure requires `>= 3` vertices and an explicit close action (Vertex 0 `CLOSE` target, `Close Polygon` action, or `Enter`), never accidental closure from a tracking guide; self-intersecting polygons are rejected and `Escape` cancels the active draft cleanly.
- **Unified Tape Measure (`UTM-R1`):** Standard Tape Measure (`M`) is non-blocking, snaps to geometry/grid (honoring `Ortho` / `Shift` 90° and Hold-`S`), and displays distance without opening calibration modals. Explicit scale-verification / calibration triggers (`Verify`, `Verify Scale`, `Re-Calibrate Scale`, or `Acquire Underlay Reference Points`) activate unsnapped Underlay Reference mode (bypassing geometry/grid snapping so points reflect raw underlay pixels; `Shift` still permits 90° axis alignment) and automatically open the Underlay Scale Calibration Review dialog upon Point 2 for explicit user confirmation, keeping `Calibrate Underlay…` available to re-open review if cancelled.

## 6. UWS-CON — Common construction methodology

### UWS-CON-01 — Authoritative geometry reuse

Reuse appropriate confirmed primary geometry when deriving supported dependent construction systems.

Avoid unnecessary independent redrafting.

### UWS-CON-02 — Conventional relationships

Automatically establish supported conventional physical relationships when their applicability has been confirmed.

Do not introduce unsupported engineering assumptions.

### UWS-CON-03 — Eligible construction defaults

Provide appropriate approved defaults for eligible conventional construction.

Distinguish a proposed default from committed construction.

Preserve explicit zero values, deliberate exceptions and previously confirmed specifications.

### UWS-CON-04 — Independent construction systems

Maintain independent construction applicability, dimensions, specifications and material identity where physically appropriate.

Excluding one finish or construction system shall not automatically eliminate another physically independent system.

### UWS-CON-05 — Individual exceptions

Support deliberate local exceptions, individual edge conditions and advanced specifications where applicable.

Protect explicit exceptions from unintended bulk replacement.

### UWS-CON-06 — Dependency-sensitive changes

Use reviewed changes where an operation affects dependent construction or materially consequential relationships.

Validate complete applicable construction context before commitment.

### UWS-CON-07 — Construction lifecycle

Preserve applicable creation, inclusion, exclusion, specification, editing, deletion, quantity review, Undo and Redo behavior.

### UWS-CON-08 — Specialist authority

Do not impose Roof-specific, Foundation-specific or other specialist construction relationships on an unrelated workspace.

Preserve the applicable specialist geometry and measurement engine.

## 7. UWS-MEA — Common measurement integrity

### UWS-MEA-01 — Authoritative measurements

Use validated workspace measurement authority for authoritative quantities.

Do not promote rounded historical estimator outputs or informational figures into authoritative material quantities.

### UWS-MEA-02 — Full precision

Preserve canonical units and full internal precision.

Apply presentation rounding only at the display boundary.

### UWS-MEA-03 — Measurement provenance

Retain traceable source geometry, material specifications, construction scope and applicable measurement basis.

### UWS-MEA-04 — Applicability and completeness

Distinguish included, excluded, pending, unresolved and genuinely confirmed zero quantities.

Missing information shall not be interpreted as zero.

Preserve independently valid known quantities where other requirements remain unresolved.

### UWS-MEA-05 — Material ownership

Preserve stable physical and component ownership.

Prevent duplicate contributions within and across workspaces.

Do not infer ownership or overlap reconciliation without an approved measurement contract.

### UWS-MEA-06 — Quantity grouping

Group compatible authoritative material quantities at full precision according to applicable material identity, specification and units.

Retain outstanding purchasing or specification attributes explicitly.

### UWS-MEA-07 — Informational equivalents

Distinguish authoritative material quantities from geometric references, category subtotals and informational equivalents.

Informational derivatives shall not create additional additive material contributions.

### UWS-MEA-08 — Financial separation

Separate standard drawing and construction specification workflows from rates, labour pricing, purchasing adjustments, waste and financial presentation.

Preserve historical financial assets, estimator formulas and existing supplier synchronization.

Dedicated material reporting and optional supplier pricing adaptation remain separately governed.

### UWS-MEA-09 — Floor authoritative measurement boundary

Existing Floor calculation functionality remains protected.

Complete authoritative Floor material measurement requires the separately governed C.1E scope.

Do not treat Floor interface alignment as authorization to replace existing formulas or implement the complete material ledger.

## 8. UWS-INT — Transactions, history and persistence

### UWS-INT-01 — Workspace isolation

Preserve applicable independent workspace geometry, drawing calibration, construction ownership and history.

### UWS-INT-02 — Reviewed transaction safeguards

Retain applicable Preview, Apply and Cancel controls for reviewed construction operations.

Preserve uncommitted drafts separately from committed geometry and specifications.

### UWS-INT-03 — Atomic commitment

Use existing validated transaction mechanisms and preserve atomic history behavior.

Prevent unintended partial construction commitment.

### UWS-INT-04 — Proposal validity

Reject obsolete proposals and invalidate incompatible previews when authoritative source geometry or specifications change.

### UWS-INT-05 — Direct validated editing

Preserve existing direct validated editing where the operation does not require a dependency-sensitive reviewed transaction.

Do not impose a universal Preview/Apply workflow on every routine property change.

### UWS-INT-06 — Independent construction protection

Protect unrelated assemblies, entities and workspaces during applicable edits and bulk operations.

### UWS-INT-07 — Persistence and recovery

Preserve save, reopen, recovery, stable identities, historical compatibility and supported project persistence.

### UWS-INT-08 — Schema and architecture protection

Do not introduce an unapproved schema migration, dependency expansion or replacement measurement architecture merely to achieve visual or interaction consistency.

## 9. Cross-workspace adoption register

This register establishes the controlling initial adoption disposition using accepted project records.

A partial or pending-reconciliation classification is not a finding of defective implementation.

A subsequent workspace specification shall reconcile only relevant outstanding requirements.

Legend:

- A — Accepted applicable implementation.
- P — Partial or pending targeted reconciliation.
- D — Deferred or separately gated adoption.
- F — Future Site applicability, subject to specialist scope.
- S — Shared project-level capability.

| Requirement or group | Foundation | Roof | Floor | Elevation | Site | Governing evidence or gate |
|---|---|---|---|---|---|---|
| Existing PDF import and manual calibration | S | S | S | S | S | Existing shared project infrastructure; protected |
| UWS-PRJ batch assignment and architectural presets | S | S | S | S | S | Integrated on `staging` via [PR #23](https://github.com/homeextent/planarmto/pull/23) (`PDF-ASSIGN-R1`, Issue #14, `49b25933235676ed1e9736de10dcfb49c467fc6d`) & [PR #37](https://github.com/homeextent/planarmto/pull/37) (`UX-POLISH-R1`); active in Site Phase 1 (`SITE-C1D-A`) |
| GUI-02, 03, 05 — Graphical cards, accents and summaries | A | A | A | A | A | Foundation Option B (PR #67–#68); Roof Stage 3 (PR #69); Floor C.1S-B2 (PR #19) & C.1E (PR #20); Elevation ELEV-R1-A–B (PR #33–#34); Site Phase 1 (`SITE-C1D-A`) |
| GUI-01, 06 — Organization and visual consistency | A | A | A | A | A | Foundation Option B (PR #67–#68); Roof Stage 3 (PR #69); Floor C.1S-B2 (PR #19) & C.1E (PR #20); Elevation ELEV-R1-A–C; Site Phase 1 (`SITE-C1D-A`) |
| GUI-04, 07, 08 — Applicability and contextual controls | A | A | A | A | A | Foundation Option B (PR #67–#68); Roof Stage 3 (PR #69); Floor C.1S-B2 & C.1E modular inspector; Elevation ELEV-R1-B; Site Phase 1 (`SITE-C1D-A`) |
| GUI-09 — Graphical geometry identification | P | A | P | A | A | DER-F & Roof Stage 3 / Option B; Elevation surface/region/opening highlights; Site Phase 1–2 (`SITE-C1D-A/B`) hover/selection/handles & Deck edge hover-highlights |
| GUI-10, 11, 12 — Drafts, navigation and feedback | P | A | P | A | A | DER-D/F & Roof Stage 3; Elevation ELEV-R1-B; Site Phase 1–2 (`SITE-C1D-A/B`) direct-commit feedback & non-blocking tabs |
| GUI-13 — Creation and editing consistency | A | A | P | A | A | System Bible; accepted construction workflows; Site Phase 1–2 (`SITE-C1D-A/B`) symmetric tool options & inspector editors |
| GUI-14 — Platform-wide Floor workspace styling baseline | A | A | A | A | A | Floor C.1E (PR #20); Elevation ELEV-R1-A–C (PR #33–#35); Foundation Option B Stage 2 (PR #67–#68); Roof Stage 3 (PR #69); Site Phase 1–2 (`SITE-C1D-A/B`) |
| GUI-15 — Universal left canvas tool palette standard | A | A | A | A | A | Integrated across Floor/Elevation/Roof/Foundation via [PR #43](https://github.com/homeextent/planarmto/pull/43) & Stages 2–3 (`PR #67`–`#69`), extended to Site (`SiteToolbar.tsx`, `SITE-C1D-A/B`) |
| ANN-01 — Universal Text Label / Note tool & properties popover | A | A | A | A | A | Integrated across all 5 active workspaces (`PR #44`, extended to Site in `SITE-C1D-A`) |
| SEL-01 — Universal 3-layer Select & Move & `V`/`T` shortcuts | A | A | A | A | A | Integrated across all 5 active workspaces (`PR #45`, `CAD-EDIT-R1` PR #74, and Site Phase 1–2 `SITE-C1D-A/B` rigid drag + direct vertex/endpoint handles + synced Deck/point drag) |
| DRF-01 — Exact dimensional drafting | P | A | A | D | A | C1A; C1B-R1/D09; C2A-P-R1/F01; Floor Tape Measure restored (`UTM-R1`, PR #21); Site Phase 1–2 (`SITE-C1D-A/B`) wired onto `DimensionInputController` |
| DRF-02 — Dimension presentation | P | A | A | A | A | ROOF-UI-03; Floor C.1E; Elevation ELEV-R1-B; Site Phase 1–2 (`SITE-C1D-A/B` shallow `in`/`mm` vs deep/structural `ft`/`m` canonical-feet inputs) |
| DRF-03 — Object Snap Tracking | A | A | A | A | A | OST-A & Roof Stage 3 (PR #69); OST-B (PR #18); Elevation OST (PR #34); Foundation Stage 1–2 (`PR #66`–`#67`); Site Phase 1–2 (`SITE-C1D-A/B`, `siteCanvasAdapter.ts`) |
| DRF-04 — Temporary hold-S override | A | A | A | A | A | Accepted across all 5 active workspaces via Stage 1 `DraftingModifierController` (`PR #66`–`#69`, `SITE-C1D-A/B`) |
| DRF-05 — Selection and editing | A | A | A | A | A | Accepted workspace behavior; Floor C.1S-B2 & C.1E; Elevation ELEV-R1-C (PR #35); UWS-SEL-01 (PR #45); Stages 2–3; Site Phase 1–2 (`SITE-C1D-A/B`) |
| DRF-06 — History selection retention | A | A | A | A | A | UX-HIST-01; Elevation ELEV-R1-B/C; Site Phase 1–2 (`SITE-C1D-A/B`); Foundation Option B (`FND-BLK-PIER-R1` in `historySelection.ts`) |
| DRF-07 — Primitive drawing tool geometry & snapping contracts | A | A | A | A | A | Codified in `UX-POLISH-R1` ([PR #37](https://github.com/homeextent/planarmto/pull/37)); adopted in Site Phase 1–2 (`SITE-C1D-A/B`) |
| CON-01, 02 — Geometry reuse and supported relationships | A | A | A | A | A | Foundation Option B; DER-B–F & Roof Option B; Floor C.1E; Elevation; Site Phase 1–2 (`SITE-C1D-A/B` derived Sub-Base/Topsoil & synced Deck perimeter edges) |
| CON-03, 04, 05 — Defaults, independence and exceptions | A | A | A | A | A | Foundation Option B; Roof Stage 3 & Option B; Floor C.1E; Elevation; Site Phase 1–2 (`SITE-C1D-A/B` opt-in layers, default `'open'` Deck edges & explicit exclusions) |
| CON-06, 07, 08 — Reviewed changes and lifecycle | A | A | P | A | A | Existing specialist transaction and measurement authority; Site Phase 1–2 (`SITE-C1D-A/B`) |
| MEA-01 — Authoritative material measurement | A | A | A | A | A | Foundation Option B; Roof C.1S-B1; Floor C.1E; Elevation ELEV-R1-B; Site Phase 1–2 (`SITE-C1D-A/B` earthworks, linear structures, point counts, and decks) |
| MEA-02, 03 — Precision and provenance | A | A | A | A | A | Existing engine authority; Floor C.1E; Elevation ELEV-R1-B; Site Phase 1–2 (`SITE-C1D-A/B`); C.2A–C.2C reporting |
| MEA-04, 05, 06 — Applicability, ownership and grouping | A | A | A | A | A | Specialist measurement contracts; Floor C.1E; EXT-AUTH-R1-A; Site Phase 1–2 (`SITE-C1D-A/B`); C.2A–C.2C integrated |
| MEA-07 — Informational equivalents | A | A | A | A | A | Floor C.1E spray foam BF; Site Phase 1–2 (`topsoil_strip.sf`, `gravel.sf`, `retaining_wall.*.lf` routed non-additively to `informationalRows`) |
| MEA-08 — Financial separation | P | A | A | A | A | Original C.1S decisions; Floor/Elevation/Site zero-pricing ledgers; C.2B–C.2C independent Material Catalogue (213 standard variants: indices 0..197 preserved byte-for-byte — 114 core + 43 Site + 6 Foundation CMU/Piers + 21 Floor Wet-Room & Tile + 14 Site Deck Framing — plus 15 Site Shared Utility Trench Service Lines) |
| MEA-09 — Floor material measurement boundary | Not applicable | Not applicable | A | Not applicable | Not applicable | Floor C.1E (PR #20) — 23 implemented numbered FMTO-R1 families |
| INT-01, 07, 08 — Isolation, persistence and architecture | A | A | A | A | A | Schema v3 and existing project architecture (`SITE-C1D-A/B` additive `SiteMetadata`, sloped `siteLine`, `siteCount` & Deck edge sync) |
| INT-02, 03, 04 — Reviewed transactions and validity | A | A | P | A | A | Existing workspace transaction contracts; Site Phase 1 (`validateSiteTopology`) |
| INT-05, 06 — Direct editing and unrelated scope protection | A | A | P | A | A | Existing workspace-specific transaction contracts; Site Phase 1 rigid drag & direct vertex/endpoint handles |

Accepted classifications refer to applicable supported functionality, not universal conformance across every possible tool or specialist construction condition.

Existing acceptance evidence shall be reused.

Outstanding requirements shall be reconciled before relevant authorized implementation rather than through a comprehensive retrospective audit.

## 10. Protected workspace baselines

### Foundation — Option B (Supersedes Retired `R5.12`)

Foundation Option B (Stage 2, [PR #67](https://github.com/homeextent/planarmto/pull/67) & [PR #68](https://github.com/homeextent/planarmto/pull/68), live in `v2.18.0`; extended in `v2.19.0` with `CAD-EDIT-R1` [PR #74](https://github.com/homeextent/planarmto/pull/74), Site earthworks migration [PR #75](https://github.com/homeextent/planarmto/pull/75), and `FND-BLK-PIER-R1` CMU block walls, relocated `foundationPier` helical piers & `UX-HIST-01` selection retention [PR #78](https://github.com/homeextent/planarmto/pull/78)) is the accepted, qualified and protected Foundation baseline, superseding retired historical `R5.12`.

Preserve accepted 2D wall-graph measurement math (poured concrete & `8"`/`10"`/`12"` CMU block walls with locked poured strip footings), 3-spec Foundation helical piers (`foundationPier`), wall `Trace Justification`, Stage 1 CAD core snapping/OST (`foundationCanvasAdapter.ts`), `CAD-EDIT-R1` rigid `Select & Move` drag, modular Floor-style inspector cards, split `C.2` concrete rows (Footing / Wall / Slab), and Schema `v3` persistence.

Future Foundation enhancements or corrective changes require separate explicit authorization.

### Roof — `C.1S-B1` + Stage 3 Floor-Style UI Overhaul, Roof Option B & `CAD-EDIT-R1`

Roof `C.1S-B1` ([PR #16](https://github.com/homeextent/planarmto/pull/16)), upgraded with the Stage 3 Floor-Style UI Overhaul ([PR #69](https://github.com/homeextent/planarmto/pull/69)), Roof Option B / Click-an-Edge Hip ↔ Gable Flip ([PR #70](https://github.com/homeextent/planarmto/pull/70), live in `v2.18.0`), and `CAD-EDIT-R1` rigid `Select & Move` & scoped `Edit vertex` ([PR #74](https://github.com/homeextent/planarmto/pull/74), live in `v2.19.0`), is the accepted, qualified and protected Roof baseline.

Preserve accepted geometry generation, Stage 1 CAD core drafting (`roofCanvasAdapter.ts`), direct-commit residential eave/`16"` soffit defaults (`roofDirectController.ts`), deterministic Hip ↔ Gable end flip (`roofEndFlip.ts`), `CAD-EDIT-R1` rigid drag and inline-error `Edit vertex` scoping, independent physical overhang, soffit, fascia, eavestrough, thermal specifications, authoritative quantities, transaction behavior and persistence.

The accepted application and staging integration identities are preserved in the Roof evidence record and `v2.18.0` release closeout.

Future Roof enhancements or corrective changes require separate authorization.

### Floor — C.1E

Floor `C.1E` is the accepted, qualified and protected baseline (integrated via PR #18 `OST-B`, PR #19 `C.1S-B2`, and [PR #20](https://github.com/homeextent/planarmto/pull/20) `C.1E`, and extended in production `v2.20.0` `main` `724b9d0` with `WETROOM-R1` [PR #81](https://github.com/homeextent/planarmto/pull/81) & interior partition corner rendering decoupling [PR #82](https://github.com/homeextent/planarmto/pull/82) while keeping `FLR-05B` `wallMeasurements.ts` math untouched).

Preserve accepted Floor drafting, authoritative material measurement (`23` implemented numbered `FMTO-R1` families), construction specifications, modular inspector interface, closed exterior shells, fixture schedules, history and persistence.

Future Floor enhancements or corrective changes require separate authorization.

### Exterior Elevation — `ELEV-R1-A`–`C`

Exterior Elevation (`ELEV-R1-A` [PR #33](https://github.com/homeextent/planarmto/pull/33), `ELEV-R1-B` [PR #34](https://github.com/homeextent/planarmto/pull/34), `ELEV-R1-C` [PR #35](https://github.com/homeextent/planarmto/pull/35)) is integrated alongside Cross-Workspace Exterior Envelope Measurement Authority (`EXT-AUTH-R1-A`, [PR #36](https://github.com/homeextent/planarmto/pull/36)). `ELEV-R1-D` (Confirmed Derived Siding Accessories) and Elevation Keyboard Dimensional Drafting (`UWS-DRF-01`) remain separately gated.

### Site — `C.1D` (`SITE-C1D-A/B`, `SITE-POLY-R1`, Deck Framing & Shared Utility Trench)

Site `C.1D` (`SITE-C1D-A` [PR #75](https://github.com/homeextent/planarmto/pull/75), `SITE-C1D-B` [PR #76](https://github.com/homeextent/planarmto/pull/76), and `SITE-POLY-R1` [PR #77](https://github.com/homeextent/planarmto/pull/77), live in `v2.19.0`/`v2.20.0`) is extended on `staging` (`641b485a3a94f16b805b6cd527cca383646aa8ec`, prepared for `v2.21.0`) with **Site Deck & Porch Structural Framing** ([PR #86](https://github.com/homeextent/planarmto/pull/86), `SiteMetadata.deckFraming`), **Deck Height Above Ground (`16"` default) & One-Shot `>= 24"` Neutral Option B Guardrail Auto-Flip** ([PR #87](https://github.com/homeextent/planarmto/pull/87); **deck stair openings** remain deferred / not yet shipped), and **Shared Utility Trench & Service Lines** ([PR #88](https://github.com/homeextent/planarmto/pull/88), `SiteMetadata.sharedServices`: General Utility Trench default, zero double-excavation, multi-service Water/Sanitary/Storm/Hydro/Gas `LF`, `Unspecified` unquantified guard), alongside Earthworks, uniform/sloped Trench Excavation, Backfill/Fill, Hardscape + opt-in Sub-Base, Grading/Landscape + opt-in Topsoil, Retaining Walls, Fencing, Curbs, Drainage/Swales, continuous open polylines across all 5 standalone Site linear tools, Point Features (`siteCount`), and Decks with synchronized perimeter edges. Future Site enhancements or corrective changes require separate explicit authorization.

## 11. Subsequent development and change authority

Before commencing a new workspace implementation:

1. Establish the accepted staging baseline.
2. Reconcile applicable UWS-R1 requirements.
3. Identify accepted, partial, deferred and specialist-specific functionality.
4. Preserve protected workspace behavior.
5. Establish bounded implementation scope and applicable acceptance criteria.
6. Obtain explicit owner authorization.

Do not repeat accepted historical assessments, mathematical qualification or practical acceptance without a newly identified material reason.

Maintain commercially proportionate development, validation and documentation.

Changes to this standard require applicable owner approval.

A roadmap entry, adoption register entry or universal requirement is not authorization to implement outstanding functionality.

## 12. Governing references

- SYSTEM_BIBLE.md — Governing product philosophy and architecture.
- ROADMAP.md — Development sequence and outstanding adoption gates.
- DEVELOPER.md — Development, validation and documentation methodology.
- AGENTS.md — Coding-agent execution requirements and authorization boundaries.
- docs/c1c-local-acceptance.md — Foundation acceptance and deferred refinements.
- docs/c1s-b1-roof-interface-evidence.md — Roof acceptance and integration evidence.
- docs/c1s-b-cross-workspace-interface-alignment.md — Coordinated workspace interface requirements.
- docs/c1s-b1-r4-integration.md — Roof integration requirements.
- docs/coding-agent-transition.md — Development continuity and accepted checkpoints.
- GitHub Issue #14 — Multi-page PDF workspace assignment and architectural scale presets (**Completed** via `PDF-ASSIGN-R1`, [PR #23](https://github.com/homeextent/planarmto/pull/23)).
