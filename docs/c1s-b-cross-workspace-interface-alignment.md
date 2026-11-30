# PlanarMTO — C.1S-B Coordinated Cross-Workspace Interface Alignment

**Specification revision:** R1 — Owner approved

**Product direction:** D01–D07 owner approved

**Implementation status:** B1 local implementation and validation separately authorized. B2 requires separate authorization.

## 1. Purpose

Align the existing Roof and Floor contractor interfaces with the applicable standards established through Foundation R5.12.

Preserve existing validated geometry, measurement calculations, drawing tools, transaction mechanisms, historical compatibility and persistence.

Implement only the interface and presentation changes necessary to achieve consistent contractor interaction.

Coordinate substantive Floor authoritative material measurement extraction through the opening stages of C.1E.

This specification does not authorize a comprehensive Floor or Roof redevelopment.

## 2. Baseline and governing authority

Repository: `homeextent/planarmto`

Local repository: `/media/jeremy/MEDIA/dev/repos/planarmto`

Independently verified staging checkpoint:

`4f83e938439e3e023b7908fec4fb8d1f7c1283a4`

Remote main:

`0423cb605d99d32b6a537f01e7115157388b9ccd`

Post-merge CI #210 passed at the exact staging checkpoint.

Accepted Foundation application:

`49deaa8d7b7801efd8bc0a89021e3fe4b41b7896`

Production remains v2.15.1. Project schema remains v3.

Foundation C.1C is complete and frozen at R5.12.

Read AGENTS.md first. Retain all mandatory reading requirements identified in the C.1S-A assessment instructions.

The System Bible, Roadmap and approved D01–D07 decisions govern this specification.

Historical estimating requirements are superseded where inconsistent with the current material takeoff architecture.

The owner controls construction specifications, defaults, scope, practical acceptance, merge and release authorization.

ChatGPT controls architectural coordination, technical specification and independent review.

Codex performs separately authorized local implementation and automated validation.

## 3. Approved product decisions

D01 — Preserve validated Floor and Roof engines, drawing tools, transactions and persistence.

D02 — Adopt applicable Foundation Construction, Geometry and Quantities organization without forcing identical internal implementations.

D03 — Retain existing Roof measurement authority and improve quantity presentation and applicable material grouping.

D04 — Coordinate authoritative Floor net-quantity extraction through C.1E.

D05 — Exclude financial information from standard drafting while preserving historical pricing functionality and data.

D06 — Distinguish measured quantities, reference figures and unresolved requirements. Do not promote historical assumptions into authoritative measurements.

D07 — Keep Foundation frozen. Defer supplier pricing adaptation to C.2 and new specialist construction capabilities to separately authorized scope.

## 4. Implementation package boundaries

### C.1S-B1 — Roof interface alignment

The first independently reviewable package.

Organize the existing Roof inspector according to the applicable Foundation interaction standard.

Reuse the existing Roof measurement ledger, specialist editors, source-linked generation mechanisms and validated transactions.

Improve contextual presentation, measurement grouping and unit formatting without introducing new construction systems.

### C.1S-B2 — Floor interface alignment

A subsequent independently reviewable package.

Organize the existing Floor inspector into consistent Construction and Geometry views.

Remove financial information from standard drafting presentation while preserving historical calculations and pricing assets.

Do not expose the rounded historical estimator output as authoritative material quantities.

### C.1E — Deferred measurement contract work

Coordinate authoritative Floor measurement extraction, shared material identities, specifications, compatible units, physical ownership, completeness and duplicate prevention.

Do not implement this work under C.1S-B authorization.

## 5. Common interface requirements

### S01 — Contextual workspace inspector

Organize supported workspace operations into applicable Construction, Geometry and Quantities views.

The inspector shall respond to the selected construction object or supported selection group.

Use consistent terminology and visual hierarchy where operations have equivalent contractor meaning.

Do not require identical inspector implementations across workspaces.

