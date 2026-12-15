import React, { useState } from 'react';
import { FolderOpen, Image as ImageIcon, Layers, X } from 'lucide-react';
import type { WorkspaceType } from '../engine/projectDocument';

const WORKSPACE_TYPE_OPTIONS: { type: WorkspaceType; label: string; defaultName: string }[] = [
  { type: 'floor', label: 'Floor', defaultName: 'Main Floor' },
  { type: 'foundation', label: 'Foundation', defaultName: 'Main Foundation' },
  { type: 'roof', label: 'Roof', defaultName: 'Main Roof' },
  { type: 'elevation', label: 'Elevation', defaultName: 'Front Elevation' },
  { type: 'site', label: 'Site', defaultName: 'Site Plan' },
];

interface StartProjectCardProps {
  onImportFiles: (files: File[]) => void;
  onCreateWorkspace: (name: string, type: WorkspaceType) => void;
  onOpenSavedProjects: () => void;
  onDismiss: () => void;
}

export const StartProjectCard: React.FC<StartProjectCardProps> = ({
  onImportFiles,
  onCreateWorkspace,
  onOpenSavedProjects,
  onDismiss,
}) => {
  const [showWorkspaceForm, setShowWorkspaceForm] = useState(false);
  const [selectedType, setSelectedType] = useState<WorkspaceType>('foundation');
  const [workspaceName, setWorkspaceName] = useState('Main Foundation');

  const handleSelectType = (type: WorkspaceType) => {
    const prevDefault = WORKSPACE_TYPE_OPTIONS.find((opt) => opt.type === selectedType)?.defaultName ?? '';
    const nextDefault = WORKSPACE_TYPE_OPTIONS.find((opt) => opt.type === type)?.defaultName ?? '';
    setSelectedType(type);
    if (!workspaceName.trim() || workspaceName.trim() === prevDefault) {
      setWorkspaceName(nextDefault);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from<File>(e.target.files) : [];
    e.target.value = '';
    if (!files.length) return;
    onImportFiles(files);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = workspaceName.trim();
    if (!trimmed) return;
    onCreateWorkspace(trimmed, selectedType);
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35 pointer-events-none print:hidden">
      <aside
        role="region"
        aria-label="Start project quick actions"
        data-testid="start-project-card"
        className="w-[min(640px,calc(100%-2rem))] pointer-events-auto"
      >
        <div className="rounded-2xl border border-slate-700/90 bg-slate-900/95 backdrop-blur-md shadow-2xl shadow-black/80 p-5 text-xs text-slate-200">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/40 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Step 1
                </span>
                <span className="text-sm font-bold text-white tracking-tight">
                  Start Your Takeoff
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Import PDF plans or site elevation photos, choose your starting workspace, or open a saved project.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss quick start"
              title="Start with Blank Floor"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label
              className="flex flex-col gap-1.5 rounded-xl border border-sky-500/40 bg-sky-950/40 hover:bg-sky-900/50 hover:border-sky-400/70 px-3.5 py-3 cursor-pointer transition-colors"
              data-testid="start-card-import"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span>Import Drawings / Photos</span>
              </span>
              <span className="text-[11px] text-slate-400 leading-snug">
                PDF plans or site elevation photos
              </span>
              <input
                type="file"
                accept=".png, .jpg, .jpeg, .webp, .svg, .pdf, application/pdf"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowWorkspaceForm((prev) => !prev)}
              aria-expanded={showWorkspaceForm}
              data-testid="start-card-create-workspace"
              className={`flex flex-col text-left gap-1.5 rounded-xl border px-3.5 py-3 cursor-pointer transition-colors ${
                showWorkspaceForm
                  ? 'border-emerald-400/70 bg-emerald-950/40'
                  : 'border-slate-700/80 bg-slate-800/70 hover:bg-slate-800 hover:border-slate-600'
              }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <Layers className="w-4 h-4 shrink-0" />
                <span>Choose Workspace</span>
              </span>
              <span className="text-[11px] text-slate-400 leading-snug">
                Start in Foundation, Roof, Elevation…
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenSavedProjects}
              data-testid="start-card-open-saved"
              className="flex flex-col text-left gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/70 hover:bg-slate-800 hover:border-slate-600 px-3.5 py-3 cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Open Saved Project</span>
              </span>
              <span className="text-[11px] text-slate-400 leading-snug">
                Resume from project directory
              </span>
            </button>
          </div>

          {showWorkspaceForm && (
            <form
              onSubmit={handleCreateSubmit}
              className="mt-3 pt-3 border-t border-slate-800 flex flex-col gap-2.5"
            >
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Starting workspace type">
                {WORKSPACE_TYPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    aria-pressed={selectedType === opt.type}
                    onClick={() => handleSelectType(opt.type)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                      selectedType === opt.type
                        ? 'bg-sky-600 border-sky-400 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  aria-label="Starting workspace name"
                  placeholder="Workspace name"
                  className="flex-1 rounded-md bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="submit"
                  disabled={!workspaceName.trim()}
                  className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  Start Workspace
                </button>
              </div>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
};
