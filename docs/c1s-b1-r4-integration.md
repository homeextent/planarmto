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
