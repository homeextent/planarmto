# PlanarMTO — Floor Material Takeoff Requirements Register (`FMTO-R1`)

**Standard:** `FMTO-R1` (Southern Ontario / Canadian Residential Above-Foundation Standard)
**Authority:** Owner-approved governing requirements for Floor `C.1E` Authoritative Measurement Ledger (integrated on `staging` via PR #20 at `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`; protected baseline)
**Related Authority:** `SYSTEM_BIBLE.md`, `ROADMAP.md`, `docs/universal-workspace-standard.md` (`UWS-R1`), `docs/floor-workspace-architecture.md`

---

## 1. Binding Product & Mathematical Decisions

1. **Canonical Units & Full Precision:** All internal calculations use canonical decimal feet (`LF`, `SF`, `EA`, plus explicitly tagged non-additive informational `BF`) with full IEEE-754 floating-point precision. Presentation rounding occurs only at display boundaries (≤2 decimals for lengths/areas; whole integers for `EA` counts).
2. **Framing Studs & Plates (Families 03–04):** Physical wall linear footage, bottom + double-top plate linear footage (`3 × wall length`, `floor.wall.plates.lf`), and wall studs (`floor.wall.studs.count`, with automatic 4.5" plate-deduction precut/stock length resolution and node-aware framing provenance) are emitted as **primary measured** material rows in the Floor bill-of-materials schedule — not informational-only quantities. The Informational / Rule-Based container is reserved strictly for explicitly non-additive volume equivalents (e.g., spray foam board feet `BF` in Families 09 and 11 where `SF` already constitutes the primary measured contribution).
3. **Housewrap Opening Deductions (Family 07):** `floor.wall.exterior.housewrap.sf` reports net exterior wall area deducting hosted openings so sheathing, housewrap, and cladding remain mathematically aligned.
4. **Rate, Waste & Financial Independence (`UWS-MEA-08`):** The `C.1E` Floor ledger emits zero monetary figures, unit prices, labour rates, or purchasing waste factors. `src/engine/estimator.ts` remains untouched as the backward-compatible legacy estimating engine.
5. **Cross-Workspace Duplicate Prevention (`UWS-MEA-05`):** Floor `C.1E` emits zero foundation concrete/footing/slab rows (Foundation `R5.12` owns `C.1C`), zero roofing/soffit/fascia/eavestrough/attic rows (Roof `C.1S-B1` owns `C.1B`), and zero site hardscape/utility trenching rows (Site `C.1D`). `Slab-on-Grade` floor platforms emit explicit Foundation-owned exclusion status rather than wood joists.

---

## 2. FMTO-R1 Implemented Material Families Register (23 Numbered Families)

> **Historical Note:** The original pre-implementation `FMTO-R1` register defined 22 numbered families (`01`–`22`). During `FLR-06` and `FLR-07B`, the source-code family identifiers were finalized with `17_windows`, `18_doors_cased_openings`, `19_exterior_opening_trim`, and the addition of Family `23` (`23_hvac_mechanical`). Source-code family identifiers are controlling for the implemented `C.1E` ledger.

| Family | Source Family ID | Title | Primary Unit(s) | Implemented Scope & Delivery Stage |
|---|---|---|---|---|
| **01** | `01_floor_subfloor` | Floor Platform — Subfloor Sheathing (`3/4"` T&G OSB) | `SF` | Closed exterior shell footprint (or explicit Foundation-owned `excluded` status on Slab-on-Grade) · `FLR-04` |
| **02** | `02_floor_framing` | Floor Platform — Joists / I-Joists / Floor Trusses & Rim Board | `EA`, `LF` | Bounded short-span platform convention: bounded joist piece counts (`EA`) snapped to 2-ft commercial stock lengths with stock-length specifications, net joist linear footage (`LF`), and rim board linear footage (`LF`) (excluded on Slab-on-Grade) · `FLR-04` |
| **03** | `03_exterior_wall_framing` | Exterior Wall Framing (Plates & Studs) | `LF`, `EA` | Primary measured bottom + double-top plates (`3 × LF`) and primary measured wall studs (`EA`, with 4.5" plate-deduction precut/stock length resolution and node-aware framing provenance) · `FLR-02` |
| **04** | `04_interior_wall_framing` | Interior Wall Framing (Partitions, Wet, Bearing, Garage Separation) | `LF`, `EA` | Grouped by `2x4` / `2x6` & spacing; primary measured T-junction-deducted plates (`3 × LF`) and primary measured wall studs (`EA`, with 4.5" plate-deduction precut/stock length resolution and provenance) · `FLR-02` |
| **05** | `05_opening_headers`, `05_structural_beams_columns` | Structural Beams, Columns & Opening Headers | `LF`, `EA` | Ply-multiplied opening header `LF` (exterior, load-bearing & garage-separation walls), ply-multiplied structural beam `LF` (`3-Ply 2x10/2x12`, `2/3-Ply LVL`, `W8` steel, glulam), and support column `EA` (with height metadata) · `FLR-06` / `FLR-07` / `FLR-07B` |
| **06** | `06_exterior_sheathing` | Exterior Wall Sheathing (`7/16"` OSB) | `SF` | Net mitered exterior wall face area deducting hosted openings · `FLR-02` |
| **07** | `07_housewrap` | Weather-Resistive Barrier (Housewrap / Air Barrier) | `SF` | Net mitered exterior wall face area deducting hosted openings · `FLR-02` |
| **08** | `08_exterior_cladding` | Exterior Cladding & Siding | `SF` | Net mitered exterior wall face area grouped by cladding spec (`vinyl_siding`, `brick_veneer`, `fiber_cement`, `stucco`) · `FLR-02` |
| **09** | `09_cavity_insulation` | Wall Cavity Thermal Insulation | `SF`, `BF` (info) | Net exterior wall cavity `SF` grouped by spec + explicitly non-additive informational `BF` equivalent for spray foam · `FLR-02` |
| **10** | `10_acoustic_insulation` | Acoustic / Sound Batt Insulation | `SF` | Net interior wall acoustic batt cavity `SF` · `FLR-02` |
| **11** | `11_floor_cavity_insulation` | Floor Cavity Insulation (Cantilever / Unheated) | `SF`, `BF` (info) | Explicit room floor cavity insulation `SF` + explicitly non-additive informational `BF` equivalent for floor spray foam · `FLR-04` |
| **12** | `12_interior_wall_drywall` | Interior Wall Drywall (`1/2"`, `5/8"` Type X, Moisture) | `SF` | Net interior room wall face `SF` (1 face exterior, 2 faces interior) grouped by board spec · `FLR-02` / `FLR-05` |
| **13** | `13_ceiling_drywall` | Ceiling Drywall & Resilient Channel | `SF`, `LF` | Net room ceiling `SF` by board spec (`1/2"` / `5/8"` Type X) & ceiling geometry multiplier + opt-in board-tied 25-ga resilient channel (`LF`, `16"` O.C. for `1/2"`, `24"` O.C. for `5/8"`) emitted as a primary measured row · `FLR-05` |
| **14** | `14_paint_coatings` | Interior Paint / Primer Surface Area | `SF` | Net paintable wall & ceiling surface area (1-coat physical `SF` basis; zero coat/gallon/waste conversions) · `FLR-05` |
| **15** | `15_finish_flooring` | Finish Flooring (by Room Material) | `SF` | Net interior room polygon area grouped by `FloorFinish` (excluding `osb_subfloor_only`) · `FLR-05` |
| **16** | `16_interior_trim_baseboard` | Baseboard & Interior Casing Trim | `LF` | Net baseboard `LF` deducting floor-level doors & cased openings + interior door/cased-opening & 4-side window casing `LF` · `FLR-05` / `FLR-06` |
| **17** | `17_windows` | Windows Schedule | `EA`, `SF` | Grouped by `W × H × style × finish`, unit count (`EA`) + exact physical rough-opening `SF` (zero `6.0 SF` billing floor) · `FLR-06` |
| **18** | `18_doors_cased_openings` | Doors & Cased Openings | `EA` | Grouped by door/opening type, `W × H`, and North American `LH`/`RH` + `Inswing`/`Outswing` handing + functional hardware sets (`EA`, excluding cased openings) · `FLR-06` / `FLR-07B` |
| **19** | `19_exterior_opening_trim` | Exterior Opening Trim | `LF` | Exterior trim `LF` strictly for exterior-hosted openings, grouped by spec (`fin`, `brickmold`, `capping`, `brickmold_subsill`) · `FLR-06` |
| **20** | `20_stairs_railings` | Stairs & Railings | `EA` | True-scale stair run flight count (`EA`) with riser count, stair width, and tread run metadata (guardrail & handrail `LF` deferred) · `FLR-07` / `FLR-07B` |
| **21** | `21_electrical_lighting` | Electrical, Lighting, Fans & Safety Fixtures | `EA` | Grouped counts across 16 devices in 4 sub-categories (switches, outlets, lighting/ventilation, panels/safety with amperage) · `FLR-07` |
| **22** | `22_plumbing_fixtures` | Plumbing Fixtures & Water Heaters | `EA` | Grouped counts across 5 palette plumbing fixtures + legacy fixture/water heater fallbacks · `FLR-07` |
| **23** | `23_hvac_mechanical` | HVAC & Mechanical | `EA` | Grouped counts across 10 residential HVAC & Mechanical units (forced-air furnace, air handler, heat pump/A/C condenser, HRV/ERV, minisplit head, hot water boiler, floor/wall register, return air grille, thermostat, exhaust duct) · `FLR-07B` |

---

## 3. Deferred Future Floor Material Integration Opportunities

The following future Floor material measurement extensions are documented as **future integration opportunities** only. They are **not currently authorized application development** and shall not require engineering design, automatically inferred service routing, or unsupported structural assumptions.

### Mechanical, electrical and plumbing distribution
- Explicit electrical cable and conduit routing.
- Water supply, sanitary, vent and gas piping.
- HVAC ductwork and distribution components.
- Refrigerant and condensate routes.
- Route-dependent fittings, supports and accessories.
- Hydronic and electric radiant heating assemblies.

### Cabinetry and architectural millwork
- Cabinet module schedules.
- Countertops and finished edges.
- Cabinet panels, fillers, shelving and hardware.
- Built-in storage and architectural millwork.
- Advanced cabinetry manufacturing quantities, if subsequently justified.

### Advanced structural framing
- Explicit joist direction and framing layout.
- Irregular framing spans.
- Multiple bearing lines.
- Framed openings and associated trimmers.
- Blocking, bridging and connectors.
- Detailed framing member schedules.
- Advanced lumber cutting and purchasing optimization.

*(Retain the currently accepted bounded short-span platform convention in Family `02`; do not describe it as a complete engineered framing layout.)*

### Fasteners and installation materials
- Framing and connector fasteners.
- Sheathing and drywall fastening schedules.
- Adhesives, tapes and sealants.
- Membrane overlaps and seams.
- Tile mortars and grout.
- Product-specific application coverage.

### Specialty construction systems
- Expanded stairs and deck construction.
- Detailed wet-area waterproofing assemblies.
- Additional wall systems and specialty finishes.
- Additional supported material quantities arising from contractor requirements.
