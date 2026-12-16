// P46/P47: real vertical duct pieces inside a storey – stored network pieces (VP ids), elbow losses 45°/90° from the
// fitting tables, re-match after save/reload, selection of the piece itself, the Vertical tool, IFC bends + ports.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { assignLayers, plenumOf, insulMm } from "../public/routing/layers.js";
import { storeyElevations } from "../public/routing/elevation.js";
import { verticalPieces, applyToPaths, verticalSummary, verticalFindings, dzForBottom, syncStored, storedRecords, dzForPieceHeight, pointAlong, elbowZeta, elbowPlan } from "../public/routing/vertical.js";
import * as VMOD from "../public/routing/vertical.js";
import { buildIfc } from "../public/ifc/ifcExport.js";

const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const seg = (o) => ({ w: 0.3, h: 0.2, shape: "rect", Q: 500, v: 3, R: 0.5, sys: "SUP", ...o });
const near = (a, b, e = 0.011) => assert.ok(Math.abs(a - b) <= e, a + " ≉ " + b);

function line() {
  const raw = { nodes: { s: { x: 0, y: 0, kind: "source" }, a: { x: 2, y: 0, kind: "joint" }, b: { x: 4, y: 0, kind: "joint" }, c: { x: 6, y: 0, kind: "joint" }, t: { x: 6, y: 2, kind: "terminal" } }, segs: { S0: {}, S1: {}, S2: {}, S3: {} } };
  const U = { segs: {
    S0: seg({ up: "s", down: "a", h: 0.3, z: 2.45, zOK: 2.6, zUK: 2.3, zUKins: 2.3 }),
    S1: seg({ up: "a", down: "b", z: 2.5, zOK: 2.6, zUK: 2.4, zUKins: 2.4 }),
    S2: seg({ up: "b", down: "c", z: 2.2, zOK: 2.3, zUK: 2.1, zUKins: 2.1 }),
    S3: seg({ up: "c", down: "t", z: 2.5, zOK: 2.6, zUK: 2.4, zUKins: 2.4 }),
  } };
  return { raw, U };
}
const OPT = { dips: new Set(["S2"]), termZ: () => 2.0, sourceZ: () => 1.3, pd: () => 10 };

test("elbow ζ from the fitting tables: 45° ≈ 0.6 × 90°, round vs rect, radius; auto 45° only for short offsets", () => {
  near(elbowZeta(90, { shape: "rect" }), 0.35, 1e-9);
  near(elbowZeta(45, { shape: "rect" }), 0.21, 1e-9);
  near(elbowZeta(90, { shape: "round" }), 0.33, 1e-9);
  near(elbowZeta(90, { shape: "round", rd: 1.5 }), 0.15, 1e-9);
  near(elbowZeta(90, { shape: "rect", rd: 0 }), 1.25, 1e-9);
  assert.ok(elbowZeta(45, { shape: "round" }) < elbowZeta(90, { shape: "round" }));
  assert.deepEqual(elbowPlan("dip", 0.3), { n: 2, angle: 45 });
  assert.deepEqual(elbowPlan("offset", 0.8), { n: 2, angle: 90 });
  assert.deepEqual(elbowPlan("offset", 0.3, "90"), { n: 2, angle: 90 });
  assert.deepEqual(elbowPlan("terminal", 0.5), { n: 1, angle: 90 });
  assert.deepEqual(elbowPlan("terminal", 2.3, null, true), { n: 2, angle: 90 });
  assert.deepEqual(elbowPlan("source", 1.1), { n: 1, angle: 90 });
});