### S02 — Standard construction editor

Where applicable, use the same construction specification controls for creation and modification.

Existing committed geometry shall reopen its relevant construction editor when selected.

Do not require unnecessary redrafting to change construction specifications.

Do not introduce new persisted assembly models solely to reproduce Foundation behavior.

### S03 — Geometry confirmation

Retain existing exact dimension entry, supported geometry correction, snapping and calibration mechanisms.

Provide discoverable access to applicable geometry controls.

Do not require routine internal coordinates, ownership identifiers or mathematical offsets.

Retain advanced inputs where necessary for supported measurement accuracy.

### S04 — Progressive disclosure

Present frequently used construction specifications before exceptional controls.

Group less frequently required supported controls under discoverable advanced sections.

Advanced sections should be collapsed by default where this does not conceal required inputs, active validation issues or unresolved measurement conditions.

Do not remove supported advanced capabilities.

### S05 — Existing transaction preservation

Retain existing validated direct commits for simple operations.

Retain Preview, Apply and Cancel for coordinated or dependency-sensitive changes.

Preserve stale-preview rejection, validation diagnostics, atomic history and cancellation safeguards.

Do not introduce additional confirmation steps solely for visual consistency.

### S06 — Inspector navigation and draft preservation

Changing inspector views must not silently:

- Apply a construction draft.
- Cancel an active draft.
- Change source geometry.
- Create history entries.
- Reset supported construction inputs.
- Regenerate derived construction.
- Discard an unresolved validation issue.

Preserve access to required Preview, Apply and Cancel actions while navigating an active construction workflow.

Existing intentional cancellation and selection-change safeguards remain applicable.

### S07 — Selection and modification

Direct selection shall expose the appropriate supported construction controls.

Derived construction shall continue to resolve its validated source-group controls.

Where mixed or ambiguous selections cannot be edited coherently, provide guidance rather than choosing an arbitrary owner.

Preserve existing selection, deletion and history semantics.

### S08 — Financial separation

Standard drafting shall not display:

- Material unit prices.
- Labour unit prices.
- Material or labour costs.
- Financial subtotals.
- Markups.
- Waste-adjusted financial totals.

Preserve physical construction settings and specifications regardless of whether historical financial calculations consume them.

Retain existing rate customization, project and master profiles, supplier synchronization and historical financial data.

Do not change their persistence or calculation behavior under this specification.

### S09 — Measurement presentation

Authoritative quantities shall remain at full internal precision.

Sum compatible raw quantities before display formatting.

Routine quantities display at most two decimal places. Concrete and granular volumes display two places where applicable. Counts display as whole numbers.

Reference quantities and informational derivatives shall be distinguishable from additive material contributions.

Unknown or unresolved measurements shall not be displayed as confirmed zero.

Do not imply complete material specification when relevant purchasing attributes are absent.

### S10 — Workspace integrity

Inspector organization and formatting shall not change:

- Canonical geometry.
- Workspace calibration.
- Physical or entity identities.
- Ownership references.
- Source provenance.
- Applicable scope.
- Project schema.
- Validated save/reopen behavior.
- Undo/redo behavior.

Presentation-only interactions shall not mutate the committed project document.

## 6. C.1S-B1 Roof requirements

### R01 — Roof inspector organization

Reorganize the existing Roof inspector into Construction, Geometry and Quantities views.

Preserve the existing canvas, toolbar, geometry tools and supported selection mechanisms.

Use the existing `RoofWorkspace.tsx` inspector and specialist editor architecture as the implementation starting point.

Do not create a replacement Roof workspace.

### R02 — Roof construction view

Present applicable construction specifications for the selected roof plane, edge, opening or surface.

Retain supported pitch, slope direction, applicability, insulation specification and surface-basis controls.

Organize dependent construction according to its existing supported relationship with selected planes, assemblies, edges or derived groups.

