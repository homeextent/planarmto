# C.1S-B1-R4 polygon Roof integration

## Authority and status

The owner approved R4-I-R1 and R4-P01–R4-P19 and authorized I1 Geometry Engine Integration only. The local starting candidate was `f7eddc1ad7eaa73c7515c6859ef96f5cf9458f02` on `feature/c1s-b1-roof-interface-alignment`. Remote staging was verified at `4f83e938439e3e023b7908fec4fb8d1f7c1283a4` and main at `0423cb605d99d32b6a537f01e7115157388b9ccd`. The Roof creation lifecycle and architectural boundaries remain as specified in [the coordinated B1 record](c1s-b-cross-workspace-interface-alignment.md). D01–D07 wording remains in that record. Standalone S-D01–S-D04 and B1-I01–B1-I03 wording remains unavailable in the supplied materials.

I1 supplies a pure geometry engine and a verified geometry contract for independent implementation review. Contractor use, production entity mapping, transaction integration, practical acceptance and publication remain pending. The accepted R2 evidence is historical, and the qualified P1 benchmarks describe the isolated experiment.

### Approved integration decisions

- R4-P10 adopts the qualified custom TypeScript solver.
- R4-P11 preserves exact geometric identities and canonical numeric realization.
- R4-P12 calls for nonduplicated authoritative ledger validation where established.
- R4-P13 starts with synchronous generation.
- R4-P14 preserves rectangular generation.
- R4-P15 sets a provisional 32 normalized vertex limit.
- R4-P16 protects immutable experimental evidence and source provenance.
- R4-P17 gates each of the four integration increments.
- R4-P18 requires verified or independently derived adapter source metadata.
- R4-P19 requires explicit coordinate-axis alignment.

P01–P09 remain the orthogonal, equal-pitch, create-only scope with explicit rejection and manual fallback, a relative eave datum, separate tracing modes under Create roof assembly, draft integrity, supported dependent construction and provisional performance limits. P06–P08 and P12–P13 govern later integration increments. I1 retains existing rectangular and manual Roof paths, protects Foundation R5.12 and Floor, uses schema v3 and keeps version v2.15.1.

## Production geometry boundary

`src/engine/measurements/polygonRoof` separates exact IEEE-754 dyadic lattice arithmetic, the source-attributed orthogonal wavefront solver, independent geometric proof, and the public verified-output boundary. `generateVerifiedPolygonRoof` returns either immutable verified geometry or a structured generation/verification diagnostic. The diagnostic messages are internal. I3 will map them to contractor-facing guidance.

The input is one axis-aligned orthogonal exterior eave ring, no holes, with uniform pitch greater than zero and no greater than 48:12 and 4–32 normalized vertices. I1 retains the 10,000 ft local span limit, 10,000,000 ft origin limit per axis, 0.0001 ft minimum edge length and clearance, and working bound of `max(64 × Number.EPSILON × local span, 1e-10 ft)`. Distinct candidate intervals within 32 times that bound and ambiguous sampled occupancy partitions reject. Supplied coordinates are preserved through exact normalization checks. Exact dyadic identities govern event ordering, boundaries and shared vertices. Output uses canonical binary64 points. Holes, diagonal or rotated input, crossings, touching, unsupported seams and numerical ambiguity produce explicit rejection. The code bounds do not certify every possible perimeter inside them.

### R4-I-S01

The confirmed perimeter and pitch are separate arguments to the verification boundary. The boundary normalizes the confirmed input afresh and requires the candidate's original perimeter, normalized ring, origin and pitch to match. The independent verifier checks realized geometry against that normalized perimeter and its recomputed error bound. It checks simple positive-area faces, containment and section coverage, source eaves, adjacency, ownership, elevations, and classifications.

Adapter-facing source IDs, axis, inward normals, support coordinates and original segment indices come from the confirmed input. Face source IDs must pass the independent proof. The boundary derives first-vertex elevations and relative vertex heights from the proven faces and source supports, rechecks shared vertices, and interns immutable point objects shared by faces, edges and the vertex list. It omits raw solver source metadata, raw vertex claims and event records from the verified contract. Returned arrays and nested records are detached and frozen. The geometry engine uses numeric local points and an explicit origin. I2 must recheck distinct vertices after world-coordinate realization and validate mapped entities through the unchanged authoritative ledger before any application transaction.

## Provenance

P0 and P1 durable manifests verified all 69 and 113 entries, respectively. P0's `oracle.sha256`, P1's `frozen.sha256`, and the accepted application source provenance also verified. Original modules are from `/media/jeremy/MEDIA/dev/experiments/planarmto-c1s-b1-r4-p1`.

