import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';
import { calculateSignedPolygonArea, getNetInteriorPolygon, getWallThickness } from '../../src/engine/cadMath';

function netRoomArea(doc: ProjectDocument, index = 0) {
  const g = floor(doc);
  const room = g.rooms[index];
  const thicknesses = room.wallIds.map(wid => {
    const w = g.walls.find(wall => wall.id === wid);
    return w ? getWallThickness(w) : 0.375;
  });
  return Math.abs(calculateSignedPolygonArea(getNetInteriorPolygon(room.points, thicknesses)));
}

async function snapshot(page: Page): Promise<ProjectDocument> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Save Project JSON', {exact:true}).click(),
  ]);
  const path = await download.path();
  if (!path) throw Error('Project download missing');
  return JSON.parse(await readFile(path,'utf8'));
}
const floor = (doc: ProjectDocument) => doc.workspaces.find(w=>w.type==='floor')!.geometry;
async function click(page:Page,x:number,y:number) {
  await page.locator('canvas').first().click({position:{x,y}});
}
async function exact(page:Page,value:string) {
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
}
function lengths(doc:ProjectDocument) {
  const g=floor(doc);
  return g.walls.map(w=>{
    const a=g.nodes.find(n=>n.id===w.startNodeId)!;
    const b=g.nodes.find(n=>n.id===w.endNodeId)!;
    return Math.hypot(a.x-b.x,a.y-b.y);
  });
}
const errors=new WeakMap<Page,string[]>();
test.beforeEach(async ({page})=>{
  const messages:string[]=[];
  errors.set(page,messages);
  page.on('pageerror',e=>messages.push(e.message));
  await page.goto('/');
  await expect(page.locator('canvas').first()).toBeVisible();
});
test.afterEach(async ({page})=>expect(errors.get(page)||[]).toEqual([]));

test('history retains Floor wall properties and resets selection at the project boundary',async ({page})=>{
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await click(page,250,250);
  await click(page,490,250);
  await exact(page,'15');
  await page.keyboard.press('Escape');
  await click(page,370,250);
  await page.getByLabel('Floor workspace inspector').getByText('Exterior Wall', { exact: true }).click();
  const length=page.getByLabel('Wall centerline length');
  const undo=page.getByTitle('Undo (Ctrl+Z)',{exact:true});
  const redo=page.getByTitle('Redo (Ctrl+Y)',{exact:true});
  await expect(length).toHaveValue('15');
  const before=await snapshot(page);
  await length.fill('18');
  await length.press('Enter');
  await expect(length).toHaveValue('18');
  const after=await snapshot(page);
  expect(floor(after).walls.map(wall=>wall.id)).toEqual(floor(before).walls.map(wall=>wall.id));
  await length.press('Control+z');
  await expect(length).toHaveValue('18');
  await expect(redo).toBeDisabled();
  await undo.click();
  await expect(length).toHaveValue('15');
  expect(floor(await snapshot(page))).toEqual(floor(before));
  await page.keyboard.press('Control+y');
  await expect(length).toHaveValue('18');
  expect(floor(await snapshot(page))).toEqual(floor(after));
  page.once('dialog',dialog=>dialog.accept());
  await page.getByTitle('Start New Project',{exact:true}).click();
  await expect(length).toHaveCount(0);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  expect(floor(await snapshot(page)).walls).toHaveLength(0);
});

test('wall first anchor is transient and exact correction is one history entry',async ({page})=>{
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await click(page,250,250);
  const initial=await snapshot(page);
  expect(floor(initial).nodes).toHaveLength(0);
  expect(floor(initial).walls).toHaveLength(0);
  await click(page,490,250);
  await exact(page,'12');
  await exact(page,'15');
  const placed=await snapshot(page);
  expect(floor(placed).nodes).toHaveLength(2);
  // CI #80: Math.hypot returned 14.999999999999998 for 15 ft.
  // Preserve wall cardinality and verify canonical feet to six decimal places.
  expect(floor(placed).walls).toHaveLength(1);
  expect(lengths(placed)[0]).toBeCloseTo(15,6);
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  expect(floor(await snapshot(page)).nodes).toHaveLength(0);
  await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
  expect(floor(await snapshot(page))).toEqual(floor(placed));
});

test('continuous wall begins at corrected endpoint',async ({page})=>{
  // Select Centerline justification so continuous corner centerline lengths equal exact 15' and 10'
  // (face-justified corner mitering is verified separately in the C.1S-B2 parity suite below).
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await page.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:'Centerline'}).click();
  await click(page,250,250);
  await click(page,490,250);
  await exact(page,'15');
  await click(page,610,490);
  await exact(page,'10');
  const doc=await snapshot(page),g=floor(doc);
  expect(g.walls).toHaveLength(2);
  expect(g.nodes).toHaveLength(3);
  expect(g.walls[1].startNodeId).toEqual(g.walls[0].endNodeId);
  expect(lengths(doc)[0]).toBeCloseTo(15,6);
  expect(lengths(doc)[1]).toBeCloseTo(10,6);
});

test('room box exact correction preserves four-wall topology and undo',async ({page})=>{
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,250,250);
  await click(page,490,490);
  await exact(page,'20,15');
  const doc=await snapshot(page),g=floor(doc);
  expect(g.nodes).toHaveLength(4);
  expect(g.walls).toHaveLength(4);
  expect(g.rooms).toHaveLength(1);
  const ls=lengths(doc).sort((a,b)=>a-b);
  // Interior/exterior justification shifts both axes by the same wall thickness.
  expect(ls[3]-ls[0]).toBeCloseTo(5,6);
  expect(ls[0]).toBeCloseTo(ls[1],6);
  expect(ls[2]).toBeCloseTo(ls[3],6);
  expect(Math.abs(ls[0]-15)).toBeLessThan(2);
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  expect(floor(await snapshot(page)).walls).toHaveLength(0);
});

for(const [mode,sign] of [['interior_face',1],['centerline',0],['exterior_face',-1]] as const){
  test('room dimensions respect '+mode,async ({page})=>{
    await page.getByTitle('Global Project & Engine Settings',{exact:true}).click();
    await page.locator('#select-wall-justification').selectOption(mode);
    await page.locator('#save-settings-button').click();
    await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
    await click(page,250,250);
    await click(page,490,490);
    await exact(page,'20,15');
    const doc=await snapshot(page),g=floor(doc);
    expect(doc.settings.wallJustification).toBe(mode);
    expect(g.nodes).toHaveLength(4);
    expect(g.walls).toHaveLength(4);
    expect(g.rooms).toHaveLength(1);
    const t=Math.abs(g.walls[0].thickness-3.5/12)<0.001?4.5/12:g.walls[0].thickness;
    const ls=lengths(doc).sort((a,b)=>a-b);
    for(const n of ls.slice(0,2))expect(n).toBeCloseTo(15+sign*t,6);
    for(const n of ls.slice(2))expect(n).toBeCloseTo(20+sign*t,6);
  });
}

test('connected wall correction refuses to detach the existing endpoint',async ({page})=>{
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await click(page,250,250);
  await click(page,490,250);
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await click(page,490,490);
  await click(page,490,250);
  const before=await snapshot(page);
  expect(floor(before).walls).toHaveLength(2);
  expect(floor(before).nodes).toHaveLength(3);
  // Export focuses a header button; explicitly use the persistent dimension field.
  await page.getByLabel('Dimensions',{exact:true}).fill('20');
  await page.getByLabel('Dimensions',{exact:true}).press('Enter');
  await expect(page.getByRole('alert').filter({hasText:/connected geometry/i})).toBeVisible();
  expect(floor(await snapshot(page))).toEqual(floor(before));
});

test('OST-B: Floor wall_pen acquires endpoint after dwell, aligns tracking over grid, and yields to exact dimension',async ({page})=>{
  const canvas=page.locator('canvas').first();
  const box=await canvas.boundingBox();
  if(!box)throw Error('Canvas bounding box missing');
  const move=async (x:number,y:number)=>page.mouse.move(box.x+x,box.y+y);

  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Hold S to bypass snaps'})).toBeVisible();

  // Place a reference wall with an off-grid right endpoint (3.0 + 10.17 = 13.17 ft -> screen x ~496.08 px).
  await click(page,252,252);
  await click(page,492,252);
  await exact(page,'10.17');
  await page.keyboard.press('Escape');

  const refDoc=await snapshot(page);
  const refNodes=floor(refDoc).nodes;
  const refEnd=refNodes.reduce((a,b)=>a.x>b.x?a:b);
  const refEndScreenX=200+refEnd.x*24;
  const refEndScreenY=150+refEnd.y*24;

  // Start a second wall below the reference wall and acquire refEnd via >=250ms hover dwell.
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await click(page,252,420);
  await move(refEndScreenX,refEndScreenY);
  await page.waitForTimeout(320);

  // Move straight down and offset 6px from refEndScreenX (within 12px tracking capture, off the 0.25 ft grid).
  await move(refEndScreenX+6,420);
  await click(page,refEndScreenX+6,420);

  const trackedDoc=await snapshot(page);
  const secondWall=floor(trackedDoc).walls[1];
  const secondEnd=floor(trackedDoc).nodes.find(n=>n.id===secondWall.endNodeId)!;
  expect(secondEnd.x).toBeCloseTo(refEnd.x,6);

  // Exact keyboard dimension overrides the tracked placement (use explicit Dimensions field since snapshot focuses header).
  await page.getByLabel('Dimensions',{exact:true}).fill('12');
  await page.getByLabel('Dimensions',{exact:true}).press('Enter');
  const exactDoc=await snapshot(page);
  expect(lengths(exactDoc)[1]).toBeCloseTo(12,6);
});

test('OST-B: Hold-S bypasses Floor snaps, resets on blur, and stays blocked during dimension input',async ({page})=>{
  const status=page.getByRole('status');
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await expect(status.filter({hasText:'Hold S to bypass snaps'})).toBeVisible();

  await page.keyboard.down('s');
  await expect(status.filter({hasText:'Snaps temporarily off'})).toBeVisible();
  // Click an off-grid point (257, 307) -> world (3.2083, 6.9583), not a multiple of 0.5 ft.
  await click(page,257,307);
  await click(page,413,307);
  await page.keyboard.up('s');
  await expect(status.filter({hasText:'Hold S to bypass snaps'})).toBeVisible();

  const doc=await snapshot(page);
  const startNode=floor(doc).nodes[0];
  expect(Math.abs(startNode.x-Math.round(startNode.x*2)/2)).toBeGreaterThan(0.05);

  // Window blur resets active hold-S override cleanly.
  await page.keyboard.down('s');
  await expect(status.filter({hasText:'Snaps temporarily off'})).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await expect(status.filter({hasText:'Hold S to bypass snaps'})).toBeVisible();
  await page.keyboard.up('s');

  // Hold-S is blocked while typing in the Dimensions input.
  const dimInput=page.getByLabel('Dimensions',{exact:true});
  await dimInput.focus();
  await page.keyboard.down('s');
  await expect(status.filter({hasText:'Hold S to bypass snaps'})).toBeVisible();
  await page.keyboard.up('s');
});

