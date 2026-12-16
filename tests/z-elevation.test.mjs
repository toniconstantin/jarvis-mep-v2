// P45: absolute Z of the duct network (m from the building ±0.00) – rule, formats, checks, app wiring, IFC.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { assignLayers, plenumOf, insulMm, HANGER_M, planCrossings } from "../public/routing/layers.js";
import { voidCentre, zFromDz, dzFromZ, segElevation, storeyElevations, fmtLevel, elevationFindings, elevationSummary } from "../public/routing/elevation.js";
import { buildIfc } from "../public/ifc/ifcExport.js";

const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const FIXTURE = JSON.parse(read("tests/fixtures/KIT-AC20-variant-C-routed-p41.json"));
const P = loadAppPhysics();
const GEO = Object.fromEntries(FIXTURE.buildingGeo.storeys.map((s) => [s.id, s.block]));

test("void centre, dz ↔ z round trip, segment UK/OK (incl. insulation and height above floor)", () => {
  const lv = { OKFF: 3, UK_ceiling: 5.4, UK_slab: 5.7 };
  assert.equal(voidCentre(lv), 5.55);
  assert.equal(voidCentre({ OKFF: 0, UK_slab: 2.7, ceiling_void: 0.5 }), 2.45);
  assert.equal(voidCentre({}), null);
  assert.equal(zFromDz(lv, 0.075), 5.625);
  assert.equal(dzFromZ(lv, 5.625), 0.075);
  assert.equal(zFromDz(lv, undefined), 5.55, "old projects without dz = void centre");
  const e = segElevation(lv, 0.075, 0.3, 0.025);
  assert.deepEqual(e, { z: 5.625, uk: 5.475, ok: 5.775, ukIns: 5.45, okIns: 5.8, ukRel: 2.475 });
  // the 3D view draws a duct at OKFF + (UK_ceiling − OKFF) + void/2 + dz (Xt() + dz in the storey group at OKFF)
  const drawn = lv.OKFF + (lv.UK_ceiling - lv.OKFF) + (lv.UK_slab - lv.UK_ceiling) / 2 + 0.075;
  assert.ok(Math.abs(drawn - e.z) < 1e-9);
});

test("fmtLevel: decimal comma, signed, ±0,00", () => {
  assert.equal(fmtLevel(2.95), "+2,95 m");
  assert.equal(fmtLevel(-0.4), "−0,40 m");
  assert.equal(fmtLevel(0), "±0,00 m");
  assert.equal(fmtLevel(-0.001), "±0,00 m");
  assert.equal(fmtLevel(11.25, false), "+11,25");
  assert.equal(fmtLevel(null), "—");
});

test("storeyElevations: node z = main run, zMin/zMax span a dip, riser keeps its own z", () => {
  const raw = {
    nodes: { a: { x: 0, y: 0, kind: "joint" }, b: { x: 4, y: 0, kind: "joint" }, c: { x: 4, y: 3, kind: "terminal" }, r: { x: -1, y: 0, kind: "riser", z: 2.55 } },
    segs: { s1: { a: "a", b: "b" }, s2: { a: "b", b: "c" }, s0: { a: "r", b: "a" } },
  };
  const solved = { segs: { s1: { dz: 0.05, w: 0.5, h: 0.3, sys: "SUP" }, s2: { dz: -0.1, w: 0.2, h: 0.2, sys: "SUP" }, s0: { dz: 0.05, w: 0.5, h: 0.3, sys: "SUP" } } };
  const lv = { OKFF: 0, UK_ceiling: 2.4, UK_slab: 2.7 };
  const el = storeyElevations(raw, solved, lv, () => 0);
  assert.equal(el.segs.s1.z, 2.6);
  assert.equal(el.segs.s1.uk, 2.45);
  assert.equal(el.nodes.b.z, 2.6, "joint takes the axis of the larger duct");
  assert.equal(el.nodes.b.zMin, 2.45);
  assert.equal(el.nodes.b.zMax, 2.6);
  assert.equal(el.nodes.r.z, 2.55);
  assert.ok(el.nodes.r.own);
  const sum = elevationSummary(el);
  assert.equal(sum.pieces, 3);
  assert.equal(sum.dipped, 1);
});

test("elevationFindings: ELEV-VOID below the ceiling / into the slab, skip and plant rooms honoured", () => {
  const el = { segs: {
    ok: { z: 2.5, uk: 2.4, ok: 2.6, ukIns: 2.4, okIns: 2.6 },
    low: { z: 2.3, uk: 2.2, ok: 2.4, ukIns: 2.18, okIns: 2.42 },
    high: { z: 2.65, uk: 2.55, ok: 2.75, ukIns: 2.55, okIns: 2.75 },
    known: { z: 2.0, uk: 1.9, ok: 2.1, ukIns: 1.9, okIns: 2.1 },
    plant: { z: 2.0, uk: 1.9, ok: 2.1, ukIns: 1.9, okIns: 2.1 },
  } };
  const f = elevationFindings(el, { UK_ceiling: 2.3, UK_slab: 2.7 }, { skip: new Set(["known"]), excludeOf: (id) => (id === "plant" ? "Technik" : null) });
  assert.equal(f.length, 1);
  assert.equal(f[0].rule, "ELEV-VOID");
  assert.deepEqual(f[0].items.map((i) => i.id).sort(), ["high", "low"]);
  assert.equal(elevationFindings({ segs: { ok: el.segs.ok } }, { UK_ceiling: 2.3, UK_slab: 2.7 }).length, 0);
});

