import { stableValue } from './measurements/foundationAssemblyValidation';
import type { FoundationAssemblyRecord, FoundationPreset } from './measurements/foundationAssemblyModel';
import type { ElevationAssemblyRecord, ElevationEntity } from './measurements/elevationModel';
import type { ExteriorEnvelopeAuthorityPolicy } from './models/exteriorEnvelopeAuthority';
import type { ProjectTakeoffReportingConfig } from './models/takeoffReporting';
import type { FoundationEntity, SpecialistEntity } from './measurements/measurementTypes';
import { PROJECT_CHARACTER_BUDGET, UNDERLAY_CHARACTER_BUDGET } from './projectBudget';
export { PROJECT_CHARACTER_BUDGET, UNDERLAY_CHARACTER_BUDGET } from './projectBudget';
import type { FloorplanState, UnderlayImage } from '../types';
import { createBlankProject } from './samplePlans';
import { commitWorkspaceRenderView, readProjectDocument, replaceWorkspaceGeometry, serializeProjectDocument } from './projectDocument';
import type { EstimatingWorkspace, ProjectDocument, WorkspaceType } from './projectDocument';

/** Legacy financial estimator / MtoMatrixPanel gate — permanently disabled in Schema v3. */
export const canReportProjectEstimate = (_doc: ProjectDocument) => false;
/** C.2 dedicated consolidated material takeoff reporting gate. */
export const canReportProjectTakeoff = (doc: ProjectDocument): boolean =>
  doc.schemaVersion === 3 && doc.workspaces.length > 0;
export function normalizeProjectInput(input: unknown): ProjectDocument { return readProjectDocument(input); }

export function updateWorkspaceView(doc: ProjectDocument, id: string, next: FloorplanState): ProjectDocument {
  const updated = replaceWorkspaceGeometry(doc, id, next);
  return readProjectDocument({
    ...updated,
    settings: structuredClone(next.settings),
  });
}
export function selectWorkspace(doc: ProjectDocument, id: string): ProjectDocument {
  if (!doc.workspaces.some(w => w.id === id)) throw new Error('Unknown workspace.');
  return doc.activeWorkspaceId === id ? doc : { ...doc, activeWorkspaceId: id };
}
export function addWorkspace(doc: ProjectDocument, id: string, name: string, type: WorkspaceType): ProjectDocument {
  if (doc.workspaces.some(w => w.id === id)) throw new Error('Duplicate workspace ID.');
  const { activeProjectId, activeProjectName, settings, ...geometry } = createBlankProject();
  const next: ProjectDocument = {
    ...doc,
    activeWorkspaceId: id,
    workspaces: [...doc.workspaces, { id, name: name.trim(), type, geometry, measurements: [] }],
  };
  return readProjectDocument(next);
}
export function renameWorkspace(doc: ProjectDocument, id: string, name: string): ProjectDocument {
  if (!doc.workspaces.some(w => w.id === id)) throw new Error('Unknown workspace.');
  return readProjectDocument({ ...doc, workspaces: doc.workspaces.map(w => w.id === id ? { ...w, name: name.trim() } : w) });
}
export function moveWorkspace(doc: ProjectDocument, id: string, direction: -1 | 1): ProjectDocument {
  const workspaces = [...doc.workspaces]; const i = workspaces.findIndex(w => w.id === id);
  if (i < 0) throw new Error('Unknown workspace.');
  const j = i + direction; if (j < 0 || j >= workspaces.length) return doc;
  [workspaces[i], workspaces[j]] = [workspaces[j], workspaces[i]];
  return { ...doc, workspaces };
}
export function removeWorkspace(doc: ProjectDocument, id: string): ProjectDocument {
  if (doc.workspaces.length <= 1) throw new Error('At least one workspace is required.');
  const target = doc.workspaces.find(w => w.id === id);
  if (!target) throw new Error('Unknown workspace.');
  if (Object.values(doc.scope.assignments).some(a => a.status === 'assigned' && a.workspaceIds.includes(id)))
    throw new Error('Remove assigned scope ownership before deleting this workspace.');
  const workspaces = doc.workspaces.filter(w => w.id !== id);
  return {
    ...doc,
    workspaces,
    activeWorkspaceId: doc.activeWorkspaceId === id ? workspaces[0].id : doc.activeWorkspaceId,
  };
}
export function replaceExteriorEnvelopeAuthority(
  doc: ProjectDocument,
  exteriorEnvelopeAuthority: ExteriorEnvelopeAuthorityPolicy | undefined
): ProjectDocument {
  if (exteriorEnvelopeAuthority === undefined) {
    const { exteriorEnvelopeAuthority: _removed, ...rest } = doc;
    return readProjectDocument(rest);
  }
  return readProjectDocument({
    ...doc,
    exteriorEnvelopeAuthority: structuredClone(exteriorEnvelopeAuthority),
  });
}
export function replaceTakeoffReporting(
  doc: ProjectDocument,
  takeoffReporting: ProjectTakeoffReportingConfig | undefined
): ProjectDocument {
  if (takeoffReporting === undefined) {
    const { takeoffReporting: _removed, ...rest } = doc;
    return readProjectDocument(rest);
  }
  return readProjectDocument({
    ...doc,
    takeoffReporting: structuredClone(takeoffReporting),
  });
}
export function validateProjectBudget(doc: ProjectDocument): string {
  const encoded = serializeProjectDocument(doc);
  if (encoded.length > PROJECT_CHARACTER_BUDGET) throw new Error('Complete project exceeds the provisional 4 million character budget. Export a backup or reduce blueprint sizes.');
  return encoded;
}
export function validateBlueprintBudget(doc: ProjectDocument, id: string, next: FloorplanState): void {
  if ((next.underlay?.src.length || 0) > UNDERLAY_CHARACTER_BUDGET) throw new Error('Blueprint exceeds the 850,000 character budget. Use a smaller image.');
  validateProjectBudget(updateWorkspaceView(doc, id, next));
}

