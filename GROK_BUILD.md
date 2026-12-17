# Jarvis MEP — Grok Build handbook

Jarvis MEP is a professional web app for 3D MEP/TGA design (German practice). Ventilation (Lüftung) comes first, with an in-app AI assistant ("Jarvis") for human–AI co-design. This file is the starting point for a new Grok Build project. See also `AGENTS.md` (agent guide) and `ARCHITECTURE.md` (file ownership, load order).

**Open roadmap:** `docs/ROADMAP.md` (Romanian). The next item is **I33**: fix the layer-rule text "Main lines low / branches drop" so it matches Toni's rules below.

## App structure

The app is `public/jarvis.html`, served by the TanStack Start host in `src/`.

1. **Minified core, `public/js/01..24-*.js`.** These are classic scripts, order-dependent and minified, with globals like `Q()` (current storey), `ce` (project), `Be()` (re-render) and `Ml` (network solver).
   - `01-03` and `17-19`: vendor (three.js etc.) plus physics (`md` Colebrook–White, `gd/TC/kC` sizing, `Ml` solver in `02`).
   - `04-16`: app functions (model, checks, editor/draw, project I/O, shafts, chat panel, terminals/AHU, rooms, air calc `13`, rules/library, routing `15`, findings).
   - `20-22`: init. `23-24`: fire compartments, building edits.
   - Keep edits small. Don't re-merge these into `jarvis.html`.
2. **Modular ES modules (put new logic here: pure core + thin `boot.js` glue, testable in Node):**
   - `public/routing/`: `routeCore.js` (grid A* router with occupancy, trunk/branch tree, fixed pinned segments), `worker.js`, `boot.js` (wraps app routing: loop guard, side by side, pinned coop), `pinnedRoute.js`, `sideBySide.js`, `netLoopGuard.js`, `layers.js`, `elevation.js`, `vertical.js`, `weights.js`.
   - `public/proposals/`: unified proposal object (plan: changes / kept / refused, confidence, partial accept, saved with the project).
   - `public/pins/`: pinned ducts (I30). `core.js` is pure; `boot.js` holds the guard in `Be()` and the plan/3D marker.
   - Vertical pieces: `public/vertical-ui.js` + `public/routing/vertical.js`.
   - `public/fan/`: fan duty / SFP.
   - `public/physics/`: air physics, fitting ζ rows.
   - `public/ifc/`: IFC import/export.
   - `public/underlay/`: PDF/DXF/image underlay.
   - `public/library/` + `library.js`: 5,098 real components.
   - `public/route-phases.js`: post-route settle, rule sizing, `autoSize` re-derive on velocity-limit change.
   - `public/jarvis-tools.js`: Jarvis tools (`mutates` flag).
3. **Server, `src/`.** `src/routes/api/jarvis.ts` is the LLM proxy; its security lives in `src/lib/jarvis-guard.server.ts`.

**Cache busting:** whenever you change a file loaded by `public/jarvis.html`, bump its `?v=` there. The worker URL in `js/15` and the `routeCore.js?v=` imports must stay in sync.

## Run and test

| Task | Command |
|---|---|
| Install | `npm ci` |
| Dev server (port 8080) | `npm run dev` (or `sh startup.sh`) |
| Static quick look | `cd public && python3 -m http.server 9051` → `http://127.0.0.1:9051/jarvis.html` (no LLM) |
| All tests | `npm test` (348 at the v3 start: api 18, mep 152, scaffold 119 + 59) |
| MEP regression only | `npm run test:mep` |
| Lint | `npx eslint <changed files>`. The repo-wide `npm run lint` also scans the minified `public/js` (thousands of legacy issues), so compare changed files against `main` and add no new problems |

The reference building is KIT AC20 (fixture in `tests/fixtures`). Check changes live in the browser the way an engineer would (import, requirements, route storey, proposals, accept, fan duty, save and reload), not only by reading code.

## Design rules (Toni's, non-negotiable)

- **No stacked ducts.** Every duct sits as high as possible under the slab (top of void). Z is derived, not a routing axis.
- **ZUL and ABL run side by side** in plan, never on top of each other.
- **A* never lets two ducts share space** (occupancy grid). There are no overlaps, duplicates, loops (`NET-LOOP`) or diagonal ducts.
- **Pinned objects are untouchable.** Nothing moves, resizes, reroutes or deletes a pinned duct. The router routes around pinned ducts and connects to their ends. The pin is not exported to IFC.
- **Sizing follows the velocity limits.** Automatic sizes (`autoSize`) are re-derived when the limits change. Engineer-set, size-locked, pinned and flex ducts are kept.
- **Co-design flow:** Jarvis proposes, the engineer decides. Preview → Accept / Reject → Undo. Every change goes through a proposal plan with reasons for anything refused.
- **Guide, don't lock:** missing data shows up as Findings, never as a blocker.
- **Flow and UX over exact numbers:** keep calculations rough but sensible (fan duty, SFP).
- Old projects need no backward compatibility, but they must load without crashing.
