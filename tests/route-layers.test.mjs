// P33: 2.5D plenum layering and cooperative ZUL/ABL routing on the KIT AC20 fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { assignLayers, plenumOf, planCrossings, clashes3d, insulMm, HANGER_M } from "../public/routing/layers.js";
import { crossCount, routeVariants } from "../public/routing/routeCore.js";
import { fromProject } from "../public/routing/fromProject.js";

const FIXTURE = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/KIT-AC20-variant-C.json"), "utf8"));
const P = loadAppPhysics();
const GEO = Object.fromEntries(FIXTURE.buildingGeo.storeys.map((s) => [s.id, s.block]));

function layered(st, levels) {
  const net = FIXTURE.storeys[st];
  const U = P.Ml({ settings: FIXTURE.settings, nodes: net.nodes, segs: net.segs }, GEO[st].rooms || []);
  const sysOf = (id) => U.segs[id] && U.segs[id].sys;
  const sizeOf = (id) => U.segs[id];
  const res = assignLayers(net, sysOf, sizeOf, plenumOf(levels || GEO[st].levels));
  return { net, res, sysOf, sizeOf };
}

test("layering (P43 top-of-void): every duct hangs at the top, only the smaller duct (tie: ABL) dips at a crossing, 3D clashes = 0", () => {
  let crossings = 0, flat = 0;
  for (const st of Object.keys(FIXTURE.storeys)) {
    const { net, res, sysOf, sizeOf } = layered(st);
    crossings += res.crossings.length;
    flat += clashes3d(net, sysOf, sizeOf, () => 0).length; // everything at the void centre (before)
    assert.equal(res.clashes.length, 0, st + " clashes");
    assert.equal(clashes3d(net, sysOf, sizeOf, (id) => res.dz[id], 0.05).length, 0, st + " 3D clash after layering");
    const hEff = (id) => (sizeOf(id) && sizeOf(id).h > 0 ? sizeOf(id).h : 0.2) + 2 * insulMm(null, sysOf(id)) / 1000;
    const topZ = res.plenum.voidM / 2 - (res.plenum.beamM || 0) - HANGER_M;
    const dipped = new Set(res.dips.map((d) => d.id));
    for (const id in net.segs) if ((sysOf(id) === "SUP" || sysOf(id) === "ETA") && !dipped.has(id)) assert.ok(Math.abs(res.dz[id] + hEff(id) / 2 - topZ) < 1e-3, st + " " + id + " not at the top of the void");
    for (const d of res.dips) {
      assert.ok(hEff(d.id) <= hEff(d.under) + 1e-6, st + " the larger duct dipped at " + d.x + "," + d.y);
      if (Math.abs(hEff(d.id) - hEff(d.under)) < 1e-6) assert.equal(sysOf(d.id), "ETA", "tie: ABL dips");
      assert.ok(res.dz[d.id] < res.dz[d.under]);
    }
  }
  assert.equal(flat, crossings, "before layering every plan crossing is a 3D clash");
});

test("plenum check: the 300 mm KIT void raises PLENUM findings with the needed depth; the proposed void (50 mm steps) fits", () => {
  const { res } = layered("1.OG");
  const f = res.findings.find((x) => x.rule === "PLENUM-CROSS");
  assert.ok(f, "finding for the 300 mm void");
  assert.match(f.msg, /needs ≥ \d+ mm .*available 300 mm/);
  const n = res.need;
  assert.equal(n.fits, false);
  assert.equal(n.voidMm, 300);
  assert.equal(n.proposeMm % 50, 0);
  assert.ok(n.proposeMm >= Math.round(n.voidNeedM * 1000) && n.proposeMm < Math.round(n.voidNeedM * 1000) + 50);
  assert.equal(n.voidNeedM, Math.max(n.singleM, n.crossM));
  assert.ok(n.oldStackNeedMm > 0, "old P33 stacking need is reported for comparison");
  const deep = layered("1.OG", { UK_ceiling: 3.0, UK_slab: 3.0 + n.proposeMm / 1000 });
  assert.equal(deep.res.clashes.length, 0);
  assert.ok(deep.res.need.fits);
  assert.deepEqual(deep.res.findings.filter((x) => /^PLENUM-(CLEAR|CROSS|FIT)/.test(x.rule)).map((x) => x.rule), [], "the proposed void fits every duct and crossing");
});

