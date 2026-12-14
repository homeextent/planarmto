import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RESIDENTIAL_PHOTO_REFERENCE_PRESETS,
  adjustFeetPerPixelForDownsample,
  applyHomography,
  computeRectifiedProjection,
  invertMat3,
  solveHomography3x3,
  validatePerspectiveQuad,
  warpImageDataBilinear,
  type Point2D,
} from '../src/engine/imagePerspectiveTransform';
import {
  MAX_PHOTO_BYTES,
  buildPhotoUnderlayImage,
  validatePhotoFile,
} from '../src/utils/photoUnderlayImporter';
import {
  RESIDENTIAL_WORKSPACE_PRESETS,
  getUnderlayCalibrationDisplay,
} from '../src/engine/pdfScaleCalibration';
import { createBlankProject } from '../src/engine/samplePlans';
import {
  createProjectDocument,
  deserializeProjectDocument,
  readProjectDocument,
  serializeProjectDocument,
} from '../src/engine/projectDocument';
import { addWorkspace } from '../src/engine/workspaceController';

test('validatePerspectiveQuad canonicalizes arbitrary clockwise/CCW order to [TL, TR, BR, BL]', () => {
  // Shuffled order of a tilted trapezoid
  const pts: Point2D[] = [
    { x: 620, y: 520 }, // BR
    { x: 220, y: 200 }, // TL
    { x: 180, y: 510 }, // BL
    { x: 580, y: 210 }, // TR
  ];
  const res = validatePerspectiveQuad(pts);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.quad[0], { x: 220, y: 200 }); // TL
  assert.deepEqual(res.quad[1], { x: 580, y: 210 }); // TR
  assert.deepEqual(res.quad[2], { x: 620, y: 520 }); // BR
  assert.deepEqual(res.quad[3], { x: 180, y: 510 }); // BL
  assert.ok(res.areaPx2 > 100_000);
});

test('validatePerspectiveQuad rejects concave, collinear, duplicate, and degenerate quads', () => {
  // Concave (interior vertex)
  const concave = validatePerspectiveQuad([
    { x: 100, y: 100 },
    { x: 500, y: 100 },
    { x: 250, y: 200 }, // concave dent
    { x: 100, y: 500 },
  ]);
  assert.equal(concave.ok, false);

  // Collinear
  const collinear = validatePerspectiveQuad([
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 200, y: 0 },
    { x: 100, y: 100 },
  ]);
  assert.equal(collinear.ok, false);

  // Duplicate / too close
  const dup = validatePerspectiveQuad([
    { x: 100, y: 100 },
    { x: 100.5, y: 100.5 },
    { x: 400, y: 400 },
    { x: 100, y: 400 },
  ]);
  assert.equal(dup.ok, false);

  // Non-finite
  const nonFinite = validatePerspectiveQuad([
    { x: Number.NaN, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ]);
  assert.equal(nonFinite.ok, false);
});

