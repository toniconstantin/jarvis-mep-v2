// In-app IFC import: pure mapping (ifcMap.js) + the web-ifc pipeline under Node on a tiny IFC fixture.
// When the KIT AC20 IFC is on the machine (IFC_KIT=path, or /workspace/jarvis-buildings/...), the in-app
// result is compared with the offline converter's fixture (public/examples/AC20-Institute-jarvis-building.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mapIfcToBuilding, storeyIdFromName, storeyIdsByElevation, dinNeeds, fixName, storeyIdOk } from "../public/ifc/ifcMap.js";
import { extractIfc } from "../public/ifc/ifcExtract.js";
import { ringArea, simplifyRing, minRotatedRect } from "../public/ifc/geom2d.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---------- synthetic extract (no web-ifc) ----------
function boxTris(x, y, w, d) {
  // two triangles (top face) are enough: the mapper unions projected triangles
  return [x, y, x + w, y, x + w, y + d, x, y, x + w, y + d, x, y + d];
}
let nid = 1;
function el(kind, extra) { return Object.assign({ id: nid++, kind, guid: "G" + nid, name: "", longName: "", predefinedType: "", overallWidth: null, psets: {}, zmin: 0, zmax: 2.7 }, extra); }
function storey(name, elevation, offX = 0) {
  return {
    guid: "S" + name, name, elevation, elements: [
      el("space", { name: "001", longName: "Buero Meier", tris: boxTris(1000 + offX, 2000, 6, 4), psets: { BaseQuantities: { Height: 2.7, NetFloorArea: 23.5 } } }),
      el("space", { name: "002", longName: "Flur", tris: boxTris(1000 + offX, 2004, 8, 2) }),
      el("space", { name: "003", psets: { ArchiCADProperties: { Raumname: "WC Herren", Raumnummer: "003", Raumkategorie: "Sanitär" } }, tris: boxTris(1006 + offX, 2000, 2, 4) }),
      el("wall", { tris: boxTris(999.7 + offX, 1999.7, 8.6, 0.3), psets: { BaseQuantities: { Width: 0.3 } } }),
      el("wall", { tris: boxTris(1000 + offX, 2003.95, 6, 0.1), psets: { BaseQuantities: { Width: 0.1 } } }),
      el("door", { name: "Tür-1", overallWidth: 1.0, tris: boxTris(1002 + offX, 2003.93, 1, 0.14) }),
      el("slab", { predefinedType: "FLOOR", tris: boxTris(999.7 + offX, 1999.7, 8.6, 6.6) }),
    ],
  };
}
const EX = { schema: "IFC4", fileName: "syn.ifc", buildingName: "Testgebaeude", projectName: "P", unit: { scale: 1, note: "metre" }, storeys: [storey("1. Obergeschoss", 3), storey("Erdgeschoss", 0)] };

test("ifcMap: storeys, rooms, names and levels follow ifc2jarvis.py", () => {
  const { building, report } = mapIfcToBuilding(EX, { sha256: "ab".repeat(32) });
  assert.ok(building);
  assert.equal(building.schema, "jarvis-building/1");
  assert.deepEqual(building.storeys.map((s) => s.id), ["EG", "1.OG"], "sorted by elevation, ids from names");
  assert.equal(building.name, "Testgebäude");
  const eg = building.storeys[0];
  assert.equal(eg.table.OKFF, 0);
  assert.equal(eg.table.UK_slab, 2.7);
  assert.equal(eg.table.UK_ceiling, 2.4);
  assert.deepEqual(eg.table.assumed, ["UK_ceiling"]);
  assert.ok(eg.table.OKFF < eg.table.UK_ceiling && eg.table.UK_ceiling < eg.table.UK_slab);
  const rooms = eg.block.rooms;
  assert.deepEqual(rooms.map((r) => [r.id, r.no, r.name, r.din, r.needs, r.area]), [
    ["R0", "001", "Büro Meier", "NUF2", "supply", 24],
    ["R1", "002", "Flur", "VF9", "none", 16],
    ["R2", "003", "WC Herren", "NUF7", "extract", 8],
  ]);
  assert.equal(rooms[2]._ifc.category, "Sanitär");
  assert.equal(rooms[0]._ifc.netArea, 23.5);
  for (const r of rooms) assert.ok(ringArea(r.pts) < 0, "rooms are clockwise like the converter output");
  // building moved near the origin: centroid of all spaces, rounded to 0.1 m
  assert.deepEqual(building.origin_offset, [1004, 2003]);
  assert.equal(eg.block.origin_offset[0], 1004);
  assert.ok(Math.abs(rooms[0].c[0] - -1) < 1e-9 && Math.abs(rooms[0].c[1] - -1) < 1e-9);
  // door between Büro and Flur, cut out of the thin wall
  assert.equal(eg.block.doors.length, 1);
  const d = eg.block.doors[0];
  assert.deepEqual(d.rooms.slice().sort(), ["001", "002"]);
  assert.equal(d.ext, false);
  assert.equal(d.w, 1);
  assert.equal(d.ang, 0);
  const thin = eg.block.walls.filter((w) => w[4] === 1);
  assert.ok(thin.length >= 2, "thin wall is split by the door opening");
  assert.ok(eg.block.walls.some((w) => w[4] === 0), "thick wall kind 0");
  assert.equal(eg.block.outline.length, 1);
  assert.equal(report.stats.rooms, 6);
  assert.equal(report.stats.area, 96);
  assert.equal(building.source.sha256, "ab".repeat(32));
  assert.ok(report.findings.some((f) => f.code === "IFC-CEILING-ASSUMED"));
});

