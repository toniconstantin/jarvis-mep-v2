// P43 — ducts are never stacked: top-of-void rule, dips only at crossings, ZUL/ABL side by side, ceiling void proposal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { assignLayers, plenumOf, parallelOverlaps, clashes3d, HANGER_M } from "../public/routing/layers.js";
import { separateParallel, mergeSharedTrunks } from "../public/routing/sideBySide.js";
import { applyOps, createProposal, KINDS } from "../public/proposals/core.js";

const read = (f) => readFileSync(path.join(ROOT, f), "utf8");
const PLEN = (mm) => plenumOf({ UK_ceiling: 2.7, UK_slab: 2.7 + mm / 1000 });

// ZUL along y = 0, ABL crossing it at x = 2
const cross = {
  nodes: { A: { x: 0, y: 0 }, B: { x: 5, y: 0 }, C: { x: 2, y: -2 }, D: { x: 2, y: 2 } },
  segs: { S1: { a: "A", b: "B" }, S2: { a: "C", b: "D" } }
};
const sys2 = { S1: "SUP", S2: "ETA" };

test("top of void: both ducts hang under the slab (top = slab − hanger), the smaller one dips at the crossing", () => {
  const size = { S1: { h: 0.3, w: 0.4 }, S2: { h: 0.2, w: 0.3 } };
  const r = assignLayers(cross, (id) => sys2[id], (id) => size[id], PLEN(800), { insOf: () => "0" });
  const topZ = 0.4 - HANGER_M;
  assert.equal(r.mode, "top");
  assert.ok(Math.abs(r.dz.S1 + 0.15 - topZ) < 1e-6, "ZUL top at slab − hanger");
  assert.deepEqual(r.dips.map((d) => d.id), ["S2"], "the smaller ABL dips");
  assert.ok(Math.abs(r.dz.S1 - r.dz.S2 - (0.25 + 0.05)) < 1e-6, "dip = half sizes + 50 mm gap");
  assert.equal(r.clashes.length, 0);
  assert.ok(Math.abs(r.need.crossM - (0.3 + 0.2 + 0.05 + HANGER_M)) < 1e-6, "crossing need = A + B + gap + hanger");
  assert.ok(Math.abs(r.need.singleM - (0.3 + HANGER_M)) < 1e-6);
  assert.equal(r.need.proposeMm, 600);
  assert.equal(r.need.fits, true);
  // the ZUL is the smaller one → ZUL dips
  const r2 = assignLayers(cross, (id) => sys2[id], (id) => ({ S1: { h: 0.15 }, S2: { h: 0.3 } })[id], PLEN(800), { insOf: () => "0" });
  assert.deepEqual(r2.dips.map((d) => d.id), ["S1"]);
  // tie → ABL dips
  const r3 = assignLayers(cross, (id) => sys2[id], () => ({ h: 0.2 }), PLEN(800), { insOf: () => "0" });
  assert.deepEqual(r3.dips.map((d) => d.id), ["S2"]);
});

test("void need: 300 mm is too small → propose the minimum rounded up to 50 mm, no PLENUM-FIT stacking finding", () => {
  const size = { S1: { h: 0.25 }, S2: { h: 0.2 } };
  const r = assignLayers(cross, (id) => sys2[id], (id) => size[id], PLEN(300));
  // default insulation ZUL 25 mm, ABL 0 → crossing 0.30 + 0.20 + 0.05 + 0.05 = 0.60
  assert.ok(Math.abs(r.need.crossM - 0.6) < 1e-6);
  assert.equal(r.need.proposeMm, 600);
  assert.equal(r.need.fits, false);
  assert.deepEqual(r.findings.map((f) => f.rule).sort(), ["PLENUM-CLEAR", "PLENUM-CROSS"]);
  const ok = assignLayers(cross, (id) => sys2[id], (id) => size[id], PLEN(r.need.proposeMm));
  assert.equal(ok.need.fits, true);
  assert.deepEqual(ok.findings.map((f) => f.rule), []);
  const old = assignLayers(cross, (id) => sys2[id], (id) => size[id], PLEN(300), { mode: "bands" });
  assert.equal(old.mode, undefined, "old P33 bands still available as mode: 'bands'");
});

// ZUL A–B along y = 0 and an ABL run C–D–E on the same line, terminal at E
function parNet() {
  return {
    nodes: { A: { kind: "riser", x: 0, y: 0 }, B: { kind: "terminal", x: 6, y: 0 }, C: { kind: "riser", x: 0.5, y: 2 }, D: { kind: "joint", x: 0.5, y: 0 }, E: { kind: "terminal", x: 5, y: 0 } },
    segs: { Z1: { a: "A", b: "B" }, X1: { a: "C", b: "D" }, X2: { a: "D", b: "E" } }
  };
}
const sysP = (id) => (id[0] === "Z" ? "SUP" : "ETA");
const sizeP = () => ({ w: 0.3, h: 0.2 });