test('solveHomography3x3 and computeRectifiedProjection recover exact isotropic facade geometry (<0.01% error)', () => {
  // Ground-truth facade in world feet: 32' wide x 18' tall wall, containing a 16' x 7' garage door
  // at x=[8, 24], y=[11, 18] (y downward from top of wall).
  // Synthesize an angled perspective camera view via a known projective homography.
  const worldGarage: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 8, y: 11 },
    { x: 24, y: 11 },
    { x: 24, y: 18 },
    { x: 8, y: 18 },
  ];
  const photoGarage: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 340, y: 490 }, // TL (keystoned inward)
    { x: 860, y: 520 }, // TR (tilted slightly)
    { x: 920, y: 760 }, // BR (wider at bottom)
    { x: 300, y: 740 }, // BL
  ];

  const cam = solveHomography3x3(worldGarage, photoGarage);
  assert.equal(cam.ok, true);
  if (!cam.ok) return;

  // Verify matrix inversion identity
  const invCheck = invertMat3(cam.forward);
  assert.ok(invCheck);
  const backPt = applyHomography(cam.inverse, photoGarage[2]);
  assert.ok(Math.abs(backPt.x - 24) < 1e-6);
  assert.ok(Math.abs(backPt.y - 18) < 1e-6);

  // Project two independent facade landmarks (top-left and top-right of the 32' x 18' wall)
  const photoWallTL = applyHomography(cam.forward, { x: 0, y: 0 });
  const photoWallTR = applyHomography(cam.forward, { x: 32, y: 0 });
  const photoWallBR = applyHomography(cam.forward, { x: 32, y: 18 });

  // Now rectify using ONLY the 4 garage door pins + known 16' x 7' dimensions
  const proj = computeRectifiedProjection(1200, 900, photoGarage, 16, 7);
  assert.equal(proj.ok, true);
  if (!proj.ok) return;

  // 1. Exact isotropic aspect ratio on the reference rectangle
  const fppX = 16 / proj.dstReferenceRect.width;
  const fppY = 7 / proj.dstReferenceRect.height;
  assert.ok(Math.abs(fppX - fppY) / fppX < 1e-9, 'X and Y feetPerPixel must be identical');
  assert.ok(Math.abs(proj.feetPerPixel - fppX) < 1e-9);

  // 2. Full facade is preserved (dstWidth/dstHeight larger than reference rectangle)
  assert.ok(proj.dstWidth > proj.dstReferenceRect.width * 1.2);
  assert.ok(proj.dstHeight > proj.dstReferenceRect.height * 1.2);

  // 3. Independent wall width (32'), height (18'), and diagonal (sqrt(32^2 + 18^2)) match < 0.01%
  const rectWallTL = applyHomography(proj.forwardHomography, photoWallTL);
  const rectWallTR = applyHomography(proj.forwardHomography, photoWallTR);
  const rectWallBR = applyHomography(proj.forwardHomography, photoWallBR);

  const measuredWidthFt = Math.hypot(rectWallTR.x - rectWallTL.x, rectWallTR.y - rectWallTL.y) * proj.feetPerPixel;
  const measuredHeightFt = Math.hypot(rectWallBR.x - rectWallTR.x, rectWallBR.y - rectWallTR.y) * proj.feetPerPixel;
  const measuredDiagFt = Math.hypot(rectWallBR.x - rectWallTL.x, rectWallBR.y - rectWallTL.y) * proj.feetPerPixel;
  const expectedDiagFt = Math.hypot(32, 18);

  assert.ok(Math.abs(measuredWidthFt - 32) / 32 < 0.0001, `width error: ${measuredWidthFt}`);
  assert.ok(Math.abs(measuredHeightFt - 18) / 18 < 0.0001, `height error: ${measuredHeightFt}`);
  assert.ok(Math.abs(measuredDiagFt - expectedDiagFt) / expectedDiagFt < 0.0001);
});

test('computeRectifiedProjection safely clamps steep upward horizon angles within maxEdgePx', () => {
  // Very steep upward keystone where top edge is much narrower than bottom edge
  const steepQuad: Point2D[] = [
    { x: 480, y: 380 },
    { x: 520, y: 380 },
    { x: 850, y: 760 },
    { x: 150, y: 760 },
  ];
  const proj = computeRectifiedProjection(1000, 800, steepQuad, 16, 7, { maxEdgePx: 1600 });
  assert.equal(proj.ok, true);
  if (!proj.ok) return;
  assert.equal(proj.horizonClamped, true);
  assert.ok(proj.dstWidth <= 1600 && proj.dstHeight <= 1600);
  assert.ok(proj.feetPerPixel > 0 && Number.isFinite(proj.feetPerPixel));
});

