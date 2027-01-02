/**
 * C.2C — Pre-Seeded Canonical Master Material Catalogue Variants.
 *
 * Provides standard residential PlanarMTO material variants across Floor (C.1E),
 * Roof (C.1S-B1), Foundation (R5.12), and Exterior Elevation (ELEV-R1), grouped
 * under their real Trade Packages and keyed by the exact `buildMaterialVariantKey`
 * contract used by `projectTakeoffEngine.ts`.
 *
 * Enables contractors to configure or CSV-import Master rates once upfront before
 * drafting any geometry, without creating generic "Saved Catalogue Variants" buckets.
 */

import type { QuantityUnit } from '../measurements/measurementTypes';
import {
  TAKEOFF_TRADE_PACKAGE_LABELS,
  type TakeoffTradePackageId,
} from '../models/takeoffReporting';
import {
  buildMaterialVariantKey,
  resolveMaterialCatalogueDefinition,
} from './materialCatalogue';

export interface StandardCatalogueVariant {
  materialVariantKey: string;
  catalogueKey: string;
  tradePackageId: TakeoffTradePackageId;
  tradePackageLabel: string;
  specification: string;
  constructionUse: string;
  unit: QuantityUnit;
  specialistCode: string;
}

interface StandardSeedSpec {
  code: string;
  unit: QuantityUnit;
  specification: string;
  purchasingAttributes?: string;
}

