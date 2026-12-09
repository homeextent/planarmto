import { test, expect, type Page } from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import type {ProjectDocument} from '../../src/engine/projectDocument';
import {measureRoof} from '../../src/engine/measurements/roofMeasurements';
import type {RoofEntity} from '../../src/engine/measurements/measurementTypes';
import {rectangularRoof,replaceDerivedRoofGroup,sides,type DerivationSpec} from '../../src/engine/measurements/roofDerivation';

async function roofWorkspace(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: '+ Add workspace', exact: true }).click();
  await page.getByLabel('Workspace type').selectOption('roof');
  await page.getByLabel('New workspace name').fill('Synthetic roof');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Roof Tool Palette' })).toBeVisible();
  await page.getByRole('button', { name: 'ROOF COMPONENTS', exact: true }).click();
}
async function clickCanvas(page: Page, x: number, y: number) {
  const canvas = page.locator('canvas').first();
  await canvas.click({ position: { x, y } });
}
async function dimensions(page: Page, value: string) {
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
}
async function rectangle(page: Page) {
  await page.getByRole('button', { name:'Rectangular roof plane',exact:true }).click();
  await clickCanvas(page, 250, 250);
  await clickCanvas(page, 550, 450);
}
const entities = (page: Page) => page.getByLabel('Select roof entity').locator('option');
function roofView(page: Page, name: 'Geometry' | 'Construction' | 'Quantities') {
  return page.getByRole('group', {name:'Roof inspector views'}).getByRole('button', {name, exact:true});
}
async function area(page: Page, expected: string, unit = 'SF', stay = false) {
  await roofView(page,'Geometry').click();
  await expect(page.getByText('Projected polygon: ' + expected + ' ' + unit, { exact: true })).toBeVisible();
  if (!stay) await roofView(page,'Construction').click();
}

const runtimeErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({page}) => {
  const errors: string[] = [];
  runtimeErrors.set(page, errors);
  page.on('pageerror', e => errors.push(e.message));
  await roofWorkspace(page);
});
test.afterEach(async ({page}) => { expect(runtimeErrors.get(page) || []).toEqual([]); });

test('rectangle keyboard correction, repeated correction and one undo transaction', async ({page}) => {
  await rectangle(page);
  await dimensions(page,'40,30');
  await area(page,'1200.00','SF',true);
  await expect(page.getByLabel('Projected width (ft)')).toHaveValue('40');
  await expect(page.getByLabel('Live drafting dimensions')).toHaveText('Placement reference: 40.00 × 30.00 ft');
  await roofView(page,'Geometry').blur();
  await dimensions(page,'40,20');
  await area(page,'800.00');
  await expect(page.getByLabel('Live drafting dimensions')).toHaveText('Placement reference: 40.00 × 20.00 ft');
  await page.getByTitle('Undo (Ctrl+Z)', {exact:true}).click();
  await expect(entities(page)).toHaveCount(1);
  await page.getByTitle('Redo (Ctrl+Y)', {exact:true}).click();
  await expect(entities(page)).toHaveCount(2);
  await page.getByLabel('Select roof entity').selectOption({index:1});
  await area(page,'800.00');
});

test('polygon closes at the first draft vertex without adding duplicate vertex', async ({page}) => {
  await page.getByRole('button', {name:'Polygon roof plane',exact:true}).click();
  await clickCanvas(page,250,250);
  await clickCanvas(page,490,250);
  await clickCanvas(page,490,490);
  await clickCanvas(page,250,490);
  await clickCanvas(page,250,250);
  await expect(entities(page), 'Closure diagnostic: '+await page.getByRole('alert').allTextContents()).toHaveCount(2);
  await roofView(page,'Geometry').click();
  await expect(page.getByText(/Projected polygon:/)).toBeVisible();
});

test('invalid bow-tie polygon retains draft and actionable diagnostic', async ({page}) => {
  await page.getByRole('button',{name:'Polygon roof plane',exact:true}).click();
  // Use an orthogonal self-crossing path so no preference toggle is needed.
  await clickCanvas(page,250,250);
  await clickCanvas(page,550,250);
  await clickCanvas(page,550,450);
  await clickCanvas(page,350,450);
  await clickCanvas(page,350,150);
  await clickCanvas(page,650,150);
  await page.getByRole('button',{name:'Finish polygon',exact:true}).click();
  await expect(page.getByRole('alert').filter({hasText:/edge|cross|polygon/i})).toBeVisible();
  await expect(entities(page)).toHaveCount(1);
  await expect(page.getByRole('button',{name:'Finish polygon',exact:true})).toBeVisible();
});

test('selected rectangle generation preview, cancel and atomic replacement', async ({page}) => {
  await rectangle(page);
  await dimensions(page,'40,30');
  await page.getByRole('button',{name:'6:12',exact:true}).click();
  const generator=page.getByRole('button',{name:'Create roof assembly',exact:true});
  await generator.click();
  const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Roof assembly configuration',exact:true})});
  await expect(panel).toBeVisible();
  await panel.getByRole('button',{name:'Preview',exact:true}).click();
  await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
  await expect(entities(page)).toHaveCount(2);
  await panel.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(entities(page)).toHaveCount(2);
  await page.getByLabel('Select roof entity').selectOption({index:1});
  await generator.click();
  await panel.getByRole('button',{name:'Preview',exact:true}).click();
  await panel.getByRole('button',{name:'Apply',exact:true}).click();
  // Four planes, nine edges, plus the empty selector option.
  await expect(entities(page)).toHaveCount(14);
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  await expect(entities(page)).toHaveCount(2);
});

test('roof workspace geometry stays independent when switching to floor and back', async ({page}) => {
  await rectangle(page);
  await dimensions(page,'40,30');
  const group=page.getByRole('group',{name:'Select workspace'});
  await group.getByRole('button',{name:/^Floor:/}).first().click();
  await expect(page.getByRole('heading',{name:'Roof Tool Palette'})).toHaveCount(0);
  await group.getByRole('button',{name:/Synthetic roof/}).click();
  await expect(entities(page)).toHaveCount(2);
  await page.getByLabel('Select roof entity').selectOption({index:1});
  await area(page,'1200.00');
});

test('imperial fractional dimensions preserve exact canonical area', async ({page}) => {
  await rectangle(page);
  await dimensions(page, "20' 6\",10'");
  await area(page,'205.00');
});

test('metric keyboard dimensions are converted to canonical feet', async ({page}) => {
  await page.getByRole('button',{name:'Metric (m)',exact:true}).click();
  await rectangle(page);
  await dimensions(page,'12.192,9.144');
  await area(page,'111.48','m²');
  const plane=roofOf(await roofSnapshot(page))[0];
  if(plane.kind!=='roofPlane')throw Error('Expected roof plane');
  expect(Math.abs(plane.polygon[2].x-plane.polygon[0].x)).toBeCloseTo(40,10);
  expect(Math.abs(plane.polygon[2].y-plane.polygon[0].y)).toBeCloseTo(30,10);
});

test('opening outside its selected parent cannot commit', async ({page}) => {
  await rectangle(page);
  await page.getByRole('button',{name:'Roof opening',exact:true}).click();
  await clickCanvas(page,600,500);
  await clickCanvas(page,680,580);
  await expect(page.getByRole('alert').filter({hasText:/contain|outside|parent|boundary|within/i})).toBeVisible();
  await expect(entities(page)).toHaveCount(2);
});

test('selected plane with a dependent classified boundary cannot be silently replaced', async ({page}) => {
  await rectangle(page);
  await page.getByRole('button',{name:'6:12',exact:true}).click();
  await page.getByRole('button',{name:'Classify edge',exact:true}).click();
  await clickCanvas(page,400,250);
  await expect(entities(page)).toHaveCount(3);
  await page.getByLabel('Select roof entity').selectOption({index:1});
  await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
  await expect(page.getByRole('alert').filter({hasText:/depend|edge|reference|replace/i})).toBeVisible();
  await expect(entities(page)).toHaveCount(3);
});

async function roofSnapshot(page:Page):Promise<ProjectDocument>{
  const [download]=await Promise.all([page.waitForEvent('download'),page.getByTitle('Save Project JSON',{exact:true}).click()]);
  const path=await download.path();
  if(!path)throw Error('Missing JSON download');
  return JSON.parse(await readFile(path,'utf8'));
}
const roofOf=(doc:ProjectDocument)=>doc.workspaces.find(w=>w.type==='roof')!.measurements as RoofEntity[];

test('overlapping roof openings are rejected without changing existing geometry',async ({page})=>{
  await rectangle(page);
  await dimensions(page,'20,20');
  await page.getByRole('button',{name:'Roof opening',exact:true}).click();
  await clickCanvas(page,330,330);
  await clickCanvas(page,450,450);
  await expect(entities(page)).toHaveCount(3);
  const before=await roofSnapshot(page);
  await page.getByLabel('Select roof entity').selectOption({index:1});
  await page.getByRole('button',{name:'Roof opening',exact:true}).click();
  await clickCanvas(page,390,390);
  await clickCanvas(page,510,510);
  await expect(page.getByRole('alert').filter({hasText:/overlap/i})).toBeVisible();
  expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(before));
});

for(const [type,orientation,planeCount] of [
  ['gable','horizontal',2],['gable','vertical',2],['shed','90',1],['flat','',1]
] as const){
  test('generator '+type+' '+orientation+' reconciles perimeter and pitch',async ({page})=>{
    await rectangle(page);
    await dimensions(page,'40,30');
    await page.getByRole('button',{name:'6:12',exact:true}).click();
    await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
    const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Roof assembly configuration',exact:true})});
    await panel.getByLabel('Configuration').selectOption(type);
    if(type==='gable')await panel.getByLabel('Ridge orientation').selectOption(orientation);
    if(type==='shed')await panel.getByLabel('Downslope direction').selectOption(orientation);
    await panel.getByRole('button',{name:'Preview',exact:true}).click();
    await expect(entities(page)).toHaveCount(2);
    await panel.getByRole('button',{name:'Apply',exact:true}).click();
    const roof=roofOf(await roofSnapshot(page));
    const planes=roof.filter(e=>e.kind==='roofPlane');
    const edges=roof.filter(e=>e.kind==='roofEdge');
    expect(planes).toHaveLength(planeCount);
    expect(edges).toHaveLength(type==='gable'?7:4);
    expect(planes.reduce((sum,p)=>sum+Math.abs(p.polygon.reduce((a,q,i)=>{const n=p.polygon[(i+1)%p.polygon.length];return a+q.x*n.y-n.x*q.y;},0))/2,0)).toBeCloseTo(1200,6);
    expect(planes.every(p=>p.pitchRise===(type==='flat'?0:6))).toBe(true);
    if(type==='gable'){
      const ridges=edges.filter(e=>e.edgeType==='ridge');
      expect(ridges).toHaveLength(1);
      expect(Math.hypot(ridges[0].start.x-ridges[0].end.x,ridges[0].start.y-ridges[0].end.y)).toBeCloseTo(orientation==='horizontal'?40:30,6);
    }
    if(type==='shed')expect(planes[0].slopeDegrees).toBe(90);
  });
}

test('schema v3 JSON round trip restores roof geometry and blocks consolidated reporting',async ({page})=>{
  await rectangle(page);
  await dimensions(page,'40,30');
  await page.getByRole('button',{name:'6:12',exact:true}).click();
  const original=await roofSnapshot(page);
  expect(original.schemaVersion).toBe(3);
  expect(roofOf(original)).toHaveLength(1);
  expect(roofOf(original)[0]).toMatchObject({kind:'roofPlane',pitchRise:6});
  // CI #83: pitch editing is a distinct history transaction (handleRoofChange).
  // Verify both undo boundaries before exercising the import.
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  await expect(entities(page)).toHaveCount(2);
  expect(roofOf(await roofSnapshot(page))[0]).toMatchObject({kind:'roofPlane',pitchRise:null});
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  await expect(entities(page)).toHaveCount(1);
  page.once('dialog',d=>d.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});
  await expect(entities(page)).toHaveCount(2);
  expect((await roofSnapshot(page)).workspaces).toEqual(original.workspaces);
  await expect(page.getByText(/unavailable until C\.2/i)).toHaveCount(0);
  const message=page.waitForEvent('dialog');
  const clicked=page.getByTitle('Print Floorplan & MTO Report (Ctrl+P)',{exact:true}).click();
  const dialog=await message;
  const text=dialog.message();
  await dialog.accept();
  await clicked;
  expect(text).toMatch(/estimate and print reporting are unavailable/i);
});

test('inspector keyboard focus does not hijack dimensional entry',async ({page})=>{
  await rectangle(page);
  await dimensions(page,'40,30');
  await roofView(page,'Geometry').click();
 await page.getByText('Advanced geometry and source',{exact:true}).click();
 const source=page.getByLabel('Source reference');
  await source.click();
  await source.press('ControlOrMeta+a');
  await page.keyboard.type('Sheet A-102');
  await expect(source).toHaveValue('Sheet A-102');
  await expect(page.getByLabel('Dimensions',{exact:true})).toHaveValue('');
  await source.press('Tab');
  const doc=await roofSnapshot(page);
  expect(roofOf(doc)).toHaveLength(1);
  expect(roofOf(doc)[0].source.reference).toBe('Sheet A-102');
  await area(page,'1200.00');
});

for(const [dx,dy] of [[1,-1],[-1,1],[-1,-1]] as const){
  test('rectangle correction preserves anchor and quadrant '+dx+','+dy,async ({page})=>{
    await page.getByRole('button',{name:'Rectangular roof plane',exact:true}).click();
    await clickCanvas(page,400,350);
    await clickCanvas(page,400+dx*144,350+dy*144);
    const before=roofOf(await roofSnapshot(page))[0];
    if(before.kind!=='roofPlane')throw Error('Expected roof plane');
    const input=page.getByLabel('Dimensions',{exact:true});
    await input.fill('40,30');
    await input.press('Enter');
    const after=roofOf(await roofSnapshot(page))[0];
    if(after.kind!=='roofPlane')throw Error('Expected roof plane');
    expect(after.id).toBe(before.id);
    expect(after.polygon).toHaveLength(4);
    expect(after.polygon[0]).toEqual(before.polygon[0]);
    expect(after.polygon[2].x-after.polygon[0].x).toBeCloseTo(dx*40,6);
    expect(after.polygon[2].y-after.polygon[0].y).toBeCloseTo(dy*30,6);
    await area(page,'1200.00');
  });
}

test('manual concave orthogonal polygon closes without a duplicate vertex',async ({page})=>{
  await page.getByRole('button',{name:'Polygon roof plane',exact:true}).click();
  for(const [x,y] of [[250,250],[490,250],[490,370],[370,370],[370,490],[250,490],[250,250]])await clickCanvas(page,x,y);
  await expect(entities(page)).toHaveCount(2);
  const plane=roofOf(await roofSnapshot(page))[0];
  if(plane.kind!=='roofPlane')throw Error('Expected roof plane');
  expect(plane.polygon).toHaveLength(6);
  expect(new Set(plane.polygon.map(p=>p.x+','+p.y)).size).toBe(6);
  await area(page,'75.00');
});

test('Ortho diagonal closure requires explicit Finish polygon',async ({page})=>{
  // CI #87 established that the fresh workspace has Ortho disabled.
  // Explicitly enable the required test precondition using the actual UI.
  if(!(await roofSnapshot(page)).settings.orthoMode){
    await page.getByTitle('Ortho Mode (Lock 90° angles)',{exact:true}).click();
  }
  expect((await roofSnapshot(page)).settings.orthoMode).toBe(true);
  await page.getByRole('button',{name:'Polygon roof plane',exact:true}).click();
  for(const [x,y] of [[250,250],[490,250],[490,490],[250,250]])await clickCanvas(page,x,y);
  await expect(page.getByRole('alert').filter({hasText:/Closing edge is diagonal/})).toBeVisible();
  await expect(entities(page)).toHaveCount(1);
  await page.getByRole('button',{name:'Finish polygon',exact:true}).click();
  await expect(entities(page)).toHaveCount(2);
  const plane=roofOf(await roofSnapshot(page))[0];
  if(plane.kind!=='roofPlane')throw Error('Expected roof plane');
  expect(plane.polygon).toHaveLength(3);
  await area(page,'50.00');
});

test('R4 direct edge selection reports missing slope and does not duplicate existing edge',async ({page})=>{
  await rectangle(page);
  await page.getByRole('button',{name:'Classify edge',exact:true}).click();
  await clickCanvas(page,400,250);
  await expect(entities(page)).toHaveCount(3);
  await page.getByLabel('Classification',{exact:true}).selectOption('eave');
  await roofView(page,'Geometry').click();
  await expect(page.getByText(/Projected edge length:.*LF/)).toBeVisible();
  await roofView(page,'Construction').click();
  await expect(page.getByText('Actual edge length: Not quantified',{exact:true})).toBeVisible();
  await expect(page.getByText('Roof plane 1: specify pitch',{exact:true})).toBeVisible();
  await page.getByLabel('Select roof entity').selectOption({index:1});
  await page.getByRole('button',{name:'6:12',exact:true}).click();
  await page.getByLabel('Select roof entity').selectOption({index:2});
  await expect(page.getByText('Roof plane 1: specify downslope direction',{exact:true})).toBeVisible();
  await page.getByLabel('Select roof entity').selectOption({index:1});
  await page.getByRole('button',{name:'Down 90°',exact:true}).click();
  await page.getByRole('button',{name:'Classify edge',exact:true}).click();
  await clickCanvas(page,400,250);
  await expect(entities(page)).toHaveCount(3);
  const roof=roofOf(await roofSnapshot(page));
  const edge=roof.find(e=>e.kind==='roofEdge')!;
  expect(edge.edgeType).toBe('eave');
  const length=Math.hypot(edge.end.x-edge.start.x,edge.end.y-edge.start.y);
  await expect(page.getByText('Actual edge length: '+length.toFixed(2)+' LF',{exact:true})).toBeVisible();
});

test('R4 irregular generator explains rectangular-only scope without mutating outline',async ({page})=>{
  await page.getByRole('button',{name:'Polygon roof plane',exact:true}).click();
  for(const [x,y] of [[250,250],[490,250],[490,370],[370,370],[370,490],[250,490],[250,250]])await clickCanvas(page,x,y);
  const before=roofOf(await roofSnapshot(page));
  await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
  await expect(page.getByRole('alert').filter({hasText:/Automatic roof skeleton generation requires a rectangular outline/})).toBeVisible();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
});

test('R4 manual insulation surface has contextual guidance and 1000 SF / 6000 BF',async ({page})=>{
  await page.getByRole('button',{name:'Insulation area',exact:true}).click();
  await expect(page.getByText(/Draw insulation surface.*Click first corner/)).toBeVisible();
  await clickCanvas(page,250,250);
  const canvas=page.locator('canvas').first();
  const bounds=await canvas.boundingBox();
  if(!bounds)throw Error('Canvas unavailable');
  await page.mouse.move(bounds.x+490,bounds.y+490);
  await expect(page.getByLabel('Live drafting dimensions')).toHaveText('Live: 10.00 × 10.00 ft');
  await clickCanvas(page,490,490);
  await dimensions(page,'40,25');
  await area(page,'1000.00');
  await page.getByLabel('Surface basis').selectOption('horizontal');
  await page.getByLabel('Insulation type').selectOption('closed cell foam');
  await page.getByLabel('Thickness (in)').fill('6');
  const beforeThickness=roofOf(await roofSnapshot(page));
  await page.getByRole('button',{name:'Metric (m)',exact:true}).click();
  await expect(page.getByLabel('Thickness (mm)',{exact:true})).toHaveValue('152.4');
  expect(roofOf(await roofSnapshot(page))).toEqual(beforeThickness);
  await page.getByLabel('Thickness (mm)',{exact:true}).press('Enter');
  await roofView(page,'Quantities').click();
  await expect(page.getByRole('region',{name:'Roof quantities',exact:true})).toContainText('152.40 mm');
  await page.getByRole('button',{name:'Imperial (ft/in)',exact:true}).click();
  await roofView(page,'Construction').click();
  await expect(page.getByLabel('Thickness (in)',{exact:true})).toHaveValue('6');
  await roofView(page,'Quantities').click();
  await expect(page.getByText('1000.00 SF',{exact:true})).toBeVisible();
  await expect(page.getByText('6000.00 BF',{exact:true})).toBeVisible();
  expect(roofOf(await roofSnapshot(page))[0]).toMatchObject({kind:'roofSurface',purpose:'insulation',surfaceBasis:'horizontal',pitchRise:0,insulationType:'closed cell foam',depthFt:0.5});
});

