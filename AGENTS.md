# PlanarMTO — coding agent instructions

## Read first
Read the five governing root documents and the [formal acceptance and deferred-refinement register](docs/c1c-local-acceptance.md#formal-owner-acceptance). Review the coordinated C.1C specification, R5 technical evidence and coding agent transition record for applicable historical context. Do not infer authorization from roadmap entries.

## Product and authority
Apply the [governing product design philosophy](SYSTEM_BIBLE.md#governing-product-design-philosophy) to all measurement, reporting and optional material pricing work. Owner decides construction inputs, defaults, scope, acceptance and releases. ChatGPT prepares architecture and specifications and independently reviews approved source. Codex implements, tests, preserves evidence and executes repository operations within explicit owner authorization. Private read-only MCP access supports ChatGPT review of unpublished local work and grants no implementation, commit, push, merge or deployment authority. [Independent local review](DEVELOPER.md#independent-local-review). Existing engines are quantity authority. No silent structural assumptions, inferred excavation/backfill, duplicate scope, missing-as-zero, unapproved pricing or schema migration. Preserve source geometry, canonical feet, stable identities, explicit scope, full precision, history and persistence. Prefer existing modules to new dependencies.

Every measurement capability and interface change requires a product design review against the [governing System Bible contract](SYSTEM_BIBLE.md#governing-product-design-philosophy). Specify primary construction geometry, applicable dependent systems, standard contractor inputs, automatically established relationships, advanced exceptions, and measurement integrity and acceptance safeguards. Review stays within authorized scope.

## Git and safety
Retain integrated feature branches as historical references. Confirm clean local state and exact remote head before authorized repository operations. Use fast-forward-only synchronization and normal non-forced publication. Preserve user changes. No reset, clean, destructive data migration, merge, deployment, secrets access, new infrastructure, spending, dependency or version changes without express authorization. Publish the active feature branch only with authorization and after applicable validation. Do not use GitHub CI as primary debugging. No parallel coding agents on the same working tree. Historical branch cleanup requires the transition document’s exact-SHA guarded manifest. Preserve unmerged work and use disposable WordPress and project data for tests.

Do not perform application development directly on staging or main. Strictly documentation-only changes may be committed and published directly to synchronized staging when explicitly approved by the product owner and performed under the [documentation-only safeguards in DEVELOPER.md](DEVELOPER.md#authorized-direct-staging-documentation-preservation). This exception does not authorize application, test, workflow, configuration, dependency or infrastructure changes. Never commit directly to main.

## Validation and evidence
For application qualification, use Node 22 and locked npm dependencies. Read .github/workflows/validate.yml as current test command authority. Run lint, all six node test suites, build, audit, Chromium Playwright, PHP lint and PDF worker checks; isolated WP integration when environment permits. Report missing environment capability rather than assume pass. Accepted baseline 289 tests (212 Node + 77 Chromium) at cd782e7, CI #188. R5.0A is accepted. The R5.1–R5.2 development baseline is 296 tests (213 Node + 83 Chromium) at 785edbc, CI #190. The validated R5 technical baseline is 307 tests at 7ac4dd9, CI #192. Do not remove, skip or weaken tests to obtain green; if product contract changes, document and replace superseded UI assertions with equivalent or stronger behavioral assertions, preserve mathematical regressions. Reproduce defects with synthetic data and traces; distinguish operator confusion, test fixture error and product defect. Save evidence locally with no private plans or secrets. No automatic retries to hide failures. Application integration requires final exact-head CI, applicable owner visual acceptance in the production preview and explicit staging merge approval. Documentation-only work uses the approved scope, reference, consistency and whitespace checks and respects triggered CI. Review five root docs at each milestone closure.

## Current checkpoint and authorization gates

Floor `C.1E`, Roof `C.1S-B1` and Foundation `R5.12` are the three protected accepted staging workspace baselines:

- **Foundation `R5.12`** — **frozen** (`PR #12`, staging `b4457da23c1e1aa9b899218d7b375b2af8520180`, CI #206).
- **Roof `C.1S-B1`** — **protected** (`PR #16`, staging `5649520401ab4c7d6c7a57aafaffc70ec38768bd`, CI #213 & #214). [Protected Roof staging baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline)
- **Floor `C.1E`** — **protected** (`PR #18` OST-B, `PR #19` C.1S-B2, and [PR #20](https://github.com/homeextent/planarmto/pull/20) C.1E `FLR-01`–`FLR-07C`, merged December 1, 2026 at 21:54:38 EST at staging `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`, identical content tree `b5acd63dbbfb41db9c8653f23b45bfa6fe3267ec`). Exact pre-merge CI #226 (run `46797669242`, job `143175673418`, merge-test `7ae6e58822dbcf65946d7250d2b4e2c88fc9f4ef`) and post-merge CI #227 (run `46798601671`, job `143178899674`) each passed 532 Node + 170 Chromium (702/702) plus isolated WordPress integration. [Development V13 handoff](docs/coding-agent-transition.md#development-v13-handoff-c1e-floor-closeout)
- **Unified Tape Measure (`UTM-R1`)** — **integrated** ([PR #21](https://github.com/homeextent/planarmto/pull/21), merged December 2, 2026 at staging `ab5cacd960d5c2efb08f6d14e062a0dd1c487ef3`, pre-merge CI run `46914852485` & post-merge CI run `46939133597`, 174/174 Chromium + isolated WordPress integration; `feature/utm-r1-unified-tape-measure` @ `4f5b6238ac2ba6319a4f44c63e84499e60c687d8` retained).
- **Project-Level Drawing Import & Scale Calibration (`PDF-ASSIGN-R1`, Issue #14)** — **integrated** ([PR #23](https://github.com/homeextent/planarmto/pull/23), merged December 2, 2026 at staging `49b25933235676ed1e9736de10dcfb49c467fc6d`, pre-merge CI run `46962747415` & post-merge CI run `46964558741`, 579 Node + 176 Chromium = 755/755 + isolated WordPress integration; `feature/pdf-assign-r1` @ `0244b4d6528e7f458f28f741053a0d83c6a31a6e` retained).
- **Rim Joist Exterior Envelope Derivation & Unified Exterior Wall Construction Specifications (`RIM-ENV-R1`)** — **integrated** ([PR #25](https://github.com/homeextent/planarmto/pull/25), merged December 2, 2026 at staging `40614090ebe1af9865113f7b1309dc45a8c613b6`, pre-merge CI run `47015235160` & post-merge CI run `47020002950`, 586 Node + 177 Chromium = 763/763 + isolated WordPress integration; `feature/rim-env-r1` @ `81d238f1da3553827a9bd43c9bc4158047140de6` retained). `.github/workflows/validate.yml` executes 9 Node suites (`586` Node tests) + `177` Chromium tests (`763` CI tests total).

Preserve accepted Floor, Roof and Foundation authority, `src/engine/estimator.ts`, schema `v3`, supplier synchronization, rates and historical labour data. **Standing development principle (protect accepted functionality, not obsolete data representations):** PlanarMTO remains under active product development with no existing customer project inventory requiring backward compatibility; do not introduce legacy adoption flags, historical quantity preservation branches, or unnecessary migration infrastructure solely to preserve development-era serialized representations. Production `main` remains `v2.15.1` (`0423cb605d99d32b6a537f01e7115157388b9ccd`) and production promotion requires separate authorization. OBS-20C remains open and deferred, C2B is deferred unless practical need is demonstrated, and I4 and P1B remain deferred.

Reconcile applicable [UWS-R1 requirements](docs/universal-workspace-standard.md) before future workspace specifications. Revised owner priority sequence: (1) ~~C.1E documentation closeout~~ *(complete)*, (2) ~~Unified Tape Measure functional restoration (`UTM-R1`)~~ *(complete)*, (3) ~~Issue #14 multi-page PDF import & presets (`PDF-ASSIGN-R1`)~~ *(complete)*, (4) ~~Rim Joist Exterior Envelope Band (`RIM-ENV-R1`)~~ *(complete)*, (5) **C.2 consolidated material reporting** *(next)*, (6) C.2 purchasing conversions, stock requirements, material catalogue & optional pricing, and (7) integrated acceptance and separately authorized production promotion. `OST-C`, `ROOF-DER-03`, Site `C.1D` and future material extensions retain their separate gates. [Roadmap](ROADMAP.md#next-authorization-gates)

## Development execution and resource efficiency

- Use repository documentation as the authoritative source of project context.
- Follow mandatory reading requirements, but avoid repeatedly reviewing unchanged documentation within the same session.
- Limit repository analysis to the approved implementation scope.
- Use commercially proportionate validation. Run targeted tests during development and the prescribed suite for application milestones, shared architecture changes and integration gates. Reuse accepted validation for a content-identical application checkpoint and check documentation-only closeout with path, identity and whitespace checks.
- Summarize successful command output. Preserve complete diagnostic logs locally and inspect relevant excerpts when required.
- Avoid reinvestigating resolved issues unless new evidence warrants reconsideration.
- Prefer concise progress reports and consolidated implementation summaries. Preserve verified checkpoints and evidence across conversation handoffs. Conclude substantive development reports with Final Recommendation, Next Step and Required Owner Action.
- Avoid unnecessary parallel agents, duplicated analysis and redundant test execution.
- Resource efficiency must not supersede correctness, security, data integrity, regression coverage or existing authorization requirements.

### CI monitoring and resource efficiency

- Delegate CI monitoring to `gh run watch` with a 60-second polling interval.
- Avoid frequent model-driven CI status queries.
- Where terminal polling is necessary, use the longest practical wait interval.
- Retrieve concise CI conclusions on success.
- Retrieve relevant failed-step logs only when failures occur.
- Avoid importing complete successful CI logs into the model context.
- Do not repeatedly analyse unchanged CI status.
- Preserve exact-candidate CI verification at all required acceptance gates.
