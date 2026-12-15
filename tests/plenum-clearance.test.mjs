// P42 — ceiling plenum clearance: duct + insulation + hanger vs slab − ceiling (roadmap 2.4, Router 08).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plenumClearance, insulMm, plenumOf, assignLayers, HANGER_M } from "../public/routing/layers.js";

const net = {
  nodes: { A: { x: 0, y: 0 }, B: { x: 5, y: 0 }, C: { x: 2, y: -2 }, D: { x: 2, y: 2 } },
  segs: { S1: { a: "A", b: "B" }, S2: { a: "C", b: "D" } }
};
const sys = { S1: "SUP", S2: "ETA" };

test("insulation codes and defaults per system", () => {
  assert.equal(insulMm("25", "ETA"), 25);
  assert.equal(insulMm("50", "SUP"), 50);
  assert.equal(insulMm("ei30", "SUP"), 40);
  assert.equal(insulMm("cond", "SUP"), 19);
  assert.equal(insulMm("", "SUP"), 25);
  assert.equal(insulMm(undefined, "ETA"), 0);
  assert.equal(HANGER_M, 0.05);
});

test("a 250 mm ZUL duct with 25 mm insulation does not fit a 300 mm void, an uninsulated 200 mm ABL does", () => {
  const plen = plenumOf({ UK_ceiling: 2.7, UK_slab: 3.0 });
  const size = { S1: { h: 0.25 }, S2: { h: 0.2 } };
  const r = plenumClearance(net, id => sys[id], id => size[id], () => null, plen);
  assert.equal(r.availM, 0.3);
  assert.deepEqual(r.fails.map(f => f.id), ["S1"]);
  assert.equal(Math.round(r.fails[0].needM * 1000), 350);   // 250 + 2×25 + 50
  assert.equal(r.findings[0].rule, "PLENUM-CLEAR");
  assert.equal(r.findings[0].lvl, "warn");
  assert.equal(r.findings[0].items[0].sel, "S1");
});

test("beams reduce the available height; a deep void passes", () => {
  const size = { S1: { h: 0.25 }, S2: { h: 0.2 } };
  const deep = plenumClearance(net, id => sys[id], id => size[id], null, plenumOf({ UK_ceiling: 2.5, UK_slab: 3.0 }));
  assert.equal(deep.fails.length, 0); assert.equal(deep.findings.length, 0);
  const beams = plenumClearance(net, id => sys[id], id => size[id], null, plenumOf({ UK_ceiling: 2.5, UK_slab: 3.0, beamDepth: 0.2 }));
  assert.deepEqual(beams.fails.map(f => f.id), ["S1"]);
});

test("assignLayers reports PLENUM-CLEAR (top-of-void rule: always, default insulation per system), and does not list the same duct again under PLENUM-FIT", () => {
  const plen = plenumOf({ UK_ceiling: 2.7, UK_slab: 3.0 });
  const size = { S1: { h: 0.3 }, S2: { h: 0.2 } };
  const old = assignLayers(net, id => sys[id], id => size[id], plen, { mode: "bands" });
  assert.ok(!old.findings.some(f => f.rule === "PLENUM-CLEAR"), "old P33 bands: unchanged without insOf");
  const top = assignLayers(net, id => sys[id], id => size[id], plen);
  assert.deepEqual(top.findings.find(f => f.rule === "PLENUM-CLEAR").items.map(i => i.sel), ["S1"], "top mode: default ZUL insulation 25 mm");
  const r = assignLayers(net, id => sys[id], id => size[id], plen, { insOf: () => null });
  const clear = r.findings.find(f => f.rule === "PLENUM-CLEAR");
  assert.ok(clear, "PLENUM-CLEAR emitted");
  assert.deepEqual(r.clear.fails.map(f => f.id).sort(), clear.items.map(i => i.sel).sort());
  const fit = r.findings.find(f => f.rule === "PLENUM-FIT");
  for (const it of (fit ? fit.items : [])) assert.ok(!r.clear.fails.some(f => f.id === it.sel), "no double report");
});

test("the app passes the segment insulation and hanger to the layering (jmLayers)", () => {
  const src15 = readFileSync(new URL("../public/js/15-app-routing-fns.js", import.meta.url), "utf8");
  assert.match(src15, /insOf:function\(id\)\{var s=raw\.segs\[id\];return s&&s\.insul\}/);
  const boot = readFileSync(new URL("../public/routing/boot.js", import.meta.url), "utf8");
  assert.match(boot, /drawPlenum/);
});
