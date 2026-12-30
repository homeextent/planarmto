---
name: validate-planarmto
description: Runs PlanarMTO TypeScript lint, Node measurement/persistence suites, production build, Playwright Chromium tests, PHP syntax check, PDF worker byte verification, and isolated WordPress integration.
---

# PlanarMTO Validation Skill

Execute validation proportionate to the task tier using Node 22 and locked dependencies. `.github/workflows/validate.yml` is the exact CI command authority. Run `npm ci` in fresh environments or when lockfiles change, and run `npx --no-install playwright install --with-deps chromium` when Playwright Chromium is not yet installed.

## Mode 1: Fast Local Gate (Class A & Iterative Development)
Run TypeScript check, targeted test file(s), and production build:
```bash
npm run lint
npx --no-install tsx --test <target-test-file>
npm run build
```

## Mode 2: Full Release & Integration Gate (Class B/C & PR Qualification)
Matches `.github/workflows/validate.yml` — **19 mandatory Node test suites (`556` tests)** + **14 Playwright Chromium spec files (`79` tests)** = **`635` CI tests** + Stage 5 isolated WordPress integration.

### Stage 1 — Lint & Node Test Suites
```bash
npm run lint
npx --no-install tsx --test tests/persistence.test.ts
npx --no-install tsx --test tests/project-document.test.ts
npx --no-install tsx --test tests/workspace-controller.test.ts
npx --no-install tsx --test tests/measurement-contracts.test.ts
npx --no-install tsx --test tests/roof-measurements.test.ts
npx --no-install tsx --test tests/foundation-measurements.test.ts
npx --no-install tsx --test tests/floor-measurements.test.ts
npx --no-install tsx --test tests/tape-measure.test.ts
npx --no-install tsx --test tests/pdf-scale-calibration.test.ts
npx --no-install tsx --test tests/elevation-workspace.test.ts
npx --no-install tsx --test tests/elevation-measurements.test.ts
npx --no-install tsx --test tests/exterior-envelope-authority.test.ts
npx --no-install tsx --test tests/project-takeoff-reporting.test.ts
npx --no-install tsx --test tests/material-catalogue-pricing.test.ts
npx --no-install tsx --test tests/project-settings-and-catalog.test.ts
npx --no-install tsx --test tests/elevation-photo-import.test.ts
npx --no-install tsx --test tests/cad-drafting-core.test.ts
npx --no-install tsx --test tests/roof-direct-controller.test.ts
npx --no-install tsx --test tests/site-measurements.test.ts
```

### Stage 2 — Build & Audit
```bash
npm run build
npm audit --audit-level=high
```

### Stage 3 — Chromium Browser Tests
Verify port 4173 is free before starting Playwright's strict-port preview server. If occupied, verify process ownership and obtain explicit owner authorization before terminating any process (do not run blanket `fuser -k`):
```bash
ss -tlnp 'sport = :4173'
npx --no-install playwright test
```

### Stage 4 — PHP & PDF Worker Verification
```bash
php -l planar-mto.php
```

PDF.js worker byte verification:
```bash
worker=$(find dist/assets -type f -name 'pdf.worker*.js' -print -quit)
test -n "$worker"
test -z "$(find dist/assets -type f -name 'pdf.worker*.mjs' -print -quit)"
grep -lF "$(basename "$worker")" dist/assets/pdfUnderlayImporter-*.js
cmp node_modules/pdfjs-dist/build/pdf.worker.min.mjs "$worker"
```

### Stage 5 — Isolated WordPress Integration
```bash
bash tests/wordpress-integration.sh
```
Requires Docker with WordPress and MariaDB containers. Report missing environment capability rather than assume pass.

## Reporting Requirements
- Report exact pass/fail counts per stage.
- Do not merge overlapping runs or aggregate counts across stages.
- Never skip, delete, or weaken tests to achieve green results.
- Reproduce failures with synthetic data and traces before concluding product defect.