const STANDARD_SEED_SPECS: readonly StandardSeedSpec[] = [
  // --- 1. LUMBER & FRAMING ---
  { code: 'floor.platform.subfloor.osb_34_tg.sf', unit: 'SF', specification: '3/4" T&G OSB Subfloor' },
  { code: 'floor.platform.subfloor.plywood_34_tg.sf', unit: 'SF', specification: '3/4" T&G Plywood Subfloor' },
  { code: 'floor.platform.joists.2x10_spf.count', unit: 'EA', specification: '2x10 SPF Floor Joists' },
  { code: 'floor.platform.joists.2x12_spf.count', unit: 'EA', specification: '2x12 SPF Floor Joists' },
  { code: 'floor.platform.joists.i_joist.count', unit: 'EA', specification: 'Engineered I-Joists' },
  { code: 'floor.platform.rim_board.2x10.lf', unit: 'LF', specification: '2x10 SPF Rim Board' },
  { code: 'floor.wall.exterior.2x6.plates.lf', unit: 'LF', specification: '2x6 SPF Wall Plates' },
  { code: 'floor.wall.interior.2x4.plates.lf', unit: 'LF', specification: '2x4 SPF Wall Plates' },
  { code: 'floor.wall.exterior.2x6.studs.count', unit: 'EA', specification: '2x6 SPF Wall Studs' },
  { code: 'floor.wall.interior.2x4.studs.count', unit: 'EA', specification: '2x4 SPF Wall Studs' },
  { code: 'floor.structural.header.2x8.lf', unit: 'LF', specification: '2-Ply 2x8 SPF Header' },
  { code: 'floor.structural.header.2x10.lf', unit: 'LF', specification: '2-Ply 2x10 SPF Header' },
  { code: 'floor.structural.header.lvl.lf', unit: 'LF', specification: 'Engineered LVL Header' },
  { code: 'floor.structural.beam.lvl.lf', unit: 'LF', specification: 'Engineered LVL Structural Beam' },
  { code: 'floor.structural.column.post.count', unit: 'EA', specification: 'Structural Support Column / Post' },
  { code: 'floor.stairs.risers.count', unit: 'EA', specification: 'Stair Risers' },

  // --- 2. EXTERIOR ENVELOPE / SIDING ---
  { code: 'floor.wall.sheathing.osb_7_16.sf', unit: 'SF', specification: '7/16" OSB Wall Sheathing' },
  { code: 'floor.wall.sheathing.plywood_1_2.sf', unit: 'SF', specification: '1/2" Plywood Wall Sheathing' },
  { code: 'floor.wall.sheathing.integrated_wrb_sheathing.sf', unit: 'SF', specification: 'Integrated WRB Structural Sheathing' },
  { code: 'floor.wall.wrb.separate_housewrap.sf', unit: 'SF', specification: 'Housewrap / WRB Membrane' },
  { code: 'floor.wall.cladding.vinyl_siding.sf', unit: 'SF', specification: 'Vinyl Horizontal / Lap Siding' },
  { code: 'floor.wall.cladding.vinyl_board_batten.sf', unit: 'SF', specification: 'Vinyl Board & Batten / Vertical Siding' },
  { code: 'floor.wall.cladding.fiber_cement.sf', unit: 'SF', specification: 'Fiber Cement Siding' },
  { code: 'floor.wall.cladding.brick_veneer.sf', unit: 'SF', specification: 'Brick Veneer Cladding' },
  { code: 'floor.wall.cladding.stucco.sf', unit: 'SF', specification: 'Exterior Stucco Cladding' },
  { code: 'floor.opening.exterior_trim.brickmold.lf', unit: 'LF', specification: 'Exterior Vinyl Brickmold Trim' },
  { code: 'floor.opening.exterior_trim.capping.lf', unit: 'LF', specification: 'Aluminum Brake-Metal Capping' },
  { code: 'floor.opening.exterior_trim.brickmold_subsill.lf', unit: 'LF', specification: 'Brickmold + Subsill' },
  { code: 'elevation.linear.flashing', unit: 'LF', specification: 'Exterior Transition / Drip Flashing' },

  // --- 3. ROOFING ---
  { code: 'roof.covering', unit: 'SF', specification: 'Sloped Roof Covering (Net)' },
  { code: 'roof.edge.eave', unit: 'LF', specification: 'Roof Eave Edge' },
  { code: 'roof.edge.rake', unit: 'LF', specification: 'Roof Rake Edge' },
  { code: 'roof.edge.ridge', unit: 'LF', specification: 'Roof Ridge Edge' },
  { code: 'roof.edge.hip', unit: 'LF', specification: 'Roof Hip Edge' },
  { code: 'roof.edge.valley', unit: 'LF', specification: 'Roof Valley Edge' },
  { code: 'roof.fascia', unit: 'LF', specification: 'Roof Perimeter Fascia' },
  { code: 'roof.gutter', unit: 'LF', specification: 'Roof Perimeter Eavestrough / Gutter' },
  { code: 'roof.soffit.run', unit: 'LF', specification: 'Roof Perimeter Soffit Run' },
  { code: 'roof.soffit.area', unit: 'SF', specification: 'Roof Finished Soffit Area' },

  // --- 4. FOUNDATION & CONCRETE ---
  { code: 'foundation.wall.concrete', unit: 'CY', specification: 'Poured Concrete — Foundation Walls' },
  { code: 'foundation.footing.strip.concrete', unit: 'CY', specification: 'Poured Concrete — Strip Footings' },
  { code: 'foundation.slab.concrete', unit: 'CY', specification: 'Poured Concrete — Interior Slab' },
  { code: 'foundation.footing.pad.count', unit: 'EA', specification: 'Concrete Pad Footings' },
  { code: 'foundation.granular.base', unit: 'CY', specification: '3/4" Clear Granular Base' },
  { code: 'foundation.waterproofing.membrane', unit: 'SF', specification: 'Foundation Exterior Waterproofing Membrane' },
  { code: 'foundation.drainage.perimeter', unit: 'LF', specification: '4" Perforated Perimeter Weeping Tile' },

  // --- 5. INSULATION & THERMAL ---
  { code: 'floor.wall.insulation.fiberglass_batt_r20.sf', unit: 'SF', specification: 'R-20 Fiberglass Batt Wall Insulation' },
  { code: 'floor.wall.insulation.mineral_wool_r22.sf', unit: 'SF', specification: 'R-22 Mineral Wool Batt Wall Insulation' },
  { code: 'floor.wall.insulation.closed_cell_foam_wall_r22.sf', unit: 'SF', specification: 'Closed-Cell Spray Foam (R-22)' },
  { code: 'floor.wall.insulation.acoustic.sf', unit: 'SF', specification: 'R-14 Interior Sound Attenuation Batts' },
  { code: 'floor.platform.insulation.fiberglass_r30.sf', unit: 'SF', specification: 'R-30 Floor Cavity Insulation' },
  { code: 'floor.platform.insulation.closed_cell_foam_floor_r31.sf', unit: 'SF', specification: 'Closed-Cell Spray Foam Floor (R-31)' },
  { code: 'roof.insulation.horizontal', unit: 'SF', specification: 'Roof Insulation (horizontal)' },
  { code: 'roof.insulation.sloped', unit: 'SF', specification: 'Roof Insulation (sloped)' },
  { code: 'foundation.insulation.rigid', unit: 'SF', specification: 'Foundation Rigid Foam Insulation (XPS)' },

  // --- 6. DRYWALL & INTERIOR FINISHES ---
  { code: 'floor.wall.drywall.12.sf', unit: 'SF', specification: '1/2" Standard Drywall (Walls)' },
  { code: 'floor.wall.drywall.58_type_x.sf', unit: 'SF', specification: '5/8" Type X Fire-Rated Drywall (Walls)' },
  { code: 'floor.wall.drywall.greenboard_12.sf', unit: 'SF', specification: '1/2" Moisture-Resistant Greenboard (Walls)' },
  { code: 'floor.ceiling.drywall.12.sf', unit: 'SF', specification: '1/2" Standard Drywall (Ceilings)' },
  { code: 'floor.ceiling.drywall.58_type_x.sf', unit: 'SF', specification: '5/8" Type X Fire-Rated Drywall (Ceilings)' },
  { code: 'floor.ceiling.resilient_channel.lf', unit: 'LF', specification: 'Resilient Sound Channel (RC-1)' },
  { code: 'floor.room.paint.wall.sf', unit: 'SF', specification: 'Interior Latex Paint (Primer + 2 Coats)' },
  { code: 'floor.room.flooring.hardwood.sf', unit: 'SF', specification: 'Hardwood Finish Flooring' },
  { code: 'floor.room.flooring.lvp.sf', unit: 'SF', specification: 'Luxury Vinyl Plank (LVP) Flooring' },
  { code: 'floor.room.flooring.tile.sf', unit: 'SF', specification: 'Porcelain / Ceramic Tile Flooring' },
  { code: 'floor.room.baseboard.lf', unit: 'LF', specification: 'Interior Primed Baseboard Trim' },
  { code: 'floor.opening.casing.lf', unit: 'LF', specification: 'Interior Door & Window Casing' },

  // --- 7. WINDOWS & DOORS ---
  { code: 'floor.opening.window.count', unit: 'EA', specification: 'Vinyl Casement / Slider Window' },
  { code: 'floor.opening.window.count', unit: 'EA', specification: 'Single-Hung Window' },
  { code: 'floor.opening.window.count', unit: 'EA', specification: 'Double-Hung Window' },
  { code: 'floor.opening.window.count', unit: 'EA', specification: 'Awning Window' },
  { code: 'floor.opening.door.passage.count', unit: 'EA', specification: 'Pre-Hung Interior Passage Door' },
  { code: 'floor.opening.door.bifold_single.count', unit: 'EA', specification: 'Bifold Single Closet Door' },
  { code: 'floor.opening.door.bifold_double.count', unit: 'EA', specification: 'Bifold Double Closet Door' },
  { code: 'floor.opening.door.pocket.count', unit: 'EA', specification: 'In-Wall Pocket Door' },
  { code: 'floor.opening.cased_opening.count', unit: 'EA', specification: 'Cased Opening (Trim & Jamb)' },
  { code: 'floor.opening.door.exterior.count', unit: 'EA', specification: 'Insulated Exterior Entry Door' },
  { code: 'floor.opening.door.patio_slider.count', unit: 'EA', specification: 'Sliding Glass Patio Door' },
  { code: 'floor.opening.door.garage.count', unit: 'EA', specification: 'Insulated Overhead Garage Door' },
  { code: 'floor.opening.hardware.lockset.count', unit: 'EA', specification: 'Door Lockset & Handleset Hardware' },

  // --- 8. ELECTRICAL ---
  { code: 'floor.mep.electrical.panel.count', unit: 'EA', specification: '100A Main Panel' },
  { code: 'floor.mep.electrical.panel_200a.count', unit: 'EA', specification: '200A Main Electrical Panel' },
  { code: 'floor.mep.electrical.panel.count', unit: 'EA', specification: '400A Main Panel' },
  { code: 'floor.mep.electrical.panel.count', unit: 'EA', specification: '60A Subpanel' },
  { code: 'floor.mep.electrical.panel.count', unit: 'EA', specification: '100A Subpanel' },
  { code: 'floor.mep.electrical.panel.count', unit: 'EA', specification: '125A Subpanel' },
  { code: 'floor.mep.electrical.switch_std.count', unit: 'EA', specification: 'Standard Light Switch (Decora)' },
  { code: 'floor.mep.electrical.switch_dimmer.count', unit: 'EA', specification: 'Dimmer Switch' },
  { code: 'floor.mep.electrical.switch_3way.count', unit: 'EA', specification: '3-Way Switch ($3W)' },
  { code: 'floor.mep.electrical.outlet_std.count', unit: 'EA', specification: '120V Duplex Receptacle' },
  { code: 'floor.mep.electrical.outlet_gfci.count', unit: 'EA', specification: 'GFCI Wet-Location Receptacle' },
  { code: 'floor.mep.electrical.outlet_240v.count', unit: 'EA', specification: '240V Dedicated Appliance Outlet' },
  { code: 'floor.mep.electrical.outlet_ev.count', unit: 'EA', specification: 'Level 2 EV Charger Outlet' },
  { code: 'floor.mep.electrical.light_potlight.count', unit: 'EA', specification: 'Recessed LED Potlight' },
  { code: 'floor.mep.electrical.light_fixture.count', unit: 'EA', specification: 'Interior Light Fixture / Sconce' },
  { code: 'floor.mep.electrical.light_coach.count', unit: 'EA', specification: 'Exterior Coach Light' },
  { code: 'floor.mep.electrical.light_soffit.count', unit: 'EA', specification: 'Soffit / Eaves Recessed Light' },
  { code: 'floor.mep.electrical.fan_ceiling.count', unit: 'EA', specification: 'Ceiling Fan' },
  { code: 'floor.mep.electrical.fan_exhaust.count', unit: 'EA', specification: 'Spot Exhaust Fan' },
  { code: 'floor.mep.electrical.fan_rangehood.count', unit: 'EA', specification: 'Range Hood Vent' },
  { code: 'floor.mep.electrical.alarm_smoke_co.count', unit: 'EA', specification: 'Hardwired Smoke / CO Alarm' },

  // --- 9. PLUMBING ---
  { code: 'floor.mep.plumbing.toilet.count', unit: 'EA', specification: 'Toilet Fixture' },
  { code: 'floor.mep.plumbing.sink.count', unit: 'EA', specification: 'Vanity / Kitchen Sink Fixture' },
  { code: 'floor.mep.plumbing.shower.count', unit: 'EA', specification: 'Shower Valve & Trim' },
  { code: 'floor.mep.plumbing.tub.count', unit: 'EA', specification: 'Bathtub Fixture' },
  { code: 'floor.mep.plumbing.water_heater.count', unit: 'EA', specification: 'Water Heater / Boiler (40 Gal Tank)' },
  { code: 'floor.mep.plumbing.water_heater.count', unit: 'EA', specification: 'Water Heater / Boiler (50 Gal Tank)' },
  { code: 'floor.mep.plumbing.water_heater.count', unit: 'EA', specification: 'Water Heater / Boiler (Hybrid Heat Pump)' },
  { code: 'floor.mep.plumbing.water_heater_tankless.count', unit: 'EA', specification: 'Tankless Water Heater' },

  // --- 10. HVAC & MECHANICAL ---
  { code: 'floor.mep.hvac.furnace.count', unit: 'EA', specification: 'High-Efficiency Gas Furnace' },
  { code: 'floor.mep.hvac.ac_condenser.count', unit: 'EA', specification: 'Central A/C Condenser Unit' },
  { code: 'floor.mep.hvac.heat_pump_outdoor.count', unit: 'EA', specification: 'Air-Source Heat Pump' },
  { code: 'floor.mep.hvac.hrv_erv.count', unit: 'EA', specification: 'HRV / ERV Fresh Air Ventilator' },
  { code: 'floor.mep.hvac.gas_fireplace.count', unit: 'EA', specification: 'Direct-Vent Gas Fireplace' },

  // --- 11. SITE & EARTHWORKS (SITE-C1D-A — 23 purchasable variants; 114 existing keys above untouched) ---
  { code: 'site.excavation.bulk.cy', unit: 'CY', specification: 'Bulk / Basement Excavation' },
  { code: 'site.excavation.topsoil_strip.cy', unit: 'CY', specification: 'Topsoil Strip Excavation' },
  { code: 'site.trench.water.cy', unit: 'CY', specification: 'Utility Trench Excavation — Water' },
  { code: 'site.trench.water.lf', unit: 'LF', specification: 'Utility Trench Run — Water' },
  { code: 'site.trench.sanitary_storm.cy', unit: 'CY', specification: 'Utility Trench Excavation — Sanitary / Storm' },
  { code: 'site.trench.sanitary_storm.lf', unit: 'LF', specification: 'Utility Trench Run — Sanitary / Storm' },
  { code: 'site.trench.hydro_gas.cy', unit: 'CY', specification: 'Utility Trench Excavation — Hydro / Gas' },
  { code: 'site.trench.hydro_gas.lf', unit: 'LF', specification: 'Utility Trench Run — Hydro / Gas' },
  { code: 'site.trench.general.cy', unit: 'CY', specification: 'General Trench Excavation' },
  { code: 'site.trench.general.lf', unit: 'LF', specification: 'General Trench Run' },
  { code: 'site.fill.native_backfill.cy', unit: 'CY', specification: 'Native Backfill' },
  { code: 'site.fill.imported_structural_fill.cy', unit: 'CY', specification: 'Imported Structural Fill' },
  { code: 'site.fill.granular_a.cy', unit: 'CY', specification: "Granular 'A' Base Aggregate" },
  { code: 'site.fill.granular_b.cy', unit: 'CY', specification: "Granular 'B' Sub-Base Aggregate" },
  { code: 'site.fill.clear_stone_3_4.cy', unit: 'CY', specification: '3/4" Clear Crushed Stone (Site)' },
  { code: 'site.fill.topsoil.cy', unit: 'CY', specification: 'Screened Topsoil' },
  { code: 'site.hardscape.asphalt.sf', unit: 'SF', specification: 'Asphalt Driveway Paving' },
  { code: 'site.hardscape.concrete.sf', unit: 'SF', specification: 'Poured Concrete Driveway / Walkway (Area)' },
  { code: 'site.hardscape.concrete.cy', unit: 'CY', specification: 'Poured Concrete Driveway / Walkway (Volume)' },
  { code: 'site.hardscape.pavers.sf', unit: 'SF', specification: 'Interlock Concrete Pavers' },
  { code: 'site.hardscape.gravel.cy', unit: 'CY', specification: 'Gravel Driveway Aggregate' },
  { code: 'site.landscape.lawn.sf', unit: 'SF', specification: 'Sod / Seeded Lawn' },
  { code: 'site.landscape.mulch.sf', unit: 'SF', specification: 'Mulch / Planting Bed' },

  // --- 12. SITE STRUCTURES, DRAINAGE, POINT FEATURES & DECKS (SITE-C1D-B — 20 purchasable variants; 137 keys above untouched) ---
  { code: 'site.retaining_wall.concrete.sf', unit: 'SF', specification: 'Concrete Retaining Wall (Face Area)' },
  { code: 'site.retaining_wall.interlock_block.sf', unit: 'SF', specification: 'Interlock / Segmental Block Retaining Wall (Face Area)' },
  { code: 'site.retaining_wall.timber_armour_stone.sf', unit: 'SF', specification: 'Timber / Armour Stone Retaining Wall (Face Area)' },
  { code: 'site.fence.wood_privacy.lf', unit: 'LF', specification: 'Wood Privacy Fence' },
  { code: 'site.fence.chain_link.lf', unit: 'LF', specification: 'Chain-Link Fence' },
  { code: 'site.fence.ornamental_aluminum.lf', unit: 'LF', specification: 'Ornamental / Aluminum Fence' },
  { code: 'site.fence.vinyl.lf', unit: 'LF', specification: 'Vinyl Fence' },
  { code: 'site.curb.concrete.lf', unit: 'LF', specification: 'Poured Concrete Curb' },
  { code: 'site.curb.landscape_edging.lf', unit: 'LF', specification: 'Landscape / Interlock Edging' },
  { code: 'site.drainage.french_drain.lf', unit: 'LF', specification: 'French Drain / Perforated Pipe' },
  { code: 'site.drainage.solid_storm.lf', unit: 'LF', specification: 'Solid Storm / Downspout Pipe' },
  { code: 'site.drainage.graded_swale.lf', unit: 'LF', specification: 'Graded Drainage Swale' },
  { code: 'site.count.catch_basin.ea', unit: 'EA', specification: 'Catch Basin / Yard Drain' },
  { code: 'site.count.post.ea', unit: 'EA', specification: 'Fence / Gate / Site Post' },
  { code: 'site.count.bollard.ea', unit: 'EA', specification: 'Bollard' },
  { code: 'site.deck.pressure_treated.sf', unit: 'SF', specification: 'Pressure-Treated Wood Deck' },
  { code: 'site.deck.composite_pvc.sf', unit: 'SF', specification: 'Composite / PVC Decking' },
  { code: 'site.deck.cedar.sf', unit: 'SF', specification: 'Cedar Deck' },
  { code: 'site.deck.ledger.lf', unit: 'LF', specification: 'Deck Ledger (House Attachment)' },
  { code: 'site.deck.railing.lf', unit: 'LF', specification: 'Deck Guardrail / Railing' },

  // --- 13. FOUNDATION CONCRETE BLOCK (CMU) & HELICAL PIERS (FND-BLK-PIER-R1 — 6 variants; 157 keys above untouched) ---
  { code: 'foundation.wall.cmu.8in.sf', unit: 'SF', specification: '8" Concrete Block (CMU) Wall' },
  { code: 'foundation.wall.cmu.10in.sf', unit: 'SF', specification: '10" Concrete Block (CMU) Wall' },
  { code: 'foundation.wall.cmu.12in.sf', unit: 'SF', specification: '12" Concrete Block (CMU) Wall' },
  { code: 'foundation.pier.helical.standard.ea', unit: 'EA', specification: 'Helical Pier — Standard Residential (2-7/8" Shaft)' },
  { code: 'foundation.pier.helical.heavy.ea', unit: 'EA', specification: 'Helical Pier — Heavy-Duty Structural (3-1/2" Shaft)' },
  { code: 'foundation.pier.helical.deck.ea', unit: 'EA', specification: 'Helical Pier — Deck / Porch Light-Duty (2-3/8" Shaft)' },

  // --- 14. FLOOR WET-ROOM & TILE PACKAGE (WETROOM-R1 — 21 variants; 163 keys above untouched) ---
  { code: 'floor.wetroom.membrane.ditra.sf', unit: 'SF', specification: 'Schluter-DITRA Uncoupling Membrane' },
  { code: 'floor.wetroom.membrane.ditra_heat.sf', unit: 'SF', specification: 'Schluter-DITRA-HEAT Uncoupling Membrane' },
  { code: 'floor.wetroom.heating_cable.ditra_heat.sf', unit: 'SF', specification: 'Schluter-DITRA-HEAT Electric Heating Cable' },
  { code: 'floor.wetroom.shower.wall_tile.sf', unit: 'SF', specification: 'Custom Shower Wall Tile' },
  { code: 'floor.wetroom.shower.floor_tile.sf', unit: 'SF', specification: 'Custom Shower Floor Tile (Mosaic)' },
  { code: 'floor.wetroom.waterproofing.kerdi.sf', unit: 'SF', specification: 'Schluter-KERDI Waterproofing Membrane' },
  { code: 'floor.wetroom.waterproofing.liquid.sf', unit: 'SF', specification: 'Liquid-Applied Shower Waterproofing' },
  { code: 'floor.wetroom.shower.tile_edge.lf', unit: 'LF', specification: 'Schluter Metal Tile Edge Trim' },
  { code: 'floor.wetroom.shower.drain.kerdi_square.count', unit: 'EA', specification: 'Schluter-KERDI-DRAIN 4" Square Grate Kit' },
  { code: 'floor.wetroom.shower.drain.kerdi_line.count', unit: 'EA', specification: 'Schluter-KERDI-LINE Linear Drain Channel' },
  { code: 'floor.wetroom.shower.curb.count', unit: 'EA', specification: 'Schluter-KERDI-BOARD-SC Shower Curb' },
  { code: 'floor.wetroom.shower.glass.fixed_panel.count', unit: 'EA', specification: '10mm Frameless Shower Glass — Fixed Panel (10mm Clear Tempered, Hinges & Standard D-Handle)' },
  { code: 'floor.wetroom.shower.glass.door_inline.count', unit: 'EA', specification: '10mm Frameless Shower Glass — Hinged Door + Inline Panel (10mm Clear Tempered, Hinges & Standard D-Handle)' },
  { code: 'floor.wetroom.shower.glass.corner_90.count', unit: 'EA', specification: '10mm Frameless Shower Glass — 90° Corner Enclosure (10mm Clear Tempered, Hinges & Standard D-Handle)' },
  { code: 'floor.wetroom.shower.niche.count', unit: 'EA', specification: 'Schluter-KERDI-BOARD-SN Recessed Shower Niche' },
  { code: 'floor.wetroom.shower.corner_shelf.count', unit: 'EA', specification: 'Schluter-SHELF-E Corner Shower Shelf' },
  { code: 'floor.wetroom.shower.bench.kerdi.count', unit: 'EA', specification: 'Built-In Shower Bench (Schluter-KERDI-BOARD-SB)' },
  { code: 'floor.wetroom.shower.bench.folding_teak.count', unit: 'EA', specification: 'Wall-Mounted Folding Teak Shower Bench (Stainless Hardware)' },
  { code: 'floor.mep.plumbing.shower_pan.count', unit: 'EA', specification: 'Prefab Shower Base / Pan' },
  { code: 'floor.mep.electrical.radiant_thermostat.count', unit: 'EA', specification: 'Schluter-DITRA-HEAT Programmable Thermostat' },
  { code: 'floor.mep.electrical.heated_floor_240v.count', unit: 'EA', specification: '240V Dedicated Heated Floor Circuit Callout' },

  // --- 15. SITE DECK & PORCH STRUCTURAL FRAMING & SONOTUBE PIERS (Priority 1 — 14 variants; 184 keys above untouched) ---
  { code: 'site.deck.framing.joists.2x8_pt.ea', unit: 'EA', specification: '2x8 PT Deck Joists' },
  { code: 'site.deck.framing.joists.2x10_pt.ea', unit: 'EA', specification: '2x10 PT Deck Joists' },
  { code: 'site.deck.framing.joists.2x12_pt.ea', unit: 'EA', specification: '2x12 PT Deck Joists' },
  { code: 'site.deck.framing.rim_joist.2x8_pt.lf', unit: 'LF', specification: '2x8 PT Deck Rim / Band Joist' },
  { code: 'site.deck.framing.rim_joist.2x10_pt.lf', unit: 'LF', specification: '2x10 PT Deck Rim / Band Joist' },
  { code: 'site.deck.framing.rim_joist.2x12_pt.lf', unit: 'LF', specification: '2x12 PT Deck Rim / Band Joist' },
  { code: 'site.deck.framing.beam.2ply_2x8_pt.lf', unit: 'LF', specification: '2-Ply 2x8 PT Deck Beam (Ply LF)' },
  { code: 'site.deck.framing.beam.2ply_2x10_pt.lf', unit: 'LF', specification: '2-Ply 2x10 PT Deck Beam (Ply LF)' },
  { code: 'site.deck.framing.beam.3ply_2x10_pt.lf', unit: 'LF', specification: '3-Ply 2x10 PT Deck Beam (Ply LF)' },
  { code: 'site.deck.framing.beam.2ply_2x12_pt.lf', unit: 'LF', specification: '2-Ply 2x12 PT Deck Beam (Ply LF)' },
  { code: 'site.deck.framing.post.4x4_pt.ea', unit: 'EA', specification: '4x4 PT Deck Support Post' },
  { code: 'site.deck.framing.post.6x6_pt.ea', unit: 'EA', specification: '6x6 PT Deck Support Post' },
  { code: 'site.deck.pier.sonotube.ea', unit: 'EA', specification: 'Concrete Sonotube Deck Pier Form' },
  { code: 'site.deck.pier.concrete.cy', unit: 'CY', specification: 'Poured Concrete — Deck Sonotube Piers' },

  // --- 16. SITE SHARED UTILITY TRENCH SERVICE LINES (15 variants; 198 keys above untouched) ---
  { code: 'site.utility.water.copper_type_k_3_4.lf', unit: 'LF', specification: '3/4" Type K Soft Copper Water Service Pipe' },
  { code: 'site.utility.water.copper_type_k_1.lf', unit: 'LF', specification: '1" Type K Soft Copper Water Service Pipe' },
  { code: 'site.utility.water.pex_a_1.lf', unit: 'LF', specification: '1" PEX-A Municipal Water Service Pipe' },
  { code: 'site.utility.water.hdpe_1.lf', unit: 'LF', specification: '1" HDPE Poly Water Service Pipe' },
  { code: 'site.utility.sanitary.abs_dwv_4.lf', unit: 'LF', specification: '4" ABS DWV Sanitary Sewer Pipe' },
  { code: 'site.utility.sanitary.pvc_sdr35_4.lf', unit: 'LF', specification: '4" PVC SDR-35 Sanitary Sewer Pipe' },
  { code: 'site.utility.sanitary.pvc_sdr35_6.lf', unit: 'LF', specification: '6" PVC SDR-35 Sanitary Sewer Pipe' },
  { code: 'site.utility.storm.pvc_sdr35_4.lf', unit: 'LF', specification: '4" PVC SDR-35 Storm Sewer Pipe' },
  { code: 'site.utility.storm.pvc_sdr35_6.lf', unit: 'LF', specification: '6" PVC SDR-35 Storm Sewer Pipe' },
  { code: 'site.utility.storm.corrugated_hdpe_4.lf', unit: 'LF', specification: '4" Solid Corrugated HDPE Storm Pipe' },
  { code: 'site.utility.hydro.pvc_conduit_2_sch40.lf', unit: 'LF', specification: '2" Rigid PVC Electrical Conduit (Sch 40)' },
  { code: 'site.utility.hydro.pvc_conduit_3_sch40.lf', unit: 'LF', specification: '3" Rigid PVC Electrical Conduit (Sch 40)' },
  { code: 'site.utility.hydro.teck90_200a.lf', unit: 'LF', specification: 'TECK90 Direct-Burial Service Cable (200A)' },
  { code: 'site.utility.gas.pe_gas_1.lf', unit: 'LF', specification: '1" MDPE Yellow Polyethylene Gas Pipe' },
  { code: 'site.utility.gas.pe_gas_1_25.lf', unit: 'LF', specification: '1-1/4" MDPE Yellow Polyethylene Gas Pipe' },

  // --- 17. FLOOR STRUCTURAL BEAMS & ENGINEERED FLOOR TRUSSES (5 variants; 213 keys above untouched) ---
  { code: 'floor.structural.beam.2x10.lf', unit: 'LF', specification: '2x10 SPF Structural Beam' },
  { code: 'floor.structural.beam.2x12.lf', unit: 'LF', specification: '2x12 SPF Structural Beam' },
  { code: 'floor.structural.beam.steel_w8.lf', unit: 'LF', specification: 'W8 Steel I-Beam' },
  { code: 'floor.structural.beam.glulam.lf', unit: 'LF', specification: 'Glulam Structural Beam' },
  { code: 'floor.platform.joists.floor_truss.count', unit: 'EA', specification: 'Engineered Floor Trusses' },
];