Preserve existing controls for soffit, fascia, eavestrough and thermal insulation.

Required inputs shall remain visible and discoverable.

### R03 — Roof geometry view

Present applicable existing geometry information and supported editing controls.

Retain exact dimension correction and rectangular resizing where supported.

Preserve pitch and direction controls in the appropriate contractor-facing context.

Retain elevation, exceptional geometric relationships and supported advanced controls without making unnecessary inputs mandatory.

Do not introduce new roof geometry operations.

### R04 — Primary roof creation and modification

Preserve manual rectangle and polygon drawing behavior.

After valid placement, make the applicable existing construction editor readily accessible.

Selecting an existing roof plane shall expose the corresponding construction specifications without requiring redrawing.

Retain existing supported rectangular hip, gable, shed and flat generation.

Do not expand automatic generation beyond its approved boundary.

### R05 — Existing generator transactions

Preserve the existing generators and preview mechanisms.

Retain:

- Preview and Apply.
- Cancel.
- Stale-preview rejection.
- Atomic geometry replacement.
- Dependency validation.
- Explicit unresolved conditions.
- Existing source ownership and history.

Inspector reorganization shall not modify these transaction contracts.

### R06 — Classified roof edges

Retain existing physical edge classification and shared-edge ownership.

Present applicable fascia, gutter/eavestrough and soffit controls in an appropriate contextual view.

Preserve source plane information, physical length and readiness diagnostics.

A physical edge length is not automatically a material purchasing quantity.

Retain the existing bulk assignment preview and applicability safeguards.

### R07 — Soffit editor reuse

Reuse existing independent and derived soffit controls.

Preserve horizontal and sloped measurement bases where supported.

Retain existing corner allocation, supported overhang inputs, source dependencies and pending applicability treatment.

Derived groups shall continue to reopen their appropriate source-group editor.

Do not introduce automatic reconciliation of previously unsupported soffit topology.

### R08 — Thermal insulation editor reuse

Reuse existing independent and derived insulation controls.

Retain the applicable material, surface basis, pitch, thickness and exclusion requirements.

Preserve actual source boundaries and existing dependency guards.

Do not infer thermal coverage or insulation specifications from gross Floor area.

Keep unsupported conditions explicit and unresolved.

### R09 — Roof quantity authority

The existing `measureRoof` specialist ledger remains authoritative.

Do not replace the Roof measurement engine.

Retain measured and unquantified contributions, existing warnings and explicit exclusions.

The Quantities view shall review the active Roof workspace independently of rates, labour, purchasing adjustments and waste.

Changing inspector views shall not alter measurement results.

### R10 — Roof quantity grouping

Group compatible measured rows only where existing source specifications establish compatibility.

Use actual available quantity code, unit, applicable material specification, surface basis and thickness or other relevant attributes.

Do not combine incompatible insulation specifications merely because their quantity codes are identical.

Do not invent product IDs, purchasing attributes or supplier material mappings.

Where specification information is absent, identify it as unspecified.

Where measurement is valid but procurement specification is incomplete, preserve the valid measurement while identifying the specification gap.

Retain traceability to existing source entities and measurement contributions.

C.1E remains responsible for shared cross-workspace material identity contracts.

### R11 — Roof quantity classification

Separate authoritative construction measurements from geometric reference quantities and informational derivatives.

Projected gross area, gross sloped area and opening deductions are explanatory measurement figures.

Net covering area represents a measured area requirement, not confirmation of a specified roofing product.

Roofing squares are an alternative representation of the same measured covering area and shall not constitute an additional contribution.

Classified physical edge length shall remain distinguishable from applicable fascia or eavestrough quantities.

Insulation area and informational board feet shall remain distinguishable and shall not be added together as purchasing quantities.

### R12 — Unresolved Roof measurements

Preserve valid independently measurable quantities when another contribution remains unresolved.

Where compatible grouping is supported, present known measured totals and outstanding unresolved contributions together without implying completeness.

