import React, { useMemo } from 'react';
import type { SelectionState } from '../../types';
import type { RoofEntity } from '../../engine/measurements/measurementTypes';
import { measureRoof, projectedArea } from '../../engine/measurements/roofMeasurements';
import { roofAssemblyMembers } from '../../engine/measurements/roofSelection';
import {
  formatRoofQuantity,
  groupRoofQuantities,
  resolveRoofQuantityScope,
  roofScopeForSelection,
} from '../roofQuantityPresentation';

const ROOF_QUANTITY_LABELS: Record<string, string> = {
  'roof.projected': 'Projected roof area',
  'roof.gross': 'Gross sloped roof area',
  'roof.covering': 'Roof covering area',
  'roof.opening.projected': 'Projected opening area',
  'roof.deduction': 'Sloped opening deduction',
  'roof.fascia': 'Fascia length',
  'roof.gutter': 'Eavestrough (gutter) length',
  'roof.soffit.run': 'Soffit perimeter run',
  'roof.soffit': 'Soffit area',
  'roof.soffit.area': 'Roof soffit area',
};

function quantityLabel(code: string): string {
  if (ROOF_QUANTITY_LABELS[code]) return ROOF_QUANTITY_LABELS[code];
  if (code.startsWith('roof.insulation.')) {
    return code.endsWith('.volume') ? 'Insulation board feet' : 'Insulation area';
  }
  if (code.startsWith('roof.edge.')) {
    return `${code.slice('roof.edge.'.length)} edge length`;
  }
  return code;
}

export interface RoofQuantitiesPanelProps {
  workspaceId: string;
  entities: readonly RoofEntity[];
  selectedIds: readonly string[];
  selectionHasMultiIds: boolean;
  names: ReadonlyMap<string, string>;
  metric: boolean;
  onSelect: (selection: SelectionState) => void;
}