test('R4 bulk eaves assignment previews, cancels, applies and undoes atomically',async ({page})=>{
  await rectangle(page);
  await dimensions(page,'40,30');
  await page.getByRole('button',{name:'6:12',exact:true}).click();
  await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
  const generator=page.locator('section').filter({has:page.getByRole('heading',{name:'Roof assembly configuration',exact:true})});
  await generator.getByRole('button',{name:'Preview',exact:true}).click();
  await generator.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(entities(page)).toHaveCount(14);
  const source=await roofSnapshot(page);
  source.workspaces.find(w=>w.type==='roof')!.measurements=roofOf(source).map(edge=>
   edge.kind==='roofEdge'&&edge.edgeType==='eave'?{...edge,physicalOverhang:{version:1,depthFt:0}}:edge);
  await importRoofFixture(page,source,'existing-zero-overhang.json');
  await selectR4Assembly(page);
  const before=roofOf(source);
  const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
  await expect(bulk.getByText('4 target edges · 140.00 LF',{exact:true})).toBeVisible();
  const systems=['Bulk fascia','Bulk eavestrough','Bulk soffit run'].map(name=>bulk.getByLabel(name,{exact:true}));
  for(const system of systems){
    await expect(system).toHaveValue('unspecified');
    await system.selectOption('included');
  }
  await bulk.getByRole('checkbox',{name:/Explicitly exclude/}).check();
  await expect(bulk.getByRole('status')).toHaveText('Assignment changes not yet applied.');
  await bulk.getByRole('button',{name:'Preview assignments'}).click();
  await roofView(page,'Quantities').click();
  await expect(bulk.getByRole('status')).toHaveText('Assignment changes not yet applied.');
  await expect(bulk.getByLabel('Bulk fascia')).toHaveValue('included');
  await expect(bulk.getByText('Explicit exclusions: 5 other classified edges',{exact:true})).toBeVisible();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
  await bulk.getByRole('button',{name:'Cancel assignments'}).click();
  await roofView(page,'Construction').click();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
  for(const system of systems){
    await expect(system).toHaveValue('unspecified');
    await system.selectOption('included');
  }
  await bulk.getByRole('checkbox',{name:/Explicitly exclude/}).check();
  await bulk.getByRole('button',{name:'Preview assignments'}).click();
  await bulk.getByRole('button',{name:'Apply assignments'}).click();
  await expect(bulk.getByRole('status')).toHaveText('Assignments applied to 4 eaves. Selected systems excluded on 5 other classified edges.');
  for(const system of systems)await expect(system).toHaveValue('included');
  const after=roofOf(await roofSnapshot(page));
  expect(after).toHaveLength(13);
  for(const e of after)if(e.kind==='roofEdge'){
    const status=e.edgeType==='eave'?'included':'excluded';
    expect(e.applicability).toEqual({fascia:status,gutter:status,soffit:status});
  }
  await roofView(page,'Quantities').click();
  for(const name of ['Fascia','Eavestrough','Soffit run']){
    const row=page.locator('div.flex.justify-between').filter({has:page.getByText(name,{exact:true})});
    await expect(row).toHaveText(name+'140.00 LF');
  }
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
  await roofView(page,'Construction').click();
  await selectR4Assembly(page);
  await bulk.getByText('Roof perimeter construction',{exact:true}).click();
  for(const system of systems)await expect(system).toHaveValue('unspecified');
  await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
  expect(roofOf(await roofSnapshot(page))).toEqual(after);
  await selectR4Assembly(page);
  await bulk.getByText('Roof perimeter construction',{exact:true}).click();
  for(const system of systems)await expect(system).toHaveValue('included');
  await expect(bulk.getByText(/Assignments applied to/)).toHaveCount(0);
  const classification=bulk.getByLabel('Target classification');
  await systems[0].selectOption('excluded');
  await bulk.getByRole('button',{name:'Preview assignments'}).click();
  await bulk.getByRole('button',{name:'Cancel assignments'}).click();
  await expect(systems[0]).toHaveValue('included');
  await systems[0].selectOption('unspecified');
  await bulk.getByRole('button',{name:'Preview assignments'}).click();
  await classification.selectOption('ridge');
  for(const system of systems)await expect(system).toHaveValue('excluded');
  await expect(bulk.getByRole('button',{name:'Apply assignments'})).toHaveCount(0);
  await classification.selectOption('valley');
  await expect(systems[0]).toBeDisabled();
  await expect(bulk.getByText('No applicable target edges.',{exact:true})).toBeVisible();
  await classification.selectOption('eave');
  const eave=after.find(entity=>entity.kind==='roofEdge'&&entity.edgeType==='eave')!;
  await page.getByLabel('Select roof entity').selectOption(eave.id);
  await page.getByLabel('Fascia',{exact:true}).selectOption('excluded');
  await expect(bulk).toHaveCount(0);
  await selectR4Assembly(page);
  await bulk.getByText('Roof perimeter construction',{exact:true}).click();
  await expect(systems[0]).toHaveValue('mixed');
  await expect(systems[0].locator('option:checked')).toHaveText('Mixed assignments');
  const mixed=await roofSnapshot(page);
  await systems[0].selectOption('included');
  await bulk.getByRole('button',{name:'Preview assignments'}).click();
  await bulk.getByRole('button',{name:'Cancel assignments'}).click();
  await expect(systems[0]).toHaveValue('mixed');
  const workspaces=page.getByRole('group',{name:'Select workspace'});
  await workspaces.getByRole('button',{name:/^Floor:/}).first().click();
  await workspaces.getByRole('button',{name:/Synthetic roof/}).click();
  await selectR4Assembly(page);
  await bulk.getByText('Roof perimeter construction',{exact:true}).click();
  await expect(systems[0]).toHaveValue('mixed');
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
    name:'committed-roof-assignments.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(mixed)),
  });
  await selectR4Assembly(page);
  await bulk.getByText('Roof perimeter construction',{exact:true}).click();
  await expect(systems[0]).toHaveValue('mixed');
  expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(mixed));
});