test("parallel ZUL/ABL on one plan line are found and moved side by side (≈100 mm gap); a fixed end gets a jog", () => {
  const net = parNet();
  const par = parallelOverlaps(net.nodes, net.segs, sysP, sizeP);
  assert.equal(par.length, 1);
  assert.equal(par[0].sup, "Z1"); assert.equal(par[0].eta, "X2");
  assert.ok(Math.abs(par[0].overlapM - 4.5) < 1e-6);
  const r = separateParallel(net.nodes, net.segs, sysP, sizeP);
  assert.equal(r.remaining, 0);
  assert.equal(r.shiftedRuns, 1);
  const a = net.nodes[net.segs.X2.a], b = net.nodes[net.segs.X2.b];
  assert.ok(Math.abs(a.y - b.y) < 1e-6, "the ABL run stays straight");
  assert.ok(Math.abs(Math.abs(a.y) - 0.4) < 1e-6, "centre distance = (0.3 + 0.3)/2 + 0.1");
  assert.equal(net.nodes.D.y, a.y, "the free joint moved");
  assert.equal(r.jogs.length, 1, "the terminal keeps its place and gets a jog piece");
  assert.equal(parallelOverlaps(net.nodes, net.segs, sysP, sizeP).length, 0);
});

test("two ducts of one system leaving one node on the same line become one trunk with a tee", () => {
  const net = {
    nodes: { R: { kind: "riser", x: 0, y: 0 }, J: { kind: "joint", x: 2, y: 0 }, K: { kind: "joint", x: 5, y: 0 }, T1: { kind: "terminal", x: 2, y: 1 }, T2: { kind: "terminal", x: 5, y: 1 } },
    segs: { A: { a: "R", b: "J" }, B: { a: "R", b: "K" }, C: { a: "J", b: "T1" }, D: { a: "K", b: "T2" } }
  };
  const merged = mergeSharedTrunks(net.nodes, net.segs, () => "ETA");
  assert.deepEqual(merged, ["B"]);
  assert.deepEqual([net.segs.B.a, net.segs.B.b], ["J", "K"], "the longer piece starts at the far joint of the shorter one");
  assert.deepEqual(mergeSharedTrunks(net.nodes, net.segs, () => "ETA"), [], "idempotent");
});

test("KIT AC20 p41: side by side removes the ZUL/ABL overlaps on every storey, keeps 124/124 terminals, no loop, no 3D clash", () => {
  const P = loadAppPhysics();
  const R = JSON.parse(read("tests/fixtures/KIT-AC20-variant-C-routed-p41.json"));
  const GEO = Object.fromEntries(R.buildingGeo.storeys.map((s) => [s.id, s.block]));
  let before = 0, after = 0, paths = 0;
  for (const st of Object.keys(R.storeys)) {
    const net = structuredClone(R.storeys[st]);
    const solve = () => P.Ml({ settings: R.settings, nodes: net.nodes, segs: net.segs }, GEO[st].rooms || []);
    let U = solve();
    const sysOf = (id) => (U.segs[id] && U.segs[id].sys) || (net.nodes[net.segs[id].a] || {}).sys;
    const sizeOf = (id) => U.segs[id] || { w: 0.3, h: 0.25 };
    before += parallelOverlaps(net.nodes, net.segs, sysOf, sizeOf).length;
    separateParallel(net.nodes, net.segs, sysOf, sizeOf);
    U = solve();
    after += parallelOverlaps(net.nodes, net.segs, sysOf, sizeOf).length;
    assert.equal(U.loops.length, 0, st + " NET-LOOP");
    paths += U.paths.length;
    const res = assignLayers(net, sysOf, sizeOf, plenumOf(GEO[st].levels));
    assert.equal(res.clashes.length, 0, st + " clashes");
    assert.equal(clashes3d(net, sysOf, sizeOf, (id) => res.dz[id], 0.05).length, 0, st + " 3D clash");
  }
  assert.ok(before >= 10, "the p41 fixture had stacked/overlapping ZUL/ABL pieces: " + before);
  assert.ok(after <= 2, "overlaps left " + after);
  assert.equal(paths, 124);
});

test("ceiling void proposal: kind 'void', one set op on settings.plenumMmBy[storey]; app, findings card and Jarvis are wired", () => {
  assert.ok(KINDS.includes("void"));
  const p = createProposal({ kind: "void", summary: "Raise ceiling void EG 300 → 650 mm", ops: [{ op: "set", path: ["settings", "plenumMmBy", "EG"], value: 650 }] });
  assert.equal(p.kind, "void");
  const state = { settings: { plenumMm: 300 } };
  const out = applyOps(state, p.ops) || state;
  assert.deepEqual(out.settings, { plenumMm: 300, plenumMmBy: { EG: 650 } });
  const boot = read("public/proposals/boot.js");
  assert.match(boot, /function proposeVoid\(st, opts\)/);
  assert.match(boot, /kind: "void"/);
  assert.match(boot, /"Raise ceiling void " \+ st/);
  assert.match(read("public/js/15-app-routing-fns.js"), /plenumMmBy&&\+ce\.settings\.plenumMmBy\[st\]/);
  const fc = read("public/ui-findings-center.js");
  assert.match(fc, /"Propose void " \+ nd\.proposeMm \+ " mm"/);
  assert.match(fc, /Separate side by side/);
  const tools = read("public/jarvis-tools.js");
  assert.match(tools, /propose_ceiling_void:/);
  assert.match(tools, /separate_side_by_side:/);
  assert.match(read("public/routing/boot.js"), /sideBySide\(/);
});
