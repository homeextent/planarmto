# PlanarMTO — Google Antigravity & Gemini Operating Rules

## 1. Standing Authority & Coexistence
- `AGENTS.md` remains active and authoritative alongside this file. Obey all standing rules in `AGENTS.md`, `DEVELOPER.md`, `SYSTEM_BIBLE.md`, `ROADMAP.md`, and `docs/universal-workspace-standard.md` (UWS-R1).
- Do not infer implementation authorization from roadmap entries, UWS-R1 adoption registers, or historical documentation.
- Never perform application development directly on `staging` or `main`. Never commit directly to `main`. Never force-push, reset, clean, discard user work, or deploy to production (`v2.18.0` on SiteGround) without explicit owner authorization.

## 2. Risk-Based Execution Tiers
Classify every **owner-authorized** task before editing files (no tier grants preauthorization to modify unrequested files or bypass `AGENTS.md` / `DEVELOPER.md`):
- **Class A (Low Risk):** Isolated UI text, styling, or documentation fixes within an explicitly authorized scope, with no shared state or calculation impact. No separate architectural plan artifact is required; implement directly, run targeted checks, and summarize changes.
- **Class B (Moderate Risk):** Bounded component or workflow updates within an authorized feature scope. Produce a written **Implementation Plan artifact**, wait for explicit owner approval of the plan, implement, run the `validate-planarmto` skill, and present a **Walkthrough artifact** before staging/committing.
- **Class C (High Risk / Shared Architecture):** Any change touching shared drafting (`App.tsx`, `CadCanvas.tsx`, `Toolbar.tsx`, `cadMath.ts`, `objectSnapTracking.ts`), persistence/schema (`projectDocument.ts`, `workspaceController.ts`, `types.ts`, `storage.ts`, `planar-mto.php`), or measurement contracts. Require an explicit architectural **Implementation Plan artifact**, owner sign-off before edits, full regression qualification (`validate-planarmto`), and leave changes unstaged in the working tree for independent review unless commit authority is explicitly granted.

## 3. Core Invariants
- **Schema & Units:** Preserve Project Schema `v3`, canonical feet, pitch rise per 12, and full internal precision (round only at display boundaries). Missing inputs remain unquantified—never zero.
- **Protect Accepted Functionality, Not Obsolete Data Representations:** PlanarMTO remains under active product development with no existing customer project inventory requiring backward compatibility. Do not introduce legacy adoption flags, historical quantity preservation branches, or unnecessary migration infrastructure solely to preserve development-era serialized project representations. Prioritize clean long-term architecture while protecting accepted functionality, current save/reopen, Undo/Redo, workspace isolation, and security.
- **Protected Baselines:** Foundation Option B (Stage 2, PR #67–#68, superseding retired `R5.12`), Roof `C.1S-B1` (with Stage 3 Floor-Style UI Overhaul & Roof Option B, PR #69–#70), and Floor `C.1E` are protected. Existing Floor formulas and rate/supplier sync contracts are protected.
- **Testing Integrity:** Use Node 22 and locked dependencies. `.github/workflows/validate.yml` is the exact CI command authority; run `npm ci` in fresh environments or when lockfiles change, and run `npx --no-install playwright install --with-deps chromium` when Playwright Chromium is not yet installed. Never skip, delete, or weaken existing tests to achieve green results.
- **Token Hygiene:** Redirect verbose build and test logs to `/tmp/` (e.g., `npm run build > /tmp/build.log 2>&1`). Summarize pass/fail results inline. Only read full log contents on failure to diagnose the issue.
- **Model Hygiene Reminder:** Before beginning a Class C architectural plan or multi-file audit, verify the active session is using a high-reasoning model tier; if running on a fast/low-thinking tier, advise switching to a high-reasoning model before proceeding.
