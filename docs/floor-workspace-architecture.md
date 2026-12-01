# PlanarMTO — Floor Workspace Architecture & Finalized Product Rules (C.1S-B2 / C.1E)

**Authority:** Owner-finalized product direction (Southern Ontario / Canadian Residential Standard)  
**Status:** Governing specification input for the upcoming Floor Workspace Master Plan (`C.1S-B2` / `C.1E`)  
**Implementation Gate:** Documentation record only. No Floor workspace UI or engine code is authorized until a single, complete Floor Workspace Master Plan is reviewed and explicitly approved by the owner.

---

## 1. Canadian Residential Defaults & Presets (Zero-Setup Tracing)

All defaults prioritize immediate, practical residential tracing in Southern Ontario without forcing repetitive per-entity configuration. Preserve canonical stored units (feet), full internal precision, and explicit distinction between pending drafts, committed specifications, and unresolved attributes (`SYSTEM_BIBLE.md`, `UWS-R1`).

### 1.1 Exterior Wall Default & Presets
- **Default Assembly:** `2x6` @ `16"` O.C., `7/16"` OSB sheathing, housewrap, `R-22` cavity insulation, `1/2"` interior drywall (1 face), and vinyl siding.
- **Supported Preset Overrides:** Brick / Stone Veneer, Fiber Cement, Stucco, spray foam cavity insulation, and applicable cladding/insulation overrides without redrafting wall geometry.

### 1.2 Interior Partition Default & Presets
- **Default Assembly:** `2x4` @ `16"` O.C., `1/2"` drywall on both faces (2 faces), uninsulated.
- **Supported Preset Overrides:**
  - `2x6` Plumbing Wet Wall
  - `2x6` Load-Bearing Wall
  - Acoustic Sound Batt
  - Garage Separation (`5/8"` Type X)

### 1.3 Floor Platform Default & Overrides
- **Default Assembly:** `3/4"` T&G OSB subfloor + `2x10` SPF floor joists @ `16"` O.C. and rim board.
- **One-Click Overrides:**
  - Engineered Wood I-Joists
  - Floor Trusses
  - **Slab-on-Grade (Foundation-owned)** — ensures basement and slab levels do not double-count wood floor joists against the Foundation workspace.

### 1.4 Room & Trim Defaults
- **Room Geometry:** Auto-detected net interior room polygons derived from wall centerlines and assembly thicknesses.
- **Finish Flooring:** Contractor finish flooring presets per room.
- **Ceiling Drywall:** `1/2"` default with `5/8"` Type X option; flat / vaulted / tray / coffered ceiling types; optional resilient channel.
- **Baseboard Trim:** Net baseboard linear feet (`LF`), automatically deducting doors and cased openings.

---

## 2. Clean Tool Pruning & MEP Layering

### 2.1 Removed Tools & Legacy Inputs (No Migration Shims Required)
Remove the following non-Floor tools and legacy inputs cleanly from the Floor workspace (no legacy file migration shims required):
- `Foundation (10")` wall preset, `foundation_wall` wall type, and its embedded concrete sub-inputs (`wallHeight`, `slabThickness`, `footingWidth`, `footingThickness`) — Foundation belongs exclusively to the frozen Foundation workspace (`C.1C`).
- **Helical Pier / Pile** — logged to the **Foundation backlog** for separately authorized future Foundation scope.
- **Utility Trenching** — logged to the **Site (`C.1D`) backlog**.
- **Hardscapes** — logged to the **Site (`C.1D`) backlog**.

### 2.2 MEP Layering & Trade-Specific Visual PDFs
- Retain **Electrical & Lighting** and **Plumbing** tools inside Floor workspaces.
- Keep Electrical & Lighting and Plumbing toolbar drawers **collapsed by default** so routine framing and finish tracing stays uncluttered.
- Provide **Canvas Layer Visibility Toggles** for clean trade-specific visual PDFs (e.g., Reflected Ceiling / Electrical and Plumbing layouts):
  - `All`
  - `Framing & Finishes`
  - `Electrical & Lighting`
  - `Plumbing`

---

## 3. Closed Exterior Shell for Future Roof Derivation (`ROOF-DER-03`)

- The Floor workspace shall explicitly track the **closed exterior wall perimeter** (exterior shell) so that a future, separately gated Roof increment (`ROOF-DER-03`) can derive a Roof perimeter from **Uppermost Floor Exterior Shell + Soffit Depth**.
- **Protection Boundary:** Protected Roof `C.1S-B1` and frozen Foundation `R5.12` shall **not** be modified during Floor workspace development (`C.1S-B2` / `C.1E`). `ROOF-DER-03` remains separately gated.

---

## 4. Sequencing & Authorization Gates

1. **`OST-B` (Active):** Shared Object Snap Tracking and hold-`S` override for Floor drafting (`wall_pen`, `room_box`, `wall_rect`, `ruler_measure`).
2. **Floor Workspace Master Plan (`C.1S-B2` / `C.1E`):** Single, complete architectural plan reconciling these finalized product rules against `UWS-R1`, `SYSTEM_BIBLE.md`, `ROADMAP.md`, and Schema `v3` — requires explicit owner review and approval before any Floor UI or engine code is written.
3. **Protected Baselines:** Foundation `R5.12` remains frozen; Roof `C.1S-B1` remains protected; Production `v2.15.1` remains unchanged until separately authorized.
