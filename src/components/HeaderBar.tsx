import React, { useState, useRef } from 'react';
import { FloorplanState, ProjectSettings, UnitSystem, SelectionState } from '../types';
import type { WorkspaceType } from '../engine/projectDocument';
import { validatePhotoFile } from '../utils/photoUnderlayImporter';
import {
  DraftingCompass,
  RotateCcw,
  RotateCw,
  FolderOpen,
  Save,
  HelpCircle,
  Settings,
  Grid,
  Magnet,
  Compass,
  Layers,
  Printer,
  Palette,
  SlidersHorizontal,
  HardDrive,
  Image as ImageIcon,
  FileCode,
  Plus,
  LogIn,
  ClipboardList,
} from 'lucide-react';

interface HeaderBarProps {
  state: FloorplanState;
  appMode?: 'drafting' | 'report';
  onAppModeChange?: (mode: 'drafting' | 'report') => void;
  reportHasAttention?: boolean;
  projectJson: () => string;
  onLoadDocument: (value: unknown) => void;
  validateBlueprint: (next: FloorplanState) => void;
  onChange: (newState: FloorplanState) => void;
  onRoofUnitChange?: (newState: FloorplanState) => void;
  activeWorkspaceType?: WorkspaceType;
  onOpenPdfImport?: (files: File[]) => void;
  onOpenElevationPhotoImport?: (file: File) => void;
  pdfImportOpen?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  isDirty?: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave?: () => void;
  onSaveAs?: () => void;
  onOpenSettingsModal: () => void;
  onOpenRateModal?: () => void;
  onOpenHelpModal: () => void;
  onOpenPrintModal?: () => void;
  onOpenProjectDirectoryModal?: () => void;
  onNewProject?: () => void;
  onSelectUnderlay?: () => void;
  selection: SelectionState;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  state,
  appMode = 'drafting',
  onAppModeChange,
  reportHasAttention = false,
  projectJson,
  onLoadDocument,
  validateBlueprint,
  onChange,
  onRoofUnitChange,
  activeWorkspaceType,
  onOpenPdfImport,
  onOpenElevationPhotoImport,
  pdfImportOpen,
  canUndo,
  canRedo,
  isDirty,
  onUndo,
  onRedo,
  onSave,
  onSaveAs,
  onOpenSettingsModal,
  onOpenRateModal,
  onOpenHelpModal,
  onOpenPrintModal,
  onOpenProjectDirectoryModal,
  onNewProject,
  onSelectUnderlay,
  selection,
}) => {
  const latestState = useRef(state);
  latestState.current = state;
  const request = useRef(0);
  const [importError, setImportError] = useState('');

  const handleUnitToggle = (unit: UnitSystem) => {
    if (onRoofUnitChange && unit === state.settings.unitSystem) return;
    (onRoofUnitChange ?? onChange)({
      ...state,
      settings: {
        ...state.settings,
        unitSystem: unit,
      },
    });
  };

  const handleSettingChange = <K extends keyof ProjectSettings>(
    key: K,
    value: ProjectSettings[K]
  ) => {
    onChange({
      ...state,
      settings: {
        ...state.settings,
        [key]: value,
      },
    });
  };

  const handleSaveJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(projectJson());
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${state.activeProjectName || 'Project'}_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const token = ++request.current;
    const origin = latestState.current;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (token !== request.current || latestState.current !== origin) return;
      try {
        const parsed = JSON.parse(event.target?.result as string);
        onLoadDocument(parsed);
      } catch (err) {
        alert('Project import failed: ' + (err instanceof Error ? err.message : String(err)));
      }
    };
    reader.readAsText(file);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from<File>(e.target.files) : [];
    e.target.value = '';
    if (!files.length) return;
    setImportError('');
    const token = ++request.current;
    const origin = latestState.current;

    const pdfFiles = files.filter(
      (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
    );
    if (pdfFiles.length > 0 || files.length > 1) {
      if (onOpenPdfImport) {
        onOpenPdfImport(files);
      }
      return;
    }

    const file = files[0];
    if (activeWorkspaceType === 'elevation' && onOpenElevationPhotoImport) {
      const check = validatePhotoFile(file);
      if (check.ok === false) {
        setImportError(check.error);
        return;
      }
      if (
        origin.underlay &&
        !window.confirm(
          'Replace the existing blueprint underlay and calibration in the active workspace? Existing drafted geometry will be preserved.'
        )
      ) {
        return;
      }
      onOpenElevationPhotoImport(file);
      return;
    }

    if (
      origin.underlay &&
      !window.confirm(
        'Replace the existing blueprint underlay and calibration in the active workspace? Existing drafted geometry will be preserved.'
      )
    ) {
      return;
    }

    const reportImageError = () => {
      if (token === request.current) {
        setImportError('Unable to import image. Choose a valid image file and retry.');
      }
    };
    const reader = new FileReader();
    reader.onerror = reportImageError;
    reader.onload = (event) => {
      if (token !== request.current) return;
      const src = event.target?.result as string;
      const img = new Image();
      img.onerror = reportImageError;
      img.onload = () => {
        if (token !== request.current) return;
        if (latestState.current !== origin) {
          setImportError('Project changed during import. Import again.');
          return;
        }
        const defaultFpp = 50 / img.naturalWidth;
        setImportError('');
        const next: FloorplanState = {
          ...origin,
          underlay: {
            src,
            worldX: 0,
            worldY: 0,
            feetPerPixel: defaultFpp,
            opacity: 0.5,
            isLocked: true,
            isVisible: true,
            calibration: {
              status: 'uncalibrated',
              method: 'none',
            },
          },
        };
        try {
          validateBlueprint(next);
          onChange(next);
        } catch (err) {
          setImportError(err instanceof Error ? err.message : String(err));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  return (
    <header className="h-14 bg-slate-900/95 border-b border-slate-800 px-2.5 flex items-center justify-between gap-1.5 select-none shrink-0 z-30 print:hidden overflow-x-auto">
      {/* Left Zone: App Branding, Active Project & Project Lifecycle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          {state.settings.companyBranding?.logoUrl ? (
            <div className="h-8 max-w-[96px] flex items-center justify-center rounded-lg bg-slate-950 p-1 border border-slate-800 shadow-md">
              <img
                src={state.settings.companyBranding.logoUrl}
                alt="Company Logo"
                className="max-h-full max-w-full object-contain rounded"
              />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-700 flex items-center justify-center shadow-md shadow-sky-950 shrink-0" title={state.settings.companyBranding?.companyName || 'PlanarMTO'}>
              <DraftingCompass className="w-5 h-5 text-white" />
            </div>
          )}
          <div className="hidden 2xl:block">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-sm tracking-tight text-white font-sans truncate max-w-[136px]">
                {state.settings.companyBranding?.companyName || 'PlanarMTO'}
              </span>
              <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 bg-sky-950 border border-sky-600/40 text-sky-400 rounded whitespace-nowrap">
                CAD Engine
              </span>
            </div>
            <p className="text-[10px] text-slate-400 -mt-0.5 whitespace-nowrap">
              2D Material Take-Off & Estimator
            </p>
          </div>
        </div>

        <div className="h-7 w-[1px] bg-slate-800 shrink-0" />

        <div className="flex flex-col shrink-0">
          <div className="flex items-center gap-1">
            <span className="text-[9px] font-bold text-sky-400 uppercase tracking-wider whitespace-nowrap">Active Project</span>
            {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" title="Unsaved Changes"></span>}
          </div>
          <span className="text-[11px] font-semibold text-slate-100 truncate max-w-[96px] 2xl:max-w-[155px]">
            {state.activeProjectName || 'Untitled Project'}{isDirty ? '*' : ''}
          </span>
        </div>

        {/* Project Lifecycle Controls */}
        <div className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-800 shrink-0">
          {onNewProject && (
            <button
              onClick={onNewProject}
              className="px-1.5 py-1 text-emerald-400 hover:text-emerald-300 rounded-md flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
              title="Start New Project"
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span>New Project</span>
            </button>
          )}
          <button
            onClick={onSave}
            className="px-2 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-md flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer shadow-sm shadow-sky-950 whitespace-nowrap"
            title="Quick Save (Ctrl+S)"
          >
            <Save className="w-3 h-3 shrink-0" />
            <span>Save</span>
          </button>
          <button
            onClick={onSaveAs}
            className="px-1.5 py-1 text-slate-400 hover:text-white rounded-md flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
            title="Save As (Ctrl+Shift+S)"
          >
            <FileCode className="w-3 h-3 shrink-0" />
            <span>Save As</span>
          </button>
        </div>
      </div>

      {/* Center Zone: Primary Mode Switch & Drawing / Photo Underlay Controls */}
      <div className="flex items-center gap-1.5 text-xs shrink-0">
        {/* Top-Bar Mode Switch: Drafting | Takeoff Report (C.2A) */}
        {onAppModeChange && (
          <div
            className="flex items-center bg-slate-950 p-0.5 rounded-lg border border-slate-700/80 shrink-0"
            role="group"
            aria-label="Application mode"
          >
            <button
              type="button"
              aria-pressed={appMode === 'drafting'}
              data-testid="mode-switch-drafting"
              onClick={() => onAppModeChange('drafting')}
              className={`px-1.5 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                appMode === 'drafting'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <DraftingCompass className="w-3 h-3 shrink-0" />
              <span>Drafting</span>
            </button>
            <button
              type="button"
              aria-pressed={appMode === 'report'}
              data-testid="mode-switch-report"
              onClick={() => onAppModeChange('report')}
              className={`px-1.5 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors relative whitespace-nowrap ${
                appMode === 'report'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ClipboardList className="w-3 h-3 shrink-0" />
              <span>Takeoff Report</span>
              {reportHasAttention && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                  title="Unresolved authority conflicts or unverified sheet scales"
                />
              )}
            </button>
          </div>
        )}

        <div className="h-6 w-[1px] bg-slate-800 shrink-0" />

        {/* Drawing / Photo Underlay Import */}
        <label
          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center gap-1 text-[10px] font-medium cursor-pointer transition-colors border border-slate-700/60 whitespace-nowrap shrink-0"
          title="Import Blueprint / Floor Plan Image or PDF"
        >
          <ImageIcon className="w-3 h-3 text-sky-400 shrink-0" />
          <span>Import Drawing / Photo</span>
          <input
            type="file"
            accept=".png, .jpg, .jpeg, .webp, .svg, .pdf, application/pdf"
            multiple
            disabled={!!pdfImportOpen}
            onChange={handleImageUpload}
            className="hidden"
          />
        </label>

        {importError && <span role="alert" className="text-xs text-red-300">{importError}</span>}
        {state.underlay && (
          <button
            onClick={onSelectUnderlay}
            className={`px-2 py-1 rounded-lg flex items-center gap-1 text-[10px] font-medium cursor-pointer transition-colors border whitespace-nowrap shrink-0 ${
              selection.type === 'underlay'
                ? 'bg-sky-950/80 border-sky-500 text-sky-300'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700/60'
            }`}
            title="Open Blueprint Underlay Settings"
          >
            <SlidersHorizontal className="w-3 h-3 text-sky-400 shrink-0" />
            <span>Underlay Options</span>
          </button>
        )}
      </div>

      {/* Right Zone: Display Preferences, Projects, History & Utilities */}
      <div className="flex items-center gap-1 text-xs shrink-0">
        {/* Unit Selector */}
        <div className="bg-slate-950 p-0.5 rounded-lg border border-slate-800 flex items-center shrink-0">
          <button
            onClick={() => handleUnitToggle('imperial')}
            className={`px-1.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
              state.settings.unitSystem === 'imperial'
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Imperial (ft/in)
          </button>
          <button
            onClick={() => handleUnitToggle('metric')}
            className={`px-1.5 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
              state.settings.unitSystem === 'metric'
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Metric (m)
          </button>
        </div>

        {/* Theme Selector */}
        <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg px-1.5 py-1 shrink-0">
          <Palette className="w-3 h-3 text-slate-400 shrink-0" />
          <select
            value={state.settings.theme || 'dark'}
            onChange={(e) => handleSettingChange('theme', e.target.value as any)}
            className="bg-transparent text-slate-200 text-[10px] font-semibold focus:outline-none cursor-pointer [&>option]:bg-slate-900 [&>option]:text-slate-100"
          >
            <option value="dark" style={{ color: '#1E293B', backgroundColor: '#FFFFFF' }}>Dark CAD</option>
            <option value="light" style={{ color: '#1E293B', backgroundColor: '#FFFFFF' }}>Light Print</option>
            <option value="blueprint" style={{ color: '#1E293B', backgroundColor: '#FFFFFF' }}>Blueprint</option>
          </select>
        </div>

        {typeof window !== 'undefined' && window.planarMTOConfig && window.planarMTOConfig.currentUserId === 0 && window.planarMTOConfig.loginUrl && (
          <a
            href={window.planarMTOConfig.loginUrl}
            className="px-1.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 hover:text-amber-200 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Sign in with your WordPress account to enable Cloud sync"
          >
            <LogIn className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Guest Mode &bull; Sign In</span>
          </a>
        )}

        {onOpenProjectDirectoryModal && (
          <button
            onClick={onOpenProjectDirectoryModal}
            className="px-1.5 py-1 bg-slate-800 hover:bg-sky-600 hover:text-white border border-slate-700 text-slate-200 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="In-App Project Directory & Local Storage Manager"
          >
            <HardDrive className="w-3 h-3 text-sky-400 shrink-0" />
            <span>Projects</span>
          </button>
        )}

        <button
          onClick={() => (onOpenPrintModal ? onOpenPrintModal() : window.print())}
          className="p-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
          title="Print Floorplan & MTO Report (Ctrl+P)"
        >
          <Printer className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onUndo}
          disabled={!canUndo}
          className={`p-1 rounded-lg border transition-colors cursor-pointer ${
            canUndo
              ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              : 'bg-slate-900 border-slate-850 text-slate-600 cursor-not-allowed'
          }`}
          title="Undo (Ctrl+Z)"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className={`p-1 rounded-lg border transition-colors cursor-pointer ${
            canRedo
              ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              : 'bg-slate-900 border-slate-850 text-slate-600 cursor-not-allowed'
          }`}
          title="Redo (Ctrl+Y)"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>

        <div className="w-[1px] h-5 bg-slate-800 mx-0.5" />

        <button
          onClick={onOpenSettingsModal}
          className="p-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 hover:text-sky-300 rounded-lg transition-colors cursor-pointer"
          title="Global Project & Engine Settings"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        {onOpenRateModal && (
          <button
            onClick={onOpenRateModal}
            className="p-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-400 hover:text-amber-300 rounded-lg transition-colors cursor-pointer"
            title="Material Catalogue & Optional Pricing"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          onClick={handleSaveJson}
          className="p-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
          title="Save Project JSON"
        >
          <Save className="w-3.5 h-3.5" />
        </button>

        <label
          className="p-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
          title="Import JSON Project"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <input
            type="file"
            accept=".json"
            onChange={handleLoadJson}
            className="hidden"
          />
        </label>

        <button
          onClick={onOpenHelpModal}
          className="p-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-400 rounded-lg transition-colors cursor-pointer"
          title="Quick Reference & Shortcuts"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
