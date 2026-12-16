// P46: real vertical duct pieces inside a storey – dips, offsets, terminal drops, AHU connections; Δp on the paths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { assignLayers, plenumOf, insulMm } from "../public/routing/layers.js";
import { storeyElevations } from "../public/routing/elevation.js";
import { verticalPieces, applyToPaths, verticalSummary, verticalFindings, dzForBottom } from "../public/routing/vertical.js";
import { buildIfc } from "../public/ifc/ifcExport.js";

const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const seg = (o) => ({ w: 0.3, h: 0.2, shape: "rect", Q: 500, v: 3, R: 0.5, sys: "SUP", ...o });

test("flat-top reducer needs no piece; a dip gets two pieces with 2 elbows each; terminal drop and AHU rise get 1", () => {
  const raw = { nodes: { s: { x: 0, y: 0, kind: "source" }, a: { x: 2, y: 0, kind: "joint" }, b: { x: 4, y: 0, kind: "joint" }, c: { x: 6, y: 0, kind: "joint" }, t: { x: 6, y: 2, kind: "terminal" } }, segs: {} };
  // tops: S0 2.6 (h .3), S1 2.6 (h .2, reducer, flat top), S2 dipped top 2.3, S3 back at 2.6
  const U = { segs: {
    S0: seg({ up: "s", down: "a", h: 0.3, z: 2.45, zOK: 2.6, zUK: 2.3, zUKins: 2.3 }),
    S1: seg({ up: "a", down: "b", z: 2.5, zOK: 2.6, zUK: 2.4, zUKins: 2.4 }),
    S2: seg({ up: "b", down: "c", z: 2.2, zOK: 2.3, zUK: 2.1, zUKins: 2.1 }),
    S3: seg({ up: "c", down: "t", z: 2.5, zOK: 2.6, zUK: 2.4, zUKins: 2.4 }),
  } };
  const V = verticalPieces(raw, U, { dips: new Set(["S2"]), termZ: () => 2.0, sourceZ: () => 1.3, pd: () => 10, zetaElbow: 0.3 });
  const k = (kind) => V.list.filter((p) => p.kind === kind);
  assert.equal(V.byNode.a, undefined, "no piece at a flat-top reducer");
  assert.equal(k("dip").length, 2);
  for (const p of k("dip")) { assert.equal(p.elbows, 2); assert.equal(p.L, 0.3); assert.equal(p.dpZ, 6); }
  assert.equal(V.pieces["V:b:S2"].dir, "down");
  assert.equal(V.pieces["V:c:S3"].dir, "up");
  const t = k("terminal")[0];
  assert.equal(t.elbows, 1); assert.equal(t.L, 0.5); assert.equal(t.z0, 2.5); assert.equal(t.z1, 2.0);
  assert.equal(t.dpR, 0.25); assert.equal(t.dp, 3.25);
  const s = k("source")[0];
  assert.equal(s.L, 1.15); assert.equal(s.elbows, 1);
  // paths: every piece on a path through its duct counts once; re-applying is idempotent
  const paths = [{ terminal: "t", source: "s", L: 6, dpR: 3, dpZ: 2, dp: 5, nb: 0, segs: ["S3", "S2", "S1", "S0"] }];
  const systems = [{ source: "s", sys: "SUP" }];
  applyToPaths(paths, systems, V);
  const once = paths[0].dp;
  applyToPaths(paths, systems, V);
  assert.equal(paths[0].dp, once);
  const sum = V.list.reduce((a, p) => a + p.dp, 0);
  assert.ok(Math.abs(once - 5 - sum) < 0.02);
  assert.equal(paths[0].nb, 6);
  assert.equal(systems[0].crit, paths[0]);
  const vs = verticalSummary(V, systems);
  assert.deepEqual(vs.byKind, { dip: 2, offset: 0, terminal: 1, source: 1 });
  assert.equal(verticalFindings(V, { systems })[0].rule, "VERT-INFO");
});

test("manual offset (under a beam) → offset pieces flagged VERT-MANUAL; dzForBottom", () => {
  const raw = { nodes: { a: { x: 0, y: 0, kind: "joint" }, b: { x: 2, y: 0, kind: "joint" }, c: { x: 4, y: 0, kind: "joint" } }, segs: {} };
  const U = { segs: { S1: seg({ up: "a", down: "b", z: 2.5, zOK: 2.6 }), S2: seg({ up: "b", down: "c", z: 2.25, zOK: 2.35 }) } };
  const V = verticalPieces(raw, U, { manual: (id) => id === "S2" });
  assert.equal(V.list.length, 1);
  assert.equal(V.list[0].kind, "offset");
  assert.ok(V.list[0].manual);
  assert.ok(verticalFindings(V).some((f) => f.rule === "VERT-MANUAL"));
  assert.equal(dzForBottom(2.55, 2.1, 0.3), -0.3);
});