| P1 source | SHA-256 original | Destination under polygonRoof | SHA-256 destination | Difference |
| --- | --- | --- | --- | --- |
| exact.mts | `645a1d3036516bef1ed13d607f64263ccf1e943dc8ffbf837bbbbb13e21210c4` | exact.ts | `645a1d3036516bef1ed13d607f64263ccf1e943dc8ffbf837bbbbb13e21210c4` | Extension only |
| solver.mts | `4774d909476396676c42da617745874d4ff69746dbd094ff1b6b6844f1299351` | solver.ts | `35024b98bf46c10aed065e7cd87918ce8150f53b9a3ed95e8003a2b46cade071` | Extension and extensionless local import |
| verify.mts | `005fa2410cd214b1730d7760d848fd07e4fb4ada3acf54ff054d0c3fa3f7a404` | verify.ts | `f5304ee9d568dd726af61a9bb792b664602b090d0ce74ae6379bf141de03f543` | Extension and extensionless type import |
| I1 source | New boundary | index.ts | `2da54837f97ca3eeae94f20899277196fdf617bc775ddae298e1b08436881268` | R4-I-S01 and structured output |

No experimental solver or independent verifier algorithm changed. The test fixture files are byte-identical copies of P0 `oracle.json`, P1 `oracle-p1.json`, and P1 `rejections.json`. P1-F07 is taken directly from the P1 oracle. The former decimal rejection remains historical, with the corrected decimal case now a mandatory positive.

| Production fixture | SHA-256 |
| --- | --- |
| p0-oracle.json | `5504c5c9b263b8548bd8074ed1f0c8125815a1d03d613c186955fd794c94787b` |
| p1-oracle.json | `f771d404d27ab6a4a34696e1728612f62ffa8dd2643162b9b3625446e9332b54` |
| rejections.json | `a0c23711c22e1e5817ae9c31644a3cded040818bfe32893330d643351db259b8` |

## Validation and next gates

I1 cases run from the existing CI Roof Node entry point, without a workflow or dependency change. The suite covers 17 frozen positives, 18 deterministic rejection cases, 130 invariance variants, qualified split and stress geometry, exact redundant-edge attribution, four original verifier mutations and the S01 metadata mutations. Deterministic reruns inside fixture cases are assertions, not additional test cases. The L fixture retains 40 LF total ridge. No updated Roof ledger, application browser or practical acceptance evidence is claimed for I1.

I2 remains separately gated for production entity mapping, exact world-coordinate collision safeguards, ledger compatibility, and validation of supported existing dependent construction contracts. I3 gates the contractor tracing workflow, preview and apply. I4 gates integrated application validation and owner practical acceptance.

Final local validation on Node 22.23.5 passed `npm run lint` and `npx --no-install tsx --test tests/roof-measurements.test.ts`. The Roof entry point ran **235/235 cases** with no skips or failures, comprising **184 I1 cases and 51 existing Roof cases**. The 18 rejection cases include P1-F07, which repeats the retained P0 near-distinct input as an explicit P1 oracle. No production build was needed for the unbundled I1 modules. The full application suite and isolated WordPress integration remain for the integrated gate. Final logs are under `/tmp/planarmto-i1`.

## R4-I2 entity and measurement integration

The owner accepted I1 `203a215c0884e0b2d443f06ea151ffb6553e2639` and authorized I2 only. Its direct parent is accepted R2 `f7eddc1ad7eaa73c7515c6859ef96f5cf9458f02`. Remote staging and main retained the I1 baselines. P0/P1 manifests and frozen oracles verified. The accepted I1 review archive verified at SHA-256 `9104e017a53e13c2de4ca5a7f7da47206d545ed16fcfca98700207c73e4cbd3c`. The I1 hashes above are historical checkpoint hashes. I2 adds a private issuer registry in `index.ts` without changing the solver, proof, immutable metadata, or frozen fixtures.