test("manual elevation offsets are kept and the other duct moves away", () => {
  const st = "EG";
  const net = structuredClone(FIXTURE.storeys[st]);
  const U = P.Ml({ settings: FIXTURE.settings, nodes: net.nodes, segs: net.segs }, GEO[st].rooms || []);
  const sysOf = (id) => U.segs[id] && U.segs[id].sys;
  const c = planCrossings(net.nodes, net.segs, sysOf)[0];
  const res = assignLayers(net, sysOf, (id) => U.segs[id], plenumOf(GEO[st].levels), { fixedOf: (id) => (id === c.eta ? -0.1 : undefined) });
  assert.equal(res.dz[c.eta], -0.1);
  assert.equal(res.clashes.length, 0);
});

test("cooperative routing: crossCount and the avoid penalty never add crossings", () => {
  assert.equal(crossCount([{ a: [0, 0], b: [2, 0] }], [{ a: [1, -1], b: [1, 1] }]), 1);
  assert.equal(crossCount([{ a: [0, 0], b: [2, 0] }], [{ a: [3, -1], b: [3, 1] }]), 0);
  const EG = GEO.EG;
  const mk = (needs, src) => fromProject({ walls: EG.walls, wallKinds: EG.wallKinds, rooms: EG.rooms, source: src, targets: EG.rooms.filter((r) => r.needs === needs).map((r) => r.id) });
  const sup = routeVariants({ ...mk("supply", { x: -4.07, y: 5.0 }), lane: -0.42 })[0];
  const avoid = sup.result.segments;
  const vars = routeVariants({ ...mk("supply", { x: -3.6, y: 5.0 }), lane: 0.42, avoidSegs: avoid, weights: { wCross: 1000 } });
  assert.ok(vars.length >= 1);
  for (const v of vars) assert.equal(v.metrics.crossOther, crossCount(v.result.segments, avoid), v.label);
  const best = Math.min(...vars.map((v) => v.metrics.crossOther));
  assert.equal(vars[0].metrics.crossOther, best, "the crossing weight ranks the least-crossing variant first");
});

const ROUTED = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/KIT-AC20-variant-C-routed-p41.json"), "utf8"));

test("KIT AC20 re-routed (P33): 124/124 terminals connected, no NET-LOOP, strict 0°/90°, 0 3D clashes", () => {
  let terms = 0, conn = 0, crossings = 0;
  for (const st of Object.keys(ROUTED.storeys)) {
    const net = ROUTED.storeys[st];
    const U = P.Ml({ settings: ROUTED.settings, nodes: net.nodes, segs: net.segs }, GEO[st].rooms || []);
    assert.equal(U.loops.length, 0, st + " NET-LOOP");
    terms += Object.values(net.nodes).filter((n) => n.kind === "terminal").length;
    conn += U.paths.length;
    for (const s of Object.values(net.segs)) {
      const a = net.nodes[s.a], b = net.nodes[s.b];
      if (s.flex) continue;
      assert.ok(Math.abs(a.x - b.x) < 0.02 || Math.abs(a.y - b.y) < 0.02, st + " diagonal " + s.id);
    }
    const sysOf = (id) => U.segs[id] && U.segs[id].sys;
    const res = assignLayers(net, sysOf, (id) => U.segs[id], plenumOf(GEO[st].levels));
    crossings += res.crossings.length;
    assert.equal(res.clashes.length, 0, st + " 3D clashes");
  }
  assert.equal(terms, 124);
  assert.equal(conn, 124);
  assert.ok(crossings <= 32, "crossings " + crossings);
});
