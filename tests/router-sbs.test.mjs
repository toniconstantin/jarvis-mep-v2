// P44 — router-native side by side (hard occupancy in A*, lane apart, one trunk + tee) and plant rooms out of void sizing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { routeVariants, routeTree, laneApart, mergeDoubled } from "../public/routing/routeCore.js";
import { fromProject } from "../public/routing/fromProject.js";
import { assignLayers, plenumOf, plantRoomsOf, plantExcludeOf } from "../public/routing/layers.js";
import { DEFAULT_WEIGHTS } from "../public/routing/weights.js";

const read = (f) => readFileSync(path.join(ROOT, f), "utf8");
const FIX = JSON.parse(read("tests/fixtures/KIT-AC20-variant-C.json"));
const GEO = Object.fromEntries(FIX.buildingGeo.storeys.map((s) => [s.id, s.block]));
const EG = GEO.EG;
const mk = (needs, src) => fromProject({ walls: EG.walls, wallKinds: EG.wallKinds, rooms: EG.rooms, source: src, targets: EG.rooms.filter((r) => r.needs === needs).map((r) => r.id) });

const axis = (s) => (Math.abs(s.a[1] - s.b[1]) < 0.02 ? "h" : Math.abs(s.a[0] - s.b[0]) < 0.02 ? "v" : null);
function parallelClose(own, other, maxD) {
  let n = 0;
  for (const s of own) for (const t of other) {
    const ax = axis(s); if (!ax || ax !== axis(t)) continue;
    const k = ax === "h" ? 0 : 1, c = ax === "h" ? 1 : 0;
    const ov = Math.min(Math.max(s.a[k], s.b[k]), Math.max(t.a[k], t.b[k])) - Math.max(Math.min(s.a[k], s.b[k]), Math.min(t.a[k], t.b[k]));
    if (ov >= 0.3 && Math.abs(s.a[c] - t.a[c]) < maxD) n++;
  }
  return n;
}

test("weights: side-by-side spacing and a very high fallback cost for running along an occupied duct", () => {
  assert.equal(DEFAULT_WEIGHTS.sideBySideM, 0.5);
  assert.ok(DEFAULT_WEIGHTS.occupiedPerM >= 100);
  assert.ok(DEFAULT_WEIGHTS.alongOtherPerM > 1.5);
});

test("KIT EG: the ABL router never runs along the ZUL it was given (hard occupancy) and reaches the same rooms", () => {
  const sup = routeVariants({ ...mk("supply", { x: -4.07, y: 5.0 }), lane: -0.42 })[0];
  const zul = sup.result.segments.map((s) => ({ ...s, w: 0.3 }));
  const free = routeVariants({ ...mk("extract", { x: -3.6, y: 5.0 }), lane: 0.42 })[0];
  const coop = routeVariants({ ...mk("extract", { x: -3.6, y: 5.0 }), lane: 0.42, avoidSegs: zul })[0];
  assert.equal(coop.result.terminals.length, free.result.terminals.length, "same terminals reached");
  assert.equal(parallelClose(coop.result.segments, zul, 0.3), 0, "no ABL piece within 300 mm of a parallel ZUL piece");
  assert.ok(Array.isArray(coop.result.occupancyFallback));
  assert.ok(coop.result.sideBySide && typeof coop.result.sideBySide.merged === "number");
});

test("occupancy fallback: when every parallel lane is taken, the terminal is still reached and the fallback is reported", () => {
  const inp = mk("extract", { x: -3.6, y: 5.0 });
  const xs = EG.rooms.flatMap((r) => r.pts.map((p) => p[0])), ys = EG.rooms.flatMap((r) => r.pts.map((p) => p[1]));
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const occupied = [];
  for (let y = y0; y <= y1; y += 0.3) occupied.push({ a: [x0, y], b: [x1, y], w: 0.1 });
  for (let x = x0; x <= x1; x += 0.3) occupied.push({ a: [x, y0], b: [x, y1], w: 0.1 });
  const r = routeTree({ ...inp, occupiedSegs: occupied });
  assert.ok(r.terminals.length > 0, "still routed");
  assert.ok(r.occupancyFallback.length > 0, "fallback reported");
});

