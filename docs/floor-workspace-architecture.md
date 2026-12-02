# PlanarMTO — Floor Workspace Architecture & Finalized Product Rules (C.1S-B2 / C.1E)

**Authority:** Owner-finalized product direction (Southern Ontario / Canadian Residential Standard)
**Current Status:** **Implemented, integrated on `staging`, and designated Protected Accepted Baseline (`Floor C.1E`)** alongside frozen Foundation `R5.12` and protected Roof `C.1S-B1`.
- **PR #18 (`OST-B`):** Floor Object Snap Tracking integrated on `staging`.
- **PR #19 (`C.1S-B2`):** Floor interface alignment integrated on `staging`.
- **PR #20 (`C.1E`, `FLR-01`–`FLR-07C`):** Authoritative Floor measurement ledger, modular inspector, and workspace consolidation merged into `staging` on December 1, 2026 at 21:54:38 EST (`3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`; tree `b5acd63dbbfb41db9c8653f23b45bfa6fe3267ec`; CI #226 `46797669242` & CI #227 `46798601671`, 532 Node + 170 Chromium = 702/702 + isolated WordPress integration).
**Historical Gate Record:** Originally authored as pre-implementation governing specification input prior to Floor Workspace Master Plan approval (`FLR-01`–`FLR-07C`). Future changes to accepted Floor functionality require separate owner authorization.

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

## 4. Historical Sequencing & Current Protected Baseline

1. **`OST-B` (Integrated — PR #18):** Shared Object Snap Tracking and hold-`S` override for Floor drafting (`wall_pen`, `room_box`, `wall_rect`, `ruler_measure`).
2. **`C.1S-B2` & `C.1E` (Integrated — PR #19 & PR #20):** Floor interface alignment, modular inspector, and authoritative Floor measurement ledger (`FLR-01`–`FLR-07C`, `23` implemented numbered `FMTO-R1` families including `23_hvac_mechanical`) integrated on `staging` at `3c7dda9110e1e1f2fb93f689d26fee57cc6dfe8e`.
3. **Protected Staging Baselines:** Foundation `R5.12` remains **frozen**; Roof `C.1S-B1` remains **protected**; Floor `C.1E` is now **protected**; Production `main` (`v2.15.1`) and Schema `v3` remain unchanged until separately authorized. Future changes to accepted Floor functionality require separate owner authorization.
