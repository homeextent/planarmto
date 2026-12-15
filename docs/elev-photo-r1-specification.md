# `IMPORT-UX-R1` & `ELEV-PHOTO-R1` — Unified Vertical Drawing Import & Exterior Elevation Site Photo Specification

**Status:** **Complete & Staging Integrated** (`PR #59` `IMPORT-UX-R1`, `PR #60` `ELEV-PHOTO-R1-A`, `PR #61` `ELEV-PHOTO-R1-B`; `staging` head `17afa7d01880fc1e23395b91a4133a801c0fbb5e`, post-merge CI [Run `49443296327`](https://github.com/homeextent/planarmto/actions/runs/49443296327) / job `152197904484`, `661` Node + `199` Chromium = `860/860` + isolated WordPress integration; production `main` remains at `v2.16.3` `7ae71ff`).
**Governance:** [SYSTEM_BIBLE.md](../SYSTEM_BIBLE.md), [ROADMAP.md](../ROADMAP.md), [DEVELOPER.md](../DEVELOPER.md), and [UWS-R1](universal-workspace-standard.md) (`UWS-PRJ-07`, `UWS-PRJ-08`, `UWS-PRJ-11`, `UWS-PRJ-15`).
**Risk Classification:** **Class C** (Shared Architecture & Additive Schema `v3`).

---

## 1. Purpose and Scope

Enable residential contractors to:
1. Assign multi-page architectural PDFs (and subsequently Exterior Elevation site photos) through a cleaner, single-pass **vertical row-per-sheet** `ProjectDrawingImportModal` (`IMPORT-UX-R1`).
2. Import on-site exterior elevation photographs (`JPG`, `PNG`, `WebP`) exclusively into **Exterior Elevation (`elevation`)** workspaces, optionally rectify perspective keystoning via a 4-point projective homography with known reference rectangle dimensions, fit existing storage budgets automatically, and verify scale via `UTM-R1` (`ELEV-PHOTO-R1-A` & `ELEV-PHOTO-R1-B`).

### Non-Negotiable Boundaries
- **Workspace restriction (`ELEV-PHOTO-R1`):** Site photo ingestion and 4-point perspective rectification are strictly restricted to **Exterior Elevation (`elevation`)** workspaces. Foundation `R5.12` (frozen), Roof `C.1S-B1` (protected), and Floor `C.1E` (protected) remain completely untouched.
- **No silent approximations:** 4-point perspective rectification requires known **Width & Height** of the 4-point reference rectangle so the warped facade plane has mathematically uniform (isotropic) X/Y scale.
- **No new runtime dependencies:** Pure TypeScript 3x3 projective homography and native HTML5 `<canvas>` warping/compression only (zero OpenCV or WASM HEIC decoder bundles).
- **Schema `v3` additive only:** No breaking changes to existing saved projects, `UnderlayImage`, `PdfSourceMetadata`, `rates.ts`, or `estimator.ts`.

---

## 2. Sequenced 3-Stage Delivery Plan

### Stage 1 — `IMPORT-UX-R1`: Unified Vertical Row-Per-Sheet Drawing Import Redesign
*Prerequisite UI/UX foundation before adding site photos.*

- **Vertical Row-Per-Sheet Layout (`src/components/ProjectDrawingImportModal.tsx`):**
  - Replace the 2-column thumbnail grid + right-hand assignment panel with a single scrollable vertical list where each imported PDF page is a self-contained horizontal card row:
    - **Left:** Page thumbnail (`Page 1`, `Page 2`, ...) with **click-to-enlarge lightbox preview** for reading dense title blocks and scale bars.
    - **Right (top):** Concise `Assign workspace` dropdown defaulting to `Skip page`, listing existing project workspaces first, core residential presets next (`Foundation`, `Main Floor`, `Second Floor`, `Roof`, `Exterior Elevations`, `Site`, plus `+ Custom workspace...`), and preventing duplicate assignment of two rows to the same workspace.
    - **Right (bottom):** Compact `Architectural scale` dropdown surfacing common residential scales (`1/8" = 1'-0"`, `3/16" = 1'-0"`, `1/4" = 1'-0"`, `3/8" = 1'-0"`, `1/2" = 1'-0"`, `1:50`, `1:100`, `Custom scale`, `Manual calibration`) at the top with a `More scales...` group preserving all 26 existing `ARCHITECTURAL_SCALE_PRESETS`, plus the inline `Calibration verification required` caption (`UWS-PRJ-08`).
  - **Sticky Header & Footer:**
    - Header: `Add PDF` action, `"X of N pages assigned"` counter, and live `4.0 MB` storage budget indicator.
    - Footer: inline `UWS-PRJ-11` replacement confirmation safeguard when overwriting an existing underlay, PR #58's compact `Exterior Envelope Authority` card when Floor + Elevation coexist, and primary `Import Assigned Sheets` action.
  - **Extensible Row Contract:** Internal row model supports `kind: 'pdf_page'` in `IMPORT-UX-R1` and `kind: 'photo'` in `ELEV-PHOTO-R1-B`.
- **Invariants:** Zero Schema `v3`, measurement engine, or `pdfScaleCalibration.ts` math changes. Superseded modal-layout Playwright selectors are replaced with equivalent or stronger behavioral assertions preserving `PDF-ASSIGN-R1`, `UWS-PRJ-08`, `UWS-PRJ-11`, and PR #58 authority behavior.

---

### Stage 2 — `ELEV-PHOTO-R1-A`: Homography Math Engine, Adaptive Photo Pipeline & Additive Schema `v3`

- **Pure Projective Math Engine (`src/engine/imagePerspectiveTransform.ts`):**
  - `validatePerspectiveQuad(points)`: validates 4 finite points, strict convexity, non-collinearity, minimum area, and canonical clockwise ordering (`TL -> TR -> BR -> BL`).
  - `solveHomography3x3(srcQuad, dstQuad)`: exact 8-DOF Direct Linear Transform using Gaussian elimination with partial pivoting (zero external dependencies).
  - `computeRectifiedProjection(imageWidth, imageHeight, srcQuad, refWidthFeet, refHeightFeet, options)`: maps `srcQuad` to a target rectangle matching exact aspect ratio `refWidthFeet / refHeightFeet`, projects the full source image bounds (never cropping strictly to the 4 pins), clamps steep-angle horizon expansion safely, bounds output dimensions (e.g., max edge `2400px`), and computes exact isotropic proposed `feetPerPixel` (`refWidthFeet / dstRectWidthPx === refHeightFeet / dstRectHeightPx`).
  - `warpImageDataBilinear(srcRgba, srcW, srcH, invHomography, dstW, dstH, cropRect?)`: inverse-mapping bilinear interpolation runnable in Node on synthetic RGBA buffers and in browsers on HTML5 `<canvas>` `ImageData`.
- **Browser Photo Ingestion & Adaptive Budget Encoder (`src/utils/photoUnderlayImporter.ts`):**
  - Accepts `image/jpeg`, `image/png`, and `image/webp`. Explicitly detects `.heic` / `.heif` and surfaces actionable contractor guidance to export/convert as JPG or PNG.
  - EXIF-safe bitmap decoding (`createImageBitmap` / `HTMLImageElement`).
  - Adaptive bounded downsampling + WebP/JPEG quality ladder fitting `UNDERLAY_CHARACTER_BUDGET` (`850,000` chars) for single imports and `computeAdaptiveBatchBudgets` for multi-file batches within `PROJECT_CHARACTER_BUDGET` (`4,000,000` chars).
  - Adjusts proposed `feetPerPixel` automatically whenever the budget encoder downsamples the rectified canvas (`feetPerPixelFinal = feetPerPixelWarped / downsampleRatio`).
- **Additive Schema `v3` Contract (`src/types.ts` & `src/engine/pdfScaleCalibration.ts`):**
  - Add optional `PhotoRectificationMetadata` (`referenceWidthFeet`, `referenceHeightFeet`, `referencePresetLabel?`, `cropped`) and `PhotoSourceMetadata` (`filename`, `originalWidth`, `originalHeight`, `width`, `height`, `rectified`, `rectification?`, `downsampleRatio?`, `mime`).
  - Extend `UnderlayCalibrationMethod` with `'photo_rectification'`.
  - Extend `UnderlayImage` with optional `photoSource?: PhotoSourceMetadata`.
  - Expand `RESIDENTIAL_WORKSPACE_PRESETS.elevation` to `['Front Elevation', 'Rear Elevation', 'Left Elevation', 'Right Elevation', 'Exterior Elevations']`.
  - Persist **only** the final compressed/rectified underlay (never double-store the raw unwarped photo).
- **Mandatory Node Test Suite (`tests/elevation-photo-import.test.ts` — 16th suite in `.github/workflows/validate.yml`):**
  - Synthetic perspective projection + inverse-homography round-trip accuracy (`< 0.1%` width/height/diagonal/aspect-ratio error).
  - Convexity, collinearity, and self-intersecting quad rejection.
  - Steep-angle horizon clamping bounds.
  - Proposed `feetPerPixel` invariance across crop and adaptive downsampling.
  - Schema `v3` persistence round-trip with `photoSource`.

---

### Stage 3 — `ELEV-PHOTO-R1-B`: 4-Point Deskew Modal, Photo Rows in Vertical Import & Provenance Disclosures

- **4-Point Perspective Rectification Modal (`src/components/PhotoPerspectiveRectifyModal.tsx`):**
  - Interactive 4-corner pins (`TL`, `TR`, `BR`, `BL`) over the photo preview with a real-time **stage-relative `168×168` 3x corner magnifier loupe** during pin drag, live convexity validation, and **`1× / 2× / 3×` stage zoom & drag-pan** (`Reset view`).
  - Required Reference Rectangle **Width & Height** inputs synced to project `unitSystem` with selectable **`ft` / `in`** (`m` / `mm` in metric) unit dropdown, feet-inches string parsing (`28"`, `6' 8"`, `16'`, `3'-0"`), live parsed confirmation readout, and residential quick presets (`16'×7' Double Garage Door`, `9'×7'`, `8'×7'`, `3'×6'-8" Entry Door`, `6'×6'-8" Patio Slider`, `Custom`).
  - **"Skip Deskew (Photo is Already Flat)"** bypass for orthographic/telephoto shots.
  - **Live Rectified Preview** with an adjustable **Crop Frame** to trim sky/driveway and maximize facade pixel resolution inside the storage budget.
- **Unified Import Integration (`src/components/ProjectDrawingImportModal.tsx` & `src/components/HeaderBar.tsx`):**
  - `HeaderBar.tsx`: When an **Elevation** workspace is active and 1 photo is selected, opens `PhotoPerspectiveRectifyModal` (preserving `UWS-PRJ-11` replacement confirmation and `isLocked: true`). Multiple photos or mixed PDF + photo batches open `ProjectDrawingImportModal`. Non-elevation workspaces remain unchanged.
  - `ProjectDrawingImportModal.tsx`: Accepts `.pdf, image/jpeg, image/png, image/webp`. Photo rows render in the vertical row-per-sheet layout with `Assign workspace` restricted strictly to **Elevation** targets (`Front / Rear / Left / Right Elevation`, existing Elevations, or `Skip photo`) and an inline `Deskew / Crop...` action showing status (`Rectified · Proposed Scale` vs. `Flat · Uncalibrated`).
- **Calibration Authority (`UWS-PRJ-08` / PR #58) & Provenance Disclosures:**
  - Rectified photos land as `calibration.status = 'preset_unverified'` (`method: 'photo_rectification'`); flat/skipped photos land as `status = 'uncalibrated'` (`method: 'none'`).
  - Under PR #58's simplified Exterior Envelope Authority, **`UWS-PRJ-08` Tape Measure scale verification** is the sole underlay eligibility gate to promote the Elevation workspace to `status: 'verified'` and authoritative `EXT-AUTH-R1-A` eligibility.
  - `ElevationInspector.tsx`, `TakeoffReportView.tsx`, `TakeoffPrintDocument.tsx`, and `pdfGenerator.ts` display an explicit **"Site Photo Underlay"** provenance disclosure noting single-plane rectification and out-of-plane parallax/lens caveats.
  - Re-deskewing later is performed by re-importing the photo with standard `UWS-PRJ-11` replacement confirmation (preserving existing drafted Elevation geometry).

---

## 3. Practical Acceptance Criteria (`PA-PHOTO-01`–`PA-PHOTO-06`)

- **`PA-PHOTO-01` (Vertical Import UX — `IMPORT-UX-R1`):** Multi-page residential PDF imports cleanly in a single top-to-bottom pass with click-to-enlarge thumbnails, `Skip page` defaults, concise workspace/scale dropdowns, duplicate-workspace guard, and zero regressions on `PDF-ASSIGN-R1` / PR #58 authority setup.
- **`PA-PHOTO-02` (Isotropic 4-Point Rectification):** Angled facade photo rectified using a known garage/entry door rectangle produces straight verticals/horizontals, preserves the full surrounding facade, and measures within practical contractor tolerance on independent horizontal and vertical `UTM-R1` checks.
- **`PA-PHOTO-03` (Verification Gate & Authority):** Rectified photo starts `preset_unverified` (withholding authoritative Exterior Envelope totals) and promotes cleanly to `verified` after a 2-point `UTM-R1` verification check on the canvas.
- **`PA-PHOTO-04` (Skip Deskew & Elevation-Only Scope):** Flat photo bypasses deskew as `uncalibrated`, requires `UTM-R1` 2-point calibration, and photos cannot be assigned to Floor, Roof, Foundation, or Site workspaces inside `ProjectDrawingImportModal`.
- **`PA-PHOTO-05` (Multi-Photo Storage Budget & HEIC Handling):** Importing 4 smartphone facade photos (`Front / Rear / Left / Right Elevation`) automatically compresses within the `4,000,000`-char project budget and saves/reopens cleanly; selecting `.heic` displays clear actionable guidance without crashing.
- **`PA-PHOTO-06` (Provenance Disclosures):** Elevation Inspector and `C.2` Takeoff Report (screen, print, and native vector PDF export) clearly disclose when an Elevation workspace is backed by a site photo underlay.
