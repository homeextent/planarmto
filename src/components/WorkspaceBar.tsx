import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ProjectDocument, WorkspaceType } from '../engine/projectDocument';

const types: WorkspaceType[] = ['floor', 'roof', 'foundation', 'elevation', 'site'];
const labels: Record<WorkspaceType, string> = {
  floor: 'Floor',
  roof: 'Roof',
  foundation: 'Foundation',
  elevation: 'Elevation',
  site: 'Site',
};

interface Props {
  document: ProjectDocument;
  onSelect: (id: string) => void;
  onAdd: (name: string, type: WorkspaceType) => void;
  onRename: (id: string, name: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onDelete: (id: string) => void;
}

export function WorkspaceBar({ document, onSelect, onAdd, onRename, onMove, onDelete }: Props) {
  const [adding, setAdding] = useState(false);
  const [type, setType] = useState<WorkspaceType>('floor');
  const [name, setName] = useState('');
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const active = document.workspaces.find((w) => w.id === document.activeWorkspaceId)!;
  const index = document.workspaces.indexOf(active);

  useEffect(() => {
    if (!adding) return;
    nameInputRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setAdding(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [adding]);

  const handleCloseModal = () => {
    setAdding(false);
    setName('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd(name.trim(), type);
    setAdding(false);
    setName('');
  };

  return (
    <section
      aria-label="Project workspaces"
      className="shrink-0 bg-slate-900 border-b border-slate-800 px-3 py-1.5 text-xs"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* Left: Workspace Tabs + Add Workspace */}
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Workspaces
          </span>
          <div role="group" aria-label="Select workspace" className="flex items-center gap-1.5 flex-wrap">
            {document.workspaces.map((w) => {
              const isActive = w.id === active.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onSelect(w.id)}
                  className={`rounded-md px-3 py-1.5 border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-sky-900/90 border-sky-400 text-white shadow-sm shadow-sky-950/50'
                      : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-800 hover:border-slate-600'
                  }`}
                >
                  <span className={isActive ? 'text-sky-200 font-semibold' : 'text-slate-400 font-semibold'}>
                    {labels[w.type]}:
                  </span>{' '}
                  <span className="font-medium">{w.name}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="+ Add workspace"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-sky-500/60 text-sky-300 font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add workspace</span>
          </button>
        </div>

        {/* Right: Active-Workspace Action Cluster */}
        <div className="flex items-center gap-1.5 pl-2 border-l border-slate-800 ml-auto">
          <div className="inline-flex items-center rounded-md border border-slate-700 bg-slate-800/80 overflow-hidden">
            <button
              type="button"
              aria-label="Move workspace left"
              title="Move active workspace left"
              disabled={index === 0}
              onClick={() => onMove(active.id, -1)}
              className="px-2 py-1.5 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer border-r border-slate-700"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Move workspace right"
              title="Move active workspace right"
              disabled={index === document.workspaces.length - 1}
              onClick={() => onMove(active.id, 1)}
              className="px-2 py-1.5 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            title="Rename active workspace"
            onClick={() => {
              const next = window.prompt('Workspace name', active.name);
              if (next?.trim()) onRename(active.id, next);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-200 font-medium transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Rename</span>
          </button>

          <button
            type="button"
            title="Delete active workspace"
            disabled={document.workspaces.length === 1}
            onClick={() => {
              if (
                window.confirm(
                  'Delete "' + active.name + '" and its blueprint and geometry? This cannot be undone.'
                )
              ) {
                onDelete(active.id);
              }
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-950/50 border border-red-500/30 hover:bg-red-900/70 text-red-300 font-medium disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {/* Centered Add Workspace Modal Dialog */}
      {adding && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add workspace"
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-slate-200"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
              <div className="flex items-center gap-2 font-bold text-sm text-sky-300">
                <Layers className="w-4 h-4 text-sky-400" aria-hidden="true" />
                <span>Add Workspace</span>
              </div>
              <button
                type="button"
                aria-label="Close add workspace dialog"
                onClick={handleCloseModal}
                className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              <div>
                <label
                  htmlFor="add-workspace-type"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5"
                >
                  Workspace Type
                </label>
                <select
                  id="add-workspace-type"
                  aria-label="Workspace type"
                  value={type}
                  onChange={(e) => setType(e.target.value as WorkspaceType)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                >
                  {types.map((t) => (
                    <option key={t} value={t}>
                      {labels[t]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="add-workspace-name"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5"
                >
                  Workspace Name
                </label>
                <input
                  ref={nameInputRef}
                  id="add-workspace-name"
                  type="text"
                  aria-label="New workspace name"
                  placeholder="e.g. Main Floor, Garage Roof, Front Elevation"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-sm shadow-sky-950/50 cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
