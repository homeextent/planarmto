import React from 'react';
import {parseDimension} from '../engine/precisionDrafting';
import {resizeWallSegment} from '../engine/floorPrecision';
import {
  formatPdfSheetDimensions,
  getUnderlayCalibrationDisplay,
} from '../engine/pdfScaleCalibration';
import {
  FloorplanState,
  SelectionState,
  WallType,
  FloorFinish,
  CeilingType,
  CEILING_MULTIPLIERS,
  ApertureType,
  ActiveTool,
} from '../types';
import {
  detectRoomFaces,
  getWallGeometry,
  getWallThickness,
  getNetInteriorPolygon,
  calculateSignedPolygonArea,
  calculatePolygonPerimeter,
} from '../engine/cadMath';
import { DEFAULT_WINDOW_WIDTH, DEFAULT_WINDOW_HEIGHT } from '../constants/stamps';
import { Settings2, Trash2, X, Sliders, Box, Layers, RotateCw, Type } from 'lucide-react';

import { useProject } from '../context/ProjectContext';

interface InspectorPanelProps {
  state: FloorplanState;
  onChange: (newState: FloorplanState) => void;
  selection: SelectionState;
  onClose: () => void;
  onDelete: () => void;
  onToolChange?: (tool: ActiveTool) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  state,
  onChange,
  selection,
  onClose,
  onDelete,
  onToolChange,
}) => {
  const { saveSnapSetting } = useProject();
  if (selection.type === 'none' || !selection.id) return null;

  const nodeMap = new Map();
  state.nodes.forEach((n) => nodeMap.set(n.id, n));

  // 1. WALL INSPECTOR
  if (selection.type === 'wall') {
    const wall = state.walls.find((w) => w.id === selection.id);
    if (!wall) return null;
    const geom = getWallGeometry(wall, nodeMap);

    const handleWallTypeChange = (type: WallType) => {
      const updatedWalls = state.walls.map((w) => {
        if (w.id === wall.id) {
          let thickness = w.thickness;
          let finishExterior = w.finishExterior;

          if (type === 'partition_2x4' || type === 'interior_2x4') {
            thickness = 4.5 / 12; // 0.375 ft
            finishExterior = 'none';
          } else if (type === 'exterior_2x6') {
            thickness = 6.5 / 12; // 0.5417 ft
            finishExterior = 'vinyl_siding';
          } else if (type === 'foundation_wall') {
            thickness = 10 / 12; // 0.8333 ft
            finishExterior = 'none'; // Damp-proofing logic
          } else if (type === 'plumbing_2x6' || type === 'bearing_2x6') {
            thickness = 6.5 / 12;
            finishExterior = 'none';
          } else {
            // Default thickness logic for other types
            thickness = (type as string).includes('2x6') ? 0.5417 : 0.375;
          }

          return {
            ...w,
            wallType: type,
            thickness,
            finishExterior,
          };
        }
        return w;
      });
      onChange({ ...state, walls: updatedWalls });
    };

    const handleHeightChange = (height: number) => {
      const updatedWalls = state.walls.map((w) =>
        w.id === wall.id ? { ...w, height } : w
      );
      onChange({ ...state, walls: updatedWalls });
    };

    const handleFinishChange = (finish: 'vinyl_siding' | 'vinyl_board_batten' | 'brick_veneer' | 'fiber_cement' | 'stucco' | 'none') => {
      const updatedWalls = state.walls.map((w) =>
        w.id === wall.id ? { ...w, finishExterior: finish } : w
      );
      onChange({ ...state, walls: updatedWalls });
    };

    return (
      <div className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-sky-400">
            <Sliders className="w-4 h-4" />
            <span>Wall Segment Properties</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Wall Framing Type
            </label>
            <select
              value={wall.wallType}
              onChange={(e) => handleWallTypeChange(e.target.value as WallType)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <option value="exterior_2x6">Exterior 2x6 (Insulated + Sheathing)</option>
              <option value="interior_2x4">Interior 2x4 Partition</option>
              <option value="plumbing_2x6">Plumbing Wet Wall 2x6</option>
              <option value="bearing_2x6">Load Bearing 2x6</option>
              <option value="foundation_wall">Foundation Wall</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Length (centerline)
              </label>
              <input key={wall.id+'-'+geom?.length} aria-label="Wall centerline length" defaultValue={geom?String(Number((state.settings.unitSystem==='metric'?geom.length*.3048:geom.length).toFixed(6))):''} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs" onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{const n=parseDimension(e.target.value,state.settings.unitSystem==='metric');if(n!==null&&geom&&Math.abs(n-geom.length)<1e-6)return;try{if(n===null)throw Error('Enter a positive dimension.');onChange(resizeWallSegment(state,wall.id,n));}catch(err){e.target.value=geom?String(Number((state.settings.unitSystem==='metric'?geom.length*.3048:geom.length).toFixed(6))):'';alert(err instanceof Error?err.message:String(err));}}}/>
              <p className="text-[10px] text-slate-400">Start fixed; free end only.</p>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Wall Height (ft)
              </label>
              <input
                type="number"
                step="0.5"
                min="6"
                max="24"
                value={wall.height}
                onChange={(e) => handleHeightChange(parseFloat(e.target.value) || 8)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono focus:border-sky-500"
              />
            </div>
          </div>

          {/* Variable Wall Thickness Slider & Presets */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">
                Assembly Thickness
              </label>
              <span className="text-xs font-mono font-bold text-sky-400">
                {(getWallThickness(wall) * 12).toFixed(1)}" (
                {getWallThickness(wall).toFixed(2)} ft)
              </span>
            </div>
            <input
              type="range"
              min="3"
              max="16"
              step="0.5"
              value={(wall.thickness || 0.375) * 12}
              onChange={(e) => {
                const inches = parseFloat(e.target.value) || 4.5;
                const updatedWalls = state.walls.map((w) =>
                  w.id === wall.id ? { ...w, thickness: inches / 12 } : w
                );
                onChange({ ...state, walls: updatedWalls });
              }}
              className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-sky-500 mb-2"
            />
            <div className="flex items-center gap-1">
              {[
                { label: '4.5" (2x4)', val: 4.5 / 12 },
                { label: '6.5" (2x6)', val: 6.5 / 12 },
                { label: '8" (CMU)', val: 8 / 12 },
                { label: '10"', val: 10 / 12 },
                { label: '12" (Fdn)', val: 12 / 12 },
              ].map((p) => {
                const isActive = Math.abs((wall.thickness || 0.375) - p.val) < 0.02;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      const updatedWalls = state.walls.map((w: any) =>
                        w.id === wall.id ? { ...w, thickness: p.val } : w
                      );
                      onChange({ ...state, walls: updatedWalls });
                    }}
                    className={`flex-1 py-1 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-sky-600/30 border-sky-500 text-sky-300'
                        : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Exterior Cladding Skin
            </label>
            <select
              value={wall.finishExterior || 'vinyl_siding'}
              onChange={(e) => handleFinishChange(e.target.value as any)}
              disabled={wall.wallType === 'foundation_wall'}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500 [&>option]:bg-slate-900 [&>option]:text-slate-100 disabled:opacity-50"
            >
              <option value="vinyl_siding">Vinyl Horizontal / Lap Siding</option>
              <option value="vinyl_board_batten">Vinyl Board &amp; Batten / Vertical Siding</option>
              <option value="brick_veneer">Architectural Brick / Stone Veneer</option>
              <option value="fiber_cement">Fiber Cement Siding</option>
              <option value="stucco">Cement Stucco</option>
              <option value="none">None (Interior wall)</option>
            </select>
          </div>

          {wall.wallType !== 'foundation_wall' && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Insulation Cavity Type
                </label>
                <select
                  value={wall.insulationType ?? ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? undefined : e.target.value;
                    const updatedWalls = state.walls.map((w: any) =>
                      w.id === wall.id ? { ...w, insulationType: val } : w
                    );
                    onChange({ ...state, walls: updatedWalls });
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500 [&>option]:bg-slate-900 [&>option]:text-slate-100"
                >
                  <option value="">Global Default</option>
                  <option value="fiberglass_batt_r20">Fiberglass Batt R-20</option>
                  <option value="mineral_wool_batt_r22">Mineral Wool R-23</option>
                  <option value="closed_cell_foam_wall_r22">Closed-Cell Spray Foam R-22</option>
                  <option value="open_cell_foam">Open-Cell Spray Foam</option>
                  <option value="none">Uninsulated</option>
                </select>
              </div>

              {(((wall.insulationType || state.settings.defaultWallInsulationType || '').includes('foam') ||
                (wall.insulationType || state.settings.defaultWallInsulationType || '').includes('cell')) &&
                wall.insulationType !== 'none' &&
                wall.insulationType !== 'uninsulated') && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] uppercase font-bold text-slate-400">
                      Insulation Depth (Inches)
                    </label>
                    <span className="text-xs font-mono font-bold text-sky-400">
                      {(wall.insulationDepthInches ?? ((wall.insulationType || state.settings.defaultWallInsulationType || '').includes('open') ? 3.5 : 3.67)).toFixed(2)}"
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="12"
                    step="0.25"
                    value={wall.insulationDepthInches ?? ((wall.insulationType || state.settings.defaultWallInsulationType || '').includes('open') ? 3.5 : 3.67)}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const updatedWalls = state.walls.map((w: any) =>
                        w.id === wall.id ? { ...w, insulationDepthInches: val } : w
                      );
                      onChange({ ...state, walls: updatedWalls });
                    }}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          {wall.wallType === 'foundation_wall' && (
            <div className="p-3 bg-sky-950/30 border border-sky-500/30 rounded-xl space-y-3">
              <div className="text-[10px] uppercase font-bold text-sky-400">Foundation Dimensions</div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Wall Height (ft)</label>
                  <input
                    type="number"
                    value={wall.foundationDetails?.wallHeight ?? 8}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 8;
                      const updatedWalls = state.walls.map(w => w.id === wall.id ? {
                        ...w,
                        foundationDetails: { ...w.foundationDetails, wallHeight: val }
                      } : w);
                      onChange({ ...state, walls: updatedWalls });
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Slab Thick (in)</label>
                  <input
                    type="number"
                    value={wall.foundationDetails?.slabThickness ?? 4}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 4;
                      const updatedWalls = state.walls.map(w => w.id === wall.id ? {
                        ...w,
                        foundationDetails: { ...w.foundationDetails, slabThickness: val }
                      } : w);
                      onChange({ ...state, walls: updatedWalls });
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Footing Width (in)</label>
                  <input
                    type="number"
                    value={wall.foundationDetails?.footingWidth ?? 20}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 20;
                      const updatedWalls = state.walls.map(w => w.id === wall.id ? {
                        ...w,
                        foundationDetails: { ...w.foundationDetails, footingWidth: val }
                      } : w);
                      onChange({ ...state, walls: updatedWalls });
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Footing Thick (in)</label>
                  <input
                    type="number"
                    value={wall.foundationDetails?.footingThickness ?? 10}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 10;
                      const updatedWalls = state.walls.map(w => w.id === wall.id ? {
                        ...w,
                        foundationDetails: { ...w.foundationDetails, footingThickness: val }
                      } : w);
                      onChange({ ...state, walls: updatedWalls });
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-xs">
              <input
                type="checkbox"
                checked={wall.soundInsulated || false}
                onChange={(e) => {
                  const updatedWalls = state.walls.map((w: any) =>
                    w.id === wall.id ? { ...w, soundInsulated: e.target.checked } : w
                  );
                  onChange({ ...state, walls: updatedWalls });
                }}
                className="rounded bg-slate-950 border-slate-700 text-sky-500"
              />
              <span>{wall.wallType === 'foundation_wall' ? 'Damp-proofing Applied' : 'Sound Batt Insulation'}</span>
            </label>

            <button
              onClick={onDelete}
              className="px-2 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. ROOM INSPECTOR
  if (selection.type === 'room') {
    const room = state.rooms.find((r) => r.id === selection.id);
    if (!room) return null;

    // Derived net metrics
    const wallThicknesses = (room.wallIds || []).map((wid) => {
      const w = state.walls.find((wall) => wall.id === wid);
      return w ? getWallThickness(w) : (state.settings.defaultWallThickness || 0.375);
    });
    const netPolygon = getNetInteriorPolygon(room.points, wallThicknesses);
    const netArea = Math.abs(calculateSignedPolygonArea(netPolygon));
    const netPerimeter = calculatePolygonPerimeter(netPolygon);

    const isFoundationRoom = room.roomType === 'Basement / Foundation Space' || room.wallIds.some(wid => {
      const w = state.walls.find(wall => wall.id === wid);
      return w?.wallType === 'foundation_wall';
    });

    const handleRoomNameChange = (name: string) => {
      const isBasement = name === 'Basement / Foundation Space';
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, name, roomType: isBasement ? name : r.roomType } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleRoomTypeChange = (roomType: string) => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, roomType } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleSlabThicknessChange = (slabThickness: number) => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, slabThickness } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleCeilingHeightChange = (ceilingHeight: number) => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, ceilingHeight } : r
      );
      const updatedWalls = state.walls.map((w) =>
        room.wallIds.includes(w.id) ? { ...w, height: ceilingHeight } : w
      );
      onChange({ ...state, rooms: updatedRooms, walls: updatedWalls });
    };

    const handleWallDrywallTypeChange = (wallDrywallType: 'drywall_12' | 'drywall_58' | 'drywall_greenboard_12') => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, wallDrywallType } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleCeilingDrywallTypeChange = (ceilingDrywallType: 'drywall_12' | 'drywall_58') => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, ceilingDrywallType } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleCeilingDrywallToggle = (includeCeilingDrywall: boolean) => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, includeCeilingDrywall, includeResilientChannel: includeCeilingDrywall ? true : false } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleResilientChannelToggle = (includeResilientChannel: boolean) => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, includeResilientChannel } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleCeilingTypeChange = (ceilingType: CeilingType) => {
      const ceilingMultiplier = CEILING_MULTIPLIERS[ceilingType];
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, ceilingType, ceilingMultiplier } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleCeilingMultiplierChange = (ceilingMultiplier: number) => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, ceilingMultiplier } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleFinishChange = (floorFinish: FloorFinish) => {
      const updatedRooms = state.rooms.map((r) =>
        r.id === room.id ? { ...r, floorFinish } : r
      );
      onChange({ ...state, rooms: updatedRooms });
    };

    const handleFoundationWallUpdate = (key: string, value: number) => {
      const updatedWalls = state.walls.map((w) => {
        if (room.wallIds.includes(w.id) && w.wallType === 'foundation_wall') {
          if (key === 'thickness') return { ...w, thickness: value / 12 };
          return {
            ...w,
            foundationDetails: {
              ...w.foundationDetails,
              [key]: value,
            },
          };
        }
        return w;
      });
      onChange({ ...state, walls: updatedWalls });
    };

    const roomPresets = [
      'Primary Bedroom',
      'Bedroom 2',
      'Bedroom 3',
      'Guest Bedroom',
      'Bathroom (Full)',
      'Primary Ensuite',
      'Powder Room (Half Bath)',
      'Kitchen',
      'Living Room',
      'Dining Room',
      'Great Room',
      'Home Office',
      'Laundry / Utility',
      'Mudroom / Entry',
      'Walk-In Closet',
      'Mechanical Room',
      'Garage (Attached)',
      'Basement / Foundation Space',
      'Deck',
      'Patio / Hardscape',
      'Covered Patio / Porch',
    ];

    // Get current values from first foundation wall found
    const firstFdnWall = state.walls.find(w => room.wallIds.includes(w.id) && w.wallType === 'foundation_wall');
    const fdnWallThickness = firstFdnWall ? Math.round((firstFdnWall.thickness || 0.833) * 12) : 10;
    const fdnWallHeight = firstFdnWall?.foundationDetails?.wallHeight ?? 8;
    const fdnFootingWidth = firstFdnWall?.foundationDetails?.footingWidth ?? 16;
    const fdnFootingThickness = firstFdnWall?.foundationDetails?.footingThickness ?? 8;

    return (
      <div className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-sky-400">
            <Box className="w-4 h-4" />
            <span>Room Face Properties</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Room Type / Usage Preset
            </label>
            <select
              value={roomPresets.includes(room.name) ? room.name : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  handleRoomNameChange(e.target.value);
                }
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500 mb-1.5"
            >
              <option value="__custom__">Custom Name / Manual Entry...</option>
              {roomPresets.map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Custom room label..."
              value={room.name}
              onChange={(e) => handleRoomNameChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500 font-medium"
            />
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Floor Finish Package
            </label>
            <select
              value={room.floorFinish}
              onChange={(e) => handleFinishChange(e.target.value as FloorFinish)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <option value="hardwood">Hardwood Plank Flooring</option>
              <option value="luxury_vinyl_plank">Luxury Vinyl Plank (LVP)</option>
              <option value="porcelain_tile">Porcelain / Ceramic Tile</option>
              <option value="carpet">Plush Carpet & Underpad</option>
              <option value="polished_concrete">Polished Concrete</option>
              <option value="osb_subfloor_only">OSB Subfloor Only (Unfinished)</option>
            </select>
          </div>

          {!isFoundationRoom && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Floor / Subfloor Insulation
                </label>
                <select
                  value={room.floorInsulationType || state.settings.defaultFloorInsulationType || 'none'}
                  onChange={(e) => {
                    const updatedRooms = state.rooms.map((r) =>
                      r.id === room.id ? { ...r, floorInsulationType: e.target.value } : r
                    );
                    onChange({ ...state, rooms: updatedRooms });
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500 [&>option]:bg-slate-900 [&>option]:text-slate-100"
                >
                  <option value="none">Uninsulated / None (Standard Baseline)</option>
                  <option value="closed_cell_foam_floor_r31">Closed-Cell Spray Foam R-31 ($/BF)</option>
                  <option value="fiberglass_floor_batt_r30">Fiberglass Floor Batt R-30 ($/SF)</option>
                  <option value="mineral_wool_batt_r22">Mineral Wool Batt R-22 ($/SF)</option>
                </select>
              </div>

              {((room.floorInsulationType || state.settings.defaultFloorInsulationType || '').includes('foam') ||
                (room.floorInsulationType || state.settings.defaultFloorInsulationType || '').includes('cell')) &&
                (room.floorInsulationType || state.settings.defaultFloorInsulationType || 'none') !== 'none' &&
                (room.floorInsulationType || state.settings.defaultFloorInsulationType || 'none') !== 'uninsulated' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] uppercase font-bold text-slate-400">
                      Floor Spray Foam Depth
                    </label>
                    <span className="text-xs font-mono font-bold text-sky-400">
                      {(room.floorInsulationDepthInches ?? 5.17).toFixed(2)}"
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1.0"
                    max="12.0"
                    step="0.25"
                    value={room.floorInsulationDepthInches ?? 5.17}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const updatedRooms = state.rooms.map((r) =>
                        r.id === room.id ? { ...r, floorInsulationDepthInches: val } : r
                      );
                      onChange({ ...state, rooms: updatedRooms });
                    }}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-800">
            <div className="text-[10px] uppercase font-bold text-sky-400 mb-2">Wall Options</div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Wall Drywall Type
              </label>
              <select
                value={room.wallDrywallType || 'drywall_12'}
                onChange={(e) => handleWallDrywallTypeChange(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="drywall_12">1/2" Standard Board</option>
                <option value="drywall_58">5/8" Type X Fire-Rated</option>
                <option value="drywall_greenboard_12">1/2" Moisture Board (Greenboard)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 bg-slate-950/70 p-2 rounded-xl border border-slate-800">
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium">Net Floor Area</div>
              <div className="text-sm font-bold text-emerald-400 font-mono">{netArea.toFixed(1)} SF</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium">Ceiling Height</div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  step="0.5"
                  min="6"
                  max="24"
                  value={room.ceilingHeight || 8}
                  onChange={(e) => handleCeilingHeightChange(parseFloat(e.target.value) || 8)}
                  className="w-full bg-transparent text-sm font-bold text-sky-400 font-mono focus:outline-none"
                />
                <span className="text-[10px] text-slate-500 font-bold">FT</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800">
            <div className="text-[10px] uppercase font-bold text-sky-400 mb-2">Ceiling Options</div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-xs">
                <input
                  type="checkbox"
                  checked={room.includeCeilingDrywall ?? true}
                  onChange={(e) => handleCeilingDrywallToggle(e.target.checked)}
                  className="rounded bg-slate-950 border-slate-700 text-sky-500"
                />
                <span>Include Ceiling Drywall & Paint</span>
              </label>

              {room.includeCeilingDrywall !== false && (
                <div className="pl-6 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-300 text-[11px]">
                    <input
                      type="checkbox"
                      checked={room.includeResilientChannel || false}
                      onChange={(e) => handleResilientChannelToggle(e.target.checked)}
                      className="rounded bg-slate-950 border-slate-700 text-sky-500"
                    />
                    <span>Include Resilient Channel (RC-1)</span>
                  </label>

                  <div className="mt-2">
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Ceiling Drywall Type
                    </label>
                    <select
                      value={room.ceilingDrywallType || 'drywall_12'}
                      onChange={(e) => handleCeilingDrywallTypeChange(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      <option value="drywall_12">1/2" Standard Board</option>
                      <option value="drywall_58">5/8" Type X Fire-Rated</option>
                    </select>
                  </div>
                </div>
              )}

              {room.includeCeilingDrywall !== false && (
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Ceiling Profile
                    </label>
                    <select
                      value={room.ceilingType || 'flat'}
                      onChange={(e) => handleCeilingTypeChange(e.target.value as CeilingType)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500"
                    >
                      <option value="flat">Flat (1.00x)</option>
                      <option value="vaulted">Vaulted (1.18x)</option>
                      <option value="tray">Tray (1.25x)</option>
                      <option value="coffered">Coffered (1.45x)</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                      Area Multiplier
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1.0"
                      value={room.ceilingMultiplier || 1.0}
                      onChange={(e) => handleCeilingMultiplierChange(parseFloat(e.target.value) || 1.0)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-200 font-mono focus:border-sky-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {isFoundationRoom && (
            <div className="p-3 bg-sky-950/30 border border-sky-500/30 rounded-xl space-y-3">
              <div className="text-[10px] uppercase font-bold text-sky-400">Foundation & Slab Settings</div>
              
              <div>
                <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Slab Thickness</label>
                <div className="flex items-center gap-1">
                  {[4, 5, 6].map((v) => (
                    <button
                      key={v}
                      onClick={() => handleSlabThicknessChange(v)}
                      className={`flex-1 py-1 rounded text-[10px] font-mono border transition-colors ${
                        (room.slabThickness || state.settings.slabThicknessInches || 4) === v
                          ? 'bg-sky-600/30 border-sky-500 text-sky-300'
                          : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {v}"
                    </button>
                  ))}
                  <input
                    type="number"
                    value={room.slabThickness || state.settings.slabThicknessInches || 4}
                    onChange={(e) => handleSlabThicknessChange(parseFloat(e.target.value) || 4)}
                    className="w-12 bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-[10px] text-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Wall Thick (in)</label>
                  <select
                    value={fdnWallThickness}
                    onChange={(e) => handleFoundationWallUpdate('thickness', parseInt(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10px] text-slate-200"
                  >
                    <option value={8}>8"</option>
                    <option value={10}>10"</option>
                    <option value={12}>12"</option>
                  </select>
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Wall Height (ft)</label>
                  <input
                    type="number"
                    value={fdnWallHeight}
                    onChange={(e) => handleFoundationWallUpdate('wallHeight', parseFloat(e.target.value) || 8)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10px] text-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Footing Width (in)</label>
                  <input
                    type="number"
                    value={fdnFootingWidth}
                    onChange={(e) => handleFoundationWallUpdate('footingWidth', parseFloat(e.target.value) || 16)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10px] text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Footing Thick (in)</label>
                  <input
                    type="number"
                    value={fdnFootingThickness}
                    onChange={(e) => handleFoundationWallUpdate('footingThickness', parseFloat(e.target.value) || 8)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10px] text-slate-200 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-800 flex justify-end">
            <button
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Delete Room
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. APERTURE INSPECTOR
  if (selection.type === 'aperture') {
    const ap = state.apertures.find((a) => a.id === selection.id);
    if (!ap) return null;

    const hostWall = state.walls.find((w) => w.id === ap.wallId);
    const hostGeom = hostWall ? getWallGeometry(hostWall, nodeMap) : null;
    const wallLength = hostGeom ? hostGeom.length : 10;
    const minJamb = 1 / 12; // 1" minimum jamb from wall ends
    const maxSafeWidth = Math.max(minJamb, wallLength - 2 * minJamb);
    const maxOffset = Math.max(minJamb, wallLength - ap.width - minJamb);

    const isWindow = ap.type.startsWith('window_');
    const isDoor = !isWindow;

    const apertureOptions = [
      { label: 'Passage Door (32")', type: 'door_passage', w: 32 / 12, h: 80 / 12 },
      { label: 'Exterior Entry Door (36")', type: 'door_exterior', w: 36 / 12, h: 80 / 12 },
      { label: 'Pocket Door', type: 'door_pocket', w: 32 / 12, h: 80 / 12 },
      { label: 'Bifold Door (30")', type: 'door_bifold_single', w: 30 / 12, h: 80 / 12 },
      { label: 'Double Bifold (60")', type: 'door_bifold_double', w: 60 / 12, h: 80 / 12 },
      { label: 'Patio Slider (6\')', type: 'door_sliding_patio', w: 6, h: 80 / 12 },
      { label: 'Garage Overhead Bay (9\')', type: 'door_garage', w: 9, h: 84 / 12 },
      { label: 'Cased Opening', type: 'cased_opening', w: 36 / 12, h: 80 / 12 },
      { label: 'Standard Window', type: 'window_standard', w: DEFAULT_WINDOW_WIDTH, h: DEFAULT_WINDOW_HEIGHT },
    ];

    const handleUpdateAperture = (updates: Partial<typeof ap>) => {
      const updated = state.apertures.map((a) =>
        a.id === ap.id ? { ...a, ...updates } : a
      );
      onChange({ ...state, apertures: updated });
    };

    const handleWidthChange = (width: number) => {
      const safeWidth = Math.min(maxSafeWidth, Math.max(1.0 / 12, width));
      const clampedOffset = Math.max(minJamb, Math.min(wallLength - safeWidth - minJamb, ap.offset));
      handleUpdateAperture({
        width: Math.round(safeWidth * 100) / 100,
        offset: Math.round(clampedOffset * 100) / 100,
      });
    };

    const handleHeightChange = (height: number) => {
      handleUpdateAperture({ height: Math.max(1.0 / 12, height) });
    };

    const handleOffsetChange = (offset: number) => {
      const clampedOffset = Math.max(minJamb, Math.min(maxOffset, offset));
      handleUpdateAperture({ offset: Math.round(clampedOffset * 100) / 100 });
    };

    const handlePresetOrTypeChange = (w: number, h: number, type?: ApertureType) => {
      const safeWidth = Math.min(maxSafeWidth, Math.max(1.0 / 12, w));
      const clampedOffset = Math.max(minJamb, Math.min(wallLength - safeWidth - minJamb, ap.offset));
      const updates: Partial<typeof ap> = {
        width: Math.round(safeWidth * 100) / 100,
        height: Math.round(h * 100) / 100,
        offset: Math.round(clampedOffset * 100) / 100,
      };
      if (type) updates.type = type;
      handleUpdateAperture(updates);
    };

    const handleWindowFinishChange = (windowFinish: 'white' | 'black') => {
      handleUpdateAperture({ windowFinish });
    };

    const handleWindowStyleChange = (windowStyle: 'slider' | 'fixed' | 'casement' | 'single_hung' | 'double_hung' | 'awning') => {
      handleUpdateAperture({ windowStyle });
    };

    const handleExteriorTrimChange = (exteriorTrim: 'fin' | 'brickmold' | 'capping' | 'brickmold_subsill') => {
      handleUpdateAperture({ exteriorTrim });
    };

    const distFromStart = ap.offset;
    const distFromEnd = Math.max(0, wallLength - (ap.offset + ap.width));

    return (
      <div className="absolute top-16 right-88 w-76 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-sky-400">
            <Layers className="w-4 h-4" />
            <span>Aperture Properties</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Aperture Type
            </label>
            <select
              value={apertureOptions.some(o => o.type === ap.type) ? ap.type : (isWindow ? 'window_standard' : 'door_passage')}
              onChange={(e) => {
                const selected = apertureOptions.find(opt => opt.type === e.target.value);
                if (selected) {
                  handlePresetOrTypeChange(selected.w, selected.h, selected.type as ApertureType);
                }
              }}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <optgroup label="Doors" className="bg-slate-900">
                {apertureOptions.filter(o => o.type.startsWith('door') || o.type === 'cased_opening').map(o => (
                  <option key={o.type} value={o.type}>{o.label}</option>
                ))}
              </optgroup>
              <optgroup label="Windows" className="bg-slate-900">
                {apertureOptions.filter(o => o.type.startsWith('window')).map(o => (
                  <option key={o.type} value={o.type}>{o.label}</option>
                ))}
              </optgroup>
            </select>
          </div>

          {isWindow && (
            <>
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Window Finish
                </label>
                <select
                  value={ap.windowFinish || 'white'}
                  onChange={(e) => handleWindowFinishChange(e.target.value as 'white' | 'black')}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="white">White Vinyl (Standard)</option>
                  <option value="black">Black / Dark Exterior (+17.5%)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Window Style
                </label>
                <select
                  value={ap.windowStyle || 'slider'}
                  onChange={(e) => handleWindowStyleChange(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="slider">Single / Double Slider</option>
                  <option value="single_hung">Single-Hung</option>
                  <option value="double_hung">Double-Hung</option>
                  <option value="casement">Casement (+25%)</option>
                  <option value="awning">Awning</option>
                  <option value="fixed">Fixed / Picture (-15%)</option>
                </select>
              </div>
            </>
          )}

          {(isWindow || ap.type === 'door_exterior' || ap.type === 'door_sliding_patio' || ap.type === 'door_garage') && (
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Exterior Trim Finish
              </label>
              <select
                value={ap.exteriorTrim || 'fin'}
                onChange={(e) => handleExteriorTrimChange(e.target.value as any)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="fin">Standard Nailing Fin ($0/LF)</option>
                <option value="brickmold">
                  2" Vinyl Brickmold ($
                  {(
                    (state.settings.costRates?.trimBrickmoldPerLf?.material ?? 5) +
                    (state.settings.costRates?.trimBrickmoldPerLf?.labor ?? 0)
                  ).toFixed(2)}
                  /LF)
                </option>
                <option value="capping">
                  Aluminum Site-Brake Capping ($
                  {(
                    (state.settings.costRates?.trimCappingPerLf?.material ?? 8) +
                    (state.settings.costRates?.trimCappingPerLf?.labor ?? 5)
                  ).toFixed(2)}
                  /LF)
                </option>
                <option value="brickmold_subsill">
                  Vinyl Brickmold + Sub-Sill ($
                  {(
                    (state.settings.costRates?.trimBrickmoldSubsillPerLf?.material ?? 7) +
                    (state.settings.costRates?.trimBrickmoldSubsillPerLf?.labor ?? 0)
                  ).toFixed(2)}
                  /LF)
                </option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                WIDTH (IN)
              </label>
              <input
                type="number"
                step="1"
                min="1"
                value={Math.round(ap.width * 12)}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  handleWidthChange(val / 12);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono focus:border-sky-500"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                HEIGHT (IN)
              </label>
              <input
                type="number"
                step="1"
                min="1"
                value={Math.round(ap.height * 12)}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  handleHeightChange(val / 12);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono focus:border-sky-500"
              />
            </div>
          </div>

          {isWindow && (
            <div className="space-y-2">
              <div className="text-[9px] uppercase font-bold text-slate-500">Quick Size Presets (IN)</div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { w: 30, h: 36, label: '30"x36"' },
                  { w: 36, h: 48, label: '36"x48"' },
                  { w: 36, h: 60, label: '36"x60"' },
                  { w: 48, h: 48, label: '48"x48"' },
                  { w: 60, h: 48, label: '60"x48"' },
                  { w: 72, h: 48, label: '72"x48"' },
                  { w: 72, h: 60, label: '72"x60"' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => handlePresetOrTypeChange(preset.w / 12, preset.h / 12)}
                    className="py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] rounded border border-slate-700 font-mono"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isDoor && (
            <div className="space-y-2">
              <div className="text-[9px] uppercase font-bold text-slate-500">Door Quick Presets (IN)</div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { w: 30, h: 80, label: '30"x80"' },
                  { w: 32, h: 80, label: '32"x80"' },
                  { w: 36, h: 80, label: '36"x80"' },
                  { w: 60, h: 80, label: '60"x80"' },
                  { w: 72, h: 80, label: '72"x80"' },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => handlePresetOrTypeChange(preset.w / 12, preset.h / 12)}
                    className="py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] rounded border border-slate-700 font-mono"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Wall Position & Offset Callout (Doors & Windows) */}
          <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-bold text-slate-400">
                Wall Offset Position
              </span>
              <span className="text-[11px] font-mono text-sky-400 font-bold">
                {ap.offset.toFixed(2)} ft
              </span>
            </div>
            <input
              type="range"
              min={minJamb}
              max={maxOffset}
              step="0.25"
              value={ap.offset}
              onChange={(e) => handleOffsetChange(parseFloat(e.target.value) || 0)}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-sky-400"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
              <span>⟵ Start: {distFromStart.toFixed(2)}'</span>
              <span>End: {distFromEnd.toFixed(2)}' ⟶</span>
            </div>
          </div>

          {isDoor && (
            <>
              {/* Swing, Hinge & Inversion Actions */}
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <label className="text-[10px] uppercase font-bold text-slate-400 block">
                  Orientation & Swing Dynamics
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      const updated = state.apertures.map((a) =>
                        a.id === ap.id
                          ? {
                              ...a,
                              swingSide:
                                a.swingSide === 'inward'
                                  ? ('outward' as const)
                                  : ('inward' as const),
                            }
                          : a
                      );
                      onChange({ ...state, apertures: updated });
                    }}
                    className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    title="Flip door/window swing direction"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-sky-400" />
                    Flip Swing ({ap.swingSide || 'inward'})
                  </button>

                  <button
                    onClick={() => {
                      const updated = state.apertures.map((a) =>
                        a.id === ap.id
                          ? {
                              ...a,
                              hingeSide:
                                a.hingeSide === 'right'
                                  ? ('left' as const)
                                  : ('right' as const),
                            }
                          : a
                      );
                      onChange({ ...state, apertures: updated });
                    }}
                    className="px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    title="Flip hinge side"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-emerald-400" />
                    Hinge: {ap.hingeSide === 'right' ? 'Right' : 'Left'}
                  </button>

                  {ap.type === 'door_pocket' && (
                    <button
                      onClick={() => {
                        const updated = state.apertures.map((a) =>
                          a.id === ap.id
                            ? {
                                ...a,
                                pocketDirection:
                                  a.pocketDirection === 'right'
                                    ? ('left' as const)
                                    : ('right' as const),
                              }
                            : a
                        );
                        onChange({ ...state, apertures: updated });
                      }}
                      className="col-span-2 px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      title="Flip pocket sliding direction"
                    >
                      <RotateCw className="w-3.5 h-3.5 text-purple-400" />
                      Flip Pocket ({ap.pocketDirection || 'left'})
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          <div className="pt-2 border-t border-slate-800 flex justify-end">
            <button
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Delete Aperture
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. STAMP INSPECTOR
  if (selection.type === 'stamp') {
    const stamp = state.stamps.find((s) => s.id === selection.id);
    if (!stamp) return null;

    const handleRotate = () => {
      const currentRot = stamp.rotation || 0;
      const nextRot = (currentRot + 90) % 360;
      const updated = state.stamps.map((s) =>
        s.id === stamp.id ? { ...s, rotation: nextRot } : s
      );
      onChange({ ...state, stamps: updated });
    };

    const handlePanelTypeChange = (panelType: 'main' | 'subpanel') => {
      const defaultAmperage = panelType === 'main' ? '200A' : '100A';
      const updated = state.stamps.map((s) =>
        s.id === stamp.id ? { ...s, panelType, panelAmperage: defaultAmperage } : s
      );
      onChange({ ...state, stamps: updated });
    };

    const handlePanelAmperageChange = (panelAmperage: any) => {
      const updated = state.stamps.map((s) =>
        s.id === stamp.id ? { ...s, panelAmperage } : s
      );
      onChange({ ...state, stamps: updated });
    };

    const handleHeaterTypeChange = (heaterType: 'tank_40' | 'tank_50' | 'tankless' | 'hybrid') => {
      const updated = state.stamps.map((s) =>
        s.id === stamp.id ? { ...s, heaterType } : s
      );
      onChange({ ...state, stamps: updated });
    };

    return (
      <div className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-sky-400">
            <Settings2 className="w-4 h-4" />
            <span>Stamp Properties</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-400">Stamp Element</div>
            <div className="text-sm font-semibold text-slate-200 capitalize">
              {stamp.type.replace(/_/g, ' ')}
            </div>
          </div>

          {/* Rotation Control */}
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Orientation & Rotation
            </label>
            <div className="flex items-center gap-2">
              <button
                onClick={handleRotate}
                className="flex-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold rounded-lg flex items-center justify-center gap-1.5 border border-slate-700 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>+90° Rotate</span>
              </button>
              <div className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-slate-300 font-mono font-bold">
                {stamp.rotation || 0}°
              </div>
            </div>
          </div>

          {(stamp.type === 'beam_segment' || stamp.type === 'utility_trench') && (
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Linear Length (LF)
              </label>
              <input
                type="number"
                step="1"
                value={stamp.length || 12}
                onChange={(e) => {
                  const updated = state.stamps.map((s) =>
                    s.id === stamp.id ? { ...s, length: parseFloat(e.target.value) || 12 } : s
                  );
                  onChange({ ...state, stamps: updated });
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono focus:border-sky-500"
              />
            </div>
          )}

          {stamp.type === 'stair_run' && (
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Stair Risers Count
              </label>
              <input
                type="number"
                step="1"
                value={stamp.stairRisers || 14}
                onChange={(e) => {
                  const updated = state.stamps.map((s) =>
                    s.id === stamp.id ? { ...s, stairRisers: parseInt(e.target.value, 10) || 14 } : s
                  );
                  onChange({ ...state, stamps: updated });
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-200 font-mono focus:border-sky-500"
              />
            </div>
          )}

          {(stamp.type === 'stamp_electrical_panel' || stamp.type === 'electrical_panel') && (
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="text-[10px] uppercase font-bold text-sky-400">Electrical Panel</div>
              
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Panel Type
                </label>
                <select
                  value={stamp.panelType || 'main'}
                  onChange={(e) => handlePanelTypeChange(e.target.value as 'main' | 'subpanel')}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="main">Main Panel</option>
                  <option value="subpanel">Subpanel</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Amperage
                </label>
                <select
                  value={stamp.panelAmperage || (stamp.panelType === 'subpanel' ? '100A' : '200A')}
                  onChange={(e) => handlePanelAmperageChange(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  {(stamp.panelType || 'main') === 'subpanel' ? (
                    <>
                      <option value="60A">60A</option>
                      <option value="100A">100A</option>
                      <option value="125A">125A</option>
                    </>
                  ) : (
                    <>
                      <option value="100A">100A</option>
                      <option value="200A">200A</option>
                      <option value="400A">400A</option>
                    </>
                  )}
                </select>
              </div>
            </div>
          )}

          {stamp.type === 'plumbing_water_heater' && (
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="text-[10px] uppercase font-bold text-sky-400">Water Heater Equipment</div>
              
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Equipment Type
                </label>
                <select
                  value={stamp.heaterType || 'tank_50'}
                  onChange={(e) => handleHeaterTypeChange(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="tank_40">40-Gallon Standard Tank</option>
                  <option value="tank_50">50-Gallon Standard Tank</option>
                  <option value="tankless">Tankless Water Heater (Gas/Electric)</option>
                  <option value="hybrid">Hybrid Heat Pump Tank</option>
                </select>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-800 flex justify-end">
            <button
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Delete Stamp
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. DECK INSPECTOR
  if (selection.type === 'deck') {
    const deck = state.decks.find((d) => d.id === selection.id);
    if (!deck) return null;

    const handleDeckNameChange = (name: string) => {
      const updated = state.decks.map((d) => (d.id === deck.id ? { ...d, name } : d));
      onChange({ ...state, decks: updated });
    };

    return (
      <div className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-amber-400">
            <Box className="w-4 h-4" />
            <span>Timber Deck Properties</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Deck Label / Name
            </label>
            <input
              type="text"
              value={deck.name}
              onChange={(e) => handleDeckNameChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 bg-slate-950/70 p-2 rounded-xl border border-slate-800">
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium">Decking Area</div>
              <div className="text-sm font-bold text-amber-400 font-mono">{deck.area} SF</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium">Total Perimeter</div>
              <div className="text-sm font-bold text-sky-400 font-mono">{deck.perimeter} LF</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium">House Ledger</div>
              <div className="text-sm font-bold text-emerald-400 font-mono">{deck.ledgerLengthLf ?? 0} LF</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase font-medium">Open Railing</div>
              <div className="text-sm font-bold text-teal-400 font-mono">{Math.max(0, Math.round((deck.perimeter - (deck.ledgerLengthLf ?? 0)) * 100) / 100)} LF</div>
            </div>
          </div>

          <div className="text-[11px] text-slate-400">
            💡 Drag deck in canvas to reposition. Material calculations update live in MTO Matrix (Category 7).
          </div>

          <div className="pt-2 border-t border-slate-800 flex justify-end">
            <button
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete Deck
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 6. HARDSCAPE INSPECTOR
  if (selection.type === 'hardscape') {
    const hardscape = state.hardscapes.find((h) => h.id === selection.id);
    if (!hardscape) return null;

    const handleHardscapeNameChange = (name: string) => {
      const updated = state.hardscapes.map((h) => (h.id === hardscape.id ? { ...h, name } : h));
      onChange({ ...state, hardscapes: updated });
    };

    return (
      <div className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-teal-400">
            <Box className="w-4 h-4" />
            <span>Site Hardscape Properties</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Hardscape / Patio Name
            </label>
            <input
              type="text"
              value={hardscape.name}
              onChange={(e) => handleHardscapeNameChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="bg-slate-950/70 p-2 rounded-xl border border-slate-800">
            <div className="text-[10px] text-slate-400 uppercase font-medium">Paver / Concrete Area</div>
            <div className="text-sm font-bold text-teal-400 font-mono">{hardscape.area} SF</div>
          </div>

          <div className="text-[11px] text-slate-400">
            💡 Drag hardscape on canvas to reposition.
          </div>

          <div className="pt-2 border-t border-slate-800 flex justify-end">
            <button
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete Hardscape
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 7. ANNOTATION INSPECTOR
  if (selection.type === 'annotation') {
    const annotation = (state.annotations || []).find((a) => a.id === selection.id);
    if (!annotation) return null;

    const handleTextChange = (text: string) => {
      const updated = (state.annotations || []).map((a) =>
        a.id === annotation.id ? { ...a, text } : a
      );
      onChange({ ...state, annotations: updated });
    };

    const handleFontSizeChange = (fontSize: number) => {
      const updated = (state.annotations || []).map((a) =>
        a.id === annotation.id ? { ...a, fontSize } : a
      );
      onChange({ ...state, annotations: updated });
    };

    const handleColorChange = (color: string) => {
      const updated = (state.annotations || []).map((a) =>
        a.id === annotation.id ? { ...a, color } : a
      );
      onChange({ ...state, annotations: updated });
    };

    const handleRotate = () => {
      const currentRot = annotation.rotation || 0;
      const nextRot = (currentRot + 90) % 360;
      const updated = (state.annotations || []).map((a) =>
        a.id === annotation.id ? { ...a, rotation: nextRot } : a
      );
      onChange({ ...state, annotations: updated });
    };

    const colorOptions = [
      { label: 'Cyan / Sky', val: '#38bdf8' },
      { label: 'Violet', val: '#a78bfa' },
      { label: 'Amber', val: '#fbbf24' },
      { label: 'Emerald', val: '#34d399' },
      { label: 'White', val: '#f8fafc' },
      { label: 'Rose', val: '#fb7185' },
    ];

    return (
      <div className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-violet-400">
            <Type className="w-4 h-4" />
            <span>Text Annotation Properties</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Note Text
            </label>
            <textarea
              rows={3}
              value={annotation.text}
              onChange={(e) => handleTextChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-2 text-xs text-slate-200 focus:outline-none focus:border-violet-500 font-sans resize-none"
              placeholder="Enter note or title..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Font Size
              </label>
              <select
                value={annotation.fontSize || 14}
                onChange={(e) => handleFontSizeChange(parseInt(e.target.value, 10) || 14)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-violet-500"
              >
                <option value={11}>11px - Small Spec</option>
                <option value={14}>14px - Standard Note</option>
                <option value={18}>18px - Section Subhead</option>
                <option value={24}>24px - Room/Zone Title</option>
                <option value={32}>32px - Plan Title</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Orientation
              </label>
              <button
                onClick={handleRotate}
                className="w-full px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-violet-300 font-semibold rounded-lg flex items-center justify-center gap-1 border border-slate-700 cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
                <span>{annotation.rotation || 0}°</span>
              </button>
            </div>
          </div>

          <div>
            <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
              Text Accent Color
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {colorOptions.map((opt) => (
                <button
                  key={opt.val}
                  onClick={() => handleColorChange(opt.val)}
                  title={opt.label}
                  className={`w-6 h-6 rounded-full border flex items-center justify-center transition-transform ${
                    (annotation.color || '#38bdf8') === opt.val
                      ? 'border-white scale-110 shadow-sm'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: opt.val }}
                />
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 flex justify-end">
            <button
              onClick={onDelete}
              className="px-2.5 py-1 bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 rounded text-xs flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Delete Text
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 8. UNDERLAY INSPECTOR
  if (selection.type === 'underlay') {
    const underlay = state.underlay;
    if (!underlay) return null;

    const handleOpacityChange = (opacity: number) => {
      onChange({
        ...state,
        underlay: { 
          ...underlay, 
          opacity,
        }
      });
    };

    const handleLockedChange = (isLocked: boolean) => {
      onChange({
        ...state,
        underlay: { 
          ...underlay, 
          isLocked,
        }
      });
    };

    const handleVisibleChange = (isVisible: boolean) => {
      onChange({
        ...state,
        underlay: { 
          ...underlay, 
          isVisible,
        }
      });
    };

    const handlePositionChange = (worldX: number, worldY: number) => {
      onChange({
        ...state,
        underlay: { 
          ...underlay, 
          worldX, 
          worldY,
        }
      });
    };

    const handleScaleChange = (feetPerPixel: number) => {
      onChange({
        ...state,
        underlay: { 
          ...underlay, 
          feetPerPixel,
        }
      });
    };

    return (
      <div className="absolute top-16 right-88 w-72 bg-slate-900/95 border border-slate-700/80 backdrop-blur-md rounded-2xl shadow-2xl p-4 text-slate-200 z-20 text-xs">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-800">
          <div className="flex items-center gap-2 font-bold text-sky-400">
            <Layers className="w-4 h-4" />
            <span>Blueprint Underlay Settings</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {(() => {
            const calDisplay = getUnderlayCalibrationDisplay(underlay);
            const src = underlay.pdfSource;
            return (
              <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 space-y-1.5 text-[11px]">
                {src && (
                  <div className="text-slate-300">
                    <div className="font-semibold text-white truncate" title={src.filename}>
                      {src.filename} · Page {src.page}
                    </div>
                    <div className="text-slate-400">
                      {src.width} × {src.height} px
                      {src.pageWidthPoints && src.pageHeightPoints
                        ? ` · ${formatPdfSheetDimensions(src.pageWidthPoints, src.pageHeightPoints, state.settings.unitSystem)}`
                        : ''}
                      {src.rotation ? ` · ${src.rotation}°` : ''}
                    </div>
                  </div>
                )}
                {calDisplay && (
                  <div
                    className={`rounded px-2 py-1 border ${
                      calDisplay.needsVerification
                        ? 'bg-amber-950/50 border-amber-600/50 text-amber-200'
                        : 'bg-emerald-950/40 border-emerald-600/40 text-emerald-200'
                    }`}
                  >
                    <div className="font-semibold">{calDisplay.shortLabel}</div>
                    <div className="text-[10px] opacity-90">{calDisplay.detailLabel}</div>
                  </div>
                )}
                {underlay.calibration?.mixedScaleAdvisory && (
                  <div className="text-[10px] text-amber-300">
                    Mixed-scale/scanned sheet: verify against the chosen reference region.
                  </div>
                )}
              </div>
            );
          })()}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] uppercase font-bold text-slate-400">
                Opacity
              </label>
              <span className="text-xs font-mono font-bold text-sky-400">
                {Math.round(underlay.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={underlay.opacity}
              onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-sky-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Visibility
              </label>
              <button
                onClick={() => handleVisibleChange(!underlay.isVisible)}
                className={`w-full py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  underlay.isVisible
                    ? 'bg-sky-600/30 border-sky-500 text-sky-300'
                    : 'bg-slate-950/80 border-slate-800 text-slate-500'
                }`}
              >
                {underlay.isVisible ? 'Visible' : 'Hidden'}
              </button>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                Movement
              </label>
              <button
                onClick={() => handleLockedChange(!underlay.isLocked)}
                className={`w-full py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                  underlay.isLocked
                    ? 'bg-amber-600/30 border-amber-500 text-amber-300'
                    : 'bg-slate-950/80 border-slate-800 text-slate-400'
                }`}
              >
                {underlay.isLocked ? 'Locked' : 'Unlocked'}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <button
              onClick={() => {
                onChange({
                  ...state,
                  underlay: {
                    ...underlay,
                    lastCenteredAt: Date.now()
                  }
                });
              }}
              className="w-full px-3 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg flex items-center justify-center gap-2 border border-sky-500 shadow-sm transition-colors cursor-pointer"
            >
              <Box className="w-4 h-4" />
              Center on Screen
            </button>

            <button
              onClick={() => {
                if (onToolChange) onToolChange('calibrate_scale');
                onClose();
              }}
              className="w-full px-3 py-2 bg-slate-800 hover:bg-slate-700 text-sky-400 font-bold rounded-lg flex items-center justify-center gap-2 border border-slate-700 transition-colors cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
              Re-Calibrate Scale
            </button>
            
            <button
              onClick={() => {
                onChange({ ...state, underlay: undefined });
                onClose();
              }}
              className="w-full px-3 py-2 bg-red-950/40 hover:bg-red-900/60 text-red-300 font-bold rounded-lg flex items-center justify-center gap-2 border border-red-900/30 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Remove Image
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