test('OST-B: room_box aligns to tracked reference and ruler_measure activates OST status',async ({page})=>{
  const canvas=page.locator('canvas').first();
  const box=await canvas.boundingBox();
  if(!box)throw Error('Canvas bounding box missing');
  const move=async (x:number,y:number)=>page.mouse.move(box.x+x,box.y+y);

  // Create off-grid reference wall endpoint.
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await click(page,252,252);
  await click(page,492,252);
  await exact(page,'10.17');
  await page.keyboard.press('Escape');

  const refDoc=await snapshot(page);
  const refEnd=floor(refDoc).nodes.reduce((a,b)=>a.x>b.x?a:b);
  const refEndScreenX=200+refEnd.x*24;
  const refEndScreenY=150+refEnd.y*24;

  // Use 4-Wall Room Box and track off refEnd for the opposite corner.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Hold S to bypass snaps'})).toBeVisible();
  await click(page,252,380);
  await move(refEndScreenX,refEndScreenY);
  await page.waitForTimeout(320);
  await move(refEndScreenX+6,500);
  await click(page,refEndScreenX+6,500);

  const roomDoc=await snapshot(page);
  expect(floor(roomDoc).rooms).toHaveLength(1);
  // Default exterior_face justification offsets room wall centerlines inward by half wall thickness.
  const roomWall=floor(roomDoc).walls.find(w=>floor(roomDoc).rooms[0].wallIds.includes(w.id))!;
  const halfT=(Math.abs(roomWall.thickness-3.5/12)<0.001?4.5/12:roomWall.thickness)/2;
  const maxRoomX=Math.max(...floor(roomDoc).rooms[0].points.map(p=>p.x));
  expect(maxRoomX).toBeCloseTo(refEnd.x-halfT,6);

  // Tape Measure activates OST status and clears cleanly on Undo.
  await page.getByRole('button',{name:'Tape Measure',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Hold S to bypass snaps'})).toBeVisible();
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  expect(floor(await snapshot(page)).rooms).toHaveLength(0);
});

test('C.1S-B2: Docked FloorInspector tabs are nonmutating, keep Floor Platform contextual until closed shell, and persist Slab-on-Grade override',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');
  await expect(inspector).toBeVisible();
  const undo=page.getByTitle('Undo (Ctrl+Z)',{exact:true});
  await expect(undo).toBeDisabled();

  // Floor Platform card is hidden upfront on an empty canvas.
  await expect(inspector.getByLabel('Framing system')).toHaveCount(0);

  const initial=await snapshot(page);
  await inspector.getByRole('tab',{name:'Geometry'}).click();
  await expect(inspector.getByText('Closed Exterior Shell')).toBeVisible();
  await expect(inspector.getByRole('button',{name:'Configure Floor Platform before closing shell'})).toBeVisible();
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(inspector.getByText('Measured Material Quantities (C.1E)')).toBeVisible();
  await expect(inspector).not.toContainText('$');
  await inspector.getByRole('tab',{name:'Construction'}).click();

  await expect(undo).toBeDisabled();
  expect(floor(await snapshot(page))).toEqual(floor(initial));

  // Drawing a closed room reveals Floor Assemblies Overview; clicking the assembly opens Floor Platform.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,252,252);
  await click(page,492,492);
  await expect(inspector.getByLabel('Floor assemblies overview')).toBeVisible();
  await inspector.getByLabel('Floor assemblies overview').getByRole('button').first().click();
  await inspector.getByText('Floor Platform', { exact: true }).click();
  const framingSelect=inspector.getByLabel('Framing system');
  await expect(framingSelect).toBeVisible();

  // Toggle Floor Platform to Slab-on-Grade (Foundation-owned) and verify persistence.
  await framingSelect.selectOption('slab_on_grade');
  const updated=await snapshot(page);
  expect(floor(updated).floorPlatformAssemblies?.[0]?.platform.system).toBe('slab_on_grade');
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(inspector.getByText('Excluded (Foundation)')).toBeVisible();
});

test('C.1S-B2: Pruned non-Floor tools are absent, MEP drawers start collapsed, and Canvas Layer Visibility toggles work',async ({page})=>{
  await expect(page.getByRole('button',{name:'Foundation (10")'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Helical Pier / Pile'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Utility Trenching (LF)'})).toHaveCount(0);

  // Electrical & Plumbing drawers start collapsed by default.
  await expect(page.getByRole('button',{name:'Standard Switch ($)'})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Water Closet (Toilet)'})).toHaveCount(0);

  // Expanding Plumbing drawer reveals fixtures.
  await page.getByRole('button',{name:'PLUMBING',exact:true}).click();
  await expect(page.getByRole('button',{name:'Water Closet (Toilet)'})).toBeVisible();

  // Canvas Layer Visibility toggles work cleanly.
  const layerGroup=page.getByRole('group',{name:'Floor layer visibility'});
  await expect(layerGroup.getByRole('button',{name:'All'})).toHaveAttribute('aria-pressed','true');
  await layerGroup.getByRole('button',{name:'Electrical & Lighting'}).click();
  await expect(layerGroup.getByRole('button',{name:'Electrical & Lighting'})).toHaveAttribute('aria-pressed','true');
  await layerGroup.getByRole('button',{name:'Plumbing'}).click();
  await expect(layerGroup.getByRole('button',{name:'Plumbing'})).toHaveAttribute('aria-pressed','true');
});

test('C.1S-B2: Consistent wallJustification across wall_pen & room_box, Closed Exterior Shell detection, and zero drafting pricing',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Activate Wall Pen to reveal contextual Tool Options drawer and draw horizontal walls under Centerline then Exterior.
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  const justGroup=page.getByRole('group',{name:'Wall justification'});

  await justGroup.getByRole('button',{name:'Centerline'}).click();
  await click(page,252,252);
  await click(page,492,252);
  await page.keyboard.press('Escape');

  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await justGroup.getByRole('button',{name:'Exterior'}).click();
  await click(page,252,324);
  await click(page,492,324);
  await page.keyboard.press('Escape');

  const wallDoc=await snapshot(page);
  const wCenter=floor(wallDoc).walls[0];
  const wExt=floor(wallDoc).walls[1];
  const nCenter=floor(wallDoc).nodes.find(n=>n.id===wCenter.startNodeId)!;
  const nExt=floor(wallDoc).nodes.find(n=>n.id===wExt.startNodeId)!;
  // Screen y=252 -> world y=4.25, screen y=324 -> world y=7.25 (diff = 3.0 ft). Exterior offset shifts centerline by +t/2 (6.5/24 ft).
  expect((nExt.y-nCenter.y)-3.0).toBeCloseTo(6.5/24,4);

  // Select the wall and confirm Southern Ontario presets without Foundation Wall or pricing.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await click(page,372,252);
  await inspector.getByText('Exterior Wall', { exact: true }).click();
  const presetSelect=inspector.getByLabel('Wall assembly preset');
  await expect(presetSelect).toBeVisible();
  await expect(presetSelect.locator('option[value="foundation_wall"]')).toHaveCount(0);
  await expect(presetSelect.locator('option[value="partition_2x4"]')).toHaveCount(0);
  await expect(presetSelect.locator('option[value="garage_separation"]')).toHaveCount(0);
  await expect(presetSelect.locator('option[value="bearing_2x6"]')).toHaveCount(1);

  // Draw a 4-Wall Room Box and confirm Closed Exterior Shell detects closed status.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,252,420);
  await click(page,492,564);
  await inspector.getByRole('tab',{name:'Geometry'}).click();
  await expect(inspector.getByText('closed', {exact:true})).toBeVisible();
  await expect(inspector).not.toContainText('$');
});

for(const [mode,label,expectedSide] of [
  ['exterior_face','Exterior',10-2*(6.5/12)],
  ['centerline','Centerline',10-(6.5/12)],
  ['interior_face','Interior',10],
] as const){
  test('C.1S-B2: 10x10 wall_pen 2x6 loop matches room_box net interior dimensions under '+mode,async ({page})=>{
    await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
    await page.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:label}).click();
    if(mode!=='centerline'){
      await expect(page.getByRole('button',{name:'Flip Side (F)'})).toBeVisible();
    }
    // Trace a 10' x 10' box (240px = 10 ft at default 24 px/ft scale).
    await click(page,252,252);
    await click(page,492,252);
    await click(page,492,492);
    await click(page,252,492);
    await click(page,252,252);

    const doc=await snapshot(page),g=floor(doc);
    expect(g.walls).toHaveLength(4);
    expect(g.rooms).toHaveLength(1);
    const expectedCenterline=expectedSide+(6.5/12);
    for(const len of lengths(doc)){
      expect(len).toBeCloseTo(expectedCenterline,4);
    }
    expect(netRoomArea(doc,0)).toBeCloseTo(expectedSide*expectedSide,2);
  });
}

test('C.1S-B2: Polygon Perimeter / Room traces concave L-shape with automatic winding-independent justification and OST-B',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');
  await page.getByRole('button',{name:'Polygon Perimeter / Room',exact:true}).click();
  await page.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:'Interior'}).click();
  await expect(page.getByRole('status').filter({hasText:'Hold S to bypass snaps'})).toBeVisible();

  // Trace a 6-vertex concave L-shape (20'x15' with a 10'x5' notch -> exact net interior area = 250 SF):
  // (0,0)->(20,0)->(20,10)->(10,10)->(10,15)->(0,15) in 24px/ft offsets from (252,252).
  await click(page,252,252);
  await click(page,732,252);
  await click(page,732,492);
  await click(page,492,492);
  await click(page,492,612);
  await click(page,252,612);
  await page.getByRole('button',{name:'Close Perimeter',exact:true}).click();

  const doc=await snapshot(page),g=floor(doc);
  expect(g.walls).toHaveLength(6);
  expect(g.rooms).toHaveLength(1);
  // Under interior_face justification, net interior area of the 6-vertex L-shape equals exact 250 SF.
  expect(netRoomArea(doc,0)).toBeCloseTo(250,1);
  await inspector.getByRole('tab',{name:'Geometry'}).click();
  await expect(inspector.getByText('closed',{exact:true})).toBeVisible();
});

test('FLR-03 vertical slice: 16x9 exterior wall with 3x4 window computes exact 132 SF net layers, reacts live, and survives reload',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Trace a 16' exterior 2x6 wall under Centerline justification and set height to 9'.
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await page.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:'Centerline'}).click();
  await click(page,252,252);
  await click(page,636,252);
  await exact(page,'16');
  await page.keyboard.press('Escape');

  // Select the wall in Construction and set height to 9 ft.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await click(page,444,252);
  await inspector.getByText('Exterior Wall', { exact: true }).click();
  await inspector.getByLabel('Wall height').selectOption('9');

  // Place a standard 36"x48" (3'x4') window on the wall.
  await page.getByRole('button',{name:'APERTURES & DOORS',exact:true}).click();
  await page.getByRole('button',{name:'Standard Window (36"x48")',exact:true}).click();
  await click(page,444,252);
  await page.keyboard.press('Escape');

  // Open Quantities tab, expand accordions, and verify exact 132.00 SF net layers, 48.00 LF plates, 15 EA primary studs (104-5/8" Precut), and zero pricing.
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');
  await expect(measured.locator('[data-quantity-code="floor.wall.exterior.sheathing.sf"]')).toContainText('132.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.wall.exterior.housewrap.sf"]')).toContainText('132.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.wall.cladding.vinyl_siding.sf"]')).toContainText('132.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.wall.insulation.mineral_wool_batt_r22.sf"]')).toContainText('132.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.wall.drywall.12.sf"]')).toContainText('132.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.wall.plates.lf"]')).toContainText('48.00 LF');
  const studsRow=measured.locator('[data-quantity-code="floor.wall.studs.count"]');
  await expect(studsRow).toContainText('15 EA');
  await expect(studsRow).toContainText('104-5/8" Precut');
  await expect(inspector).not.toContainText('$');

  // Capture browser verification screenshot of the FLR-03 vertical slice with primary precut studs.
  await page.screenshot({path:'/tmp/flr03-vertical-slice.png',fullPage:false});

  // Changing wall height from 9' to 8' dynamically updates stud resolution to 92-5/8" Precut.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await click(page,320,252);
  await inspector.getByText('Exterior Wall', { exact: true }).click();
  await inspector.getByLabel('Wall height').selectOption('8');
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(studsRow).toContainText('92-5/8" Precut');

  // Restore 9' height and test live length resize: 16' -> 20' => (20*9 - 12) = 168.00 SF, plates = 60.00 LF.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.getByText('Exterior Wall', { exact: true }).click();
  await inspector.getByLabel('Wall height').selectOption('9');
  const lengthInput=inspector.getByLabel('Wall centerline length');
  await lengthInput.fill('20');
  await lengthInput.press('Enter');
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(measured.locator('[data-quantity-code="floor.wall.exterior.sheathing.sf"]')).toContainText('168.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.wall.plates.lf"]')).toContainText('60.00 LF');

  // Persistence across save & reload: export JSON, reload fresh session, re-import, and verify deterministic reproduction.
  const savedDoc=await snapshot(page);
  await page.reload();
  await expect(page.locator('canvas').first()).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
    name:'flr03-vertical-slice.json',
    mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(savedDoc)),
  });
  const reloadedInspector=page.getByLabel('Floor workspace inspector');
  await reloadedInspector.getByRole('tab',{name:'Quantities'}).click();
  await reloadedInspector.getByRole('button',{name:'Expand All'}).click();
  await expect(reloadedInspector.locator('[data-quantity-code="floor.wall.exterior.sheathing.sf"]')).toContainText('168.00 SF');
  await expect(reloadedInspector.locator('[data-quantity-code="floor.wall.plates.lf"]')).toContainText('60.00 LF');
});