test("ifcMap: unmappable storey names fall back to elevation order; ceilings from IfcCovering", () => {
  const ex = structuredClone(EX);
  ex.storeys[0].name = "Level 1"; ex.storeys[1].name = "Level 0";
  ex.storeys[1].elements.push(el("covering", { predefinedType: "CEILING", zmin: 2.6, zmax: 2.62, tris: boxTris(1000, 2000, 8, 6) }));
  const { building, report } = mapIfcToBuilding(ex);
  assert.deepEqual(building.storeys.map((s) => s.id), ["EG", "1.OG"]);
  assert.ok(report.findings.some((f) => f.code === "IFC-STOREY-ID"));
  assert.equal(building.storeys[0].table.UK_ceiling, 2.6);
  assert.deepEqual(building.storeys[0].table.assumed, []);
});

test("ifcMap: no IfcSpace → error finding; fallback zones on request", () => {
  const ex = structuredClone(EX);
  for (const s of ex.storeys) s.elements = s.elements.filter((e) => e.kind !== "space");
  const a = mapIfcToBuilding(ex);
  assert.equal(a.building, null);
  assert.equal(a.report.noSpaces, true);
  assert.ok(a.report.findings.some((f) => f.code === "IFC-NO-SPACE" && f.sev === "error"));
  const b = mapIfcToBuilding(ex, { fallbackZones: true });
  assert.ok(b.building);
  assert.equal(b.building.storeys.length, 2);
  const z = b.building.storeys[0].block.rooms;
  assert.equal(z.length, 1);
  assert.match(z[0].name, /no IfcSpace/);
  assert.ok(Math.abs(z[0].area - 56.76) < 0.01);
  assert.ok(b.report.findings.some((f) => f.code === "IFC-ZONES"));
});

test("ifcMap helpers", () => {
  assert.equal(storeyIdFromName("Keller"), "1.UG");
  assert.equal(storeyIdFromName("2. Untergeschoss"), "2.UG");
  assert.equal(storeyIdFromName("Erdgeschoss"), "EG");
  assert.equal(storeyIdFromName("1. Obergeschoss"), "1.OG");
  assert.equal(storeyIdFromName("Dachgeschoss"), "DA");
  assert.equal(storeyIdFromName("KG"), "1.UG");
  assert.deepEqual(storeyIdsByElevation([-3, 0, 3, 6]), ["1.UG", "EG", "1.OG", "2.OG"]);
  assert.ok(storeyIdOk("12.OG") && !storeyIdOk("0.OG"));
  assert.deepEqual(dinNeeds("Treppenhaus"), ["VF9", "none"]);
  assert.deepEqual(dinNeeds("Technikraum"), ["TF8", "none"]);
  assert.deepEqual(dinNeeds("Seminarraum"), ["NUF5", "supply"]);
  assert.deepEqual(dinNeeds("Dachboden"), ["NUF7", "none"]);
  assert.deepEqual(dinNeeds("Labor 2"), ["NUF3", "supply"]);
  assert.equal(fixName(" Waescheraum "), "Wäscheraum");
  assert.equal(simplifyRing([[0, 0], [1, 0.004], [2, 0], [2, 2], [0, 2]], 0.01).length, 4);
  const rr = minRotatedRect([[0, 0], [2, 0], [2, 1], [0, 1]]);
  assert.equal(rr.length, 4);
});

