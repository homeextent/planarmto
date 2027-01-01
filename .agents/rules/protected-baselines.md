---
trigger: always_on
description: Enforces PlanarMTO protected Foundation Option B, protected Roof C.1S-B1 / Stage 3 / Option B, shared CAD core, and critical persistence/schema path boundaries.
---

# PlanarMTO Protected Path Boundaries

Before modifying any file, verify its protection classification. This is a practical protection map—not a blanket freeze against owner-authorized work (such as coordinated Floor, Site, or post-overhaul development) that preserves accepted behavior in protected workspaces:

1. **PROTECTED — Foundation Option B (`PR #67`–`#68`, Superseding Retired `R5.12`; Extended in `CAD-EDIT-R1` `PR #74`, Earthworks Migration `PR #75` & `FND-BLK-PIER-R1` `PR #78`):**
   - `src/components/Foundation*`
   - `src/components/foundation/**`
   - `src/engine/measurements/foundation/**`
   - `src/engine/measurements/foundation*.ts`
   - `tests/foundation-measurements.test.ts`
   - `tests/browser/foundation-interactions.spec.ts`

2. **PROTECTED — Roof `C.1S-B1` with Stage 3 Floor-Style UI Overhaul, Roof Option B (`PR #69`–`#70`) & `CAD-EDIT-R1` (`PR #74`):**
   - `src/components/Roof*`
   - `src/components/roof/**`
   - `src/engine/measurements/roof*.ts`
   - `src/engine/measurements/polygonRoof/**`
   - `tests/roof-measurements.test.ts`
   - `tests/roof-direct-controller.test.ts`
   - `tests/roof-end-flip.test.ts`
   - `tests/browser/roof-interactions.spec.ts`

3. **PROTECTED — Site `C.1D` (`SITE-C1D-A/B` `PR #75`–`#76`, `SITE-POLY-R1` `PR #77`, Deck Framing `PR #86`, Deck Height & `>= 24"` Guardrail Auto-Flip `PR #87`, Shared Utility Trench `PR #88`):**
   - `src/components/Site*`
   - `src/components/site/**`
   - `src/engine/measurements/site/**`
   - `tests/site-measurements.test.ts`
   - `tests/browser/site-workspace.spec.ts`

4. **CRITICAL — Schema v3, Persistence & Security:**
   - `src/engine/projectDocument.ts`
   - `src/engine/projectBudget.ts`
   - `src/engine/workspaceController.ts`
   - `src/engine/historySelection.ts`
   - `src/context/ProjectContext.tsx`
   - `src/types.ts`
   - `src/utils/storage.ts`
   - `planar-mto.php`

5. **SHARED DRAFTING & PRECISION (Changes Must Preserve All Accepted Workspaces):**
   - `src/App.tsx`, `src/components/CadCanvas.tsx`, `src/components/Toolbar.tsx`, `src/components/cad/**`
   - `src/engine/cadMath.ts`, `src/engine/precisionDrafting.ts`, `src/engine/floorPrecision.ts`, `src/engine/objectSnapTracking.ts`

6. **FINANCIAL, REPORTING & PDF:**
   - `src/engine/estimator.ts`, `src/constants/rates.ts`, `src/components/RateCustomizerModal.tsx`, `src/components/MtoMatrixPanel.tsx`, `src/components/PrintReportModal.tsx`
   - `src/utils/pdfUnderlayImporter.ts`, `src/components/PdfSheetPickerModal.tsx`, `src/utils/pdfGenerator.ts`

If an authorized task requires modifying a Protected or Critical file outside its stated scope, **stop immediately** and report the dependency to the owner.