| Safeguard | Production contract |
| --- | --- |
| I2-S01 | The I1 verifier registers the exact frozen object in a private WeakSet. The adapter rejects raw output, object copies, and reconstructed objects before allocating identities. The compile-time verified type is backed by runtime issuance. |
| I2-S02 | Roof entities use canonical world feet with positive X to the right and positive Y downward. Calibration and metric or imperial input conversion occur before this adapter. `world.ts` realizes each canonical local vertex once by addition to the confirmed origin, detects collisions and checks local-coordinate roundtrip error against the existing working bound. The adapter compares normalized eave supports and endpoints against all confirmed original segments. It rejects precision loss instead of snapping. |
| I2-S03 | `adapter.ts` maps verified faces to v3 Roof planes and uses the outward normal as downslope. Pitch and first-vertex elevation come from verified geometry on the common relative datum. Both endpoints of every edge must agree with the verified elevation when evaluated against each owner plane. |
| I2-S04 | Injected allocation follows the rectangular generator convention. One key per entity supplies its entity, physical and assembly IDs. A separate prefixed Roof group unites the assembly. Identifiers are reserved across existing and newly allocated quantity IDs, Roof groups and derivation groups. Each physical interval maps once. Eaves have one plane and hips, valleys and ridges have two. |
| I2-S05 | The adapter preserves unspecified fascia, gutter and soffit-run applicability and introduces no covering, opening, insulation or purchasing specifications. Existing ledger rules determine measured, reference and pending rows. |

`buildPolygonRoofCandidate(geometry, {workspaceId, existingEntities, allocateId})` returns detached, frozen new entities and the authoritative ledger for the supplied existing Roof entities plus the new candidate. It calls `measureRoof` once. The ledger invokes unchanged topology validation internally. Failed checks return no candidate and leave the supplied entities untouched. Collision checks cover the supplied Roof workspace snapshot. I3 must provide the actual current workspace snapshot and production allocator, enforce source freshness, and preserve independent Apply-time validation.

| Acceptance | Evidence |
| --- | --- |
| I2-A01 | Verified I1 and R2 ancestry, remote refs, Node 22, both preserved manifests, frozen oracles and accepted I1 archive. |
| I2-A02–A03 | Raw, spread, cloned and altered copies reject. Collinear segments and closing corners are retained. Synthetic coordinate realization tests reject collision and non-colliding loss. A genuinely verified rectangle at a 10,000,000 ft origin rejects when interior vertices exceed the roundtrip precision bound. The frozen million-foot translated fixture passes. |
| I2-A04–A06 | Each analytical fixture checks independently derived directions, first-vertex elevation, both shared endpoint elevations, canonical object reuse, one physical ID per edge, exact owners, and default applicability. Repeated disjoint assemblies, reserved identifiers and overlap rejection are exercised. |
| I2-A07 | All 17 frozen fixtures pass existing Roof topology validation and authoritative ledger parity for full-precision projected, gross, net, four edge classes and roofing squares. Per-fixture expected and actual numbers are emitted in the focused log. The L fixture retains 40 LF total ridge. |
| I2-A08–A09 | The L opening and a fractional-location opening preserve full-precision deductions, gross and physical edge totals, and owning-plane unresolved treatment. Each edge material applicability is tested in included, unspecified and excluded states. Concave polygon soffit and insulation derivation remain subject to existing rectangular restrictions. |
| I2-A10 | Path A and Path B ledgers are deeply equal for all 17 adapter outputs. An overlapping plane, duplicate interval, missing owner, off-boundary edge, missing shared owner, reversed slope and shifted elevation produce identical diagnostics. |
| I2-A11–A12 | Existing Roof, I1, Foundation R5.12, Floor, UI, schema, dependencies and version are protected. The local candidate closes at I2. Contractor controls, Preview, Apply and cancellation are I3; integrated regression, browser qualification, WordPress integration and owner practical acceptance are I4. |

No full integration or contractor-facing availability is claimed. The S-D01–S-D04 and B1-I01–B1-I03 standalone wording remains unavailable.

Final local validation on Node 22.23.5 passed `npm run lint` and `npx --no-install tsx --test tests/roof-measurements.test.ts`: **262/262**, with 0 failed, skipped or cancelled. The unique inventory is 235 retained cases and 27 new I2 cases. Focused iterations ran the 27 adapter cases with `node --import ./node_modules/tsx/dist/loader.mjs tests/polygon-roof-adapter.test.ts`. An initial 262-case Roof run passed while TypeScript identified an unnarrowed edge type in a test. The corrected final run passed both commands. Complete logs and 17-fixture expected-versus-actual measurements are under `/tmp/planarmto-i2`. No production build was necessary because the engine has no UI import at this gate.

## R4-I3 contractor workflow integration

The local I3 increment starts at accepted I2 `9c32e37202ae7e7d7d65d84b80f6c90936c72b38`. I1 and R2 remain its direct ancestors. Both experimental manifests and frozen oracles verified again. The solver, independent verifier, entity adapter, Roof topology and ledger, project schema, Foundation R5.12 and Floor contracts remain at the accepted baseline.