export function setScopeAssignment(doc: ProjectDocument, kind: import('./projectDocument').ScopeKind, assignment: import('./projectDocument').ScopeAssignment): ProjectDocument {
  return readProjectDocument({...doc,scope:{mode:'explicit',assignments:{...doc.scope.assignments,[kind]:assignment}}});
}
export function replaceSpecialistEntities(doc: ProjectDocument, id: string, measurements: import('./measurements/measurementTypes').SpecialistEntity[]): ProjectDocument {
  if(doc.activeWorkspaceId!==id) throw new Error('Inactive specialist workspace edit.');
  const current=doc.workspaces.find(w=>w.id===id);
  if(current?.foundationAssemblies?.length){
    const old=new Map(current.measurements.map(e=>[e.id,e])),next=new Map(measurements.map(e=>[e.id,e]));
    for(const parent of current.foundationAssemblies)for(const child of parent.children)
      if(JSON.stringify(stableValue(old.get(child.entityId)))!==JSON.stringify(stableValue(next.get(child.entityId))))
        throw Error('Use the parent assembly to edit its owned measurements.');
  }
  return readProjectDocument({...doc,workspaces:doc.workspaces.map(w=>w.id===id?{...w,measurements}:w)});
}

export function replaceFoundationAssemblyState(doc:ProjectDocument,id:string,measurements:FoundationEntity[],foundationAssemblies:FoundationAssemblyRecord[]):ProjectDocument {
  if(doc.activeWorkspaceId!==id || doc.workspaces.find(w=>w.id===id)?.type!=='foundation') throw Error('Inactive foundation assembly edit.');
  return readProjectDocument({...doc,workspaces:doc.workspaces.map(w=>w.id===id?{...w,measurements,foundationAssemblies}:w)});
}

export function replaceFoundationPresets(doc:ProjectDocument,foundationPresets:FoundationPreset[]):ProjectDocument {
  return readProjectDocument({...doc,foundationPresets});
}

