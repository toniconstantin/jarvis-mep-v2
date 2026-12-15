// Router core regression: imports the real ES module the routing worker uses
// (public/routing/routeCore.js) and checks the 2-level orthogonal router on
// synthetic fixtures and on the real KIT AC20 EG floor plan.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./helpers/app-extract.mjs";
import {
  routeTree,
  routeVariants,
  runSelfTest,
  pointInPoly,
  DEFAULT_WEIGHTS,
} from "../public/routing/routeCore.js";
import { fromProject, isCorridorRoom } from "../public/routing/fromProject.js";

const FIXTURE = JSON.parse(
  readFileSync(path.join(ROOT, "tests/fixtures/KIT-AC20-variant-C.json"), "utf8"),
);
const EG = FIXTURE.buildingGeo.storeys.find((s) => s.id === "EG").block;
const SHAFT_SRC = { x: -4.07, y: 5.0 }; // SH-1 ZUL at EG

function kitInput() {
  const targets = EG.rooms.filter((r) => r.needs === "supply").map((r) => r.id);
  return fromProject({
    walls: EG.walls,
    wallKinds: EG.wallKinds,
    rooms: EG.rooms,
    source: SHAFT_SRC,
    targets,
  });
}

function isOrtho(s, tol = 0.02) {
  const dx = Math.abs(s.b[0] - s.a[0]),
    dy = Math.abs(s.b[1] - s.a[1]);
  return dx <= tol || dy <= tol;
}

function collinearOverlap(s1, s2) {
  const h1 = Math.abs(s1.a[1] - s1.b[1]) < 1e-6,
    h2 = Math.abs(s2.a[1] - s2.b[1]) < 1e-6;
  const v1 = Math.abs(s1.a[0] - s1.b[0]) < 1e-6,
    v2 = Math.abs(s2.a[0] - s2.b[0]) < 1e-6;
  const ov = (a0, a1, b0, b1) =>
    Math.min(Math.max(a0, a1), Math.max(b0, b1)) - Math.max(Math.min(a0, a1), Math.min(b0, b1));
  if (h1 && h2 && Math.abs(s1.a[1] - s2.a[1]) < 1e-6) return ov(s1.a[0], s1.b[0], s2.a[0], s2.b[0]);
  if (v1 && v2 && Math.abs(s1.a[0] - s2.a[0]) < 1e-6) return ov(s1.a[1], s1.b[1], s2.a[1], s2.b[1]);
  return 0;
}

const KIT_RUN = routeVariants(kitInput());

test("routeCore built-in self-test fixtures pass (straight, L, keep-out, rotated)", () => {
  const res = runSelfTest();
  assert.equal(res.length, 4);
  for (const r of res) assert.ok(r.pass, r.name + ": " + r.detail);
});