export const STANDARD_MATERIAL_CATALOGUE_VARIANTS: readonly StandardCatalogueVariant[] =
  STANDARD_SEED_SPECS.map((seed) => {
    const def = resolveMaterialCatalogueDefinition(seed.code, seed.unit, false);
    const purchasingAttributesKey = (seed.purchasingAttributes ?? '').trim() || 'Standard';
    const materialVariantKey = buildMaterialVariantKey({
      catalogueKey: def.catalogueKey,
      specification: seed.specification,
      purchasingAttributesKey,
      constructionUse: def.constructionUse,
      unit: seed.unit,
    });
    return {
      materialVariantKey,
      catalogueKey: def.catalogueKey,
      tradePackageId: def.tradePackageId,
      tradePackageLabel: TAKEOFF_TRADE_PACKAGE_LABELS[def.tradePackageId],
      specification: seed.specification,
      constructionUse: def.constructionUse,
      unit: def.pricingBasisUnit,
      specialistCode: seed.code,
    };
  });

const STANDARD_BY_VARIANT_KEY = new Map<string, StandardCatalogueVariant>(
  STANDARD_MATERIAL_CATALOGUE_VARIANTS.map((v) => [v.materialVariantKey, v])
);

export function findStandardCatalogueVariant(
  materialVariantKey: string
): StandardCatalogueVariant | undefined {
  return STANDARD_BY_VARIANT_KEY.get(materialVariantKey);
}