test("pieces: stored VP ids, dip 2×45°, terminal 1×90°, AHU 1×90°; Δp = R·L + Σζ·p_dyn on the paths", () => {
  const { raw, U } = line();
  const V = verticalPieces(raw, U, OPT);
  const k = (kind) => V.list.filter((p) => p.kind === kind);
  assert.equal(V.byNode.a, undefined, "no piece at a flat-top reducer");
  for (const p of V.list) assert.match(p.id, /^VP\d+$/);
  assert.equal(new Set(V.list.map((p) => p.id)).size, V.list.length);
  assert.equal(k("dip").length, 2);
  for (const p of k("dip")) { assert.equal(p.elbows, 2); assert.equal(p.angle, 45); assert.equal(p.rise, 0.3); assert.equal(p.L, 0.424); assert.equal(p.run, 0.3); near(p.zeta, 0.21, 1e-9); near(p.dpZ, 4.2, 1e-9); }
  assert.equal(V.pieces[V.byKey["b|S2"]].dir, "down");
  assert.equal(V.pieces[V.byKey["c|S3"]].dir, "up");
  assert.equal(V.pieces[V.byKey["c|S3"]].parent, "S2");
  const t = k("terminal")[0];
  assert.equal(t.elbows, 1); assert.equal(t.angle, 90); assert.equal(t.L, 0.5); assert.equal(t.z0, 2.5); assert.equal(t.z1, 2.0);
  assert.equal(t.dpR, 0.25); near(t.dp, 3.75, 1e-9);
  const s = k("source")[0];
  assert.equal(s.L, 1.15); assert.equal(s.elbows, 1);
  // legacy constant ζ model still distinguishes the angle (K45)
  const L = verticalPieces(raw, U, { ...OPT, zetaElbow: 0.3 });
  near(L.pieces[L.byKey["b|S2"]].zeta, 0.18, 1e-9);
  // paths: every piece on a path through its duct counts once; re-applying is idempotent
  const paths = [{ terminal: "t", source: "s", L: 6, dpR: 3, dpZ: 2, dp: 5, nb: 0, segs: ["S3", "S2", "S1", "S0"] }];
  const systems = [{ source: "s", sys: "SUP" }];
  applyToPaths(paths, systems, V);
  const once = paths[0].dp;
  applyToPaths(paths, systems, V);
  assert.equal(paths[0].dp, once);
  near(once - 5, V.list.reduce((a, p) => a + p.dp, 0), 0.02);
  assert.equal(paths[0].nb, 6);
  assert.equal(paths[0].vert.e45, 4); assert.equal(paths[0].vert.e90, 2);
  assert.equal(systems[0].crit, paths[0]);
  const vs = verticalSummary(V, systems);
  assert.deepEqual(vs.byKind, { dip: 2, offset: 0, terminal: 1, source: 1 });
  assert.deepEqual(vs.elbows, { e45: 4, e90: 2 });
  assert.match(verticalFindings(V, { systems })[0].msg, /4 × 45° and 2 × 90° elbows/);
});

test("stored pieces: saved in net.verts, same ids after save/reload, own properties kept, re-bound after a duct rename", () => {
  const { raw, U } = line();
  const V1 = verticalPieces(raw, U, OPT);
  assert.equal(syncStored(raw, V1), true);
  assert.equal(syncStored(raw, verticalPieces(raw, U, OPT)), false, "no rewrite when nothing changed");
  const dipId = V1.byKey["b|S2"];
  assert.deepEqual(Object.keys(raw.verts).sort(), V1.list.map((p) => p.id).sort());
  assert.equal(raw.verts[dipId].kind, "dip"); assert.equal(raw.verts[dipId].L, 0.424); assert.equal(raw.verts[dipId].angle, 45);
  // own properties: 90° elbows, smooth radius, note
  raw.verts[dipId].bend = "90"; raw.verts[dipId].rd = 1.5; raw.verts[dipId].note = "beam";
  // save / reload (JSON) keeps ids and properties
  const re = JSON.parse(JSON.stringify(raw));
  const V2 = verticalPieces(re, U, OPT);
  for (const p of V1.list) assert.equal(V2.byKey[p.key], p.id, p.key);
  const d = V2.pieces[dipId];
  assert.equal(d.angle, 90); near(d.zeta, 0.18, 1e-9); assert.equal(d.note, "beam");
  syncStored(re, V2);
  assert.equal(re.verts[dipId].bend, "90"); assert.equal(re.verts[dipId].note, "beam");
  // the duct below is split/renamed (S2 → S9): node + kind re-binds the same piece
  U.segs.S9 = U.segs.S2; delete U.segs.S2; U.segs.S3 = { ...U.segs.S3 };
  const V3 = verticalPieces(re, U, OPT);
  assert.equal(V3.byKey["b|S9"], dipId);
  assert.equal(V3.pieces[dipId].note, "beam");
  // a new piece never reuses an id
  const ids = new Set(Object.keys(re.verts));
  const { raw: r2, U: U2 } = line();
  r2.verts = re.verts; U2.segs.S1 = seg({ up: "a", down: "b", z: 2.3, zOK: 2.4, zUK: 2.2, zUKins: 2.2 });
  const V4 = verticalPieces(r2, U2, OPT);
  const fresh = V4.list.filter((p) => !ids.has(p.id));
  assert.ok(fresh.length >= 1);
  for (const p of fresh) assert.ok(+p.id.slice(2) > Math.max(...[...ids].map((x) => +x.slice(2))));
  assert.deepEqual(Object.keys(storedRecords(V4)).sort(), V4.list.map((p) => p.id).sort());
});

