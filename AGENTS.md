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

Roof C.1S-B1 is a protected accepted staging workspace at integrated application baseline `5649520401ab4c7d6c7a57aafaffc70ec38768bd`. PR #16 integrated the accepted Roof interface, DER-A through DER-F, OST-A and UX-HIST-01. Exact pre-merge CI #213 and staging CI #214 passed, including isolated WordPress integration. [Protected Roof staging baseline](docs/c1s-b1-roof-interface-evidence.md#development-v12-coordinated-c1s-b1-final-acceptance-and-protected-staging-baseline)

Foundation R5.12 remains frozen. Preserve existing Floor functionality, accepted Roof authority, schema v3, supplier synchronization, rates and historical labour data. Production remains v2.15.1 and production promotion requires separate authorization. OBS-20C remains open and deferred, C2B is deferred unless practical need is demonstrated, and I4 and P1B remain deferred.

Reconcile applicable [UWS-R1 requirements](docs/universal-workspace-standard.md) before future workspace specifications. Reconcile C.1S-B2, OST-B and applicable C.1E requirements before coordinated Floor development. Floor implementation, OST-C Foundation adoption and deferred shared drawing import under Issue #14 retain their separate gates. [Roadmap](ROADMAP.md#next-authorization-gates)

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