Retain the underlying reason and source reference for each unresolved measurement.

Retain explicit exclusions and existing diagnostics.

Do not change the existing measurement engine's rules for determining valid quantities.

### R13 — Roof units and precision

Apply consistent contractor-facing dimension and measurement formatting using existing supported project unit preferences and conversion utilities.

Canonical geometry remains in feet.

Preserve conventional roof pitch notation.

Do not perform new material purchasing conversions.

Do not interpret a dimension display conversion as authorization to change a material measurement unit or stored quantity.

Where a supported unit formatter is unavailable, document the limitation for review rather than introduce an unapproved unit contract.

### R14 — Roof history and persistence

Retain existing Roof editing, deletion and dependency-protection behavior.

Preserve save/reopen, export/import, undo/redo, workspace switching and calibration isolation.

Do not change schema v3.

Do not introduce persisted inspector state that requires project schema modification.

### R15 — Deferred Roof capabilities

The following remain outside scope:

- General irregular automatic roof generation.
- Additional roof covering or sheathing systems.
- New structural roof design tools.
- Unsupported complex thermal automation.
- Unsupported automatic soffit topology reconciliation.
- New purchasing or supplier catalogue functionality.
- Cross-workspace ownership reconciliation.

### Accepted Roof interface refinements

Development V7 closed Roof interface R1–R3 and R3-F01 within R01–R14. The refinements share a pitch control across rectangular and polygon creation, scope the complete authoritative ledger by selection, and default newly created openings to Included while preserving saved treatments and parent-plane deduction ownership. [Accepted increments](c1s-b1-roof-interface-evidence.md#development-v7-acceptance)

Bulk edge assignments use current classifications and recorded construction applicability. Where affected derived soffit exists, the reviewed candidate includes reconciled strips and requests corner confirmation for mixed applicability when required. The final transaction preserves confirmed insulation and validates the full edge and surface proposal. An untouched thermal inset draft can use the exact depths of one matching recorded soffit. Saved inputs, deliberate overrides and explicit thermal boundary confirmation govern committed insulation. Physical overhang and finished soffit inclusion are separate specifications. [Construction architecture](../SYSTEM_BIBLE.md#roof-construction-specifications-and-dependent-surfaces)

R15 continues to constrain the accepted implementation. Irregular orthogonal soffit and thermal derivation are required future capabilities under ROOF-DER-01 and ROOF-DER-02. They take priority over expanded Roof generation and require separate specification and implementation authorization. [Upcoming Roof work](../ROADMAP.md#subsequent-roof-and-tracking-work)

## 7. C.1S-B2 Floor requirements

B2 requires separate implementation authorization after B1 review.

### F01 — Floor inspector organization

Organize the existing Floor inspector into applicable Construction and Geometry views.

Retain existing selection types, drawing tools and construction specification controls.

Do not replace the Floor geometry or estimator architecture.

### F02 — Floor construction specifications

Organize existing controls according to the selected construction.

Applicable existing systems may include wall construction, room finishes, openings, insulation, cladding, fixtures, decking and supported associated geometry.

Do not expand the approved construction capabilities.

### F03 — Floor geometry controls

Retain precision dimensions, wall and room geometry, supported offsets, aperture placement and existing correction mechanisms.

Preserve room topology and all existing mathematical relationships.

Do not introduce new geometric transaction mechanisms solely for inspector alignment.

### F04 — Floor editor reuse

Make applicable saved construction specifications discoverable through existing selection and modification workflows.

Reuse existing editable controls.

Retain direct validated edits where appropriate.

Do not introduce a Foundation-style assembly transaction model where existing Floor transactions are sufficient.

### F05 — Floor financial presentation

Remove monetary figures and cost-based guidance from standard Floor drafting views.

Preserve existing physical specification fields, material selections and construction dimensions.

Preserve historical estimator, rate data and financial calculation compatibility.

Do not remove the existing rate customization or supplier synchronization functionality.

### F06 — Floor Quantities availability

The common inspector organization may include a Floor Quantities view identifying the current authoritative measurement availability.

Until separately authorized C.1E extraction is complete, do not present an empty or partial legacy-derived report as the completed Floor material takeoff.

Any availability message shall clearly distinguish the absence of an authoritative material ledger from a measured quantity of zero.

Existing geometric reference information may remain available through the applicable Geometry view.

No temporary Floor material contribution contract is authorized.

### F07 — Preserve reporting gates

Retain `canReportProjectEstimate` and associated project reporting and print gates.

Do not re-enable the legacy Live MTO Matrix.

Do not wrap its rounded final report as an authoritative quantity ledger.

### F08 — Preserve historical estimator behavior

No substantive Floor calculation changes are authorized.

Do not change formulas, rounding rules, default construction assumptions, rate calculations, historical inclusion logic or persistence merely to support inspector presentation.

The historical estimator remains a compatibility asset pending separately coordinated C.1E and C.2 development.

### F09 — Floor history and isolation

Preserve all existing supported Floor transactions, exact dimension corrections, room topology, aperture deductions, history, save/reopen and workspace isolation.

Inspector changes shall not create new geometry or history entries without a valid construction edit.

### F10 — Deferred Floor measurement extraction

C.1E shall determine the eligible authoritative Floor contribution rows.

Subsequent specifications must address:

- Full-precision net calculations.
- Confirmed material specifications.
- Row-level source provenance.
- Rate and waste independence.
- Applicable measurement status.
- Rule-based estimates versus confirmed measurements.
- Material identity and compatible units.
- Cross-workspace ownership.
- Completeness and duplicate prevention.

No Floor authoritative material extraction is authorized by C.1S-B.

## 8. Shared component and architecture restrictions

Prefer existing components, formatting utilities and interface patterns.

Limited shared presentation components may be considered where they reduce duplication without altering accepted Foundation behavior.

Do not introduce a general-purpose construction editor framework.

Do not replace specialist measurement engines with a universal calculation engine.

Do not create a universal persisted assembly model.

Do not modify FoundationWorkspace.tsx or Foundation-specific measurement modules merely to extract shared UI components.

Where a proposed change to a shared module could affect Foundation, identify the affected contract and stop for architectural review before proceeding with that change.

Preserve Foundation R5.12 as the accepted reference, not an active redevelopment target.

## 9. Measurement ownership and pricing exclusions

Potential duplicate contributions identified through C.1S-A remain registered for C.1E.

These include legacy Floor roofing, attic insulation, concrete, deck-supporting construction and applicable site scope.

Do not resolve ownership using geometry coincidence or similar dimensions.

Do not modify measurement ownership under a presentation-only authorization.

Preserve the existing pricing catalogue, material and labour rate fields, master and project profiles, historical CSV contracts and supplier synchronization.

The confirmed legacy invalid-rate-to-zero behavior remains a C.2 integrity requirement.

Do not initiate live supplier requests, Google Sheets synchronization, pricing migration or external application changes.

## 10. Automated validation requirements

Use Node 22 and the repository's locked dependencies.

Read `.github/workflows/validate.yml` for the authoritative commands.

Do not use Node 24 as a substitute for the approved validation environment.

Verify local branch, clean working tree and exact authorized baseline before any implementation.

Use targeted tests during iterative development.

For B1, protect relevant Roof, shared drafting, workspace and persistence behavior.

For B2, protect Floor geometry, topology, precision drafting, estimator parity, history and persistence.

Where shared presentation code is affected, include relevant Foundation R5.12 regression coverage.

Add focused assertions for new interface behavior where required.

Do not remove, skip or weaken existing mathematical or behavioral tests.

Where an approved presentation change supersedes a UI-specific assertion, replace it with equivalent or stronger behavioral coverage and document the reason.

Run the complete required validation suite at the final candidate gate, including:

- TypeScript and lint validation.
- All six Node test suites.
- Production build.
- Dependency audit.
- Chromium Playwright.
- PHP lint.
- Bundled PDF worker checks.
- Isolated WordPress integration where locally available and in mandatory CI.

Report unavailable environment capabilities explicitly.

Do not claim tests passed unless actually executed successfully.

## 11. B1 automated acceptance requirements

### RA01 — Inspector organization

Verify applicable Construction, Geometry and Quantities views are available and correctly contextualized.

### RA02 — Nonmutating navigation

Verify tab changes and presentation-only interactions leave the committed project document unchanged.

### RA03 — Draft and preview retention

Verify navigation during existing Roof preview workflows does not commit, cancel or discard the active draft unintentionally.

### RA04 — Construction editing

Verify supported saved roof construction specifications remain editable through the appropriate controls.

### RA05 — Existing transaction safeguards

Verify Preview, Apply, Cancel, stale-preview refusal and atomic undo/redo remain functional.

### RA06 — Quantity parity

Verify Roof measurement results remain unchanged for existing accepted fixtures.

The 40 × 30 ft projected roof at 6:12 produces approximately 1,341.64 SF actual area.

The accepted 4 × 5 ft projected opening deduction fixture produces approximately 1,319.28 SF net actual area.

### RA07 — Compatible grouping

Use synthetic fixtures to verify compatible material measurements sum at full precision.

Verify incompatible saved insulation specifications are not merged into a misleading material-specific total.

### RA08 — Reference separation

Verify gross area, projected area, opening deductions and equivalent roofing squares are clearly distinguishable from additive material contributions.

Verify informational board feet do not create duplicate purchasing quantities.

### RA09 — Pending and excluded scope

Verify unresolved quantities remain explicitly unquantified.

Verify known valid contributions remain visible where compatible with the existing ledger contract.

Verify exclusions and diagnostic reasons remain accessible.

### RA10 — Units and precision

Verify supported dimension formatting and existing metric drafting behavior.

Verify display rounding does not modify stored geometry or authoritative measurements.

### RA11 — Persistence and isolation

Verify save/reopen, export/import, workspace switching, independent calibration and history.

### RA12 — Foundation protection

Verify Foundation R5.12 behavior remains unchanged.

### RA13 — No financial or schema changes

Verify no new rates, costs, waste adjustments, reporting gates, supplier requests or schema modifications are introduced.

## 12. B2 automated acceptance requirements

These requirements become active only following separate B2 implementation authorization.

### FA01 — Inspector organization

Verify applicable Construction and Geometry organization for supported Floor selections.

### FA02 — Existing construction editing

Verify supported wall, room, aperture and other affected construction properties remain editable.

### FA03 — Precision geometry

Preserve exact dimension entry, connected geometry safeguards and room topology.

### FA04 — Financial separation

Verify standard affected drafting views no longer present monetary figures.

### FA05 — Historical compatibility

Verify existing estimator calculations and historical output remain unchanged.

### FA06 — Quantity availability

Verify the Floor interface does not misrepresent unavailable authoritative quantities as zero or complete.

### FA07 — Reporting gates

Verify legacy project financial reporting remains gated.

### FA08 — Navigation and history

Verify inspector navigation is nonmutating and existing transactions retain their history behavior.

### FA09 — Persistence

Verify save/reopen, export/import and workspace isolation.

### FA10 — Specialist regression protection

Verify accepted Roof and Foundation functionality remains unaffected.

## 13. Owner practical acceptance

Use a fresh production build and isolated synthetic projects.

The owner shall review the applicable construction workflow in the local production preview.

For B1, confirm:

- Roof interface is intuitive and consistent with Foundation.
- Existing geometry creation and correction remain practical.
- Construction specifications are easy to locate after selection.
- Dependent construction controls remain discoverable.
- Advanced controls do not complicate routine work.
- Existing Preview, Apply and Cancel behavior remains understandable.
- Quantity presentation is clear and accurate.
- Pending measurements and unspecified materials are apparent.
- Save/reopen and history remain functional.
- No accepted capability has been lost.

For B2, confirm equivalent Floor usability and financial separation requirements.

Automated validation does not replace practical owner acceptance.

Do not infer individual acceptance test results from an overall approval unless explicitly supported by the owner's record.

## 14. Implementation and integration gates

This specification is not an implementation authorization.

Following owner specification approval, ChatGPT shall prepare a bounded B1 implementation instruction.

Use a separately authorized isolated feature branch from the verified staging baseline.

Before implementation, confirm:

- Exact local and remote baseline.
- Clean working tree.
- Node 22 environment.
- No conflicting writers.
- Approved implementation scope.
- Applicable stop gates.

Stop on baseline divergence, unexpected changes, material measurement discrepancies, unsupported architecture requirements or conflicts with approved product decisions.

After authorized implementation:

1. Complete targeted local validation.
2. Complete the required final candidate validation suite.
3. Publish the active feature branch and PR only when authorized.
4. Obtain exact-head successful CI.
5. Submit for independent ChatGPT review.
6. Complete owner practical acceptance.
7. Obtain explicit staging merge authorization.
8. Verify exact post-merge staging CI.
9. Synchronize the local repository by fast-forward only.

B2 requires a separate scope and implementation gate.

C.1E, C.2 and production release remain separately authorized.

## 15. Completion conditions

C.1S-B1 is complete only when the approved Roof interface requirements, preservation requirements, automated validation and owner practical acceptance are satisfied.

C.1S-B2 is complete only when its separately authorized Floor interface requirements and applicable acceptance gates are satisfied.

C.1S-B shall not be considered to have delivered authoritative consolidated material reporting or a complete Floor material ledger.

Those remain C.1E and C.2 deliverables.

No schema bump, production deployment, new dependency, infrastructure, spending or deferred construction capability is authorized.

Preserve the original C.1S-A assessment and record accepted implementation evidence without rewriting historical findings.

## R2 Roof contractor interface refinement

The owner separately authorized R2 from local R1 candidate `e29215143766ff59e659bc32576bea367126e6b8` on `feature/c1s-b1-roof-interface-alignment`. **Create roof assembly** is the primary Roof construction workflow for supported rectangular outlines. The existing Hip, Gable, Shed and Flat generator and replacement safeguards remain in force. The toolbar starts creation, the canvas traces and displays the outline and preview, and Construction hosts configuration, Preview, Apply and Cancel.

Manual rectangular and polygon roof planes remain directly accessible for complex or unsupported construction. They retain the existing placement and correction transactions. Classify edge remains accessible and Edit vertex is available in Specialist Drawing Tools. The Construction inspector prioritizes pitch and direction and progressively discloses fascia and eavestrough, soffit, and thermal insulation controls. Generated and manually traced Roof construction share the existing `measureRoof` authority and R1 quantity presentation.

R3 requires separate approval for a pre-commit manual-plane draft lifecycle. R4 requires separate approval for polygon assembly feasibility and any implementation. Foundation R5.12 and Floor remain protected. C.1S-OBS-01 records the legacy coordinate-entry rectangular Foundation generator in the properties inspector for future interface review.

D01–D07 are preserved verbatim above. The supplied R1 and R2 attachments reference S-D01–S-D04 and B1-I01–B1-I03 without their separately numbered wording. The R2 authorization directs that unavailable text be identified. The explicit R1 and R2 implementation clauses govern this candidate, and the standalone decision text remains outstanding for traceability.

See the [R2 evidence and acceptance steps](c1s-b1-roof-interface-evidence.md#r2-local-candidate). Publication, candidate CI, owner acceptance and staging integration remain separate gates.