test("KIT AC20 (p41): absolute Z follows the top-of-void rule – top under the slab − hanger, dips only at crossings, never at the same height", () => {
  let n = 0, dips = 0;
  for (const st of Object.keys(FIXTURE.storeys)) {
    const net = FIXTURE.storeys[st], lv = GEO[st].levels;
    if (!lv || !Object.keys(net.segs || {}).length) continue;
    const U = P.Ml({ settings: FIXTURE.settings, nodes: net.nodes, segs: net.segs }, GEO[st].rooms || []);
    const sysOf = (id) => U.segs[id] && U.segs[id].sys;
    const plen = plenumOf({ UK_ceiling: lv.UK_slab - 0.75, UK_slab: lv.UK_slab });   // an accepted 750 mm void
    const shift = ((lv.UK_slab - 0.75 + lv.UK_slab) - (lv.UK_ceiling + lv.UK_slab)) / 2;
    const res = assignLayers(net, sysOf, (id) => U.segs[id], plen);
    for (const id in res.dz) if (U.segs[id]) U.segs[id].dz = res.dz[id] + shift;      // as jmLayers stores it (model void centre)
    const insM = (id) => insulMm(net.segs[id] && net.segs[id].insul, sysOf(id)) / 1000;
    const el = storeyElevations(net, U, lv, insM);
    const dipped = new Set(res.dips.map((d) => d.id));
    for (const id in el.segs) {
      const s = sysOf(id);
      if (s !== "SUP" && s !== "ETA") continue;
      n++;
      if (!dipped.has(id)) assert.ok(Math.abs(el.segs[id].okIns - (lv.UK_slab - HANGER_M)) < 1.5e-3, st + " " + id + " top " + el.segs[id].okIns + " not under the slab");
      assert.ok(el.segs[id].okIns <= lv.UK_slab - HANGER_M + 1.5e-3, st + " " + id + " into the hanger zone");
    }
    for (const c of planCrossings(net.nodes, net.segs, sysOf)) {
      const a = el.segs[c.sup], b = el.segs[c.eta];
      assert.ok(a.ukIns >= b.okIns - 1e-3 || b.ukIns >= a.okIns - 1e-3, st + " crossing " + c.sup + "×" + c.eta + " overlaps in Z");
    }
    dips += res.dips.length;
  }
  assert.ok(n > 300, "pieces checked " + n);
  assert.ok(dips > 0);
});

test("app wiring: jmLayers stores Z, properties row, plan labels module, IFC uses the stored Z", () => {
  const s15 = read("public/js/15-app-routing-fns.js"), s11 = read("public/js/11-app-terminals-ahu-fns.js"), html = read("public/jarvis.html"), ie = read("public/ifc-export.js"), boot = read("public/routing/boot.js");
  assert.match(s15, /res\.shift=sh;try\{jmElev\(st,U,raw,res\)\}/);
  assert.match(s15, /function jmElev\(st,U,raw,res\)\{.*s\.z=z\.z;s\.zUK=z\.uk;s\.zOK=z\.ok/);
  assert.match(s11, /\{k:"elev",label:"Elevation \(abs\.\)",kind:"ro",get:r=>typeof jmElevText/);
  assert.match(html, /elevation-ui\.js\?v=\d+/);
  assert.match(boot, /storeyElevations/);
  assert.match(ie, /var z = isFinite\(\+s\.z\) && s\.z != null \? \+s\.z : zc\(st\) \+ \(\+s\.dz \|\| 0\);/);
});

test("IFC: horizontal duct carries Jarvis_Elevation (axis/UK/OK, m from ±0.00) matching its placement", () => {
  const seg = { id: "S1", st: "1.OG", name: "ZUL S1", sys: "SUP", Q: 1800, v: 4, R: 0.8, shape: "rect", w: 0.45, h: 0.3, Lfull: 4, p1: [0, 0, 5.625], p2: [4, 0, 5.625], kIn: "1.OG:A", kOut: "1.OG:B",
    elev: { axis: 5.625, uk: 5.475, ok: 5.775, ukIns: 5.45, ukRel: 2.475 } };
  const m = { projectName: "t", buildingName: "t", guidSeed: "t", originOffset: [0, 0], fileName: "t.ifc", timestamp: "2026-12-16T09:00:00",
    storeys: [{ id: "EG", name: "EG", elev: 0 }, { id: "1.OG", name: "1.OG", elev: 3 }], segments: [seg], fittings: [], terminals: [], ahus: [], inline: [], ahuOfKey: {} };
  const { text } = buildIfc(m);
  assert.match(text, /'Jarvis_Elevation'/);
  assert.match(text, /'BottomElevation',\$,IFCLENGTHMEASURE\(5\.475\)/);
  assert.match(text, /'AxisElevation',\$,IFCLENGTHMEASURE\(5\.625\)/);
  assert.match(text, /'BottomElevationAboveFloor',\$,IFCLENGTHMEASURE\(2\.475\)/);
  // placement: storey at 3.0 + relative 2.625 = 5.625
  assert.match(text, /IFCCARTESIANPOINT\(\(0\.,0\.,2\.625\)\)|IFCCARTESIANPOINT\(\(0,0,2\.625\)\)/);
  assert.ok(!/NaN|undefined/.test(text));
});