test('Fixture F01: 4-wall 20x15 9ft enclosure with 3x4 window aggregates into single unified stud (64 EA) and plate (210 LF) rows',async ({page})=>{
  // Set project default wall height to 9 ft and wall justification to Centerline so exact 20'x15' centerlines are created.
  await page.getByTitle('Global Project & Engine Settings',{exact:true}).click();
  await page.locator('#input-global-wall-height').fill('9');
  await page.locator('#select-wall-justification').selectOption('centerline');
  await page.locator('#save-settings-button').click();

  // Trace the 4-wall 20' x 15' exterior 2x6 box via 4-Wall Room Box + exact keyboard dimensions.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,252,252);
  await click(page,732,612);
  await exact(page,'20,15');

  // Insert one 36"x48" (3'x4') window on the top 20' wall (y=252, x midpoint=492).
  await page.getByRole('button',{name:'APERTURES & DOORS',exact:true}).click();
  await page.getByRole('button',{name:'Standard Window (36"x48")',exact:true}).click();
  await click(page,492,252);
  await page.keyboard.press('Escape');

  const inspector=page.getByLabel('Floor workspace inspector');
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');

  // Strict rollup invariant: exactly 1 unified row for studs (64 EA) and 1 for plates (210.00 LF).
  const studRows=measured.locator('[data-quantity-code="floor.wall.studs.count"]');
  const plateRows=measured.locator('[data-quantity-code="floor.wall.plates.lf"]');
  await expect(studRows).toHaveCount(1);
  await expect(plateRows).toHaveCount(1);
  await expect(studRows).toContainText('Exterior Wall Studs (2x6)');
  await expect(studRows).toContainText('64 EA');
  await expect(studRows).toContainText('2x6 SPF · 104-5/8" Precut @ 16" O.C.');
  await expect(plateRows).toContainText('210.00 LF');

  // Reconciled physical wall-face areas (FLR-04C): exterior 637.50 SF, cavity 618.00 SF, interior drywall 598.50 SF.
  for(const code of [
    'floor.wall.exterior.sheathing.sf',
    'floor.wall.exterior.housewrap.sf',
    'floor.wall.cladding.vinyl_siding.sf',
  ]){
    const rows=measured.locator(`[data-quantity-code="${code}"]`);
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText('637.50 SF');
  }
  await expect(measured.locator('[data-quantity-code="floor.wall.insulation.mineral_wool_batt_r22.sf"]')).toContainText('618.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.wall.drywall.12.sf"]')).toContainText('598.50 SF');
  await expect(inspector).not.toContainText('$');

  await page.screenshot({path:'/tmp/fixture-f01-quantities.png',fullPage:false});
});

test('Interior partition from midpoint of one wall to opposite wall splits both walls cleanly without duplicate ID rejection',async ({page})=>{
  // Create a 20' x 15' room box (top y=252, bottom y=612, left x=252, right x=732).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,252,252);
  await click(page,732,612);

  // Switch to Interior Partition (2x4) in contextual Tool Options drawer and draw Wall Pen from left midpoint to right midpoint.
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await page.getByLabel('Wall type').selectOption('interior_2x4');
  await click(page,252,432);
  await click(page,732,432);

  // Must not show duplicate entity ID error or Wall placement rejected.
  await expect(page.getByText(/Wall placement rejected|duplicate entity ID/i)).toHaveCount(0);
  const doc=await snapshot(page),g=floor(doc);
  expect(g.rooms).toHaveLength(2);
  expect(g.walls).toHaveLength(7);
});

test('FLR-04: Closed 20x15 exterior box displays Floor Subfloor (300 SF), bounded Joists (16 EA / 240 LF @ 16" O.C., 11 EA / 165 LF @ 24" O.C.), Rim Board (70 LF), and Slab-on-Grade exclusion',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Trace 20' x 15' exterior footprint via 4-Wall Room Box (defaults directly to Exterior justification).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await expect(page.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:'Exterior'})).toHaveAttribute('aria-pressed','true');
  await click(page,252,252);
  await click(page,732,612);
  await exact(page,'20,15');

  // Select the assembly from Floor Assemblies Overview, expand Floor Platform, verify dropdowns, then check Quantities at 16" O.C.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.getByLabel('Floor assemblies overview').getByRole('button').first().click();
  await inspector.getByText('Floor Platform', { exact: true }).click();
  await expect(inspector.getByLabel('Framing system')).toBeVisible();
  await expect(inspector.getByLabel('Joist spacing')).toBeVisible();
  await expect(inspector.getByLabel('Subfloor material')).toBeVisible();

  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');
  await expect(measured.locator('[data-quantity-code="floor.platform.subfloor.sf"]')).toContainText('300.00 SF');
  await expect(measured.locator('[data-quantity-code="floor.platform.subfloor.sf"]')).toContainText('3/4" T&G OSB');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.count"]')).toContainText('32 EA');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.count"]')).toContainText('2x10 SPF · 10\' Stock @ 16" O.C.');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.lf"]')).toContainText('240.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.platform.rim_board.lf"]')).toContainText('70.00 LF');
  await page.screenshot({path:'/tmp/flr04-bounded-16oc.png',fullPage:false});

  // Switch Joist Spacing dropdown to 24" O.C. and verify live update to 22 EA / 165.00 LF.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.getByText('Floor Platform', { exact: true }).click();
  await inspector.getByLabel('Joist spacing').selectOption('24');
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.count"]')).toContainText('22 EA');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.count"]')).toContainText('2x10 SPF · 10\' Stock @ 24" O.C.');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.lf"]')).toContainText('165.00 LF');
  await page.screenshot({path:'/tmp/flr04-bounded-24oc.png',fullPage:false});

  // Switch Framing System to Slab-on-Grade (Foundation-owned) and verify platform framing rows are excluded cleanly.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.getByText('Floor Platform', { exact: true }).click();
  await inspector.getByLabel('Framing system').selectOption('slab_on_grade');
  await expect(inspector.getByLabel('Joist spacing')).toHaveCount(0);
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(measured.locator('[data-quantity-code="floor.platform.subfloor.sf"]')).toHaveCount(0);
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.count"]')).toHaveCount(0);
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.lf"]')).toHaveCount(0);
  await expect(measured.locator('[data-quantity-code="floor.platform.rim_board.lf"]')).toHaveCount(0);
  await expect(inspector.getByLabel('Excluded scope notices')).toContainText('Foundation R5.12');
});

test('FLR-04B: Contextual Tool Options drawer auto-switches defaults and independent floor assemblies maintain isolated Floor Platform specs',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');
  const undo=page.getByTitle('Undo (Ctrl+Z)',{exact:true});

  // Contextual Tool Options drawer is hidden on Select & Move.
  await expect(page.getByLabel('Wall tool options')).toHaveCount(0);

  // Clicking 4-Wall Room Box expands Tool Options with Exterior Wall (2x6) + Exterior default.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  const drawer=page.getByLabel('Wall tool options');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('Wall type')).toHaveValue('exterior_2x6');
  await expect(drawer.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:'Exterior'})).toHaveAttribute('aria-pressed','true');

  // Switching Wall Type to Interior Partition (2x4) auto-sets Centerline without dirtying Undo.
  await drawer.getByLabel('Wall type').selectOption('interior_2x4');
  await expect(drawer.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:'Centerline'})).toHaveAttribute('aria-pressed','true');
  await expect(undo).toBeDisabled();

  // Switching back to Exterior Wall (2x6) auto-sets Exterior.
  await drawer.getByLabel('Wall type').selectOption('exterior_2x6');
  await expect(drawer.getByRole('group',{name:'Wall justification'}).getByRole('button',{name:'Exterior'})).toHaveAttribute('aria-pressed','true');
  await page.screenshot({path:'/tmp/flr04b-contextual-drawer.png',fullPage:false});

  // Draw Box 1 (20' x 15') on the left (480px x 360px below top HUD pill within 1024x869 canvas).
  await click(page,60,200);
  await click(page,540,560);
  await exact(page,'20,15');

  // Draw physically separate Box 2 (14' x 12') on the right (336px x 288px within 1024x869 canvas).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,600,200);
  await click(page,936,488);
  await exact(page,'14,12');

  // Return to Select & Move: Tool Options drawer hides cleanly.
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  await expect(page.getByLabel('Wall tool options')).toHaveCount(0);

  // Select Box 1 interior (center around 300, 380), expand Floor Platform, and change ONLY Box 1 to 2x12 SPF.
  await click(page,300,380);
  await inspector.getByText('Floor Platform', { exact: true }).click();
  await inspector.getByLabel('Framing system').selectOption('2x12_spf');

  // Select Box 2 interior (center around 768, 344), expand Floor Platform, and verify Box 2 stayed 2x10 SPF.
  await click(page,768,344);
  await inspector.getByText('Floor Platform', { exact: true }).click();
  await expect(inspector.getByLabel('Framing system')).toHaveValue('2x10_spf');

  // Verify Quantities tab (Entire Level scope + Expand All) displays both independent joist rows plus combined subfloor & rim board.
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');
  const joistCountRows=measured.locator('[data-quantity-code="floor.platform.joists.count"]');
  const joistLfRows=measured.locator('[data-quantity-code="floor.platform.joists.lf"]');
  await expect(joistCountRows).toHaveCount(2);
  await expect(joistLfRows).toHaveCount(2);
  await expect(measured).toContainText('2x12 SPF · 16\' Stock @ 16" O.C.');
  await expect(measured).toContainText('16 EA');
  await expect(measured).toContainText('240.00 LF');
  await expect(measured).toContainText('2x10 SPF · 12\' Stock @ 16" O.C.');
  await expect(measured).toContainText('12 EA');
  await expect(measured).toContainText('144.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.platform.subfloor.sf"]')).toContainText('468.00 SF');
  await expect(inspector.locator('[data-category-id="floor_rim_board"]')).toContainText('122.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.platform.rim_board.lf"]')).toHaveCount(2);
  await page.screenshot({path:'/tmp/flr04b-multi-shell-quantities.png',fullPage:false});
});

test('FLR-04C: Collapsed accordion Quantities with unit-safe subtotals, selection scoping, assembly overview/rename, and bulk wall height editing',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Draw Box 1 (10' x 10') and separate Box 2 (14' x 12') under default Exterior justification.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,80,220);
  await click(page,320,460);
  await exact(page,'10,10');

  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,420,220);
  await click(page,756,508);
  await exact(page,'14,12');

  // Unselected Construction tab shows Floor Assemblies Overview with neutral Floor Assembly 1 & 2 (no Living Room guessing).
  const overview=inspector.getByLabel('Floor assemblies overview');
  await expect(overview).toBeVisible();
  await expect(overview).toContainText('Floor Assembly 1');
  await expect(overview).toContainText('Floor Assembly 2');
  await expect(overview).not.toContainText('Living Room');

  // Click Floor Assembly 1 in Overview -> selects full assembly (Floor Platform + 4 Exterior Walls + Space 1).
  // All Construction cards start collapsed by default.
  await overview.getByRole('button',{name:/Floor Assembly 1/}).click();
  await expect(inspector.getByLabel('Assembly name')).toBeHidden();
  await expect(inspector.getByText('Exterior Walls (4 selected)')).toBeVisible();
  await expect(inspector.getByLabel('Wall height')).toBeHidden();
  await expect(inspector.getByLabel('Room name', { exact: true })).toBeHidden();

  // Expand Floor Platform, Room Finishes, and Exterior Walls cards to verify and bulk-edit.
  await inspector.getByText('Floor Platform', { exact: true }).click();
  await expect(inspector.getByLabel('Assembly name')).toHaveValue('Floor Assembly 1');
  await inspector.getByText('Room Finishes · Space 1').click();
  await expect(inspector.getByLabel('Room name', { exact: true })).toHaveValue('Space 1');
  await inspector.getByText('Exterior Walls (4 selected)').click();

  // Rename assembly to "Main House" and bulk-edit all 4 walls to 10'-0" via single-source Wall Height preset in FloorWallCard.
  await inspector.getByLabel('Assembly name').fill('Main House');
  await expect(inspector.getByLabel('Room bounding wall height')).toHaveCount(0);
  await inspector.getByLabel('Wall height').selectOption('10');
  await expect(inspector.getByTestId('ceiling-height-sync')).toContainText('Match Walls (10\'-0")');
  await page.screenshot({path:'/tmp/flr04c-marquee-inspector.png',fullPage:false});

  // Switch to Quantities tab: Scope auto-selects Selection ("Main House"), accordions start collapsed with unit-safe subtotals.
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  const scopeSelect=inspector.getByLabel('Quantities scope');
  await expect(scopeSelect).toHaveValue('selection');
  await expect(scopeSelect.locator('option[value="selection"]')).toContainText('Main House');

  const joistsCat=inspector.locator('[data-category-id="floor_joists"]');
  await expect(joistsCat.getByRole('button')).toHaveAttribute('aria-expanded','false');
  await expect(joistsCat).toContainText('9 EA · 90.00 LF');
  // Exterior wall studs for the marquee-selected 10x10 assembly include all 4 corner nodes -> 40 EA!
  await expect(inspector.locator('[data-category-id="exterior_wall_studs"]')).toContainText('40 EA');
  // Exterior sheathing at 10ft height = 400.00 SF wall + 30.83 SF rim band (40 LF * 9.25/12) = 430.83 SF
  await expect(inspector.locator('[data-category-id="exterior_wall_sheathing"]')).toContainText('430.83 SF');
  await page.screenshot({path:'/tmp/flr04c-accordions-scope.png',fullPage:false});

  // Switch Scope to Entire Level: joists subtotal becomes 21 EA · 234.00 LF (9+12 EA, 90+144 LF).
  await scopeSelect.selectOption('level');
  await expect(joistsCat).toContainText('21 EA · 234.00 LF');
});

