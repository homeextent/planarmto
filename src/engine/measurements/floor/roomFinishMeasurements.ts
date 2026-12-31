import {
  CEILING_MULTIPLIERS,
  type Aperture,
  type CadNode,
  type CadWall,
  type CeilingType,
  type FloorFinish,
  type FloorplanState,
} from '../../../types';
import { calculateSignedPolygonArea, distance } from '../../cadMath';
import type { FloorExteriorShell } from '../floorShell';
import { resolveCustomShowerParams, resolveStampLocation } from './fixtureMeasurements';
import { resolveCategoryId } from './floorCategoryRegistry';
import type { FloorQuantityContribution } from './floorMeasurementTypes';
import {
  computeRoomNetInteriorWallFaces,
  isFloorLevelBaseboardOpening,
} from './wallMeasurements';

/**
 * Sums footprints (W × D SF) of all custom_tiled plumbing_shower stamps located in each room.
 * Prefab showers do not deduct from room finish flooring.
 */
export function computeCustomShowerFootprintByRoomId(
  state: FloorplanState,
  shells: FloorExteriorShell[] = []
): Map<string, number> {
  const result = new Map<string, number>();
  if (!state.stamps || state.stamps.length === 0 || state.rooms.length === 0) return result;
  const wallById = new Map<string, CadWall>(state.walls.map((w) => [w.id, w]));
  const nodeById = new Map<string, CadNode>(state.nodes.map((n) => [n.id, n]));
  for (const st of state.stamps) {
    if (st.type !== 'plumbing_shower' || st.showerMode !== 'custom_tiled') continue;
    const { roomId } = resolveStampLocation(st, state, shells, wallById, nodeById);
    if (!roomId) continue;
    const { footprintSf } = resolveCustomShowerParams(st);
    result.set(roomId, (result.get(roomId) ?? 0) + footprintSf);
  }
  return result;
}

const FLOOR_FINISH_SPEC_LABELS: Record<Exclude<FloorFinish, 'osb_subfloor_only'>, string> = {
  hardwood: 'Hardwood Flooring',
  engineered_wood: 'Engineered Wood Flooring',
  porcelain_tile: 'Porcelain Tile',
  carpet: 'Carpet',
  luxury_vinyl_plank: 'Luxury Vinyl Plank (LVP)',
  polished_concrete: 'Polished Concrete',
};

const CEILING_TYPE_LABELS: Record<CeilingType, string> = {
  flat: 'Flat',
  vaulted: 'Vaulted',
  tray: 'Tray',
  coffered: 'Coffered',
  custom: 'Custom',
};

/**
 * Authoritative C.1E Room Finishes measurement engine (FMTO-R1 Families 13, 14, 15, 16).
 *
 * - Family 12 (Wall Drywall) remains solely owned by wallMeasurements.ts (zero double-counting).
 * - Family 13: Ceiling Drywall (SF, net interior area × ceiling multiplier) + opt-in Resilient Channel (LF,
 *   board-tied spacing: 16" O.C. for 1/2" ceiling board, 24" O.C. for 5/8" Type X ceiling board).
 * - Family 14: Net physical Paintable Surface Area (SF) for Walls (exact parity with Family 12 via shared
 *   computeRoomNetInteriorWallFaces helper) and Ceilings — zero coat multipliers or gallon conversions.
 * - Family 15: Net Finish Flooring (SF) from getNetInteriorPolygon, grouped by finish material.
 * - Family 16: Net Baseboard Trim (LF) deducting floor-level doors & cased openings clamped at 0 per wall segment.
 */
