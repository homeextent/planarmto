# PlanarMTO — Google Antigravity & Gemini Operating Rules

## 1. Standing Authority & Coexistence
- `AGENTS.md` remains active and authoritative alongside this file. Obey all standing rules in `AGENTS.md`, `DEVELOPER.md`, `SYSTEM_BIBLE.md`, `ROADMAP.md`, and `docs/universal-workspace-standard.md` (UWS-R1).
- Do not infer implementation authorization from roadmap entries, UWS-R1 adoption registers, or historical documentation.
- Never perform application development directly on `staging` or `main`. Never commit directly to `main`, force-push, reset user work, or deploy to production (`v2.15.1` on SiteGround) without explicit owner authorization.

## 2. Risk-Based Execution Tiers
Classify every task before editing files:
- **Class A (Low Risk):** Isolated UI text, styling, or documentation fixes with no shared state or calculation impact. Implement directly, run targeted checks, and summarize changes.
- **Class B (Moderate Risk):** Bounded component or workflow updates within an authorized feature scope. Start with `/plan` to produce an **Implementation Plan artifact**, wait for explicit owner approval of the plan, implement, run the `validate-planarmto` skill, and present a **Walkthrough artifact** before staging/committing.
- **Class C (High Risk / Shared Architecture):** Any change touching shared drafting (`App.tsx`, `CadCanvas.tsx`, `Toolbar.tsx`, `cadMath.ts`, `objectSnapTracking.ts`), persistence/schema (`projectDocument.ts`, `workspaceController.ts`, `types.ts`, `storage.ts`, `planar-mto.php`), or measurement contracts. Require an explicit architectural plan artifact, owner sign-off before edits, full regression qualification (`validate-planarmto`), and leave changes unstaged in the working tree for independent review unless commit authority is explicitly granted.

## 3. Core Invariants
- **Schema & Units:** Preserve Project Schema `v3`, canonical feet, pitch rise per 12, and full internal precision (round only at display boundaries). Missing inputs remain unquantified—never zero.
- **Protected Baselines:** Foundation `R5.12` is frozen. Roof `C.1S-B1` is protected. Existing Floor formulas and rate/supplier sync contracts are protected.
- **Testing Integrity:** Use Node 22 and locked dependencies (`npm ci` only when lockfile changes). Never skip, delete, or weaken existing tests to achieve green results.
- **Token Hygiene:** Redirect verbose build and test logs to `/tmp/` (e.g., `npm run build > /tmp/build.log 2>&1`). Summarize pass/fail results inline. Only read full log contents on failure to diagnose the issue.

- **Model Hygiene Reminder:** Before beginning a Class C architectural plan or multi-file audit, verify the active session model; if running on a fast/low-thinking tier, advise switching to Orchestrator or a High-reasoning model (`Gemini 4 Neon` or `Gemini 4 Carbon`) before proceeding.