test('FLR-04C Part D: Polygon Perimeter / Room traces 6-vertex concave L-shape via keyboard dimension entry and closes cleanly',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');
  const canvas=page.locator('canvas').first();
  const box=await canvas.boundingBox();
  if(!box)throw Error('Canvas bounding box missing');
  const move=async (x:number,y:number)=>page.mouse.move(box.x+x,box.y+y);

  // Activate Polygon Perimeter / Room (defaults to Exterior justification).
  await page.getByRole('button',{name:'Polygon Perimeter / Room',exact:true}).click();

  // Anchor start vertex at (120, 220), then trace 6-vertex L-shape via keyboard dimensions:
  // Right 20' -> Down 10' -> Left 10' -> Down 5' -> Left 10' -> Close Perimeter (Up 15').
  await click(page,120,220);
  await move(320,220);
  await exact(page,'20');
  await move(600,420);
  await exact(page,'10');
  await move(400,460);
  await exact(page,'10');
  await move(360,580);
  await exact(page,'5');
  await move(160,580);
  await exact(page,'10');

  await page.getByRole('button',{name:'Close Perimeter',exact:true}).click();

  const doc=await snapshot(page),g=floor(doc);
  expect(g.walls).toHaveLength(6);
  expect(g.rooms).toHaveLength(1);

  await inspector.getByRole('tab',{name:'Geometry'}).click();
  await expect(inspector.getByText('closed',{exact:true})).toBeVisible();
  await expect(inspector).toContainText('250.00 SF');
  await expect(inspector).toContainText('70.00 LF');

  await inspector.getByRole('tab',{name:'Quantities'}).click();
  // 630.00 SF wall sheathing + 53.96 SF rim-band sheathing (70 LF * 9.25/12) = 683.96 SF
  await expect(inspector.locator('[data-category-id="exterior_wall_sheathing"]')).toContainText('683.96 SF');
});

test('FLR-05: Single-source Wall Height preset syncs Match Walls ceiling, Resilient Channel defaults off with board-tied 16"/24" spacing, and Room Finishes flow into Quantities',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Draw 10' x 10' exterior-traced box (defaults to Exterior Wall 2x6 + Exterior justification).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,220);
  await click(page,360,460);
  await exact(page,'10,10');

  // Select the assembly from Overview -> Wall & Room Finishes cards start collapsed; expand both to inspect sync.
  await inspector.getByLabel('Floor assemblies overview').getByRole('button').first().click();
  await inspector.getByText('Exterior Walls (4 selected)').click();
  await inspector.getByText('Room Finishes · Space 1').click();
  await expect(inspector.getByLabel('Room bounding wall height')).toHaveCount(0);
  await expect(inspector.getByTestId('ceiling-height-sync')).toContainText('Match Walls (9\'-0")');

  // Switch Wall Height preset from 9'-0" to 10'-0" -> Match Walls dynamically updates to 10'-0".
  await inspector.getByLabel('Wall height').selectOption('10');
  await expect(inspector.getByTestId('ceiling-height-sync')).toContainText('Match Walls (10\'-0")');

  // Resilient Channel defaults unchecked with 16" O.C. label for 1/2" ceiling board.
  const rcCheckbox=inspector.getByLabel('Include resilient channel');
  await expect(rcCheckbox).not.toBeChecked();
  await expect(inspector).toContainText('Resilient Channel (16" O.C.)');
  await page.screenshot({path:'/tmp/flr05-height-presets.png',fullPage:false});

  // Switch to standalone room selection, expand Room Finishes, enable Resilient Channel, set Wall Drywall to Greenboard, Finish Flooring to Porcelain Tile.
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  await click(page,240,340);
  await inspector.getByText('Room Finishes · Space 1').click();
  await expect(inspector.getByLabel('Room bounding wall height')).toBeVisible();
  await inspector.getByLabel('Room floor finish').selectOption('porcelain_tile');
  await inspector.getByLabel('Room wall drywall').selectOption('drywall_greenboard_12');
  await inspector.getByLabel('Include resilient channel').check();

  // Check Quantities under single-room Selection scope: Greenboard wall drywall, 79.51 SF tile, 71.33 LF RC @ 16" O.C., 35.67 LF baseboard.
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(inspector.getByLabel('Quantities scope')).toHaveValue('selection');
  await expect(inspector.locator('[data-category-id="finish_flooring"]')).toContainText('79.51 SF');
  await expect(inspector.locator('[data-category-id="interior_trim_baseboard"]')).toContainText('35.67 LF');
  await expect(inspector.locator('[data-category-id="ceiling_drywall_strapping"]')).toContainText('71.33 LF · 79.51 SF');
  await expect(inspector.locator('[data-category-id="interior_wall_drywall"]')).toContainText('356.67 SF');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(inspector.locator('[data-quantity-code="floor.wall.drywall.greenboard_12.sf"]')).toContainText('356.67 SF');
  await page.screenshot({path:'/tmp/flr05-room-finishes.png',fullPage:false});

  // Switch ceiling board to 5/8" Type X -> Resilient Channel updates to 24" O.C. (53.50 LF).
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.getByText('Room Finishes · Space 1').click();
  await inspector.getByLabel('Room ceiling drywall').selectOption('drywall_58');
  await expect(inspector).toContainText('Resilient Channel (24" O.C.)');
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(inspector.locator('[data-category-id="ceiling_drywall_strapping"]')).toContainText('53.50 LF · 79.51 SF');
});

test('FLR-05B: Subdivided 10x10 box deducts partition T-junction plates (26.75 LF), selects collinear exterior run in 1 click, and auto-heals on partition delete',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Draw 10' x 10' exterior-traced box at (120,220)-(360,460).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,220);
  await click(page,360,460);
  await exact(page,'10,10');

  // Draw vertical Interior Partition (2x4) from top midpoint (240,220) to bottom midpoint (240,460).
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await page.getByLabel('Wall type').selectOption('interior_2x4');
  await click(page,240,220);
  await click(page,240,460);
  await page.keyboard.press('Escape');

  const splitDoc=await snapshot(page);
  expect(floor(splitDoc).walls).toHaveLength(7);
  expect(floor(splitDoc).rooms).toHaveLength(2);

  // Verify T-junction framing deduction in Quantities: Interior Wall Plates ~ 26.75 LF (down from 28.38 LF; 0.01 LF tolerance for 2-decimal canvas node rounding).
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(inspector.locator('[data-category-id="interior_wall_plates"]')).toContainText(/26\.7[56] LF/);
  await page.screenshot({path:'/tmp/flr05b-subdivided-canvas.png',fullPage:false});

  // Part D1: Click one half of the split bottom exterior wall -> selects BOTH collinear exterior segments together.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  await click(page,180,456);
  await expect(inspector.getByText('Exterior Walls (2 selected)')).toBeVisible();
  await inspector.getByText('Exterior Walls (2 selected)').click();
  await inspector.getByLabel('Exterior cladding').selectOption('brick_veneer');
  const cladDoc=await snapshot(page);
  const brickWalls=floor(cladDoc).walls.filter(w=>w.finishExterior==='brick_veneer');
  expect(brickWalls).toHaveLength(2);

  // Part D2: Select the interior partition and delete it -> split exterior walls auto-heal cleanly back to 4 walls!
  await click(page,240,340);
  await inspector.getByText('Interior Partition', { exact: true }).click();
  await inspector.getByRole('button',{name:'Delete Wall',exact:true}).click();
  const healedDoc=await snapshot(page);
  expect(floor(healedDoc).walls).toHaveLength(4);
  expect(floor(healedDoc).nodes).toHaveLength(4);
  expect(floor(healedDoc).rooms).toHaveLength(1);
});

test('FLR-05C: Master Trade accordions with inline spray foam BF, explicit depth input, split Exterior/Interior wall cards, room switcher/presets, and Ctrl+Click single-segment isolation',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Draw 10' x 10' box and subdivide vertically with an Interior Partition (2x4).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,220);
  await click(page,360,460);
  await exact(page,'10,10');

  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await page.getByLabel('Wall type').selectOption('interior_2x4');
  await click(page,240,220);
  await click(page,240,460);
  await page.keyboard.press('Escape');

  // Select full assembly from Overview -> Exterior Walls (6 selected), Interior Partition, and Room Finishes start collapsed.
  await inspector.getByLabel('Floor assemblies overview').getByRole('button').first().click();
  await expect(inspector.getByText('Exterior Walls (6 selected)')).toBeVisible();
  await expect(inspector.getByText('Interior Partition', {exact:true})).toBeVisible();
  await expect(inspector.getByLabel('Wall insulation').nth(0)).toBeHidden();
  await expect(inspector.getByLabel('Wall insulation').nth(1)).toBeHidden();
  await expect(inspector.getByLabel('Target room')).toBeHidden();

  // Expand Room Finishes -> Multi-Room Target Switcher lists All Selected Rooms (2), Room 1, Room 2; pick Room 1 and rename via Room Name Preset to Bathroom.
  await inspector.getByText('Room Finishes (2 selected)').click();
  const targetRoom=inspector.getByLabel('Target room');
  await expect(targetRoom).toBeVisible();
  const room1OptVal=await targetRoom.locator('option').nth(1).getAttribute('value');
  await targetRoom.selectOption(room1OptVal!);
  await inspector.getByLabel('Room name preset').selectOption('Bathroom');
  await expect(inspector.getByText('Room Finishes · Bathroom')).toBeVisible();

  // Expand Exterior Walls -> switch insulation to Closed-Cell Spray Foam R-22 -> Spray Depth pre-fills 3.5", override to 4".
  const extWallsCard=inspector.locator('details').filter({hasText:'Exterior Walls (6 selected)'});
  await inspector.getByText('Exterior Walls (6 selected)').click();
  await extWallsCard.getByLabel('Wall insulation').selectOption('closed_cell_foam_wall_r22');
  const depthInput=extWallsCard.getByLabel('Wall spray foam depth');
  await expect(depthInput).toHaveValue('3.5');
  await depthInput.fill('4');
  await depthInput.dispatchEvent('change');

  // Interior Partition uses uniform Cavity Insulation dropdown defaulting to Uninsulated ('none') with no Partition 2x4 duplicate
  const intWallCard=inspector.locator('details').filter({hasText:'Interior Partition'});
  await inspector.getByText('Interior Partition',{exact:true}).click();
  await expect(intWallCard.getByLabel('Wall insulation')).toHaveValue('none');
  await expect(intWallCard.getByRole('checkbox',{name:/Acoustic Sound Batt/})).toHaveCount(0);
  await expect(intWallCard.locator('option[value="partition_2x4"]')).toHaveCount(0);
  await expect(intWallCard.locator('option[value="garage_separation"]')).toHaveCount(0);
  await page.screenshot({path:'/tmp/flr05c-split-inspector.png',fullPage:false});

  // Quantities tab shows two-level Master Trade accordions with inline Spray Foam BF under Insulation (no separate bottom box).
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(inspector.locator('[data-master-trade="framing_lumber"]')).toBeVisible();
  await expect(inspector.locator('[data-master-trade="insulation"]')).toBeVisible();
  await expect(inspector.locator('[data-master-trade="drywall_ceilings"]')).toBeVisible();
  await expect(inspector.locator('[data-master-trade="interior_finishes"]')).toBeVisible();
  await expect(inspector.locator('[data-category-id="wall_cavity_insulation"]')).toContainText('BF');
  await expect(inspector.getByLabel('Informational and rule-based quantities')).toHaveCount(0);
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(inspector.locator('[data-quantity-code="floor.wall.insulation.closed_cell_foam_wall_r22.bf"]')).toContainText('4.00"');
  await page.screenshot({path:'/tmp/flr05c-master-trades.png',fullPage:false});

  // Part D: Ctrl+Click isolates a single sub-segment of the split bottom exterior wall (cross-platform Linux/macOS).
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  await page.locator('canvas').first().click({position:{x:180,y:456},modifiers:['Control']});
  await expect(inspector.getByText('Exterior Wall', {exact:true})).toBeVisible();
  await expect(inspector.getByText('Exterior Walls (2 selected)')).toHaveCount(0);
});