export function replaceElevationAssemblies(
  doc: ProjectDocument,
  id: string,
  elevationAssemblies: ElevationAssemblyRecord[]
): ProjectDocument {
  if (doc.activeWorkspaceId !== id || doc.workspaces.find(w => w.id === id)?.type !== 'elevation') {
    throw new Error('Inactive elevation assembly edit.');
  }
  return readProjectDocument({
    ...doc,
    workspaces: doc.workspaces.map(w => (w.id === id ? { ...w, elevationAssemblies } : w)),
  });
}

export function replaceElevationState(
  doc: ProjectDocument,
  id: string,
  elevationAssemblies: ElevationAssemblyRecord[],
  elevationEntities: ElevationEntity[]
): ProjectDocument {
  if (doc.activeWorkspaceId !== id || doc.workspaces.find(w => w.id === id)?.type !== 'elevation') {
    throw new Error('Inactive elevation workspace edit.');
  }
  return readProjectDocument({
    ...doc,
    workspaces: doc.workspaces.map(w =>
      w.id === id ? { ...w, elevationAssemblies, elevationEntities } : w
    ),
  });
}

export type WorkspaceSnapshot={view:FloorplanState;measurements:SpecialistEntity[];foundationAssemblies?:FoundationAssemblyRecord[];elevationAssemblies?:ElevationAssemblyRecord[];elevationEntities?:ElevationEntity[]};
export function restoreWorkspaceSnapshot(doc:ProjectDocument,id:string,snapshot:WorkspaceSnapshot):ProjectDocument {
 if(doc.activeWorkspaceId!==id)throw Error('Inactive workspace history edit');
 const updated=commitWorkspaceRenderView(doc,id,{...snapshot.view,settings:doc.settings,activeProjectId:doc.activeProjectId,activeProjectName:doc.activeProjectName});
 return readProjectDocument({...updated,workspaces:updated.workspaces.map(w=>{
   if(w.id!==id)return w;
   const {foundationAssemblies:_previous,elevationAssemblies:_previousElevation,elevationEntities:_previousElevationEntities,...workspace}=w;
   return {
     ...workspace,
     measurements:snapshot.measurements,
     ...(snapshot.foundationAssemblies===undefined?{}:{foundationAssemblies:snapshot.foundationAssemblies}),
     ...(snapshot.elevationAssemblies===undefined?{}:{elevationAssemblies:snapshot.elevationAssemblies}),
     ...(snapshot.elevationEntities===undefined?{}:{elevationEntities:snapshot.elevationEntities}),
   };
 })});
}

export function workspaceHasCommittedGeometry(w: EstimatingWorkspace): boolean {
  const g = w.geometry;
  return (
    g.nodes.length > 0 ||
    g.walls.length > 0 ||
    g.apertures.length > 0 ||
    g.stamps.length > 0 ||
    g.rooms.length > 0 ||
    g.decks.length > 0 ||
    g.hardscapes.length > 0 ||
    (g.annotations?.length ?? 0) > 0 ||
    (g.floorGables?.length ?? 0) > 0 ||
    w.measurements.length > 0 ||
    (w.foundationAssemblies?.length ?? 0) > 0 ||
    (w.elevationAssemblies?.length ?? 0) > 0 ||
    (w.elevationEntities?.length ?? 0) > 0
  );
}

/**
 * Returns true iff the document contains only the untouched default blank
 * `Floor: Level 1` starter workspace with no underlay, no drafted geometry,
 * no specialist entities/annotations/gables, and no explicit scope assignment.
 */
export function isUntouchedStarterWorkspace(doc: ProjectDocument): boolean {
  if (doc.workspaces.length !== 1) return false;
  const starter = doc.workspaces[0];
  if (starter.type !== 'floor' || starter.name.trim() !== 'Level 1') return false;
  if (starter.geometry.underlay) return false;
  if (workspaceHasCommittedGeometry(starter)) return false;
  if (
    Object.values(doc.scope.assignments).some(
      (a) => a.status === 'assigned' && a.workspaceIds.includes(starter.id)
    )
  ) {
    return false;
  }
  return true;
}

