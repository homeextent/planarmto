import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Compass,
  Image as ImageIcon,
  Layers,
  Ruler,
  Save,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CompanyBranding, ProjectSettings, WallJustification } from '../types';
import type { ProjectDocument, ScopeAssignment, ScopeKind } from '../engine/projectDocument';
import { savePersistedBranding } from '../utils/storage';

interface ProjectSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  document: ProjectDocument;
  settings: ProjectSettings;
  onUpdateSettings: (newSettings: ProjectSettings, cascadeWallHeight?: boolean) => void;
  onUpdateScopeAssignment: (kind: ScopeKind, assignment: ScopeAssignment) => void;
  onOpenExteriorAuthorityModal: () => void;
  totalWallsCount: number;
}

type SettingsTabId = 'branding' | 'drafting' | 'scope';

const SCOPE_LABELS: Record<ScopeKind, { title: string; subtitle: string }> = {
  roof: {
    title: 'Roof Scope (C.1S-B1)',
    subtitle: 'Roof planes, classified edges, fascia, eavestrough, soffit & roof thermal envelope',
  },
  foundation: {
    title: 'Foundation Scope (R5.12)',
    subtitle: 'Foundation walls, strip/pad footings, slabs, granular base, waterproofing & drainage',
  },
  site: {
    title: 'Site Scope (Non-Drafted / Manual)',
    subtitle: 'Earthworks, trenching, backfill/granular, hardscape & landscape (measured in Site workspaces or via exclusions/manual items)',
  },
};

