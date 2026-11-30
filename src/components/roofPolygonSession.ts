import {confirmedEvidenceKey, snapshotConfirmed} from '../engine/measurements/polygonRoof/confirmedSnapshot';
import type {Draft} from '../engine/roofPolygonDraftCore';
import type { ProjectDocument } from '../engine/projectDocument';
import type { RoofEntity } from '../engine/measurements/measurementTypes';
import type { PolygonRoofPoint, VerifiedPolygonRoof } from '../engine/measurements/polygonRoof';

export function roofPolygonContext(document: ProjectDocument, projectGeneration: number) {
  const workspace = document.workspaces.find(candidate => candidate.id === document.activeWorkspaceId);
  if (workspace?.type !== 'roof') return null;
  const underlay = workspace.geometry.underlay;
  const identities = new Set<string>();
  for (const w of document.workspaces) {
    for (const entity of w.measurements) {
      identities.add(entity.id);
      identities.add(entity.physicalId);
      identities.add(entity.assemblyId);
      if ('roofGroupId' in entity && entity.roofGroupId) identities.add(entity.roofGroupId);
      if (entity.kind === 'roofSurface' && entity.derivation) identities.add(entity.derivation.groupId);
    }
  }
  return {
    projectId: document.activeProjectId, projectGeneration, workspaceId: workspace.id,
    entities: workspace.measurements as RoofEntity[], identities,
    calibration: underlay ? [underlay.src, underlay.worldX, underlay.worldY, underlay.feetPerPixel] as const : null,
  };
}
export type RoofPolygonContext = NonNullable<ReturnType<typeof roofPolygonContext>>;
export type PolygonRoofPreview = {
  context: RoofPolygonContext;
  geometry: VerifiedPolygonRoof;
  entities: readonly RoofEntity[];
  revision: number;
  evidence?: Draft;
};
export type PolygonRoofInput = { ring: readonly PolygonRoofPoint[]; pitch: number; revision: number; evidence?: Draft };

export function sameRoofCalibration(a: RoofPolygonContext, b: RoofPolygonContext) {
  return a.calibration === b.calibration || !!a.calibration && !!b.calibration
    && a.calibration.every((part, i) => part === b.calibration![i]);
}

function sameConfirmedEvidence(previous: Draft | undefined, current: Draft | undefined) {
  if (previous === undefined || current === undefined) return previous === current;
  try {
    return confirmedEvidenceKey(previous) === confirmedEvidenceKey(snapshotConfirmed(current));
  } catch {
    return false;
  }
}

export function polygonRoofPreviewIsCurrent(
  preview: PolygonRoofPreview, current: RoofPolygonContext | null, input: PolygonRoofInput,
) {
  const {context, geometry} = preview;
  return !!current && context.projectId === current.projectId && context.projectGeneration === current.projectGeneration
    && context.workspaceId === current.workspaceId && context.entities === current.entities
    && sameRoofCalibration(context, current)
    && context.identities.size === current.identities.size && [...context.identities].every(id => current.identities.has(id))
    && preview.revision === input.revision && geometry.pitchRise === input.pitch
    && sameConfirmedEvidence(preview.evidence, input.evidence)
    && geometry.confirmedPerimeter.length === input.ring.length
    && input.ring.every(([x, y], i) => x === geometry.confirmedPerimeter[i][0] && y === geometry.confirmedPerimeter[i][1]);
}

export function roofPolygonAllocator(context: RoofPolygonContext, next: () => string) {
  const reserved = new Set(context.identities);
  return () => {
    for (let attempts = 0; attempts <= reserved.size + 1; attempts++) {
      const id = next();
      if (!reserved.has(id) && !reserved.has('roof-group:' + id)) {
        reserved.add(id);
        reserved.add('roof-group:' + id);
        return id;
      }
    }
    throw Error('Roof identity allocation collision.');
  };
}

export function polygonRoofMessage(message: string): string {
  if (/^(Add at least four|The closing segment|Close the perimeter|This vertex|The closing dimension)/.test(message)) return message;
  if (message === 'pointer-axis-conflict' || message === 'alignment-conflict') return 'This point conflicts with the confirmed axis. Choose a different point or correct a corner.';
  if (message === 'zero-segment') return 'Choose a different point or enter a positive segment length.';
  if (message === 'draft-limit') return 'Too many draft points. Use fewer points along straight runs.';
  if (/pitch/i.test(message)) return 'Enter a positive roof pitch up to 48:12.';
  if (/non-orthogonal/i.test(message)) return 'Each perimeter segment must run horizontally or vertically on the drawing axes. Use manual Roof planes for rotated roofs.';
  if (/vertex count/i.test(message)) return 'Use 4 to 32 perimeter corners after straight runs are combined.';
  if (/crossing|touching|clearance|short boundary|backtracking|repeated/i.test(message)) return 'Review the perimeter for crossing or touching lines, short edges or narrow gaps.';
  if (/local normalization loses input precision/i.test(message)) return 'This trace cannot be measured at its current precision. Turn on Grid Snap and retrace from a snapped corner, or use manual Roof planes.';
  if (/collide|precision|coordinate scale/i.test(message)) return 'The outline cannot be represented accurately at this location. Review the drawing scale or trace manual Roof planes.';
  if (/near-distinct|ambiguous/i.test(message)) return 'This outline has closely spaced roof intersections. Check its dimensions or use manual Roof planes.';
  if (/overlap|conflict/i.test(message)) return 'This assembly conflicts with existing Roof construction. Review the perimeter or existing roof.';
  return 'This outline could not produce a valid roof assembly. Review the perimeter and pitch, or use manual Roof planes.';
}
