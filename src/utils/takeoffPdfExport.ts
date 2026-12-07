/**
 * C.2B — Contractor-Ready Trade-Scoped Takeoff PDF Export.
 * Reuses existing `generatePdfFromElement` infrastructure cleanly.
 */

import { generatePdfFromElement } from './pdfGenerator';
import { buildTakeoffExportFilename } from './takeoffCsvExport';
import type { ProjectTakeoffReport } from '../engine/reporting/projectTakeoffEngine';

export async function exportTakeoffPdfFromElement(
  element: HTMLElement,
  report: ProjectTakeoffReport,
  onProgress?: (status: string) => void
): Promise<boolean> {
  const fileName = buildTakeoffExportFilename(report, 'pdf');
  return generatePdfFromElement(element, { fileName, onProgress });
}