export const ProjectSettingsModal: React.FC<ProjectSettingsModalProps> = ({
  isOpen,
  onClose,
  document,
  settings,
  onUpdateSettings,
  onUpdateScopeAssignment,
  onOpenExteriorAuthorityModal,
  totalWallsCount,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>('drafting');
  const [formSettings, setFormSettings] = useState<ProjectSettings>(() => structuredClone(settings));
  const [cascadeWallHeight, setCascadeWallHeight] = useState(false);
  const [scopeDrafts, setScopeDrafts] = useState<Record<ScopeKind, { excluded: boolean; reason: string }>>({
    roof: { excluded: false, reason: '' },
    foundation: { excluded: false, reason: '' },
    site: { excluded: false, reason: '' },
  });
  const [scopeError, setScopeError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormSettings(structuredClone(settings));
    setCascadeWallHeight(false);
    setScopeError('');
    setScopeDrafts({
      roof: {
        excluded: document.scope.assignments.roof.status === 'excluded',
        reason:
          document.scope.assignments.roof.status === 'excluded'
            ? document.scope.assignments.roof.reason
            : '',
      },
      foundation: {
        excluded: document.scope.assignments.foundation.status === 'excluded',
        reason:
          document.scope.assignments.foundation.status === 'excluded'
            ? document.scope.assignments.foundation.reason
            : '',
      },
      site: {
        excluded: document.scope.assignments.site.status === 'excluded',
        reason:
          document.scope.assignments.site.status === 'excluded'
            ? document.scope.assignments.site.reason
            : '',
      },
    });
  }, [isOpen, settings, document.scope.assignments]);

  if (!isOpen) return null;

  const branding: CompanyBranding = formSettings.companyBranding ?? {};

  const handleBrandingChange = (key: keyof CompanyBranding, value: string) => {
    setFormSettings((prev) => ({
      ...prev,
      companyBranding: {
        ...(prev.companyBranding ?? {}),
        [key]: value,
      },
    }));
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string' && result.length > 0) {
        handleBrandingChange('logoUrl', result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyScope = (kind: ScopeKind) => {
    const current = document.scope.assignments[kind];
    if (current.status === 'assigned') return;
    const draft = scopeDrafts[kind];
    if (draft.excluded) {
      const trimmed = draft.reason.trim();
      if (!trimmed) {
        setScopeError(`An exclusion reason is required before excluding ${kind} scope.`);
        return;
      }
      setScopeError('');
      onUpdateScopeAssignment(kind, { status: 'excluded', reason: trimmed });
    } else {
      setScopeError('');
      onUpdateScopeAssignment(kind, { status: 'unquantified' });
    }
  };

  const handleSave = async () => {
    // Persist reusable company branding profile (keep project-specific client/jobsite/number scoped to project)
    if (formSettings.companyBranding) {
      const { clientName: _c, jobsiteAddress: _j, projectNumber: _p, ...reusableBranding } =
        formSettings.companyBranding;
      await savePersistedBranding(reusableBranding);
    }

    // Validate & apply any pending scope exclusions on unassigned scopes
    for (const kind of ['roof', 'foundation', 'site'] as const) {
      const cur = document.scope.assignments[kind];
      if (cur.status === 'assigned') continue;
      const draft = scopeDrafts[kind];
      if (draft.excluded && !draft.reason.trim()) {
        setActiveTab('scope');
        setScopeError(`Please enter an exclusion reason for ${kind} scope before saving.`);
        return;
      }
    }

    for (const kind of ['roof', 'foundation', 'site'] as const) {
      const cur = document.scope.assignments[kind];
      if (cur.status === 'assigned') continue;
      const draft = scopeDrafts[kind];
      if (draft.excluded) {
        if (cur.status !== 'excluded' || cur.reason !== draft.reason.trim()) {
          onUpdateScopeAssignment(kind, { status: 'excluded', reason: draft.reason.trim() });
        }
      } else if (cur.status === 'excluded') {
        onUpdateScopeAssignment(kind, { status: 'unquantified' });
      }
    }

    onUpdateSettings(formSettings, cascadeWallHeight);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Project Settings & Branding"
      data-testid="project-settings-modal"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Project Settings & Branding</h2>
              <p className="text-[11px] text-slate-400">
                Company branding, drafting defaults, and explicit project scope exclusions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close Project Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Tab Navigation */}
        <div
          className="px-5 pt-3 bg-slate-950/40 border-b border-slate-800 flex items-center gap-1 shrink-0"
          role="group"
          aria-label="Settings sections"
        >
          {(
            [
              ['branding', 'Project Info & Branding', Building2],
              ['drafting', 'Floor & Drafting Defaults', Ruler],
              ['scope', 'Project Scope & Exclusions', Layers],
            ] as const
          ).map(([tabId, label, Icon]) => (
            <button
              key={tabId}
              type="button"
              data-testid={`settings-tab-${tabId}`}
              aria-pressed={activeTab === tabId}
              onClick={() => setActiveTab(tabId)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === tabId
                  ? 'bg-slate-900 border-sky-500 text-sky-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {activeTab === 'branding' && (
            <div className="space-y-4" data-testid="settings-panel-branding">
              {/* Logo Upload */}
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {branding.logoUrl ? (
                    <div className="h-12 w-24 rounded-lg bg-slate-900 border border-slate-700 p-1 flex items-center justify-center">
                      <img
                        src={branding.logoUrl}
                        alt="Company Logo Preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="h-12 w-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <div className="font-semibold text-slate-200">Company Logo</div>
                    <div className="text-[11px] text-slate-400">
                      Appears in the main header and Takeoff Report PDF / Print headers.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" />
                    <span>Upload Logo</span>
                  </button>
                  {branding.logoUrl && (
                    <button
                      type="button"
                      onClick={() => handleBrandingChange('logoUrl', '')}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 border border-slate-700 text-slate-400 hover:text-rose-300 cursor-pointer"
                      title="Remove logo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileUpload}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Company Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">Company Name</span>
                  <input
                    type="text"
                    value={branding.companyName ?? ''}
                    onChange={(e) => handleBrandingChange('companyName', e.target.value)}
                    placeholder="e.g., Summit Custom Homes"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Contact Info (Phone / Email / Web)
                  </span>
                  <input
                    type="text"
                    value={branding.contact ?? ''}
                    onChange={(e) => handleBrandingChange('contact', e.target.value)}
                    placeholder="e.g., (555) 123-4567 · info@company.ca"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-300">Company Address</span>
                  <input
                    type="text"
                    value={branding.address ?? ''}
                    onChange={(e) => handleBrandingChange('address', e.target.value)}
                    placeholder="Street, City, Province, Postal Code"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">Estimator Name</span>
                  <input
                    type="text"
                    value={branding.estimatorName ?? ''}
                    onChange={(e) => handleBrandingChange('estimatorName', e.target.value)}
                    placeholder="e.g., J. Callen"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">Project Number</span>
                  <input
                    type="text"
                    value={branding.projectNumber ?? ''}
                    onChange={(e) => handleBrandingChange('projectNumber', e.target.value)}
                    placeholder="e.g., 2026-014"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>

              {/* Project Client & Jobsite Info (wired into C.2 PDF/CSV headers) */}
              <div className="pt-3 border-t border-slate-800">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Client & Jobsite Details (Included in Takeoff Exports)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-300">Client Name</span>
                    <input
                      type="text"
                      aria-label="Client Name"
                      value={branding.clientName ?? ''}
                      onChange={(e) => handleBrandingChange('clientName', e.target.value)}
                      placeholder="e.g., Smith Residence"
                      className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-300">Jobsite Address</span>
                    <input
                      type="text"
                      aria-label="Jobsite Address"
                      value={branding.jobsiteAddress ?? ''}
                      onChange={(e) => handleBrandingChange('jobsiteAddress', e.target.value)}
                      placeholder="e.g., 42 Maple Crescent, Barrie ON"
                      className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-slate-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'drafting' && (
            <div className="space-y-4" data-testid="settings-panel-drafting">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Default Wall Height */}
                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Default Wall Height (ft)
                    </span>
                    <input
                      id="input-global-wall-height"
                      type="number"
                      step="0.25"
                      min="6"
                      max="24"
                      value={formSettings.defaultWallHeight}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val > 0) {
                          setFormSettings((prev) => ({
                            ...prev,
                            defaultWallHeight: val,
                            defaultCeilingHeight: val,
                          }));
                        }
                      }}
                      className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                  {totalWallsCount > 0 && (
                    <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={cascadeWallHeight}
                        onChange={(e) => setCascadeWallHeight(e.target.checked)}
                        className="rounded border-slate-600 bg-slate-950 text-sky-500"
                      />
                      <span>Apply to all {totalWallsCount} existing wall(s) on active Floor</span>
                    </label>
                  )}
                </div>

                {/* Default Stud Spacing (Strictly 16" or 24" O.C.) */}
                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-300 block">
                    Default Stud Spacing
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {([16, 24] as const).map((spacing) => (
                      <button
                        key={spacing}
                        type="button"
                        aria-pressed={formSettings.studSpacingInches === spacing}
                        onClick={() =>
                          setFormSettings((prev) => ({ ...prev, studSpacingInches: spacing }))
                        }
                        className={`py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                          formSettings.studSpacingInches === spacing
                            ? 'bg-sky-600 border-sky-500 text-white'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                        }`}
                      >
                        {spacing}" O.C.
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Default Wall Justification */}
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Default Wall Justification
                  </span>
                  <select
                    id="select-wall-justification"
                    value={formSettings.wallJustification}
                    onChange={(e) =>
                      setFormSettings((prev) => ({
                        ...prev,
                        wallJustification: e.target.value as WallJustification,
                      }))
                    }
                    className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="exterior_face">Exterior Face</option>
                    <option value="centerline">Centerline</option>
                    <option value="interior_face">Interior Face</option>
                  </select>
                </label>
              </div>

              {/* Canvas Display Toggles */}
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2.5">
                <span className="text-[11px] font-semibold text-slate-300 block">
                  Canvas Display Toggles
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      ['showDimensions', 'Show Dimensions'],
                      ['showRoomLabels', 'Show Room Labels'],
                      ['showMepIcons', 'Show MEP Icons'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 cursor-pointer text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={formSettings[key]}
                        onChange={(e) =>
                          setFormSettings((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="rounded border-slate-600 bg-slate-950 text-sky-500"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'scope' && (
            <div className="space-y-4" data-testid="settings-panel-scope">
              {scopeError && (
                <div
                  role="alert"
                  className="rounded-lg bg-rose-950/60 border border-rose-500/40 px-3 py-2 text-rose-200 flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{scopeError}</span>
                </div>
              )}

              <div className="space-y-3">
                {(['roof', 'foundation', 'site'] as const).map((kind) => {
                  const assignment = document.scope.assignments[kind];
                  const draft = scopeDrafts[kind];
                  const assignedNames =
                    assignment.status === 'assigned'
                      ? assignment.workspaceIds
                          .map((id) => document.workspaces.find((w) => w.id === id)?.name ?? id)
                          .join(', ')
                      : '';

                  return (
                    <div
                      key={kind}
                      className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-100">{SCOPE_LABELS[kind].title}</div>
                          <div className="text-[11px] text-slate-400">
                            {SCOPE_LABELS[kind].subtitle}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                            assignment.status === 'assigned'
                              ? 'bg-emerald-950 border-emerald-500/40 text-emerald-300'
                              : assignment.status === 'excluded'
                                ? 'bg-amber-950 border-amber-500/40 text-amber-300'
                                : 'bg-slate-800 border-slate-700 text-slate-300'
                          }`}
                        >
                          {assignment.status}
                        </span>
                      </div>

                      {assignment.status === 'assigned' ? (
                        <div className="text-[11px] text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Assigned to: {assignedNames}</span>
                        </div>
                      ) : (
                        <div className="space-y-2 pt-1">
                          <label className="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              data-testid={`scope-exclude-${kind}`}
                              checked={draft.excluded}
                              onChange={(e) => {
                                const excluded = e.target.checked;
                                setScopeDrafts((prev) => ({
                                  ...prev,
                                  [kind]: { ...prev[kind], excluded },
                                }));
                              }}
                              className="rounded border-slate-600 bg-slate-950 text-amber-500"
                            />
                            <span>Exclude {kind} scope from this project (with explicit reason)</span>
                          </label>
                          {draft.excluded && (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                data-testid={`scope-reason-${kind}`}
                                value={draft.reason}
                                onChange={(e) =>
                                  setScopeDrafts((prev) => ({
                                    ...prev,
                                    [kind]: { ...prev[kind], reason: e.target.value },
                                  }))
                                }
                                placeholder={`Reason for excluding ${kind} scope (e.g., By others / Owner supplied)`}
                                className="flex-1 rounded-lg bg-slate-900 border border-amber-500/50 px-2.5 py-1.5 text-slate-100 focus:border-amber-400 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleApplyScope(kind)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-semibold cursor-pointer"
                              >
                                Apply
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Shortcut to Exterior Envelope Authority Modal (only relevant when an Elevation workspace exists) */}
              {document.workspaces.some((w) => w.type === 'elevation') && (
                <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-100">
                      Exterior Envelope Authority
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Configure Floor vs. Elevation source authority for cladding, sheathing, WRB, and opening trim.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenExteriorAuthorityModal();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Configure Authority</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/70 flex items-center justify-end gap-2 shrink-0 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            id="save-settings-button"
            type="button"
            onClick={handleSave}
            data-testid="save-project-settings"
            className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
};