export function measureFloorRoomFinishes(
  workspaceId: string,
  state: FloorplanState,
  shells: FloorExteriorShell[] = []
): FloorQuantityContribution[] {
  const rows: FloorQuantityContribution[] = [];
  if (state.rooms.length === 0) return rows;

  const shellByRoomId = new Map<string, string>();
  for (const s of shells) {
    for (const rid of s.roomIds) {
      shellByRoomId.set(rid, s.id);
    }
  }

  const aperturesByWall = new Map<string, Aperture[]>();
  for (const ap of state.apertures) {
    const list = aperturesByWall.get(ap.wallId) ?? [];
    list.push(ap);
    aperturesByWall.set(ap.wallId, list);
  }

  const { facesByRoomId, netPolygonByRoomId } = computeRoomNetInteriorWallFaces(state);
  const customShowerFootprintByRoomId = computeCustomShowerFootprintByRoomId(state, shells);

  for (const room of state.rooms) {
    const netPoly = netPolygonByRoomId.get(room.id);
    if (!netPoly || netPoly.length < 3) continue;

    const netFloorAreaSf = Math.abs(calculateSignedPolygonArea(netPoly));
    if (netFloorAreaSf <= 1e-9) continue;

    const customShowerDeductSf = customShowerFootprintByRoomId.get(room.id) ?? 0;
    const netRoomFloorSf = Math.max(0, netFloorAreaSf - customShowerDeductSf);

    const shellId = shellByRoomId.get(room.id);
    const source = { reference: `room:${room.id}`, note: room.name };
    const includeCeiling = room.includeCeilingDrywall !== false;
    const ceilingType: CeilingType = room.ceilingType ?? 'flat';
    const ceilingMultiplier =
      ceilingType === 'custom'
        ? room.ceilingMultiplier && room.ceilingMultiplier > 0
          ? room.ceilingMultiplier
          : 1.0
        : CEILING_MULTIPLIERS[ceilingType] ?? 1.0;
    const ceilingAreaSf = netFloorAreaSf * ceilingMultiplier;

    // Family 13: Ceiling Drywall & Opt-In Board-Tied Resilient Channel
    if (includeCeiling) {
      const is58Ceiling = room.ceilingDrywallType === 'drywall_58';
      const ceilingCode = is58Ceiling ? 'floor.ceiling.drywall.58_type_x.sf' : 'floor.ceiling.drywall.12.sf';
      const ceilingSpec = is58Ceiling
        ? '5/8" Type X Fire-Rated Ceiling'
        : '1/2" Standard / Sag-Resistant Ceiling Gypsum';

      rows.push({
        workspaceId,
        elementId: room.id,
        entityType: 'room',
        shellId,
        roomId: room.id,
        physicalId: `room:${room.id}:ceiling_drywall`,
        assemblyId: is58Ceiling ? 'ceiling_drywall:58_type_x' : 'ceiling_drywall:12',
        code: ceilingCode,
        categoryId: resolveCategoryId('13_ceiling_drywall', ceilingCode),
        unit: 'SF',
        basis: `net interior floor area (${netFloorAreaSf.toFixed(2)} SF) × ${ceilingMultiplier.toFixed(2)} (${CEILING_TYPE_LABELS[ceilingType]})`,
        source,
        status: 'measured',
        quantity: ceilingAreaSf,
        family: '13_ceiling_drywall',
        label: 'Ceiling Drywall',
        specification: ceilingSpec,
      });

      // Opt-in Resilient Channel tied to ceiling drywall thickness (1/2" -> 16" O.C., 5/8" -> 24" O.C.)
      if (room.includeResilientChannel === true) {
        const xs = netPoly.map((p) => p.x);
        const ys = netPoly.map((p) => p.y);
        const bboxW = Math.max(...xs) - Math.min(...xs);
        const bboxH = Math.max(...ys) - Math.min(...ys);
        const shortSpan = Math.min(bboxW, bboxH);
        const longRun = Math.max(bboxW, bboxH);
        const spacingIn = is58Ceiling ? 24 : 16;
        const spacingFt = spacingIn / 12;
        const runs = Math.ceil(shortSpan / spacingFt - 1e-9) + 1;
        const channelLf = runs * longRun;
        const channelCode = 'floor.ceiling.resilient_channel.lf';

        rows.push({
          workspaceId,
          elementId: room.id,
          entityType: 'room',
          shellId,
          roomId: room.id,
          physicalId: `room:${room.id}:resilient_channel`,
          assemblyId: `resilient_channel:${spacingIn}oc`,
          code: channelCode,
          categoryId: resolveCategoryId('13_ceiling_drywall', channelCode),
          unit: 'LF',
          basis: `bounded ceiling strapping: ceil(${shortSpan.toFixed(2)}' / ${spacingIn}") + 1 = ${runs} runs × ${longRun.toFixed(2)}' (${is58Ceiling ? '5/8"' : '1/2"'} board rule)`,
          source,
          status: 'measured',
          quantity: channelLf,
          family: '13_ceiling_drywall',
          label: 'Resilient Channel',
          specification: `25-Ga Resilient Channel @ ${spacingIn}" O.C.`,
        });
      }
    }

    // Family 14: Paintable Surface Area (Strictly Net Physical SF — zero coat/gallon conversions)
    const roomFaces = facesByRoomId.get(room.id) ?? [];
    const netWallPaintSf = roomFaces.reduce((sum, face) => sum + face.netFaceArea, 0);
    if (netWallPaintSf > 1e-9) {
      const wallPaintCode = 'floor.finish.paint.walls.sf';
      rows.push({
        workspaceId,
        elementId: room.id,
        entityType: 'room',
        shellId,
        roomId: room.id,
        physicalId: `room:${room.id}:paint_walls`,
        assemblyId: 'paint:interior_walls',
        code: wallPaintCode,
        categoryId: resolveCategoryId('14_paint_coatings', wallPaintCode),
        unit: 'SF',
        basis: 'net interior wall face area minus hosted doors and windows (1:1 with Family 12 drywall)',
        source,
        status: 'measured',
        quantity: netWallPaintSf,
        family: '14_paint_coatings',
        label: 'Interior Wall Paintable Area',
        specification: 'Net Interior Wall Surface (1-Coat Basis)',
      });
    }

    if (includeCeiling) {
      const ceilingPaintCode = 'floor.finish.paint.ceiling.sf';
      rows.push({
        workspaceId,
        elementId: room.id,
        entityType: 'room',
        shellId,
        roomId: room.id,
        physicalId: `room:${room.id}:paint_ceiling`,
        assemblyId: 'paint:ceiling',
        code: ceilingPaintCode,
        categoryId: resolveCategoryId('14_paint_coatings', ceilingPaintCode),
        unit: 'SF',
        basis: `net ceiling drywall surface area (${CEILING_TYPE_LABELS[ceilingType]} × ${ceilingMultiplier.toFixed(2)})`,
        source,
        status: 'measured',
        quantity: ceilingAreaSf,
        family: '14_paint_coatings',
        label: 'Ceiling Paintable Area',
        specification: 'Net Ceiling Surface (1-Coat Basis)',
      });
    }

    // Family 15: Finish Flooring (Net interior polygon area minus custom shower footprints, excluding osb_subfloor_only)
    if (room.floorFinish && room.floorFinish !== 'osb_subfloor_only' && netRoomFloorSf > 1e-9) {
      const finishCode = `floor.finish.flooring.${room.floorFinish}.sf`;
      const finishSpec = FLOOR_FINISH_SPEC_LABELS[room.floorFinish] ?? room.floorFinish;
      const floorBasis =
        customShowerDeductSf > 1e-9
          ? `net interior room polygon area (${netFloorAreaSf.toFixed(2)} SF) minus custom shower footprint (${customShowerDeductSf.toFixed(2)} SF)`
          : 'net interior room polygon area (getNetInteriorPolygon)';
      rows.push({
        workspaceId,
        elementId: room.id,
        entityType: 'room',
        shellId,
        roomId: room.id,
        physicalId: `room:${room.id}:flooring`,
        assemblyId: `flooring:${room.floorFinish}`,
        code: finishCode,
        categoryId: resolveCategoryId('15_finish_flooring', finishCode),
        unit: 'SF',
        basis: floorBasis,
        source,
        status: 'measured',
        quantity: netRoomFloorSf,
        family: '15_finish_flooring',
        label: 'Finish Flooring',
        specification: finishSpec,
      });
    }

    // Family 15b: Room-Level Tile Underlayment & Radiant Heated Floor (strictly porcelain_tile; undefined -> 'none')
    if (room.floorFinish === 'porcelain_tile') {
      const underlaymentMode = room.tileUnderlaymentMode ?? 'none';

      if (underlaymentMode === 'ditra_uncoupling' && netRoomFloorSf > 1e-9) {
        const ditraCode = 'floor.wetroom.membrane.ditra.sf';
        rows.push({
          workspaceId,
          elementId: room.id,
          entityType: 'room',
          shellId,
          roomId: room.id,
          physicalId: `room:${room.id}:ditra_membrane`,
          assemblyId: 'wetroom:ditra_uncoupling',
          code: ditraCode,
          categoryId: resolveCategoryId('15b_wet_room_tile', ditraCode),
          unit: 'SF',
          basis:
            customShowerDeductSf > 1e-9
              ? `net tileable floor area (${netRoomFloorSf.toFixed(2)} SF after ${customShowerDeductSf.toFixed(2)} SF custom shower deduction)`
              : `net tileable floor area (${netRoomFloorSf.toFixed(2)} SF)`,
          source,
          status: 'measured',
          quantity: netRoomFloorSf,
          family: '15b_wet_room_tile',
          label: 'Tile Uncoupling Membrane',
          specification: 'Schluter-DITRA Uncoupling Membrane',
        });
      }

      if (underlaymentMode === 'ditra_heat') {
        const rawPct =
          room.heatedFloorCoveragePct !== undefined && Number.isFinite(room.heatedFloorCoveragePct)
            ? room.heatedFloorCoveragePct
            : 80;
        const coveragePct = Math.min(100, Math.max(1, rawPct));

        if (netRoomFloorSf > 1e-9) {
          const ditraHeatCode = 'floor.wetroom.membrane.ditra_heat.sf';
          rows.push({
            workspaceId,
            elementId: room.id,
            entityType: 'room',
            shellId,
            roomId: room.id,
            physicalId: `room:${room.id}:ditra_heat_membrane`,
            assemblyId: 'wetroom:ditra_heat_membrane',
            code: ditraHeatCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', ditraHeatCode),
            unit: 'SF',
            basis:
              customShowerDeductSf > 1e-9
                ? `net tileable floor area (${netRoomFloorSf.toFixed(2)} SF after ${customShowerDeductSf.toFixed(2)} SF custom shower deduction)`
                : `net tileable floor area (${netRoomFloorSf.toFixed(2)} SF)`,
            source,
            status: 'measured',
            quantity: netRoomFloorSf,
            family: '15b_wet_room_tile',
            label: 'Heated Floor Uncoupling Membrane',
            specification: 'Schluter-DITRA-HEAT Uncoupling Membrane',
          });

          const cableAreaSf = netRoomFloorSf * (coveragePct / 100);
          const cableCode = 'floor.wetroom.heating_cable.ditra_heat.sf';
          rows.push({
            workspaceId,
            elementId: room.id,
            entityType: 'room',
            shellId,
            roomId: room.id,
            physicalId: `room:${room.id}:ditra_heat_cable`,
            assemblyId: `wetroom:ditra_heat_cable:${coveragePct}`,
            code: cableCode,
            categoryId: resolveCategoryId('15b_wet_room_tile', cableCode),
            unit: 'SF',
            basis: `${coveragePct}% heated coverage × ${netRoomFloorSf.toFixed(2)} SF net tileable floor area`,
            source,
            status: 'measured',
            quantity: cableAreaSf,
            family: '15b_wet_room_tile',
            label: 'Heated Floor Cable Coverage',
            specification: 'Schluter-DITRA-HEAT Electric Heating Cable',
          });
        }

        const thermoCode = 'floor.mep.electrical.radiant_thermostat.count';
        rows.push({
          workspaceId,
          elementId: room.id,
          entityType: 'room',
          shellId,
          roomId: room.id,
          physicalId: `room:${room.id}:radiant_thermostat`,
          assemblyId: 'electrical:radiant_thermostat',
          code: thermoCode,
          categoryId: resolveCategoryId('21_electrical_lighting', thermoCode),
          unit: 'EA',
          basis: `Schluter-DITRA-HEAT zone thermostat for ${room.name}`,
          source,
          status: 'measured',
          quantity: 1,
          family: '21_electrical_lighting',
          label: 'Heated Floor Thermostats',
          specification: 'Schluter-DITRA-HEAT Programmable Thermostat',
        });

        if (room.heatedFloorDedicated240v === true) {
          const circuitCode = 'floor.mep.electrical.heated_floor_240v.count';
          rows.push({
            workspaceId,
            elementId: room.id,
            entityType: 'room',
            shellId,
            roomId: room.id,
            physicalId: `room:${room.id}:heated_floor_240v`,
            assemblyId: 'electrical:heated_floor_240v',
            code: circuitCode,
            categoryId: resolveCategoryId('21_electrical_lighting', circuitCode),
            unit: 'EA',
            basis: `opt-in 240V dedicated heated floor circuit callout for ${room.name}`,
            source,
            status: 'measured',
            quantity: 1,
            family: '21_electrical_lighting',
            label: '240V Heated Floor Circuits',
            specification: '240V Dedicated Heated Floor Circuit Callout',
          });
        }
      }
    }

    // Family 16: Net Baseboard Trim (Net interior perimeter minus floor-level doors & cased openings, clamped >= 0 per wall)
    let netBaseboardLf = 0;
    if (room.wallIds && room.wallIds.length === netPoly.length) {
      for (let i = 0; i < netPoly.length; i++) {
        const edgeLen = distance(netPoly[i], netPoly[(i + 1) % netPoly.length]);
        const wid = room.wallIds[i];
        const wallOpenings = (aperturesByWall.get(wid) ?? []).filter(isFloorLevelBaseboardOpening);
        const openingWidthSum = wallOpenings.reduce((sum, ap) => sum + ap.width, 0);
        netBaseboardLf += Math.max(0, edgeLen - openingWidthSum);
      }
    }

    if (netBaseboardLf > 1e-9) {
      const baseboardCode = 'floor.trim.baseboard.lf';
      rows.push({
        workspaceId,
        elementId: room.id,
        entityType: 'room',
        shellId,
        roomId: room.id,
        physicalId: `room:${room.id}:baseboard`,
        assemblyId: 'trim:baseboard',
        code: baseboardCode,
        categoryId: resolveCategoryId('16_interior_trim_baseboard', baseboardCode),
        unit: 'LF',
        basis: 'net interior perimeter deducting floor-level doors and cased openings (clamped per wall)',
        source,
        status: 'measured',
        quantity: netBaseboardLf,
        family: '16_interior_trim_baseboard',
        label: 'Interior Baseboard Trim',
        specification: 'Net Baseboard (Deducting Doors & Cased Openings)',
      });
    }
  }

  return rows;
}
