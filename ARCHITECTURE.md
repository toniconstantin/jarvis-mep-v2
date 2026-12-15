# Jarvis MEP — where the code lives

`public/jarvis.html` is the shell (markup + loader, 7 KB). The old inline bundle is classic scripts in `public/js/`, loaded only when a building is present. Order is behaviour: every `*-fns` file, then `vendor-init`, then `app-init` (the old `qD()` body), then the eight scripts after the loader. Do not reorder.

| Path | Size | Owns | Search |
|---|---:|---|---|
| public/js/01-vendor-fns-1.js | 91 KB | three.js helpers, ids | `_l` `Ts` `Ku` |
| public/js/02-vendor-fns-2.js | 109 KB | three.js helpers | `ef` `W0` `Yu` |
| public/js/03-vendor-fns-3.js | 16 KB | shared helpers, base flow | `_d` `etBase` `isStairOrLift` |
| public/js/04-app-model-fns.js | 16 KB | model, undo, storey mesh | `Nn` `Hd` `Q` `Ne` `vs*` |
| public/js/05-app-network-checks-fns.js | 38 KB | network, draw segment, checks | `mr` `Lr` `Cw` `gI` `yI` `fh` `Be` `xI` `Jl` |
| public/js/06-app-editor-draw-fns.js | 27 KB | draw, riser, camera | `Na` `clearTransient` `wv` |
| public/js/07-app-project-io-fns.js | 14 KB | save, checkpoints, render loop | `kI` `projBlob` `Ww` `cp*` `ov*Esc` |
| public/js/08-app-air-shaft-fns.js | 58 KB | air tables, step card, shaft tool | `OI` `Id` `sh*` `Cv` |
| public/js/09-app-move-overflow-fns.js | 55 KB | move, nudge, overflow, room sync | `Nv` `kcArrowNudge` `ovf*` `rmSync` |
| public/js/10-app-chat-panel-fns.js | 75 KB | tool registry, Jarvis panel | `Pt` `Xo` |
| public/js/11-app-terminals-ahu-fns.js | 118 KB | terminals, AHU, duct tools | `Ou` `xm` |
| public/js/12-app-rooms-categories-fns.js | 88 KB | rooms, categories | `bm` `_m` |
| public/js/13-app-air-calc-fns.js | 69 KB | air quantity checks | `air*` `cd*` |
| public/js/14-app-rules-library-fns.js | 10 KB | rule library | `zx` `rtEngine` |
| public/js/15-app-routing-fns.js | 48 KB | route tools | `rt*` `pr*` `rs*` `rr*` |
| public/js/16-app-findings-patches-fns.js | 37 KB | findings, quiet rooms, finish | `p05e*` `kcOpenFinding` `roomQuiet` `ductFinish` |
| public/js/17-vendor-init-1.js | 1 KB | vendor `var` head | — |
| public/js/18-vendor-init-2.js | 389 KB | three.js `var` (one statement, do not cut) | — |
| public/js/19-vendor-init-3.js | 72 KB | vendor `var` tail | — |
| public/js/20-app-init-1.js | 89 KB | app init, part 1 | `window.jarvis` |
| public/js/21-app-init-2.js | 90 KB | app init, part 2 | wrappers |
| public/js/22-app-init-3.js | 56 KB | app init, part 3 | listeners, pending project |
| public/concept-studio.js | 44 KB | step and concept cards | studio |
| public/routing-rules.js | 57 KB | rule objects, findings markers | `breaksOf` `objects` |
| public/route-phases.js | 61 KB | phases, auto-size, source | `ensureSource` `migrate` |
| public/wheel.js | 43 KB | radial wheel, panel visibility | wheel |
| public/status-hud.js | 12 KB | bottom HUD | phase chip |
| public/scope.js | 20 KB | scope, open items | `bootScope` |
| public/library/manifest.json | 1 KB | component library index | `lazy` |
| public/library/schema.json | 39 KB | component JSON Schema | `jarvis-library` |
| public/library/core.json | 2.0 MB (95 KB gzip) | VAV/CAV, silencers, AHU, round + small fire-damper families, ductwork, 3 terminal families; loaded at start | `components` |
| public/library/air-terminals-more.json, fire-dampers-*-rect.json | 6.1 MB + 5.3 MB | other TROX terminals, rectangular fire dampers (FK2, BKA, FK90); prefetched in the background | `components` |
| public/library/ducts-round-lindab-safe-fittings.json | 10.3 MB | Lindab Safe fittings, loaded on demand | `duct_fitting` |
| public/library.js | 44 KB | library loader, query, validate, checks | `JarvisLib` |
| public/library-ui.js | 54 KB | Components browser, pick, import | `JarvisLibUI` |
| public/css/library.css | 3 KB | library browser layout | `libapp` |
| public/rank-core.js | 13 KB | ranker core | rank |
| public/route-rank.js | 18 KB | route ranker | rank |
| public/routing/boot.js | 1 KB | routing module boot | boot |
| public/routing/worker.js | 1 KB | routing worker | worker |
| public/routing/weights.js | 1 KB | route weights | weights |
| public/routing/fromProject.js | 2 KB | project → engine | fromProject |
| public/routing/glue.js | 12 KB | engine glue | glue |
| public/routing/routeCore.js | 38 KB | routing engine | routeCore |
| public/building-boot.js | 25 KB | building import, start card | import |
| public/ifc-import.js | 22 KB | in-app IFC import UI: File ▾ / Import step / start card / drag-drop, progress, preview, Accept, Undo import, IFC findings → checks (xI) | `__ifcImportPick` |
| public/ifc/importCore.js, worker.js | 4 KB | IFC import pipeline in a module worker (main-thread fallback) | `runImport` |
| public/ifc/ifcExtract.js | 10 KB | web-ifc model → extract (units, storeys, psets, XY footprints) | `extractIfc` |
| public/ifc/ifcMap.js | 18 KB | extract → jarvis-building/1, same rules as scripts/ifc2jarvis.py; IFC-* findings | `mapIfcToBuilding` |
| public/ifc-export.js | 14 KB | IFC export UI + model builder: File ▾ / Export IFC…, Jarvis tool `export_ifc`; reads the solved network (Us), storeys, risers, AHU, inline chain | `JarvisIfcExport` |
| public/ifc/ifcExport.js | 14 KB | pure IFC4 STEP writer: IfcDuctSegment / DuctFitting / AirTerminal / AHU + fans, ZUL/ABL IfcDistributionSystem, ports + IfcRelConnectsPorts, storey placement, Jarvis_Ventilation psets (tested in `tests/ifc-export.test.mjs`) | `buildIfc` |
| public/ifc/geom2d.js | 12 KB | 2D union/difference (polygon-clipping), simplify, min rect, buffers | `footprintOfTris` |
| public/underlay.js | 38 KB | floor plan underlay UI: File ▾ → Floor plan underlay…, PDF / DXF / image dialogs, Set scale + Align flows, opacity / show / lock, plan + 3D mesh, IndexedDB assets, project embed; Jarvis tool `get_underlay` | `JarvisUnderlay` |
| public/underlay/core.js | 14 KB | underlay math (scale, align, rotate, 2-point fit, length parsing), DXF parser, budget helpers; tested in `tests/underlay.test.mjs` | `parseDxf` `scaleFromPoints` |
| public/vendor/pdfjs/ | 2.0 MB | pdf.js 4.10.38 (Apache-2.0), unmodified, vendored for the PDF underlay | — |
| public/vendor/web-ifc/ | 7.8 MB | web-ifc 0.0.81 JS + WASM (MPL-2.0), vendored for offline use | — |
| public/vendor/polygon-clipping/ | 90 KB | polygon-clipping 0.15.7 (MIT) as an ES module | — |
| public/project-boot.js | 13 KB | project schema, migrate | `aliasRules` |
| public/css/app.css | 57 KB | app stylesheet | — |
| public/css/ovfix.css | 1 KB | overlay z-index | — |

