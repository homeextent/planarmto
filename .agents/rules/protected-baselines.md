---
trigger: always_on
description: Enforces PlanarMTO frozen Foundation R5.12, protected Roof C.1S-B1, and critical persistence/schema path boundaries.
---

# PlanarMTO Protected Path Boundaries

Before modifying any file, verify its protection classification. This is a practical protection map—not a blanket freeze against owner-authorized work (such as coordinated Floor development) that preserves accepted behavior in protected workspaces:

1. **FROZEN — Foundation R5.12 (Do Not Modify Without Explicit Override Authorization):**
   - `src/components/Foundation*`
   - `src/components/foundationComponentStyle.ts`
   - `src/engine/measurements/foundation*.ts`
   - `tests/foundation-measurements.test.ts`
   - `tests/browser/foundation-interactions.spec.ts`

2. **PROTECTED — Roof C.1S-B1 (Preserve Accepted Geometry, Derivation, Ledger & UI):**
   - `src/components/Roof*`
   - `src/components/roof*`
   - `src/engine/measurements/roof*.ts`
   - `src/engine/measurements/polygonRoof/**`
   - `src/engine/roofPolygon*.ts`
   - `tests/roof-measurements.test.ts`
   - `tests/browser/roof-interactions.spec.ts`

3. **CRITICAL — Schema v3, Persistence & Security:**
   - `src/engine/projectDocument.ts`
   - `src/engine/projectBudget.ts`
   - `src/engine/workspaceController.ts`
   - `src/engine/historySelection.ts`
   - `src/context/ProjectContext.tsx`
   - `src/types.ts`
   - `src/utils/storage.ts`
   - `planar-mto.php`

4. **SHARED DRAFTING & PRECISION (Changes Must Preserve All Accepted Workspaces):**
   - `src/App.tsx`, `src/components/CadCanvas.tsx`, `src/components/Toolbar.tsx`
   - `src/engine/cadMath.ts`, `src/engine/precisionDrafting.ts`, `src/engine/floorPrecision.ts`, `src/engine/objectSnapTracking.ts`

5. **FINANCIAL, REPORTING & PDF:**
   - `src/engine/estimator.ts`, `src/constants/rates.ts`, `src/components/RateCustomizerModal.tsx`, `src/components/MtoMatrixPanel.tsx`, `src/components/PrintReportModal.tsx`
   - `src/utils/pdfUnderlayImporter.ts`, `src/components/PdfSheetPickerModal.tsx`, `src/utils/pdfGenerator.ts`

If an authorized task requires modifying a Frozen or Protected file outside its stated scope, **stop immediately** and report the dependency to the owner.