import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { ProjectDocument } from '../../src/engine/projectDocument';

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
  await page.getByRole('button',{name:'Wall Pen (Continuous)',exact:true}).click();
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
  // Default interior_face justification offsets room wall centerlines outward by half wall thickness.
  const roomWall=floor(roomDoc).walls.find(w=>floor(roomDoc).rooms[0].wallIds.includes(w.id))!;
  const halfT=(Math.abs(roomWall.thickness-3.5/12)<0.001?4.5/12:roomWall.thickness)/2;
  const maxRoomX=Math.max(...floor(roomDoc).rooms[0].points.map(p=>p.x));
  expect(maxRoomX).toBeCloseTo(refEnd.x+halfT,6);

  // Measure Ruler activates OST status and clears cleanly on Undo.
  await page.getByRole('button',{name:'Measure Ruler',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Hold S to bypass snaps'})).toBeVisible();
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  expect(floor(await snapshot(page)).rooms).toHaveLength(0);
});