// ---------- web-ifc under Node ----------
async function loadWebIfc() {
  const W = await import("web-ifc");
  const api = new W.IfcAPI();
  await api.Init();
  return { W, api };
}
function convert(api, W, file) {
  const data = readFileSync(file);
  const m = api.OpenModel(new Uint8Array(data));
  try {
    const ex = extractIfc(api, W, m, { fileName: path.basename(file) });
    const sha = createHash("sha256").update(data).digest("hex");
    return { ex, ...mapIfcToBuilding(ex, { sha256: sha }) };
  } finally { api.CloseModel(m); }
}

test("web-ifc pipeline: mini office IFC4 (millimetres) → 2 storeys, 6 rooms", async () => {
  const { W, api } = await loadWebIfc();
  const { ex, building, report } = convert(api, W, path.join(ROOT, "tests/fixtures/ifc/mini-office.ifc"));
  assert.equal(ex.unit.scale, 0.001);
  assert.deepEqual(building.storeys.map((s) => s.id), ["EG", "1.OG"]);
  assert.deepEqual(building.storeys.map((s) => s.table.OKFF), [0, 3]);
  assert.equal(report.stats.rooms, 6);
  assert.equal(report.stats.area, 96);
  const eg = building.storeys[0].block;
  assert.deepEqual(eg.rooms.map((r) => [r.no, r.name, r.area, r.needs]), [["001", "Büro 0", 24, "supply"], ["002", "Flur", 16, "none"], ["003", "WC Damen", 8, "extract"]]);
  assert.equal(eg.rooms[0]._ifc.netArea, 24, "Qto areas converted mm² → m²");
  assert.match(building.storeys[0].table.note, /room height 2\.7 m/);
  assert.equal(eg.doors.length, 1);
  assert.deepEqual(eg.doors[0].rooms.slice().sort(), ["001", "002"]);
  assert.equal(eg.doors[0].w, 1);
  assert.ok(eg.walls.length >= 12);
  assert.ok(report.findings.some((f) => f.code === "IFC-UNITS"));
});

const KIT = process.env.IFC_KIT || "/workspace/jarvis-buildings/AC20-Institute-Var-2.ifc";
test("web-ifc pipeline: KIT AC20 IFC matches the offline converter fixture", { skip: existsSync(KIT) ? false : "KIT AC20 IFC not on this machine (set IFC_KIT)" }, async () => {
  const { W, api } = await loadWebIfc();
  const { building } = convert(api, W, KIT);
  const ref = JSON.parse(readFileSync(path.join(ROOT, "public/examples/AC20-Institute-jarvis-building.json"), "utf8"));
  assert.equal(building.source.sha256, ref.source.sha256);
  assert.deepEqual(building.origin_offset, ref.origin_offset);
  assert.deepEqual(building.storeys.map((s) => s.id), ref.storeys.map((s) => s.id));
  for (const s of ref.storeys) {
    const b = building.storeys.find((x) => x.id === s.id);
    assert.deepEqual(b.table, s.table, s.id + " levels");
    const pick = (r) => JSON.stringify([r._ifc.guid, r.id, r.no, r.name, r.din, r.needs, r.area, r.c, r.pts.map((p) => p.join(",")).sort().join(";")]); // JSON: -0 == 0
    assert.deepEqual(b.block.rooms.map(pick), s.block.rooms.map(pick), s.id + " rooms");
    // door order (and so D1..Dn) follows ifcopenshell's set order in the offline converter; compare by GUID
    const dk = (d) => JSON.stringify([d.guid, d.x, d.y, d.w, d.ang, d.ext, d.rooms.slice().sort().join(",")]);
    assert.deepEqual(b.block.doors.map(dk).sort(), s.block.doors.map(dk).sort(), s.id + " doors");
    const len = (ws) => ws.reduce((a, w) => a + Math.hypot(w[2] - w[0], w[3] - w[1]), 0);
    assert.ok(Math.abs(len(b.block.walls) - len(s.block.walls)) / len(s.block.walls) < 0.01, s.id + " wall length within 1 %");
  }
});