| Acceptance | Implementation and focused evidence |
| --- | --- |
| I3-A01–A02 | The existing Create roof assembly tool defaults to Rectangle. Polygon is an explicit perimeter mode in the existing Construction inspector. |
| I3-A03–A06 | Trace the exterior eave with orthogonal pointer snapping or indicate a direction and enter an exact segment length. Remove the last corner or reopen the closed perimeter to correct it. Closure checks the ring and reports unsupported geometry. Polygon generation uses one confirmed positive hip pitch at a common relative eave datum. |
| I3-A07–A08 | The verified engine and I2 adapter produce a shaded canvas Preview and color-coded edge classes. Preview uses session-local keys from a reserved namespace. It retains candidate geometry only. The adapter ledger is transient and committed quantities read the saved entity set. |
| I3-A09–A10 | Apply requires the same confirmed ring, pitch, revision, project generation, Roof workspace, committed entities, reserved IDs and calibration. Apply maps the issued immutable geometry against live entities with fresh production UUIDs. The existing Roof transaction validates combined topology and commits once. |
| I3-A11–A13 | Cancel clears the trace and candidate. Tool, mode, workspace and project interruption paths check for meaningful draft work. Calibration changes require explicit perimeter reconfirmation. Unit display changes preserve canonical feet. The L-roof history case verifies that one Undo removes all 20 entities and one Redo restores them with the original identities and links. |
| I3-A14–A16 | Existing Rectangle and manual Roof regressions remain in the focused suite. I4 integrated qualification, practical acceptance and publication remain separately gated. |

### Precision boundary

A trace can be orthogonal and still fail the unchanged exact normalization guard when subtracting its world origin would lose binary64 precision. This was reproduced with an ordinary unsnapped canvas trace. I3 preserves the trace, disables Apply and explains how to retry with a Grid Snap increment that matches the plan or use manual Roof planes. No automatic rounding is applied. The positive browser fixtures exercise both pointer tracing with Grid Snap and exact imperial and metric segment entry. The off-grid browser regression covers explicit rejection and preservation of committed state.

The analytical L-roof browser benchmark exercises 1,200 SF projected area, 1,341.64 SF gross and net covering, 160 LF eaves, 75 LF hips, 15 LF valleys and 40 LF ridges. A second fixture drives exact fractional imperial and metric entry to 105 SF projected area. Preview, overlap rejection and stale-candidate rejection preserve committed construction.

### Final focused validation

Node 22.23.5 passed `npm run lint`, `npm run build` and `npx --no-install tsx --test tests/roof-measurements.test.ts` (**264/264**, comprising 262 retained and 2 new cases). `npx --no-install playwright test tests/browser/roof-interactions.spec.ts` passed **47/47**, including all 39 retained cases. An additional targeted Chromium case for project replacement passed against the same production build, bringing the unique browser total to **48/48**. The commands ran with zero retries. Logs and iteration diagnostics are under `/tmp/planarmto-i3`. The build emitted Vite's large-chunk warning. Full application qualification and isolated WordPress integration remain at I4.

For local independent review, run `npm run build` under Node 22 and then `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. Open `http://127.0.0.1:4173/` with a disposable browser profile. In a synthetic Roof workspace, open Create roof assembly → Polygon. Use matching Grid Snap or exact segment lengths to trace the L benchmark, close the perimeter, select 6:12, inspect Preview, then Apply. Compare Quantities and exercise one Undo and Redo. Owner practical acceptance remains pending.

## R4-I3.1-C1A production normalization integration

The owner approved C1A-D01 through C1A-D08 and authorized bounded local integration from I3 `63d618b051eca50f9144b7b8f120d1062b330c0e`. The accepted 40-entry isolated proof archive verified at SHA-256 `fff2f90cbd0db1fee200db8f7be69a33c6e8aee59bc5af21b2f98952d3a5ee18`. Original source matches the I3 baseline. The three production files are byte-identical transfers of the accepted proof.

- `solver.ts` preserves exact world-derived local support, event, strip and vertex identities. The numeric realization bound remains one sixteenth of the qualified working bound. Nonzero input realization error triggers an exact audit of partition ordering, occupancy and support attribution. The existing near-event cutoff remains in force.
- `world.ts` maps canonical local support ordinates to their original confirmed world values, with the original collision and round-trip checks. `adapter.ts` supplies the verified confirmed perimeter to that mapping and retains world boundary and owner-elevation checks.
- Independent verification, immutable runtime-issued provenance, authoritative topology and measurement, production entity semantics, Preview isolation, Apply freshness and atomic history remain under the existing contracts. Floor, Foundation R5.12, schema v3 and version v2.15.1 are preserved.