test("KIT AC20 (p41): vertical pieces only at dips, terminals and AHUs – never a stack, never without a reason", () => {
  const FIX = JSON.parse(read("tests/fixtures/KIT-AC20-variant-C-routed-p41.json"));
  const P = loadAppPhysics();
  const GEO = Object.fromEntries(FIX.buildingGeo.storeys.map((s) => [s.id, s.block]));
  let total = 0, terms = 0, termPieces = 0;
  for (const st of Object.keys(FIX.storeys)) {
    const net = FIX.storeys[st], lv = GEO[st].levels;
    if (!lv || !Object.keys(net.segs || {}).length) continue;
    const U = P.Ml({ settings: FIX.settings, nodes: net.nodes, segs: net.segs }, GEO[st].rooms || []);
    const sysOf = (id) => U.segs[id] && U.segs[id].sys;
    const res = assignLayers(net, sysOf, (id) => U.segs[id], plenumOf({ UK_ceiling: lv.UK_slab - 0.75, UK_slab: lv.UK_slab }));
    const shift = ((lv.UK_slab - 0.75 + lv.UK_slab) - (lv.UK_ceiling + lv.UK_slab)) / 2;
    for (const id in res.dz) if (U.segs[id]) U.segs[id].dz = res.dz[id] + shift;
    const el = storeyElevations(net, U, lv, (id) => insulMm(net.segs[id] && net.segs[id].insul, sysOf(id)) / 1000);
    for (const id in el.segs) Object.assign(U.segs[id], { z: el.segs[id].z, zUK: el.segs[id].uk, zOK: el.segs[id].ok, zUKins: el.segs[id].ukIns });
    const dips = new Set(res.dips.map((d) => d.id));
    const V = verticalPieces(net, U, { dips, manual: (id) => !!net.segs[id].dz, termZ: () => lv.UK_slab - 0.75 });
    for (const p of V.list) {
      assert.ok(p.kind !== "offset", st + " " + p.id + ": a vertical piece without a dip, terminal or AHU");
      assert.ok(p.L > 0 && p.L < 1.5, st + " " + p.id + " length " + p.L);
      if (p.kind === "dip") assert.ok(dips.has(p.seg) || [...dips].some((d) => U.segs[d].up === p.node || U.segs[d].down === p.node), st + " dip piece away from a dip");
    }
    terms += Object.values(net.nodes).filter((n) => n.kind === "terminal" && U.paths.some((q) => q.terminal === Object.keys(net.nodes).find((k) => net.nodes[k] === n))).length;
    termPieces += V.list.filter((p) => p.kind === "terminal").length;
    const before = U.paths.map((q) => q.dp);
    applyToPaths(U.paths, U.systems, V);
    U.paths.forEach((q, i) => assert.ok(q.dp >= before[i] - 1e-9));
    total += V.list.length;
  }
  assert.ok(total > 100, "pieces " + total);
  assert.equal(termPieces, terms, "one drop per connected terminal");
});

test("app wiring: Z + vertical pieces before the riser/fan roll-up, properties, CSV, 3D, Jarvis, IFC", () => {
  const s05 = read("public/js/05-app-network-checks-fns.js"), s15 = read("public/js/15-app-routing-fns.js"), s11 = read("public/js/11-app-terminals-ahu-fns.js"), s06 = read("public/js/06-app-editor-draw-fns.js");
  assert.match(s05, /typeof jmLayers=="function"&&jmLayers\(Us\),sn=K1\(ce,Us,vI,ke\)/);
  assert.match(s15, /try\{jmVert\(st,U,raw,res,lv,eff\)\}/);
  assert.match(s15, /function jmVertDraw\(\)/);
  assert.match(s11, /\{k:"vert",label:"Vertical pieces"/);
  assert.match(s11, /\{k:"mount",label:"Wall mount mm \(FFL\)"/);
  assert.match(s06, /s\.vert\)for\(let p of s\.vert\.list\)t\.push/);
  assert.match(read("public/jarvis.html"), /vertical-ui\.js\?v=\d+/);
  const jt = read("public/jarvis-tools.js");
  for (const n of ["get_vertical_pieces", "set_duct_elevation", "set_terminal_mount"]) assert.ok(jt.includes(n + ": { fn:"), n);
  assert.match(read("public/ifc-export.js"), /vertical " \+ p\.kind/);
});

test("IFC: a vertical piece is a vertical IfcDuctSegment with Jarvis_Vertical", () => {
  const m = { projectName: "t", buildingName: "t", guidSeed: "t", originOffset: [0, 0], fileName: "t.ifc", timestamp: "2026-12-16T10:00:00",
    storeys: [{ id: "EG", name: "EG", elev: 0 }], fittings: [], terminals: [], ahus: [], inline: [], ahuOfKey: {},
    segments: [{ id: "V:N1:S2", st: "EG", name: "ABL vertical dip N1", sys: "ETA", Q: 400, v: 3.6, R: 0.9, shape: "round", w: 0.2, h: 0.2, Lfull: 0.4, p1: [1, 2, 2.55], p2: [1, 2, 2.15], kIn: "EG:N1#v0", kOut: "EG:N1#v1", vert: { kind: "dip", elbows: 2, dp: 5.14, zLo: 2.15, zHi: 2.55 } }] };
  const { text, stats } = buildIfc(m);
  assert.equal(stats.classes.IFCDUCTSEGMENT, 1);
  assert.match(text, /'Jarvis_Vertical'/);
  assert.match(text, /'Kind',\$,IFCLABEL\('dip'\)/);
  assert.match(text, /'PressureDrop',\$,IFCPRESSUREMEASURE\(5\.14\)/);
  assert.match(text, /IFCDIRECTION\(\(0\.,0\.,-1\.\)\)|IFCDIRECTION\(\(0,0,-1\)\)/);
});