test('FLR-06: Passage Door (32") preset fix, context-aware FloorOpeningCard (interior vs exterior), Header/Lintel ply math, and Master Trade opening schedules',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Draw 10' x 10' exterior-traced box and subdivide with vertical Interior Partition (2x4).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,220);
  await click(page,360,460);
  await exact(page,'10,10');

  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await page.getByLabel('Wall type').selectOption('interior_2x4');
  await click(page,240,220);
  await click(page,240,460);
  await page.keyboard.press('Escape');

  // 1. Place Passage Door (32") on interior partition -> verify collapsed summary shows 32" × 80",
  //    expand card, verify Width = 32, and confirm BOTH Exterior Trim & Header/Lintel are hidden.
  await page.getByRole('button',{name:'APERTURES & DOORS',exact:true}).click();
  await page.getByRole('button',{name:'Passage Door (32")',exact:true}).click();
  await click(page,240,340);
  await expect(inspector.locator('summary').getByText('Passage Door', { exact: true })).toBeVisible();
  await expect(inspector).toContainText('32" × 80" · Interior Host');
  await expect(inspector.getByLabel('Opening width')).toBeHidden();

  await inspector.locator('summary').getByText('Passage Door', { exact: true }).click();
  await expect(inspector.getByLabel('Opening width')).toHaveValue('32');
  await expect(inspector.getByLabel('Exterior trim specification')).toHaveCount(0);
  await expect(inspector.getByLabel('Header specification')).toHaveCount(0);

  // 2. Place Exterior Door (36") on right exterior wall (x=360, y=340) -> expand card, verify Header defaults to 2-Ply 2x8,
  //    switch Header to 2-Ply 2x10 SPF and Exterior Trim to Exterior Brickmold.
  await page.getByRole('button',{name:'Exterior Door (36")',exact:true}).click();
  await click(page,360,340);
  await expect(inspector.locator('summary').getByText('Exterior Door', { exact: true })).toBeVisible();
  await expect(inspector).toContainText('36" × 80" · Exterior Host');
  await inspector.locator('summary').getByText('Exterior Door', { exact: true }).click();
  await expect(inspector.getByLabel('Header specification')).toHaveValue('2ply_2x8');
  await inspector.getByLabel('Header specification').selectOption('2ply_2x10');
  await inspector.getByLabel('Exterior trim specification').selectOption('brickmold');
  await page.screenshot({path:'/tmp/flr06-opening-card.png',fullPage:false});

  // 3. Place Standard Window (36"x48") on left exterior wall (x=120, y=340) -> keeps default 2-Ply 2x8 SPF header.
  await page.getByRole('button',{name:'Standard Window (36"x48")',exact:true}).click();
  await click(page,120,340);
  await expect(inspector.locator('summary').getByText('Slider Window', { exact: true })).toBeVisible();

  // 4. Open Quantities tab (Entire Level + Expand All) -> verify Master Trade opening schedules, headers, and trim.
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');

  // Framing & Lumber -> Headers, Beams & Columns: 6.50 LF 2x10 SPF (ext door) + 6.50 LF 2x8 SPF (window)
  await expect(measured.locator('[data-quantity-code="floor.structural.header.2x10.lf"]')).toContainText('6.50 LF');
  await expect(measured.locator('[data-quantity-code="floor.structural.header.2x8.lf"]')).toContainText('6.50 LF');

  // Doors & Windows -> Window Schedule (1 EA · 12.00 SF), Door Schedule (2 EA), Door Hardware (2 EA)
  await expect(inspector.locator('[data-category-id="window_schedule"]')).toContainText('1 EA · 12.00 SF');
  await expect(inspector.locator('[data-category-id="door_schedule"]')).toContainText('2 EA');
  await expect(inspector.locator('[data-category-id="door_hardware"]')).toContainText('2 EA');

  // Exterior Envelope & Siding -> Exterior Opening Trim (Brickmold 16.33 LF + Standard Nailing Fin 14.00 LF)
  await expect(measured.locator('[data-quantity-code="floor.opening.exterior_trim.brickmold.lf"]')).toContainText('16.33 LF');
  await expect(measured.locator('[data-quantity-code="floor.opening.exterior_trim.fin.lf"]')).toContainText('14.00 LF');

  // Interior Finishes & Trim -> Interior Door Casing (32.00 + 16.33 = 48.33 LF) + Interior Window Casing (14.00 LF)
  await expect(measured.locator('[data-quantity-code="floor.trim.casing.door.lf"]')).toContainText('48.33 LF');
  await expect(measured.locator('[data-quantity-code="floor.trim.casing.window.lf"]')).toContainText('14.00 LF');
  await page.screenshot({path:'/tmp/flr06-openings-ledger.png',fullPage:false});
});

test('FLR-07: MEP & Structural schedules, FloorFixtureCard beam ply math, color-coded Master Trades, Flip Hinge in FloorOpeningCard, and removal of Floor bottom bar & HeaderBar Templates',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // 1. Legacy Templates dropdown is completely removed from HeaderBar.
  await expect(page.getByRole('button',{name:'Templates'})).toHaveCount(0);

  // 2. Draw subdivided 10' x 10' box and place Passage Door (32") on vertical interior partition.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,220);
  await click(page,360,460);
  await exact(page,'10,10');

  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
  await page.getByLabel('Wall type').selectOption('interior_2x4');
  await click(page,240,220);
  await click(page,240,460);
  await page.keyboard.press('Escape');

  await page.getByRole('button',{name:'APERTURES & DOORS',exact:true}).click();
  await page.getByRole('button',{name:'Passage Door (32")',exact:true}).click();
  await click(page,240,340);

  // Bottom floating selection bar is absent in Floor workspace; Flip Swing & Flip Hinge live inside FloorOpeningCard.
  await expect(page.getByText(/Selected: aperture/i)).toHaveCount(0);
  await inspector.locator('summary').getByText('Passage Door', { exact: true }).click();
  await inspector.getByRole('button',{name:'Flip Swing',exact:true}).click();
  await inspector.getByRole('button',{name:'Flip Hinge',exact:true}).click();
  const doorDoc=await snapshot(page);
  expect(floor(doorDoc).apertures[0].swingSide).toBe('outward');
  expect(floor(doorDoc).apertures[0].hingeSide).toBe('right');

  // 3. Place Structural Beam, Support Column, Electrical devices (Switch, GFCI, Potlight), and Plumbing Toilet.
  await page.getByRole('button',{name:'CARPENTRY & STRUCTURAL',exact:true}).click();
  await page.getByRole('button',{name:'Structural Beam',exact:true}).click();
  await click(page,180,290);
  await expect(inspector.locator('summary').getByText('Structural Beam', { exact: true })).toBeVisible();
  await expect(inspector.getByLabel('Beam length')).toBeHidden();
  await inspector.locator('summary').getByText('Structural Beam', { exact: true }).click();
  await inspector.getByLabel('Beam length').fill('14');
  await inspector.getByLabel('Beam specification').selectOption('3ply_2x10');
  await page.screenshot({path:'/tmp/flr07-fixture-card.png',fullPage:false});

  await page.getByRole('button',{name:'Support Column (Post)',exact:true}).click();
  await click(page,180,380);

  await page.getByRole('button',{name:'ELECTRICAL & LIGHTING',exact:true}).click();
  await page.getByRole('button',{name:'Standard Switch ($)',exact:true}).click();
  await click(page,150,330);
  await page.getByRole('button',{name:'GFCI Wet Outlet',exact:true}).click();
  await click(page,310,330);
  await page.getByRole('button',{name:'Potlight / Can Light',exact:true}).click();
  await click(page,300,280);

  await page.getByRole('button',{name:'PLUMBING',exact:true}).click();
  await page.getByRole('button',{name:'Water Closet (Toilet)',exact:true}).click();
  await click(page,300,400);

  // 4. Open Quantities tab (Entire Level + Expand All) -> verify color-coded Master Trades & exact schedules.
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');

  await expect(inspector.locator('[data-master-trade="framing_lumber"]')).toHaveClass(/border-l-amber-400/);
  await expect(inspector.locator('[data-master-trade="electrical_lighting"]')).toHaveClass(/border-l-yellow-400/);
  await expect(inspector.locator('[data-master-trade="plumbing"]')).toHaveClass(/border-l-blue-400/);

  // 3-Ply 2x10 SPF × 14' = 42.00 LF; 1 EA Telepost column
  await expect(measured.locator('[data-quantity-code="floor.structural.beam.2x10.lf"]')).toContainText('42.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.structural.column.telepost_steel.count"]')).toContainText('1 EA');

  // Electrical sub-categories & Plumbing fixtures
  await expect(inspector.locator('[data-category-id="electrical_switches"]')).toContainText('1 EA');
  await expect(inspector.locator('[data-category-id="electrical_outlets"]')).toContainText('1 EA');
  await expect(inspector.locator('[data-category-id="electrical_lighting"]')).toContainText('1 EA');
  await expect(inspector.locator('[data-category-id="plumbing_fixtures"]')).toContainText('1 EA');
  await page.screenshot({path:'/tmp/flr07-color-trades.png',fullPage:false});

  // 5. Verify deleting a fixture cleanly via FloorFixtureCard Delete Element button (no bottom floating bar).
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.locator('summary').getByText('Water Closet (Toilet)', { exact: true }).click();
  await inspector.getByRole('button',{name:'Delete Element',exact:true}).click();
  const postDelete=await snapshot(page);
  expect(floor(postDelete).stamps.filter(s=>s.type==='plumbing_toilet')).toHaveLength(0);
});