Node 22.23.5 passed 275 Roof cases (264 retained and 11 new). All six archived positives passed, with the original binary64 world boundary, canonical points and authoritative ledger parity. Chromium 159.0.8154.6 passed 50 Roof cases (47 unchanged cases, one strengthened replacement of the historical rejection, and two new cases). The production-build browser cases verified no-grid Preview and Apply on the captured rectangle and calibrated PDF, isolation, stale Preview rejection, and atomic Undo/Redo. Historical normalization rejection remains in the isolated proof. The captured symmetric L still rejects with the near-distinct event diagnosis. Fractional imperial and metric cases cover closed rings; OBS-20B keyboard closure and OBS-20C event representation remain open.

### Performance stop

The focused benchmark used 10 warm-ups and 30 measured calls per fixture on an AMD Ryzen 5 2600. The frozen translated F07 and P1-F08 rings demonstrably exercised the exact audit. The 32-vertex audited fixture was accepted and preserved original boundaries and ledger results.

| Fixture | Node pipeline p95 | Chromium synchronous engine, verification and adapter p95 | Chromium long tasks |
| --- | ---: | ---: | ---: |
| Archived off-grid rectangle | 2.42 ms | 4.00 ms | 0/30 |
| Audited 8-vertex asymmetric U | 6.41 ms | 7.60 ms | 0/30 |
| Audited 32-vertex staircase | 119.97 ms | 88.80 ms | 30/30, maximum 117 ms |
| Exact-normalization 32-vertex control | 102.91 ms | 60.60 ms | 3/30, maximum 70 ms |

The actual rectangle Preview through the next animation frame had 16.20 ms p95 and zero observed long tasks. The other Chromium figures above exclude UI rendering and use the production synchronous functions in the renderer. The accepted 32-vertex audited fixture violates the 50 ms main-thread objective before rendering. This triggers the C1A performance stop. The bounded changes remain available as an uncommitted implementation for independent review. No performance architecture change was attempted. I3 remains conditionally accepted, and independent review, owner practical acceptance and I4 remain pending.

## R4-I3.1-C1B exact keyboard closure

The owner approved C1B-R1-D01–D08 and supplemental D09 at `4410c7845750b90cfa9173528f29c31f95ff5a12`. D and D.1 remain intact at archive SHA-256 `05b45bc363a928f4ad6414cbb9b8eb6663dd432be6439461aa105b53d47abe4f` and `c63026f8e109089a737add368d0ac1690a422d3a99f7a6f261dd7d2eaa603548`.

The automatic polygon Roof session retains the original pointer anchor, exact signed reduced dimensions or inherited axis references, and closure evidence. A final exact closing dimension is retained separately from the ring. Explicit Close and first-node selection run one closure check. Local reconstruction and independent backward replay share the grammar and arithmetic helpers. The closed draft and Preview path both check bounded realization. Edit and Remove update the retained relationships and invalidate Preview. Display unit changes clear pending text and direction while preserving confirmed evidence.

The shared grammar recognizes the same language, and legacy callers retain their numeric behavior. Roof-only limits are 256 raw UTF-16 units, 32 digits per numeric token, 128 raw vertices, 16,384-bit reduced values or scale/coordinates, and 32,768-bit arithmetic temporaries. D09 uses the exact compound inches component before accepting. The captured legacy-admitted fraction is mathematically 12 inches and rejects without advancing the draft. Standalone `12 in` and `1 ft` both remain valid and equivalent.

Preview passes only the bounded numeric world ring and pitch to the existing generator. App, exact polygon Roof engine, independent verifier, provenance, adapter, Roof ledger and the transaction boundary are unchanged. The captured pointer-only symmetric L still rejects near-distinct events. OBS-20C remains open, and this session does not transmit exact event identities. I3 remains conditionally accepted. Historical A14 remains recorded and stress qualification remains deferred to I4. Independent source review and owner acceptance are pending.

Focused local validation used Node 22.23.5 and Chromium 159.0.8154.6. The Roof Node suite passed 287 cases, including 12 new C1B cases. The typed workspace and precision drafting suite passed 41 cases. The Roof Chromium suite passed 54 cases, including four new C1B workflows. A focused legacy parser comparison matched all 1,034 expression and entry-mode combinations. TypeScript, production build, PDF worker integrity, and whitespace checks passed. The earlier freshness-test fixture mixed an archived pointer ordinate with a keyboard-derived ordinate. The final fixture holds the pointer ordinate fixed while changing exact dimension evidence. Representative fresh rectangle Preview had 35.7 ms p95, with no long tasks in 30 samples after 10 warm-ups. The 100-frame drawing trace had 17.0 ms p95 frame intervals and no observed long tasks. Full stress qualification remains outside C1B.
