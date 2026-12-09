# C.1S-B1 — Roof local candidate review

The [Development V7 acceptance record](#development-v7-acceptance) is the current Roof interface baseline. The earlier candidate and workflow records below describe their respective checkpoints.

## Authority

The owner approved local B1 implementation and automated validation against [C.1S-B R1](c1s-b-cross-workspace-interface-alignment.md), including decisions D01–D07, S-D01–S-D04 and B1-I01–B1-I03. Baseline staging was `4f83e938439e3e023b7908fec4fb8d1f7c1283a4`, validated by [CI #210](https://github.com/homeextent/planarmto/actions/runs/45935980565). Development is isolated on `feature/c1s-b1-roof-interface-alignment`. Publication and exact-head candidate CI require separate authorization. Independent review, owner practical acceptance and staging integration are pending. The supplied R1 text contains the D01–D07 decision statements. S-D01–S-D04 and B1-I01–B1-I03 were referenced and approved by identifier, and their separately numbered statements were absent from the supplied attachments. This record preserves the supplied text and the explicit implementation clauses without reconstructing additional decision wording.

## Product design review and implementation register

The primary geometry remains traced projected roof planes, with the existing bounded rectangular skeleton generator. Openings remain explicit plane-linked deductions. Physical edge classification and explicit applicability continue to govern fascia, eavestrough and soffit runs. Independently drawn or source-derived soffit and insulation retain their saved specifications and validated dependencies. The interface uses the existing pitch, direction, scope and material controls. It makes no construction assumptions about coverage or materials. Existing bounded geometric relationships and transactions remain the only authority for automatically generated geometry. Optional elevations and source references live under Advanced geometry and source.

| Requirements | Implementation and preservation | Automation |
| --- | --- | --- |
| S01–S03, S07, R01–R04 | Construction shows the applicable saved plane, edge, opening and surface controls. Geometry exposes projected dimensions and supported resize. Drawing toolbar, exact entry and existing select/edit paths are retained. | RA01, RA04, RA10, rectangle, polygon, opening, edge and surface interaction cases |
| S04–S06, R05–R08 | Geometry keeps advanced fields collapsed until requested. The canvas generator remains mounted. Inspector editors stay mounted across views, with active edits, previews and diagnostics visible across views. Existing source invalidation, group selection and atomic Apply remain in force. | RA02–RA05, generator and derived/bulk preview cases, existing replacement and history cases |
| S08–S09, R09–R12 | The Roof-only presentation helper consumes `measureRoof` rows. It groups only matching codes, units, bases and available surface attributes, sums full precision and retains source rows. The inspector separates measured requirements, geometry references and equivalents. It displays mixed measured and pending groups, reasons, known zero and exclusions. | RA06–RA09, RA13, analytical fixture, grouping regression, quantity/rate independence and pending-soffit browser cases |
| S10, R13–R14 | Geometry and ledger views honor existing feet/metres and SF/m² display conversions. Drafting retains fractional and metric keyboard entry. Canonical geometry, unit preferences, history, ownership and schema v3 retain their existing contracts. | RA10–RA12, unit, workspace isolation, save/reopen, import/export, calibration and history regressions |
| R15 | Existing specialist boundaries remain. General irregular automatic generation, new coverings and sheathing, structural design and additional thermal/soffit automation remain deferred. Floor extraction, shared ownership, reporting and pricing are separately gated. | RA13, reporting gate regression and source diff |

The [Roof inspector](../src/components/RoofWorkspace.tsx) owns view state. The [App](../src/App.tsx) supplies the existing unit preference and keys that inspector to its workspace. The [presentation helper](../src/components/roofQuantityPresentation.ts) uses the established display conversion factors without importing Foundation-specific logic or adding ledger rows. Existing specialist input units for overhangs, thermal offsets and insulation thickness remain explicitly labelled in feet and inches. BF and SQ retain their existing equivalent units. Covering and similar measured requirements remain quantity evidence where purchasing attributes are unavailable.

The 40 × 30 ft 6:12 plane and contained 4 × 5 ft projected opening retain the raw analytical regression for 1,341.64 SF gross and 1,319.28 SF net covering at display precision. The grouping fixture uses two compatible 1.004 SF rows, presented as 2.01 SF after summation, and separates material, thickness and surface basis. An explicit pending contribution shares a group with the known measurements. The zero deduction case remains a measured zero.

## Owner practical acceptance worksheet

Use a disposable browser profile and a synthetic project in the [local production preview](http://127.0.0.1:4173/). Add a Roof workspace and retain the default Floor workspace for the isolation check. Save a local project JSON before edits where comparisons are requested.

| ID | Steps and expected result |
| --- | --- |
| A01 | Trace a rectangular Roof plane and open Construction, Geometry and Quantities. Construction exposes pitch and direction. Geometry shows projected area and supported width/depth. Quantities shows workspace-wide measurement status. |
| A02 | Set exact 40 × 30 ft, specify 6:12 and select Down. Fill a new projected width and click Quantities without applying. Return to Geometry and confirm the typed input remains while the exported geometry and undo state reflect only the last committed edit. Restore the original input before continuing. |
| A03 | Select the plane and choose Generate roof skeleton. Preview a gable, navigate through all views, then Cancel. Confirm no replacement. Preview again and Apply, then undo and redo the replacement. |
| A04 | Select a classified eave and review actual length, projected length in Geometry and applicability in Construction. Preview bulk fascia/eavestrough/soffit assignments, switch views, and verify the preview survives until Apply or Cancel. |
| A05 | Use a 40 × 30 ft hip skeleton with soffit runs included on the eaves. Select the assembly and preview a 2 ft uniform overhang. Verify 264.00 SF included. Switch views, Apply and select a derived surface. Its group editor should reopen with the saved source and group controls. |
| A06 | Derive insulation from the supported rectangular assembly. Explicitly set insets, basis, foam type, thickness and boundary confirmation. Navigate during preview, apply, then select the derived piece and verify the group controls. |
| A07 | In a separate Roof fixture set a 40 × 30 ft plane to 6:12 and draw a contained 4 × 5 ft opening with included deduction. Confirm 1,341.64 SF gross, 22.36 SF deduction, 1,319.28 SF net and 13.19 SQ as an equivalent. |
| A08 | Draw independent insulation surfaces with matching types and thicknesses, then vary the type, thickness or basis on others. Verify compatible areas group, incompatible areas separate and board feet appear under Informational equivalents. |
| A09 | Leave the pitch unspecified on a separate, disjoint plane and exclude a classified edge assembly. Verify valid covering remains visible beside pending measurements, expand measurement sources for the reason, and inspect explicit exclusions. A confirmed plane with no included opening can show 0.00 SF deduction. |
| A10 | Switch to Metric and verify geometry and ledger SF/LF conversions, keeping pitch in rise per 12. Trace 12.192 × 9.144 m and export JSON to verify the canonical 40 × 30 ft footprint. |
| A11 | Save and reopen JSON, switch between Roof and Floor, and check roof geometry, source references, settings and workspace isolation. Verify undo/redo of the latest edit before reopening. |
| A12 | Inspect the Roof quantity views after changing a local waste or rate setting. Measured quantities remain the same, and consolidated reporting stays gated. Use independent Foundation smoke checks only if desired. |

## Local validation

Local command output and failure artifacts are retained in `/tmp/planarmto-b1`. Browser assertions affected by the approved layout now visit the relevant view and scope quantity assertions to the corresponding review region. The metric drafting case separately verifies canonical feet in exported geometry. Owner acceptance requires practical review of readability, view discoverability and workflow.

Final local validation used Node 22.23.5 and npm 11.17.0. The six workflow Node suites passed **244/244** (17 persistence, 41 project document, 7 workspace lifecycle, 5 measurement contracts, 51 Roof, 123 Foundation). The full Playwright suite passed **102/102** (7 Floor, 59 Foundation, 36 Roof). TypeScript, the Vite production build, dependency audit (zero vulnerabilities), PHP syntax and bundled PDF worker integrity checks passed. The total was **346/346**, with no retries or skips in the final regression run. Chromium and locked dependencies were already available. Local isolated WordPress integration was unavailable because Docker was absent. The exact candidate must still complete authorized GitHub CI.

| Check | Command |
| --- | --- |
| TypeScript | `npm run lint` |
| Node | `npx --no-install tsx --test tests/<suite>.test.ts` for each of the six named workflow suites |
| Production build | `npm run build` |
| Dependency audit | `npm audit --audit-level=high` |
| Chromium | `npx --no-install playwright test` |
| PHP | `php -l planar-mto.php` |
| PDF worker | Workflow filename, importer reference and byte comparison checks |

## R2 local candidate

Starting candidate `e29215143766ff59e659bc32576bea367126e6b8` and its 346 local regression results remain the R1 baseline. The owner reported all five A01 checks passed, with A02 supplemental confirmation of tracing, precision dimensions, plane selection, pitch and direction, assembly generation and initial quantities. Reported 40 × 30 ft hip measurements at 6:12 were 1,200.00 SF projected, 1,341.64 SF gross and net, 13.42 SQ equivalent, and 140.00 LF eave, 90.00 LF hip and 10.00 LF ridge. R2 practical acceptance remains pending.

| Requirement | Implementation and evidence |
| --- | --- |
| R2.1 | Create roof assembly is a primary toolbar action. Existing eligible rectangle replacement and Hip, Gable, Shed and Flat tests cover the retained engine boundaries. |
| R2.2–R2.3 | Two primary trace entries select explicit plane modes. Other area tools retain their mode selector. Edit vertex is available under a disclosure with an active indicator, and Classify edge stays directly accessible. Browser cases cover interruption, correction, closure and access. |
| R2.4 | Construction shows primary plane controls and contextual Fascia and eavestrough, Soffit and Thermal insulation disclosures. Individual insets and exclusions remain accessible without resetting their inputs. Existing derivation and bulk preview tests enter the appropriate sections and retain their original behavioral assertions. |
| R2.5 | The canvas owns one generation session and renders its controls into the Roof inspector. The inspector mount is workspace-local. Tests cover both traced and selected rectangles, preview invalidation, stale source, cancellation and atomic history. |
| R2.6 | The R1 presentation helper and governing ledger are unchanged. Tests check the initial hip fixture alongside the preserved opening deduction, unresolved scope, specification grouping and rate-independence coverage. |

The shared canvas and App edits are limited to Roof tool selection and generation UI wiring. The manual-plane commit and correction path is retained. R3 and R4 remain separately gated. C.1S-OBS-01 is deferred to a future Foundation interface consistency review. Standalone S-D01–S-D04 and B1-I01–B1-I03 wording remains unavailable in the supplied attachments.

### R2 owner practical checks

Use a disposable browser profile and a synthetic Roof workspace at [the local production preview](http://127.0.0.1:4173/).

1. Choose **Create roof assembly**, trace a rectangle, and use exact dimensions to set 40 × 30 ft. Check that configuration appears in the right inspector and the outline remains on the canvas. Preview a 6:12 Hip, switch inspector views, change configuration and check Apply requires a fresh preview. Cancel and verify no committed roof.
2. Repeat and Apply the 6:12 Hip. Check the reported hip fixture quantities above, including the separation of roofing squares and physical edge references. Undo and redo the entire assembly in single steps.
3. Try **Rectangular roof plane** and **Polygon roof plane**. Check exact correction, deliberate mode interruption, polygon closure and individual selection. Existing Roof opening, Soffit area and Insulation area modes remain accessible through their selectors.
4. Select a plane and check pitch and direction appear immediately. Check that the associated construction sections can open without losing input, active previews or warnings. Select a derived surface and verify its source-group editor opens through the corresponding construction disclosure.
5. Open Specialist Drawing Tools, choose Edit vertex and collapse the disclosure. Check that active tool status remains visible and that Classify edge remains directly accessible. Save and reopen the synthetic project, and switch between it and the Floor workspace to verify isolation.

### R2 local validation

Node 22.23.5 and npm 11.17.0. Focused Chromium passed 39/39. The final workflow suite passed **349/349** (244 Node across all six suites and 105 Chromium, including 7 Floor, 59 Foundation and 39 Roof cases). TypeScript, production build, dependency audit (zero vulnerabilities), PHP syntax and PDF worker integrity checks passed. The final run used no retries or skips. Docker was absent, so isolated WordPress integration remains for exact-head CI after separately authorized publication. Local command logs are under `/tmp/planarmto-r2`.

## R4-I1 geometry engine

The owner separately authorized I1 from the accepted R2 checkpoint. The [I1 integration record](c1s-b1-r4-integration.md) records the qualified source, frozen fixtures, and verified geometry boundary. I2–I4 require separate execution authorization.

## R4-I2 entity and measurement integration

The owner accepted the I1 checkpoint and separately authorized I2. The [I2 integration record](c1s-b1-r4-integration.md#r4-i2-entity-and-measurement-integration) describes production entity mapping, authoritative ledger parity, identity safeguards and the I3 handoff.

## R4-I3 local candidate review

The [integration evidence](c1s-b1-r4-integration.md#r4-i3-contractor-workflow-integration) records the bounded Polygon mode, trace corrections, transient Preview, atomic Apply and precision rejection. The candidate remains local. Independent implementation review and separate I4 authorization are pending before integrated qualification and owner practical acceptance.

## R4-I3.1-C1A normalization and performance stop

Owner-approved C1A corrects the confirmed off-grid normalization rejection for the archived rectangular and calibrated PDF traces. The focused production-path suite passed 275 Roof Node and 50 Roof Chromium cases. The audited 32-vertex browser pipeline recorded 30 long tasks in 30 samples, exceeding the 50 ms objective. The implementation remains uncommitted at the mandatory performance stop. OBS-20B and OBS-20C remain open. Independent review and owner practical acceptance are pending, and I3 remains conditionally accepted. [Integration evidence](c1s-b1-r4-integration.md#r4-i31-c1a-production-normalization-integration).

## R4-I3.1-C1B exact keyboard closure

C1B-R1 and supplemental D09 add exact signed dimensional evidence, mixed off-grid alignment, independent replay and bounded world realization to automatic polygon Roof tracing. Existing generator, ledger, transaction and protected workspace contracts remain in place. The original exact 12-inch compound fraction rejects in the Roof path and retains its historical legacy parser result. See the [C1B integration record](c1s-b1-r4-integration.md#r4-i31-c1b-exact-keyboard-closure). I3 remains conditionally accepted and owner practical acceptance remains pending.

## Development V7 acceptance

The owner accepted C.1S-B1-UI-R1 through R3 and R3-F01, including closure of R3-OBS-01. The accepted application history is on `feature/c1s-b1-roof-interface-alignment`. The [Development V8 handoff](coding-agent-transition.md#development-v8-handoff) records the branch references and authorization gates.

| Increment | Local application checkpoint | Accepted capability |
| --- | --- | --- |
| R1 · ROOF-UI-01 and ROOF-UI-02 | `155025aceabddd04668040d69d5d9ea3a6fc8e5c` | Common rectangular and polygon pitch controls. Selection-aware Roof quantities, shared physical construction attribution and parent-plane opening deductions. |
| R2 · ROOF-UI-04 through ROOF-UI-09 | `b952ec70fa286d52ef7c4f8326470075e17b2276` | Included as the default for new Roof openings, with saved treatments preserved. Uniform depth synchronization, contextual soffit corner confirmation, visible copied-depth feedback, integrated thermal confirmation, and draft and applied assignment feedback. |
| R3 · ROOF-UI-10 and ROOF-UI-11, with F01 | `c58da0b1864064f7db4c9e92c2f5fadd102ddafa` | Committed and mixed assignment display, explicit non-target exclusions, and initial thermal insets from an unambiguous committed soffit. Saved insulation and deliberate overrides take priority. F01 reconciles affected derived soffit in the reviewed bulk applicability candidate, preserves confirmed insulation and surviving piece identities, and requires mixed-corner confirmation when applicable. Apply validates and records the complete candidate in one history transaction. |

**Owner practical verification.** R1 and R2 technical and practical acceptance is complete, including the carried-forward R1 derived construction checks. The final R3 screenshots confirmed the reference construction quantities with edge applicability specified first and soffit and insulation derived afterward.

**Independent source review.** R3-D01–D12 and F01-D01–D06 passed. The F01 correction for assigning edge applicability after soffit and insulation were committed was verified through independent implementation review and automated reproduction and regression testing. The owner accepted R3 and F01 and closed R3-OBS-01 based on the combined evidence.

**Codex-reported automated execution.** Node 22.23.5 with locked dependencies passed 484/484 prescribed Node cases, 132/132 Chromium cases and 6/6 focused F01 Chromium cases. TypeScript, production build, PHP lint, PDF worker checks and whitespace checks passed. The dependency audit reported zero vulnerabilities. Docker was unavailable for local isolated WordPress integration. The Vite bundle-size warning was nonblocking. Checkpoint preservation matched all four committed blobs to the final candidate's SHA-256 inventory and reused its validation.

The practical reference is a **40 ft × 30 ft hip at 6:12** with **2 ft physical overhang** and horizontal blown fiberglass insulation at **30 inches**.

| Reference quantity | Result |
| --- | ---: |
| Gross projected roof | 1,200.00 SF |
| Gross sloped roof | 1,341.64 SF |
| Fascia | 140.00 LF |
| Eavestrough | 140.00 LF |
| Soffit run | 140.00 LF |
| Soffit area | 264.00 SF |
| Horizontal insulation | 936.00 SF |
| Ridge | 10.00 LF |
| Hip length | 90.00 LF |

At the V7 checkpoint, automatic soffit and insulation derivation required a rectangular source footprint. Conflicting applicability within one rectangular side required manual resolution. At that checkpoint, reconciliation blocked proposals that would eliminate every derived soffit piece to preserve the saved physical overhangs. Finished soffit applicability controls the soffit quantities independently of physical overhang dimensions and the confirmed thermal boundary. [Roof construction contract](../SYSTEM_BIBLE.md#roof-construction-specifications-and-dependent-surfaces)

## Development V8 DER-B technical acceptance

The owner accepted the independent DER-B and DER-B-F01 technical reviews, closed DER-B-OBS-01 and authorized DER-B-E01. The local application checkpoint is `b24e82c62f803f303c417c03840b3ffbd470ecb2` on `feature/c1s-b1-roof-interface-alignment`. Its parent is the E06 starting baseline `b20ce310cdbd12c984622317bfd5ebd55972ab2f`. E01 verified all ten candidate paths against the refreshed SHA-256 manifest before staging, against the staged blobs and again against the committed blobs. The documentation checkpoint contains the acceptance and handoff record.

DER-B derives horizontal soffit from supported generated orthogonal assemblies and stores physical depths on source edges independently of finished applicability. The dimensional contract preserves explicit zero, V1 rectangular reconstruction and schema v3. V2 segment-associated derivation reuses the established Roof ledger and source identities. The bounded offset rejects unsupported or topology-changing geometry, including unequal depths on adjacent collinear segments. The existing rectangular thermal workflow retains uniform and individual inputs and confirmed thermal boundaries. Automatic irregular thermal derivation belongs to DER-C.

The owner confirmed that ChatGPT Development V8-08 independently inspected the live candidate through Homeextent Local Repository Access. All ten file SHA-256 identities matched the refreshed manifest exactly. DER-C is the next separately gated functional increment. The independent **Uniform thermal inset (ft)** input, individual thermal inset exceptions, explicit zero and confirmed thermal boundaries carry forward. ROOF-UI-14 remains in the DER-D sequence.

DER-B-OBS-01 reproduced a collapsed 10 ft inset on a physical-only L. Preview rejected it, while the workspace transaction and both JSON boundaries accepted it. F01 extended the committed validation path to reject the same complete specification at all three boundaries. Valid all-excluded, explicit-zero and incomplete records retain their distinct meanings. Deleting an exterior edge can leave an incomplete specification, and automatic soffit derivation requires a complete boundary.

| Validation record | Local results |
|---|---|
| DER-B baseline | 486 Node tests across six suites, 10 focused Chromium tests, TypeScript, production build, dependency audit, PHP lint and PDF worker checks passed. |
| DER-B-F01 accepted candidate | 360 Node tests across Roof, persistence, project document and workspace lifecycle suites, 3 focused Chromium tests, TypeScript, production build and whitespace checks passed. |
| E01 identity verification | Ten application and test blobs matched the validated F01 worktree. The documentation checkpoint reused application results. |

Portable evidence and original browser failure traces are preserved in the local archive `/media/jeremy/MEDIA/dev/archive/planarmto/der-b-e01`. The records include synthetic fixtures, command logs, first-run failures, corrective dispositions and the two candidate manifests.

| Preserved record | SHA-256 |
|---|---|
| `planarmto-der-b-review.tar.gz` | `57420327a20667a65d4f3ee96f90439342196229467386733ca81e0c184c2b1c` |
| `planarmto-der-b-f01-review.tar.gz` | `b617b14b5cec15ae654a1daf1020465a7308b40f1ea5ffa2400575645988631a` |
| `der-b-f01-candidate.sha256` | `53f7880183201da44e6ae01934147aacad1cb16b614f4537e2c4af8baaf0fe2b` |

The owner decision is technical acceptance. Practical production-preview acceptance, exact-head CI and isolated WordPress integration remain applicable at their later gates. Docker was unavailable for the local WordPress check. Remote publication, staging integration, production release and DER-C implementation each require separate authorization. [Development V8 handoff](coding-agent-transition.md#development-v8-handoff)

## Development V8 DER-C technical acceptance

Development V8-13 independently inspected the live corrected source, regression assertions, repository state and changed-path inventory through Homeextent Local Repository Access. All six source and test file SHA-256 identities matched the refreshed manifest. In Development V8-14 and V8-15, the owner accepted the DER-C and DER-C-F01 reviews and the 6/6 identity result, closed DER-C-OBS-01 and authorized DER-C-E01.

DER-A, DER-B, DER-B-F01, DER-B-OBS-01 and DER-B-E01 are closed. The accepted DER-C scope comprises C1 irregular thermal footprint geometry, C2 independent thermal persistence, C3 integration into the existing insulation inspector, and F01 historical metadata compatibility. F01 reproduced both V1 rectangular purposes accepting project JSON with missing corner confirmation. The corrected validator requires a boolean for V1 soffit and insulation and V2 soffit. V2 insulation retains its independent boundary confirmation and excludes corner confirmation.

The accepted local application checkpoint is `083de5e2bfb5c7cd79d028a3f7c672dc3c7ae8ac` on `feature/c1s-b1-roof-interface-alignment`. Its parent is `7832a0964ff7d93d18125490a3d5de91167a8f47`. DER-C-E01 matched the six accepted file identities in the original worktree, the staged blobs and the application commit. The subsequent documentation checkpoint retains those same application bytes.

| Codex-executed validation | Local results |
| --- | --- |
| DER-C | Node 22.23.5. All 490 Node tests across six suites and 11 focused Chromium cases passed. TypeScript, production build and whitespace checks passed. The existing Vite bundle-size warning was nonblocking. |
| DER-C-F01 | All 317 focused Roof and persistence tests passed on Node 22.23.5, including the corrected historical reopen fixtures and DER-B and DER-B-F01 regressions. TypeScript and whitespace checks passed. |
| DER-C-E01 | Reused application test evidence after verifying content identity. The local checkpoint checks ancestry, exact path inventories, relative links and whitespace. |

The original DER-C and F01 archives, both manifests, the first-run Chromium trace and a reversible two-file F01 patch are preserved at `/media/jeremy/MEDIA/dev/archive/planarmto/der-c-e01`. The archives include implementation evidence, reproduction logs, validation commands, failures and corrective dispositions. Reversing the preserved patch reconstructs the original DER-C files from the accepted application bytes. The independently verified combined manifest and archive checksums are recorded alongside the evidence.

| Preserved record | SHA-256 |
| --- | --- |
| `planarmto-der-c-review.tar.gz` | `fb5ab0a0800b6ee770d0a2455fa1995e9da828ba9c06200554883df7cd964498` |
| `planarmto-der-c-f01-review.tar.gz` | `7c5e5f1b5f7cb92f28101b60d4f28d7c75b75980b41c3cff47c35451f6cee4d3` |
| `der-c-f01-candidate.sha256` | `7faebdd12c9c4dbbf6fda53266a02b594f6d474e40523c9e47f2a17348c63658` |

Technical acceptance covers supported classified orthogonal sources. Adjacent collinear segments require equal insets, and exclusions are axis-aligned rectangles contained by the actual thermal footprint. DER-C-E01 allocated practical contractor acceptance to DER-E. At that checkpoint, isolated WordPress integration was outstanding because Docker was unavailable, and exact-head CI and applicable production-preview acceptance remained later gates. DER-D, publication, staging integration and production release each required separate authorization. [Development V9 handoff](coding-agent-transition.md#development-v9-handoff)

## Development V9 DER-D technical acceptance

The owner accepted DER-D-P01 in Development V9-07 and authorized DER-D-E01. The accepted scope includes ROOF-UI-03 and ROOF-UI-12 through ROOF-UI-14, decision records DD-D01 through DD-D17 and validation evidence DV01 through DV17. Applicable construction dimensions display in inches or millimetres and thermal exclusions in feet or metres. Canonical feet, unedited precision, existing Floor and Foundation unit behavior and non-history Roof unit switching are preserved. Manual insulation thickness requires explicit confirmation. Eligible untouched drafts with finished soffit included can initialize to an editable 16 inches before reviewed Apply. The coordinated perimeter disclosure retains bulk and individual assignments for fascia, eavestrough and finished soffit runs. Independent Soffit and Thermal insulation cards use accessible collapsible disclosures and Roof canvas accents. They show committed summaries, pending drafts and incomplete physical depths while preserving confirmed thermal boundaries and reviewed transactions.

| Review record | Result |
| --- | --- |
| V9-03 | Homeextent Local Repository Access returned `McpServerError: Session terminated`. |
| V9-04 | ChatGPT independently reviewed the portable implementation patch, Codex validation records, automated assertions and visual evidence. |
| V9-05 | Codex prepared the supplementary archive of all five working-tree files, the manifest and the repository identity receipt. |
| V9-06 | ChatGPT confirmed 5/5 full-file SHA-256 identities, matched both manifests and reproduced the candidate by applying the patch to the controlling baseline. |
| V9-07 | The owner accepted the independent technical review, approved this increment's portable review exception and authorized local evidence preservation and checkpoints. |

The accepted application is `2e2032caa867a804c8bb8d03e35761297b77f323` on `feature/c1s-b1-roof-interface-alignment`, directly after `a656fc168691b75b764df706e0075a877a89e042`. DER-D-E01 matched all five records in the worktree, the staged blobs and the committed application.

| Accepted candidate path | SHA-256 |
| --- | --- |
| `src/App.tsx` | `5364a60c5664fb80a93f485f8ea30b4bcbf6abdf1dcf3ce290c4af9b9d0da5da` |
| `src/components/HeaderBar.tsx` | `432e18ccbfc666b63d21e33226370974f553ef31b28967083a34ee80ac990f83` |
| `src/components/RoofWorkspace.tsx` | `a9d75c226f643bbb74f1a3fa699fa54a125b0d12cae435e14b9ea4af0bd83d8a` |
| `src/components/roofQuantityPresentation.ts` | `4af495a81767639a67f622a657898b1d93d15af2ddd934527d486f3b471f2a60` |
| `tests/browser/roof-interactions.spec.ts` | `e2adf3086897af0dde06c796282f6e87c85f53d4c83e6bfb1d0fb9a4b38f8d42` |

| Codex validation | Result |
| --- | --- |
| DER-D-P01 on Node 22.23.5 | 493/493 Node tests across six suites and 23/23 focused Chromium tests passed. A separate, overlapping analytical and visual run passed 2/2. |
| Additional checks | TypeScript, production build, whitespace, PHP lint and PDF worker checks passed. The audit reported zero vulnerabilities. The existing build warning was nonblocking. |
| DER-D-E01 | Reused the accepted automated results after verifying identical application content. ChatGPT reviewed the prior results and assertions as evidence. |

The originals and receipts are preserved at `/media/jeremy/MEDIA/dev/archive/planarmto/der-d-e01`. The review archive contains the portable patch, test results, commands, validation matrix and all six visual captures. The supplementary archive contains the full source files and their identity receipt. Both archived manifests match the accepted candidate manifest.

| Preserved record | SHA-256 |
| --- | --- |
| `planarmto-der-d-review.tar.gz` | `ad9e936e6cea7243cc7c3e1fb4cd7b6ecfb37a8e1192056288eb29dade3f257d` |
| `planarmto-der-d-source.tar.gz` | `bb67ed35de35f47cef48f4a6182e29d1ee01f397b8786db294f4c3ea9d3fa1fa` |
| `accepted-candidate.sha256` | `a1934c455557e17142baf347fff20ff4d31212467c21658976ff041286723f38` |

DER-D-E01 left DER-E practical contractor acceptance and coordinated closeout for later authorization. Isolated WordPress integration remained outstanding because Docker was unavailable. Remote publication, exact-head CI, staging integration and production release remain separate gates. [Development V9 handoff](coding-agent-transition.md#development-v9-handoff)

## Development V9 DER-E practical acceptance

V9-08 independently verified the live committed DER-D-E01 checkpoint, its ancestry and path inventories, the clean worktree and empty index, and all five SHA-256 identities. This followed the approved portable review of the uncommitted DER-D-P01 candidate. In V9-09 the owner accepted the checkpoint verification and closed DER-D. The accepted application is `2e2032caa867a804c8bb8d03e35761297b77f323`. DER-E-P01 used its documentation checkpoint `4e9ec40fcc11fa2ef4496f1b77d9b29317dcfb17`.

DER-E-P01 reported a fresh `npm run build` on Node 22.23.5 with existing locked dependencies, followed by `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. The served assets at `http://127.0.0.1:4173/` matched the fresh build. Limited Chromium smoke verification confirmed the initial interface, Roof drawing controls, inspector views and construction disclosures with no reported page errors or failed local requests. The existing bundle-size warning was nonblocking. Preview preparation made no application source changes, commits or publication. This historical readiness result precedes the owner workflows below.

| Owner workflow | Checklist | Disposition |
| --- | --- | --- |
| PA01 — Standard irregular Roof construction | 35/35 | Accepted. A creation 6/6, B perimeter assignments 8/8, C soffit 9/9 and D thermal insulation 12/12. |
| PA02 — Independent thermal with finished soffit excluded | 12/12 | Accepted. Perimeter visibility and scope raised as OBS-02. |
| PA03 — Construction exceptions and subsequent changes | 13/13 | Functionally accepted. Edge identification and history context raised as OBS-03 and OBS-04. |
| PA04 — Interface and dimension consistency | 12/12 | Completed with the disclosure navigation qualification in OBS-05. The rectangular inset question in OBS-06 was resolved. |

The owner completed 4/4 workflows and reported 72/72 checklist confirmations, with the qualifications in the observation register. No measurement defects were identified. In V9-20 the owner accepted principal construction functionality and authorized preservation. Usability refinements and coordinated DER-E milestone closeout remain outstanding.

**PA01.** The 40 × 30 ft orthogonal hip Roof with a 20 × 10 ft corner recess and equal 6:12 pitch measured 1,000 SF projected and approximately 1,118.03 SF gross sloped (11.18 SQ). Exterior eaves, fascia, eavestrough and soffit run each measured 140 LF. A uniform 16-inch physical overhang produced approximately 179.56 SF of horizontal finished soffit. Independent thermal insulation measured approximately 820.44 SF horizontally or 917.28 SF on the slope. The reported six-inch spray foam quantity was approximately 5,503.67 BF. The horizontal and sloped thermal results describe alternative construction states.

**PA02.** With finished soffit explicitly excluded, the standard 16-inch draft did not initialize, and physical overhang could remain unspecified. Independent thermal derivation produced approximately 736 SF at a 24-inch horizontal inset and 1,000 SF at explicit zero. Thermal Apply created neither physical overhang specifications nor finished soffit surfaces. Summaries reflected the independent specifications, and workspace isolation held.

**PA03.** The owner confirmed individual physical dimensions, including a 24-inch exception and explicit zero, with other perimeter dimensions preserved. Reviewed soffit Preview and Apply left confirmed thermal quantities and the 16-inch thermal insets unchanged. Explicit copying brought updated physical depths into the thermal draft. Preview and Cancel were nonmutating, and thermal Apply avoided duplicate surfaces. Undo and Redo restored committed specifications, save/reopen persisted them, and workspace isolation held. Working-context loss is recorded in OBS-04.

**PA04.** Imperial inches and metric millimetres preserved committed dimensions, explicit zero and incomplete input protection, with no unintended committed changes. The 40 × 30 ft rectangular Roof at 6:12 measured 1,200 SF projected, approximately 1,341.64 SF gross sloped and 140 LF exterior perimeter. A uniform 16-inch physical overhang yielded approximately 179.56 SF of finished soffit. An independent 16-inch horizontal thermal inset yielded approximately 1,020.44 SF. The owner found committed summaries useful and accepted the graphical consistency with Foundation, recognizing later Roof inspector improvements. Foundation R5.12 remains frozen. An unsuccessful Preview left the Soffit disclosure expanded with required depth missing, limiting the collapse/reopen check. The rectangular initialization question was resolved after committing soffit derivation.

The earlier DER-D validation and archive above remain applicable to the unchanged application. Exact-head CI and isolated WordPress integration remain outstanding at their applicable gates. DER-E-E01 involved documentation and identity verification. [Development V10 handoff](coding-agent-transition.md#development-v10-handoff)

### DER-E practical observation register

This register records the DER-E-E01 starting dispositions. Later dispositions appear in the [final DER-F register](#der-f-practical-acceptance-and-observation-register) and the [UX-HIST-01 acceptance record](#development-v11-ux-hist-01-final-acceptance), which closes DER-E-OBS-04.

**DER-E-OBS-01 — Closed.** The initial eavestrough discrepancy was a transcription error. The owner confirmed both eave edge length and included eavestrough were 140 LF. No implementation is required.

**DER-E-OBS-02 — Open · ROOF-UI-15.** Hide Roof perimeter construction when there is no applicable selection. Offer contextual controls for valid Roof selections and require explicit scope when ambiguous. Assignment targets must reflect the intended selected scope and preserve unrelated assemblies. The prior ChatGPT assessment found that `BulkAssemblies` receives the workspace collection and filters targets by classification. The specification must distinguish selected targets from the complete workspace validation and transaction context. Retain the complete workspace in transactions. Selected-plane and assembly semantics require technical specification.

**DER-E-OBS-03 — Open · ROOF-UI-16.** Show the corresponding canvas edge during pointer interaction or keyboard focus and keep it highlighted during field editing. Include classification and measured length. Apply this consistently to individual physical overhang depths and thermal insets using existing persistent edge identifiers. Highlighting must leave selection scope, geometry and history intact. Presentation and event handling require technical specification.

**DER-E-OBS-04 — Open, separately gated · UX-HIST-01.** Undo and Redo restore committed specifications but deselect the assembly and close relevant inspector controls. ChatGPT identified selection clearing in shared history restoration. Separately scoped assessment must consider valid selection and inspector context retention, reconciliation of removed entities, restoring displayed specifications from the historical snapshot, and discarding incompatible drafts and previews. A shared solution requires separate approval covering any affected Floor or frozen Foundation behavior. A Roof-only workaround is outside the approved direction.

**DER-E-OBS-05 — Open · ROOF-UI-17.** An unresolved required dimension prevented normal collapse/reopen during PA04. ChatGPT confirmed that the current `RoofDisclosure` review condition forces the card open and disables normal toggling. Specify navigation during unresolved input separately from active construction review. Preserve cleared fields and incomplete drafts, show unresolved feedback in the collapsed summary, keep committed construction separate and let users reopen and resume. Preserve unit conversion, invalid Preview and Apply protection, and stale-preview safeguards.

**DER-E-OBS-06 — Closed.** The owner initially omitted Apply soffit derivation. After committing soffit, the eligible untouched thermal draft initialized to 16 inches. Complete committed physical depths may initialize an eligible untouched thermal draft. Uncommitted physical drafts never initialize it. Confirmed thermal stays independent, and copying updated physical depths requires a deliberate action. The accepted behavior requires no correction or further rectangular initialization investigation.

**DER-E-OBS-07 — Open · ROOF-UI-18.** Reveal applicable Soffit inputs when finished soffit is included and reduce repeated steps. Retain one authoritative set of uniform and individual overhang controls, the eligible 16-inch draft, deliberate confirmation and independent thermal construction. Assess whether existing assignment, reconciliation and derivation functions can support a combined applicability and dimension draft, one Preview covering construction changes, geometry, corner treatments and quantities, one deliberate Apply and one history transaction with complete workspace validation. That architecture awaits technical approval. If disproportionate, assess automatically revealing or expanding Soffit after an applicable perimeter assignment, explaining the next action and retaining the separate reviewed transactions. Preserve measurement mathematics.

**DER-E-OBS-08 — Open · ROOF-UI-19.** Propose appropriate default exclusions for eligible new assemblies with clearer terminology. A conventional newly generated hip Roof may propose exterior-eave assignments and explicit exclusions on nonapplicable classified edges. The exclusion control establishes exclusions elsewhere and is optional for target-edge assignments. The specification must define eligibility, per-system behavior, selection scope, conflicts, explicit exception review and terminology for the actual target classification, including rakes where applicable. Protect deliberately confirmed exceptions and existing applicable systems, and preserve unrelated assemblies. Applicability is specific to the system and Roof type.

## Development V10 DER-F final acceptance

In V10-19, the owner accepted DER-F-R1 and DER-F-R2 technically and practically. FA01–FA07 passed, including the corrective reacceptance at the local R2 application checkpoint. DER-F-specific scope is complete. Coordinated C.1S-B1 Roof milestone closeout and integration remain pending. [Development V11 handoff](coding-agent-transition.md#development-v11-handoff)

| Development V10 checkpoint | SHA | Direct parent | Commit message |
| --- | --- | --- | --- |
| Starting documentation baseline | `b1eb3498959e74ec8c2487431e3c9f46bad3984e` | `4e9ec40fcc11fa2ef4496f1b77d9b29317dcfb17` | Record DER-E practical acceptance and Development V10 handoff |
| DER-F-R1 application | `f5baa69cf1413502982d7727fb723fd405de8630` | `b1eb3498959e74ec8c2487431e3c9f46bad3984e` | Implement DER-F Roof contractor usability refinements |
| DER-F-R2 accepted application | `ec99a1c46984eef7739a8a0ad34678e674777097` | `f5baa69cf1413502982d7727fb723fd405de8630` | Refine Roof assembly selection and residential construction workflow |

### DER-F practical acceptance and observation register

| Workflow | Result | Owner disposition |
| --- | --- | --- |
| FA01 — Contextual construction scope | PASS | Construction controls followed selected scope. Individual edge assignments remained available. |
| FA02 — Coordinated perimeter and soffit construction | PASS | The combined workflow felt more natural than the former separate transactions. The second Roof assembly remained unaffected. |
| FA03 — Graphical identification and independent thermal construction | PASS | Bounding-box reselection initially obstructed construction access. The owner completed the workflow using **Select entire roof assembly** and confirmed edge identification for individual physical overhang and thermal inset fields, a 24-inch individual overhang, explicit zero, and preservation of confirmed independent 16-inch horizontal thermal construction. |
| FA04 — Validation navigation and intelligent exclusions | PASS | Nonblocking disclosure navigation, scoped exclusions and confirmed exception protection passed. |
| FA05 — Bounding-box assembly reselection | PASS | Actual canvas selection exposed perimeter, Soffit and Thermal controls for both assemblies and kept changes isolated. |
| FA06 — Immediate construction readiness | PASS | Both generation paths selected the committed assembly, activated Construction, expanded perimeter controls and presented standard Included drafts and a 16-inch Soffit draft. Coordinated construction passed. |
| FA07 — Residential defaults and construction exceptions | PASS | The owner distinguished pending drafts from committed construction. Open eaves hid ordinary Soffit and retained Advanced physical overhang. Fascia and eavestrough stayed independent, and existing physical dimensions, confirmed thermal construction and confirmed exceptions were protected on reselection. |

**DER-F-OBS-01 resolved and practically accepted.** On R1, actual canvas windows selected all 20 irregular structural members plus six soffit surfaces, or all 13 rectangular members plus four soffit surfaces, and lost construction scope. The rectangular structural-only selection worked before soffit. R2 replaced the exact-count requirement with persistent structural membership and verified associations. Both Roofs passed actual canvas regression and owner reacceptance. The existing explicit assembly button below the Roof entity dropdown was confirmed functional.

**FA05 count observation accepted as nonblocking.** The owner saw 28 selected entities on the irregular Roof against a 26-entity reference and 17 on the rectangle, matching its reference. Both selections gave correct construction scope and isolation. The identities of the two additional irregular entities were never independently established. Additional associated construction is a plausible explanation. Verified persistent assembly scope governs acceptance.

**ROOF-UI-20 and ROOF-UI-21 accepted.** R2 selects the actual committed assembly on successful rectangular or polygon geometry Apply and activates Construction. It presents eligible residential drafts and contextual Soffit controls, with advanced physical-only access for open eaves. This resolves the later corrective scope. DER-F-R1 and R2 together resolve the earlier ROOF-UI-15 through ROOF-UI-19 work and DER-E observations 02, 03, 05, 07 and 08. DER-E-OBS-04 was separately gated at DER-F closeout and was subsequently closed under UX-HIST-01. [Governing construction methodology](../SYSTEM_BIBLE.md#accepted-der-f-roof-construction-methodology) · [UX-HIST-01 acceptance](#development-v11-ux-hist-01-final-acceptance)

### DER-F accepted decisions

C.1S-B1-DER-F-R1 and C.1S-B1-DER-F-R2 govern the accepted refinements. R1 retained contextual complete and partial scope, individually selected edge edits, transient canvas identification, compatible incomplete drafts, nonblocking disclosures and stale-proposal protection. It established combined perimeter and soffit review with a sequential fallback, per-system standard interior exclusions, confirmed exception protection and complete workspace transactions. Independent physical, finished soffit and thermal specifications, persistent identities, canonical precision, shared history boundaries and proportionate validation remain governing. R2 supersedes only the expressly approved selection, activation, default-initialization and presentation behavior.

| R2 decision | Accepted contract |
| --- | --- |
| D01 | Complete structural assembly resolution accepts verified associated soffit, thermal and opening records. |
| D02 | Partial and ambiguous selections remain conservative. Unrelated construction stays outside assignment scope. |
| D03 | Successful rectangular and polygon generation selects actual committed structural IDs. |
| D04 | Construction activates once and opens relevant perimeter and Soffit controls. |
| D05 | Ordinary Soffit follows effective applicable finished soffit inclusion. |
| D06 | Advanced physical overhang preserves independent physical-only construction. |
| D07 | Drafts, reviewed transactions, exact values and confirmed independent thermal construction retain their safeguards. |
| D08 | Corrective F21–F32 validation is proportionate and preserves F01–F20 regressions. |
| D09 | **Select entire roof assembly** stays available from an applicable generated plane or edge. |
| D10 | Eligible untouched generated hip boundaries receive per-system residential proposals and the eligible 16-inch overhang draft. |
| D11 | Enclosed, open-eave and unspecified terminology maps to the existing persisted applicability values. |
| D12 | Confirmed construction and deliberate exceptions take precedence over defaults. |

### DER-F validation and local evidence

| Reported Codex validation | R1 | R2 |
| --- | --- | --- |
| Node regression suites | 495/495 | 497/497 |
| Full Chromium | 139/139 | 144/144 |
| Focused overlapping browser cases | 3/3 | 11/11 |
| TypeScript, build, PHP lint, PDF worker, whitespace, Floor and Foundation regression coverage | Passed | Passed |
| Dependency audit | Zero vulnerabilities | Zero vulnerabilities |

R2 reported 641/641 non-overlapping Node and Chromium tests on Node 22.23.5. Focused counts overlap the full runs. Initial workflow and fixture failures were corrected and retained in the execution evidence. The existing build-size warning was nonblocking. Docker was unavailable, and isolated WordPress integration remains outstanding.

ChatGPT independently reviewed R1 source and tests and matched 7/7 identities. For R2, V10-14 reviewed source and tests, V10-15 independently matched 7/7 complete file identities and V10-17 independently verified the preserved checkpoint. ChatGPT reviewed the reported evidence and did not independently execute the automated suites or inspect the full raw logs. The accepted R2 manifest is retained once as `candidate.sha256` in the R2 implementation archive and verified again through the E03 documentation checkpoint.

| Local archive under `/media/jeremy/MEDIA/dev/archive/planarmto/` | Preserved evidence |
| --- | --- |
| `der-f-e01/` | R1 implementation receipt, candidate manifest, validation matrix, commands and diagnostics |
| `der-f-e02/` | R1 checkpoint receipt, matching hashes and preview smoke evidence |
| `der-f-r2-e01/` | R2 implementation receipt, accepted manifest, F21–F32 matrix, reproductions and diagnostics |
| `der-f-r2-e02/` | R2 checkpoint receipt, matching staged and committed hashes, isolated preview smoke and synthetic fixtures |

These archives are retained locally outside the published repository. R2 practical acceptance used `http://127.0.0.1:4186/` at `ec99a1c46984eef7739a8a0ad34678e674777097` with `npm run preview -- --host 127.0.0.1 --port 4186 --strictPort --outDir /tmp/planarmto-der-f-r2/dist-final`. The E02 receipt recorded separately verified assets and protection of the earlier R1 preview at `http://127.0.0.1:4185/`. These are historical preview checks. Optional fixtures `r2-two-roofs-constructed.json` and `r2-two-roofs-with-confirmed-thermal.json` are in the R2 E02 archive.

## Development V11 UX-HIST-01 final acceptance

The owner accepted assessment UX-HIST-01-A01 and formally accepted UX-HIST-01-R1 following technical qualification, independent review, and practical PASS dispositions for HP01 and HP02. This closes DER-E-OBS-04 and the bounded Roof and Floor history requirement. No corrective implementation or further UX-HIST-01 practical acceptance remains. The controlling application checkpoint is `8cb635cfc8ed9ea0ce90832b42b39e9b982e76eb`, **Retain valid Roof and Floor selection through workspace history**, with sole parent `c49444a78aa76704e97f51174a8c9f27962b6a7f`. UX-HIST-01-E03 preserves the acceptance in a subsequent local documentation checkpoint. [Development V11 handoff](coding-agent-transition.md#development-v11-handoff)

### Owner practical acceptance

The owner reported that “all functioned as expected” and passed both workflows against the stated acceptance criteria. The values below are expectations from the E02 synthetic fixture, and the owner reported each workflow's overall result.

| Workflow | Owner result | Prescribed fixture checks |
| --- | --- | --- |
| HP01 — Roof construction working-context retention | PASS | On one complete selected rectangular Roof assembly, change the committed uniform overhang from 16 in to 24 in using Preview and Apply. Finished soffit is expected to be 179.56 SF initially and after Undo, and 264.00 SF after Apply and Redo. The same structural selection stays active. Obsolete Apply eligibility expires, and the Soffit disclosure can be reopened. |
| HP02 — Floor property working-context retention | PASS | For a selected independent wall, commit a centreline length of 18 ft from 15 ft. Undo restores 15 ft and Redo restores 18 ft, with the same wall selected. |

### Accepted implementation and technical decisions

The shared App restore path uses a functional React selection update so toolbar and keyboard history operations reconcile the latest selection against the restored workspace. `src/engine/historySelection.ts` validates persistent IDs and applicable selection types. The existing Roof scope resolver checks that an already complete assembly still represents the same applicable structural plane membership. Roof retains the outer inspector view. A transient history revision invalidates affected editor drafts and previews, and affected Roof disclosure cards may return to their initial state. Floor's existing property controls read the restored committed values. Existing input shortcut guards and source-dependent preview, correction and highlight safeguards remain in force.

The implementation preserves the authoritative restore path, `WorkspaceSnapshot`, history and Redo stacks, transaction cardinality, persistent identities, geometry and quantity authority, workspace isolation, and save and recovery behavior. Schema remains v3 and production remains v2.15.1. Persistent documents contain no selection or inspector-history fields. Foundation R5.12 retains selection clearing and its Foundation-specific application code was untouched.

| Decision | Satisfied by |
| --- | --- |
| HIST-D01 | Existing authoritative workspace history architecture. |
| HIST-D02 | Reconciliation of the current selection after successful Undo or Redo. |
| HIST-D03 | Retention of valid individual selections. |
| HIST-D04 | Retention of valid complete multi-entity selections without expanding their IDs. |
| HIST-D05 | Clearing of invalid or partially invalid selections in full. |
| HIST-D06 | Applicable construction context resolved from restored committed state. |
| HIST-D07 | Current-selection reconciliation only. Deletion or undone creation can clear selection without restoring old selections on further history operations. |
| HIST-D08 | Invalidation of incompatible uncommitted drafts, previews and reviewed proposals, with existing source guards preserved. Comprehensive transient state and disclosure history are outside the accepted scope. |
| HIST-D09 | Existing workspace and project boundaries and reset behavior. |
| HIST-D10 | Bounded adoption in Roof and Floor, with frozen Foundation behavior preserved. |
| HIST-D11 | Existing transaction cardinality and persistence integrity. |
| HIST-D12 | Focused and full automated qualification matched to the accepted candidate. |

### Automated qualification and independent review

Codex reported the following E01 results. ChatGPT independently reviewed implementation and test source and verified identities. The test execution evidence is Codex-reported.

| Objective | Result | Coverage |
| --- | --- | --- |
| HV01 | PASS | Valid single Roof selection survives Undo and Redo. |
| HV02 | PASS | A valid complete Roof assembly stays selected through construction history operations. |
| HV03 | PASS | Restored construction values, dimensions and applicable quantities agree with the committed state. |
| HV04 | PASS | Missing or partially invalid selection clears conservatively. |
| HV05 | PASS | Incompatible drafts and proposals cannot apply against restored state. |
| HV06 | PASS | Toolbar and keyboard history use the latest selection. |
| HV07 | PASS | A valid Floor selection survives applicable property changes. |
| HV08 | PASS | Workspace and project isolation remain intact. |
| HV09 | PASS | Frozen Foundation selection clearing is preserved. |
| HV10 | PASS | Transaction cardinality and persistent document integrity remain intact. |

| E01 qualification | Codex result |
| --- | --- |
| Node runtime | 22.23.5 |
| Full Node suites | 499/499 passed |
| Full Chromium suite | 146/146 passed |
| Non-overlapping full total | 645/645 passed |
| Focused Node | 2/2 passed, included in the full total |
| Focused Chromium | 7/7 passed, included in the full total |
| TypeScript, production build, PHP lint, PDF worker and Git whitespace | Passed |
| Dependency audit | Zero vulnerabilities reported |
| Isolated WordPress integration | Outstanding. Docker was unavailable locally. |

E01 retained evidence of the original fixture failures and their corrections. Build and runner warnings were nonblocking. E02 reused the qualification after the eight working-tree files, staged contents and committed blobs matched the accepted hashes. The full automated suites were not repeated in E02.

Six identities were independently calculated from live repository source retrieval. After live retrieval stopped, ChatGPT independently calculated the Foundation and Roof browser test-file hashes from source copies transferred by the owner. Both file diffs had already undergone independent review. The owner accepted the alternative evidence-transfer method. ChatGPT subsequently confirmed the E02 checkpoint identity, its sole parent and clean repository state.

| Accepted file | SHA-256 |
| --- | --- |
| `src/App.tsx` | `097a8d81806343c5c50b00f7fed8c5e752922b46899279533bc53cb7760a966c` |
| `src/components/CadCanvas.tsx` | `2ac9dc124c322e6cfec9f122ef656a96a9777c30e87becda21edf821dc89a31e` |
| `src/components/RoofWorkspace.tsx` | `d7f7aa2e0f2706c12dc214104876ed674885f19e3efdf786f6e7a80ded5cb120` |
| `src/engine/historySelection.ts` | `8b779b01f45de74d7dc37ee4b9f473fa0fae0f4244e0a7493b5039570c8094cd` |
| `tests/browser/floor-interactions.spec.ts` | `71880beee991c5a651de3c8ff6e536d7a1cc124beb869c7c7afa54b4331b92e5` |
| `tests/browser/foundation-interactions.spec.ts` | `a4fbe5fdb5e2bf336a92975192f96bdeadf01056e6b6bf15bd0e76d967a93dc1` |
| `tests/browser/roof-interactions.spec.ts` | `5f92a74f352e907735468e012f6f13059986ffd9ddea20391cbe106ff8586759` |
| `tests/workspace-controller.test.ts` | `07b6859fdc62cc5faa68780ae47be46934b98e177006ddd849dc4f03d306bf76` |

| Local archive under `/media/jeremy/MEDIA/dev/archive/planarmto/` | Preserved evidence |
| --- | --- |
| `ux-hist-01-e01/` | `execution-receipt.md`, `candidate.sha256`, `specification-matrix.md`, `validation-matrix.md`, `initial-failures.md`, `evidence.sha256` |
| `ux-hist-01-e02/` | `execution-receipt.md`, `checkpoint.txt`, `practical-acceptance.md`, `ux-hist-01-synthetic.json`, `evidence.sha256` |

At the V11 checkpoint, independent documentation review and coordinated integration remained pending. The [Development V12 final acceptance record](#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline) records their subsequent disposition.

## Development V12 coordinated C.1S-B1 final acceptance and protected staging baseline

The product owner accepted closure of the coordinated C.1S-B1 Roof local development programme in Development V11.

ROOF-UI-01 through ROOF-UI-21, DER-A through DER-F, OST-A and its accepted corrective increments, and UX-HIST-01 are accepted within their authorized scope.

C.1S-B1-CLO-E01 published the exact accepted feature checkpoint and completed mandatory exact-candidate GitHub CI, including isolated WordPress integration.

C.1S-B1-CLO-E02 integrated the accepted feature into staging through PR #16 using a normal history-preserving GitHub merge commit.

### Controlling identities

| Record | Identity |
|---|---|
| Accepted application | `8cb635cfc8ed9ea0ce90832b42b39e9b982e76eb` |
| Accepted feature and documentation checkpoint | `c08b0509bfb2da9406d003e9e90df0861f3c42c2` |
| Previous staging | `4f83e938439e3e023b7908fec4fb8d1f7c1283a4` |
| Integrated staging application baseline | `5649520401ab4c7d6c7a57aafaffc70ec38768bd` |
| Accepted integrated content tree | `5ad16dc2fc3ba7b821c05a58eb9ca5206a49bbb8` |
| Protected main | `0423cb605d99d32b6a537f01e7115157388b9ccd` |

PR #16 merged on November 30, 2026, at 16:59:17 EST.

https://github.com/homeextent/planarmto/pull/16

The actual merge commit preserves the preceding staging commit and the exact accepted feature checkpoint as its first and second parents respectively.

The integrated content tree exactly matches the qualified accepted feature content.

### Qualification evidence

Pre-merge qualification:

- Validate PlanarMTO #213.
- Run 46518175090, attempt 1.
- Job 142199372636.
- Qualified merge-test commit `0e7c9c08de1aa157f49da0c93886c050d0a97b9a`.
- Feature-identical content tree independently verified.
- 499/499 Node and 146/146 Chromium tests passed.
- Isolated WordPress integration passed.

https://github.com/homeextent/planarmto/actions/runs/46518175090

Post-merge qualification:

- Validate PlanarMTO #214.
- Run 46522419374, attempt 1.
- Job 142214458513.
- Exact staging HEAD and checkout `5649520401ab4c7d6c7a57aafaffc70ec38768bd`.
- 499/499 Node and 146/146 Chromium tests passed.
- Combined non-overlapping total: 645/645.
- TypeScript, build, PHP syntax and PDF worker verification passed.
- Dependency audit reported zero vulnerabilities.
- Isolated WordPress integration passed.

https://github.com/homeextent/planarmto/actions/runs/46522419374

Independent ChatGPT review verified the actual merge ancestry, accepted content tree, workflow identities, checkout provenance, automated test totals, isolated WordPress results and matching clean local staging HEAD.

The full external evidence archives, detailed historical repository governance evidence and local tracking configuration were accepted from Codex-reported execution evidence. Uploaded execution receipt checksums were independently reconciled with the corresponding supplied manifests.

### Protected baseline designation

**Roof — C.1S-B1**

The accepted Roof application is established as a protected staging workspace baseline alongside Foundation R5.12.

This designation is not a new production version or project schema revision.

Preserve the accepted Roof geometry, solver, independent verification, authoritative measurement ledger, independent construction system applicability, physical overhang persistence, thermal specifications, applicable contractor interface and history safeguards.

No further coordinated Roof implementation, repeated mathematical assessment or practical acceptance is required.

Future enhancements and material defect corrections require separate owner authorization.

### Deferred scope

Preserve existing deferred requirements, including:

- ROOF-GEN-01 — Intersecting gable generation.
- ROOF-GEN-02 — Mixed hip/gable generation.
- Unsupported general irregular automatic Roof generation.
- Unsupported complex thermal automation.
- Additional specialist covering, sheathing and structural capabilities.
- OBS-20C, C2B, I4 and P1B according to existing dispositions.
- OST-C Foundation adoption.
- Deferred shared drawing import enhancement under GitHub Issue #14.

Deferred requirements do not invalidate the accepted Roof baseline.

### Subsequent development

The Universal Workspace Design & Interaction Standard, UWS-R1, governs applicable subsequent workspace specifications.

Floor development shall reconcile UWS-R1 against C.1S-B2, OST-B and applicable separately governed C.1E material measurement requirements.

No Floor implementation is authorized by this acceptance record.

Foundation R5.12 remains frozen.

Production remains v2.15.1 and project schema remains v3.

Production promotion requires separate explicit authorization.

### Evidence preservation

External archives:

- `/media/jeremy/MEDIA/dev/archive/planarmto/c1s-b1-clo-e01/`
- `/media/jeremy/MEDIA/dev/archive/planarmto/c1s-b1-clo-e02/`

V12-OBS-01, historical PR description correction, is closed.

The previous administrative documentation timing difference is reconciled through this final acceptance record.
