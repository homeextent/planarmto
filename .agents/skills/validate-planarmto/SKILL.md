---
name: validate-planarmto
description: Runs PlanarMTO TypeScript lint, Node measurement/persistence suites, production build, Playwright Chromium tests, PHP syntax check, PDF worker byte verification, and isolated WordPress integration.
---

# PlanarMTO Validation Skill

Execute validation proportionate to the task tier using Node 22 and existing `node_modules` (do not run `npm ci` unless dependencies changed).

## Mode 1: Fast Local Gate (Class A & Iterative Development)
Run TypeScript check, targeted test file(s), and production build:
```bash
npm run lint
npx --no-install tsx --test <target-test-file>
npm run build
```

## Mode 2: Full Release & Integration Gate (Class B/C & PR Qualification)
Matches `.github/workflows/validate.yml` — baseline: 499 Node + 146 Chromium = 645 tests.

### Stage 1 — Lint & Node Test Suites
```bash
npm run lint
npx --no-install tsx --test tests/persistence.test.ts
npx --no-install tsx --test tests/project-document.test.ts
npx --no-install tsx --test tests/workspace-controller.test.ts
npx --no-install tsx --test tests/measurement-contracts.test.ts
npx --no-install tsx --test tests/roof-measurements.test.ts
npx --no-install tsx --test tests/foundation-measurements.test.ts
```

### Stage 2 — Build & Audit
```bash
npm run build
npm audit --audit-level=high
```

### Stage 3 — Chromium Browser Tests
```bash
fuser -k 4173/tcp 2>/dev/null || true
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
```

## Mode 2: Full Release & Integration Gate (Class B/C & PR Qualification)
Matches `.github/workflows/validate.yml` — baseline: 499 Node + 146 Chromium = 645 tests.

### Stage 1 — Lint & Node Test Suites
```bash
npm run lint
npx --no-install tsx --test tests/persistence.test.ts
npx --no-install tsx --test tests/project-document.test.ts
npx --no-install tsx --test tests/workspace-controller.test.ts
npx --no-install tsx --test tests/measurement-contracts.test.ts
npx --no-install tsx --test tests/roof-measurements.test.ts
npx --no-install tsx --test tests/foundation-measurements.test.ts
```

### Stage 2 — Build & Audit
```bash
npm run build
npm audit --audit-level=high
```

### Stage 3 — Chromium Browser Tests
```bash
fuser -k 4173/tcp 2>/dev/null || true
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
