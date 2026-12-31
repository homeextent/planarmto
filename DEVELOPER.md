# PlanarMTO Developer & Repository Protocol

## Governing workflow

Applies to every developer and AI agent. Read README, ROADMAP, SYSTEM_BIBLE, DEVELOPER, CHANGELOG and the active milestone specification before changing files. Confirm the authorized baseline and a clean working tree. Staging is the integration branch. Main is deployed production. The numbered workflow applies to application work, which requires owner-approved scope, technical review, validation and acceptance. Follow the separate [documentation-only methodology](#proportionate-development-and-documentation-only-changes) for approved documentation work.

1. Define architecture, bounded scope and acceptance criteria. Do not expand dependencies, infrastructure, spending or release scope without authorization.
2. For application work, create a feature branch from validated staging (`feature/<increment>-<description>`). Verify branch and repository before editing.
3. Preserve local evidence and obtain independent review and owner technical disposition. Create local checkpoints only under applicable authorization. Remote publication, including a draft PR, requires separate owner authorization. Intermediate feature commits need not trigger CI.
4. Review actual CI results for exact HEAD and resolve failures. Review safeguards, regression coverage and code; passing CI is not equivalent to browser acceptance.
5. Obtain owner local production-preview acceptance for visible or interactive application changes.
6. Review all five governing root files (README, ROADMAP, SYSTEM_BIBLE, DEVELOPER, CHANGELOG) and applicable milestone documents at closure; update each wherever needed. Reconcile implemented capabilities, architecture, roadmap status, workflow, historical evidence and pending gates. Record accepted implementation/merge evidence without recursively requiring new documentation commits for every housekeeping CI. Keep Unreleased entries until separately authorized production version bump; record exact commit/run IDs, waivers, limitations and pending gates.
7. Revalidate exact final HEAD, check staging baseline and mergeability, then merge PR into staging only with owner authorization. Verify post-merge push CI and synchronize local staging.
8. Production promotion requires separate explicit authorization, release PR to main, successful CI, approved version/tag as applicable, deployment verification and live smoke tests. Never bypass protections or push directly to main. Do not trigger deployment manually from feature or staging branches.


Apply the System Bible workspace interface and material takeoff standards when organizing toolbar, inspector and quantity review. The standard lifecycle is Trace → Specify → Preview → Apply → Select → Modify. Confirm geometry during tracing and specification. Equivalent construction operations use consistent terminology, presentation, transaction controls and lifecycle behaviour across geometry origins. Reuse the creation editor when selecting saved construction. Keep quantity formatting at the display boundary and preserve unrounded stored values and subtotals. Keep purchasing-relevant grouping downstream of authoritative measurement rows and keep consolidated estimating separately gated. Every measurement capability and interface change requires a product design review against the [governing System Bible contract](SYSTEM_BIBLE.md#governing-product-design-philosophy). Specify primary construction geometry, applicable dependent systems, standard contractor inputs, automatically established relationships, advanced exceptions, and measurement integrity and acceptance safeguards. Review stays within authorized scope.

Historically, C.1C implementation was accepted at R5.12 ([PR #12](https://github.com/homeextent/planarmto/pull/12), `b4457da23c1e1aa9b899218d7b375b2af8520180`, [staging CI #206](https://github.com/homeextent/planarmto/actions/runs/45928716470)) and has since been superseded by **Foundation Option B** (Stage 2, [PR #67](https://github.com/homeextent/planarmto/pull/67) & [PR #68](https://github.com/homeextent/planarmto/pull/68)), which is the active protected Foundation baseline. The read-only C.1S-A Floor and Roof assessment is complete. The [protected C.1S-B1 Roof baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline) integrated through PR #16 and passed staging CI #214, including isolated WordPress. The **protected C.1E Floor baseline** integrated through PR #18 (`OST-B`), PR #19 (`C.1S-B2`), and [PR #20](https://github.com/homeextent/planarmto/pull/20) (`C.1E` `FLR-01`–`FLR-07C`) on December 1, 2026 at 21:54:38 EST (`3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`; tree `b5acd63dbbfb41db9c8653f23b45bfa6fe3267ec`); pre-merge [CI #226](https://github.com/homeextent/planarmto/actions/runs/46797669242) and post-merge [CI #227](https://github.com/homeextent/planarmto/actions/runs/46798601671) each passed 532 Node + 170 Chromium (702/702) and isolated WordPress integration. Separate broader local Node qualification passed 571 Node + 170 Chromium at `2fcad3221a0af4f818458636509223050ba99819`. **UTM-R1** (Unified Tape Measure & non-blocking underlay calibration, [PR #21](https://github.com/homeextent/planarmto/pull/21)) merged into `staging` on December 2, 2026 at `ab5cacd960d5c2efb08f6d14e062a0dd1c487ef3` (pre-merge [CI #46914852485](https://github.com/homeextent/planarmto/actions/runs/46914852485) & post-merge [CI #46939133597](https://github.com/homeextent/planarmto/actions/runs/46939133597), 174/174 Chromium + isolated WordPress integration). **PDF-ASSIGN-R1** (Issue #14 project-level multi-page PDF import, residential presets & verified architectural scale presets, [PR #23](https://github.com/homeextent/planarmto/pull/23)) merged into `staging` on December 2, 2026 at `49b25933235676ed1e9736de10dcfb49c467fc6d` (pre-merge [CI #46962747415](https://github.com/homeextent/planarmto/actions/runs/46962747415) & post-merge [CI #46964558741](https://github.com/homeextent/planarmto/actions/runs/46964558741), 579 Node + 176 Chromium = 755/755 + isolated WordPress integration). **RIM-ENV-R1** (Automatic Rim Joist Exterior Envelope Derivation & Unified Exterior Wall Construction Specifications, [PR #25](https://github.com/homeextent/planarmto/pull/25)) merged into `staging` on December 2, 2026 at `40614090ebe1af9865113f7b1309dc45a8c613b6` (pre-merge [CI #47015235160](https://github.com/homeextent/planarmto/actions/runs/47015235160) & post-merge [CI #47020002950](https://github.com/homeextent/planarmto/actions/runs/47020002950), 586 Node + 177 Chromium = 763/763 + isolated WordPress integration). **GABLE-ENV-R1** (Floor-Derived Exterior Gable Envelope Measurement, [PR #28](https://github.com/homeextent/planarmto/pull/28)) merged into `staging` on December 3, 2026 at `2e5b10c32c2a3d1e5fb494428fad331b12b464a7` (pre-merge [CI #47167589320](https://github.com/homeextent/planarmto/actions/runs/47167589320) / job `144471827071` & post-merge [CI #47169502064](https://github.com/homeextent/planarmto/actions/runs/47169502064) / job `144478648825`, 595 Node + 178 Chromium = 773/773 + isolated WordPress integration), followed by targeted Floor/Gable polish ([PR #30](https://github.com/homeextent/planarmto/pull/30) `c88fb4f`, [PR #31](https://github.com/homeextent/planarmto/pull/31) `099ad65`, [PR #32](https://github.com/homeextent/planarmto/pull/32) `2bc0238`). **ELEV-R1-A** (Typed Exterior Elevation workspace & PDF assignment, [PR #33](https://github.com/homeextent/planarmto/pull/33)) merged into `staging` on December 4, 2026 at `df56d3a7a8e7f9dda8c1e6b509821bede14066c9` (pre-merge [CI #47403287741](https://github.com/homeextent/planarmto/actions/runs/47403287741) & post-merge [CI #47405756864](https://github.com/homeextent/planarmto/actions/runs/47405756864) / job `145295739809`, 606 Node + 181 Chromium = 787/787 + isolated WordPress integration). **ELEV-R1-B** (Elevation surface tracing, division, openings, linear features, OST & authoritative ledger, [PR #34](https://github.com/homeextent/planarmto/pull/34)) merged into `staging` on December 6, 2026 at `d285e1917916579938fdd23d26502a267636547f` (pre-merge [CI #47683761657](https://github.com/homeextent/planarmto/actions/runs/47683761657) / job `146190549458` & post-merge [CI #47684827746](https://github.com/homeextent/planarmto/actions/runs/47684827746) / job `146193885975`, 614 Node + 182 Chromium = 796/796 + isolated WordPress integration). **ELEV-R1-C** (Elevation `Select & Move` unification, [PR #35](https://github.com/homeextent/planarmto/pull/35)) merged into `staging` on December 6, 2026 at `6f6c582aabd9fd9d39ca2a31452f87dd73be5365` (pre-merge [CI #47703866396](https://github.com/homeextent/planarmto/actions/runs/47703866396) / job `146253799542` & post-merge [CI #47704852053](https://github.com/homeextent/planarmto/actions/runs/47704852053) / job `146256922761`, 618 Node + 183 Chromium = 801/801 + isolated WordPress integration; `feature/elev-r1-c` @ `b1477cf86d66a7fb468a790241f04c8e8dc33d81` retained). **EXT-AUTH-R1-A** (Cross-Workspace Exterior Envelope Measurement Authority, [PR #36](https://github.com/homeextent/planarmto/pull/36)) merged into `staging` on December 6, 2026 at `54fc8534ff7c19d2f149814e897ad2565878c322` (pre-merge [CI #47729658762](https://github.com/homeextent/planarmto/actions/runs/47729658762) / job `146335867782` & post-merge [CI #47730866685](https://github.com/homeextent/planarmto/actions/runs/47730866685) / job `146339678221`, 623 Node + 184 Chromium = 807/807 + isolated WordPress integration; `feature/ext-auth-r1-a` @ `711cd131ee2f4c6d738f725d8daa8891637f0688` retained; owner practical acceptance PA-01–PA-05 passed). **UX-POLISH-R1** (Drafting & Drawing-Import UX Polish, [PR #37](https://github.com/homeextent/planarmto/pull/37)) merged into `staging` on December 6, 2026 at `fd5ae9e8f68137be722828c4c1c64de62c04fe04` (pre-merge [CI #47735735030](https://github.com/homeextent/planarmto/actions/runs/47735735030) / job `146355236067` & post-merge [CI #47736822817](https://github.com/homeextent/planarmto/actions/runs/47736822817) / job `146358690653`, 624 Node + 184 Chromium = 808/808 + isolated WordPress integration; `fix/elevation-rect-and-import-ux` @ `ff07e15705558230e8c5db701fa96a2256efc08c` retained). **C.2A** (Consolidated Project Takeoff Engine, Trade Packages, 4-Stage Purchasing/Waste Conversions & Sourced Manual Items, [PR #38](https://github.com/homeextent/planarmto/pull/38)) merged into `staging` on December 7, 2026 at `50a1cc5a7e93e2eeae6d72590de091c5fc720028` (pre-merge [CI #47868188215](https://github.com/homeextent/planarmto/actions/runs/47868188215) / job `146800127605` & post-merge [CI #47870722197](https://github.com/homeextent/planarmto/actions/runs/47870722197) / job `146809113618`, 631 Node + 185 Chromium = 816/816 + isolated WordPress integration; `feature/c2a-takeoff-reporting` @ `ec991dd7db5bbd5648ad4109665dd00d65b8f41c` retained; owner practical acceptance `PA-C2-01`–`PA-C2-06` passed). **C.2B** (Independent Material Catalogue & Optional Pricing, Offline Canonical Material CSV Exchange, Fixed-`<colgroup>` Alignment, Ceiling Drywall `4'×10'` Split & Trade/Row-Scoped Exports, [PR #39](https://github.com/homeextent/planarmto/pull/39)) merged into `staging` on December 7, 2026 at `ca399c00001af407c4804d350aea625cbc0d5890` (pre-merge [CI #47884069861](https://github.com/homeextent/planarmto/actions/runs/47884069861) / job `146856278923` & post-merge [CI #47890588576](https://github.com/homeextent/planarmto/actions/runs/47890588576) / job `146879432762`, 636 Node + 186 Chromium = 822/822 + isolated WordPress integration; `feature/c2b-material-catalogue-pricing` @ `a71772c079241833a32890b64805b7d8f1c401a5` retained; owner practical acceptance `PA-C2B-01`–`PA-C2B-07` passed). **C.2C** (Pre-Seeded Master Material Catalogue, Redesigned 3-Tab `Project Settings & Branding`, Updated `Quick Reference & Shortcuts`, Native Vector `jsPDF` Export & `@media print` Polish, [PR #40](https://github.com/homeextent/planarmto/pull/40)) merged into `staging` on December 7, 2026 at `bd04a8338045b50a70a9192797aece45d405bf7d` (pre-merge [CI #47941008282](https://github.com/homeextent/planarmto/actions/runs/47941008282) / job `147054205685` & post-merge [CI #47945387601](https://github.com/homeextent/planarmto/actions/runs/47945387601) / job `147069410527`, 639 Node + 187 Chromium = 826/826 + isolated WordPress integration; `feature/c2c-catalogue-and-settings` @ `1fe03441a2327adf39d467671b110cb42c5b069c` retained; owner practical acceptance `PA-C2C-01`–`PA-C2C-05` passed). **Pre-Production QA Batch 1 & 2** ([PR #41](https://github.com/homeextent/planarmto/pull/41) `040601e` & [PR #42](https://github.com/homeextent/planarmto/pull/42) `10e436d`, December 8, 2026) resolved aperture drag alignment, non-shifting `storageWarning` overlay, clearable opening inputs, Vinyl Horizontal vs. Board & Batten siding profiles, Single-Hung/Double-Hung/Awning windows, and Balanced PDF storage targeting. **UWS-GUI-15** (Platform-Wide Left Canvas Tool Palette Symmetry across Floor, Elevation, Roof & Foundation, [PR #43](https://github.com/homeextent/planarmto/pull/43)) merged into `staging` on December 8, 2026 at `7f755da13d7b05621e58d4b914b31015863da6ee` (pre-merge [CI #48154193843](https://github.com/homeextent/planarmto/actions/runs/48154193843) / job `147789036753` & post-merge [CI #48156415517](https://github.com/homeextent/planarmto/actions/runs/48156415517) / job `147796895397`, 647 Node + 190 Chromium = 837/837 + isolated WordPress integration; `feature/uws-palette-symmetry` @ `19ed6a76a298b1da45edee84501e97e0b26e7077` retained). **UWS-ANN-01** (Universal Text Label / Note Properties Popover & Multiline `280px` Word-Wrapped Pill Rendering across Floor, Elevation, Roof & Foundation, [PR #44](https://github.com/homeextent/planarmto/pull/44)) merged into `staging` on December 8, 2026 at `9b2e64a123256309bfe29754f0ac5d696c14a1bd` (pre-merge [CI #48166389204](https://github.com/homeextent/planarmto/actions/runs/48166389204) / job `147832304326` & post-merge [CI #48168605724](https://github.com/homeextent/planarmto/actions/runs/48168605724) / job `147840153785`, 647 Node + 191 Chromium = 838/838 + isolated WordPress integration; `feature/uws-ann-01-text-label` @ `d14e049add4daa33723e7bb8cf7d36792b1ced8c` retained). **UWS-SEL-01** (Universal 3-Layer `Select & Move` & Universal `V`/`T` Shortcuts across Floor, Elevation, Roof & Foundation, [PR #45](https://github.com/homeextent/planarmto/pull/45)) merged into `staging` on December 8, 2026 at `89a9bbaef9759763b60d61f11b10c86fab9911f2` (pre-merge [CI #48176832983](https://github.com/homeextent/planarmto/actions/runs/48176832983) / job `147868997845` & post-merge [CI #48178563332](https://github.com/homeextent/planarmto/actions/runs/48178563332) / job `147875052192`, 647 Node + 194 Chromium = 841/841 + isolated WordPress integration; `feature/uws-sel-01-select-move` @ `0dbe26a641fd6f79e44d3ab096cc81956fe530e0` retained). **Workspace Bar Polish & Pre-`v2.16.0` Banner Cleanup** ([PR #46](https://github.com/homeextent/planarmto/pull/46)) merged into `staging` on December 8, 2026 at `ab132a80b022b0bf90b609d859c7bb7d37c6f09f` (pre-merge [CI #48187256831](https://github.com/homeextent/planarmto/actions/runs/48187256831) / job `147905503168` & post-merge [CI #48188779626](https://github.com/homeextent/planarmto/actions/runs/48188779626) / job `147910797734`, 647 Node + 195 Chromium = 842/842 + isolated WordPress integration; `feature/uws-workspace-bar-polish` @ `11f36d5d9752f6ed5f8f4256486c21435f326e72` retained). `.github/workflows/validate.yml` now executes **19 mandatory Node suites (`566` Node tests) + `81` Chromium tests across `14` spec files (`647` CI tests total)** plus Stage 5 isolated WordPress integration (following `v2.19.0` production release [PR #79] `main` `d7bae2b`, Retail Sync UX Polish [PR #80] `staging` `2ff451a`, **Floor Wet-Room & Tile Package `WETROOM-R1`** [PR #81] `staging` `c6c3b4f` / `feature/floor-wet-room-tile-package` @ `8687b3b` / pre-merge CI [`53006959117`](https://github.com/homeextent/planarmto/actions/runs/53006959117) / post-merge CI [`53007980610`](https://github.com/homeextent/planarmto/actions/runs/53007980610), and **Floor Interior Partition Corner Rendering Decoupling** [PR #82] `staging` `f6603628fa8e82180a6943202ca93b8f692a77be` / `fix/floor-partition-corner-rendering` @ `0dbad80` / pre-merge CI [`53012357872`](https://github.com/homeextent/planarmto/actions/runs/53012357872) / post-merge CI [`53013424458`](https://github.com/homeextent/planarmto/actions/runs/53013424458), expanding the Master Material Catalogue to **`184` canonical variants** while keeping `FLR-05B` `wallMeasurements.ts` framing math untouched and preserving additive Schema `v3` and the 20-column TIG Estimating CSV handoff contract). **Revised Post–Wet-Room & Tile Priority Order (Separately Gated — non-authorizing):** (1) Deck & Porch Structural Framing (Site `C.1D` / Advanced Framing), (2) MEP Equipment & Plumbing Trim Schedules (`feature/floor-plumbing-fixtures-detail` + Floor `23_hvac_mechanical` audit), (3) Floor Stairs Landings & Turns (`feature/floor-stairs-landings`) + 2D Path-Drawn Railing Tool, and (4) Cabinetry & Architectural Millwork; Linear MEP Distribution, Fasteners & Consumables, Workflow/Drafting Convenience Tools (`feature/copy-perimeter-from-floor`, Selectable Project Framing Presets, `feature/floor-electrical-wiring-diagrams`, `UWS-DRF-01`), and Specialist/Long-Term Items (`ROOF-GEN-01`/`02`, `ROOF-DER-03`, `EXT-AUTH-R1-B`, `ELEV-R1-D`, external supplier sync / HD Price Scraper adaptation, Milestones D–F) are explicitly deferred below Priorities 1–4. **Release candidate `v2.20.0`** (`staging` `f6603628fa8e82180a6943202ca93b8f692a77be`) succeeds live production **`v2.19.0`** (`main` `d7bae2b`). Standing development principle: **protect accepted functionality, not obsolete data representations**—do not introduce legacy adoption flags, historical quantity preservation branches, or unnecessary migration infrastructure solely for development-era serialized project data. Production promotion requires separate authorization. Legacy rate profiles, `src/engine/estimator.ts`, and supplier synchronization remain preserved and isolated. [Governing architecture](SYSTEM_BIBLE.md#material-takeoff-reporting-and-pricing-boundaries). [formal acceptance and deferred-refinement register](docs/c1c-local-acceptance.md#formal-owner-acceptance).

Before implementing a new workspace, reconcile applicable [UWS-R1 requirements and adoption dispositions](docs/universal-workspace-standard.md#9-cross-workspace-adoption-register) and obtain explicit authorization for the bounded scope.

## Proportionate development and documentation-only changes

Development governance shall remain proportional to the technical risk and scope of the authorized change.

### Application changes

Preserve the established architecture, specification, implementation, independent review, validation, owner acceptance and integration requirements for application changes.

Shared measurement architecture, geometry, persistence, security and other consequential functionality remain subject to the applicable rigorous qualification procedures.

Minor isolated corrections may use a bounded specification and focused validation where appropriate, without weakening mandatory integration checks.

### Documentation-only changes

Strictly documentation-only activities use a simplified workflow:

1. Prepare the actual proposed documentation content.
2. Obtain applicable owner approval of that content.
3. Confirm the exact authorized repository baseline and clean working tree.
4. Apply the approved documentation amendments.
5. Verify the changed-path scope, document consistency, applicable references and Git whitespace.
6. Preserve the approved content in one coherent commit where practical.
7. Publish through an authorized non-destructive operation.
8. Confirm the resulting repository identity and absence of application changes.

Separate technical assessment, preliminary specification approval, historical reassessment, full local automated application testing and practical browser acceptance are not required for strictly documentation-only changes.

Do not create unnecessary evidence archives or recursive documentation checkpoints.

### Authorized direct staging documentation preservation

An explicitly owner-approved documentation-only activity may be performed directly on staging without creating an intermediate documentation branch or pull request.

This is a narrow exception to the application-development branch requirements.

The exception requires:

- Exact synchronized local and remote staging continuity before modification.
- A clean starting worktree and index.
- An explicitly approved documentation path and content scope.
- Changes limited to the approved governing Markdown documentation files.
- No application source, tests, configuration, dependencies, generated assets, workflow or infrastructure changes.
- Verification that no unrelated changes are included.
- A normal non-forced push.
- Compliance with applicable repository protection and mandatory checks.
- Preservation of main and production.

Do not bypass GitHub governance to perform documentation preservation.

If direct staging publication is not permitted by repository rules, use the appropriate authorized branch and pull-request process.

Stop if the activity requires a non-documentation modification or exceeds its approved scope.

### Documentation validation and CI

Reuse accepted application qualification where application content is unchanged.

Documentation-only validation shall focus on changed paths, approved content, applicable internal references, factual accuracy, consistency and whitespace.

Do not repeat full local application regression suites solely for documentation preservation.

Respect any automatically triggered GitHub workflows and applicable mandatory repository checks.

`.github/workflows/validate.yml` includes an owner-approved documentation-only fast-path inside the `validate` job: when every changed path in a pull request or push diff is a Markdown (`.md`) file, CI verifies Git whitespace (`git diff --check`) and reports the required `validate` check green while skipping Node, Playwright Chromium, build, PHP, and WordPress stages. Any non-Markdown change (including workflow, configuration, dependency, test, or source changes) and all manual `workflow_dispatch` runs execute the full qualification suite. Do not otherwise modify CI triggers, workflows, or branch governance without explicit owner authorization.

Mandatory GitHub check failures shall be reported and appropriately dispositioned; they shall not automatically reopen accepted application development.

### Protected workspace authority

The simplified documentation methodology does not authorize application implementation or modification of protected workspace functionality.

Owner approval remains mandatory for scope changes, application acceptance, consequential repository operations and production release.

Never commit directly to main under this exception.

## Independent local review

The Product Owner approves a bounded technical specification. The Architectural Reviewer prepares implementation instructions and the Product Owner separately authorizes execution. The Coding Agent implements, validates and preserves local evidence (`GEMINI.md` governs the active Gemini / Google Antigravity operating rules). The Architectural Reviewer independently inspects the actual unpublished source where available and reconciles it with the retained evidence. The Product Owner determines technical acceptance. Local checkpoint creation requires applicable separate authorization. Application publication, merge, staging promotion and production release remain separately gated. The Product Owner may authorize documentation preservation and publication together under the documentation-only workflow.

*(Historical note: The November 2026 pilot used ChatGPT over a private read-only local MCP connector alongside Codex; that pilot is retired and preserved only in historical evidence records below.)*

Retain portable evidence archives for historical qualification, material acceptance checkpoints and execution results that source inspection cannot recover. Preserve first-run failures and corrective dispositions. Where live inspection and durable cryptographic identities suffice, avoid duplicating full source snapshots. For C2A-P/F01, preserve both accepted archives as distinct records. Isolated WordPress integration remains a release-readiness requirement, and exact-HEAD CI and practical acceptance gates remain in force. [Development review authority](SYSTEM_BIBLE.md#development-review-authority).

## Homeextent hybrid development

The Product Owner retains product direction, scope, practical acceptance and release authority. The Architectural Reviewer coordinates architecture, specifications and independent review. The Coding Agent executes authorized local implementation, validation and repository operations. GitHub is the published technical authority.

Use commercially proportionate validation focused on the affected behavior. Reuse accepted assessments and test results for content-identical local checkpoints. Repeat qualification when a governing gate requires it or new evidence gives a concrete reason. Preserve approved checkpoints and validation evidence across conversation handoffs. Conclude substantive development reports with **Final Recommendation**, **Next Step** and **Required Owner Action**.

## Local commands

Repository: homeextent/planarmto. Local path: /media/jeremy/MEDIA/dev/repos/planarmto. Use Node 22 (CI parity). Stop previous dev/preview process with Ctrl+C before dependency installation or builds. The branch preparation example requires an authorized scope and a clean worktree. Preserve active unpublished candidates in place until their separately authorized checkpoint.

```bash
git status
git fetch origin
git switch staging
git pull --ff-only origin staging
git switch -c feature/example
```

For an existing remote feature branch, use git switch <branch> (or git switch --track origin/<branch> on first checkout), then git pull --ff-only origin <branch>. Check git log -1 --oneline against the validated candidate. Stage only intended paths and inspect git diff --cached before commit. Never use force push, hard reset, or git clean on user work without explicit authorization and preservation review.

Install locked dependencies with npm ci when needed (fresh checkout or dependency lock change); no reinstall required for unchanged dependencies in a working environment. Development server: npm run dev (port 3000, binds all interfaces). Acceptance uses the production bundle:

```bash
npm run lint && npm run build && npm run preview -- --host 127.0.0.1
```

Open http://127.0.0.1:4173 (or port shown by Vite). Local browser storage is distinct from production. Preserve real project data; use disposable fixtures/profiles for destructive or quota tests. Do not deliberately fill normal browser storage.

## CI and exact-commit verification

.github/workflows/validate.yml runs on PRs targeting staging/main, staging pushes, and manual dispatch. It uses Node 22, npm ci, TypeScript lint, all 19 mandatory Node test suites (`566` tests), production build, `npm audit --audit-level=high`, 14 Playwright Chromium spec files (`81` tests), PHP lint, PDF worker naming/reference/byte checks and Stage 5 isolated WordPress integration (`647` CI tests total). Keep tests synchronized with the active milestone and `.github/workflows/validate.yml` as the exact command authority.

```bash
npm run lint
npx --no-install tsx --test tests/*.test.ts
npm run build
npm audit --audit-level=high
npx --no-install playwright test
php -l planar-mto.php
```

The isolated WordPress integration is bash tests/wordpress-integration.sh in the configured CI environment. Do not claim actual SiteGround/browser acceptance from isolated tests.

GitHub connector commit lookup may omit push-triggered runs. Verify with GitHub CLI using the full staging merge SHA:

```bash
gh run list --repo homeextent/planarmto --branch staging --commit <merge-sha> --limit 5 --json databaseId,status,conclusion,event,url
```

Use the exact run ID to retrieve job details and logs. Do not merge against stale or queued CI. If CI discovery is blocked, report the limitation and obtain independent evidence rather than assume success.

## Architecture and storage

Historically at the DER-F checkpoint, production was v2.15.1; production `main` is currently live at **`v2.19.0`** (`d7bae2b`) with schema v3. Integrated `staging` (`f6603628fa8e82180a6943202ca93b8f692a77be`, prepared for `v2.20.0`) adds Retail Sync UX Polish (`PR #80`), Floor Wet-Room & Tile Package (`WETROOM-R1`, `PR #81`), and Floor Interior Partition Corner Rendering Decoupling (`PR #82`) atop C.1A–C.1E, Stages 1–3, Roof Option B, and `PR #73`–`#78` with additive schema v3 (zero HVAC stamp or Site deck changes; `FLR-05B` `wallMeasurements.ts` framing math untouched), and **Foundation Option B** (`PR #67`–`#68`, extended in `PR #74`, `PR #75`, and `PR #78`, superseding retired `R5.12`) is the active protected Foundation baseline. The owner accepted DER-F-R1 and R2 technically and practically across FA01–FA07 at the controlling DER-F-R2 application `ec99a1c46984eef7739a8a0ad34678e674777097`. DER-F-R2-E03 preserved that acceptance. [Roof acceptance and review evidence](docs/c1s-b1-roof-interface-evidence.md#development-v10-der-f-final-acceptance) · [Development V11 handoff](docs/coding-agent-transition.md#development-v11-handoff)

UX-HIST-01-R1 is technically and practically accepted at `8cb635cfc8ed9ea0ce90832b42b39e9b982e76eb`. Reuse its accepted qualification for content-identical preservation checkpoints and verify their paths and raw file identities. Keep exact-head CI and isolated WordPress integration distinct from local practical acceptance. Publication, staging integration and production release each require owner authorization. [UX-HIST-01 acceptance and verification](docs/c1s-b1-roof-interface-evidence.md#development-v11-ux-hist-01-final-acceptance)

Five optional typed workspaces (`floor`, `roof`, `foundation`, `elevation`, `site`) have independent geometry and calibration with shared project settings and rates. The Roof (`C.1S-B1` + Stage 3 / Option B + `CAD-EDIT-R1`), Foundation (**Option B** + `CAD-EDIT-R1` + `FND-BLK-PIER-R1`, superseding retired `R5.12`), Floor (`C.1E` + `WETROOM-R1` `PR #81` + partition corner rendering decoupling `PR #82`), Exterior Elevation (`ELEV-R1-A`–`C` + `EXT-AUTH-R1-A`), and **Site `C.1D`** (`SITE-C1D-A/B` + `SITE-POLY-R1`, `PR #75`–`#77`) specialist engines are integrated `staging` baselines; `C.1E` (`FLR-01`–`FLR-07C`) establishes the authoritative modular Floor measurement ledger (`src/engine/measurements/floor/*`, `src/components/floor/*`) with additive-only Schema `v3` fields while keeping `FLR-05B` (`wallMeasurements.ts`) and `src/engine/estimator.ts` untouched. Unquantified is not zero; assignment is not completeness. Dedicated consolidated material reporting, 4-stage purchasing conversions, waste factors, pre-seeded Master Material Catalogue (**`184` canonical variants**: `114` core retail-sync keys preserved byte-for-byte + `43` Site + `6` Foundation CMU/Piers + `21` Floor Wet-Room & Tile, zero `unmapped::`), and optional pricing (`C.2A`–`C.2C`) are integrated on `staging` while preserving legacy `canReportProjectEstimate === false`, the protected 20-column TIG Estimating CSV handoff contract, and isolated legacy rate assets. Historical legacy and unversioned records are retired and unsupported records are export-only, without automatic deletion. Explicit v2 preview migration is bounded, with a separate v3 recovery key. Do not remove historical data as part of normal development.

src/utils/storage.ts selects authenticated WordPress REST or guest localStorage. REST namespace planarmto/v1 handles project CRUD, branding and rates; WordPress project data is user-scoped. Authenticated project failures surface without guest fallback. Full document validation and provisional per-image/project budgets apply. See SYSTEM_BIBLE for governing architecture.

## Production deployment and backups

Production `main` is live at **`v2.19.0`** (`d7bae2b`, tag `v2.19.0`, [PR #79](https://github.com/homeextent/planarmto/pull/79); succeeding `v2.18.0` at `6c24d01`); subsequent production promotions (including `v2.20.0`) require separate explicit authorization. .github/workflows/deploy.yml runs on main pushes or manual dispatch; it uses npm ci, lint and build, then rsyncs planar-mto.php and dist to SiteGround over SSH port 18765 and attempts cache flush. Manual dispatch is a production operation and must only use the authorized production ref. Do not expose secret values or change hosting configuration without authorization. Verify deployment result and live PDF import, authentication, persistence and release-specific features. Live URL: https://theinnovativegroup.ca/planarmto/.

npm run build:zip creates ../../builds/planar-mto.zip relative to the repository root (verified packaging script). This is an offline backup of the selected committed release when run from a clean checkout; it is not a deployment approval. Preserve prior artifacts separately if needed, because the script replaces the existing ZIP. For a tracked-source backup, git archive -o ../planarMTO.zip HEAD. Review uncommitted/untracked data before creating wider backups. If /planarmto returns 404, investigate deployment and WordPress routing; permalink refresh is a separate administrative operation.

## Historical C.1A and Foundation R5 evidence

PR #8 merged into staging at `c1a0bf7` after documentation-only candidate `3d0830e` passed CI #40 ([run 45462442984](https://github.com/homeextent/planarmto/actions/runs/45462442984)). Post-merge staging push [run 45462698052](https://github.com/homeextent/planarmto/actions/runs/45462698052), job 138689310248, completed successfully; owner CLI and job details verified. C.1A formally complete. Production `main` remains v2.15.1 at `0423cb6`.

[R5.0A baseline stabilization](docs/c1c-functional-findings.md#r50a-formal-acceptance) passed independent review and owner acceptance at `cd782e7` on draft PR #12. The approved revised design at `1be740b` authorized R5.3–R5.5 and R5.6 automated verification at that stage. The R5.6A bounded amendment covers detachment and trace correction. The [technical register](docs/c1c-r5-technical-evidence.md) retains the interim validation and review history before formal R5.12 acceptance. C.1D is deferred. See [ROADMAP.md](ROADMAP.md).

## Evidence-driven debugging and browser regression protocol

Owner-approved governing standard (C.1B-R3.8, 2026-11-24). Applies to all future increments and all developers/AI agents.

1. Reproduce reported interactive defects in a disposable browser context with synthetic project data where possible. Record exact source commit, workflow/run, browser and reproduction sequence.
2. Capture relevant evidence: Playwright trace, screenshot, validation messages, console/page errors, persisted source geometry and event sequence as applicable. Inspect evidence before selecting a functional correction. Distinguish a failing assertion from a confirmed product defect; document test-fixture defects separately.
3. State the evidence-supported cause and make a bounded correction. When evidence is insufficient, use a clearly identified diagnostic experiment rather than present a speculative change as a verified fix.
4. Preserve the original regression assertion. Never skip, weaken, retry away or artificially delay a test solely to obtain green CI. Legitimate fixture corrections require documented evidence and equivalent or stronger assertions.
5. Verify the original regression and broader suite on the exact final commit; record unresolved cases and limitations. Browser CI complements, not replaces, owner local acceptance and production-specific smoke tests.

Playwright is an exact-pinned development-only dependency. Chromium runs against a built Vite preview; use fresh contexts and synthetic data. Run locally with npm ci, npm run build, npx --no-install playwright install chromium (when needed), then npx --no-install playwright test. CI installs Chromium with OS dependencies and retains failure screenshots/traces for seven days. Do not capture customer drawings, production credentials or private project records in CI artifacts.

Reference baseline: feature commit f5d8bef9e0ce8f5e53444b87cfb13ce9f5d7b162, CI #78 / run 45515709731, nine browser tests passed, all validation stages passed. The trace-supported delayed auto-fit correction resolved the previously failing first-vertex closure test without relaxing its assertion. This is a feature baseline, not staging integration or owner acceptance. R3.8 coverage expansion remains pending validation.

### C.1B R4-E acceptance and integration

Owner reported all ten R4-L01–L10 local acceptance checks passed on candidate `fb60747f83183016694f4c54ac2dbc609087f5e5` (2026-11-24 Toronto local date); zero failures or deferred checks reported. A07 and A08 remediation accepted. [CI #129](https://github.com/homeextent/planarmto/actions/runs/45542671356), job 138964708488, passed 127/127 tests (87 engine/contract, 40 Chromium) and all validation stages on that exact commit. Owner authorized documentation-only closeout, staging integration and post-merge CI, subject to final exact-head CI and applicable protections. Production main/v2.15.1 remains separately gated. No application changes after owner-tested source are authorized. Verify final documentation-only diff against accepted SHA, final exact-head CI, PR base and protection checks before merge. Verify post-merge staging CI; no main changes.

C.1B staging integration: owner accepted `fb60747f83183016694f4c54ac2dbc609087f5e5` (10/10 local checks; CI #129, 127/127 tests). Documentation-only head `8d707902adbf7365ef6e78a64bdab90ce634732e` passed [CI #132](https://github.com/homeextent/planarmto/actions/runs/45544873706) (127/127, job 138971962757). [PR #10](https://github.com/homeextent/planarmto/pull/10) merged into staging at `3649f546cbf0a6e19b831753181cc8616330c22c`; owner confirmed clean synchronized local staging and successful post-merge CI #133. Merge and branch identity independently verified; CI #133 is owner-reported, with exact run ID/job logs not independently retrieved because the commit lookup omits push runs. No production promotion; main remains v2.15.1 at `0423cb6`.

## Historical hybrid agent transition — 2026-11-25
Owner approved Codex local implementation with ChatGPT architecture/review. Follow [AGENTS.md](AGENTS.md) and [transition package](docs/coding-agent-transition.md). The C.1C feature branch and PR #12 preserve the original development history. Local-first validation before remote CI, exact HEAD evidence, owner acceptance and explicit staging authorization unchanged. At that checkpoint the approved R5.3 design was implemented, with independent implementation review and practical owner acceptance then pending before staging. Release remains separately gated. The guarded historical branch deletion manifest is the sole authorized exception for lease-protected deletion (not ref updates).