## Rules for later edits

- Name only the files you touch.
- Find a function with `rg -n -o '.{0,40}function NAME\(.{0,160}' public/js` and never read a whole `js/*.js` (lines are long, minified).
- App globals are plain globals now, shared by all `js/` files.
- Bump the `?v=` of a changed `js/` file in the loader (one place: the loader script in `jarvis.html`).
- Load order is part of behaviour — functions first, then vendor init, then app init. Do not reorder.

## Where is X

- save/load → `app-project-io` + `project-boot.js`
- floor plan underlay → `underlay.js` (UI) + `underlay/core.js` (pure, tested in `tests/underlay.test.mjs`)
- IFC import → `ifc-import.js` (UI) + `public/ifc/` (pure, tested in `tests/ifc-import.test.mjs`)
- findings → `app-findings-patches`, `routing-rules.js`
- moves → `app-move-overflow`
- air quantities → `app-air-shaft`, `app-air-calc`
- terminals/AHU → `app-terminals-ahu`
- shafts → `app-air-shaft`


## Server API and tests

| Path | Owns |
|---|---|
| src/routes/api/jarvis.ts | `/api/jarvis` route (thin): GET status, POST → guard |
| src/lib/jarvis-guard.server.ts | auth token / local-dev policy, same-origin check, sliding-window rate limit, body validation, upstream call, error sanitising |
| tests/helpers/app-extract.mjs | loads `md`, `gd`, `TC`, `kC`, `Ml` from `public/js/02-vendor-fns-2.js` into Node |
| tests/fixtures/KIT-AC20-variant-C.json | KIT AC20 Institute project (Variant C, 2 shafts, roof AHU, inline chain) |
| tests/*.test.mjs | API security, MEP flow oracle / KIT invariants, router core |
| ci/github-actions-ci.yml | GitHub Actions CI (push / PR to `main`: `npm ci`, typecheck, build, `npm test`); copy to `.github/workflows/ci.yml` to activate |

## Roadmap pointers

- Phase 1 (now): API security, MEP regression tests + CI, repo hygiene.
- Phase 2: fan duty point / SFP, in-app IFC import/export + PDF/DWG underlay, KIT AC20 routing/physics (crossings, Flur 117, ζ / ρ).
- Phase 3: modularise `public/js/01..22` into ES modules, remove unused scaffold, the `document.write` loader, globals and monkeypatches.
- Later (intentionally deferred): EN 12831, VDI 2078, VDI 2081, balancing, GAEB / DIN 276, BCF, other Gewerke.