test("manual offset (under a beam) → offset pieces flagged VERT-MANUAL; height edit and position helpers", () => {
  const raw = { nodes: { a: { x: 0, y: 0, kind: "joint" }, b: { x: 2, y: 0, kind: "joint" }, c: { x: 4, y: 0, kind: "joint" } }, segs: {} };
  const U = { segs: { S1: seg({ up: "a", down: "b", z: 2.5, zOK: 2.6 }), S2: seg({ up: "b", down: "c", z: 2.25, zOK: 2.35 }) } };
  const V = verticalPieces(raw, U, { manual: (id) => id === "S2" });
  assert.equal(V.list.length, 1);
  assert.equal(V.list[0].kind, "offset");
  assert.ok(V.list[0].manual);
  assert.ok(verticalFindings(V).some((f) => f.rule === "VERT-MANUAL"));
  assert.equal(dzForBottom(2.55, 2.1, 0.3), -0.3);
  // −250 mm → −400 mm: the duct below goes 150 mm further down
  assert.equal(dzForPieceHeight(V.list[0], -0.25, -0.4), -0.4);
  assert.deepEqual(pointAlong({ x: 0, y: 0 }, { x: 4, y: 0 }, 1.5), { x: 1.5, y: 0, t: 0.375, L: 4 });
  assert.equal(pointAlong({ x: 0, y: 0 }, { x: 4, y: 0 }, 9).x, 3.85);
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


/* ---- the UI module in a tiny sandbox: Vertical tool, selection, properties, delete ---- */
function sandbox() {
  const raw = { nodes: { s: { id: "s", x: 0, y: 0, kind: "source" }, a: { id: "a", x: 2, y: 0, kind: "joint" }, b: { id: "b", x: 8, y: 0, kind: "joint" }, t: { id: "t", x: 8, y: 2, kind: "terminal" } },
    segs: { S0: { id: "S0", a: "s", b: "a" }, S1: { id: "S1", a: "a", b: "b" }, S2: { id: "S2", a: "b", b: "t" } } };
  const U = { segs: {}, systems: [], elev: { voidCentre: 2.4 } };
  let n = 0, toast = [];
  const ctx = { console, Math, JSON, String, Object, Number, isFinite, setTimeout: () => 0, document: { addEventListener() {} }, ve: null, fe: null, si: 0, G: "EG", ce: { settings: {} },
    $e: { EG: { OKFF: 0, UK_ceiling: 2.0, UK_slab: 2.75 } }, jmPlenumLevels: () => ({ UK_ceiling: 2.0, UK_slab: 2.75 }), Xt: () => 2.5, me: (m) => toast.push(m) };
  ctx.window = ctx; ctx.JarvisRoute = VMOD; ctx.Us = { EG: U }; ctx.Q = () => raw;
  ctx.tm = (x, y, A, B) => { const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2)); return { d: Math.hypot(x - A.x - dx * t, y - A.y - dy * t), t, x: A.x + dx * t, y: A.y + dy * t }; };
  ctx.Cw = (sid, x, y) => { const s = raw.segs[sid], id = "J" + (++n), ns = "SN" + n; raw.nodes[id] = { id, kind: "joint", x, y }; raw.segs[ns] = { ...s, id: ns, a: id, b: s.b }; s.b = id; return id; };
  ctx.kcSegSame = (p, q) => (p.dz || 0) === (q.dz || 0);
  ctx.Be = () => {
    // flow from the source: orient segs, z = 2.5 + dz (top-of-void rule at dz 0)
    const up = {}; const order = ["s"]; const seen = new Set(["s"]);
    while (order.length) { const x = order.shift(); for (const id in raw.segs) { const s = raw.segs[id]; const o = s.a === x ? s.b : s.b === x ? s.a : null; if (o && !seen.has(o)) { seen.add(o); up[id] = x; order.push(o); } } }
    U.segs = {};
    for (const id in raw.segs) { const s = raw.segs[id], u = up[id], d = s.a === u ? s.b : s.a, dz = +s.dz || 0; U.segs[id] = seg({ up: u, down: d, dz, z: 2.5 + dz, zOK: 2.6 + dz, zUK: 2.4 + dz, zUKins: 2.4 + dz }); }
    const vt = VMOD.verticalPieces(raw, U, { manual: (id) => !!raw.segs[id].dz, termZ: () => 2.0, pd: () => 10 });
    VMOD.syncStored(raw, vt); U.vert = vt;
  };
  ctx.Ne = (f) => { f(); ctx.Be(); };
  vm.createContext(ctx);
  vm.runInContext(read("public/vertical-ui.js"), ctx);
  ctx.Be();
  return { ctx, raw, U, toast };
}