test('warpImageDataBilinear accurately warps RGBA buffers and preserves scale under cropRect', () => {
  const srcW = 100;
  const srcH = 80;
  const src = new Uint8ClampedArray(srcW * srcH * 4);
  // Paint a solid red rectangle at x=[20, 80), y=[20, 60) and blue elsewhere
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const idx = (y * srcW + x) * 4;
      const inRect = x >= 20 && x < 80 && y >= 20 && y < 60;
      src[idx] = inRect ? 220 : 20;
      src[idx + 1] = 40;
      src[idx + 2] = inRect ? 20 : 200;
      src[idx + 3] = 255;
    }
  }

  const quad: Point2D[] = [
    { x: 20, y: 20 },
    { x: 80, y: 20 },
    { x: 80, y: 60 },
    { x: 20, y: 60 },
  ];
  const proj = computeRectifiedProjection(srcW, srcH, quad, 12, 8);
  assert.equal(proj.ok, true);
  if (!proj.ok) return;

  const fullWarp = warpImageDataBilinear(
    src,
    srcW,
    srcH,
    proj.inverseHomography,
    proj.dstWidth,
    proj.dstHeight
  );
  assert.equal(fullWarp.width, proj.dstWidth);
  assert.equal(fullWarp.height, proj.dstHeight);

  // Center of the reference rectangle must be solid red (220, 40, 20, 255)
  const cx = Math.floor(proj.dstReferenceRect.x + proj.dstReferenceRect.width / 2);
  const cy = Math.floor(proj.dstReferenceRect.y + proj.dstReferenceRect.height / 2);
  const centerIdx = (cy * fullWarp.width + cx) * 4;
  assert.equal(fullWarp.data[centerIdx], 220);
  assert.equal(fullWarp.data[centerIdx + 2], 20);
  assert.equal(fullWarp.data[centerIdx + 3], 255);

  // Cropped warp restricted to dstReferenceRect returns exact cropped dimensions and red pixels
  const cropped = warpImageDataBilinear(
    src,
    srcW,
    srcH,
    proj.inverseHomography,
    proj.dstWidth,
    proj.dstHeight,
    proj.dstReferenceRect
  );
  assert.equal(cropped.width, Math.round(proj.dstReferenceRect.width));
  assert.equal(cropped.height, Math.round(proj.dstReferenceRect.height));
  const cropCenterIdx = (Math.floor(cropped.height / 2) * cropped.width + Math.floor(cropped.width / 2)) * 4;
  assert.equal(cropped.data[cropCenterIdx], 220);
  assert.equal(cropped.data[cropCenterIdx + 2], 20);
});

test('adjustFeetPerPixelForDownsample and buildPhotoUnderlayImage preserve scale and UWS-PRJ-08 gating', () => {
  const fppBefore = 0.02; // 50 px/ft
  const adjusted = adjustFeetPerPixelForDownsample(fppBefore, 0.5);
  assert.equal(adjusted, 0.04); // 25 px/ft after 0.5x downsample

  const rectifiedUnderlay = buildPhotoUnderlayImage({
    filename: 'front-elevation.jpg',
    originalWidth: 4032,
    originalHeight: 3024,
    encoded: {
      src: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
      width: 1200,
      height: 900,
      downsampleRatio: 0.75,
      mime: 'image/webp',
      encodedChars: 68,
    },
    rectification: {
      feetPerPixelBeforeDownsample: 0.015,
      metadata: {
        referenceWidthFeet: 16,
        referenceHeightFeet: 7,
        referencePresetLabel: RESIDENTIAL_PHOTO_REFERENCE_PRESETS[0].label,
        cropped: true,
      },
    },
  });

  assert.equal(rectifiedUnderlay.isLocked, true);
  assert.ok(Math.abs(rectifiedUnderlay.feetPerPixel - 0.02) < 1e-12);
  assert.equal(rectifiedUnderlay.calibration?.status, 'preset_unverified');
  assert.equal(rectifiedUnderlay.calibration?.method, 'photo_rectification');
  assert.equal(rectifiedUnderlay.photoSource?.rectified, true);
  assert.equal(getUnderlayCalibrationDisplay(rectifiedUnderlay)?.needsVerification, true);

  const flatUnderlay = buildPhotoUnderlayImage({
    filename: 'rear-flat.png',
    originalWidth: 2000,
    originalHeight: 1500,
    encoded: {
      src: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
      width: 1600,
      height: 1200,
      downsampleRatio: 0.8,
      mime: 'image/jpeg',
      encodedChars: 52,
    },
  });
  assert.equal(flatUnderlay.isLocked, true);
  assert.equal(flatUnderlay.calibration?.status, 'uncalibrated');
  assert.equal(flatUnderlay.calibration?.method, 'none');
  assert.equal(flatUnderlay.photoSource?.rectified, false);
});

