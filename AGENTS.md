# Jarvis MEP v2 — agent guide

Jarvis MEP is a professional web app for **3D MEP / TGA design** (German practice: DIN / VDI / EN rules,
HOAI phases) with an in-app AI assistant ("Jarvis") for human–AI co-design. Ventilation (Lüftung) is the
first Gewerk; heating, cooling, sanitary, electrical and sprinklers come later.

Repo: `toniconstantin/jarvis-mep-v2`. Work happens on feature branches with pull requests into `main`;
CI (`.github/workflows/ci.yml`, source in `ci/github-actions-ci.yml`) must be green before merge. Use descriptive commit messages
(`fix(api): …`, `feat(routing): …`, `test(mep): …`), never "Export from Grok".

Product roadmap: kept outside the repo by the project owner; the active phases are summarised in
`ARCHITECTURE.md` → "Roadmap pointers".

## Commands

| Task | Command |
|---|---|
| Install | `npm ci` |
| Dev server (port 8080) | `npm run dev` (or `sh startup.sh`) — never call `vite` directly |
| Type check | `npm run typecheck` |
| Build | `npm run build` |
| All tests | `npm test` |
| MEP regression only | `npm run test:mep` |
| API security only | `npm run test:api` |

## Architecture (short)

- `public/jarvis.html` + `public/js/01..22-*.js`: the actual app (classic scripts, order-dependent,
  minified). See `ARCHITECTURE.md` for file ownership and load order. Do not merge `public/js/` back
  into `jarvis.html`; bump the `?v=` of a file in the loader when you change it and the host caches it.
- `public/routing/routeCore.js`: the 2-level orthogonal duct router as a real ES module (worker:
  `public/routing/worker.js`). New logic should follow this pattern (pure ES modules, testable in Node).
- `public/library/*.json` + `public/library.js`: 5,098 real manufacturer components (TROX, SCHAKO, Lindab …).
- `src/` (TanStack Start): hosts `/jarvis.html` and the server API. `src/routes/api/jarvis.ts` is the LLM
  proxy; all of its security (auth token, same-origin, rate limit, validation, error sanitising) lives in
  `src/lib/jarvis-guard.server.ts`.
- AI tool flow to preserve: Preview → Accept / Reject → Undo, tools flagged `mutates: true/false`.
- Physics: Colebrook–White friction (`md`), duct sizing (`gd`/`TC`/`kC`) and the network solver (`Ml`)
  live in `public/js/02-vendor-fns-2.js`; `tests/helpers/app-extract.mjs` loads them into Node for tests.

## Jarvis API configuration (server env)

| Variable | Meaning |
|---|---|
| `XAI_API_KEY` | xAI key, server-only. Never expose it to the client. |
| `JARVIS_API_TOKEN` | Required for any non-local deployment (comma list allowed). Clients send `Authorization: Bearer …` or `X-Jarvis-Token`; the app asks once and keeps it in `localStorage["jarvis.apiToken"]`. Without it a deployment answers 503 (fail closed). |
| `JARVIS_RATE_PER_MIN` / `JARVIS_RATE_PER_DAY` | Per-identity limits (default 30 / 500). |
| `JARVIS_MAX_BODY_BYTES` | Request cap (default 368640). |
| `JARVIS_ALLOWED_ORIGINS` | Extra allowed browser origins (comma list). |
| `JARVIS_API_ALLOW_ANONYMOUS` | `1` = explicit opt-out of the token requirement (still rate-limited). Avoid. |

Local dev on `localhost` / `127.0.0.1` works without a token.

## Tests

- `tests/api-jarvis-security.test.mjs` — 401 / 403 / 413 / 429 / 400 / 200 paths, no secret leakage.
- `tests/mep-flow-oracle.test.mjs` — KIT AC20 fixture (`tests/fixtures/KIT-AC20-variant-C.json`): flow
  conservation terminal → branch → storey → riser → AHU, velocities, Colebrook–White, connected terminals,
  no NET-LOOP, orthogonality, ZUL/ABL crossing ratchet (baseline 55), Flur 117 tracking, critical-path Δp.
- `tests/route-core.test.mjs` — router self-tests, orthogonality, envelope, corridor lanes, determinism.

Ratchet baselines live at the top of each test file. When a change *improves* a metric (fewer
crossings, Flur 117 served) tighten the baseline in the same PR; a regression must fail CI.

## Verification

Besides tests, verify changes in the running app as a user would (load the KIT AC20 example, step
through requirements → shafts → routing → findings, use the Jarvis chat) and check the browser console.

## Grok Build sandbox notes

When this repo runs inside a Grok Build sandbox: the preview proxy expects the app on `0.0.0.0:8080`;
`/workspace/startup.sh` must stay idempotent and start the app with `npm run dev`;
`.grok/app-env.json` holds `VITE_AUTH_ENABLED` (auth is off). Platform references live in
`.grok/references/` and `.grok/skills/` (auth, design-ui, neon, og, threejs, xai-api, imagine).
`.grok/status` and `.grok/preview.log` are runtime files and are not committed.