/**
 * Atomically replaces an untouched blank `Floor: Level 1` starter workspace
 * in-place with a contractor's chosen initial workspace while keeping Schema v3
 * (`workspaces.length >= 1`) valid at all times.
 */
export function replaceUntouchedStarterWorkspace(
  doc: ProjectDocument,
  id: string,
  name: string,
  type: WorkspaceType
): ProjectDocument {
  if (!isUntouchedStarterWorkspace(doc)) {
    throw new Error('Cannot replace starter workspace once the project has been modified.');
  }
  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new Error('Workspace name cannot be blank.');
  }
  const { activeProjectId: _pid, activeProjectName: _pname, settings: _s, ...geometry } = createBlankProject();
  return readProjectDocument({
    ...doc,
    activeWorkspaceId: id,
    workspaces: [{ id, name: trimmedName, type, geometry, measurements: [] }],
  });
}

export type ProjectDrawingTarget =
  | {
      mode: 'existing';
      workspaceId: string;
      expectedExistingUnderlaySrc?: string;
      expectedExistingFeetPerPixel?: number;
      replacementApproved: boolean;
      underlay: UnderlayImage;
    }
  | {
      mode: 'create';
      workspaceId: string;
      name: string;
      type: WorkspaceType;
      underlay: UnderlayImage;
    };

export interface ProjectDrawingBatchResult {
  document: ProjectDocument;
  assignedWorkspaceIds: string[];
  createdWorkspaceIds: string[];
  replacedWorkspaceIds: string[];
  prunedWorkspaceIds: string[];
  serializedChars: number;
}

export interface ProjectDrawingAssignmentOptions {
  /** When true, drops an untouched blank `Floor: Level 1` starter if new workspaces are created and nothing targets the starter. */
  pruneUntouchedStarter?: boolean;
}

/**
 * Atomically creates staged typed workspaces and assigns independent underlays
 * across a ProjectDocument (PDF-D05 / PDF-D07). Preserves all existing geometry,
 * measurements, and explicit project scope. Validates full Schema v3 integrity
 * and PROJECT_CHARACTER_BUDGET before returning.
 */