test("laneApart moves a run off the other system's line to the side-by-side spacing; terminals get a jog", () => {
  const segs = [{ a: [0, 0], b: [3, 0] }, { a: [3, 0], b: [3, 2] }, { a: [0, 0], b: [0, -1] }];
  const r = laneApart(segs, [{ a: [-1, 0.1], b: [5, 0.1] }], { sepM: 0.5, fixedPts: [[0, -1], [3, 2]] });
  assert.equal(r.runs, 1); assert.equal(r.left, 0);
  assert.ok(Math.abs(segs[0].a[1] - -0.4) < 1e-6 && Math.abs(segs[0].b[1] - -0.4) < 1e-6, "0.5 m centre to centre, away from the other line");
  assert.deepEqual(segs[1].b, [3, 2], "terminal ends keep their place");
  assert.equal(segs[2].a[1], -0.4, "a perpendicular branch stretches");
});

test("mergeDoubled: two pieces leaving one point on one line become one trunk with a tee", () => {
  const segs = [{ a: [0, 0], b: [2, 0] }, { a: [0, 0], b: [5, 0] }, { a: [2, 0], b: [2, 1] }];
  assert.equal(mergeDoubled(segs, [[2, 1], [5, 0]]), 1);
  assert.deepEqual([segs[1].a, segs[1].b], [[2, 0], [5, 0]]);
});

test("plant rooms: Technikraum (DIN 277 TF) and the AHU room stay out of the ceiling-void sizing, with an info note", () => {
  const ug = plantRoomsOf(GEO["1.UG"].rooms, []);
  assert.deepEqual(ug.map((p) => p.room.no).sort(), ["003", "004", "005", "007"]);
  const R = JSON.parse(read("tests/fixtures/KIT-AC20-variant-C-routed-p41.json"));
  const P = loadAppPhysics();
  const net = R.storeys.DA;
  const U = P.Ml({ settings: R.settings, nodes: net.nodes, segs: net.segs }, GEO.DA.rooms || []);
  const src = Object.values(net.nodes).filter((n) => n.kind === "source").map((n) => [n.x, n.y]);
  assert.deepEqual(plantRoomsOf(GEO.DA.rooms, src).map((p) => p.why), ["AHU room"]);
  const sysOf = (id) => U.segs[id] && U.segs[id].sys, sizeOf = (id) => U.segs[id];
  const all = assignLayers(net, sysOf, sizeOf, plenumOf(GEO.DA.levels));
  const ex = assignLayers(net, sysOf, sizeOf, plenumOf(GEO.DA.levels), { excludeOf: plantExcludeOf(net, GEO.DA.rooms, src) });
  assert.ok(all.need.crossM > 0, "the AHU-room crossing drives the void without the exclusion");
  assert.equal(ex.need.crossM, 0, "no crossing outside the AHU room");
  assert.ok(ex.need.proposeMm < all.need.proposeMm, "DA void " + all.need.proposeMm + " → " + ex.need.proposeMm);
  assert.ok(ex.need.excluded > 0);
  const note = ex.findings.find((f) => f.rule === "PLENUM-PLANT");
  assert.equal(note.lvl, "info");
  assert.ok(!ex.findings.some((f) => f.rule === "PLENUM-CROSS"), "the AHU-room crossing is not a void finding");
});

test("app wiring: plant rooms, occupancy for same-system runs, fallback finding", () => {
  const f15 = read("public/js/15-app-routing-fns.js");
  assert.match(f15, /excludeOf:window\.jmPlantOf\?window\.jmPlantOf\(st,raw\):null/);
  assert.match(f15, /input\.occupiedSegs=oc/);
  assert.match(read("public/routing/worker.js"), /occupancyFallback/);
  const boot = read("public/routing/boot.js");
  assert.match(boot, /rule: "ROUTE-OCC"/);
  assert.match(boot, /window\.jmPlantOf = function/);
});