async function r4Hip(page:Page,exact='20,15'){
 await rectangle(page);
 await dimensions(page,exact);
 await page.getByRole('button',{name:'6:12',exact:true}).click();
 await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
 const panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Roof assembly configuration',exact:true})});
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 await expect(entities(page)).toHaveCount(14);
}
async function selectR4Assembly(page:Page){
 await page.getByLabel('Select roof entity').selectOption({index:1});
 await page.getByRole('button',{name:'Select entire roof assembly',exact:true}).click();
 await expect(page.getByText('13 roof entities selected',{exact:true})).toBeVisible();
 const perimeter=derFPerimeter(page);
 const summary=perimeter.locator('summary').first();
 if(await summary.getByText('Pending residential construction draft',{exact:true}).count()){
  await openRoofCard(perimeter);
  await derFButton(perimeter,'Cancel assignments').click();
  await summary.click();
 }
}
async function r4Drag(page:Page,x1:number,y1:number,x2:number,y2:number){
 const b=await page.locator('canvas').first().boundingBox();
 if(!b)throw Error('Canvas unavailable');
 await page.mouse.move(b.x+x1,b.y+y1);
 await page.mouse.down();
 await page.mouse.move(b.x+x2,b.y+y2,{steps:8});
 await page.mouse.up();
}
test('R4 assembly deletion confirmation cancel apply and exact undo redo',async ({page})=>{
 await r4Hip(page);
 const before=roofOf(await roofSnapshot(page));
 await selectR4Assembly(page);
 const remove=page.getByRole('button',{name:'Delete selected assembly',exact:true});
 for(const accept of [false,true]){
  const promise=page.waitForEvent('dialog');
  const click=remove.click();
  const dialog=await promise;
  expect(dialog.message()).toContain('13 selected entities');
  expect(dialog.message()).toContain('4 roof planes, 9 roof edges');
  if(accept)await dialog.accept();else await dialog.dismiss();
  await click;
  if(!accept)expect(roofOf(await roofSnapshot(page))).toEqual(before);
 }
 await expect(entities(page)).toHaveCount(1);
 expect(roofOf(await roofSnapshot(page))).toEqual([]);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual([]);
});
test('R4 directional marquee and shift toggle use roof-specific selection',async ({page})=>{
 await r4Hip(page);
 await r4Drag(page,240,240,750,630);
 await expect(page.getByText('13 roof entities selected',{exact:true})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.getByRole('region',{name:'Roof selection'})).toHaveCount(0);
 // The centre of a 20 x 15 ft hip is on its ridge; a small window contains no full edge or plane.
 await r4Drag(page,475,410,505,445);
 await expect(page.getByLabel('Select roof entity')).toHaveValue('');
 await expect(page.getByRole('region',{name:'Roof selection'})).toHaveCount(0);
 await r4Drag(page,505,445,475,410);
 await expect(page.getByRole('region',{name:'Roof selection'})).toBeVisible();
 await page.keyboard.press('Escape');
 await clickCanvas(page,490,250);
 const b=await page.locator('canvas').first().boundingBox();
 if(!b)throw Error('Canvas unavailable');
 await page.keyboard.down('Shift');
 await page.mouse.click(b.x+490,b.y+610);
 await page.keyboard.up('Shift');
 await expect(page.getByText('2 roof entities selected',{exact:true})).toBeVisible();
 await page.keyboard.down('Shift');
 await page.mouse.click(b.x+490,b.y+610);
 await page.keyboard.up('Shift');
 await expect(page.getByRole('region',{name:'Roof selection'})).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toHaveLength(13);
});
test('R4 derived soffit and insulation preview apply replacement protection and dependent deletion',async ({page})=>{
 await r4Hip(page,'40,30');
 await useExistingSoffitApplicability(page);
 const source=roofOf(await roofSnapshot(page));
 await selectR4Assembly(page);
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 await openRoofCard(soffit);
 const uniform=soffit.getByLabel('Uniform overhang (in)',{exact:true});
 await uniform.fill('24');
 const disclosure=soffit.getByText('Soffit',{exact:true});
 await expect(soffit.getByLabel('north overhang (in)',{exact:true})).toBeHidden();
 await disclosure.click();
 await expect(uniform).toBeHidden();
 await disclosure.click();
 await expect(uniform).toHaveValue('24');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await roofView(page,'Geometry').click();
 await expect(soffit.getByLabel('Uniform overhang (in)')).toHaveValue('24');
 await expect(soffit.getByText('Included soffit: 264.00 SF',{exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toEqual(source);
 await soffit.getByRole('button',{name:'Cancel soffit derivation'}).click();
 await roofView(page,'Construction').click();
 expect(roofOf(await roofSnapshot(page))).toEqual(source);
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await soffit.getByRole('button',{name:'Apply soffit derivation'}).click();
 const first=roofOf(await roofSnapshot(page));
 expect(first).toHaveLength(17);
 await soffit.getByLabel('Uniform overhang (in)',{exact:true}).fill('36');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await expect(soffit.getByText('Included soffit: 384.00 SF',{exact:true})).toBeVisible();
 await soffit.getByRole('button',{name:'Apply soffit derivation'}).click();
 const revised=roofOf(await roofSnapshot(page));
 expect(revised).toHaveLength(17);
 expect(revised.slice(13).map(e=>e.id)).toEqual(first.slice(13).map(e=>e.id));
 const insulation=page.getByRole('region',{name:'Derive insulation surfaces'});
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await expect(insulation.getByLabel('Uniform thermal inset (in)')).toHaveValue('24');
 await expect(insulation.getByRole('status')).toHaveText('Current physical overhang depths differ from the thermal insets.');
 await insulation.getByRole('button',{name:'Use updated physical overhang depths'}).click();
 await expect(insulation.getByRole('status')).toHaveText('Physical overhang depths copied. 36 in on all four sides.');
 await insulation.getByLabel('Derived insulation basis').selectOption('sloped');
 await insulation.getByLabel('Derived insulation material').selectOption('closed cell foam');
 await insulation.getByLabel('Derived insulation thickness (in)').fill('6');
 await insulation.getByRole('button',{name:'Preview insulation derivation'}).click();
 await roofView(page,'Quantities').click();
 await expect(insulation.getByLabel('Derived insulation material')).toHaveValue('closed cell foam');
 await expect(insulation.getByText('Net projected footprint: 816.00 SF',{exact:true})).toBeVisible();
 await expect(insulation.getByText('Sloped insulation: '+(816*Math.sqrt(1.25)).toFixed(2)+' SF',{exact:true})).toBeVisible();
 await expect(insulation.getByText('Foam: '+(816*Math.sqrt(1.25)*6).toFixed(2)+' BF',{exact:true})).toBeVisible();
 await insulation.getByRole('button',{name:'Confirm and apply insulation'}).click();
 const both=roofOf(await roofSnapshot(page));expect(both).toHaveLength(21);
 const pick=page.getByLabel('Quantity scope');
 const quantities=page.getByRole('region',{name:'Roof quantities',exact:true});
 const assembly=both.find(entity=>entity.kind==='roofPlane')!;
 const ridge=both.find(entity=>entity.kind==='roofEdge'&&entity.edgeType==='ridge')!;
 if(assembly.kind!=='roofPlane')throw Error('Expected a generated plane.');
 await pick.selectOption('entity:'+assembly.id);
 await quantities.getByText(/Shared construction/).click();
 await expect(quantities.getByText('Derived soffit · 4 pieces')).toBeVisible();
 await expect(quantities.getByText('Derived insulation · 4 pieces')).toBeVisible();
 await expect(quantities.getByRole('region',{name:'Measured construction requirements'})).not.toContainText('Soffit area');
 await pick.selectOption('assembly:'+assembly.roofGroupId);
 await expect(quantities.getByRole('heading',{name:/Roof quantities · Roof assembly/})).toBeVisible();
 await expect(quantities.getByRole('region',{name:'Measured construction requirements'})).toContainText('Soffit area384.00 SF');
 await expect(quantities.getByRole('region',{name:'Geometry and measurement references'})).toContainText('ridge edge length10.00 LF');
 await expect(quantities.getByText(/Shared construction/)).toHaveCount(0);
 await pick.selectOption('entity:'+ridge.id);
 await expect(quantities.getByRole('region',{name:'Geometry and measurement references'})).toContainText('ridge edge length10.00 LF');
 await expect(quantities.getByText('Net covering',{exact:true})).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(both);
 await roofView(page,'Construction').click();
 await page.getByLabel('Select roof entity').selectOption({index:14});
 await expect(page.getByText('Derived surface — group controlled',{exact:true})).toBeVisible();
 await expect(derFPerimeter(page)).toHaveCount(0);
 await expect(derFSoffit(page)).toBeVisible();
 await expect(derFThermal(page)).toHaveCount(0);
 await expect(page.getByLabel('Projected width (ft)',{exact:true})).toHaveCount(0);
 await expect(page.getByLabel('Surface basis',{exact:true})).toHaveCount(0);
 await selectR4Assembly(page);
 const promise=page.waitForEvent('dialog');
 const click=page.getByRole('button',{name:'Delete selected assembly',exact:true}).click();
 const dialog=await promise;
 expect(dialog.message()).toContain('8 additional dependent entities');
 await dialog.accept();await click;
 expect(roofOf(await roofSnapshot(page))).toEqual([]);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(both);
});

test('R4 pending soffit geometry remains unquantified after apply and project reload',async ({page})=>{
 await r4Hip(page,'40,30');
 await useExistingSoffitApplicability(page);
 const roof=roofOf(await roofSnapshot(page));
 const north=roof.find(e=>e.kind==='roofEdge'&&e.edgeType==='eave'&&Math.abs(e.start.y-e.end.y)<1e-6&&e.start.y===Math.min(...roof.filter(e=>e.kind==='roofPlane').flatMap(e=>e.polygon.map(p=>p.y))));
 if(!north)throw Error('Expected north eave');
 await page.getByLabel('Select roof entity').selectOption(north.id);
 await page.getByLabel('Soffit run',{exact:true}).selectOption('unspecified');
 await selectR4Assembly(page);
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 await openRoofCard(soffit);
 await soffit.getByLabel('Uniform overhang (in)',{exact:true}).fill('24');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await expect(soffit.getByText('Pending applicability: 80.00 SF (geometry retained; quantity unquantified)',{exact:true})).toBeVisible();
 await expect(soffit.getByRole('button',{name:'Apply soffit derivation'})).toBeDisabled();
 await soffit.getByRole('checkbox',{name:/Confirm corner treatment/}).check();
 await expect(soffit.getByRole('button',{name:'Apply soffit derivation'})).toBeEnabled();
 await soffit.getByLabel('Uniform overhang (in)').fill('0');
 await expect(soffit.getByRole('checkbox',{name:/Confirm corner treatment/})).toHaveCount(0);
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await expect(soffit.getByRole('checkbox',{name:/Confirm corner treatment/})).toHaveCount(0);
 await soffit.getByLabel('Uniform overhang (in)').fill('24');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await expect(soffit.getByRole('checkbox',{name:/Confirm corner treatment/})).not.toBeChecked();
 await expect(soffit.getByRole('button',{name:'Apply soffit derivation'})).toBeDisabled();
 await soffit.getByRole('checkbox',{name:/Confirm corner treatment/}).check();
 await expect(soffit.getByText('Included soffit: 184.00 SF',{exact:true})).toBeVisible();
 await soffit.getByRole('button',{name:'Apply soffit derivation'}).click();
 const before=await roofSnapshot(page);
 const surfaces=roofOf(before).filter(e=>e.kind==='roofSurface');
 expect(surfaces).toHaveLength(4);
 expect(surfaces.filter(e=>e.derivation?.pendingApplicability)).toHaveLength(1);
 const insulation=page.getByRole('region',{name:'Derive insulation surfaces'});
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await insulation.getByRole('button',{name:'Copy physical overhang depths'}).click();
 await expect(insulation.getByRole('status')).toHaveText('Physical overhang depths copied. 24 in on all four sides.');
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(before));
 await roofView(page,'Quantities').click();
 const total=page.getByRole('region',{name:'Measured construction requirements'}).locator('div.flex.justify-between').filter({has:page.getByText('Soffit area',{exact:true})});
 await expect(total).toHaveText('Soffit area184.00 SF + pending');
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({name:'pending-soffit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(before))});
 await roofView(page,'Quantities').click();
 const pick=page.getByLabel('Quantity scope');
 await expect(pick).toHaveValue('workspace');
 await expect(pick.locator('option[value^="entity:"]')).toHaveCount(17);
 await expect(total).toHaveText('Soffit area184.00 SF + pending');
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(before));
});
test('R4 thermal exclusions require valid geometry and explicit confirmation',async ({page})=>{
 await r4Hip(page,'40,30');
 await selectR4Assembly(page);
 const source=roofOf(await roofSnapshot(page));
 const panel=page.getByRole('region',{name:'Derive insulation surfaces'});
 await panel.getByText('Thermal insulation',{exact:true}).click();
 await panel.getByLabel('Uniform thermal inset (in)').fill('24');
 await panel.getByLabel('Derived insulation basis').selectOption('horizontal');
 await panel.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await panel.getByLabel('Derived insulation thickness (in)').fill('6');
 await panel.getByText('Thermal exclusions',{exact:true}).click();
 await panel.getByRole('button',{name:'Add thermal exclusion'}).click();
 for(const [k,v] of [['x','0'],['y','0'],['width','40'],['depth','10']])await panel.getByLabel('Exclusion 1 '+k+' (ft)').fill(v);
 await panel.getByRole('button',{name:'Preview insulation derivation'}).click();
 await expect(panel.getByRole('alert')).toContainText('inside the footprint');
 expect(roofOf(await roofSnapshot(page))).toEqual(source);
 await panel.getByLabel('Exclusion 1 width (ft)').fill('20');
 await panel.getByRole('button',{name:'Preview insulation derivation'}).click();
 await expect(panel.getByText('Net projected footprint: 736.00 SF',{exact:true})).toBeVisible();
 const confirm=panel.getByRole('button',{name:'Confirm and apply insulation'});
 await expect(confirm).toBeEnabled();
 expect(roofOf(await roofSnapshot(page))).toEqual(source);
 await panel.getByLabel('Derived insulation thickness (in)').fill('7');
 await expect(confirm).toHaveCount(0);
 await panel.getByLabel('Derived insulation thickness (in)').fill('6');
 await panel.getByRole('button',{name:'Preview insulation derivation'}).click();
 await panel.getByRole('button',{name:'Cancel insulation derivation'}).click();
 await expect(confirm).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(source);
 await panel.getByRole('button',{name:'Preview insulation derivation'}).click();
 await expect(panel.getByText('Horizontal insulation: 736.00 SF',{exact:true})).toBeVisible();
 await expect(panel.getByText(/Geometric volume \(reference only\): 368.00 CF/)).toBeVisible();
 await panel.getByRole('button',{name:'Confirm and apply insulation'}).click();
 const after=roofOf(await roofSnapshot(page));
 expect(after.filter(e=>e.kind==='roofSurface').length).toBeGreaterThan(0);
 expect(after.filter(e=>e.kind==='roofSurface').every(e=>e.insulationType==='blown fiberglass'&&e.derivation?.version===1&&e.derivation.boundaryConfirmed&&e.derivation.exclusions.length===1)).toBe(true);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(source);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(after);
});
test('R4 keyboard deletion respects editable focus and preserves independent surfaces',async ({page})=>{
 await r4Hip(page);
 // Manual surface is independent of the source roof assembly.
 await page.getByRole('button',{name:'Soffit area',exact:true}).click();
 await clickCanvas(page,760,250);
 await clickCanvas(page,850,330);
 await expect(entities(page)).toHaveCount(15);
 await page.getByRole('combobox',{name:'Surface basis',exact:true}).selectOption('horizontal');
 const before=roofOf(await roofSnapshot(page));
 expect(before).toHaveLength(14);
 const independent=before.find(e=>e.kind==='roofSurface')!;
 await page.getByLabel('Select roof entity').selectOption({index:1});
 await roofView(page,'Geometry').click();
 await page.getByText('Advanced geometry and source',{exact:true}).click();
 const source=page.getByLabel('Source reference');
 await source.focus();
 await source.press('Home');
 await source.press('Delete');
 expect(await entities(page).count()).toBe(15);
 await source.press('ControlOrMeta+a');
 await source.fill(before[0].source.reference);
 await source.press('Tab');
 await roofView(page,'Construction').click();
 await selectR4Assembly(page);
 await page.locator('canvas').first().evaluate(c=>{c.setAttribute('tabindex','0');c.focus();});
 const promise=page.waitForEvent('dialog');
 const key=page.keyboard.press('Delete');
 const dialog=await promise;
 expect(dialog.message()).toContain('13 selected entities');
 await dialog.accept();await key;
 expect(roofOf(await roofSnapshot(page))).toEqual([independent]);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
});

test('R4 closeout wholly pending bulk edge lengths are not displayed as zero',async ({page})=>{
 await rectangle(page);
 await page.getByRole('button',{name:'Classify edge',exact:true}).click();
 await clickCanvas(page,400,250);
 await page.getByLabel('Classification',{exact:true}).selectOption('eave');
 await expect(derFPerimeter(page)).toHaveCount(0);
 await page.getByLabel('Select roof entity').selectOption({index:1});
 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await expect(bulk.getByText('1 target edges · Not quantified (1 pending)',{exact:true})).toBeVisible();
 await bulk.getByLabel('Bulk fascia',{exact:true}).selectOption('included');
 await bulk.getByRole('button',{name:'Preview assignments'}).click();
 await expect(bulk.getByText('1 target edges · Not quantified (1 pending)',{exact:true}).last()).toBeVisible();
});
test('R4 closeout unknown sloped insulation volume is not reported as zero',async ({page})=>{
 await rectangle(page);
 // Establish a single rectangular plane with unknown pitch and four classified boundaries.
 for(const [x,y] of [[400,250],[550,350],[400,450],[250,350]]){
  await page.getByRole('button',{name:'Classify edge',exact:true}).click();
  await clickCanvas(page,x,y);
  await page.getByLabel('Classification',{exact:true}).selectOption('eave');
 }
 await expect(entities(page)).toHaveCount(6);
 await page.getByLabel('Select roof entity').selectOption({index:1});
 const panel=page.getByRole('region',{name:'Derive insulation surfaces'});
 await panel.getByText('Thermal insulation',{exact:true}).click();
 await panel.getByLabel('Uniform thermal inset (in)').fill('0');
 await panel.getByLabel('Derived insulation basis').selectOption('sloped');
 await panel.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await panel.getByLabel('Derived insulation thickness (in)').fill('6');
 await panel.getByRole('button',{name:'Preview insulation derivation'}).click();
 await expect(panel.getByText('Sloped insulation: Not quantified',{exact:true})).toBeVisible();
 await expect(panel.getByText('Geometric volume (reference only): Not quantified; no procurement or R-value calculation.',{exact:true})).toBeVisible();
 await expect(panel.getByRole('button',{name:'Confirm and apply insulation'})).toBeEnabled();
 await panel.getByRole('button',{name:'Confirm and apply insulation'}).click();
 const roof=roofOf(await roofSnapshot(page));
 expect(roof.filter(e=>e.kind==='roofSurface')).toHaveLength(1);
 expect(roof.find(e=>e.kind==='roofSurface')).toMatchObject({pitchRise:null,surfaceBasis:'sloped',insulationType:'blown fiberglass'});
});

test('B1 inspector views preserve direct input and generator preview without mutating the project',async ({page})=>{
 await rectangle(page);
 await dimensions(page,'40,30');
 const before=await roofSnapshot(page);
 await roofView(page,'Geometry').click();
 const width=page.getByLabel('Projected width (ft)');
 await width.fill('45');
 await roofView(page,'Quantities').click();
 await expect(page.getByRole('region',{name:'Geometry and measurement references'})).toBeVisible();
 await expect(page.getByRole('region',{name:'Measured construction requirements'}).getByText('Not quantified',{exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(before));
 await roofView(page,'Geometry').click();
 await expect(width).toHaveValue('45');
 await width.fill('40');
 await width.press('Enter');
 await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
 const generator=page.locator('section').filter({has:page.getByRole('heading',{name:'Roof assembly configuration',exact:true})});
 await generator.getByLabel('Configuration').selectOption('gable');
 await generator.getByLabel('Pitch rise per 12').fill('6');
 await generator.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(generator.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 for(const view of ['Construction','Quantities','Geometry'] as const)await roofView(page,view).click();
 await expect(generator.getByLabel('Configuration')).toHaveValue('gable');
 await expect(generator.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 await generator.getByRole('button',{name:'Cancel',exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(before));
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 await expect(entities(page)).toHaveCount(1);
});

test('B1 quantities keep covering, deductions and equivalents separate and independent of rates and waste',async ({page})=>{
 const doc=await roofSnapshot(page);
 const [roof]=doc.workspaces.filter(workspace=>workspace.type==='roof');
 const rectanglePoints=(x:number,y:number,width:number,height:number)=>[
  {x,y},{x:x+width,y},{x:x+width,y:y+height},{x,y:y+height},
 ];
 const identity=(id:string)=>({id,physicalId:id,assemblyId:id,source:{reference:'Synthetic roof plan'}});
 roof.measurements=[
  {...identity('p'),kind:'roofPlane',polygon:rectanglePoints(0,0,40,30),pitchRise:6,slopeDegrees:90,elevationFt:null},
  {...identity('o'),kind:'roofOpening',polygon:rectanglePoints(2,2,4,5),planeId:'p',deduction:'included'},
  {...identity('x'),kind:'roofOpening',polygon:rectanglePoints(10,2,3,3),planeId:'p',deduction:'excluded'},
 ];
 const reopen=async (project:ProjectDocument)=>{
  page.once('dialog',async dialog=>{
   if(dialog.type()==='confirm')await dialog.accept();
   else await dialog.dismiss();
  });
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
   name:'synthetic-roof.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
  });
  await roofView(page,'Quantities').click();
  await expect(page.getByLabel('Quantity scope').locator('option[value^="entity:"]')).toHaveCount(3);
 };
 await reopen(doc);
 const measured=page.getByRole('region',{name:'Measured construction requirements'});
 const reference=page.getByRole('region',{name:'Geometry and measurement references'});
 const equivalent=page.getByRole('region',{name:'Informational equivalents'});
 await expect(measured).toContainText('Net covering1319.28 SF');
 await expect(measured).toContainText('Covering product unspecified');
 await expect(reference).toContainText('Gross sloped area1341.64 SF');
 await expect(reference).toContainText('Opening deductions22.36 SF');
 await expect(equivalent).toContainText('Roofing squares: 13.19 SQ');
 await page.getByText('Explicit exclusions',{exact:true}).click();
 await expect(page.getByText(/excluded from covering deductions/)).toBeVisible();
 const before=await measured.innerText();
 const originalRates=doc.settings.costRates??{};
 await reopen({...doc,settings:{...doc.settings,wasteFactorPercentage:35,costRates:{
  ...originalRates,insulationClosedCellRoofPerBf:{material:80,labor:120},
 } as ProjectDocument['settings']['costRates']}});
 expect(await measured.innerText()).toBe(before);
 const reopened=await roofSnapshot(page);
 expect(roofOf(reopened)).toEqual(roof.measurements);
 expect(reopened.settings.wasteFactorPercentage).toBe(35);
 expect(reopened.settings.costRates?.insulationClosedCellRoofPerBf).toEqual({material:80,labor:120});
 const pick=page.getByLabel('Quantity scope');
 await pick.selectOption('entity:x');
 await expect(page.getByText('Parent plane: Roof plane 1',{exact:true})).toBeVisible();
 await expect(page.getByText('Projected opening geometry: 9.00 SF',{exact:true})).toBeVisible();
 await expect(page.getByText('Deduction treatment: excluded',{exact:true})).toBeVisible();
 await expect(page.getByText(/Individual sloped deduction is unavailable/)).toBeVisible();
 await expect(reference).toHaveCount(0);
 await pick.selectOption('entity:p');
 await expect(reference).toContainText('Opening deductions22.36 SF');
});

test('B1 bulk preview rejects a source edit after switching views',async ({page})=>{
 await r4Hip(page);
 await selectR4Assembly(page);
 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await bulk.getByLabel('Bulk fascia').selectOption('included');
 await bulk.getByRole('button',{name:'Preview assignments'}).click();
 await roofView(page,'Geometry').click();
 await page.getByLabel('Select roof entity').selectOption({index:1});
 await expect(bulk.getByRole('button',{name:'Apply assignments'})).toHaveCount(0);
 await page.getByText('Advanced geometry and source',{exact:true}).click();
 await page.getByLabel('Source reference').fill('Revised synthetic plan');
 await page.getByLabel('Source reference').press('Tab');
 const changed=roofOf(await roofSnapshot(page));
 expect(changed[0].source.reference).toBe('Revised synthetic plan');
 await roofView(page,'Construction').click();
 await selectR4Assembly(page);
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await expect(bulk.getByLabel('Bulk fascia')).toHaveValue('unspecified');
 await expect(bulk.getByRole('button',{name:'Preview assignments'})).toBeDisabled();
 await expect(bulk.getByText(/Assignments applied to/)).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(changed);
});

test('R2 plane tools reset interrupted traces and preserve other Roof drawing modes',async ({page})=>{
 const rectangleTool=page.getByRole('button',{name:'Rectangular roof plane',exact:true});
 const polygonTool=page.getByRole('button',{name:'Polygon roof plane',exact:true});
 await rectangleTool.click();
 await clickCanvas(page,180,180);
 await polygonTool.click();
 await expect(polygonTool).toHaveAttribute('aria-pressed','true');
 await expect(page.getByLabel('Roof drawing mode')).toHaveCount(0);
 await clickCanvas(page,250,250);
 await expect(entities(page)).toHaveCount(1);
 await rectangleTool.click();
 await clickCanvas(page,250,250);
 await clickCanvas(page,550,450);
 await dimensions(page,'40,30');
 await area(page,'1200.00');
 for(const label of ['Roof opening','Soffit area','Insulation area']){
  await page.getByRole('button',{name:label,exact:true}).click();
  const mode=page.getByLabel('Roof drawing mode');
  await mode.selectOption('polygon');
  await expect(mode).toHaveValue('polygon');
  await mode.selectOption('rectangle');
  await expect(mode).toHaveValue('rectangle');
 }
 const specialist=page.getByText('Specialist Drawing Tools',{exact:true});
 await specialist.click();
 await page.getByRole('button',{name:'Edit vertex',exact:true}).click();
 await page.getByText('Specialist Drawing Tools · Edit vertex active',{exact:true}).click();
 await expect(page.getByText('Specialist Drawing Tools · Edit vertex active',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Edit vertex',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Classify edge',exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toHaveLength(1);
});

test('R2 traced assembly configures in the inspector and only Apply commits the corrected perimeter',async ({page})=>{
 await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
 await clickCanvas(page,250,250);
 await clickCanvas(page,550,450);
 await dimensions(page,'40,30');
 const panel=page.getByRole('complementary').filter({has:roofView(page,'Construction')})
  .getByRole('region',{name:'Roof assembly configuration'});
 await expect(panel).toBeVisible();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 await panel.getByLabel('Configuration').selectOption('gable');
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeDisabled();
 await panel.getByLabel('Configuration').selectOption('hip');
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await roofView(page,'Quantities').click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 await expect(page.getByRole('region',{name:'Roof assembly configuration'})).toHaveCount(0);
 const result=roofOf(await roofSnapshot(page));
 expect(result).toHaveLength(13);
 await roofView(page,'Quantities').click();
 const references=page.getByRole('region',{name:'Geometry and measurement references'});
 for(const expected of ['Projected gross area1200.00 SF','Gross sloped area1341.64 SF','eave edge length140.00 LF','hip edge length90.00 LF','ridge edge length10.00 LF']){
  await expect(references).toContainText(expected);
 }
 await expect(page.getByRole('region',{name:'Measured construction requirements'})).toContainText('Net covering1341.64 SF');
 await expect(page.getByRole('region',{name:'Informational equivalents'})).toContainText('13.42 SQ');
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(result);
});

test('R2 selected rectangle rejects Apply after the source changes',async ({page})=>{
 await rectangle(page);
 await page.getByRole('button',{name:'6:12',exact:true}).click();
 await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
 const panel=page.getByRole('region',{name:'Roof assembly configuration'});
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 await page.getByRole('region',{name:'Selected roof construction'}).getByRole('button',{name:'8:12',exact:true}).click();
 const changed=roofOf(await roofSnapshot(page));
 expect(changed[0]).toMatchObject({kind:'roofPlane',pitchRise:8});
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 await expect(panel.getByRole('alert')).toContainText('Selected roof geometry changed');
 expect(roofOf(await roofSnapshot(page))).toEqual(changed);
 await panel.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(panel).toHaveCount(0);
});

async function polygonAssembly(page:Page, snap = true) {
 const tool=page.getByRole('button',{name:'Create roof assembly',exact:true});
 await tool.click();
 const panel=page.getByRole('region',{name:'Roof assembly perimeter'});
 await expect(panel.getByLabel('Perimeter mode')).toHaveValue('rectangle');
 await panel.getByLabel('Perimeter mode').selectOption('polygon');
 await expect(panel.getByText(/Uniform-pitch hip roof/)).toBeVisible();
 if(snap){
  await page.getByTitle('1 Foot Snap (12")',{exact:true}).click();
  const off=page.getByTitle('Grid Snap: OFF (Node snap remains active)',{exact:true});
  if(await off.count())await off.click();
 }
 return panel;
}
async function moveRoofCursor(page:Page,x:number,y:number){
 const box=await page.locator('canvas').first().boundingBox();
 if(!box)throw Error('Roof canvas not visible');
 await page.mouse.move(box.x+x,box.y+y);
}
function roofTrackingPaint(page:Page,x:number,y:number,guide=false){
 return page.locator('canvas').first().evaluate((canvas:HTMLCanvasElement,{x,y,guide})=>{
  const ratio=canvas.width/canvas.getBoundingClientRect().width;
  const pixels=canvas.getContext('2d')!.getImageData((x-8)*ratio,(y-8)*ratio,16*ratio,16*ratio).data;
  for(let i=0;i<pixels.length;i+=4){
   // Thin horizontal dashes can cover only part of a pixel. The guide probe uses an area clear of roof edges.
   if(pixels[i]<46&&pixels[i+1]>(guide?150:196)&&pixels[i+2]>(guide?177:218))return true;
  }
  return false;
 },{x,y,guide});
}
async function expectAcquiredRoofReference(page:Page,x:number,y:number){
 await expect.poll(()=>roofTrackingPaint(page,x,y)).toBe(true);
}

test('OST alignment to the starting vertex does not close an exact Roof perimeter',async ({page})=>{
 const panel=await polygonAssembly(page,false);
 const gridOn=page.getByTitle('Grid Snap: ON (Node snap remains active)',{exact:true});
 if(await gridOn.count())await gridOn.click();
 for(const [x,y] of [[248,246],[488,246],[488,438],[248,438]])await clickCanvas(page,x,y);
 await moveRoofCursor(page,248,246);
 await expectAcquiredRoofReference(page,248,246);
 // Release the directly snapped endpoint, then approach within tracking range on the y axis only.
 await moveRoofCursor(page,280,272);
 await clickCanvas(page,259,257);
 await expect(page.getByRole('alert')).toContainText('This vertex already exists.');
 await expect(panel.getByRole('button',{name:'Preview',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Preview',exact:true})).toBeVisible();
});

test('OST acquires an exact draft endpoint and uses its ordinate through Preview and Apply',async ({page})=>{
 const panel=await polygonAssembly(page,false);
 const gridOn=page.getByTitle('Grid Snap: ON (Node snap remains active)',{exact:true});
 if(await gridOn.count())await gridOn.click();
 await clickCanvas(page,248,246);
 await moveRoofCursor(page,327,246);
 await dimensions(page,'1 m');
 await clickCanvas(page,327,342);
 await clickCanvas(page,440,342);
 await clickCanvas(page,440,438);
 await moveRoofCursor(page,327,246);
 await expectAcquiredRoofReference(page,327,246);
 await clickCanvas(page,335,438);
 await clickCanvas(page,327,534);
 await clickCanvas(page,248,534);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('8 roof planes');
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 const committed=roofOf(await roofSnapshot(page));
 const projected=measureRoof('r',committed).rows.reduce((sum,row)=>
  sum+(row.status==='measured'&&row.code==='roof.projected'?row.quantity:0),0);
 expect(projected).toBeCloseTo(32+8*(1250/381),8);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
});

test('OST hold-S restores stationary placement and tracking works for a specialist vertex destination',async ({page})=>{
 const gridOn=page.getByTitle('Grid Snap: ON (Node snap remains active)',{exact:true});
 if(await gridOn.count())await gridOn.click();
 await rectangle(page);
 await page.getByRole('button',{name:'Rectangular roof plane',exact:true}).click();
 await clickCanvas(page,100,180);
 await moveRoofCursor(page,250,250);
 await expectAcquiredRoofReference(page,250,250);
 await moveRoofCursor(page,180,258);
 const live=page.getByLabel('Live drafting dimensions');
 const off=page.getByText('Snaps temporarily off',{exact:true});
 await expect(live).toHaveText('Live: 3.33 × 2.92 ft');
 await page.keyboard.press('Shift+s');
 await expect(off).toHaveCount(0);
 await page.keyboard.down('s');
 await expect(off).toBeVisible();
 await expect(live).toHaveText('Live: 3.33 × 3.25 ft');
 await page.keyboard.up('s');
 await expect(live).toHaveText('Live: 3.33 × 2.92 ft');
 await expect.poll(()=>roofTrackingPaint(page,215,250,true)).toBe(true);
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await expect.poll(()=>roofTrackingPaint(page,215,250,true)).toBe(false);
 await expect.poll(()=>roofTrackingPaint(page,250,250)).toBe(false);
 await expect(live).toHaveText('Live: 3.33 × 2.92 ft');
 await moveRoofCursor(page,250,250);
 await expectAcquiredRoofReference(page,250,250);
 await moveRoofCursor(page,180,258);
 await expect(live).toHaveText('Live: 3.33 × 2.92 ft');
 await page.keyboard.down('s');
 await expect(off).toBeVisible();
 await page.evaluate(()=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:true});
  try{document.dispatchEvent(new Event('visibilitychange'));}
  finally{Reflect.deleteProperty(document,'hidden');}
 });
 await expect(off).toHaveCount(0);
 await expect(live).toHaveText('Live: 3.33 × 3.25 ft');
 await expect.poll(()=>roofTrackingPaint(page,215,250,true)).toBe(false);
 await expect.poll(()=>roofTrackingPaint(page,250,250)).toBe(false);
 await page.keyboard.up('s');
 const field=page.getByLabel('Dimensions',{exact:true});
 await field.focus();
 await field.press('s');
 await expect(field).toHaveValue('s');
 await expect(off).toHaveCount(0);
 await field.blur();
 await moveRoofCursor(page,250,250);
 await expectAcquiredRoofReference(page,250,250);
 await clickCanvas(page,180,258);
 const planes=roofOf(await roofSnapshot(page)).filter(entity=>entity.kind==='roofPlane');
 expect(planes).toHaveLength(2);
 expect(planes[1].polygon[2].y).toBe(planes[0].polygon[0].y);
 await page.getByText('Specialist Drawing Tools',{exact:true}).click();
 await page.getByRole('button',{name:'Edit vertex',exact:true}).click();
 await expect(page.getByText('Hold S to bypass snaps',{exact:true})).toHaveCount(0);
 await clickCanvas(page,180,180);
 await page.keyboard.down('s');
 await expect(off).toBeVisible();
 await page.keyboard.up('s');
 await moveRoofCursor(page,250,250);
 await expectAcquiredRoofReference(page,250,250);
 await clickCanvas(page,242,200);
 const moved=roofOf(await roofSnapshot(page)).filter(entity=>entity.kind==='roofPlane');
 expect(moved[1].polygon[1].x).toBe(planes[0].polygon[0].x);
 expect(moved[1].polygon[1].y).not.toBe(planes[1].polygon[1].y);
});

test('OST hold-S commits an off-grid corner and restores grid snapping for the next placement',async ({page})=>{
 await page.getByTitle('1 Foot Snap (12")',{exact:true}).click();
 const gridOff=page.getByTitle('Grid Snap: OFF (Node snap remains active)',{exact:true});
 if(await gridOff.count())await gridOff.click();
 const tool=page.getByRole('button',{name:'Rectangular roof plane',exact:true});
 const live=page.getByLabel('Live drafting dimensions');
 await tool.click();
 await clickCanvas(page,248,246);
 await moveRoofCursor(page,323,329);
 await expect(live).toHaveText('Live: 3.00 × 3.00 ft');
 await page.keyboard.down('s');
 await expect(page.getByText('Snaps temporarily off',{exact:true})).toBeVisible();
 await clickCanvas(page,323,329);
 await page.keyboard.up('s');
 const [plane]=roofOf(await roofSnapshot(page));
 expect(plane.kind).toBe('roofPlane');
 if(plane.kind!=='roofPlane')throw Error('Expected a committed roof plane');
 expect(plane.polygon[2].x-plane.polygon[0].x).toBeCloseTo(75/24,8);
 expect(plane.polygon[2].y-plane.polygon[0].y).toBeCloseTo(83/24,8);
 await tool.click();
 await clickCanvas(page,440,246);
 await moveRoofCursor(page,515,329);
 await expect(live).toHaveText('Live: 3.00 × 3.00 ft');
 await clickCanvas(page,515,329);
 const planes=roofOf(await roofSnapshot(page)).filter(entity=>entity.kind==='roofPlane');
 expect(planes).toHaveLength(2);
 expect(planes[1].polygon[2].x-planes[1].polygon[0].x).toBe(3);
 expect(planes[1].polygon[2].y-planes[1].polygon[0].y).toBe(3);
});

async function traceExactRoofL(page:Page){
 for(let i=0;i<4;i++)await page.getByTitle('Zoom Out',{exact:true}).click();
 await clickCanvas(page,250,180);
 for(const [x,y,value] of [[410,180,'40'],[706,290,'20'],[600,408,'20'],[478,520,'20'],[365,636,'20']] as const){
  await moveRoofCursor(page,x,y);
  await dimensions(page,value);
 }
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
}

test('I3 traces, previews and atomically applies the analytical L roof',async ({page})=>{
 const panel=await polygonAssembly(page);
 await traceExactRoofL(page);
 const pitch=panel.getByLabel('Pitch rise per 12');
 await expect(pitch).toHaveValue('6');
 await pitch.fill('');
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('alert')).toContainText('Enter a positive roof pitch');
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('6 roof planes');
 await expect(panel.getByText('Valleys',{exact:true})).toBeVisible();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await roofView(page,'Quantities').click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 await expect(page.getByRole('region',{name:'Measured construction requirements'})).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 const committed=roofOf(await roofSnapshot(page));
 expect(committed).toHaveLength(20);
 expect(committed.every(e=>!e.id.includes('polygon-preview:'))).toBeTruthy();
 expect(new Set(committed.map(e=>'roofGroupId' in e?e.roofGroupId:undefined)).size).toBe(1);
 await roofView(page,'Quantities').click();
 const references=page.getByRole('region',{name:'Geometry and measurement references'});
 for(const expected of ['Projected gross area1200.00 SF','Gross sloped area1341.64 SF','eave edge length160.00 LF','hip edge length75.00 LF','valley edge length15.00 LF','ridge edge length40.00 LF']){
  await expect(references).toContainText(expected);
 }
 await expect(page.getByRole('region',{name:'Measured construction requirements'})).toContainText('Net covering1341.64 SF');
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(committed);
});

test('I3 corrects perimeter closure and invalidates preview on pitch and outline changes',async ({page})=>{
 const panel=await polygonAssembly(page);
 for(const [x,y] of [[250,250],[490,250],[490,490],[370,490]] as const)await clickCanvas(page,x,y);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('closing segment must be horizontal or vertical');
 await panel.getByRole('button',{name:'Remove last corner'}).click();
 await clickCanvas(page,250,490);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 await panel.getByRole('button',{name:'8:12',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeDisabled();
 const pitch=panel.getByLabel('Pitch rise per 12');
 await pitch.fill('0.005');
 await expect(pitch).toHaveValue('0.005');
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 await panel.getByRole('button',{name:'Edit perimeter'}).click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toHaveCount(0);
 await panel.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(panel).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
});

test('I3 draft survives declined interruption and explicit cancellation leaves no preview',async ({page})=>{
 const panel=await polygonAssembly(page);
 await clickCanvas(page,250,250);
 const tool=page.getByRole('button',{name:'Rectangular roof plane',exact:true});
 page.once('dialog',dialog=>dialog.dismiss());
 await tool.click();
 await expect(panel.getByRole('button',{name:'Remove last corner'})).toBeVisible();
 for(const [x,y] of [[490,250],[490,490],[250,490]] as const)await clickCanvas(page,x,y);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('Uncommitted preview');
 await panel.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(panel).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
});

test('I3 preserves fractional and metric dimensions and invalidates on committed Roof changes',async ({page})=>{
 await rectangle(page);
 const original=roofOf(await roofSnapshot(page));
 const panel=await polygonAssembly(page);
 await clickCanvas(page,680,180);
 await moveRoofCursor(page,825,180);
 await dimensions(page,`10' 6"`);
 await page.getByRole('button',{name:'Metric (m)',exact:true}).click();
 const field=page.getByRole('textbox',{name:'Dimensions',exact:true});
 await moveRoofCursor(page,900,300);
 await field.fill('3.048');
 await field.press('Enter');
 await field.press('Escape');
 await moveRoofCursor(page,810,420);
 await dimensions(page,'3.2004');
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 const imperial=page.getByRole('button',{name:'Imperial (ft/in)',exact:true});
 await imperial.click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 expect(roofOf(await roofSnapshot(page))).toEqual(original);
 await page.getByLabel('Select roof entity').selectOption(original[0].id);
 await page.getByRole('region',{name:'Selected roof construction'}).getByRole('button',{name:'Delete selected',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeDisabled();
 await expect(panel.getByRole('alert')).toContainText('Preview the assembly again');
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 await roofView(page,'Quantities').click();
 await expect(page.getByRole('region',{name:'Geometry and measurement references'})).toContainText('Projected gross area105.00 SF');
});

test('I3 rejects overlapping preview and confirms workspace interruption',async ({page})=>{
 await rectangle(page);
 const original=roofOf(await roofSnapshot(page));
 const panel=await polygonAssembly(page);
 for(const [x,y] of [[300,300],[500,300],[500,400],[300,400]] as const)await clickCanvas(page,x,y);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('alert')).toContainText('conflicts with existing Roof construction');
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeDisabled();
 const group=page.getByRole('group',{name:'Select workspace'});
 page.once('dialog',dialog=>dialog.dismiss());
 await group.getByRole('button',{name:/^Floor:/}).first().click();
 await expect(panel).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toEqual(original);
 page.once('dialog',dialog=>dialog.accept());
 await group.getByRole('button',{name:/^Floor:/}).first().click();
 await expect(panel).toHaveCount(0);
 await group.getByRole('button',{name:/Synthetic roof/}).click();
 await expect(panel).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(original);
});

test('I3 requires perimeter reconfirmation after importing a changed calibration source',async ({page})=>{
 const panel=await polygonAssembly(page);
 for(const [x,y] of [[250,250],[490,250],[490,490],[250,490]] as const)await clickCanvas(page,x,y);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('Uncommitted preview');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=','base64');
 await page.locator('[title="Import Blueprint / Floor Plan Image or PDF"] input[type=file]').setInputFiles({
  name:'synthetic.png',mimeType:'image/png',buffer:png,
 });
 await expect(panel.getByRole('button',{name:'Preview',exact:true})).toBeDisabled();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeDisabled();
 await expect(panel.getByRole('status')).toHaveCount(0);
 await panel.getByRole('button',{name:'Confirm perimeter after calibration'}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('Uncommitted preview');
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
});

test('I3 confirms perimeter-mode interruption and can cancel before Preview',async ({page})=>{
 const panel=await polygonAssembly(page);
 await clickCanvas(page,250,250);
 page.once('dialog',dialog=>dialog.dismiss());
 await panel.getByLabel('Perimeter mode').selectOption('rectangle');
 await expect(panel.getByLabel('Perimeter mode')).toHaveValue('polygon');
 await expect(panel.getByRole('button',{name:'Remove last corner'})).toBeVisible();
 await panel.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(panel).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
});


const obs20=JSON.parse(readFileSync('tests/fixtures/polygon-roof/obs20.json','utf8')) as {
 positives:{name:string;ring:[number,number][];expected:Record<string,number>}[];
};

async function c1aPreview(page:Page,points:readonly (readonly [number,number])[]) {
 const panel=await polygonAssembly(page,false);
 const enabled=page.getByTitle('Grid Snap: ON (Node snap remains active)',{exact:true});
 if(await enabled.count())await enabled.click();
 for(const [x,y] of points)await clickCanvas(page,x,y);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 return panel;
}

function assertC1aAssembly(entities:RoofEntity[],fixtureName:string) {
 const fixture=obs20.positives.find(f=>f.name===fixtureName)!;
 const edges=entities.filter(e=>e.kind==='roofEdge'&&e.edgeType==='eave');
 expect(new Set(edges.flatMap(e=>e.kind==='roofEdge'?[JSON.stringify([e.start.x,e.start.y]),JSON.stringify([e.end.x,e.end.y])]:[])))
  .toEqual(new Set(fixture.ring.map(point=>JSON.stringify(point))));
 const totals=measureRoof('synthetic',entities).rows;
 for(const [code,expected] of Object.entries(fixture.expected)){
  const actual=totals.reduce((total,row)=>total+(row.status==='measured'&&row.code===code?row.quantity:0),0);
  expect(actual,code).toBeCloseTo(expected,7);
 }
}

test('C1A original off-grid Preview, freshness and atomic Apply preserve measures and identities',async ({page},testInfo)=>{
 const before=roofOf(await roofSnapshot(page));
 const undo=page.getByTitle('Undo (Ctrl+Z)',{exact:true});
 const canUndo=await undo.isEnabled();
 const panel=await c1aPreview(page,[[250,250],[490,250],[490,430],[250,430]]);
 const preview=panel.getByRole('button',{name:'Preview',exact:true});
 const apply=panel.getByRole('button',{name:'Apply',exact:true});
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 await preview.click();
 await roofView(page,'Quantities').click();
 await expect(page.getByRole('region',{name:'Measured construction requirements'})).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
 expect(await undo.isEnabled()).toBe(canUndo);
 await page.screenshot({path:testInfo.outputPath('off-grid-preview.png')});
 await panel.getByRole('button',{name:'8:12',exact:true}).click();
 await expect(apply).toBeDisabled();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await preview.click();
 await apply.click();
 const committed=roofOf(await roofSnapshot(page));
 assertC1aAssembly(committed,'original');
 expect(committed.every(e=>/^[0-9a-f-]{36}$/i.test(e.id)&&e.physicalId===e.id&&e.assemblyId===e.id)).toBe(true);
 await roofView(page,'Quantities').click();
 await expect(page.getByRole('region',{name:'Geometry and measurement references'})).toContainText('Projected gross area75.00 SF');
 await expect(page.getByRole('region',{name:'Measured construction requirements'})).toContainText('Net covering83.85 SF');
 await undo.click();
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(committed);
});

function c1aSyntheticPdf(){
 const stream='2 w 0 0 0 RG 85 150 240 180 re S\n';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 480] /Resources << >> /Contents 4 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
 let contents='%PDF-1.4\n', offsets=[0];
 objs.forEach((o,i)=>{offsets.push(contents.length);contents+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
 const xref=contents.length;
 return Buffer.from(contents+'xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
}

test('C1A traces, previews and applies an off-grid perimeter over a calibrated PDF',async ({page},testInfo)=>{
 await page.getByTitle('Import Blueprint / Floor Plan Image or PDF').locator('input').setInputFiles({
  name:'obs20-synthetic.pdf',mimeType:'application/pdf',buffer:c1aSyntheticPdf(),
 });
 const underlay=async ()=>(await roofSnapshot(page)).workspaces.find(w=>w.type==='roof')!.geometry.underlay!;
 await expect(page.getByTitle('Open Blueprint Underlay Settings')).toBeVisible();
 expect((await underlay()).feetPerPixel).toBe(0.01);
 // Keep canvas height at the original 869px baseline after removing the obsolete pre-C.2 preview banner so Zoom to Fit hits the exact calibrated PDF fixture coordinates.
 const box=await page.locator('canvas').first().boundingBox();
 if(box&&box.height>869)await page.setViewportSize({width:1600,height:Math.round(1000-(box.height-869))});
 const fit=page.getByTitle('Zoom to Fit',{exact:true});
 await fit.click();
 await page.getByRole('button',{name:'Tape Measure',exact:true}).click();
 await page.getByRole('button',{name:'Underlay Reference (Unsnapped)',exact:true}).click();
 await clickCanvas(page,329,328);
 await clickCanvas(page,614,328);
 await page.getByRole('button',{name:'Calibrate Underlay…',exact:true}).click();
 const review=page.getByRole('region',{name:'Underlay scale calibration review'});
 await review.getByLabel('Known drawing distance').fill('19');
 await review.getByRole('button',{name:'Apply Scale',exact:true}).click();
 const calibration=await underlay();
 expect(calibration.feetPerPixel).toBeCloseTo(0.009469871794871795,14);
 await fit.click();
 const panel=await c1aPreview(page,[[277,329],[557,329],[557,540],[277,540]]);
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await page.screenshot({path:testInfo.outputPath('calibrated-pdf-preview.png')});
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 assertC1aAssembly(roofOf(await roofSnapshot(page)),'calibrated PDF');
 await roofView(page,'Quantities').click();
 await expect(page.getByRole('region',{name:'Geometry and measurement references'})).toContainText('Projected gross area269.41 SF');
});

test('C1A keeps the symmetric off-grid L near-event rejection',async ({page})=>{
 const before=roofOf(await roofSnapshot(page));
 const panel=await c1aPreview(page,[[250,250],[730,250],[730,490],[490,490],[490,730],[250,730]]);
 await expect(panel.getByRole('alert')).toContainText('closely spaced roof intersections');
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeDisabled();
 await expect(panel.getByRole('button',{name:'Edit perimeter',exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
});

test('I3 confirms project interruption and clears the preview on project replacement', async ({page})=>{
 const panel=await polygonAssembly(page);
 for(const [x,y] of [[250,250],[490,250],[490,490],[250,490]] as const)await clickCanvas(page,x,y);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 const before=await roofSnapshot(page);
 const newProject=page.getByTitle('Start New Project',{exact:true});
 page.once('dialog',async dialog=>{
  expect(dialog.message()).toContain('polygon roof assembly draft');
  await dialog.dismiss();
 });
 await newProject.click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toBeEnabled();
 expect((await roofSnapshot(page)).workspaces).toEqual(before.workspaces);
 const acceptDialog=(dialog:import('@playwright/test').Dialog)=>dialog.accept();
 page.on('dialog',acceptDialog);
 await newProject.click();
 await expect(panel).toHaveCount(0);
 page.off('dialog',acceptDialog);
 expect((await roofSnapshot(page)).workspaces.some(workspace=>workspace.type==='roof')).toBe(false);
});

test('C1B closes the captured off-grid rectangle with cross-unit dimensions and a final length',async ({page},testInfo)=>{
 const panel=await polygonAssembly(page,false);
 const gridOn=page.getByTitle('Grid Snap: ON (Node snap remains active)',{exact:true});
 if(await gridOn.count())await gridOn.click();
 const field=page.getByRole('textbox',{name:'Dimensions',exact:true});
 const enter=async(x:number,y:number,value:string)=>{
  await moveRoofCursor(page,x,y);
  await field.fill(value);
  await field.press('Enter');
 };
 await clickCanvas(page,250,250);
 await moveRoofCursor(page,490,250);
 await dimensions(page,'10');
 await enter(490,430,'7.5');
 await moveRoofCursor(page,250,430);
 await field.fill('99');
 await page.getByRole('button',{name:'Metric (m)',exact:true}).click();
 await expect(field).toHaveValue('');
 await enter(250,430,'3.048');
 await enter(250,250,'89 in');
 await expect(page.getByRole('alert')).toContainText('closing dimension does not reach');
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await enter(250,250,'90 in');
 await expect(panel.getByLabel('Pitch rise per 12')).toHaveCount(0);
 await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 await page.screenshot({path:testInfo.outputPath('keyboard-closure-preview.png')});
 await panel.getByRole('button',{name:'Edit perimeter',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Apply',exact:true})).toHaveCount(0);
 await clickCanvas(page,250,250);
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 await expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 const entities=roofOf(await roofSnapshot(page));
 const projected=measureRoof('r',entities).rows.reduce((total,r)=>total+(r.status==='measured'&&r.code==='roof.projected'?r.quantity:0),0);
 expect(projected).toBeCloseTo(75,8);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(entities);
});

test('C1B D09 and oversized input preserve the draft and committed state',async ({page})=>{
 const baseline=roofOf(await roofSnapshot(page));
 const panel=await polygonAssembly(page,false);
 const field=page.getByRole('textbox',{name:'Dimensions',exact:true});
 await clickCanvas(page,250,250);
 await moveRoofCursor(page,490,250);
 await field.fill(`0' 0.0 108086391056891940/9007199254740995"`);
 await field.press('Enter');
 await expect(page.getByRole('alert')).toContainText('must be less than 12');
 await field.fill('10');
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 await page.evaluate(text=>navigator.clipboard.writeText(text),'1'.repeat(257));
 await field.press('Control+V');
 await expect(page.getByRole('alert')).toContainText('too long or precise');
 await field.press('Enter');
 await expect(page.getByRole('alert')).toContainText('too long or precise');
 expect(roofOf(await roofSnapshot(page))).toEqual(baseline);
 await panel.getByRole('button',{name:'Remove last corner',exact:true}).click();
 await expect(panel.getByRole('button',{name:'Remove last corner',exact:true})).toHaveCount(0);
 await expect(field).toBeDisabled();
});

test('C1B continues from an exact off-grid ordinate using pointer alignment',async ({page})=>{
 const panel=await polygonAssembly(page,false);
 const grid=page.getByTitle('Grid Snap: ON (Node snap remains active)',{exact:true});
 if(await grid.count())await grid.click();
 await clickCanvas(page,250,250);
 await clickCanvas(page,490,250);
 await moveRoofCursor(page,490,380);
 await dimensions(page,'61 in');
 // The exact inherited axis is 61/12 ft from the first side. The mouse
 // selects only the along-axis ordinate of the next corner.
 await clickCanvas(page,250,372);
 await clickCanvas(page,250,250);
 await panel.getByRole('button',{name:'6:12',exact:true}).click();
 await panel.getByRole('button',{name:'Preview',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('4 roof planes');
 await panel.getByRole('button',{name:'Apply',exact:true}).click();
 const entities=roofOf(await roofSnapshot(page));
 const area=measureRoof('r',entities).rows.reduce((sum,row)=>sum+(row.status==='measured'&&row.code==='roof.projected'?row.quantity:0),0);
 expect(area).toBeCloseTo(10*61/12,8);
});

test('C1B changing exact evidence invalidates Preview even when the world perimeter is identical',async ({page})=>{
 const panel=await polygonAssembly(page,false);
 const grid=page.getByTitle('Grid Snap: ON (Node snap remains active)',{exact:true});
 if(await grid.count())await grid.click();
 const field=page.getByRole('textbox',{name:'Dimensions',exact:true});
 const button=(name:string)=>panel.getByRole('button',{name,exact:true});
 const trace=async(width:string)=>{
  await moveRoofCursor(page,490,250);
  await field.fill(width);
  await field.press('Enter');
  await clickCanvas(page,490,430);
  await moveRoofCursor(page,250,430);
  await field.fill(width);
  await field.press('Enter');
  await page.getByRole('button',{name:'Close perimeter',exact:true}).click();
 };
 await clickCanvas(page,250,250);
 await trace('10');
 await button('6:12').click();
 await button('Preview').click();
 await expect(button('Apply')).toBeEnabled();
 await button('Edit perimeter').click();
 for(let i=0;i<3;i++)await button('Remove last corner').click();
 await trace('10.0000000000000001');
 await expect(button('Apply')).toBeDisabled();
 expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
 await button('Preview').click();
 await button('Apply').click();
 assertC1aAssembly(roofOf(await roofSnapshot(page)),'original');
});

test('C2A-P exact dimensional L previews and applies through the existing Roof transaction', async ({page}, testInfo) => {
  const panel = await polygonAssembly(page, false);
  const grid = page.getByTitle('Grid Snap: ON (Node snap remains active)', {exact:true});
  if (await grid.count()) await grid.click();
  const field = page.getByRole('textbox', {name:'Dimensions', exact:true});
  const button = (name: string) => panel.getByRole('button', {name, exact:true});
  await clickCanvas(page, 250, 250);
  // Captured Q02 perimeter, entered as confirmed dimensions from the off-grid anchor.
  for (const [x,y,length] of [[730,250,'20'],[730,490,'10'],[490,490,'10'],[490,730,'10'],[250,730,'10']] as const) {
    await moveRoofCursor(page,x,y);
    await field.fill(length);
    await field.press('Enter');
  }
  await page.getByRole('button', {name:'Close perimeter', exact:true}).click();
  await button('6:12').click();
  const timings = [];
  const warmups = 3;
  for (let run = 0; run < warmups + 10; run++) {
    const pitch = run % 2 === 0 ? '6:12' : '8:12';
    await button(pitch).click();
    // Start on the actual Preview click, finish when the rendered status appears.
    await panel.evaluate(element => {
      const samples: number[] = [];
      let start = Infinity;
      let end = Infinity;
      const collect = (entries: PerformanceEntry[]) => {
        for (const entry of entries) {
          if (entry.startTime <= end && entry.startTime + entry.duration >= start) samples.push(entry.duration);
        }
      };
      const observer = new PerformanceObserver(list => collect(list.getEntries()));
      if (PerformanceObserver.supportedEntryTypes.includes('longtask')) observer.observe({entryTypes:['longtask']});
      const result = new Promise<{elapsed:number; longTasks:number[]; supported:boolean}>(resolve => {
        const mutations = new MutationObserver(() => {
          if (!element.querySelector('[role=status]')?.textContent?.includes('6 roof planes') || !Number.isFinite(start)) return;
          end = performance.now();
          mutations.disconnect();
          requestAnimationFrame(() => requestAnimationFrame(() => {
            collect(observer.takeRecords());
            observer.disconnect();
            resolve({elapsed:end-start,longTasks:samples,supported:PerformanceObserver.supportedEntryTypes.includes('longtask')});
          }));
        });
        mutations.observe(element,{childList:true,subtree:true,characterData:true});
        const preview = [...element.querySelectorAll('button')].find(button => button.textContent === 'Preview')!;
        preview.addEventListener('click',() => {start = performance.now();},{capture:true,once:true});
      });
      Reflect.set(element,'c2aTestTiming',result);
    });
    await button('Preview').click();
    await expect(panel.getByRole('status')).toContainText('6 roof planes');
    timings.push(await panel.evaluate(element => Reflect.get(element,'c2aTestTiming')));
  }
  const settled = timings.slice(warmups);
  await testInfo.attach('dimensional-l-preview-timing', {
    contentType:'application/json',
    body:JSON.stringify({warmups,timings},null,2),
  });
  const ordered = settled.map(sample => sample.elapsed).sort((a,b) => a-b);
  expect(ordered[Math.ceil(ordered.length * 0.95) - 1]).toBeLessThan(150);
  expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
  await page.screenshot({path:testInfo.outputPath('dimensional-l-preview.png')});
  await button('Apply').click();
  const committed = await roofSnapshot(page);
  expect(committed.schemaVersion).toBe(3);
  const roof = roofOf(committed);
  expect(roof).toHaveLength(20);
  const ledger = measureRoof('r',roof);
  for (const [code, amount] of Object.entries({
    'roof.projected':300,'roof.gross':335.4101966249685,'roof.edge.eave':80,'roof.edge.hip':37.5,
    'roof.edge.valley':7.5,'roof.edge.ridge':20,
  })) {
    const actual = ledger.rows.reduce((sum,row) => sum + (row.status === 'measured' && row.code === code ? row.quantity : 0),0);
    expect(actual).toBeCloseTo(amount,8);
  }
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  expect(roofOf(await roofSnapshot(page))).toHaveLength(0);
  await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
  expect(roofOf(await roofSnapshot(page))).toEqual(roof);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
    name:'c2a-dimensioned-l.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(committed)),
  });
  await expect(entities(page)).toHaveCount(21);
  expect(roofOf(await roofSnapshot(page))).toEqual(roof);
});

test('UI-R1 rectangular pitch defaults, steps and previews without editing the saved plane',async ({page})=>{
 const tool=page.getByRole('button',{name:'Create roof assembly',exact:true});
 const panel=page.getByRole('region',{name:'Roof assembly configuration'});
 const pitch=panel.getByLabel('Pitch rise per 12');
 const preview=panel.getByRole('button',{name:'Preview',exact:true});
 const apply=panel.getByRole('button',{name:'Apply',exact:true});
 const down=panel.getByRole('button',{name:'Decrease pitch',exact:true});
 const up=panel.getByRole('button',{name:'Increase pitch',exact:true});
 const trace=async()=>{
  await tool.click();
  await clickCanvas(page,250,250);
  await clickCanvas(page,550,450);
 };
 await trace();
 await expect(pitch).toHaveValue('6');
 for(const preset of [3,4,6,8,10,12]){
  await panel.getByRole('button',{name:preset+':12',exact:true}).click();
  await expect(pitch).toHaveValue(String(preset));
 }
 for(const [value,lower,upper] of [['6','5','7'],['4.5','4','5'],['3.01','3','4'],['0.25',null,'1'],['1',null,'2'],['48','47',null]] as const){
  await pitch.fill(value);
  if(lower===null)await expect(down).toBeDisabled();
  else {await down.click();await expect(pitch).toHaveValue(lower);}
  await pitch.fill(value);
  if(upper===null)await expect(up).toBeDisabled();
  else {await up.click();await expect(pitch).toHaveValue(upper);}
 }
 await pitch.fill('4.5');
 await pitch.press('ArrowUp');
 await expect(pitch).toHaveValue('5');
 await preview.click();
 await expect(apply).toBeEnabled();
 for(const invalid of ['','-1','0','0.009','49','1e309']){
  await pitch.fill(invalid);
  await expect(apply).toBeDisabled();
  await preview.click();
  await expect(panel.getByRole('alert')).toContainText('Enter a valid roof pitch');
  await expect(apply).toBeDisabled();
 }
 await pitch.fill('4.5123456789');
 await preview.click();
 await expect(apply).toBeEnabled();
 expect(roofOf(await roofSnapshot(page))).toEqual([]);
 await apply.click();
 const generated=roofOf(await roofSnapshot(page)).filter(entity=>entity.kind==='roofPlane');
 expect(generated.map(plane=>plane.pitchRise)).toEqual([4.5123456789,4.5123456789,4.5123456789,4.5123456789]);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual([]);
 await trace();
 await expect(pitch).toHaveValue('6');
 await panel.getByRole('button',{name:'Cancel',exact:true}).click();

 await rectangle(page);
 const original=roofOf(await roofSnapshot(page));
 expect(original[0]).toMatchObject({pitchRise:null});
 await tool.click();
 await expect(pitch).toHaveValue('');
 await preview.click();
 await expect(apply).toBeDisabled();
 expect(roofOf(await roofSnapshot(page))).toEqual(original);
 await panel.getByRole('button',{name:'Cancel',exact:true}).click();
 const savedPitch=page.getByRole('region',{name:'Selected roof construction'}).getByLabel('Pitch rise per 12');
 await savedPitch.fill('4.5123456789');
 await savedPitch.press('Enter');
 await tool.click();
 await expect(pitch).toHaveValue('4.5123456789');
 await preview.click();
 await expect(apply).toBeEnabled();
 expect(roofOf(await roofSnapshot(page))[0]).toMatchObject({pitchRise:4.5123456789});
 await panel.getByLabel('Configuration').selectOption('flat');
 await expect(apply).toBeDisabled();
 await expect(pitch).toHaveCount(0);
 await preview.click();
 await apply.click();
 expect(roofOf(await roofSnapshot(page)).filter(entity=>entity.kind==='roofPlane').map(plane=>plane.pitchRise)).toEqual([0]);
});

test('history retains the current Roof entity and restores its committed geometry',async ({page})=>{
 await rectangle(page);
 await dimensions(page,'40,30');
 await roofView(page,'Geometry').click();
 const selected=page.getByLabel('Select roof entity');
 const id=await selected.inputValue();
 expect(id).not.toBe('');
 const width=page.getByLabel('Projected width (ft)');
 const undo=page.getByTitle('Undo (Ctrl+Z)',{exact:true});
 const redo=page.getByTitle('Redo (Ctrl+Y)',{exact:true});
 await expect(width).toHaveValue('40');
 await width.fill('36');
 await width.press('Enter');
 await expect(width).toHaveValue('36');
 await selected.selectOption('');
 await selected.selectOption(id);
 await undo.click();
 await expect(selected).toHaveValue(id);
 await expect(width).toHaveValue('40');
 await selected.selectOption('');
 await selected.selectOption(id);
 await selected.blur();
 await page.keyboard.press('Control+Shift+Z');
 await expect(selected).toHaveValue(id);
 await expect(width).toHaveValue('36');
 await expect(page.getByText('Projected polygon: 1080.00 SF',{exact:true})).toBeVisible();
 await expect(redo).toBeDisabled();
 await selected.selectOption('');
 await undo.click();
 await expect(selected).toHaveValue('');
 await selected.selectOption(id);
 await selected.blur();
 await page.keyboard.press('Control+y');
 await expect(selected).toHaveValue(id);
 await expect(width).toHaveValue('36');
 await page.getByRole('button',{name:'Create roof assembly',exact:true}).click();
 const generator=page.getByRole('region',{name:'Roof assembly configuration'});
 await generator.getByLabel('Configuration').selectOption('flat');
 await generator.getByRole('button',{name:'Preview',exact:true}).click();
 const apply=generator.getByRole('button',{name:'Apply',exact:true});
 await expect(apply).toBeEnabled();
 await undo.click();
 await expect(selected).toHaveValue(id);
 await expect(apply).toBeDisabled();
 await generator.getByRole('button',{name:'Cancel',exact:true}).click();
 await undo.click();
 await expect(selected).toHaveValue('');
 await expect(entities(page)).toHaveCount(1);
 await expect(undo).toBeDisabled();
 await redo.click();
 await expect(entities(page)).toHaveCount(2);
 await expect(selected).toHaveValue('');
});

test('UI-R1 quantity scope follows the canvas and inspector through history and workspace changes',async ({page})=>{
 const project=await roofSnapshot(page);
 const roof=project.workspaces.find(workspace=>workspace.type==='roof')!;
 const bounds=(x:number,width:number)=>[{x,y:4},{x:x+width,y:4},{x:x+width,y:14},{x,y:14}];
 const source={reference:'Synthetic V04 geometry'};
 roof.measurements=[
  {id:'left',physicalId:'left',assemblyId:'left',source,kind:'roofPlane',polygon:bounds(4,20),pitchRise:6,slopeDegrees:90,elevationFt:null},
  {id:'right',physicalId:'right',assemblyId:'right',source,kind:'roofPlane',polygon:bounds(25,19+7/12),pitchRise:6,slopeDegrees:90,elevationFt:null},
 ];
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
  name:'ui-r1-scopes.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
 });
 await expect(entities(page)).toHaveCount(3);
 const pick=page.getByLabel('Quantity scope');
 const quantities=page.getByRole('region',{name:'Roof quantities',exact:true});
 const assertScope=async(label:string,projected:string,gross:string,squares:string)=>{
  await expect(quantities.getByRole('heading',{name:'Roof quantities · '+label,exact:true})).toBeVisible();
  for(const text of ['Projected gross area'+projected+' SF','Gross sloped area'+gross+' SF','Net covering'+gross+' SF','Roofing squares: '+squares+' SQ']){
   await expect(quantities).toContainText(text);
  }
 };
 // JSON import fits the viewport to the two saved planes.
 const leftInterior={x:350,y:440};
 await clickCanvas(page,leftInterior.x,leftInterior.y);
 await roofView(page,'Quantities').click();
 await expect(page.getByLabel('Select roof entity')).toHaveCount(0);
 await assertScope('Roof plane 1','200.00','223.61','2.24');
 await pick.selectOption('entity:right');
 await assertScope('Roof plane 2','195.83','218.95','2.19');
 await roofView(page,'Geometry').click();
 await expect(page.getByLabel('Select roof entity')).toHaveValue('right');
 await roofView(page,'Quantities').click();
 const canvas=page.locator('canvas').first();
 await canvas.click({position:leftInterior,modifiers:['Shift']});
 await assertScope('2 selected Roof entities','395.83','442.56','4.43');
 await pick.selectOption('workspace');
 await assertScope('Entire Roof workspace','395.83','442.56','4.43');
 await clickCanvas(page,leftInterior.x,leftInterior.y);
 await clickCanvas(page,80,400);
 await expect(pick).toHaveValue('workspace');
 const before=await roofSnapshot(page);
 expect(roofOf(before)).toEqual(roof.measurements);
 expect(measureRoof(roof.id,roofOf(before))).toEqual(measureRoof(roof.id,roof.measurements as RoofEntity[]));
 await pick.selectOption('entity:right');
 await pick.blur();
 await page.keyboard.press('Delete');
 await expect(pick).toHaveValue('workspace');
 await expect(pick.locator('option[value="entity:right"]')).toHaveCount(0);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 await expect(pick).toHaveValue('workspace');
 await expect(pick.locator('option[value="entity:right"]')).toHaveCount(1);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 await expect(pick.locator('option[value="entity:right"]')).toHaveCount(0);
 await pick.selectOption('entity:left');
 const workspaces=page.getByRole('group',{name:'Select workspace'});
 await workspaces.getByRole('button',{name:/^Floor:/}).first().click();
 await workspaces.getByRole('button',{name:/Synthetic roof/}).click();
 await roofView(page,'Quantities').click();
 await assertScope('Entire Roof workspace','200.00','223.61','2.24');
});

test('UI-R2 new openings deduct immediately and saved treatments survive reload',async ({page})=>{
 await r4Hip(page,'40,30');
 const baseline=roofOf(await roofSnapshot(page));
 const north=baseline.find(entity=>entity.kind==='roofPlane'&&entity.slopeDegrees===270);
 if(!north)throw Error('Expected the north hip plane.');
 const select=page.getByLabel('Select roof entity');
 await select.selectOption(north.id);
 await page.getByRole('button',{name:'Roof opening',exact:true}).click();
 await clickCanvas(page,650,290);
 await clickCanvas(page,740,395);
 await dimensions(page,'4,5');
 const committed=await roofSnapshot(page);
 const opening=roofOf(committed).find(entity=>entity.kind==='roofOpening');
 expect(opening).toMatchObject({kind:'roofOpening',planeId:north.id,deduction:'included'});
 if(!opening)throw Error('Expected the projected opening.');
 const treatment=page.getByLabel('Deduction treatment');
 await expect(treatment).toHaveValue('included');
 await roofView(page,'Quantities').click();
 const scope=page.getByLabel('Quantity scope');
 const quantities=page.getByRole('region',{name:'Roof quantities',exact:true});
 await scope.selectOption('entity:'+north.id);
 await expect(quantities).toContainText('Opening deductions22.36 SF');
 if(north.kind!=='roofPlane')throw Error('Expected a Roof plane.');
 await scope.selectOption('assembly:'+north.roofGroupId);
 await expect(quantities).toContainText('Projected openings20.00 SF');
 await expect(quantities).toContainText('Opening deductions22.36 SF');
 await expect(quantities).toContainText('Net covering1319.28 SF');
 await expect(quantities).toContainText('Roofing squares: 13.19 SQ');
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(baseline);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(committed));

 await roofView(page,'Construction').click();
 await select.selectOption(opening.id);
 await expect(derFPerimeter(page)).toHaveCount(0);
 await expect(derFSoffit(page)).toHaveCount(0);
 await expect(derFThermal(page)).toHaveCount(0);
 await treatment.selectOption('excluded');
 await roofView(page,'Quantities').click();
 await scope.selectOption('workspace');
 await expect(quantities).toContainText('Opening deductions0.00 SF');
 await expect(quantities).toContainText('Net covering1341.64 SF');
 await roofView(page,'Construction').click();
 await select.selectOption(opening.id);
 await treatment.selectOption('unspecified');
 const saved=await roofSnapshot(page);
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
  name:'saved-opening-treatment.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved)),
 });
 await expect(select).toHaveValue('');
 await select.selectOption(opening.id);
 await expect(treatment).toHaveValue('unspecified');
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(saved));
});

test('UI-R2 reference hip construction preserves reviewed depths and authoritative assembly quantities',async ({page})=>{
 await r4Hip(page,'40,30');
 await selectR4Assembly(page);
 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 const bulkApply=bulk.getByRole('button',{name:'Apply assignments',exact:true});
 const bulkPreview=bulk.getByRole('button',{name:'Preview assignments',exact:true});
 const quantities=page.getByRole('region',{name:'Roof quantities',exact:true});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await bulk.getByRole('checkbox',{name:'Apply standard interior-edge exclusions'}).uncheck();
 await bulk.getByLabel('Bulk fascia',{exact:true}).selectOption('included');
 await bulkPreview.click();
 await bulkApply.click();
 await expect(bulk.getByRole('status')).toHaveText('Assignments applied to 4 eaves.');
 await roofView(page,'Quantities').click();
 await expect(quantities).toContainText('Fascia140.00 LF + pending');
 await roofView(page,'Construction').click();
 await expect(bulk.getByLabel('Bulk fascia')).toHaveValue('included');
 await bulk.getByRole('checkbox',{name:/Explicitly exclude/}).check();
 const excludedSystems=bulk.getByRole('group',{name:'Systems to exclude on other edges'});
 await expect(bulkPreview).toBeDisabled();
 await excludedSystems.getByRole('checkbox',{name:'Fascia',exact:true}).check();
 await bulkPreview.click();
 await bulkApply.click();
 await expect(bulk.getByRole('status')).toHaveText('Selected systems excluded on 5 other classified edges.');
 const assignedEdges=roofOf(await roofSnapshot(page)).filter(entity=>entity.kind==='roofEdge');
 for(const edge of assignedEdges)expect(edge.applicability).toMatchObject({
  fascia:edge.edgeType==='eave'?'included':'excluded',gutter:'unspecified',soffit:'unspecified',
 });
 for(const label of ['Bulk fascia','Bulk eavestrough','Bulk soffit run'])await bulk.getByLabel(label,{exact:true}).selectOption('included');
 await bulk.getByRole('checkbox',{name:/Explicitly exclude/}).check();

 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 await expect(soffit.getByLabel('Uniform overhang (in)')).toBeVisible();
 const uniform=soffit.getByLabel('Uniform overhang (in)');
 await soffit.getByText('Individual overhang depths',{exact:true}).click();
 const directions=['north','south','east','west'];
 const assertDepths=async(editor:ReturnType<Page['getByRole']>,label:string,value:string)=>{
  for(const side of directions)await expect(editor.getByLabel(side+' '+label+' (in)',{exact:true})).toHaveValue(value);
 };
 await uniform.fill('24');
 await assertDepths(soffit,'overhang','24');
 await uniform.fill('36');
 await assertDepths(soffit,'overhang','36');
 const northDepth=soffit.getByLabel('north overhang (in)',{exact:true});
 await northDepth.fill('48');
 await expect(uniform).toHaveValue('');
 await expect(soffit.getByText('Individual depths vary.')).toBeVisible();
 await northDepth.fill('36');
 await expect(uniform).toHaveValue('36');
 await uniform.fill('');
 await assertDepths(soffit,'overhang','');
 await soffit.getByRole('button',{name:'Preview perimeter and soffit'}).click();
 await expect(soffit.getByRole('alert')).toContainText('nonnegative horizontal depth');
 await uniform.fill('24');
 await northDepth.fill('25.5');
 const soffitPreview=soffit.getByRole('button',{name:'Preview soffit derivation'});
 const soffitApply=soffit.getByRole('button',{name:'Apply soffit derivation'});
 const insulation=page.getByRole('region',{name:'Derive insulation surfaces'});
 const thermal=insulation.getByLabel('Uniform thermal inset (in)');
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await expect(thermal).toHaveValue('');
 await soffit.getByRole('button',{name:'Preview perimeter and soffit'}).click();
 await expect(soffit.getByRole('checkbox',{name:/Confirm corner treatment/})).toHaveCount(0);
 await soffit.getByRole('button',{name:'Apply perimeter and soffit'}).click();
 await expect(insulation.getByRole('status')).toHaveText('Thermal insets initialized from individual physical overhang depths.');
 await expect(insulation.getByLabel('north thermal inset (in)',{exact:true})).toHaveValue('25.5');
 await page.getByRole('button',{name:'Clear selection',exact:true}).click();
 await selectR4Assembly(page);
 await openRoofCard(soffit);
 await expect(uniform).toHaveValue('');
 await expect(soffit.getByText('Individual depths vary.')).toBeVisible();
 await expect(northDepth).toHaveValue('25.5');

 await insulation.getByText('Thermal insulation',{exact:true}).click();
 const copy=insulation.getByRole('button',{name:'Copy physical overhang depths'});
 const reuse=insulation.getByRole('button',{name:'Use updated physical overhang depths'});
 const preview=insulation.getByRole('button',{name:'Preview insulation derivation'});
 const apply=insulation.getByRole('button',{name:'Confirm and apply insulation'});
 await expect(insulation.getByRole('status')).toHaveText('Thermal insets initialized from individual physical overhang depths.');
 await copy.click();
 await expect(insulation.getByRole('status')).toHaveText('Individual physical overhang depths copied. Review the thermal insets.');
 await expect(thermal).toHaveValue('');
 await insulation.getByText('Individual thermal insets',{exact:true}).click();
 await expect(insulation.getByLabel('north thermal inset (in)',{exact:true})).toHaveValue('25.5');
 await expect(apply).toHaveCount(0);
 await thermal.fill('0');
 await assertDepths(insulation,'thermal inset','0');
 await expect(insulation.getByRole('status')).toBeEmpty();
 await insulation.getByLabel('Derived insulation basis').selectOption('horizontal');
 await insulation.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await insulation.getByLabel('Derived insulation thickness (in)').fill('30');
 await preview.click();
 await expect(apply).toBeEnabled();

 await uniform.fill('24');
 await soffitPreview.click();
 await expect(soffit.getByText('Included soffit: 264.00 SF',{exact:true})).toBeVisible();
 await expect(soffit.getByText(/Interior footprint: 936.00 SF/)).toBeVisible();
 await soffitApply.click();
 await expect(thermal).toHaveValue('0');
 await expect(insulation.getByRole('status')).toHaveText('Current physical overhang depths differ from the thermal insets.');
 await expect(apply).toHaveCount(0);
 await reuse.click();
 await expect(apply).toHaveCount(0);
 await expect(insulation.getByRole('status')).toHaveText('Physical overhang depths copied. 24 in on all four sides.');
 await expect(thermal).toHaveValue('24');
 await assertDepths(insulation,'thermal inset','24');
 await insulation.getByLabel('Derived insulation basis').selectOption('horizontal');
 await insulation.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await insulation.getByLabel('Derived insulation thickness (in)').fill('30');
 await preview.click();
 await expect(insulation.getByText('Horizontal insulation: 936.00 SF',{exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page)).some(entity=>entity.kind==='roofSurface'&&entity.purpose==='insulation')).toBe(false);
 await copy.click();
 await expect(apply).toHaveCount(0);
 await preview.click();
 // Changing another Roof specification invalidates the thermal review.
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await bulk.getByLabel('Bulk fascia',{exact:true}).selectOption('unspecified');
 await bulkPreview.click();
 await bulkApply.click();
 await expect(apply).toHaveCount(0);
 await expect(insulation.getByText('Roof changed. Preview again.',{exact:true})).toBeVisible();
 await bulk.getByLabel('Bulk fascia',{exact:true}).selectOption('included');
 await bulkPreview.click();
 await bulkApply.click();
 await preview.click();
 await apply.click();
 const final=roofOf(await roofSnapshot(page));
 const surface=final.find(entity=>entity.kind==='roofSurface'&&entity.purpose==='insulation');
 expect(surface).toMatchObject({surfaceBasis:'horizontal',insulationType:'blown fiberglass',depthFt:2.5,
  derivation:{boundaryConfirmed:true,depths:{north:2,south:2,east:2,west:2}}});
 await page.getByRole('button',{name:'Clear selection',exact:true}).click();
 await selectR4Assembly(page);
 await openRoofCard(soffit);
 await expect(uniform).toHaveValue('24');
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await expect(thermal).toHaveValue('24');
 await roofView(page,'Quantities').click();
 for(const text of ['Fascia140.00 LF','Eavestrough140.00 LF','Soffit run140.00 LF','Soffit area264.00 SF','Insulation area936.00 SF','ridge edge length10.00 LF']){
  await expect(quantities).toContainText(text);
 }
 const first=final.find(entity=>entity.kind==='roofPlane')!;
 await page.getByLabel('Quantity scope').selectOption('entity:'+first.id);
 await quantities.getByText(/Shared construction/).click();
 await expect(quantities.getByText('Derived soffit · 4 pieces')).toBeVisible();
 await expect(quantities.getByText('Derived insulation · 1 piece')).toBeVisible();
 await expect(quantities).not.toContainText('Insulation area936.00 SF');
 await roofView(page,'Construction').click();
 await selectR4Assembly(page);
 await openRoofCard(soffit);
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await uniform.fill('36');
 await soffitPreview.click();
 await soffitApply.click();
 await expect(thermal).toHaveValue('24');
 await expect(insulation.getByRole('status')).toHaveText('Current physical overhang depths differ from the thermal insets.');
 await reuse.click();
 await expect(thermal).toHaveValue('36');
 expect(roofOf(await roofSnapshot(page)).find(entity=>entity.id===surface?.id)).toEqual(surface);
});

test('UI-R3 initializes uniform insets once and preserves blank, zero and ambiguous source choices',async ({page})=>{
 await r4Hip(page,'40,30');
 await selectR4Assembly(page);
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 const insulation=page.getByRole('region',{name:'Derive insulation surfaces'});
 const thermal=insulation.getByLabel('Uniform thermal inset (in)');
 const status=insulation.getByRole('status');
 const soffitPreview=soffit.getByRole('button',{name:'Preview soffit derivation'});
 const soffitApply=soffit.getByRole('button',{name:'Apply soffit derivation'});
 await openRoofCard(soffit);
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await expect(thermal).toHaveValue('');
 await soffit.getByLabel('Uniform overhang (in)').fill('24');
 await soffitPreview.click();
 await soffitApply.click();
 await expect(thermal).toHaveValue('24');
 await expect(status).toHaveText('Thermal insets initialized from physical overhang depths. 24 in on all four sides.');
 for(const side of sides)await expect(insulation.getByLabel(side+' thermal inset (in)',{exact:true})).toHaveValue('24');
 for(const label of ['Derived insulation basis','Derived insulation material','Derived insulation thickness (in)']){
  await expect(insulation.getByLabel(label,{exact:true})).toHaveValue('');
 }
 expect(roofOf(await roofSnapshot(page)).some(entity=>entity.kind==='roofSurface'&&entity.purpose==='insulation')).toBe(false);
 page.once('dialog',dialog=>dialog.accept());
 await soffit.getByRole('button',{name:'Remove derived soffit group'}).click();
 await expect(thermal).toHaveValue('24');
 await expect(status).toHaveText('Thermal insets initialized from physical overhang depths. 24 in on all four sides.');
 await expect(insulation.getByRole('button',{name:'Copy physical overhang depths',exact:true})).toBeVisible();
 const removed=roofOf(await roofSnapshot(page));
 expect(removed.filter(entity=>entity.kind==='roofSurface'&&entity.purpose==='soffit')).toHaveLength(0);
 expect(removed.filter(entity=>entity.kind==='roofEdge'&&entity.physicalOverhang?.depthFt===2)).toHaveLength(4);
 await thermal.fill('0');
 await insulation.getByText('Individual thermal insets',{exact:true}).click();
 const north=insulation.getByLabel('north thermal inset (in)',{exact:true});
 await north.fill('');
 await soffitPreview.click();
 await soffitApply.click();
 await expect(north).toHaveValue('');
 await expect(insulation.getByLabel('east thermal inset (in)',{exact:true})).toHaveValue('0');
 await expect(status).toHaveText('Current physical overhang depths differ from the thermal insets.');

 const document=await roofSnapshot(page);
 const workspace=document.workspaces.find(candidate=>candidate.type==='roof')!;
 const source=roofOf(document).filter(entity=>entity.kind!=='roofSurface').map(entity=>{
  if(entity.kind!=='roofEdge')return entity;
  const {physicalOverhang,...legacyEdge}=entity;
  return legacyEdge;
 });
 const planeIds=source.filter(entity=>entity.kind==='roofPlane').map(entity=>entity.id);
 const reference=rectangularRoof(source,planeIds);
 const spec:DerivationSpec={version:1,groupId:'synthetic-north-soffit',planeIds,
  edgeIds:sides.flatMap(side=>reference.boundary[side].edgeIds),purpose:'soffit',basis:'horizontal',
  depths:{north:2,east:0,south:0,west:0},exclusions:[],boundaryConfirmed:false,cornersConfirmed:false};
 const northGroup=replaceDerivedRoofGroup(source,spec,()=> 'synthetic-north-strip');
 workspace.measurements=replaceDerivedRoofGroup(northGroup,{
  ...spec,groupId:'synthetic-south-soffit',depths:{north:0,east:0,south:3,west:0},
 },()=> 'synthetic-south-strip');
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
  name:'ambiguous-soffit-sources.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(document)),
 });
 await expect(entities(page)).toHaveCount(16);
 await selectR4Assembly(page);
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await expect(thermal).toHaveValue('');
 await expect(status).toBeEmpty();
 await expect(insulation.getByRole('button',{name:/soffit depths|physical overhang/})).toHaveCount(0);
});

test('F01 bulk assigns eaves after pending soffit and confirmed insulation are committed',async ({page},testInfo)=>{
 await r4Hip(page,'40,30');
 await selectR4Assembly(page);
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 await openRoofCard(soffit);
 await soffit.getByLabel('Uniform overhang (in)').fill('24');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await expect(soffit.getByText(/Pending applicability: 264.00 SF/)).toBeVisible();
 await soffit.getByRole('button',{name:'Apply soffit derivation'}).click();

 const insulation=page.getByRole('region',{name:'Derive insulation surfaces'});
 await insulation.getByText('Thermal insulation',{exact:true}).click();
 await expect(insulation.getByLabel('Uniform thermal inset (in)')).toHaveValue('24');
 await insulation.getByLabel('Derived insulation basis').selectOption('horizontal');
 await insulation.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await insulation.getByLabel('Derived insulation thickness (in)').fill('30');
 await insulation.getByRole('button',{name:'Preview insulation derivation'}).click();
 await insulation.getByRole('button',{name:'Confirm and apply insulation'}).click();
 const before=await roofSnapshot(page);
 const fixture=testInfo.outputPath('pending-soffit-confirmed-insulation.json');
 await writeFile(fixture,JSON.stringify(before,null,2));
 const original=roofOf(before);
 const confirmed=original.find(entity=>entity.kind==='roofSurface'&&entity.purpose==='insulation');
 expect(confirmed).toMatchObject({depthFt:2.5,surfaceBasis:'horizontal',insulationType:'blown fiberglass',derivation:{boundaryConfirmed:true}});
 const pending=original.filter((entity):entity is Extract<RoofEntity,{kind:'roofSurface'}>=>entity.kind==='roofSurface'&&entity.purpose==='soffit');
 expect(pending).toHaveLength(4);
 expect(pending.every(entity=>entity.derivation?.pendingApplicability)).toBe(true);

 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 const assignments=['Bulk fascia','Bulk eavestrough','Bulk soffit run'].map(name=>bulk.getByLabel(name,{exact:true}));
 const propose=async()=>{
  for(const assignment of assignments){
   await expect(assignment).toHaveValue('unspecified');
   await assignment.selectOption('included');
  }
  await bulk.getByRole('checkbox',{name:/Explicitly exclude/}).check();
  await bulk.getByRole('button',{name:'Preview assignments'}).click();
 };
 await propose();
 await expect(bulk.getByText('Proposed derived soffit: 264.00 SF.',{exact:true})).toBeVisible();
 await expect(bulk.getByText(/Confirmed insulation will be preserved/)).toBeVisible();
 await expect(bulk.getByRole('checkbox',{name:/Confirm corner treatment/})).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(original);
 await bulk.getByRole('button',{name:'Cancel assignments'}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(original);
 await propose();
 await bulk.getByRole('button',{name:'Apply assignments'}).click();
 for(const assignment of assignments)await expect(assignment).toHaveValue('included');
 const applied=await roofSnapshot(page);
 const after=roofOf(applied);
 expect(after.find(entity=>entity.id===confirmed?.id)).toEqual(confirmed);
 for(const piece of pending){
  const {pendingApplicability:_pending,...resolved}=piece.derivation!;
  expect(after.find(entity=>entity.id===piece.id)).toEqual({
   ...piece,derivation:resolved,
  });
 }
 await roofView(page,'Quantities').click();
 const quantities=page.getByRole('region',{name:'Roof quantities',exact:true});
 for(const expected of ['Fascia140.00 LF','Eavestrough140.00 LF','Soffit run140.00 LF','Soffit area264.00 SF','Insulation area936.00 SF','ridge edge length10.00 LF']){
  await expect(quantities).toContainText(expected);
 }
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(original);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(after);
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
  name:'reconciled-roof.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(applied)),
 });
 await expect(page.getByLabel('Quantity scope')).toHaveValue('workspace');
 await expect(quantities).toContainText('Soffit area264.00 SF');
 expect(roofOf(await roofSnapshot(page))).toEqual(after);
});

test('F01 assignment review renews mixed-corner confirmation and rejects a stale reconciled proposal',async ({page})=>{
 await r4Hip(page,'40,30');
 const roof=roofOf(await roofSnapshot(page));
 const northY=Math.min(...roof.filter(entity=>entity.kind==='roofPlane').flatMap(plane=>plane.polygon.map(point=>point.y)));
 const north=roof.find(entity=>entity.kind==='roofEdge'&&entity.edgeType==='eave'&&entity.start.y===northY&&entity.end.y===northY)!;
 await page.getByLabel('Select roof entity').selectOption(north.id);
 await page.getByLabel('Classification',{exact:true}).selectOption('rake');
 await selectR4Assembly(page);
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 await openRoofCard(soffit);
 await soffit.getByLabel('Uniform overhang (in)').fill('24');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await soffit.getByRole('button',{name:'Apply soffit derivation'}).click();
 const pending=roofOf(await roofSnapshot(page));

 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 const bulkPreview=bulk.getByRole('button',{name:'Preview assignments'});
 const apply=bulk.getByRole('button',{name:'Apply assignments'});
 const corners=bulk.getByRole('checkbox',{name:/Confirm corner treatment/});
 await bulk.getByLabel('Bulk soffit run').selectOption('included');
 await bulkPreview.click();
 await expect(apply).toBeDisabled();
 await corners.check();
 await expect(bulk.getByText('Proposed derived soffit: 184.00 SF + pending.',{exact:true})).toBeVisible();
 await bulk.getByRole('checkbox',{name:/Explicitly exclude/}).check();
 await expect(corners).toHaveCount(0);
 await bulkPreview.click();
 await expect(corners).not.toBeChecked();
 await expect(apply).toBeDisabled();
 await corners.check();
 await expect(bulk.getByText('Proposed derived soffit: 184.00 SF.',{exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toEqual(pending);
 await apply.click();
 const applied=roofOf(await roofSnapshot(page));
 expect(applied.filter(entity=>entity.kind==='roofSurface'&&entity.purpose==='soffit')).toHaveLength(3);

 await bulk.getByLabel('Target classification').selectOption('rake');
 await bulk.getByLabel('Bulk soffit run').selectOption('included');
 await bulkPreview.click();
 await expect(bulk.getByText('Proposed derived soffit: 264.00 SF.',{exact:true})).toBeVisible();
 await roofView(page,'Geometry').click();
 await page.getByLabel('Select roof entity').selectOption(roof.find(entity=>entity.kind==='roofPlane')!.id);
 await page.getByText('Advanced geometry and source',{exact:true}).click();
 await page.getByLabel('Source reference').fill('Updated synthetic reference');
 await page.getByLabel('Source reference').press('Tab');
 const changed=roofOf(await roofSnapshot(page));
 expect(changed).not.toEqual(applied);
 await expect(apply).toHaveCount(0);
 await expect(bulk.getByText(/Assignments applied to/)).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(changed);
});

test('DER-B reviews irregular overhangs, retains excluded depths, and requires review for new finished soffit',async ({page},testInfo)=>{
 const {generateConfirmedRoof}=await import('../../src/engine/measurements/polygonRoof');
 const {buildPolygonRoofCandidate}=await import('../../src/engine/measurements/polygonRoof/adapter');
 const result=generateConfirmedRoof([[0,0],[40,0],[40,20],[20,20],[20,30],[0,30]],6);
 if(!result.ok)throw Error('Expected a verified analytical L roof');
 let id=0;
 const generated=buildPolygonRoofCandidate(result.geometry,{
  workspaceId:'synthetic',existingEntities:[],allocateId:()=> 'der-b-browser-'+ ++id,
 }).entities.map(e=>e.kind==='roofEdge'&&e.edgeType==='eave'?{...e,applicability:{...e.applicability,soffit:'excluded' as const}}:e);
 const source:RoofEntity[]=JSON.parse(JSON.stringify(generated));
 const doc=await roofSnapshot(page);
 const roof=doc.workspaces.find(w=>w.type==='roof')!;
 roof.measurements=source;
 const reopen=async(document:ProjectDocument,name:string)=>{
  await writeFile(testInfo.outputPath(name),JSON.stringify(document,null,2));
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles(testInfo.outputPath(name));
  await expect(page.getByLabel('Select roof entity')).toHaveValue('');
 };
 const selectAssembly=async()=>{
  await roofView(page,'Construction').click();
  await page.getByLabel('Select roof entity').selectOption(source[0].id);
  await page.getByRole('button',{name:'Select entire roof assembly',exact:true}).click();
 };
 await reopen(doc,'der-b-assembly.json');
 await selectAssembly();
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 await openRoofCard(soffit);
 const depth=soffit.getByLabel('Uniform overhang (in)');
 const preview=soffit.getByRole('button',{name:'Preview soffit derivation'});
 const apply=soffit.getByRole('button',{name:'Apply soffit derivation'});
 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 const bulkPreview=bulk.getByRole('button',{name:'Preview assignments'});
 const bulkApply=bulk.getByRole('button',{name:'Apply assignments'});
 const savedRoof=async()=>roofOf(await roofSnapshot(page));

 await depth.fill('24');
 await preview.click();
 await expect(soffit.getByText('Physical overhang: 264.00 SF',{exact:true})).toBeVisible();
 await expect(soffit.getByText(/Interior footprint: 736.00 SF/)).toBeVisible();
 await expect(soffit.getByText('Included soffit: 0.00 SF',{exact:true})).toBeVisible();
 expect(await savedRoof()).toEqual(source);
 await soffit.getByRole('button',{name:'Cancel soffit derivation'}).click();
 await expect(depth).toHaveValue('24');
 expect(await savedRoof()).toEqual(source);

 await soffit.getByText('Individual overhang depths',{exact:true}).click();
 await soffit.getByLabel(/Roof edge \d+ overhang \(in\)/).first().fill('36');
 await preview.click();
 await expect(soffit.getByText('Physical overhang: 300.00 SF',{exact:true})).toBeVisible();
 expect(await savedRoof()).toEqual(source);
 await soffit.getByRole('button',{name:'Cancel soffit derivation'}).click();
 await depth.fill('24');
 await preview.click();
 await bulk.getByLabel('Bulk fascia',{exact:true}).selectOption('included');
 await bulkPreview.click();
 await bulkApply.click();
 const beforeApply=await savedRoof();
 await expect(apply).toHaveCount(0);
 await expect(soffit.getByText('Roof changed. Preview again.',{exact:true})).toBeVisible();
 await preview.click();
 await apply.click();
 const excluded=await roofSnapshot(page);
 const retained=roofOf(excluded);
 expect(retained.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===2)).toHaveLength(6);
 expect(retained.filter(e=>e.kind==='roofSurface')).toHaveLength(0);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(await savedRoof()).toEqual(beforeApply);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(await savedRoof()).toEqual(retained);
 await reopen(excluded,'der-b-physical-only.json');
 expect(await savedRoof()).toEqual(retained);
 await selectAssembly();
 await openRoofCard(soffit);
 await expect(depth).toHaveValue('24');

 const bulkSoffit=bulk.getByLabel('Bulk soffit run',{exact:true});
 if(!await bulkSoffit.isVisible())await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await bulkSoffit.selectOption('included');
 await bulkPreview.click();
 await bulkApply.click();
 await expect(soffit.getByText('Review the overhang depths and preview soffit derivation.',{exact:true})).toBeVisible();
 await expect(depth).toHaveValue('24');
 expect((await savedRoof()).filter(e=>e.kind==='roofSurface')).toHaveLength(0);
 const north=source.find(e=>e.kind==='roofEdge'&&e.edgeType==='eave'&&e.start.y===0&&e.end.y===0)!;
 await page.getByLabel('Select roof entity').selectOption(north.id);
 await page.getByLabel('Soffit run',{exact:true}).selectOption('unspecified');
 await selectAssembly();
 await openRoofCard(soffit);
 await preview.click();
 await expect(soffit.getByText('Included soffit: 184.00 SF',{exact:true})).toBeVisible();
 await expect(soffit.getByText(/Pending applicability: 80.00 SF/)).toBeVisible();
 const confirm=soffit.getByRole('checkbox',{name:/Confirm corner treatment: horizontal runs/});
 await expect(apply).toBeDisabled();
 await confirm.check();
 await apply.click();
 const finished=await roofSnapshot(page);
 const pieces=roofOf(finished).filter(e=>e.kind==='roofSurface');
 expect(pieces).toHaveLength(6);
 expect(pieces.every(e=>e.derivation?.version===2&&e.derivation.purpose==='soffit'&&e.derivation.cornersConfirmed)).toBe(true);
 const rows=measureRoof('roof',roofOf(finished)).rows.filter(row=>row.code==='roof.soffit.area');
 expect(rows.filter(row=>row.status==='unquantified')).toHaveLength(1);
 expect(rows.reduce((sum,row)=>sum+(row.status==='measured'?row.quantity:0),0)).toBe(184);
 expect(finished.workspaces.find(w=>w.type==='floor')).toEqual(doc.workspaces.find(w=>w.type==='floor'));
 await reopen(finished,'der-b-finished-v2.json');
 expect(await savedRoof()).toEqual(roofOf(finished));
});

test('DER-C reviews independent irregular insulation, persists it, and copies physical depths only into a draft',async ({page},testInfo)=>{
 const {generateConfirmedRoof}=await import('../../src/engine/measurements/polygonRoof');
 const {buildPolygonRoofCandidate}=await import('../../src/engine/measurements/polygonRoof/adapter');
 const result=generateConfirmedRoof([[0,0],[40,0],[40,20],[20,20],[20,30],[0,30]],6);
 if(!result.ok)throw Error('Expected a verified analytical L roof');
 let id=0;
 const generated=buildPolygonRoofCandidate(result.geometry,{
  workspaceId:'synthetic',existingEntities:[],allocateId:()=> 'der-c-browser-'+ ++id,
 }).entities;
 const firstEdge=generated.find(e=>e.kind==='roofEdge'&&e.edgeType==='eave')!.id;
 const source:RoofEntity[]=JSON.parse(JSON.stringify(generated.map(e=>e.kind==='roofEdge'&&e.edgeType==='eave'?
  {...e,applicability:{...e.applicability,soffit:'excluded' as const},
   ...(e.id===firstEdge?{physicalOverhang:{version:1,depthFt:2}}:{})}:e)));
 const doc=await roofSnapshot(page);
 doc.workspaces.find(w=>w.type==='roof')!.measurements=source;
 const reopen=async(document:ProjectDocument,name:string)=>{
  await writeFile(testInfo.outputPath(name),JSON.stringify(document,null,2));
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles(testInfo.outputPath(name));
  await expect(page.getByLabel('Select roof entity')).toHaveValue('');
 };
 const selectAssembly=async()=>{
  await roofView(page,'Construction').click();
  await page.getByLabel('Select roof entity').selectOption(source[0].id);
  await page.getByRole('button',{name:'Select entire roof assembly',exact:true}).click();
 };
 const snapshot=async()=>roofOf(await roofSnapshot(page));
 const thermalSurfaces=(entities:RoofEntity[])=>entities.filter((e):e is Extract<RoofEntity,{kind:'roofSurface'}>=>
  e.kind==='roofSurface'&&e.purpose==='insulation');
 await reopen(doc,'der-c-incomplete-physical.json');
 await selectAssembly();
 const thermal=page.getByRole('region',{name:'Derive insulation surfaces'});
 await thermal.getByText('Thermal insulation',{exact:true}).click();
 const uniform=thermal.getByLabel('Uniform thermal inset (in)',{exact:true});
 const preview=thermal.getByRole('button',{name:'Preview insulation derivation'});
 const apply=thermal.getByRole('button',{name:'Confirm and apply insulation'});
 const cancel=thermal.getByRole('button',{name:'Cancel insulation derivation'});
 await expect(uniform).toHaveValue('');
 await expect(thermal.getByRole('button',{name:/physical overhang depths|updated soffit depths/})).toHaveCount(0);
 const basis=thermal.getByLabel('Derived insulation basis');
 await basis.selectOption('horizontal');
 await thermal.getByLabel('Derived insulation material').selectOption('closed cell foam');
 await thermal.getByLabel('Derived insulation thickness (in)').fill('6');
 await preview.click();
 await expect(thermal.getByRole('alert')).toContainText('Enter a nonnegative thermal inset');
 await uniform.fill('0');
 await preview.click();
 await expect(thermal.getByText('Horizontal insulation: 1000.00 SF',{exact:true})).toBeVisible();
 await cancel.click();
 await expect(uniform).toHaveValue('0');
 await thermal.getByText('Individual thermal insets',{exact:true}).click();
 await thermal.getByLabel(/Roof edge \d+ thermal inset \(in\)/).first().fill('12');
 await preview.click();
 await expect(thermal.getByText('Horizontal insulation: 960.00 SF',{exact:true})).toBeVisible();
 expect(await snapshot()).toEqual(source);
 await uniform.fill('24');
 await basis.selectOption('sloped');
 await thermal.getByText('Thermal exclusions',{exact:true}).click();
 await thermal.getByRole('button',{name:'Add thermal exclusion'}).click();
 for(const [field,value] of [['x','8'],['y','2'],['width','10'],['depth','10']]){
  await thermal.getByLabel('Exclusion 1 '+field+' (ft)',{exact:true}).fill(value);
 }
 await preview.click();
 await expect(thermal.getByText('Sloped insulation: 711.07 SF',{exact:true})).toBeVisible();
 await expect(thermal.getByText('Foam: 4266.42 BF',{exact:true})).toBeVisible();
 await expect(thermal.getByText(/Net projected footprint: 636.00 SF/)).toBeVisible();
 expect(await snapshot()).toEqual(source);

 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await bulk.getByLabel('Bulk fascia',{exact:true}).selectOption('included');
 await bulk.getByRole('button',{name:'Preview assignments'}).click();
 await bulk.getByRole('button',{name:'Apply assignments'}).click();
 const beforeApply=await snapshot();
 await expect(apply).toHaveCount(0);
 await expect(thermal.getByText('Roof changed. Preview again.',{exact:true})).toBeVisible();
 await preview.click();
 await apply.click();
 const committed=await roofSnapshot(page);
 const savedPieces=thermalSurfaces(roofOf(committed));
 expect(savedPieces.length).toBeGreaterThan(1);
 expect(savedPieces.every(e=>e.derivation?.version===2&&e.derivation.purpose==='insulation'&&e.derivation.boundaryConfirmed)).toBe(true);
 expect(committed.workspaces.find(w=>w.type==='floor')).toEqual(doc.workspaces.find(w=>w.type==='floor'));
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(await snapshot()).toEqual(beforeApply);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(await snapshot()).toEqual(roofOf(committed));

 await selectAssembly();
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 await openRoofCard(soffit);
 await soffit.getByLabel('Uniform overhang (in)').fill('36');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await soffit.getByRole('button',{name:'Apply soffit derivation'}).click();
 const physical=await roofSnapshot(page);
 expect(thermalSurfaces(roofOf(physical))).toEqual(savedPieces);
 expect(roofOf(physical).filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===3)).toHaveLength(6);
 expect(roofOf(physical).filter(e=>e.kind==='roofSurface'&&e.purpose==='soffit')).toHaveLength(0);

 await reopen(physical,'der-c-confirmed-with-physical.json');
 expect(await snapshot()).toEqual(roofOf(physical));
 await selectAssembly();
 await thermal.getByText('Thermal insulation',{exact:true}).click();
 await expect(uniform).toHaveValue('24');
 await thermal.getByRole('button',{name:'Use updated physical overhang depths',exact:true}).click();
 await expect(uniform).toHaveValue('36');
 await preview.click();
 await expect(thermal.getByText(/Net projected footprint: 516.00 SF/)).toBeVisible();
 await cancel.click();
 expect(thermalSurfaces(await snapshot())).toEqual(savedPieces);

 page.once('dialog',dialog=>dialog.accept());
 await thermal.getByRole('button',{name:'Remove derived insulation group'}).click();
 await page.getByRole('button',{name:'Clear selection',exact:true}).click();
 await selectAssembly();
 await thermal.getByText('Thermal insulation',{exact:true}).click();
 await expect(uniform).toHaveValue('36');
 await expect(thermal.getByRole('status')).toContainText('initialized from physical overhang depths');
});

test('DER-D standard dimensions stay draft-only and unit changes preserve precision and Roof history',async ({page},testInfo)=>{
 await r4Hip(page,'40,30');
 await selectR4Assembly(page);
 const imperial=page.getByRole('button',{name:'Imperial (ft/in)',exact:true});
 const metric=page.getByRole('button',{name:'Metric (m)',exact:true});
 const bulk=page.getByRole('region',{name:'Roof perimeter construction'});
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 const thermal=page.getByRole('region',{name:'Derive insulation surfaces'});
 const summary=soffit.locator('summary').first();
 const input=(unit:'in'|'mm')=>soffit.getByLabel('Uniform overhang ('+unit+')',{exact:true});
 const preview=soffit.getByRole('button',{name:'Preview soffit derivation',exact:true});
 const apply=soffit.getByRole('button',{name:'Apply soffit derivation',exact:true});
 const combinedPreview=soffit.getByRole('button',{name:'Preview perimeter and soffit',exact:true});
 const combinedApply=soffit.getByRole('button',{name:'Apply perimeter and soffit',exact:true});
 await expect(summary).toContainText('No physical overhang specification');
 await expect(bulk.locator('summary').first()).toContainText('Soffit run Unspecified');
 await expect(thermal.locator('summary').first()).toContainText('No confirmed thermal specification');
 await page.screenshot({path:testInfo.outputPath('collapsed-construction-cards.png')});
 await summary.press('Enter');
 await expect(input('in')).toHaveValue('');
 await bulk.getByText('Roof perimeter construction',{exact:true}).click();
 await bulk.getByLabel('Bulk soffit run').selectOption('included');
 const included=roofOf(await roofSnapshot(page));
 await expect(input('in')).toHaveValue('16');
 await expect(summary).toContainText('Standard draft · 16 in · Pending Apply');
 await expect(summary).toContainText('No physical overhang specification');
 await page.screenshot({path:testInfo.outputPath('imperial-standard-draft.png')});
 await thermal.getByText('Thermal insulation',{exact:true}).click();
 const thermalInset=thermal.getByLabel('Uniform thermal inset (in)',{exact:true});
 await expect(thermalInset).toHaveValue('');
 await thermalInset.fill('16');
 await thermal.getByLabel('Derived insulation basis').selectOption('horizontal');
 await thermal.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await thermal.getByRole('button',{name:'Preview insulation derivation'}).click();
 await expect(thermal.getByText('Horizontal insulation: 1020.44 SF',{exact:true})).toBeVisible();
 await thermal.getByRole('button',{name:'Cancel insulation derivation'}).click();
 await thermal.getByText('Thermal insulation',{exact:true}).click();
 await metric.click();
 await expect(input('mm')).toHaveValue('406.4');
 await expect(summary).toContainText('Standard draft · 406.4 mm · Pending Apply');
 await page.screenshot({path:testInfo.outputPath('metric-standard-draft.png')});
 expect(roofOf(await roofSnapshot(page))).toEqual(included);

 await imperial.click();
 await combinedPreview.click();
 await expect(soffit.getByText('Included soffit: 179.56 SF',{exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toEqual(included);
 await combinedApply.click();
 const standard=roofOf(await roofSnapshot(page));
 const exact=16/12;
 expect(standard.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===exact)).toHaveLength(4);
 const measured=measureRoof('roof',standard).rows.filter(r=>r.code==='roof.soffit.area')
  .reduce((sum,r)=>sum+(r.status==='measured'?r.quantity:0),0);
 expect(measured).toBeCloseTo(140*exact-4*exact*exact,10);
 await expect(summary).toContainText('Confirmed overhang 16 in');

 await metric.click();
 expect(roofOf(await roofSnapshot(page))).toEqual(standard);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(included);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 expect(roofOf(await roofSnapshot(page))).toEqual(standard);
 await selectR4Assembly(page);
 await summary.press('Enter');
 await expect(input('mm')).toHaveValue('406.4');
 await imperial.click();
 await input('in').fill('');
 await metric.click();
 await expect(input('mm')).toHaveValue('');
 await input('mm').fill('invalid');
 await imperial.click();
 await expect(input('in')).toHaveValue('invalid');
 await expect(input('in')).toHaveAttribute('aria-invalid','true');
 await expect(soffit.getByText('Correct the invalid mm entry using in.')).toBeVisible();
 await preview.click();
 await expect(soffit.getByRole('alert')).toContainText('nonnegative horizontal depth');
 const inches='26.123456789012345';
 await input('in').fill(inches);
 await expect(summary).toContainText('Confirmed overhang 16 in');
 await expect(summary).toContainText('Pending overhang draft');
 await page.screenshot({path:testInfo.outputPath('confirmed-overhang-with-pending-edit.png')});
 await metric.click();
 expect(Number(await input('mm').inputValue())).toBeCloseTo(Number(inches)*25.4,10);
 await soffit.getByText('Individual overhang depths',{exact:true}).click();
 const north=soffit.getByLabel('north overhang (mm)',{exact:true});
 await north.fill('304.8');
 await expect(input('mm')).toHaveValue('');
 await expect(soffit.getByText('Individual depths vary.')).toBeVisible();
 await imperial.click();
 await expect(soffit.getByLabel('north overhang (in)',{exact:true})).toHaveValue('12');
 await soffit.getByLabel('north overhang (in)',{exact:true}).fill('0');
 await expect(soffit.getByLabel('north overhang (in)',{exact:true})).toHaveValue('0');
 await preview.click();
 await metric.click();
 await expect(apply).toBeEnabled();
 await apply.click();
 const precise=roofOf(await roofSnapshot(page)).filter(e=>e.kind==='roofEdge'&&e.physicalOverhang);
 expect(precise.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===Number(inches)/12)).toHaveLength(3);
 expect(precise.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===0)).toHaveLength(1);
});

test('DER-D includes only eligible finish in standard initialization and preserves retained partial depths',async ({page},testInfo)=>{
 const {generateConfirmedRoof}=await import('../../src/engine/measurements/polygonRoof');
 const {buildPolygonRoofCandidate}=await import('../../src/engine/measurements/polygonRoof/adapter');
 const result=generateConfirmedRoof([[0,0],[40,0],[40,20],[20,20],[20,30],[0,30]],6);
 if(!result.ok)throw Error('Expected a verified analytical L roof');
 let id=0;
 const source=buildPolygonRoofCandidate(result.geometry,{workspaceId:'synthetic',existingEntities:[],allocateId:()=> 'der-d-'+ ++id}).entities;
 const eaves=source.filter((e):e is Extract<RoofEntity,{kind:'roofEdge'}>=>e.kind==='roofEdge'&&e.edgeType==='eave');
 const first=eaves[0];
 const doc=await roofSnapshot(page);
 const roof=doc.workspaces.find(w=>w.type==='roof')!;
 const reopen=async(status:'excluded'|'included'|'unspecified',others:'excluded'|'included'|'unspecified',partial=false)=>{
  roof.measurements=source.map(e=>e.kind==='roofEdge'&&e.edgeType==='eave'?
   {...e,applicability:{...e.applicability,soffit:e.id===first.id?status:others},
    ...(partial&&e.id===first.id?{physicalOverhang:{version:1,depthFt:2}}:{})}:e);
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
   name:'der-d-irregular.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc)),
  });
  await expect(page.getByLabel('Select roof entity')).toHaveValue('');
  await page.getByLabel('Select roof entity').selectOption(source[0].id);
  await page.getByRole('button',{name:'Select entire roof assembly',exact:true}).click();
  await openRoofCard(soffit);
 };
 const soffit=page.getByRole('region',{name:/^(Derive soffit surfaces|Advanced physical overhang)$/});
 const summary=soffit.locator('summary').first();
 const uniform=soffit.getByLabel('Uniform overhang (in)',{exact:true});
 const thermal=page.getByRole('region',{name:'Derive insulation surfaces'});
 await reopen('excluded','excluded');
 await expect(uniform).toHaveValue('');
 await thermal.getByText('Thermal insulation',{exact:true}).click();
 await expect(thermal.getByLabel('Uniform thermal inset (in)',{exact:true})).toHaveValue('');
 await thermal.getByLabel('Uniform thermal inset (in)',{exact:true}).fill('24');
 await thermal.getByLabel('Derived insulation basis').selectOption('horizontal');
 await thermal.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await thermal.getByLabel('Derived insulation thickness (in)').fill('6');
 await thermal.getByText('Individual thermal insets',{exact:true}).click();
 await thermal.getByText('Thermal exclusions',{exact:true}).click();
 await thermal.getByRole('button',{name:'Add thermal exclusion'}).click();
 await thermal.getByLabel('Exclusion 1 width (ft)',{exact:true}).fill('10');
 await page.getByRole('button',{name:'Metric (m)',exact:true}).click();
 await expect(thermal.getByLabel('Uniform thermal inset (mm)',{exact:true})).toHaveValue('609.6');
 await expect(thermal.getByLabel(/Roof edge \d+ thermal inset \(mm\)/).first()).toHaveValue('609.6');
 await expect(thermal.getByLabel('Derived insulation thickness (mm)',{exact:true})).toHaveValue('152.4');
 await expect(thermal.getByLabel('Exclusion 1 width (m)',{exact:true})).toHaveValue('3.048');
 await thermal.getByLabel('Derived insulation thickness (mm)',{exact:true}).fill('254');
 await page.screenshot({path:testInfo.outputPath('independent-thermal-all-excluded.png')});
 await thermal.getByRole('button',{name:'Remove exclusion 1'}).click();
 await page.getByRole('button',{name:'Imperial (ft/in)',exact:true}).click();
 await thermal.getByRole('button',{name:'Preview insulation derivation'}).click();
 await expect(thermal.getByText('Horizontal insulation: 736.00 SF',{exact:true})).toBeVisible();
 await thermal.getByRole('button',{name:'Confirm and apply insulation'}).click();
 const confirmed=roofOf(await roofSnapshot(page));
 expect(confirmed.some(e=>e.kind==='roofSurface'&&e.purpose==='insulation')).toBe(true);
 expect(confirmed.filter(e=>e.kind==='roofSurface'&&e.purpose==='insulation').every(e=>
  e.kind==='roofSurface'&&Math.abs((e.depthFt??0)-10/12)<1e-12)).toBe(true);
 expect(confirmed.some(e=>e.kind==='roofEdge'&&e.physicalOverhang)).toBe(false);

 await reopen('excluded','unspecified');
 await expect(uniform).toHaveValue('');
 await expect(summary).toContainText('Finished soffit Mixed');
 await reopen('included','excluded');
 await expect(uniform).toHaveValue('16');
 await expect(summary).toContainText('Finished soffit Mixed');
 const mixedBefore=roofOf(await roofSnapshot(page));
 expect(mixedBefore.filter(e=>e.kind==='roofEdge'&&e.applicability?.soffit==='included')).toHaveLength(1);
 expect(mixedBefore.some(e=>e.kind==='roofEdge'&&e.physicalOverhang)).toBe(false);
 await uniform.fill('');
 await summary.press('Enter');
 await summary.press('Enter');
 await expect(uniform).toHaveValue('');
 await reopen('included','excluded',true);
 await expect(uniform).toHaveValue('');
 await expect(summary).toContainText('Incomplete physical overhang specification');
 await expect(summary).toContainText('Depths required');
 await soffit.getByText('Individual overhang depths',{exact:true}).click();
 const dimensions=soffit.getByLabel(/Roof edge \d+ overhang \(in\)/);
 expect((await dimensions.evaluateAll(inputs=>inputs.map(input=>(input as HTMLInputElement).value))).filter(Boolean)).toEqual(['24']);
 await expect(soffit.getByText(/Retained depths remain committed/)).toBeVisible();
 await page.screenshot({path:testInfo.outputPath('incomplete-overhang.png')});
 await reopen('included','included');
 await expect(uniform).toHaveValue('16');
 await soffit.getByRole('button',{name:'Preview soffit derivation'}).click();
 await expect(soffit.getByText('Included soffit: 179.56 SF',{exact:true})).toBeVisible();
 await soffit.getByRole('button',{name:'Apply soffit derivation'}).click();
 const saved=roofOf(await roofSnapshot(page));
 const depth=16/12;
 expect(saved.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===depth)).toHaveLength(6);
 const measured=measureRoof('roof',saved).rows.filter(row=>row.code==='roof.soffit.area');
 expect(measured.reduce((sum,row)=>sum+(row.status==='measured'?row.quantity:0),0)).toBeCloseTo(140*depth-4*depth**2,10);
});

async function useExistingSoffitApplicability(page:Page){
 const doc=await roofSnapshot(page);
 doc.workspaces.find(w=>w.type==='roof')!.measurements=roofOf(doc).map(edge=>edge.kind==='roofEdge'?
  {...edge,applicability:{...edge.applicability,soffit:edge.edgeType==='eave'?'included':'excluded'}}:edge);
 await importRoofFixture(page,doc,'existing-soffit-applicability.json');
}

async function importRoofFixture(page:Page, doc:ProjectDocument, name='synthetic-der-f.json'){
 page.once('dialog',dialog=>dialog.accept());
 await page.locator('[title="Import JSON Project"] input[type=file]').setInputFiles({
  name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc)),
 });
 await expect(page.getByLabel('Select roof entity')).toHaveValue('');
}

async function derFSource(page:Page, irregular:boolean, mixed=false){
 const {generateConfirmedRoof}=await import('../../src/engine/measurements/polygonRoof');
 const {buildPolygonRoofCandidate}=await import('../../src/engine/measurements/polygonRoof/adapter');
 const {generateRectangularRoof}=await import('../../src/engine/measurements/roofGenerator');
 let id=0;
 const allocateId=()=> 'der-f-'+ ++id;
 const rectangle=(x:number)=>generateRectangularRoof({x,y:0},{x:x+40,y:30},{type:'hip',pitch:6,direction:90,ridge:'horizontal'},allocateId);
 const result=generateConfirmedRoof([[0,0],[40,0],[40,20],[20,20],[20,30],[0,30]],6);
 if(!result.ok)throw Error('Expected the accepted irregular fixture');
 const first=irregular?buildPolygonRoofCandidate(result.geometry,{
  workspaceId:'synthetic',existingEntities:[],allocateId,
 }).entities:rectangle(0);
 if(mixed){
  const edge=first.find(e=>e.kind==='roofEdge'&&e.edgeType==='eave');
  if(!edge||edge.kind!=='roofEdge')throw Error('Expected exterior edge');
  edge.edgeType='rake';
  edge.applicability={soffit:'excluded'};
 }
 const other=rectangle(60);
 const doc=await roofSnapshot(page);
 doc.workspaces.find(w=>w.type==='roof')!.measurements=[...first,...other];
 await importRoofFixture(page,doc);
 await expect(entities(page)).toHaveCount(first.length+other.length+1);
 return {doc:await roofSnapshot(page),first,other};
}

const derFPerimeter=(page:Page)=>page.getByRole('region',{name:'Roof perimeter construction'});
const derFSoffit=(page:Page)=>page.getByRole('region',{name:'Derive soffit surfaces'});
const derFThermal=(page:Page)=>page.getByRole('region',{name:'Derive insulation surfaces'});
const derFButton=(page:Page|ReturnType<typeof derFPerimeter>,name:string)=>page.getByRole('button',{name,exact:true});
const derFSelect=(page:Page,id:string)=>page.getByLabel('Select roof entity').selectOption(id);
async function derFAssembly(page:Page,id:string){
 await derFSelect(page,id);
 await derFButton(page,'Select entire roof assembly').click();
}
async function derFInclude(page:Page,systems=['Bulk fascia','Bulk eavestrough','Bulk soffit run']){
 const perimeter=derFPerimeter(page);
 await openRoofCard(perimeter);
 for(const system of systems)await perimeter.getByLabel(system,{exact:true}).selectOption('included');
}
async function canvasEdgeMark(page:Page){
 return page.locator('canvas').first().evaluate(canvas=>{
  if(!(canvas instanceof HTMLCanvasElement))throw Error('Expected Roof canvas');
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('No canvas context');
  const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  let count=0,position=0;
  for(let i=0;i<data.length;i+=4){
   if(data[i]===250&&data[i+1]===204&&data[i+2]===21&&data[i+3]===255){count++;position+=i;}
  }
  return {count,position};
 });
}

for(const irregular of [false,true]){
 test('DER-F coordinated one-Apply construction, quantities and field mapping on '+(irregular?'orthogonal':'rectangular')+' Roof',async ({page})=>{
  const {doc,first,other}=await derFSource(page,irregular);
  const perimeter=derFPerimeter(page),soffit=derFSoffit(page),thermal=derFThermal(page);
  const before=roofOf(doc);
  await expect(perimeter).toHaveCount(0);
  await expect(soffit).toHaveCount(0);
  await derFAssembly(page,first[0].id);
  await derFInclude(page);
  await expect(perimeter.getByRole('checkbox',{name:'Apply standard interior-edge exclusions'})).toBeChecked();
  const uniform=soffit.getByLabel('Uniform overhang (in)',{exact:true});
  await expect(uniform).toHaveValue('16');
  await thermal.locator('summary').first().click();
  await expect(thermal.getByLabel('Uniform thermal inset (in)',{exact:true})).toHaveValue('');
  await thermal.getByText('Individual thermal insets',{exact:true}).click();
  await soffit.getByText('Individual overhang depths',{exact:true}).click();
  const focus=soffit.getByRole('textbox',{name:irregular?/Roof edge .* overhang \(in\)/:/north overhang \(in\)/}).first();
  const second=soffit.getByRole('textbox',{name:irregular?/Roof edge .* overhang \(in\)/:/east overhang \(in\)/}).nth(irregular?1:0);
  const thermalEdge=thermal.getByRole('textbox',{name:irregular?/Roof edge .* thermal inset \(in\)/:/north thermal inset \(in\)/}).first();
  await expect(focus).toHaveAccessibleDescription(/eave · .*LF/);
  const beforeMark=await canvasEdgeMark(page);
  await focus.hover();
  await expect.poll(async()=> (await canvasEdgeMark(page)).count).toBeGreaterThan(beforeMark.count);
  const targetMark=await canvasEdgeMark(page);
  await focus.focus();
  await second.hover();
  await expect.poll(()=>canvasEdgeMark(page)).toEqual(targetMark);
  await focus.press('Tab');
  await expect(second).toBeFocused();
  await expect.poll(()=>canvasEdgeMark(page)).not.toEqual(targetMark);
  await focus.focus();
  await focus.fill('16');
  await expect.poll(()=>canvasEdgeMark(page)).toEqual(targetMark);
  await thermalEdge.focus();
  await expect.poll(()=>canvasEdgeMark(page)).toEqual(targetMark);
  await page.mouse.move(900,50);
  await thermalEdge.blur();
  await expect.poll(()=>canvasEdgeMark(page)).toEqual(beforeMark);
  await focus.focus();
  await soffit.locator('summary').first().click();
  await expect.poll(()=>canvasEdgeMark(page)).toEqual(beforeMark);
  await soffit.locator('summary').first().click();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
  await derFButton(soffit,'Preview perimeter and soffit').click();
  await expect(soffit.getByText('Included soffit: 179.56 SF',{exact:true})).toBeVisible();
  for(const name of ['Fascia','Eavestrough','Soffit run']){
   await expect(soffit.getByText('Proposed '+name+': 140.00 LF',{exact:true})).toBeVisible();
  }
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
  await derFButton(soffit,'Cancel coordinated review').click();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
  await derFButton(soffit,'Preview perimeter and soffit').click();
  await derFButton(soffit,'Apply perimeter and soffit').click();
  const saved=await roofSnapshot(page);
  const after=roofOf(saved);
  expect(after.filter(e=>other.some(other=>other.id===e.id))).toEqual(other);
  expect(saved.workspaces.find(w=>w.type==='floor')).toEqual(doc.workspaces.find(w=>w.type==='floor'));
  const rows=measureRoof('roof',after).rows;
  for(const code of ['roof.fascia','roof.gutter','roof.soffit.run']){
   const quantity=rows.filter(row=>row.code===code&&row.status==='measured').reduce((sum,row)=>sum+(row.status==='measured'?row.quantity:0),0);
   expect(quantity,code).toBeCloseTo(140,6);
  }
  expect(rows.filter(r=>r.code==='roof.soffit.area'&&r.status==='measured').reduce((sum,r)=>sum+(r.status==='measured'?r.quantity:0),0)).toBeCloseTo(179.5555556,5);
  expect(after.filter(e=>e.kind==='roofSurface'&&e.purpose==='insulation')).toHaveLength(0);
  const selected=page.getByRole('region',{name:'Roof selection'});
  await expect(selected).toContainText(first.length+' roof entities selected');
  const undo=page.getByTitle('Undo (Ctrl+Z)',{exact:true});
  const redo=page.getByTitle('Redo (Ctrl+Y)',{exact:true});
  if(!irregular){
   await openRoofCard(thermal);
   await thermal.getByLabel('Derived insulation basis').selectOption('horizontal');
   await thermal.getByLabel('Derived insulation material').selectOption('blown fiberglass');
   await derFButton(thermal,'Preview insulation derivation').click();
   await expect(derFButton(thermal,'Confirm and apply insulation')).toBeEnabled();
  }
  await undo.click();
  await expect(selected).toContainText(first.length+' roof entities selected');
  await openRoofCard(perimeter);
  await expect(perimeter.getByText('Entire selected Roof assembly',{exact:true})).toBeVisible();
  await expect(derFButton(thermal,'Confirm and apply insulation')).toHaveCount(0);
  await expect(undo).toBeDisabled();
  expect((await roofSnapshot(page)).workspaces).toEqual(doc.workspaces);
  await redo.click();
  await expect(selected).toContainText(first.length+' roof entities selected');
  await expect(redo).toBeDisabled();
  await expect(derFButton(thermal,'Confirm and apply insulation')).toHaveCount(0);
  await openRoofCard(thermal);
  await expect(thermal.getByLabel('Derived insulation material')).toHaveValue('');
  await openRoofCard(soffit);
  await expect(uniform).toHaveValue('16');
  expect((await roofSnapshot(page)).workspaces).toEqual(saved.workspaces);
  await importRoofFixture(page,saved,'saved-coordinated-roof.json');
  expect(roofOf(await roofSnapshot(page))).toEqual(after);
 });
}

test('DER-F mixed corner review, disclosure feedback, blank and stale coordinated input',async ({page})=>{
 const {doc,first}=await derFSource(page,false,true);
 const before=roofOf(doc),soffit=derFSoffit(page),perimeter=derFPerimeter(page);
 await derFAssembly(page,first[0].id);
 await derFInclude(page,['Bulk soffit run']);
 const uniform=soffit.getByLabel('Uniform overhang (in)',{exact:true});
 await expect(uniform).toHaveValue('16');
 await uniform.fill('');
 await derFButton(soffit,'Preview perimeter and soffit').click();
 await expect(soffit.getByRole('alert')).toContainText('Enter a nonnegative');
 await soffit.locator('summary').first().click();
 await expect(uniform).not.toBeVisible();
 await expect(soffit.getByRole('alert')).toBeVisible();
 await soffit.locator('summary').first().click();
 await expect(uniform).toHaveValue('');
 await uniform.fill('not a dimension');
 await expect(uniform).toHaveAttribute('aria-invalid','true');
 await derFButton(soffit,'Preview perimeter and soffit').click();
 await expect(derFButton(soffit,'Apply perimeter and soffit')).toHaveCount(0);
 await uniform.fill('16');
 await derFButton(soffit,'Preview perimeter and soffit').click();
 const corner=soffit.getByRole('checkbox',{name:/Confirm corner treatment/});
 await expect(corner).toBeVisible();
 await expect(derFButton(soffit,'Apply perimeter and soffit')).toBeDisabled();
 await corner.check();
 await expect(derFButton(soffit,'Apply perimeter and soffit')).toBeEnabled();
 await perimeter.getByLabel('Bulk fascia',{exact:true}).selectOption('included');
 await expect(derFButton(soffit,'Apply perimeter and soffit')).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
 await derFButton(soffit,'Preview perimeter and soffit').click();
 await expect(corner).not.toBeChecked();
 await derFButton(soffit,'Cancel coordinated review').click();
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
 await derFButton(soffit,'Preview perimeter and soffit').click();
 await derFSelect(page,first[0].id);
 await expect(derFButton(soffit,'Apply perimeter and soffit')).toHaveCount(0);
 await expect(perimeter.getByText('Selected Roof plane',{exact:true})).not.toBeVisible();
 await perimeter.locator('summary').click();
 await expect(perimeter.getByText('Selected Roof plane',{exact:true})).toBeVisible();
 expect(roofOf(await roofSnapshot(page))).toEqual(before);
 await derFAssembly(page,first[0].id);
 await derFInclude(page,['Bulk soffit run']);
 await soffit.getByText('Individual overhang depths',{exact:true}).click();
 await soffit.getByLabel('north overhang (in)',{exact:true}).fill('24');
 await soffit.getByLabel('west overhang (in)',{exact:true}).fill('0');
 await derFButton(soffit,'Preview perimeter and soffit').click();
 await corner.check();
 await derFButton(soffit,'Apply perimeter and soffit').click();
 const scope=roofOf(await roofSnapshot(page)).filter(edge=>first.some(member=>member.id===edge.id));
 const depths=scope.flatMap(edge=>edge.kind==='roofEdge'&&edge.physicalOverhang?[edge.physicalOverhang.depthFt]:[]);
 expect(depths.sort((a,b)=>a-b)).toEqual([0,16/12,16/12,2]);
});

async function openRoofCard(card: ReturnType<typeof derFPerimeter>) {
 const summary=card.locator('summary').first();
 if(await summary.locator('..').getAttribute('open')===null)await summary.click();
}

const advancedOverhang=(page:Page)=>page.getByRole('region',{name:'Advanced physical overhang',exact:true});

async function expectResidentialDraft(page:Page){
 const perimeter=derFPerimeter(page);
 await expect(perimeter.getByLabel('Bulk fascia',{exact:true})).toHaveValue('included');
 await expect(perimeter.getByLabel('Bulk eavestrough',{exact:true})).toHaveValue('included');
 await expect(perimeter.getByLabel('Bulk soffit run',{exact:true})).toHaveValue('included');
 await expect(perimeter.getByRole('checkbox',{name:'Apply standard interior-edge exclusions'})).toBeChecked();
 await expect(perimeter.locator('summary').first()).toContainText('Pending residential construction draft');
 await expect(derFSoffit(page).getByLabel('Uniform overhang (in)',{exact:true})).toBeVisible();
 await expect(derFSoffit(page).getByLabel('Uniform overhang (in)',{exact:true})).toHaveValue('16');
 await expect(derFButton(derFSoffit(page),'Preview perimeter and soffit')).toBeVisible();
}

for(const polygon of [false,true]){
 test('DER-F-R2 successful '+(polygon?'polygon':'rectangular')+' Apply selects committed assembly and presents uncommitted residential drafts',async ({page})=>{
  let panel:ReturnType<Page['getByRole']>;
  if(polygon){
   panel=await polygonAssembly(page);
   await traceExactRoofL(page);
  }else{
   await rectangle(page);
   await dimensions(page,'40,30');
   await derFButton(page,'6:12').click();
   await derFButton(page,'Create roof assembly').click();
   panel=page.locator('section').filter({has:page.getByRole('heading',{name:'Roof assembly configuration',exact:true})});
   const beforeCancel=roofOf(await roofSnapshot(page));
   await derFButton(panel,'Preview').click();
   await derFButton(panel,'Cancel').click();
   expect(roofOf(await roofSnapshot(page))).toEqual(beforeCancel);
   await expect(page.getByRole('region',{name:'Roof selection'})).toHaveCount(0);
   await derFButton(page,'Create roof assembly').click();
  }
  const before=roofOf(await roofSnapshot(page));
  await derFButton(panel,'Preview').click();
  await roofView(page,'Quantities').click();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
  await derFButton(panel,'Apply').click();
  await expect(roofView(page,'Construction')).toHaveAttribute('aria-pressed','true');
  const saved=roofOf(await roofSnapshot(page));
  const structural=saved.filter(e=>e.kind==='roofPlane'||e.kind==='roofEdge');
  expect(structural).toHaveLength(polygon?20:13);
  expect(saved).toEqual(structural);
  expect(structural.every(e=>!e.id.startsWith('polygon-preview:'))).toBe(true);
  expect(structural.filter(e=>e.kind==='roofEdge').every(edge=>
   !edge.physicalOverhang&&Object.values(edge.applicability??{}).every(value=>value==='unspecified'))).toBe(true);
  await expect(page.getByRole('region',{name:'Roof selection'})).toContainText(structural.length+' roof entities selected');
  await expectResidentialDraft(page);
  await roofView(page,'Quantities').click();
  await expect(page.getByLabel('Quantity scope')).toHaveValue('assembly:'+structural[0].roofGroupId);
  await roofView(page,'Construction').click();
  const perimeter=derFPerimeter(page),soffit=derFSoffit(page);
  await perimeter.locator('summary').first().click();
  await expect(perimeter.getByLabel('Bulk fascia',{exact:true})).not.toBeVisible();
  await openRoofCard(perimeter);
  await derFButton(soffit,'Preview perimeter and soffit').click();
  expect(roofOf(await roofSnapshot(page))).toEqual(saved);
  await derFButton(soffit,'Cancel coordinated review').click();
  expect(roofOf(await roofSnapshot(page))).toEqual(saved);
  await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
  expect(roofOf(await roofSnapshot(page))).toEqual(before);
 });
}

test('DER-F-R2 window reselection resolves both roofs with associated construction',async ({page})=>{
 await page.setViewportSize({width:3200,height:1200});
 const {doc,first,other}=await derFSource(page,true);
 const original=roofOf(doc);
 const perimeter=derFPerimeter(page),soffit=derFSoffit(page),thermal=derFThermal(page);
 async function reviewAndApply(){
  await openRoofCard(perimeter);
  await expectResidentialDraft(page);
  await derFButton(soffit,'Preview perimeter and soffit').click();
  await expect(soffit.getByText('Included soffit: 179.56 SF',{exact:true})).toBeVisible();
  await derFButton(soffit,'Apply perimeter and soffit').click();
 }
 async function selectWindow(start:number,end:number,count:number) {
  await page.keyboard.press('Escape');
  await r4Drag(page,start,105,end,900);
  await expect(page.getByRole('region',{name:'Roof selection'})).toContainText(count+' roof entities selected');
  await openRoofCard(perimeter);
  await expect(perimeter.getByText('Entire selected Roof assembly',{exact:true})).toBeVisible();
  await expect(thermal).toBeVisible();
 }
 const edge=first.find(e=>e.kind==='roofEdge')!;
 await derFAssembly(page,edge.id);
 await reviewAndApply();
 const afterL=roofOf(await roofSnapshot(page));
 expect(afterL.filter(e=>other.some(member=>member.id===e.id))).toEqual(original.filter(e=>other.some(member=>member.id===e.id)));
 await selectWindow(130,1210,26);
 await expect(soffit).toBeVisible();
 await expect(perimeter.getByLabel('Bulk fascia',{exact:true})).toHaveValue('included');
 await expect(perimeter.locator('summary').first()).not.toContainText('Pending residential');
 await openRoofCard(thermal);
 await thermal.getByLabel('Derived insulation basis').selectOption('horizontal');
 await thermal.getByLabel('Derived insulation material').selectOption('blown fiberglass');
 await derFButton(thermal,'Preview insulation derivation').click();
 await expect(thermal.getByText('Horizontal insulation: 820.44 SF',{exact:true})).toBeVisible();
 await derFButton(thermal,'Confirm and apply insulation').click();
 const afterThermal=roofOf(await roofSnapshot(page));
 const insulation=afterThermal.filter(e=>e.kind==='roofSurface'&&e.purpose==='insulation');
 await selectWindow(130,1210,26+insulation.length);
 await page.getByTitle('Undo (Ctrl+Z)',{exact:true}).click();
 await expect(page.getByRole('region',{name:'Roof selection'})).toHaveCount(0);
 await expect(perimeter).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(afterL);
 await page.getByTitle('Redo (Ctrl+Y)',{exact:true}).click();
 await expect(page.getByRole('region',{name:'Roof selection'})).toHaveCount(0);
 expect(roofOf(await roofSnapshot(page))).toEqual(afterThermal);
 await selectWindow(1510,2650,13);
 await reviewAndApply();
 const afterBoth=roofOf(await roofSnapshot(page));
 expect(afterBoth.filter(e=>afterThermal.some(member=>member.id===e.id)&&!other.some(member=>member.id===e.id)))
  .toEqual(afterThermal.filter(e=>!other.some(member=>member.id===e.id)));
 await selectWindow(1510,2650,17);
 await expect(soffit).toBeVisible();
 await expect(perimeter.locator('summary').first()).not.toContainText('Pending residential');
 expect(roofOf(await roofSnapshot(page))).toEqual(afterBoth);
});

test('DER-F-R2 open-eave and unspecified drafts retain advanced physical and independent thermal construction',async ({page})=>{
 const {doc,first,other}=await derFSource(page,false);
 const perimeter=derFPerimeter(page),soffit=derFSoffit(page),thermal=derFThermal(page),advanced=advancedOverhang(page);
 await derFAssembly(page,first[0].id);
 await openRoofCard(perimeter);
 await expectResidentialDraft(page);
 const finish=perimeter.getByLabel('Bulk soffit run',{exact:true});
 const uniform=soffit.getByLabel('Uniform overhang (in)',{exact:true});
 await openRoofCard(thermal);
 await expect(thermal.getByLabel('Uniform thermal inset (in)',{exact:true})).toHaveValue('');
 await uniform.fill('');
 await derFButton(soffit,'Preview perimeter and soffit').click();
 await expect(soffit.getByRole('alert')).toContainText('nonnegative horizontal depth');
 await soffit.locator('summary').first().click();
 await expect(uniform).not.toBeVisible();
 await openRoofCard(soffit);
 await expect(uniform).toHaveValue('');
 await finish.selectOption({label:'Unspecified'});
 await expect(soffit).toHaveCount(0);
 await expect(advanced.getByLabel('Uniform overhang (in)',{exact:true})).not.toBeVisible();
 await finish.selectOption({label:'Enclosed / Finished soffit'});
 await expect(uniform).toHaveValue('');
 await uniform.fill('24');
 await derFButton(soffit,'Preview perimeter and soffit').click();
 await finish.selectOption({label:'Open eaves / No finished soffit'});
 await expect(derFButton(soffit,'Apply perimeter and soffit')).toHaveCount(0);
 await expect(soffit).toHaveCount(0);
 await expect(perimeter.getByLabel('Bulk fascia',{exact:true})).toHaveValue('included');
 await expect(perimeter.getByLabel('Bulk eavestrough',{exact:true})).toHaveValue('included');
 await openRoofCard(advanced);
 await expect(advanced.getByLabel('Uniform overhang (in)',{exact:true})).toHaveValue('24');
 await expect(derFButton(advanced,'Preview soffit derivation')).toBeDisabled();
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(doc));
 await derFButton(perimeter,'Preview assignments').click();
 await derFButton(perimeter,'Apply assignments').click();
 await derFButton(advanced,'Preview soffit derivation').click();
 await expect(advanced.getByText('Included soffit: 0.00 SF',{exact:true})).toBeVisible();
 await derFButton(advanced,'Apply soffit derivation').click();
 const physical=roofOf(await roofSnapshot(page));
 expect(physical.filter(e=>e.kind==='roofSurface')).toHaveLength(0);
 expect(physical.filter(e=>e.kind==='roofEdge'&&e.physicalOverhang?.depthFt===2)).toHaveLength(4);
 expect(physical.filter(e=>other.some(member=>member.id===e.id))).toEqual(other);
 await finish.selectOption('included');
 await expect(uniform).toHaveValue('24');
 await derFButton(perimeter,'Cancel assignments').click();
 await expect(finish).toHaveValue('excluded');
 await expect(soffit).toHaveCount(0);
 await openRoofCard(advanced);
 await expect(advanced.getByLabel('Uniform overhang (in)',{exact:true})).toHaveValue('24');
 expect(roofOf(await roofSnapshot(page))).toEqual(physical);
});

test('DER-F-R2 discarded residential draft stays discarded in the same scope',async ({page})=>{
 const {doc,first}=await derFSource(page,false);
 await derFAssembly(page,first[0].id);
 const perimeter=derFPerimeter(page);
 await openRoofCard(perimeter);
 await expectResidentialDraft(page);
 await derFButton(perimeter,'Cancel assignments').click();
 await expect(perimeter.getByLabel('Bulk soffit run',{exact:true})).toHaveValue('unspecified');
 await expect(derFSoffit(page)).toHaveCount(0);
 await openRoofCard(advancedOverhang(page));
 await expect(advancedOverhang(page).getByLabel('Uniform overhang (in)',{exact:true})).toHaveValue('');
 await perimeter.locator('summary').first().click();
 await openRoofCard(perimeter);
 await expect(perimeter.getByLabel('Bulk fascia',{exact:true})).toHaveValue('unspecified');
 expect(roofOf(await roofSnapshot(page))).toEqual(roofOf(doc));
});
