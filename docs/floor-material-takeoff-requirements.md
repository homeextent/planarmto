# PlanarMTO — Floor Material Takeoff Requirements Register (`FMTO-R1`)

**Standard:** `FMTO-R1` (Southern Ontario / Canadian Residential Above-Foundation Standard)  
**Authority:** Owner-approved governing requirements for Floor `C.1E` Authoritative Measurement Ledger  
**Related Authority:** `SYSTEM_BIBLE.md`, `ROADMAP.md`, `docs/universal-workspace-standard.md` (`UWS-R1`), `docs/floor-workspace-architecture.md`

---

## 1. Binding Product & Mathematical Decisions

1. **Canonical Units & Full Precision:** All internal calculations use canonical decimal feet (`LF`, `SF`, `EA`, plus explicitly tagged non-additive informational `BF`) with full IEEE-754 floating-point precision. Presentation rounding occurs only at display boundaries (≤2 decimals for lengths/areas; whole integers for `EA` counts).
2. **Framing Studs & Plates (Families 03–04):** Physical wall linear footage, bottom + double-top plate linear footage (`3 × wall length`, `floor.wall.plates.lf`), and wall studs (`floor.wall.studs.count`, with automatic 4.5" plate-deduction precut/stock length resolution and provenance breakdown) are emitted as primary measured rows in the Floor bill-of-materials schedule. The Informational / Rule-Based container is reserved strictly for non-additive volume equivalents (e.g., spray foam board feet `BF` when `SF` is already quantified).
3. **Housewrap Opening Deductions (Family 07):** `floor.wall.exterior.housewrap.sf` reports net exterior wall area deducting hosted openings so sheathing, housewrap, and cladding remain mathematically aligned.
4. **Rate, Waste & Financial Independence (`UWS-MEA-08`):** The `C.1E` Floor ledger emits zero monetary figures, unit prices, labour rates, or purchasing waste factors. `src/engine/estimator.ts` remains untouched as the backward-compatible legacy estimating engine.
5. **Cross-Workspace Duplicate Prevention (`UWS-MEA-05`):** Floor `C.1E` emits zero foundation concrete/footing/slab rows (Foundation `R5.12` owns `C.1C`), zero roofing/soffit/fascia/eavestrough/attic rows (Roof `C.1S-B1` owns `C.1B`), and zero site hardscape/utility trenching rows (Site `C.1D`). `Slab-on-Grade` floor platforms emit explicit Foundation-owned exclusion status rather than wood joists.

---

## 2. FMTO-R1 22 Material Families Register

| Family | Title | Primary Unit(s) | Scope & Delivery Stage |
|---|---|---|---|
| **01** | Floor Platform — Subfloor Sheathing (`3/4"` T&G OSB) | `SF` | Closed exterior shell footprint (or `excluded` on Slab-on-Grade) · `FLR-04` |
| **02** | Floor Platform — Joists / I-Joists / Floor Trusses & Rim Board | `SF`, `LF` | Platform framing footprint + rim board LF (excluded on Slab-on-Grade) · `FLR-04` |
| **03** | Exterior Wall Framing (Plates & Informational Studs) | `LF`, `EA` (info) | Bottom + double-top plates (`3 × LF`) + informational stud count · **`FLR-02`** |
| **04** | Interior Wall Framing (Partitions, Wet, Bearing, Garage Separation) | `LF`, `EA` (info) | Grouped by `2x4` / `2x6` & spacing; plates (`3 × LF`) + informational studs · **`FLR-02`** |
| **05** | Structural Beams, Columns & Opening Headers | `LF`, `EA` | Beam LF, column EA, opening header span LF · `FLR-06` / `FLR-07` |
| **06** | Exterior Wall Sheathing (`7/16"` OSB) | `SF` | Net exterior wall area deducting hosted openings · **`FLR-02`** |
| **07** | Weather-Resistive Barrier (Housewrap / Air Barrier) | `SF` | Net exterior wall area deducting hosted openings · **`FLR-02`** |
| **08** | Exterior Cladding & Siding | `SF` | Net exterior wall area grouped by cladding spec (`vinyl_siding`, `brick_veneer`, `fiber_cement`, `stucco`) · **`FLR-02`** |
| **09** | Wall Cavity Thermal Insulation | `SF`, `BF` (info) | Net cavity SF grouped by spec + non-additive informational `BF` for spray foam · **`FLR-02`** |
| **10** | Acoustic / Sound Batt Insulation | `SF` | Net interior wall acoustic batt SF · **`FLR-02`** |
| **11** | Floor Cavity Insulation (Cantilever / Unheated) | `SF`, `BF` (info) | Explicit room floor insulation SF (+ informational `BF` for foam) · `FLR-04` |
| **12** | Interior Wall Drywall (`1/2"`, `5/8"` Type X, Moisture) | `SF` | Net wall drywall SF (1 face exterior, 2 faces interior) grouped by board spec · **`FLR-02`** / `FLR-05` |
| **13** | Ceiling Drywall & Resilient Channel | `SF`, `LF` (info) | Net room ceiling SF by board spec & ceiling type + resilient channel · `FLR-05` |
| **14** | Interior Paint / Primer Surface Area | `SF` | Net paintable wall & ceiling surface area (without gallon/coat waste rules) · `FLR-05` |
| **15** | Finish Flooring (by Room Material) | `SF` | Net interior room polygon area grouped by `FloorFinish` · `FLR-05` |
| **16** | Baseboard & Interior Casing Trim | `LF` | Net baseboard LF deducting doors & cased openings + interior casing LF · `FLR-05` / `FLR-06` |
| **17** | Exterior Window & Door Trim | `LF` | Exterior trim LF grouped by spec (`fin`, `brickmold`, `capping`, `brickmold_subsill`) · `FLR-06` |
| **18** | Windows Schedule | `EA`, `SF` | Grouped by `W × H × style × finish`, physical net opening SF (no pricing floor) · `FLR-06` |
| **19** | Doors & Openings Schedule | `EA` | Grouped by door/opening type & `W × H` + hardware sets · `FLR-06` |
| **20** | Stairs, Guardrails & Handrails | `EA`, `LF` | Flight count, riser count, guard/handrail LF · `FLR-07` |
| **21** | Electrical, Lighting, Fans & Safety Fixtures | `EA` | Grouped counts by fixture type & panel amperage breakdown · `FLR-07` |
| **22** | Plumbing Fixtures & Water Heaters | `EA` | Grouped counts by fixture type & water heater type breakdown · `FLR-07` |