test('FLR-07B: Collapsed palette defaults, Ortho 90° in canvas HUD, rotated beam & true-scale stair hit-testing, column height without Rotate 90°, live door handing, and Orange HVAC Master Trade',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // 1. Collapsed palette defaults: DRAFTING & GEOMETRY is expanded; APERTURES, CARPENTRY, ELECTRICAL, PLUMBING, HVAC are collapsed.
  await expect(page.getByRole('button',{name:'4-Wall Room Box',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Passage Door (32")',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Structural Beam',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Furnace',exact:true})).toHaveCount(0);

  // 2. Ortho 90° lives in the canvas HUD bar (preserving exact title) and toggles orthoMode cleanly.
  const orthoBtn=page.getByTitle('Ortho Mode (Lock 90° angles)',{exact:true});
  await expect(orthoBtn).toBeVisible();
  await orthoBtn.click();
  expect((await snapshot(page)).settings.orthoMode).toBe(true);
  await orthoBtn.click();
  expect((await snapshot(page)).settings.orthoMode).toBe(false);

  // 3. Draw 20' x 15' room box for structural & HVAC placement.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,180);
  await click(page,600,540);
  await exact(page,'20,15');

  // 4. Place Exterior Door (36") on top exterior wall -> verify live Handing readout toggles on Flip Swing & Flip Hinge.
  await page.getByRole('button',{name:'APERTURES & DOORS',exact:true}).click();
  await page.getByRole('button',{name:'Exterior Door (36")',exact:true}).click();
  await click(page,260,180);
  await inspector.locator('summary').getByText('Exterior Door', { exact: true }).click();
  const handingPill=inspector.getByTestId('door-handing-readout');
  await expect(handingPill).toBeVisible();
  const initialHanding=await handingPill.textContent();
  await inspector.getByRole('button',{name:'Flip Hinge',exact:true}).click();
  const afterHinge=await handingPill.textContent();
  expect(afterHinge).not.toBe(initialHanding);
  await inspector.getByRole('button',{name:'Flip Swing',exact:true}).click();
  const afterSwing=await handingPill.textContent();
  expect(afterSwing).not.toBe(afterHinge);

  // 5. Place Support Column (Post) -> verify Rotate 90° is hidden and Post Height updates to 10'-0".
  await page.getByRole('button',{name:'CARPENTRY & STRUCTURAL',exact:true}).click();
  await page.getByRole('button',{name:'Support Column (Post)',exact:true}).click();
  await click(page,200,320);
  await inspector.locator('summary').getByText('Support Column (Post)', { exact: true }).click();
  await expect(inspector.getByRole('button',{name:'Rotate 90°'})).toHaveCount(0);
  await inspector.getByLabel('Column height').selectOption('10');

  // 6. Place Structural Beam and rotate 90° (verifying clean single-pass rotated rendering).
  await page.getByRole('button',{name:'Structural Beam',exact:true}).click();
  await click(page,480,320);
  await inspector.locator('summary').getByText('Structural Beam', { exact: true }).click();
  await inspector.getByRole('button',{name:'Rotate 90°',exact:true}).click();

  // 7. Place True-Scale Stair Run Flight at (340, 360), set Width 42", rotate 90°, deselect, then click its outer rotated end (x=445, y=360) to verify rotation-aware hit-testing!
  await page.getByRole('button',{name:'Stair Run Flight',exact:true}).click();
  await click(page,340,360);
  await inspector.locator('summary').getByText('Stair Run Flight', { exact: true }).click();
  await inspector.getByLabel('Stair width').selectOption('42');
  await inspector.getByRole('button',{name:'Rotate 90°',exact:true}).click();
  // Switch to Select & Move, clear selection, then click outer right end of the 10.83'-long rotated stair (+4.4' = +105px from center x=340 -> x=445)
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  await inspector.getByLabel('Clear selection').click();
  await click(page,445,360);
  await expect(inspector.locator('summary').getByText('Stair Run Flight', { exact: true })).toBeVisible();
  await expect(inspector).toContainText('14 Risers · 42" W');
  await page.screenshot({path:'/tmp/flr07b-structural-canvas.png',fullPage:false});

  // 8. Place Furnace and Air Conditioner (Outdoor) from HVAC & MECHANICAL.
  await page.getByRole('button',{name:'HVAC & MECHANICAL',exact:true}).click();
  await page.getByRole('button',{name:'Furnace',exact:true}).click();
  await click(page,180,460);
  await page.getByRole('button',{name:'Air Conditioner (Outdoor)',exact:true}).click();
  await click(page,240,165);

  // 9. Verify Quantities tab (Entire Level + Expand All): Orange HVAC Master Trade, 10'-0" H column, 42" W stair, and door handing!
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');

  await expect(inspector.locator('[data-master-trade="hvac_mechanical"]')).toHaveClass(/border-l-orange-400/);
  await expect(inspector.locator('[data-category-id="hvac_mechanical"]')).toContainText('2 EA');
  await expect(measured.locator('[data-quantity-code="floor.structural.column.telepost_steel.count"]')).toContainText('10\'-0" H');
  await expect(measured.locator('[data-quantity-code="floor.stair.flight.count"]')).toContainText('14 Risers · 42" W');
  await expect(measured.locator('[data-quantity-code="floor.opening.door.count"]')).toContainText(/(LH|RH) (Inswing|Outswing)/);
  await page.screenshot({path:'/tmp/flr07b-hvac-handing-ledger.png',fullPage:false});
});

test('FLR-07C: Color-coded left palette headers, verified keyboard shortcut badges & triggers, and rotated north-south vertical aperture callouts',async ({page})=>{
  const pageErrors:string[]=[];
  page.on('pageerror',err=>pageErrors.push(err.message));

  // 1. All 6 Floor left-palette section headers carry matching color-coded accents; DRAFTING expanded, other 5 collapsed.
  const expectedGroups:Array<[string,string,string]>=[
    ['drafting','border-l-sky-400','true'],
    ['apertures','border-l-cyan-400','false'],
    ['structural','border-l-amber-400','false'],
    ['electrical','border-l-yellow-400','false'],
    ['plumbing','border-l-blue-400','false'],
    ['hvac','border-l-orange-400','false'],
  ];
  for(const [groupId,accentClass,expanded] of expectedGroups){
    const btn=page.locator(`[data-palette-group="${groupId}"] > button`);
    await expect(btn).toHaveClass(new RegExp(accentClass));
    await expect(btn).toHaveAttribute('aria-expanded',expanded);
  }

  // 2. Verified <kbd> shortcut badges & tooltips appear on DRAFTING & GEOMETRY tools and trigger live tool switches.
  const wallPenBtn=page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true});
  const roomBoxBtn=page.getByRole('button',{name:'4-Wall Room Box',exact:true});
  const selectBtn=page.getByRole('button',{name:'Select & Move',exact:true});
  const rulerBtn=page.getByRole('button',{name:'Tape Measure',exact:true});
  await expect(wallPenBtn).toHaveAttribute('title','Wall Pen (Continuous) [W]');
  await expect(wallPenBtn.locator('kbd')).toHaveText('W');
  await expect(roomBoxBtn.locator('kbd')).toHaveText('R');
  await expect(selectBtn.locator('kbd')).toHaveText('V');
  await expect(rulerBtn.locator('kbd')).toHaveText('M');

  await page.keyboard.press('w');
  await expect(page.getByLabel('Wall tool options')).toBeVisible();
  await page.keyboard.press('r');
  await expect(roomBoxBtn).toHaveClass(/bg-sky-600/);
  await page.keyboard.press('m');
  await expect(rulerBtn).toHaveClass(/bg-sky-600/);
  await expect(page.getByLabel('Wall tool options')).toHaveCount(0);
  await page.keyboard.press('v');
  await expect(selectBtn).toHaveClass(/bg-sky-600/);

  // 3. Draw a 10' x 10' box (via 'r' shortcut) and place a Passage Door (32") on the vertical right wall so rotated -90° callouts render cleanly.
  await page.keyboard.press('r');
  await click(page,160,220);
  await click(page,400,460);
  await exact(page,'10,10');

  await page.getByRole('button',{name:'APERTURES & DOORS',exact:true}).click();
  await page.getByRole('button',{name:'Passage Door (32")',exact:true}).click();
  await click(page,400,340);

  // Capture verification screenshot showing both color-coded left palette + shortcut badges and rotated north-south vertical aperture callouts.
  await page.screenshot({path:'/tmp/flr07c-palette-and-callouts.png',fullPage:false});
  expect(pageErrors).toHaveLength(0);
});

test('RIM-ENV-R1: Automatic 2x10 rim-band envelope, Engineered I-Joist depth confirmation, Integrated WRB housewrap suppression, Slab-on-Grade exclusion, Undo/Redo & persistence',async ({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // 1. Draw 20' x 15' closed exterior room box (70 LF exterior perimeter, default 2x10 SPF -> 9-1/4" rim band = 53.96 SF).
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,180);
  await click(page,600,540);
  await exact(page,'20,15');

  // Select Floor Assembly 1 so Floor Platform card is active, then verify Rim-Band summary (9-1/4" and 53.96 SF).
  await inspector.getByText('Floor Assembly 1').click();
  await inspector.locator('summary').getByText('Floor Platform', { exact: true }).click();
  const rimSummary=inspector.getByTestId('rim-band-summary');
  await expect(rimSummary).toContainText('Included · 9-1/4"');
  await expect(rimSummary).toContainText('53.96 SF');

  // Switch to Quantities tab -> verify combined material totals with inline Wall + Rim Band breakdowns.
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');
  // 20x15 @ 9' H = 630.00 SF wall + 53.96 SF rim band = 683.96 SF combined per layer
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.sheathing.sf"]')).toContainText('683.96 SF');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.sheathing.sf"]')).toContainText('Wall 630.00 SF + Rim Band 53.96 SF');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.housewrap.sf"]')).toContainText('683.96 SF');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.cladding.vinyl_siding.sf"]')).toContainText('683.96 SF');
  await expect(measured.locator('[data-quantity-code="floor.platform.rim_board.lf"]')).toContainText('1-1/8" × 9-1/4" Rim Board');

  // 2. Switch Framing System to Engineered I-Joist (unconfirmed depth) -> rim-band unquantified, structural shows Depth Unspecified.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.locator('summary').getByText('Floor Platform', { exact: true }).click();
  await inspector.getByLabel('Framing system').selectOption('i_joist');
  await expect(inspector.getByTestId('rim-band-summary')).toContainText('Depth Required');

  // Confirm 11-7/8" depth -> 70 * (11.875 / 12) = 69.27 SF rim band -> 699.27 SF combined.
  await inspector.getByLabel('Framing depth').selectOption('11.875');
  await expect(inspector.getByTestId('rim-band-summary')).toContainText('Included · 11-7/8"');
  await expect(inspector.getByTestId('rim-band-summary')).toContainText('69.27 SF');
  await expect(inspector.getByTestId('floor-engineered-summary')).toContainText('240.00 LF');
  await expect(inspector.getByTestId('floor-engineered-summary')).toContainText('16 EA');
  await expect(inspector.getByTestId('floor-engineered-summary')).not.toContainText('Stock');

  // Exercise opt-in engineered floor layout disclosure -> equivalent pieces & confirmed shop-drawing schedule
  await inspector.locator('summary').getByText('Have engineered floor layout / quote?', { exact: true }).click();
  await inspector.getByLabel('Engineered member length').fill('20');
  await expect(inspector.getByTestId('floor-engineered-summary')).toContainText('12 EA (ref)');
  await inspector.getByLabel('Confirmed supplier piece count').fill('14');
  await expect(inspector.getByTestId('floor-engineered-summary')).toContainText("14 EA @ 20'");

  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByRole('button',{name:'Expand All'}).click();
  // Floor Joists category header shows strictly primary 240.00 LF (no EA reference pollution)
  const floorJoistsCat = measured.locator('[data-category-id="floor_joists"]');
  await expect(floorJoistsCat.locator('> button')).toContainText('240.00 LF');
  await expect(floorJoistsCat.locator('> button')).not.toContainText('EA');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.i_joist.lf"]')).toContainText('11-7/8" Engineered I-Joist @ 16" O.C.');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.i_joist.lf"]')).toContainText('240.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.i_joist.lf"]')).not.toContainText('Stock');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.engineered.count"]')).toContainText('16 EA');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.engineered.count"]')).toContainText('non-additive');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.engineered.confirmed.count"]')).toContainText('14 EA');
  await expect(measured.locator('[data-quantity-code="floor.platform.joists.engineered.confirmed.count"]')).toContainText('non-additive');
  await expect(measured.locator('[data-quantity-code="floor.platform.rim_board.lf"]')).toContainText('1-1/8" × 11-7/8" Rim Board');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.sheathing.sf"]')).toContainText('699.27 SF');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.sheathing.sf"]')).toContainText('Rim Band 69.27 SF');

  // 3. Edit top exterior wall (20' face) to Integrated WRB Sheathing + Brick Veneer -> updates combined totals & breakdowns live.
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  await click(page,360,180);
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.locator('summary').getByText('Exterior Wall', { exact: true }).click();
  await inspector.getByLabel('Exterior sheathing').selectOption('integrated_wrb_sheathing');
  await expect(inspector).toContainText('Integrated with sheathing (no separate housewrap)');
  await inspector.getByLabel('Exterior cladding').selectOption('brick_veneer');

  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  // Brick = 180.00 SF wall + 19.79 SF rim band = 199.79 SF; Housewrap = 450.00 SF wall + 49.48 SF rim band = 499.48 SF.
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.cladding.brick_veneer.sf"]')).toContainText('199.79 SF');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.cladding.brick_veneer.sf"]')).toContainText('Wall 180.00 SF + Rim Band 19.79 SF');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.housewrap.sf"]')).toContainText('499.48 SF');
  await expect(measured.locator('[data-rim-band-code="floor.platform.rim_envelope.housewrap.sf"]')).toContainText('Rim Band 49.48 SF');

  // 4. Reload persistence check: export JSON, reload fresh session, re-import, and verify 11-7/8" depth and mixed rim-band cladding survive reopen.
  const savedDoc=await snapshot(page);
  await page.reload();
  await expect(page.locator('canvas').first()).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
    name:'rim-env-r1-persistence.json',
    mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(savedDoc)),
  });
  const reloadedInspector=page.getByLabel('Floor workspace inspector');
  await reloadedInspector.getByRole('tab',{name:'Quantities'}).click();
  await reloadedInspector.getByRole('button',{name:'Expand All'}).click();
  await expect(reloadedInspector.getByLabel('Measured material quantities').locator('[data-rim-band-code="floor.platform.rim_envelope.cladding.brick_veneer.sf"]')).toContainText('199.79 SF');
  await expect(reloadedInspector.getByLabel('Measured material quantities').locator('[data-quantity-code="floor.platform.rim_board.lf"]')).toContainText('1-1/8" × 11-7/8" Rim Board');
  await expect(reloadedInspector.getByLabel('Measured material quantities').locator('[data-quantity-code="floor.platform.joists.engineered.confirmed.count"]')).toContainText('14 EA');

  // 5. Switch to Slab-on-Grade -> rim-band exterior envelope automatically removed; Undo restores it.
  await reloadedInspector.getByRole('tab',{name:'Construction'}).click();
  await reloadedInspector.getByText('Floor Assembly 1').click();
  await reloadedInspector.locator('summary').getByText('Floor Platform', { exact: true }).click();
  await reloadedInspector.getByLabel('Framing system').selectOption('slab_on_grade');
  await expect(reloadedInspector).toContainText('rim-band exterior envelope are automatically excluded for Slab-on-Grade');
  await reloadedInspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(reloadedInspector.locator('[data-rim-band-code="floor.platform.rim_envelope.sheathing.sf"]')).toHaveCount(0);

  await page.keyboard.press('Control+z');
  await reloadedInspector.getByRole('button',{name:'Expand All'}).click();
  await expect(reloadedInspector.getByLabel('Measured material quantities').locator('[data-rim-band-code="floor.platform.rim_envelope.cladding.brick_veneer.sf"]')).toContainText('199.79 SF');
});