export function applyProjectDrawingAssignments(
  doc: ProjectDocument,
  targets: readonly ProjectDrawingTarget[],
  exteriorEnvelopeAuthority?: ExteriorEnvelopeAuthorityPolicy,
  options?: ProjectDrawingAssignmentOptions
): ProjectDrawingBatchResult {
  if (!targets.length) {
    throw new Error('At least one workspace assignment is required.');
  }

  const existingById = new Map(doc.workspaces.map((w) => [w.id, w]));
  const seenTargetIds = new Set<string>();
  const existingTypeNames = new Set(
    doc.workspaces.map((w) => `${w.type}::${w.name.trim().toLowerCase()}`)
  );

  const updatesByExistingId = new Map<string, UnderlayImage>();
  const newWorkspaces: EstimatingWorkspace[] = [];
  const assignedWorkspaceIds: string[] = [];
  const createdWorkspaceIds: string[] = [];
  const replacedWorkspaceIds: string[] = [];

  for (const target of targets) {
    if (!target.workspaceId.trim()) {
      throw new Error('Target workspace ID is required.');
    }
    if (seenTargetIds.has(target.workspaceId)) {
      throw new Error('Duplicate target workspace assignment in batch.');
    }
    seenTargetIds.add(target.workspaceId);

    if ((target.underlay.src?.length ?? 0) > UNDERLAY_CHARACTER_BUDGET) {
      throw new Error(
        `Blueprint exceeds the ${UNDERLAY_CHARACTER_BUDGET.toLocaleString()} character budget. Use a smaller image.`
      );
    }

    const clonedUnderlay = structuredClone(target.underlay);

    if (target.mode === 'existing') {
      const existing = existingById.get(target.workspaceId);
      if (!existing) {
        throw new Error('Import review is stale because a target workspace no longer exists.');
      }
      const liveSrc = existing.geometry.underlay?.src;
      const liveFpp = existing.geometry.underlay?.feetPerPixel;
      if (liveSrc !== target.expectedExistingUnderlaySrc || liveFpp !== target.expectedExistingFeetPerPixel) {
        throw new Error(
          `Import review is stale because "${existing.name}" underlay or calibration changed during review.`
        );
      }
      if (existing.geometry.underlay && !target.replacementApproved) {
        throw new Error(
          `Replacing the existing underlay on "${existing.name}" requires explicit confirmation.`
        );
      }
      if (existing.geometry.underlay) {
        replacedWorkspaceIds.push(existing.id);
      }
      updatesByExistingId.set(existing.id, clonedUnderlay);
      assignedWorkspaceIds.push(existing.id);
    } else {
      if (existingById.has(target.workspaceId)) {
        throw new Error('Duplicate workspace ID in batch creation.');
      }
      const trimmedName = target.name.trim();
      if (!trimmedName) {
        throw new Error('New workspace name cannot be blank.');
      }
      const typeNameKey = `${target.type}::${trimmedName.toLowerCase()}`;
      if (existingTypeNames.has(typeNameKey)) {
        throw new Error(
          `A ${target.type} workspace named "${trimmedName}" already exists. Assign to it or choose a distinct label.`
        );
      }
      existingTypeNames.add(typeNameKey);

      const { activeProjectId: _pid, activeProjectName: _pname, settings: _s, ...blankGeometry } = createBlankProject();
      newWorkspaces.push({
        id: target.workspaceId,
        name: trimmedName,
        type: target.type,
        geometry: {
          ...blankGeometry,
          underlay: clonedUnderlay,
        },
        measurements: [],
      });
      createdWorkspaceIds.push(target.workspaceId);
      assignedWorkspaceIds.push(target.workspaceId);
    }
  }

  const shouldPruneStarter =
    Boolean(options?.pruneUntouchedStarter) &&
    isUntouchedStarterWorkspace(doc) &&
    newWorkspaces.length > 0 &&
    !updatesByExistingId.has(doc.workspaces[0].id);

  const prunedWorkspaceIds = shouldPruneStarter ? [doc.workspaces[0].id] : [];

  const nextWorkspaces: EstimatingWorkspace[] = [
    ...(shouldPruneStarter
      ? []
      : doc.workspaces.map((w) => {
          const nextUnderlay = updatesByExistingId.get(w.id);
          if (!nextUnderlay) return w;
          return {
            ...w,
            geometry: {
              ...w.geometry,
              underlay: nextUnderlay,
            },
          };
        })),
    ...newWorkspaces,
  ];

  // Keep active workspace if it was among assigned targets; otherwise focus the first assigned workspace.
  const nextActiveWorkspaceId = assignedWorkspaceIds.includes(doc.activeWorkspaceId)
    ? doc.activeWorkspaceId
    : assignedWorkspaceIds[0];

  const nextAuthority =
    exteriorEnvelopeAuthority !== undefined
      ? structuredClone(exteriorEnvelopeAuthority)
      : doc.exteriorEnvelopeAuthority;

  const candidate: ProjectDocument = {
    ...doc,
    activeWorkspaceId: nextActiveWorkspaceId,
    workspaces: nextWorkspaces,
    ...(nextAuthority !== undefined ? { exteriorEnvelopeAuthority: nextAuthority } : {}),
  };

  const validated = readProjectDocument(candidate);
  const encoded = validateProjectBudget(validated);

  return {
    document: validated,
    assignedWorkspaceIds,
    createdWorkspaceIds,
    replacedWorkspaceIds,
    prunedWorkspaceIds,
    serializedChars: encoded.length,
  };
}