test("Vertical tool: click a duct → split + drop 250 mm, the new piece is selected as itself; click further → back up", () => {
  const { ctx, raw, U, toast } = sandbox();
  const n0 = Object.keys(raw.verts).length;            // the terminal drop
  ctx.Nt = () => ({ x: 4, y: 0.05 });
  ctx.jmVertToolClick({});
  assert.equal(ctx.ve.type, "vert");
  const p = U.vert.pieces[ctx.ve.id];
  assert.equal(p.kind, "offset"); assert.equal(p.dir, "down"); assert.equal(p.rise, 0.25); assert.equal(p.L, 0.354); assert.equal(p.x, 4);
  assert.equal(raw.verts[p.id].user, true);
  assert.ok(raw.nodes[p.node].vpSplit);
  assert.match(toast.pop(), /drops 250 mm/);
  // a rise at the next joint brings it back under the slab (no stacking along the run)
  assert.ok(U.vert.list.some((q) => q.node === "b" && q.dir === "up"));
  // click on the lowered duct at x = 6 → it comes back up there
  ctx.Nt = () => ({ x: 6, y: 0 });
  ctx.jmVertToolClick({});
  const up = U.vert.pieces[ctx.ve.id];
  assert.equal(up.dir, "up"); assert.equal(up.x, 6);
  assert.ok(!U.vert.list.some((q) => q.node === "b" && q.kind !== "terminal"), "nothing left at b");
  assert.equal(Object.keys(raw.verts).length, n0 + 2);
  // selection validity + properties of the piece itself
  const props = ctx.jmVertProps();
  for (const k of ["kind", "duct", "dz", "elev", "bend", "rd", "zeta", "pos", "note", "dp"]) assert.ok(props.find((f) => f.k === k), k);
  const P = (k) => props.find((f) => f.k === k);
  assert.equal(P("dz").get(p.id), -250);
  assert.match(P("kind").get(p.id), /offset.*drawn/);
  assert.equal(P("pos").get(p.id), 2);
  // edit height −250 → −400 mm, elbows 90°, note, position 2 → 1.5 m
  ctx.Ne(() => P("dz").set(p.id, -400));
  assert.equal(U.vert.pieces[p.id].rise, 0.4); assert.equal(U.vert.pieces[p.id].L, 0.566);
  ctx.Ne(() => { P("bend").set(p.id, "90"); P("note").set(p.id, "beam 400"); P("pos").set(p.id, 1.5); });
  const e = U.vert.pieces[p.id];
  assert.equal(e.angle, 90); assert.equal(e.note, "beam 400"); assert.equal(e.x, 3.5);
  near(e.zeta, 0.35, 1e-9);
  // delete: the offset goes, the split joint merges back
  ctx.ve = { type: "vert", id: p.id };
  ctx.jmVertDelete(p.id);
  assert.equal(raw.verts[p.id], undefined);
  assert.equal(raw.nodes[p.node], undefined, "split joint merged");
  // terminal drop and its delete refusal
  const td = U.vert.list.find((q) => q.kind === "terminal");
  ctx.jmVertDelete(td.id);
  assert.ok(raw.verts[td.id]);
  assert.match(toast.pop(), /every terminal needs it/);
  // pick: the piece wins over the joint under it
  const hit = (kind, distance) => ({ distance, object: { userData: { kind } } });
  assert.equal(ctx.jmVertPick([hit("node", 5), hit("vert", 5.02)]).object.userData.kind, "vert");
  assert.equal(ctx.jmVertPick([hit("node", 4), hit("vert", 5)]), null);
});