test("routeTree: strict 0°/90° segments and all rooms reached on a corridor", () => {
  const rect = (x0, y0, x1, y1) => [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const walls = (p, kind) => p.map((a, i) => ({ a, b: p[(i + 1) % p.length], kind }));
  const corr = rect(0, 0, 30, 2.4);
  const rooms = [];
  for (let i = 0; i < 5; i++)
    rooms.push({
      id: "N" + i,
      no: "N" + i,
      name: "Büro",
      use: "Büro",
      polygon: rect(i * 6, 2.4, i * 6 + 5.8, 7),
    });
  for (let i = 0; i < 5; i++)
    rooms.push({
      id: "S" + i,
      no: "S" + i,
      name: "Büro",
      use: "Büro",
      polygon: rect(i * 6, -4.6, i * 6 + 5.8, 0),
    });
  const input = {
    walls: [...walls(corr, "solid"), ...rooms.flatMap((r) => walls(r.polygon, "light"))],
    rooms: [{ id: "F", no: "F", name: "Flur", use: "Flur", polygon: corr }, ...rooms],
    source: { x: 0.6, y: 1.2 },
    targets: rooms.map((r) => r.id),
    blocked: [],
    preferred: [],
    halfWidth: 0.1,
  };
  const r = routeTree(input);
  assert.equal(r.unreachable.length, 0, "unreachable " + r.unreachable.join(","));
  assert.equal(r.terminals.length, 10);
  for (const s of r.segments) assert.ok(isOrtho(s, 1e-6), "diagonal segment " + JSON.stringify(s));
  assert.ok(r.metrics.lengthM > 20 && r.metrics.lengthM < 120, "length " + r.metrics.lengthM);
});

test("KIT AC20 EG: variants offered incl. the corridor trunk, all supply rooms reached", () => {
  const want = EG.rooms.filter((r) => r.needs === "supply").length;
  assert.ok(KIT_RUN.length >= 2 && KIT_RUN.length <= 3, "variants " + KIT_RUN.length);
  assert.ok(
    KIT_RUN.some((v) => v.id === "corridor"),
    "corridor trunk variant offered",
  );
  for (const v of KIT_RUN) {
    assert.equal(
      v.result.terminals.length,
      want,
      v.id + " reached " + v.result.terminals.length + "/" + want,
    );
    assert.equal(v.result.unreachable.length, 0);
    assert.ok(v.score >= 1 && v.score <= 100);
  }
  const corr = KIT_RUN.find((v) => v.id === "corridor");
  assert.ok(
    corr.result.metrics.lengthM <= Math.min(...KIT_RUN.map((v) => v.result.metrics.lengthM)) + 1e-6,
    "corridor trunk is the shortest layout on KIT EG",
  );
  assert.ok(
    corr.result.metrics.lengthM < 90,
    "corridor length " + corr.result.metrics.lengthM + " m (baseline ≈ 66 m)",
  );
});

test("KIT AC20 EG: every segment orthogonal, no duplicated collinear runs", () => {
  for (const v of KIT_RUN) {
    const segs = v.result.segments;
    for (const s of segs) assert.ok(isOrtho(s), v.id + " diagonal " + JSON.stringify(s));
    let overlap = 0;
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++)
        overlap += Math.max(0, collinearOverlap(segs[i], segs[j]));
    assert.ok(overlap < 0.05, v.id + " has " + overlap.toFixed(2) + " m of doubled duct");
  }
});

test("KIT AC20 EG: routes stay inside the building envelope", () => {
  const outer = EG.outline[0].outer;
  const inside = (p) =>
    pointInPoly(p[0], p[1], outer) ||
    [
      [0.15, 0],
      [-0.15, 0],
      [0, 0.15],
      [0, -0.15],
    ].some(([dx, dy]) => pointInPoly(p[0] + dx, p[1] + dy, outer));
  for (const v of KIT_RUN)
    for (const s of v.result.segments) {
      assert.ok(inside(s.a) && inside(s.b), v.id + " leaves the envelope at " + JSON.stringify(s));
      const mid = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
      assert.ok(inside(mid), v.id + " midpoint outside " + JSON.stringify(s));
    }
});

test("KIT AC20 EG: the corridor trunk runs along corridor rooms (lane discipline)", () => {
  const corridors = EG.rooms.filter((r) => isCorridorRoom(r)).map((r) => r.pts);
  assert.ok(corridors.length >= 2, "KIT EG has corridor rooms");
  const corr = KIT_RUN.find((v) => v.id === "corridor").result;
  const trunk = corr.segments.slice(0, corr.trunkSegs || 1);
  let inCorr = 0,
    total = 0;
  for (const s of trunk) {
    const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const mid = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
    total += L;
    if (corridors.some((poly) => pointInPoly(mid[0], mid[1], poly))) inCorr += L;
  }
  assert.ok(
    total > 0 && inCorr / total >= 0.7,
    "trunk share in corridors " + ((100 * inCorr) / total).toFixed(0) + " %",
  );
});

test("routing is deterministic (same input → identical geometry)", () => {
  const again = routeVariants(kitInput());
  const sig = (vs) =>
    JSON.stringify(
      vs.map((v) => ({ id: v.id, segs: v.result.segments, n: v.result.terminals.length })),
    );
  assert.equal(sig(again), sig(KIT_RUN));
});

test("weights module is wired (DEFAULT_WEIGHTS exported and numeric)", () => {
  const vals = Object.values(DEFAULT_WEIGHTS);
  assert.ok(vals.length > 3 && vals.every((x) => typeof x === "number" && Number.isFinite(x)));
});
