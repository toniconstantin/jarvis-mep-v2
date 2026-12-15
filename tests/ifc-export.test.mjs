// IFC4 export writer: structure, ids, ports, systems, storey placement (pure, no app / no web-ifc).
import test from "node:test";
import assert from "node:assert/strict";
import { buildIfc, guidOf, stepStr } from "../public/ifc/ifcExport.js";

function model() {
  const seg = (id, st, sys, a, b, shape, w, h, kIn, kOut) => ({ id, st, name: sys + " " + id, sys, Q: 1800, v: 4.2, R: 0.8, shape, w, h, Lfull: Math.hypot(b[0] - a[0], b[1] - a[1]), p1: a, p2: b, kIn, kOut });
  return {
    projectName: "Büro 'Test'", buildingName: "Büro", guidSeed: "t", originOffset: [21, 8], fileName: "t.ifc", timestamp: "2026-12-15T12:00:00",
    storeys: [{ id: "EG", name: "Erdgeschoss", elev: 0, sourceGuid: "0jrZ4kmNLEyeIrSAFW8xw8" }, { id: "1.OG", name: "1. OG", elev: 3 }],
    segments: [
      seg("S1", "EG", "SUP", [0, 0, 2.5], [4, 0, 2.5], "rect", 0.45, 0.3, "EG:A", "EG:B"),
      seg("S2", "EG", "SUP", [4.5, 0, 2.5], [4.5, 3, 2.5], "round", 0.2, 0.2, "EG:B", "EG:T1"),
      seg("S3", "EG", "ETA", [0, 1, 2.7], [4, 1, 2.7], "rect", 0.3, 0.25, "EG:T2", "EG:A2"),
      { id: "R1:EG>1.OG", st: "EG", name: "ZUL riser", sys: "SUP", Q: 3000, v: 4.5, R: 0.5, shape: "rect", w: 0.6, h: 0.4, Lfull: 3, p1: [0, 0, 5.5], p2: [0, 0, 2.5], kIn: "1.OG:A", kOut: "EG:A" },
    ],
    fittings: [{ key: "EG:B", id: "B", name: "BEND B", st: "EG", sys: "SUP", type: "BEND", p: [4.25, 0, 2.5], w: 0.45, shape: "rect", height: 0.3, Q: 1800 }],
    terminals: [{ key: "EG:T1", id: "T1", st: "EG", sys: "SUP", name: "Supply diffuser 101", descr: "ceiling-square", p: [4.5, 3], zDuct: 2.5, zCeil: 2.4, neck: 0.2, plate: 0.6, round: false, Q: 84, room: "101", product: "DQJ", manufacturer: "SCHAKO" },
      { key: "EG:T2", id: "T2", st: "EG", sys: "ETA", name: "Extract grille 101", p: [0, 1], zDuct: 2.7, zCeil: 2.4, neck: 0.2, plate: 0.3, round: true, Q: 84, room: "101" }],
    ahus: [{ id: "AHU-1", name: "RLT 1", st: "EG", p: [10, 10], zFloor: 0, dims: [4, 2, 1.3], qSup: 1800, qEta: 1800, fans: [{ sys: "SUP", Q: 1800, dp: 800, P: 1500, sfp: 1500 }, { sys: "ETA", Q: 1800, dp: 400, P: 700, sfp: 700 }] }],
    inline: [{ id: "vav:S1", st: "EG", kind: "vav", name: "VAV 101", sys: "SUP", p: [2, 0, 2.5], dir: [1, 0], len: 0.3, shape: "rect", w: 0.45, h: 0.3, Q: 84, dp: 6.4 },
      { id: "bsk:R1", st: "EG", kind: "damper", name: "Fire damper", sys: "SUP", p: [0, 0, 2.5], dir: [1, 0], len: 0.25, shape: "rect", w: 0.45, h: 0.3, Q: 84 }],
    ahuOfKey: { "EG:A2": "AHU-1" },
  };
}

test("guid: 22 chars of the IFC alphabet, deterministic, distinct", () => {
  const a = guidOf("x"), b = guidOf("y");
  assert.match(a, /^[0-3][0-9A-Za-z_$]{21}$/);
  assert.equal(a, guidOf("x"));
  assert.notEqual(a, b);
  const set = new Set(Array.from({ length: 5000 }, (_, i) => guidOf("k" + i)));
  assert.equal(set.size, 5000);
});

test("STEP strings: quotes doubled, non-ASCII as \\X2\\", () => {
  assert.equal(stepStr("a'b"), "'a''b'");
  assert.equal(stepStr("Bür"), "'B\\X2\\00FC\\X0\\r'");
  assert.equal(stepStr("Ø"), "'\\X2\\00D8\\X0\\'");
});