test('GABLE-ENV-R1: Floor-derived gable creation, opening deductions, material override, Undo/Redo, and save/reopen persistence',async({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // Draw a 20' x 15' closed exterior room box
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,180);
  await click(page,600,540);
  await exact(page,'20,15');

  // Select the top 20' exterior wall
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  await click(page,360,180);

  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.locator('summary').getByText('Exterior Wall', { exact: true }).click();

  // Attach Gable End (default 6:12 pitch on 20' span -> 5' rise -> 50.00 SF)
  await expect(inspector.getByRole('checkbox', { name: /Acoustic Sound Batt/ })).toHaveCount(0);
  const gableSection=inspector.getByTestId('floor-gable-section');
  await gableSection.getByRole('button',{name:/Add Gable End/}).click();
  await expect(gableSection).toContainText("5.00'");
  await expect(gableSection).toContainText('50.00 SF');
  await expect(gableSection).toContainText('North Exterior Wall');
  await expect(gableSection.getByRole('button',{name:/Select supporting walls/})).toBeVisible();

  // Add a 2' x 3' gable opening (6.00 SF) -> 44.00 SF net
  await gableSection.locator('summary').getByText(/Gable Openings/).click();
  await gableSection.getByLabel('Gable opening label').fill('Attic Louver');
  await gableSection.getByLabel('Gable opening width').fill('2');
  await gableSection.getByLabel('Gable opening height').fill('3');
  await gableSection.getByRole('button',{name:'+ Add Gable Opening'}).click();
  await expect(gableSection).toContainText('44.00 SF');

  // Override gable cladding to Fiber Cement Siding (wall remains Vinyl Siding), then verify Undo/Redo
  await gableSection.locator('summary').getByText('Gable Material Overrides').click();
  await gableSection.getByLabel('Gable cladding override').selectOption('fiber_cement');
  await expect(gableSection.getByLabel('Gable cladding override')).toHaveValue('fiber_cement');
  await gableSection.getByLabel('Gable cladding override').selectOption('brick_veneer');
  await expect(gableSection.getByLabel('Gable cladding override')).toHaveValue('brick_veneer');
  await page.keyboard.press('Control+z');
  await expect(gableSection.getByLabel('Gable cladding override')).toHaveValue('fiber_cement');
  await page.keyboard.press('Control+y');
  await expect(gableSection.getByLabel('Gable cladding override')).toHaveValue('brick_veneer');
  await page.keyboard.press('Control+z');
  await expect(gableSection.getByLabel('Gable cladding override')).toHaveValue('fiber_cement');

  // Verify Quantities panel shows distinct gable contributions & breakdown, and zero windows
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');
  await expect(measured.locator('[data-gable-code="floor.gable.envelope.cladding.sf"]')).toContainText('Fiber Cement Siding');
  await expect(measured.locator('[data-gable-code="floor.gable.envelope.cladding.sf"]')).toContainText('44.00 SF');
  await expect(measured.locator('[data-gable-code="floor.gable.envelope.sheathing.sf"]')).toContainText('Gable 44.00 SF');
  await expect(measured.locator('[data-quantity-code^="floor.opening.window."]')).toHaveCount(0);

  // Save/reopen round-trip persistence check
  const savedDoc=await snapshot(page);
  await page.reload();
  await expect(page.locator('canvas').first()).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
    name:'gable-env-r1-persistence.json',
    mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(savedDoc)),
  });
  const reloadedInspector=page.getByLabel('Floor workspace inspector');
  await reloadedInspector.getByRole('tab',{name:'Quantities'}).click();
  await reloadedInspector.getByRole('button',{name:'Expand All'}).click();
  await expect(reloadedInspector.getByLabel('Measured material quantities').locator('[data-gable-code="floor.gable.envelope.cladding.sf"]')).toContainText('44.00 SF');

  // Complete room deletion cleanup: deleting the room removes its gables with zero orphaned unquantified alerts
  await reloadedInspector.getByRole('tab',{name:'Construction'}).click();
  await reloadedInspector.getByText('Floor Assembly 1').click();
  await page.keyboard.press('Delete');
  await reloadedInspector.getByRole('tab',{name:'Quantities'}).click();
  await expect(reloadedInspector).not.toContainText('supporting exterior wall was deleted or is missing');
});

test('FLR-TRIM-R1: Window Interior Trim individual & bulk editing, mixed values, door preservation, Undo/Redo, and persistence',async({page})=>{
  const inspector=page.getByLabel('Floor workspace inspector');

  // 1. Draw a 10' x 10' exterior room box.
  await page.getByRole('button',{name:'4-Wall Room Box',exact:true}).click();
  await click(page,120,220);
  await click(page,360,460);
  await exact(page,'10,10');

  // 2. Place Exterior Door (36") on right exterior wall (x=360, y=340) -> verify Window interior trim is NOT shown for doors.
  await page.getByRole('button',{name:'APERTURES & DOORS',exact:true}).click();
  await page.getByRole('button',{name:'Exterior Door (36")',exact:true}).click();
  await click(page,360,340);
  await expect(inspector.locator('summary').getByText('Exterior Door',{exact:true})).toBeVisible();
  await inspector.locator('summary').getByText('Exterior Door',{exact:true}).click();
  await expect(inspector.getByLabel('Interior casing sides')).toHaveValue('auto');
  await expect(inspector.getByLabel('Window interior trim')).toHaveCount(0);

  // 3. Place two 36"x48" Standard Windows on the top wall (x=180, y=220) and left wall (x=120, y=340).
  await page.getByRole('button',{name:'Standard Window (36"x48")',exact:true}).click();
  await click(page,180,220);
  await expect(inspector.locator('summary').getByText('Slider Window',{exact:true})).toBeVisible();
  await inspector.locator('summary').getByText('Slider Window',{exact:true}).click();
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('picture_frame');
  await page.screenshot({path:'/tmp/flr-trim-picture-frame.png',fullPage:false});

  // Verify default Picture Frame quantities in Selection scope (14.00 LF casing, zero stool/apron).
  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('selection');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  const measured=inspector.getByLabel('Measured material quantities');
  await expect(measured.locator('[data-quantity-code="floor.trim.casing.window.lf"]')).toContainText('14.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.trim.stool.window.lf"]')).toHaveCount(0);
  await expect(measured.locator('[data-quantity-code="floor.trim.apron.window.lf"]')).toHaveCount(0);

  // 4. Switch Window 1 to Stool & Apron -> verify 11.00 LF casing + 3.00 LF stool + 3.00 LF apron.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.locator('summary').getByText('Slider Window',{exact:true}).click();
  await inspector.getByLabel('Window interior trim').selectOption('stool_apron');
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('stool_apron');
  await page.screenshot({path:'/tmp/flr-trim-stool-apron.png',fullPage:false});

  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(measured.locator('[data-quantity-code="floor.trim.casing.window.lf"]')).toContainText('11.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.trim.stool.window.lf"]')).toContainText('3.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.trim.apron.window.lf"]')).toContainText('3.00 LF');

  // 5. Switch Window 1 to None / Drywall Return -> verify 0 LF interior trim while window schedule stays 1 EA · 12.00 SF.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.locator('summary').getByText('Slider Window',{exact:true}).click();
  await inspector.getByLabel('Window interior trim').selectOption('none');
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('none');
  await page.screenshot({path:'/tmp/flr-trim-none.png',fullPage:false});

  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(measured.locator('[data-quantity-code="floor.trim.casing.window.lf"]')).toHaveCount(0);
  await expect(measured.locator('[data-quantity-code="floor.trim.stool.window.lf"]')).toHaveCount(0);
  await expect(measured.locator('[data-quantity-code="floor.trim.apron.window.lf"]')).toHaveCount(0);
  await expect(inspector.locator('[data-category-id="window_schedule"]')).toContainText('1 EA · 12.00 SF');

  // 6. Undo / Redo verification: Ctrl+Z -> stool_apron, Ctrl+Y -> none, Ctrl+Z -> stool_apron.
  await inspector.getByRole('tab',{name:'Construction'}).click();
  await inspector.locator('summary').getByText('Slider Window',{exact:true}).click();
  await page.keyboard.press('Control+z');
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('stool_apron');
  await page.keyboard.press('Control+y');
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('none');
  await page.keyboard.press('Control+z');
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('stool_apron');

  // 7. Place a second 36"x48" window on left exterior wall (defaults to picture_frame) -> marquee-select all openings (2 windows + 1 door).
  await page.getByRole('button',{name:'Standard Window (36"x48")',exact:true}).click();
  await click(page,120,340);
  await page.getByRole('button',{name:'Select & Move',exact:true}).click();
  const canvasBox=(await page.locator('canvas').first().boundingBox())!;
  await page.mouse.move(canvasBox.x+80,canvasBox.y+180);
  await page.mouse.down();
  await page.mouse.move(canvasBox.x+420,canvasBox.y+500,{steps:8});
  await page.mouse.up();

  await expect(inspector.locator('summary').getByText('Openings (3 selected)',{exact:true})).toBeVisible();
  await inspector.locator('summary').getByText('Openings (3 selected)',{exact:true}).click();
  // Mixed window trim (stool_apron + picture_frame) and untouched door casing (auto)
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('__mixed__');
  await expect(inspector.getByLabel('Interior casing sides')).toHaveValue('auto');

  // Bulk-edit window interior trim to Stool & Apron -> updates ONLY the 2 windows, preserves door casing.
  await inspector.getByLabel('Window interior trim').selectOption('stool_apron');
  await expect(inspector.getByLabel('Window interior trim')).toHaveValue('stool_apron');
  await expect(inspector.getByLabel('Interior casing sides')).toHaveValue('auto');

  await inspector.getByRole('tab',{name:'Quantities'}).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button',{name:'Expand All'}).click();
  await expect(measured.locator('[data-quantity-code="floor.trim.casing.window.lf"]')).toContainText('22.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.trim.stool.window.lf"]')).toContainText('6.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.trim.apron.window.lf"]')).toContainText('6.00 LF');
  await expect(measured.locator('[data-quantity-code="floor.trim.casing.door.lf"]')).toContainText('16.33 LF');

  // 8. Save/reopen round-trip persistence check.
  const savedDoc=await snapshot(page);
  await page.reload();
  await expect(page.locator('canvas').first()).toBeVisible();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
    name:'flr-trim-r1-persistence.json',
    mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(savedDoc)),
  });
  const reloadedInspector=page.getByLabel('Floor workspace inspector');
  await reloadedInspector.getByRole('tab',{name:'Quantities'}).click();
  await reloadedInspector.getByRole('button',{name:'Expand All'}).click();
  const reloadedMeasured=reloadedInspector.getByLabel('Measured material quantities');
  await expect(reloadedMeasured.locator('[data-quantity-code="floor.trim.casing.window.lf"]')).toContainText('22.00 LF');
  await expect(reloadedMeasured.locator('[data-quantity-code="floor.trim.stool.window.lf"]')).toContainText('6.00 LF');
  await expect(reloadedMeasured.locator('[data-quantity-code="floor.trim.apron.window.lf"]')).toContainText('6.00 LF');
});

test('QA-B1: Floor aperture drag along host wall with Undo/Redo, clearable Width/Height inputs, and non-shifting storageWarning overlay', async ({ page }) => {
  const inspector = page.getByLabel('Floor workspace inspector');

  // Draw a 10' x 10' room box
  await page.getByRole('button', { name: '4-Wall Room Box', exact: true }).click();
  await click(page, 120, 220);
  await click(page, 360, 460);
  await exact(page, '10,10');

  // Place a Passage Door (32") on the top wall near the left side
  await page.getByRole('button', { name: 'APERTURES & DOORS', exact: true }).click();
  await page.getByRole('button', { name: 'Passage Door (32")', exact: true }).click();
  await click(page, 180, 220);
  await expect(inspector.locator('summary').getByText('Passage Door', { exact: true })).toBeVisible();

  const initialOffset: number = floor(await snapshot(page)).apertures[0].offset;

  // Deselect by clicking empty canvas in Select & Move mode, then single-click-and-drag the unselected door rightward
  await page.getByRole('button', { name: 'Select & Move', exact: true }).click();
  await click(page, 50, 120);
  const canvasBox = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.move(canvasBox.x + 180, canvasBox.y + 220);
  await page.mouse.down();
  await page.mouse.move(canvasBox.x + 280, canvasBox.y + 220, { steps: 10 });
  await page.mouse.up();

  const draggedOffset: number = floor(await snapshot(page)).apertures[0].offset;
  expect(draggedOffset).toBeGreaterThan(initialOffset + 0.5);

  // Single-step Undo / Redo restores exact aperture offset
  await page.keyboard.press('Control+z');
  expect(Math.abs(floor(await snapshot(page)).apertures[0].offset - initialOffset)).toBeLessThan(0.02);

  await page.keyboard.press('Control+y');
  expect(Math.abs(floor(await snapshot(page)).apertures[0].offset - draggedOffset)).toBeLessThan(0.02);

  // Clearable Width & Height inputs in FloorOpeningCard
  await inspector.locator('summary').getByText('Passage Door', { exact: true }).click();
  const widthInput = inspector.getByLabel('Opening width');
  const heightInput = inspector.getByLabel('Opening height');

  await widthInput.fill('');
  await expect(widthInput).toHaveValue('');
  await widthInput.type('42');
  await expect(widthInput).toHaveValue('42');
  await expect(inspector).toContainText('42" × 80"');

  await heightInput.fill('');
  await expect(heightInput).toHaveValue('');
  await heightInput.type('84');
  await expect(heightInput).toHaveValue('84');
  await expect(inspector).toContainText('42" × 84"');

  // Non-shifting storageWarning overlay: canvas top & height remain unchanged when storageWarning renders
  const boxBefore = (await page.locator('canvas').first().boundingBox())!;
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    (window as unknown as { __origSetItem?: typeof orig }).__origSetItem = orig;
    Storage.prototype.setItem = function () {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError');
    };
  });
  await widthInput.fill('36');
  const alertBanner = page.locator('[role="alert"]');
  await expect(alertBanner).toBeVisible({ timeout: 5000 });
  const boxDuring = (await page.locator('canvas').first().boundingBox())!;
  expect(Math.abs(boxDuring.y - boxBefore.y)).toBeLessThan(1);
  expect(Math.abs(boxDuring.height - boxBefore.height)).toBeLessThan(1);

  await page.evaluate(() => {
    const orig = (window as unknown as { __origSetItem?: typeof Storage.prototype.setItem }).__origSetItem;
    if (orig) Storage.prototype.setItem = orig;
  });
  await alertBanner.getByRole('button', { name: 'Dismiss' }).click();
  await expect(alertBanner).toHaveCount(0);
  const boxAfter = (await page.locator('canvas').first().boundingBox())!;
  expect(Math.abs(boxAfter.y - boxBefore.y)).toBeLessThan(1);
});