export interface CanonicalPricingLookupRow {
  materialVariantKey: string;
  catalogueKey: string;
  specification: string;
  pricingBasisUnit: QuantityUnit;
  sourceProvenance?: ReadonlyArray<{ specialistCode: string }>;
}

const STANDARD_BY_CATALOGUE_AND_UNIT = new Map<string, StandardCatalogueVariant[]>();
for (const variant of STANDARD_MATERIAL_CATALOGUE_VARIANTS) {
  const bucketKey = `${variant.catalogueKey}::${variant.unit}`;
  const bucket = STANDARD_BY_CATALOGUE_AND_UNIT.get(bucketKey);
  if (bucket) {
    bucket.push(variant);
  } else {
    STANDARD_BY_CATALOGUE_AND_UNIT.set(bucketKey, [variant]);
  }
}

function findCandidateBySpec(
  candidates: readonly StandardCatalogueVariant[],
  predicate: (specLower: string, codeLower: string) => boolean
): StandardCatalogueVariant | undefined {
  const matches = candidates.filter((c) =>
    predicate(c.specification.toLowerCase(), c.specialistCode.toLowerCase())
  );
  return matches.length === 1 ? matches[0] : undefined;
}

/**
 * Deterministic Tier 2 resolver that maps a drafted Floor / Roof / Foundation / Elevation
 * consolidated takeoff row to its canonical 114-row `STANDARD_MATERIAL_CATALOGUE_VARIANTS`
 * entry when no exact row-level override exists.
 *
 * Guarantees:
 * - Strictly enforces `v.catalogueKey === row.catalogueKey && v.unit === row.pricingBasisUnit`.
 * - Never guesses across unrelated trade families, incompatible units, or unseeded specs.
 */