test("app wiring: stored pieces solved before the fan roll-up; selection type vert; Vertical tool; Jarvis tools; IFC", () => {
  const s05 = read("public/js/05-app-network-checks-fns.js"), s15 = read("public/js/15-app-routing-fns.js"), s11 = read("public/js/11-app-terminals-ahu-fns.js"), s06 = read("public/js/06-app-editor-draw-fns.js"), s09 = read("public/js/09-app-move-overflow-fns.js");
  assert.match(s05, /typeof jmLayers=="function"&&jmLayers\(Us\),sn=K1\(ce,Us,vI,ke\)/);
  assert.match(s15, /try\{jmVert\(st,U,raw,res,lv,eff\)\}/);
  assert.match(s15, /JR\.syncStored\(raw,vt\)/);
  assert.match(s15, /bendZeta:tab&&P&&P\.bendZeta\?P\.bendZeta:null/);
  assert.match(s15, /m\.userData=\{kind:"vert",id:id\}/);
  assert.match(s11, /let t=\{seg:\[\],vert:\[\]/);
  assert.match(s11, /function Nd\(t\)\{return t==="vert"\?/);
  assert.match(s09, /t\.type==="vert"\?!!\(Q\(\)\.verts&&Q\(\)\.verts\[t\.id\]\)/);
  assert.match(s09, /if\(i\.kind==="vert"\)return\{type:"vert",id:i\.id\}/);
  assert.match(s06, /if\(At==="vert"\)\{typeof jmVertToolClick==="function"&&jmVertToolClick\(t\);return\}/);
  assert.match(s05, /\{id:"vert",key:"\\u21e7D",name:"Vertical"\}/);
  assert.match(s05, /if\(ve\.type==="vert"\)\{typeof jmVertDelete==="function"&&jmVertDelete\(ve\.id\);return\}/);
  assert.match(s05, /s\.dz\?\(\+s\.dz\)\.toFixed\(3\):0\]\.join\("\|"\)/, "a lowered half is never merged with its twin");
  assert.match(read("public/jarvis.html"), /vertical-ui\.js\?v=\d+/);
  const jt = read("public/jarvis-tools.js");
  for (const n of ["get_vertical_pieces", "set_duct_elevation", "set_terminal_mount", "add_vertical_piece", "edit_vertical_piece", "delete_vertical_piece"]) assert.ok(jt.includes(n + ": { fn:"), n);
  const ie = read("public/ifc-export.js");
  assert.match(ie, /"vertical "\) \+ p\.kind/);
  assert.match(ie, /type: "BEND", p: \[xy \? xy\[0\] : p\.x, xy \? xy\[1\] : p\.y, z\]/);
  assert.match(ie, /m\.links\.push/);
});