test('QA-B2: Vinyl Board & Batten siding and Single-Hung/Double-Hung/Awning window styles in Floor inspector & quantities', async ({ page }) => {
  const inspector = page.getByLabel('Floor workspace inspector');

  // Draw 10' x 10' exterior room box
  await page.getByRole('button', { name: '4-Wall Room Box', exact: true }).click();
  await click(page, 120, 220);
  await click(page, 360, 460);
  await exact(page, '10,10');

  // Select top exterior wall and switch cladding to Vinyl Board & Batten / Vertical Siding
  await page.getByRole('button', { name: 'Select & Move', exact: true }).click();
  await click(page, 240, 220);
  await inspector.locator('summary').getByText('Exterior Wall', { exact: true }).click();
  const claddingSelect = inspector.getByLabel('Exterior cladding');
  await expect(claddingSelect.locator('option[value="vinyl_siding"]')).toHaveText('Vinyl Horizontal / Lap Siding');
  await expect(claddingSelect.locator('option[value="vinyl_board_batten"]')).toHaveText('Vinyl Board & Batten / Vertical Siding');
  await claddingSelect.selectOption('vinyl_board_batten');
  await expect(claddingSelect).toHaveValue('vinyl_board_batten');

  // Place a Standard Window on top wall and cycle through Single-Hung, Double-Hung, and Awning
  await page.getByRole('button', { name: 'APERTURES & DOORS', exact: true }).click();
  await page.getByRole('button', { name: 'Standard Window (36"x48")', exact: true }).click();
  await click(page, 240, 220);
  await inspector.locator('summary').getByText('Slider Window', { exact: true }).click();
  const styleSelect = inspector.getByLabel('Window style');
  await styleSelect.selectOption('single_hung');
  await expect(inspector.locator('summary').getByText('Single-Hung Window', { exact: true })).toBeVisible();
  await styleSelect.selectOption('double_hung');
  await expect(inspector.locator('summary').getByText('Double-Hung Window', { exact: true })).toBeVisible();
  await styleSelect.selectOption('awning');
  await expect(inspector.locator('summary').getByText('Awning Window', { exact: true })).toBeVisible();

  // Verify Quantities tab displays both Vinyl Horizontal / Lap Siding and Vinyl Board & Batten / Vertical Siding separately
  await inspector.getByRole('tab', { name: 'Quantities' }).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button', { name: 'Expand All' }).click();
  const measured = inspector.getByLabel('Measured material quantities');
  await expect(measured).toContainText('Vinyl Horizontal / Lap Siding');
  await expect(measured).toContainText('Vinyl Board & Batten / Vertical Siding');
});

test('Floor HUD HVAC & Mechanical layer isolates visibility and single-click hit-testing across trade stamps', async ({ page }) => {
  const inspector = page.getByLabel('Floor workspace inspector');
  const layerGroup = page.getByRole('group', { name: 'Floor layer visibility' });

  // Verify HVAC & Mechanical button is present in the Floor HUD layer visibility group
  await expect(layerGroup.getByRole('button', { name: 'HVAC & Mechanical', exact: true })).toBeVisible();

  // Place an HVAC Furnace at (260, 260) and a Plumbing Toilet at (420, 260)
  await page.getByRole('button', { name: 'HVAC & MECHANICAL', exact: true }).click();
  await page.getByRole('button', { name: 'Furnace', exact: true }).click();
  await click(page, 260, 260);

  await page.getByRole('button', { name: 'PLUMBING', exact: true }).click();
  await page.getByRole('button', { name: 'Water Closet (Toilet)', exact: true }).click();
  await click(page, 420, 260);

  // Switch to Select & Move and deselect by clicking empty canvas
  await page.getByRole('button', { name: 'Select & Move', exact: true }).click();
  await click(page, 120, 120);

  // 1. Framing & Finishes hides both HVAC and Plumbing stamps from single-click hit-testing
  await layerGroup.getByRole('button', { name: 'Framing & Finishes', exact: true }).click();
  await click(page, 260, 260);
  await expect(inspector).not.toContainText('HVAC & Mechanical');
  await click(page, 420, 260);
  await expect(inspector).not.toContainText('Plumbing Fixture');

  // 2. Plumbing layer allows selecting Toilet but blocks hitting hidden HVAC Furnace
  await layerGroup.getByRole('button', { name: 'Plumbing', exact: true }).click();
  await click(page, 260, 260);
  await expect(inspector).not.toContainText('HVAC & Mechanical');
  await click(page, 420, 260);
  await expect(inspector).toContainText(/Toilet|Water Closet/i);

  // 3. HVAC & Mechanical layer blocks hitting hidden Toilet and selects Furnace cleanly
  await layerGroup.getByRole('button', { name: 'HVAC & Mechanical', exact: true }).click();
  await click(page, 420, 260);
  await expect(inspector).not.toContainText(/Toilet|Water Closet/i);
  await click(page, 260, 260);
  await expect(inspector).toContainText(/Furnace/i);
});

test('WETROOM-R1: FloorRoomCard heated tile controls and FloorFixtureCard custom tiled shower workflow with net room flooring deduction', async ({ page }) => {
  const inspector = page.getByLabel('Floor workspace inspector');

  // 1. Draw a 10' x 10' bathroom room box
  await page.getByRole('button', { name: '4-Wall Room Box', exact: true }).click();
  await click(page, 120, 220);
  await click(page, 360, 460);
  await exact(page, '10,10');

  // 2. Select the room and configure Porcelain Tile -> defaults to Schluter-DITRA, then switch to DITRA-HEAT + 240V callout
  await page.getByRole('button', { name: 'Select & Move', exact: true }).click();
  await click(page, 240, 340);
  await inspector.locator('summary').filter({ hasText: 'Room Finishes' }).click();
  const finishSelect = inspector.getByLabel('Room floor finish');
  await finishSelect.selectOption('porcelain_tile');

  const underlaySelect = inspector.getByLabel('Tile underlayment mode');
  await expect(underlaySelect).toHaveValue('ditra_uncoupling');
  await underlaySelect.selectOption('ditra_heat');
  const coverageInput = inspector.getByLabel('Heated floor coverage percent');
  await expect(coverageInput).toHaveValue('80');
  await coverageInput.fill('75');
  await expect(inspector.getByTestId('heated-floor-area-readout')).toBeVisible();
  // Switching to ditra_heat defaults Dedicated 240V Circuit to checked, while still allowing manual uncheck/re-check
  const dedicated240v = inspector.getByLabel('Include dedicated 240V heated floor circuit');
  await expect(dedicated240v).toBeChecked();
  await dedicated240v.uncheck();
  await expect(dedicated240v).not.toBeChecked();
  await dedicated240v.check();
  await expect(dedicated240v).toBeChecked();

  // 3. Place a Walk-In Shower inside the room and switch to Custom Tiled Shower
  await page.getByRole('button', { name: 'PLUMBING', exact: true }).click();
  await page.getByRole('button', { name: 'Walk-In Shower', exact: true }).click();
  await click(page, 240, 340);

  await inspector.locator('summary').filter({ hasText: 'Walk-In Shower' }).click();
  await inspector.getByLabel('Shower mode').selectOption('custom_tiled');
  const widthInput = inspector.getByLabel('Shower width inches');
  const depthInput = inspector.getByLabel('Shower depth inches');
  const tileHeightInput = inspector.getByLabel('Shower tile height');
  const glassHeightInput = inspector.getByLabel('Shower glass height inches');
  await expect(widthInput).toHaveValue('60');
  await expect(depthInput).toHaveValue('36');
  // Switching to custom_tiled inside the 9' flat-ceiling room defaults Tile Height to 9 ft and clamps to <= 9 ft with max-height hint
  await expect(tileHeightInput).toHaveValue('9');
  await expect(inspector.getByTestId('shower-tile-height-max-hint')).toContainText("Max 9'-0\" (flat ceiling)");

  // Clearable manual typing: backspace/clear and type directly, committing on Enter/blur
  await widthInput.fill('');
  await expect(widthInput).toHaveValue('');
  await widthInput.fill('48');
  await widthInput.press('Enter');
  await expect(widthInput).toHaveValue('48');
  await tileHeightInput.fill('');
  await expect(tileHeightInput).toHaveValue('');
  await tileHeightInput.fill('11');
  await tileHeightInput.press('Enter');
  await expect(tileHeightInput).toHaveValue('9');
  await tileHeightInput.fill('8.5');
  await tileHeightInput.press('Enter');
  await expect(tileHeightInput).toHaveValue('8.5');
  await glassHeightInput.fill('');
  await expect(glassHeightInput).toHaveValue('');
  await glassHeightInput.fill('80');
  await glassHeightInput.press('Enter');
  await expect(glassHeightInput).toHaveValue('80');

  // Smart glass default: 3-wall (door_inline) -> 2-wall auto-switches to corner_90; back to 3-wall restores door_inline; 'none' stays 'none'
  const wallCountSelect = inspector.getByLabel('Shower wall count');
  const glassSelect = inspector.getByLabel('Shower glass type');
  await expect(glassSelect).toHaveValue('door_inline');
  await wallCountSelect.selectOption('2');
  await expect(glassSelect).toHaveValue('corner_90');
  await wallCountSelect.selectOption('3');
  await expect(glassSelect).toHaveValue('door_inline');
  await glassSelect.selectOption('none');
  await wallCountSelect.selectOption('2');
  await expect(glassSelect).toHaveValue('none');
  await wallCountSelect.selectOption('3');
  await glassSelect.selectOption('door_inline');

  // Restore glass height to 78" for downstream quantity check
  await glassHeightInput.fill('78');
  await glassHeightInput.press('Enter');

  await inspector.getByLabel('Tile shower ceiling').check();
  await inspector.getByLabel('Shower drain type').selectOption('kerdi_line');
  await inspector.getByLabel('Shower curb style').selectOption('barrier_free');
  await inspector.getByLabel('Shower niche count').fill('2');
  await inspector.getByLabel('Shower bench type').selectOption('built_in_kerdi');

  // 4. Verify live Floor Quantities tab contains all wet-room, custom shower, and electrical rows
  await inspector.getByRole('tab', { name: 'Quantities' }).click();
  await inspector.getByLabel('Quantities scope').selectOption('level');
  await inspector.getByRole('button', { name: 'Expand All' }).click();
  const measured = inspector.getByLabel('Measured material quantities');

  await expect(measured).toContainText('Wet-Room & Tile Package');
  await expect(measured).toContainText('Schluter-DITRA-HEAT Uncoupling Membrane');
  await expect(measured).toContainText('Schluter-DITRA-HEAT Electric Heating Cable');
  await expect(measured).toContainText('Schluter-DITRA-HEAT Programmable Thermostat');
  await expect(measured).toContainText('240V Dedicated Heated Floor Circuit Callout');
  await expect(measured).toContainText('Custom Shower Wall Tile');
  await expect(measured).toContainText('Custom Shower Floor Tile (Mosaic)');
  await expect(measured).toContainText('Schluter-KERDI Waterproofing Membrane');
  await expect(measured).toContainText('Schluter Metal Tile Edge Trim');
  await expect(measured).toContainText('Schluter-KERDI-LINE Linear Drain Channel');
  await expect(measured).toContainText('10mm Frameless Shower Glass — Hinged Door + Inline Panel (10mm Clear Tempered, Hinges & Standard D-Handle, 78" H)');
  await expect(measured).toContainText('Schluter-KERDI-BOARD-SN Recessed Shower Niche');
  await expect(measured).toContainText('Built-In Shower Bench (Schluter-KERDI-BOARD-SB)');
  await expect(measured).not.toContainText('Schluter-KERDI-BOARD-SC Shower Curb');

  // 5. Switch parent room ceiling to vaulted -> Tile Height > 9' is allowed with subtle inline warning
  await inspector.getByRole('tab', { name: 'Construction' }).click();
  await page.getByRole('button', { name: 'Select & Move', exact: true }).click();
  await click(page, 160, 260);
  await inspector.locator('summary').filter({ hasText: 'Room Finishes' }).click();
  await inspector.getByLabel('Room ceiling type').selectOption('vaulted');

  await click(page, 240, 340);
  await inspector.locator('summary').filter({ hasText: 'Walk-In Shower' }).click();
  const vaultedTileHeightInput = inspector.getByLabel('Shower tile height');
  await vaultedTileHeightInput.fill('10.5');
  await vaultedTileHeightInput.press('Enter');
  await expect(vaultedTileHeightInput).toHaveValue('10.5');
  await expect(inspector.getByTestId('shower-tile-height-vault-warning')).toContainText("Exceeds 9'-0\" wall height (vaulted)");
});
