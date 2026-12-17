// P51 — Route storey keeps pinned ducts (I30 follow-up): the router treats the zone's pinned run as fixed existing
// pieces of the tree. New branches connect at its end nodes, never run along / on top of it, and the result plus
// the pinned run is one tree (no loop, no loose piece, no duplicate).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./helpers/app-extract.mjs";
import { routeTree, routeVariants } from "../public/routing/routeCore.js";
import { fromProject } from "../public/routing/fromProject.js";
import { pinnedRouteInput, pinnedConnected } from "../public/routing/pinnedRoute.js";

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const walls = (p, kind) => p.map((a, i) => ({ a, b: p[(i + 1) % p.length], kind }));
function corridorFloor() {
  const corr = rect(0, 0, 30, 2.4), rooms = [];
  for (let i = 0; i < 5; i++) rooms.push({ id: "N" + i, no: "N" + i, name: "Büro", use: "Büro", polygon: rect(i * 6, 2.4, i * 6 + 5.8, 7) });
  for (let i = 0; i < 5; i++) rooms.push({ id: "S" + i, no: "S" + i, name: "Büro", use: "Büro", polygon: rect(i * 6, -4.6, i * 6 + 5.8, 0) });
  return { walls: [...walls(corr, "solid"), ...rooms.flatMap((r) => walls(r.polygon, "light"))], rooms: [{ id: "F", no: "F", name: "Flur", use: "Flur", polygon: corr }, ...rooms], source: { x: 0.6, y: 1.2 }, targets: rooms.map((r) => r.id), blocked: [], preferred: [], halfWidth: 0.1 };
}
const kk = (p) => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
function treeCheck(segs, fixed, source) {
  const par = new Map(), find = (k) => { while (par.get(k) !== k) k = par.get(k); return k; };
  const all = segs.concat(fixed);
  for (const s of all) for (const p of [s.a, s.b]) if (!par.has(kk(p))) par.set(kk(p), kk(p));
  par.set("SRC", "SRC");
  let loops = 0;
  for (const s of all) { const x = find(kk(s.a)), y = find(kk(s.b)); if (x === y) loops++; else par.set(y, x); }
  for (const k of [...par.keys()]) { const [x, y] = k.split(",").map(Number); if (k !== "SRC" && Math.hypot(x - source.x, y - source.y) < 0.6) { const a = find(k), b = find("SRC"); if (a !== b) par.set(a, b); } }
  return { parts: new Set([...par.keys()].map(find)).size, loops };
}
function onTop(s, f) {
  const d = (p) => { const dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], l2 = dx * dx + dy * dy; let t = ((p[0] - f.a[0]) * dx + (p[1] - f.a[1]) * dy) / l2; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - f.a[0] - t * dx, p[1] - f.a[1] - t * dy); };
  return Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.12 && d(s.a) < 0.06 && d(s.b) < 0.06;
}

test("pinned corridor run: the rest of the zone is routed onto it, one tree, nothing on top of it", () => {
  const input = { ...corridorFloor(), fixedSegs: [{ id: "P1", a: [8, 1.2], b: [12, 1.2], w: 0.3 }, { id: "P2", a: [12, 1.2], b: [16, 1.2], w: 0.3 }] };
  const runs = [{ id: "tree", result: routeTree(input) }, ...routeVariants(input)];
  assert.ok(runs.length >= 2);
  for (const v of runs) {
    const r = v.result;
    assert.equal(r.unreachable.length, 0, v.id + " unreachable " + r.unreachable.join(","));
    assert.equal(r.terminals.length, 10, v.id);
    assert.deepEqual([r.fixed.runs, r.fixed.linked, r.fixed.fail.length], [1, 1, 0], v.id);
    for (const s of r.segments) for (const f of input.fixedSegs) assert.ok(!onTop(s, f), v.id + ": piece on top of pinned " + f.id + " " + JSON.stringify(s));
    const t = treeCheck(r.segments, input.fixedSegs, input.source);
    assert.equal(t.parts, 1, v.id + ": loose pieces");
    assert.equal(t.loops, 0, v.id + ": loop through the pinned run");
    const touches = r.segments.filter((s) => [s.a, s.b].some((p) => input.fixedSegs.some((f) => kk(p) === kk(f.a) || kk(p) === kk(f.b)))).length;
    assert.ok(touches >= 1, v.id + ": the pinned run is connected at its end nodes");
  }
});