test('validatePhotoFile accepts JPG/PNG/WebP and rejects HEIC, unsupported formats, and >50MB files', () => {
  assert.equal(validatePhotoFile({ name: 'facade.jpg', type: 'image/jpeg', size: 2_500_000 }).ok, true);
  assert.equal(validatePhotoFile({ name: 'facade.png', type: 'image/png', size: 1_200_000 }).ok, true);
  assert.equal(validatePhotoFile({ name: 'facade.webp', type: 'image/webp', size: 900_000 }).ok, true);

  const heic = validatePhotoFile({ name: 'IMG_1024.HEIC', type: 'image/heic', size: 3_000_000 });
  assert.equal(heic.ok, false);
  if (!heic.ok) {
    assert.equal(heic.isHeic, true);
    assert.match(heic.error, /HEIC\/HEIF/i);
  }

  const badType = validatePhotoFile({ name: 'plan.tiff', type: 'image/tiff', size: 1_000_000 });
  assert.equal(badType.ok, false);

  const tooBig = validatePhotoFile({ name: 'huge.jpg', type: 'image/jpeg', size: MAX_PHOTO_BYTES + 1 });
  assert.equal(tooBig.ok, false);
});

test('Schema v3 ProjectDocument validates and round-trips photoSource and rejects malformed records', () => {
  const baseDoc = createProjectDocument(createBlankProject(), 'ws-floor-1');
  const added = addWorkspace(baseDoc, 'ws-elev-1', 'Front Elevation', 'elevation');
  const elevId = added.activeWorkspaceId;

  const photoUnderlay = buildPhotoUnderlayImage({
    filename: 'front.jpg',
    originalWidth: 4000,
    originalHeight: 3000,
    encoded: {
      src: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/',
      width: 1600,
      height: 1200,
      downsampleRatio: 0.8,
      mime: 'image/jpeg',
      encodedChars: 52,
    },
    rectification: {
      feetPerPixelBeforeDownsample: 0.02,
      metadata: {
        referenceWidthFeet: 16,
        referenceHeightFeet: 7,
        referencePresetLabel: "16' × 7' Double Garage Door",
        cropped: false,
      },
    },
  });

  const withPhoto = {
    ...added,
    workspaces: added.workspaces.map((w) =>
      w.id === elevId ? { ...w, geometry: { ...w.geometry, underlay: photoUnderlay } } : w
    ),
  };

  readProjectDocument(withPhoto);
  const parsed = deserializeProjectDocument(serializeProjectDocument(withPhoto));
  const roundTripped = parsed.workspaces.find((w) => w.id === elevId)?.geometry.underlay;
  assert.equal(roundTripped?.photoSource?.filename, 'front.jpg');
  assert.equal(roundTripped?.photoSource?.rectified, true);
  assert.equal(roundTripped?.photoSource?.rectification?.referenceWidthFeet, 16);
  assert.equal(roundTripped?.calibration?.method, 'photo_rectification');

  // Reject photo_rectification calibration without photoSource
  const missingPhotoSource = structuredClone(withPhoto);
  delete missingPhotoSource.workspaces.find((w) => w.id === elevId)!.geometry.underlay!.photoSource;
  assert.throws(() => readProjectDocument(missingPhotoSource), /photo_rectification calibration requires photo source/);

  // Reject underlay having both pdfSource and photoSource
  const bothSources = structuredClone(withPhoto);
  bothSources.workspaces.find((w) => w.id === elevId)!.geometry.underlay!.pdfSource = {
    filename: 'sheet.pdf',
    page: 1,
    width: 1000,
    height: 800,
  };
  assert.throws(() => readProjectDocument(bothSources), /cannot have both PDF and photo source/);
});

test('RESIDENTIAL_WORKSPACE_PRESETS.elevation includes Exterior Elevations and directional facade presets', () => {
  const presets = RESIDENTIAL_WORKSPACE_PRESETS.elevation;
  assert.equal(presets[0], 'Exterior Elevations');
  assert.ok(presets.includes('Front Elevation'));
  assert.ok(presets.includes('Rear Elevation'));
  assert.ok(presets.includes('Left Elevation'));
  assert.ok(presets.includes('Right Elevation'));
});