export const RoofQuantitiesPanel: React.FC<RoofQuantitiesPanelProps> = ({
  workspaceId,
  entities,
  selectedIds,
  selectionHasMultiIds,
  names,
  metric,
  onSelect,
}) => {
  const byId = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const entityList = useMemo(() => [...entities], [entities]);

  const result = useMemo(() => {
    try {
      return measureRoof(workspaceId, entityList);
    } catch (err) {
      return {
        rows: [],
        warnings: [err instanceof Error ? err.message : String(err)],
      };
    }
  }, [workspaceId, entityList]);

  const scope = useMemo(
    () => roofScopeForSelection(entityList, selectedIds, selectionHasMultiIds),
    [entityList, selectedIds, selectionHasMultiIds]
  );

  const scoped = useMemo(
    () => resolveRoofQuantityScope(entityList, result.rows, scope),
    [entityList, result.rows, scope]
  );

  const assemblies = useMemo(() => {
    const map = new Map<string, RoofEntity>();
    for (const entity of entities) {
      if (entity.kind === 'roofPlane' && entity.roofGroupId && !map.has(entity.roofGroupId)) {
        map.set(entity.roofGroupId, entity);
      }
    }
    return map;
  }, [entities]);

  const assemblyLabel = (groupId: string) =>
    `Roof assembly · ${names.get(assemblies.get(groupId)!.id) ?? groupId}`;
  const entityLabel = (entity: RoofEntity) =>
    `${names.get(entity.id) ?? entity.id}${entity.kind === 'roofEdge' ? ` · ${entity.edgeType}` : ''}`;

  const selectedSingle = selectedIds.length === 1 ? byId.get(selectedIds[0]) : undefined;
  const scopeMember = scope.kind === 'assembly' ? byId.get(scope.memberId) : undefined;
  const scopeGroup =
    scopeMember && (scopeMember.kind === 'roofPlane' || scopeMember.kind === 'roofEdge')
      ? scopeMember.roofGroupId
      : undefined;

  const workspaceScopeLabel = 'Entire Roof workspace';
  const multipleLabel =
    scope.kind === 'selection' ? `${scope.ids.length} selected Roof entities` : '';
  const scopeLabel = scopeGroup
    ? assemblyLabel(scopeGroup)
    : scope.kind === 'selection'
      ? multipleLabel
      : scope.kind === 'entity' && selectedSingle
        ? entityLabel(selectedSingle)
        : workspaceScopeLabel;

  const scopeValue = scopeGroup
    ? `assembly:${scopeGroup}`
    : scope.kind === 'selection'
      ? 'selection'
      : scope.kind === 'entity'
        ? `entity:${scope.id}`
        : 'workspace';

  const chooseScope = (value: string) => {
    if (value === 'workspace') {
      onSelect({ type: 'none' });
      return;
    }
    if (value.startsWith('entity:')) {
      onSelect({ type: 'roof', id: value.slice('entity:'.length) });
      return;
    }
    if (value.startsWith('assembly:')) {
      const member = assemblies.get(value.slice('assembly:'.length));
      if (member) {
        onSelect({ type: 'roof', ids: roofAssemblyMembers(entityList, member.id) });
      }
    }
  };

  const groups = useMemo(
    () => groupRoofQuantities(scoped.rows, entityList, metric),
    [scoped.rows, entityList, metric]
  );

  const covering = groups.find((g) => g.code === 'roof.covering');
  const format = (q: number, u: string) => formatRoofQuantity(q, u, metric);

  const isInScope = (id: string) => scoped.attributedIds.has(id) || scoped.sharedIds.has(id);
  const warningLabel = (warning: string) => {
    const match = /^(?:Plane|Edge) (.+): (.+)$/.exec(warning);
    return match && names.has(match[1]) ? `${names.get(match[1])}: ${match[2]}` : warning;
  };

  const warnings = result.warnings.filter((w) => !w.includes('explicitly excluded'));
  const scopedChecks =
    scope.kind === 'workspace'
      ? warnings
      : warnings.filter((w) => {
          const match = /^(?:Plane|Edge) (.+): (.+)$/.exec(w);
          return !match || isInScope(match[1]);
        });
  const workspaceChecks =
    scope.kind === 'workspace'
      ? []
      : warnings.filter((w) => !scopedChecks.includes(w));

  const exclusions = [
    ...result.warnings
      .filter((w) => w.includes('explicitly excluded'))
      .map(warningLabel),
    ...entities
      .filter(
        (entity) =>
          entity.kind === 'roofOpening' &&
          entity.deduction === 'excluded' &&
          isInScope(entity.id)
      )
      .map(
        (entity) =>
          `${names.get(entity.id)} · ${entity.source.reference}: excluded from covering deductions`
      ),
  ];

  return (
    <section aria-label="Roof quantities" className="space-y-3 text-xs">
      <label className="block space-y-1">
        <span className="text-[11px] text-slate-400">Quantity scope</span>
        <select
          aria-label="Quantity scope"
          value={scopeValue}
          onChange={(e) => chooseScope(e.target.value)}
          className="w-full rounded bg-slate-900 border border-slate-600 px-2 py-1 text-xs text-slate-100"
        >
          <option value="workspace">{workspaceScopeLabel}</option>
          {scope.kind === 'selection' && <option value="selection">{multipleLabel}</option>}
          {[...assemblies.keys()].map((groupId) => (
            <option key={groupId} value={`assembly:${groupId}`}>
              {assemblyLabel(groupId)}
            </option>
          ))}
          {entities.map((entity) => (
            <option key={entity.id} value={`entity:${entity.id}`}>
              {entityLabel(entity)}
            </option>
          ))}
        </select>
      </label>

      <h3 className="text-xs font-semibold text-slate-200">
        Roof quantities · {scopeLabel}
      </h3>

      {scope.kind === 'entity' && selectedSingle?.kind === 'roofOpening' && (
        <div className="rounded-lg border border-slate-700/80 bg-slate-950/60 p-2.5 space-y-1">
          <p>Parent plane: {names.get(selectedSingle.planeId)}</p>
          <p>
            Projected opening geometry:{' '}
            {format(projectedArea(selectedSingle.polygon), 'SF')}
          </p>
          <p>Deduction treatment: {selectedSingle.deduction ?? 'unspecified'}</p>
          <p className="text-slate-400">
            Individual sloped deduction is unavailable. See aggregate opening deductions under{' '}
            {names.get(selectedSingle.planeId)}.
          </p>
        </div>
      )}

      {!groups.length &&
        scope.kind !== 'workspace' &&
        selectedSingle?.kind !== 'roofOpening' && (
          <p className="text-slate-400">
            No independently attributable ledger quantities for this scope.
          </p>
        )}

      {(
        [
          'Measured construction requirements',
          'Geometry and measurement references',
          'Informational equivalents',
        ] as const
      ).map((section) => {
        const items = groups.filter((g) => g.section === section);
        const showSquares =
          section === 'Informational equivalents' && covering?.quantity != null;
        if (!items.length && !showSquares) return null;
        return (
          <section key={section} aria-label={section} className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {section}
            </h4>
            {items.map((group) => {
              const pending = group.rows.filter((r) => r.status === 'unquantified');
              return (
                <div
                  key={group.key}
                  className="rounded border border-slate-700/80 bg-slate-950/60 p-2 space-y-1"
                >
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-200">{quantityLabel(group.code)}</span>
                    <span
                      className={
                        pending.length ? 'font-mono text-amber-300' : 'font-mono text-sky-300'
                      }
                    >
                      {group.quantity === null
                        ? 'Not quantified'
                        : format(group.quantity, group.unit) +
                          (pending.length ? ' + pending' : '')}
                    </span>
                  </div>
                  {group.specification && (
                    <p className="text-[11px] text-slate-400">{group.specification}</p>
                  )}
                  <details className="text-[11px] text-slate-400">
                    <summary className="cursor-pointer hover:text-slate-200">
                      {pending.length ? `${pending.length} pending · ` : ''}Measurement sources
                    </summary>
                    <div className="pt-1 space-y-0.5">
                      {group.rows.map((row) => (
                        <p key={`${row.elementId}:${row.code}`}>
                          {names.get(row.elementId) ?? 'Roof measurement'} · {row.source.reference}:{' '}
                          {row.status === 'unquantified'
                            ? row.reason
                            : format(row.quantity, row.unit)}
                        </p>
                      ))}
                    </div>
                  </details>
                </div>
              );
            })}
            {showSquares && (
              <div className="rounded border border-slate-700/80 bg-slate-950/60 p-2 flex justify-between gap-2">
                <span className="text-slate-200">Roofing squares</span>
                <span className="font-mono text-sky-300">
                  {format(covering.quantity! / 100, 'SQ')}
                </span>
              </div>
            )}
          </section>
        );
      })}

      {scoped.shared.size > 0 && (
        <details className="rounded border border-slate-700/80 bg-slate-950/60 p-2 space-y-1">
          <summary className="cursor-pointer font-semibold text-slate-200">
            Shared construction · {scoped.shared.size}{' '}
            {scoped.shared.size === 1 ? 'item' : 'items'}
          </summary>
          <p className="text-slate-400 pt-1">
            Shared items require their full source scope. Individual quantities may not add up to
            the workspace total.
          </p>
          {[...scoped.shared].map(([key, members]) => {
            const first = members[0];
            const label =
              first.kind === 'roofSurface'
                ? `Derived ${first.purpose} · ${members.length} ${
                    members.length === 1 ? 'piece' : 'pieces'
                  }`
                : entityLabel(first);
            return (
              <div key={key} className="rounded border border-slate-800 p-1.5 text-slate-300">
                {label}
              </div>
            );
          })}
        </details>
      )}

      {scopedChecks.length > 0 && (
        <details open className="rounded border border-amber-800/60 bg-amber-950/20 p-2 space-y-1">
          <summary className="cursor-pointer font-semibold text-amber-300">
            {scope.kind !== 'workspace' ? 'Scope measurement checks' : 'Measurement checks'} (
            {scopedChecks.length})
          </summary>
          <div className="pt-1 space-y-0.5 text-amber-200/90">
            {scopedChecks.map((w, idx) => (
              <p key={idx}>{warningLabel(w)}</p>
            ))}
          </div>
        </details>
      )}

      {workspaceChecks.length > 0 && (
        <details className="rounded border border-amber-800/60 bg-amber-950/20 p-2 space-y-1">
          <summary className="cursor-pointer font-semibold text-amber-300">
            Workspace measurement checks ({workspaceChecks.length})
          </summary>
          <div className="pt-1 space-y-0.5 text-amber-200/90">
            {workspaceChecks.map((w, idx) => (
              <p key={idx}>{warningLabel(w)}</p>
            ))}
          </div>
        </details>
      )}

      {exclusions.length > 0 && (
        <details className="rounded border border-slate-700/80 bg-slate-950/60 p-2 space-y-1">
          <summary className="cursor-pointer text-slate-400">
            Explicit exclusions ({exclusions.length})
          </summary>
          <div className="pt-1 space-y-0.5 text-slate-400">
            {exclusions.map((msg, idx) => (
              <p key={idx}>{msg}</p>
            ))}
          </div>
        </details>
      )}
    </section>
  );
};