/* ---- IFC: bends + port chain ---- */
function ifcEnt(text) {
  const E = {};
  for (const m of text.matchAll(/^#(\d+)=([A-Z0-9]+)\((.*)\);$/gm)) E["#" + m[1]] = { t: m[2], a: m[3] };
  return E;
}
test("IFC: vertical piece = IfcDuctSegment between two IfcDuctFitting BENDs, port-connected to the junction and the duct", () => {
  const base = { projectName: "t", buildingName: "t", guidSeed: "t", originOffset: [0, 0], fileName: "t.ifc", timestamp: "2026-12-16T10:00:00",
    storeys: [{ id: "EG", name: "EG", elev: 0 }], terminals: [], ahus: [], inline: [], ahuOfKey: {} };
  const h = (id, p1, p2, kIn, kOut) => ({ id, st: "EG", name: "ABL " + id, sys: "ETA", Q: 400, v: 3, R: 0.8, shape: "round", w: 0.2, h: 0.2, Lfull: 2, p1, p2, kIn, kOut });
  const m = { ...base,
    fittings: [
      { key: "EG:n", id: "n", name: "JUNCTION n", st: "EG", sys: "ETA", type: "JUNCTION", p: [2, 0, 2.5], w: 0.3, shape: "round", height: 0.3, Q: 800 },
      { key: "EG:n#VP1:e0", id: "VP1/1", name: "BEND 45° VP1/1", st: "EG", sys: "ETA", type: "BEND", p: [2, 0, 2.5], w: 0.2, w2: 0.2, shape: "round", height: 0.2, Q: 400, angle: 45, zeta: 0.2, vert: "VP1" },
      { key: "EG:n#VP1:e1", id: "VP1/2", name: "BEND 45° VP1/2", st: "EG", sys: "ETA", type: "BEND", p: [2, 0, 2.2], w: 0.2, w2: 0.2, shape: "round", height: 0.2, Q: 400, angle: 45, zeta: 0.2, vert: "VP1" }],
    links: [{ a: "EG:n", b: "EG:n#VP1:e0", sys: "ETA" }],
    segments: [h("S1", [0, 0, 2.5], [1.85, 0, 2.5], "EG:a", "EG:n"), h("S3", [2, 0.15, 2.5], [2, 2, 2.5], "EG:n", "EG:c"),
      { id: "VP1", st: "EG", name: "ABL vertical dip VP1", sys: "ETA", Q: 400, v: 3.6, R: 0.9, shape: "round", w: 0.2, h: 0.2, Lfull: 0.3, p1: [2, 0, 2.4], p2: [2, 0, 2.3], kIn: "EG:n#VP1:e0", kOut: "EG:n#VP1:e1",
        vert: { kind: "dip", elbows: 2, angle: 45, zeta: 0.2, dp: 5.14, zLo: 2.2, zHi: 2.5 } },
      h("S2", [2.1, 0, 2.2], [4, 0, 2.2], "EG:n#VP1:e1", "EG:b")] };
  const { text, stats } = buildIfc(m);
  const E = ifcEnt(text);
  assert.equal(stats.classes.IFCDUCTSEGMENT, 4);
  assert.equal((text.match(/IFCDUCTFITTING\([^;]*\.BEND\.\)/g) || []).length, 2);
  assert.equal(stats.verticalElbows, 2);
  assert.equal(stats.links, 1);
  assert.match(text, /'Jarvis_Vertical'/);
  assert.match(text, /'ElbowAngle',\$,IFCREAL\(45\.\)/);
  assert.match(text, /'BendAngle',\$,IFCLABEL\('45'\)/);
  // every port of every element is connected exactly once; the vertical segment's two ports included
  const conn = new Map();
  for (const k in E) if (E[k].t === "IFCRELCONNECTSPORTS") for (const p of E[k].a.match(/#\d+/g).slice(0, 2)) conn.set(p, (conn.get(p) || 0) + 1);
  const ports = Object.keys(E).filter((k) => E[k].t === "IFCDISTRIBUTIONPORT");
  const nested = new Map();
  for (const k in E) if (E[k].t === "IFCRELNESTS") { const ids = E[k].a.match(/#\d+/g); for (const p of ids.slice(1)) nested.set(p, ids[0]); }
  const vseg = Object.keys(E).find((k) => E[k].t === "IFCDUCTSEGMENT" && /vertical dip VP1/.test(E[k].a));
  const chain = new Set([vseg, ...Object.keys(E).filter((k) => E[k].t === "IFCDUCTFITTING")]);
  for (const p of ports) { assert.ok(nested.has(p), "port " + p + " nested"); if (chain.has(nested.get(p))) assert.equal(conn.get(p), 1, "port " + p + " of " + E[nested.get(p)].t + " connected once"); }
  assert.equal(ports.filter((p) => chain.has(nested.get(p))).length, 2 + 2 + 2 + 3, "vertical 2, bends 2+2, junction 3 (S1, S3, link)");
  const vPorts = ports.filter((p) => nested.get(p) === vseg);
  assert.equal(vPorts.length, 2);
  // each nest is unique per element
  const nestOwners = Object.keys(E).filter((k) => E[k].t === "IFCRELNESTS").map((k) => E[k].a.match(/#\d+/g)[0]);
  assert.equal(new Set(nestOwners).size, nestOwners.length);
  assert.match(text, /IFCDIRECTION\(\(0\.,0\.,-1\.\)\)|IFCDIRECTION\(\(0,0,-1\)\)/);
});

/* ---- P48: 15° / 30° elbows, sloped offsets (plan run, developed length), drawing + IFC ---- */
test("15° and 30° elbows: selectable, ζ ordered 15 < 30 < 45 < 90, steeper when the plan run does not fit; auto stays 45°/90°", () => {
  assert.deepEqual(VMOD.ELBOW_ANGLES, [15, 30, 45, 90]);
  assert.deepEqual(elbowPlan("dip", 0.3, "30"), { n: 2, angle: 30 });
  assert.deepEqual(elbowPlan("offset", 0.15, "15"), { n: 2, angle: 15 });
  assert.deepEqual(elbowPlan("dip", 0.3), { n: 2, angle: 45 });
  // 15° would need 0,3 / tan 15° = 1,12 m of plan run; only 0,6 m available → 30° (0,52 m)
  assert.deepEqual(elbowPlan("dip", 0.3, "15", false, null, 0.6), { n: 2, angle: 30 });
  assert.deepEqual(elbowPlan("dip", 0.3, "15", false, null, 0.1), { n: 2, angle: 90 });
  for (const sh of ["round", "rect"]) {
    const z = [15, 30, 45, 90].map((a) => elbowZeta(a, { shape: sh }));
    for (let i = 1; i < z.length; i++) assert.ok(z[i - 1] < z[i], sh + " " + z.join(" "));
  }
  near(VMOD.slopeRun(0.3, 30), 0.52, 0.001); near(VMOD.slopeRun(0.3, 15), 1.12, 0.001); assert.equal(VMOD.slopeRun(0.3, 90), 0);
  const ui = read("public/vertical-ui.js");
  assert.match(ui, /\["15", "15°"\], \["30", "30°"\], \["45", "45°"\], \["90", "90°"\]/);
  assert.doesNotMatch(ui, /auto \(45° offset ≤ 0,5 m\)/);
  const jt = read("public/jarvis-tools.js");
  assert.equal((jt.match(/\["15", "30", "45", "90", "auto"\]/g) || []).length, 2, "add_ and edit_vertical_piece both take 15/30");
});

test("sloped dip: run = rise / tan α along the duct, developed length on the slope, stored with the piece", () => {
  const { raw, U } = line();
  raw.verts = {};
  const V0 = verticalPieces(raw, U, OPT);
  syncStored(raw, V0);
  const id = V0.list.find((p) => p.kind === "dip").id;
  raw.verts[id].bend = "30";
  const V = verticalPieces(raw, U, OPT);
  const p = V.pieces[id];
  assert.equal(p.angle, 30); assert.equal(p.rise, 0.3); near(p.run, 0.52, 0.001); near(p.L, 0.6, 0.001);
  assert.equal(Math.abs(p.dx) + Math.abs(p.dy), 1, "slope runs along the duct axis (x here)");
  assert.equal(p.dy, 0);
});

test("3D: offsets drawn as elbow – sloped straight – elbow sweeps, neighbouring ducts trimmed to the elbows, fittings outlined", () => {
  const s15 = read("public/js/15-app-routing-fns.js");
  assert.match(s15, /function jmSweep\(/);
  assert.match(s15, /jmSweep\(jmBez\(A0,C0,B0\)/);
  assert.match(s15, /jmSweep\(jmBez\(A1,C1,B1\)/);
  assert.match(s15, /jmSweep\(\[B0,A1\]/);
  assert.match(s15, /jmSetNear\(mS,N,\[B1\.x,-B1\.z\]\)/);
  assert.match(s15, /function jmFitEdges\(\)/);
  assert.doesNotMatch(s15, /jmVertBox/, "no box stand-ins for vertical pieces");
  assert.doesNotMatch(s15, /16764032/, "no translucent/yellow selection block");
  const html = read("public/jarvis.html");
  assert.match(html, /\["js\/15-app-routing-fns\.js",(\d+)\]/);
  assert.ok(+html.match(/\["js\/15-app-routing-fns\.js",(\d+)\]/)[1] >= 27);
});

test("IFC: sloped 30° offset = inclined IfcDuctSegment between two 30° BENDs, SlopeRun in Jarvis_Vertical", () => {
  const base = { projectName: "t", buildingName: "t", guidSeed: "t", originOffset: [0, 0], fileName: "t.ifc", timestamp: "2026-12-16T10:00:00",
    storeys: [{ id: "EG", name: "EG", elev: 0 }], terminals: [], ahus: [], inline: [], ahuOfKey: {} };
  const h = (id, p1, p2, kIn, kOut) => ({ id, st: "EG", name: "ABL " + id, sys: "ETA", Q: 400, v: 3, R: 0.8, shape: "round", w: 0.2, h: 0.2, Lfull: 2, p1, p2, kIn, kOut });
  const m = { ...base,
    fittings: [
      { key: "EG:n", id: "VP1/1", name: "BEND 30° VP1/1", st: "EG", sys: "ETA", type: "BEND", p: [2, 0, 2.5], w: 0.2, w2: 0.2, shape: "round", height: 0.2, Q: 400, angle: 30, zeta: 0.15, vert: "VP1" },
      { key: "EG:n#VP1:e1", id: "VP1/2", name: "BEND 30° VP1/2", st: "EG", sys: "ETA", type: "BEND", p: [2.52, 0, 2.2], w: 0.2, w2: 0.2, shape: "round", height: 0.2, Q: 400, angle: 30, zeta: 0.15, vert: "VP1" }],
    links: [],
    segments: [h("S1", [0, 0, 2.5], [1.95, 0, 2.5], "EG:a", "EG:n"),
      { id: "VP1", st: "EG", name: "ABL sloped 30° dip VP1", sys: "ETA", Q: 400, v: 3.6, R: 0.9, shape: "round", w: 0.2, h: 0.2, Lfull: 0.6, p1: [2.05, 0, 2.47], p2: [2.47, 0, 2.23], kIn: "EG:n", kOut: "EG:n#VP1:e1",
        vert: { kind: "dip", elbows: 2, angle: 30, zeta: 0.15, dp: 3, zLo: 2.2, zHi: 2.5, run: 0.52 } },
      h("S2", [2.6, 0, 2.2], [4, 0, 2.2], "EG:n#VP1:e1", "EG:b")] };
  const { text, stats } = buildIfc(m);
  assert.equal(stats.classes.IFCDUCTSEGMENT, 3);
  assert.equal((text.match(/'BendAngle',\$,IFCLABEL\('30'\)/g) || []).length, 2);
  assert.match(text, /'ElbowAngle',\$,IFCREAL\(30\.\)/);
  assert.match(text, /'SlopeRun',\$,IFCLENGTHMEASURE\(0\.52\)/);
  // the sloped segment's axis is inclined: x and z components both non-zero (cos 30°, −sin 30°)
  const dirs = [...text.matchAll(/IFCDIRECTION\(\(([-\d.E]+),([-\d.E]+),([-\d.E]+)\)\)/g)].map((d) => d.slice(1).map(Number));
  assert.ok(dirs.some((d) => Math.abs(d[0] - 0.866) < 0.01 && Math.abs(d[2] + 0.5) < 0.01), JSON.stringify(dirs));
});