test("structure: IFC4 header, every #ref defined once, no NaN", () => {
  const { text } = buildIfc(model());
  assert.match(text, /FILE_SCHEMA\(\('IFC4'\)\)/);
  assert.ok(!/NaN|undefined|Infinity/.test(text));
  const defs = [...text.matchAll(/^#(\d+)=/gm)].map((m) => +m[1]);
  assert.equal(new Set(defs).size, defs.length);
  const set = new Set(defs);
  for (const m of text.matchAll(/#(\d+)/g)) assert.ok(set.has(+m[1]), "dangling #" + m[1]);
});

test("counts, classes and predefined types", () => {
  const { text, stats } = buildIfc(model());
  const c = stats.classes;
  assert.equal(c.IFCDUCTSEGMENT, 4);
  assert.equal(c.IFCDUCTFITTING, 1);
  assert.equal(c.IFCAIRTERMINAL, 2);
  assert.equal(c.IFCUNITARYEQUIPMENT, 1);
  assert.equal(c.IFCFAN, 2);
  assert.equal(c.IFCAIRTERMINALBOX, 1);
  assert.equal(c.IFCDAMPER, 1);
  assert.equal(c.IFCDISTRIBUTIONSYSTEM, 2);
  assert.equal(c.IFCBUILDINGSTOREY, 2);
  assert.match(text, /IFCDUCTFITTING\([^;]*\.BEND\.\);/);
  assert.match(text, /IFCAIRTERMINAL\([^;]*\.DIFFUSER\.\);/);
  assert.match(text, /IFCAIRTERMINAL\([^;]*\.GRILLE\.\);/);
  assert.match(text, /IFCDISTRIBUTIONSYSTEM\([^;]*'ZUL'[^;]*\.VENTILATION\.\);/);
  assert.match(text, /IFCDISTRIBUTIONSYSTEM\([^;]*'ABL'[^;]*\.EXHAUST\.\);/);
});

test("profiles: round -> circle, rect -> rectangle with height as local X on horizontal ducts", () => {
  const { text } = buildIfc(model());
  assert.match(text, /IFCCIRCLEPROFILEDEF\(\.AREA\.,\$,#\d+,0\.1\)/);            // Ø200
  assert.match(text, /IFCRECTANGLEPROFILEDEF\(\.AREA\.,\$,#\d+,0\.3,0\.45\)/);   // horizontal 450x300: X=h, Y=w
  assert.match(text, /IFCRECTANGLEPROFILEDEF\(\.AREA\.,\$,#\d+,0\.6,0\.4\)/);    // vertical riser: X=w, Y=h
});

test("ports: each duct has in/out ports, joins are connected, terminal and AHU ports exist", () => {
  const { stats, text } = buildIfc(model());
  assert.equal(stats.ports > 8, true);
  const conns = [...text.matchAll(/IFCRELCONNECTSPORTS/g)].length;
  assert.equal(conns, stats.connections);
  // S1.out -> bend (1); bend -> S2.in (2); S2.out -> terminal T1; S3.in -> T2; S3.out -> AHU; riser.out -> S1.in (straight)
  assert.equal(stats.connections, 6);
  assert.match(text, /\.SINK\.,\.DUCT\./);
  assert.match(text, /\.SOURCE\.,\.DUCT\./);
});

test("storeys: elevations, containment, building placed at the origin offset", () => {
  const { text, stats } = buildIfc(model());
  assert.match(text, /IFCBUILDINGSTOREY\([^;]*\.ELEMENT\.,0\.\);/);
  assert.match(text, /IFCBUILDINGSTOREY\([^;]*\.ELEMENT\.,3\.\);/);
  assert.match(text, /IFCCARTESIANPOINT\(\(21\.,8\.,0\.\)\)/);
  assert.equal(stats.storeys.EG.elements, stats.classes.IFCDUCTSEGMENT + stats.classes.IFCDUCTFITTING + stats.classes.IFCAIRTERMINAL + 1 + 2 + 1 + 1 + 0 - 0);
  assert.equal(stats.storeys["1.OG"].elements, 0);
  // element Z is relative to its storey: duct at 2.5 abs on EG (elev 0) -> 2.5
  assert.match(text, /IFCCARTESIANPOINT\(\(0\.,0\.,2\.5\)\)/);
  assert.match(text, /0jrZ4kmNLEyeIrSAFW8xw8/);   // source storey GlobalId kept in Jarvis_Storey
});

test("systems and property sets: flow in m3/s and m3/h, velocity", () => {
  const { text, stats } = buildIfc(model());
  assert.equal(stats.systems.SUP.terminals, 1);
  assert.equal(stats.systems.ETA.terminals, 1);
  assert.equal(stats.systems.SUP.terminalFlowM3h, 84);
  assert.match(text, /IFCPROPERTYSINGLEVALUE\('FlowRate',\$,IFCVOLUMETRICFLOWRATEMEASURE\(0\.5\),\$\)/);   // 1800 m3/h
  assert.match(text, /IFCPROPERTYSINGLEVALUE\('FlowRate_m3h',\$,IFCREAL\(1800\.\),\$\)/);
  assert.match(text, /IFCPROPERTYSINGLEVALUE\('Velocity',\$,IFCLINEARVELOCITYMEASURE\(4\.2\),\$\)/);
  assert.match(text, /IFCPROPERTYSET\([^;]*'Jarvis_Ventilation'/);
  assert.match(text, /IFCRELASSIGNSTOGROUP/);
  assert.match(text, /Qto_DuctSegmentBaseQuantities/);
});

test("deterministic: same model, same file", () => {
  assert.equal(buildIfc(model()).text, buildIfc(model()).text);
});