test("pinned run with no possible connection: reported as fixed.fail (the app refuses that zone)", () => {
  const base = corridorFloor();
  const input = { ...base, blocked: [rect(13, 0.05, 15.6, 2.35)], fixedSegs: [{ id: "PX", a: [14, 1.2], b: [14.6, 1.2], w: 0.2 }] };
  const r = routeTree(input);
  assert.equal(r.fixed.fail.length, 1);
  assert.deepEqual(r.fixed.fail[0].ids, ["PX"]);
});

test("KIT AC20 EG: pin two pieces of the corridor trunk, re-route, the zone stays one tree with the pins", () => {
  const FIX = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/KIT-AC20-variant-C.json"), "utf8"));
  const EG = FIX.buildingGeo.storeys.find((s) => s.id === "EG").block;
  const mk = (extra) => fromProject({ walls: EG.walls, wallKinds: EG.wallKinds, rooms: EG.rooms, source: { x: -4.07, y: 5.0 }, targets: EG.rooms.filter((r) => r.needs === "supply").map((r) => r.id), ...extra });
  const first = routeVariants(mk({})).find((v) => v.id === "corridor") || routeVariants(mk({}))[0];
  const long = first.result.segments.map((s) => ({ ...s, L: Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) })).filter((s) => s.L > 2).slice(1, 3);
  assert.ok(long.length >= 1);
  const fixedSegs = long.map((s, i) => ({ id: "K" + i, a: s.a, b: s.b, w: 0.3 }));
  const input = mk({}); input.fixedSegs = fixedSegs;
  const vars = routeVariants(input);
  assert.ok(vars.length >= 1, "variants with pins");
  const want = EG.rooms.filter((r) => r.needs === "supply").length;
  for (const v of vars) {
    const r = v.result;
    assert.ok(r.terminals.length >= want - 1, v.id + " reached " + r.terminals.length + "/" + want);
    assert.equal(r.fixed.fail.length, 0, v.id);
    for (const s of r.segments) for (const f of fixedSegs) assert.ok(!onTop(s, f), v.id + " on top of " + f.id);
    const t = treeCheck(r.segments, fixedSegs, input.source);
    assert.equal(t.parts, 1, v.id + " loose pieces");
    assert.equal(t.loops, 0, v.id + " loops");
  }
});

test("app side: the zone's pinned pieces become router input; connectivity check after the write", () => {
  const net = {
    nodes: { r: { kind: "riser", x: 0, y: 0 }, j1: { kind: "joint", x: 2, y: 0 }, j2: { kind: "joint", x: 4, y: 0 }, j3: { kind: "joint", x: 6, y: 0 }, t1: { kind: "terminal", x: 6, y: 2 }, q: { kind: "riser", x: 20, y: 0 }, k: { kind: "joint", x: 22, y: 0 } },
    segs: { S1: { a: "r", b: "j1" }, S2: { a: "j1", b: "j2", pinned: 1, wMm: 400 }, S3: { a: "j2", b: "j3", pinned: 1 }, S4: { a: "j3", b: "t1" }, X: { a: "q", b: "k", pinned: 1 } },
  };
  const p = pinnedRouteInput(net, "r", (id) => (id === "S3" ? 0.25 : 0));
  assert.deepEqual(p.ids, ["S2", "S3"], "only the pins of this riser's run");
  assert.deepEqual(p.fixedSegs.map((f) => f.w), [0.4, 0.25]);
  assert.deepEqual(p.anchors.map((a) => a.id).sort(), ["j1", "j2", "j3"]);
  assert.deepEqual(pinnedConnected(net, "r", p.ids), { connected: ["S2", "S3"], loose: [] });
  delete net.segs.S1;
  assert.deepEqual(pinnedConnected(net, "r", p.ids).loose, ["S2", "S3"]);
});

test("app wiring: worker returns the fixed info, rsWrite connects to pinned end nodes, plan keeps pins", () => {
  const rd = (p) => readFileSync(path.join(ROOT, p), "utf8");
  assert.match(rd("public/routing/worker.js"), /fixed: v\.result\.fixed \|\| null/);
  const rt = rd("public/js/15-app-routing-fns.js");
  assert.match(rt, /job\.pinAnchors\)\{for\(var pa=0/);
  assert.doesNotMatch(rt, /routing\/worker\.js\?v=10/);
  const pb = rd("public/proposals/boot.js");
  assert.match(pb, /keeps " \+ pn\.length \+ " pinned duct\(s\) and connects to them/);
});