export function resolveStandardCatalogueVariantForRow(
  row: CanonicalPricingLookupRow
): StandardCatalogueVariant | undefined {
  const exact = STANDARD_BY_VARIANT_KEY.get(row.materialVariantKey);
  if (exact && exact.unit === row.pricingBasisUnit) {
    return exact;
  }

  const candidates = STANDARD_BY_CATALOGUE_AND_UNIT.get(
    `${row.catalogueKey}::${row.pricingBasisUnit}`
  );
  if (!candidates || candidates.length === 0) {
    return undefined;
  }

  // Unambiguous single-variant canonical family (strictly same catalogueKey + pricingBasisUnit)
  if (candidates.length === 1) {
    return candidates[0];
  }

  const codes = (row.sourceProvenance ?? [])
    .map((p) => p.specialistCode.trim().toLowerCase())
    .filter(Boolean);

  // Step 2a: Unique exact specialistCode match
  if (codes.length > 0) {
    const codeSet = new Set(codes);
    const codeMatches = candidates.filter((c) => codeSet.has(c.specialistCode.toLowerCase()));
    if (codeMatches.length === 1) {
      return codeMatches[0];
    }
  }

  // Step 2b: Deterministic per-catalogueKey attribute matching on normalized spec + codes
  const haystack = `${row.specification} ${codes.join(' ')}`.toLowerCase();

  switch (row.catalogueKey) {
    case 'lumber.subfloor_sheathing':
      if (haystack.includes('plywood')) {
        return findCandidateBySpec(candidates, (s) => s.includes('plywood'));
      }
      if (haystack.includes('osb')) {
        return findCandidateBySpec(candidates, (s) => s.includes('osb'));
      }
      return undefined;

    case 'lumber.floor_joists_count':
      if (haystack.includes('floor truss') || haystack.includes('floor_truss') || haystack.includes('truss')) {
        return findCandidateBySpec(candidates, (s) => s.includes('floor truss'));
      }
      if (haystack.includes('i-joist') || haystack.includes('i_joist') || haystack.includes('engineered')) {
        return findCandidateBySpec(candidates, (s) => s.includes('i-joist'));
      }
      if (haystack.includes('2x12')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x12'));
      }
      if (haystack.includes('2x10')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x10'));
      }
      return undefined;

    case 'lumber.structural_beams':
      if (codes.includes('floor.structural.beam.unspecified.lf') || haystack.includes('unspecified')) {
        return undefined;
      }
      if (haystack.includes('steel_w8') || haystack.includes('w8 steel')) {
        return findCandidateBySpec(candidates, (s) => s.includes('w8 steel'));
      }
      if (haystack.includes('glulam')) {
        return findCandidateBySpec(candidates, (s) => s.includes('glulam'));
      }
      if (haystack.includes('2x12')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x12'));
      }
      if (haystack.includes('2x10')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x10'));
      }
      if (haystack.includes('lvl')) {
        return findCandidateBySpec(candidates, (s) => s.includes('lvl'));
      }
      return undefined;

    case 'lumber.wall_plates':
    case 'lumber.wall_studs':
      if (haystack.includes('2x6')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x6'));
      }
      if (haystack.includes('2x4')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x4'));
      }
      return undefined;

    case 'lumber.opening_headers':
      if (haystack.includes('lvl')) {
        return findCandidateBySpec(candidates, (s) => s.includes('lvl'));
      }
      if (haystack.includes('2x10')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x10'));
      }
      if (haystack.includes('2x8')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x8'));
      }
      return undefined;

    case 'envelope.exterior_sheathing':
      if (haystack.includes('integrated') || haystack.includes('wrb') || haystack.includes('zip')) {
        return findCandidateBySpec(candidates, (s) => s.includes('integrated'));
      }
      if (haystack.includes('plywood') || haystack.includes('1/2')) {
        return findCandidateBySpec(candidates, (s) => s.includes('plywood'));
      }
      if (haystack.includes('osb') || haystack.includes('7/16')) {
        return findCandidateBySpec(candidates, (s) => s.includes('osb'));
      }
      return undefined;

    case 'envelope.exterior_cladding':
      if (
        haystack.includes('board & batten') ||
        haystack.includes('board_batten') ||
        haystack.includes('vertical')
      ) {
        return findCandidateBySpec(candidates, (s) => s.includes('board & batten'));
      }
      if (haystack.includes('vinyl')) {
        return findCandidateBySpec(candidates, (s) => s.includes('horizontal'));
      }
      if (haystack.includes('fiber cement') || haystack.includes('fiber_cement')) {
        return findCandidateBySpec(candidates, (s) => s.includes('fiber cement'));
      }
      if (haystack.includes('brick')) {
        return findCandidateBySpec(candidates, (s) => s.includes('brick'));
      }
      if (haystack.includes('stucco')) {
        return findCandidateBySpec(candidates, (s) => s.includes('stucco'));
      }
      return undefined;

    case 'envelope.opening_exterior_trim':
      if (haystack.includes('subsill') || haystack.includes('brickmold_subsill')) {
        return findCandidateBySpec(candidates, (s) => s.includes('subsill'));
      }
      if (haystack.includes('capping') || haystack.includes('aluminum')) {
        return findCandidateBySpec(candidates, (s) => s.includes('capping'));
      }
      if (haystack.includes('brickmold')) {
        return findCandidateBySpec(candidates, (s) => s.includes('brickmold') && !s.includes('subsill'));
      }
      return undefined;

    case 'insulation.wall_cavity':
      if (haystack.includes('spray foam') || haystack.includes('closed_cell')) {
        return findCandidateBySpec(candidates, (s) => s.includes('spray foam'));
      }
      if (haystack.includes('mineral wool') || haystack.includes('mineral_wool') || haystack.includes('r-22')) {
        return findCandidateBySpec(candidates, (s) => s.includes('mineral wool'));
      }
      if (haystack.includes('fiberglass') || haystack.includes('r-20')) {
        return findCandidateBySpec(candidates, (s) => s.includes('fiberglass'));
      }
      return undefined;

    case 'insulation.floor_cavity':
      if (haystack.includes('spray foam') || haystack.includes('closed_cell') || haystack.includes('r-31')) {
        return findCandidateBySpec(candidates, (s) => s.includes('spray foam'));
      }
      if (haystack.includes('fiberglass') || haystack.includes('r-30')) {
        return findCandidateBySpec(candidates, (s) => s.includes('r-30'));
      }
      return undefined;

    case 'finishes.wall_drywall':
      if (haystack.includes('greenboard') || haystack.includes('moisture')) {
        return findCandidateBySpec(candidates, (s) => s.includes('greenboard'));
      }
      if (haystack.includes('type x') || haystack.includes('5/8') || haystack.includes('58_type_x')) {
        return findCandidateBySpec(candidates, (s) => s.includes('type x'));
      }
      if (haystack.includes('1/2') || haystack.includes('standard')) {
        return findCandidateBySpec(candidates, (s) => s.includes('standard drywall'));
      }
      return undefined;

    case 'finishes.ceiling_drywall':
      if (haystack.includes('type x') || haystack.includes('5/8') || haystack.includes('58_type_x')) {
        return findCandidateBySpec(candidates, (s) => s.includes('type x'));
      }
      if (haystack.includes('1/2') || haystack.includes('standard') || haystack.includes('sag-resistant')) {
        return findCandidateBySpec(candidates, (s) => s.includes('standard drywall'));
      }
      return undefined;

    case 'finishes.finish_flooring':
      if (haystack.includes('hardwood')) {
        return findCandidateBySpec(candidates, (s) => s.includes('hardwood'));
      }
      if (haystack.includes('lvp') || haystack.includes('vinyl')) {
        return findCandidateBySpec(candidates, (s) => s.includes('lvp'));
      }
      if (haystack.includes('tile') || haystack.includes('porcelain') || haystack.includes('ceramic')) {
        return findCandidateBySpec(candidates, (s) => s.includes('tile'));
      }
      return undefined;

    case 'openings.windows_count':
      if (haystack.includes('awning')) {
        return findCandidateBySpec(candidates, (s) => s.includes('awning'));
      }
      if (haystack.includes('double-hung') || haystack.includes('double_hung')) {
        return findCandidateBySpec(candidates, (s) => s.includes('double-hung'));
      }
      if (haystack.includes('single-hung') || haystack.includes('single_hung')) {
        return findCandidateBySpec(candidates, (s) => s.includes('single-hung'));
      }
      if (haystack.includes('casement') || haystack.includes('slider') || haystack.includes('standard') || haystack.includes('picture')) {
        return findCandidateBySpec(candidates, (s) => s.includes('casement'));
      }
      return undefined;

    case 'openings.doors':
      if (haystack.includes('bifold double') || haystack.includes('bifold_double')) {
        return findCandidateBySpec(candidates, (s) => s.includes('bifold double'));
      }
      if (haystack.includes('bifold single') || haystack.includes('bifold_single')) {
        return findCandidateBySpec(candidates, (s) => s.includes('bifold single'));
      }
      if (haystack.includes('pocket')) {
        return findCandidateBySpec(candidates, (s) => s.includes('pocket'));
      }
      if (haystack.includes('cased opening') || haystack.includes('cased_opening')) {
        return findCandidateBySpec(candidates, (s) => s.includes('cased opening'));
      }
      if (haystack.includes('patio') || haystack.includes('slider')) {
        return findCandidateBySpec(candidates, (s) => s.includes('patio'));
      }
      if (haystack.includes('garage')) {
        return findCandidateBySpec(candidates, (s) => s.includes('garage'));
      }
      if (haystack.includes('exterior')) {
        return findCandidateBySpec(candidates, (s) => s.includes('exterior'));
      }
      if (haystack.includes('passage')) {
        return findCandidateBySpec(candidates, (s) => s.includes('passage'));
      }
      return undefined;

    case 'mep.electrical_fixtures':
      if (haystack.includes('radiant_thermostat') || haystack.includes('programmable thermostat') || haystack.includes('ditra-heat')) {
        return findCandidateBySpec(candidates, (s) => s.includes('programmable thermostat'));
      }
      if (haystack.includes('heated_floor_240v') || haystack.includes('heated floor circuit')) {
        return findCandidateBySpec(candidates, (s) => s.includes('heated floor circuit'));
      }
      if (haystack.includes('subpanel')) {
        if (haystack.includes('125a')) return findCandidateBySpec(candidates, (s) => s.includes('125a') && s.includes('subpanel'));
        if (haystack.includes('100a')) return findCandidateBySpec(candidates, (s) => s.includes('100a') && s.includes('subpanel'));
        if (haystack.includes('60a')) return findCandidateBySpec(candidates, (s) => s.includes('60a') && s.includes('subpanel'));
      }
      if (haystack.includes('main panel') || haystack.includes('panel')) {
        if (haystack.includes('400a')) return findCandidateBySpec(candidates, (s) => s.includes('400a') && s.includes('main'));
        if (haystack.includes('200a')) return findCandidateBySpec(candidates, (s) => s.includes('200a') && s.includes('main'));
        if (haystack.includes('100a')) return findCandidateBySpec(candidates, (s) => s.includes('100a') && s.includes('main'));
      }
      return undefined;

    case 'mep.plumbing_fixtures':
      if (haystack.includes('shower_pan') || haystack.includes('shower base') || haystack.includes('prefab shower')) {
        return findCandidateBySpec(candidates, (s) => s.includes('prefab shower base'));
      }
      if (haystack.includes('water heater') || haystack.includes('water_heater') || haystack.includes('boiler')) {
        if (haystack.includes('tankless')) return findCandidateBySpec(candidates, (s) => s.includes('tankless'));
        if (haystack.includes('hybrid')) return findCandidateBySpec(candidates, (s) => s.includes('hybrid'));
        if (haystack.includes('40 gal')) return findCandidateBySpec(candidates, (s) => s.includes('40 gal'));
        if (haystack.includes('50 gal')) return findCandidateBySpec(candidates, (s) => s.includes('50 gal'));
      }
      return undefined;

    case 'finishes.tile_underlayment':
      if (haystack.includes('ditra-heat') || haystack.includes('ditra_heat')) {
        return findCandidateBySpec(candidates, (s) => s.includes('ditra-heat'));
      }
      if (haystack.includes('ditra')) {
        return findCandidateBySpec(candidates, (s) => s.includes('ditra') && !s.includes('ditra-heat'));
      }
      return undefined;

    case 'finishes.shower_tile':
      if (haystack.includes('floor_tile') || haystack.includes('mosaic') || haystack.includes('floor tile')) {
        return findCandidateBySpec(candidates, (s) => s.includes('mosaic'));
      }
      if (haystack.includes('wall_tile') || haystack.includes('wall tile')) {
        return findCandidateBySpec(candidates, (s) => s.includes('wall tile'));
      }
      return undefined;

    case 'finishes.shower_waterproofing':
      if (haystack.includes('liquid')) {
        return findCandidateBySpec(candidates, (s) => s.includes('liquid'));
      }
      if (haystack.includes('kerdi')) {
        return findCandidateBySpec(candidates, (s) => s.includes('kerdi'));
      }
      return undefined;

    case 'finishes.shower_drain':
      if (haystack.includes('kerdi_line') || haystack.includes('linear')) {
        return findCandidateBySpec(candidates, (s) => s.includes('linear'));
      }
      if (haystack.includes('kerdi_square') || haystack.includes('square')) {
        return findCandidateBySpec(candidates, (s) => s.includes('square'));
      }
      return undefined;

    case 'finishes.shower_glass':
      if (haystack.includes('fixed_panel') || haystack.includes('fixed panel')) {
        return findCandidateBySpec(candidates, (s) => s.includes('fixed panel'));
      }
      if (haystack.includes('door_inline') || haystack.includes('hinged door') || haystack.includes('inline panel')) {
        return findCandidateBySpec(candidates, (s) => s.includes('hinged door'));
      }
      if (haystack.includes('corner_90') || haystack.includes('90°') || haystack.includes('corner enclosure')) {
        return findCandidateBySpec(candidates, (s) => s.includes('90° corner'));
      }
      return undefined;

    case 'finishes.shower_accessories':
      if (haystack.includes('niche')) {
        return findCandidateBySpec(candidates, (s) => s.includes('niche'));
      }
      if (haystack.includes('shelf')) {
        return findCandidateBySpec(candidates, (s) => s.includes('shelf'));
      }
      return undefined;

    case 'finishes.shower_bench':
      if (haystack.includes('folding_teak') || haystack.includes('teak')) {
        return findCandidateBySpec(candidates, (s) => s.includes('teak'));
      }
      if (haystack.includes('kerdi') || haystack.includes('built-in')) {
        return findCandidateBySpec(candidates, (s) => s.includes('built-in'));
      }
      return undefined;

    case 'site.trench.volume':
    case 'site.trench.length':
      if (haystack.includes('sanitary') || haystack.includes('storm')) {
        return findCandidateBySpec(candidates, (s) => s.includes('sanitary'));
      }
      if (haystack.includes('hydro') || haystack.includes('gas')) {
        return findCandidateBySpec(candidates, (s) => s.includes('hydro'));
      }
      if (haystack.includes('water')) {
        return findCandidateBySpec(candidates, (s) => s.includes('water'));
      }
      if (haystack.includes('general')) {
        return findCandidateBySpec(candidates, (s) => s.includes('general'));
      }
      return undefined;

    case 'site.fill.granular':
      if (haystack.includes("granular 'a'") || haystack.includes('granular_a')) {
        return findCandidateBySpec(candidates, (s) => s.includes("granular 'a'"));
      }
      if (haystack.includes("granular 'b'") || haystack.includes('granular_b')) {
        return findCandidateBySpec(candidates, (s) => s.includes("granular 'b'"));
      }
      if (haystack.includes('clear') || haystack.includes('3/4')) {
        return findCandidateBySpec(candidates, (s) => s.includes('clear'));
      }
      return undefined;

    case 'site.retaining_wall.face':
      if (haystack.includes('interlock') || haystack.includes('segmental') || haystack.includes('block')) {
        return findCandidateBySpec(candidates, (s) => s.includes('interlock'));
      }
      if (haystack.includes('timber') || haystack.includes('armour')) {
        return findCandidateBySpec(candidates, (s) => s.includes('timber'));
      }
      if (haystack.includes('concrete')) {
        return findCandidateBySpec(candidates, (s) => s.includes('concrete'));
      }
      return undefined;

    case 'site.fence':
      if (haystack.includes('wood') || haystack.includes('privacy')) {
        return findCandidateBySpec(candidates, (s) => s.includes('wood'));
      }
      if (haystack.includes('chain')) {
        return findCandidateBySpec(candidates, (s) => s.includes('chain'));
      }
      if (haystack.includes('ornamental') || haystack.includes('aluminum')) {
        return findCandidateBySpec(candidates, (s) => s.includes('ornamental'));
      }
      if (haystack.includes('vinyl')) {
        return findCandidateBySpec(candidates, (s) => s.includes('vinyl'));
      }
      return undefined;

    case 'site.curb':
      if (haystack.includes('edging') || haystack.includes('landscape') || haystack.includes('interlock')) {
        return findCandidateBySpec(candidates, (s) => s.includes('edging'));
      }
      if (haystack.includes('concrete') || haystack.includes('curb')) {
        return findCandidateBySpec(candidates, (s) => s.includes('concrete'));
      }
      return undefined;

    case 'site.drainage.pipe':
      if (haystack.includes('french') || haystack.includes('perforated')) {
        return findCandidateBySpec(candidates, (s) => s.includes('french'));
      }
      if (haystack.includes('solid') || haystack.includes('storm') || haystack.includes('downspout')) {
        return findCandidateBySpec(candidates, (s) => s.includes('solid'));
      }
      return undefined;

    case 'site.deck.surface':
      if (haystack.includes('composite') || haystack.includes('pvc')) {
        return findCandidateBySpec(candidates, (s) => s.includes('composite'));
      }
      if (haystack.includes('cedar')) {
        return findCandidateBySpec(candidates, (s) => s.includes('cedar'));
      }
      if (haystack.includes('pressure') || haystack.includes('treated')) {
        return findCandidateBySpec(candidates, (s) => s.includes('pressure'));
      }
      return undefined;

    case 'site.deck.framing.joists_count':
    case 'site.deck.framing.rim_joist':
      if (haystack.includes('2x12')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x12'));
      }
      if (haystack.includes('2x10')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x10'));
      }
      if (haystack.includes('2x8')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x8'));
      }
      return undefined;

    case 'site.deck.framing.beam':
      if (haystack.includes('3-ply') || haystack.includes('3ply')) {
        return findCandidateBySpec(candidates, (s) => s.includes('3-ply'));
      }
      if (haystack.includes('2x12')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x12'));
      }
      if (haystack.includes('2x10')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2-ply 2x10'));
      }
      if (haystack.includes('2x8')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2x8'));
      }
      return undefined;

    case 'site.deck.framing.post':
      if (haystack.includes('6x6')) {
        return findCandidateBySpec(candidates, (s) => s.includes('6x6'));
      }
      if (haystack.includes('4x4')) {
        return findCandidateBySpec(candidates, (s) => s.includes('4x4'));
      }
      return undefined;

    case 'foundation.masonry.cmu_wall':
      if (codes.includes('foundation.wall.cmu.custom.sf')) {
        return undefined;
      }
      if (haystack.includes('12"') || haystack.includes('12in')) {
        return findCandidateBySpec(candidates, (s) => s.includes('12"'));
      }
      if (haystack.includes('10"') || haystack.includes('10in')) {
        return findCandidateBySpec(candidates, (s) => s.includes('10"'));
      }
      if (haystack.includes('8"') || haystack.includes('8in')) {
        return findCandidateBySpec(candidates, (s) => s.includes('8"'));
      }
      return undefined;

    case 'foundation.helical_pier':
      if (haystack.includes('heavy') || haystack.includes('3-1/2')) {
        return findCandidateBySpec(candidates, (s) => s.includes('heavy-duty'));
      }
      if (haystack.includes('deck') || haystack.includes('porch') || haystack.includes('2-3/8')) {
        return findCandidateBySpec(candidates, (s) => s.includes('deck'));
      }
      if (haystack.includes('standard') || haystack.includes('2-7/8')) {
        return findCandidateBySpec(candidates, (s) => s.includes('standard residential'));
      }
      return undefined;

    case 'site.utility.water':
      if (codes.some((c) => c.endsWith('.unspecified.lf')) || haystack.includes('unspecified')) {
        return undefined;
      }
      if (haystack.includes('copper_type_k_3_4') || haystack.includes('3/4"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('3/4"') && s.includes('copper'));
      }
      if (haystack.includes('copper_type_k_1') || haystack.includes('copper')) {
        return findCandidateBySpec(candidates, (s) => s.includes('1"') && s.includes('copper'));
      }
      if (haystack.includes('pex')) {
        return findCandidateBySpec(candidates, (s) => s.includes('pex-a'));
      }
      if (haystack.includes('hdpe') || haystack.includes('poly')) {
        return findCandidateBySpec(candidates, (s) => s.includes('hdpe'));
      }
      return undefined;

    case 'site.utility.sanitary':
      if (codes.some((c) => c.endsWith('.unspecified.lf')) || haystack.includes('unspecified')) {
        return undefined;
      }
      if (haystack.includes('abs')) {
        return findCandidateBySpec(candidates, (s) => s.includes('abs'));
      }
      if (haystack.includes('pvc_sdr35_6') || haystack.includes('6"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('6"') && s.includes('sdr-35'));
      }
      if (haystack.includes('pvc_sdr35_4') || haystack.includes('4"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('4"') && s.includes('sdr-35'));
      }
      return undefined;

    case 'site.utility.storm':
      if (codes.some((c) => c.endsWith('.unspecified.lf')) || haystack.includes('unspecified')) {
        return undefined;
      }
      if (haystack.includes('corrugated') || haystack.includes('hdpe')) {
        return findCandidateBySpec(candidates, (s) => s.includes('corrugated'));
      }
      if (haystack.includes('pvc_sdr35_6') || haystack.includes('6"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('6"') && s.includes('sdr-35'));
      }
      if (haystack.includes('pvc_sdr35_4') || haystack.includes('4"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('4"') && s.includes('sdr-35'));
      }
      return undefined;

    case 'site.utility.hydro':
      if (codes.some((c) => c.endsWith('.unspecified.lf')) || haystack.includes('unspecified')) {
        return undefined;
      }
      if (haystack.includes('teck90') || haystack.includes('direct-burial')) {
        return findCandidateBySpec(candidates, (s) => s.includes('teck90'));
      }
      if (haystack.includes('pvc_conduit_3') || haystack.includes('3"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('3"') && s.includes('conduit'));
      }
      if (haystack.includes('pvc_conduit_2') || haystack.includes('2"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('2"') && s.includes('conduit'));
      }
      return undefined;

    case 'site.utility.gas':
      if (codes.some((c) => c.endsWith('.unspecified.lf')) || haystack.includes('unspecified')) {
        return undefined;
      }
      if (haystack.includes('pe_gas_1_25') || haystack.includes('1-1/4"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('1-1/4"'));
      }
      if (haystack.includes('pe_gas_1') || haystack.includes('1"')) {
        return findCandidateBySpec(candidates, (s) => s.includes('1"') && !s.includes('1-1/4"'));
      }
      return undefined;

    default:
      return undefined;
  }
}
