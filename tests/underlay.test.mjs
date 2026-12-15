import test from "node:test";
import assert from "node:assert/strict";
import * as U from "../public/underlay/core.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, a + " vs " + b);
const nearP = (a, b, eps = 1e-6) => { near(a[0], b[0], eps); near(a[1], b[1], eps); };

test("transform: src → world → src round trip", () => {
  const t = U.makeTransform({ s: 0.02, rot: 33, ox: 12, oy: -4 });
  for (const p of [[0, 0], [100, 50], [-7, 1234]]) nearP(U.worldToSrc(t, U.srcToWorld(t, p)), p, 1e-9);
});
test("transform: identity-ish defaults and invalid input", () => {
  const t = U.makeTransform({ s: -3, rot: NaN });
  assert.equal(t.s, 1); assert.equal(t.rot, 0);
  nearP(U.srcToWorld(t, [3, 4]), [3, 4]);
});
test("rotation is counter-clockwise (x axis → y axis at 90°)", () => {
  nearP(U.srcToWorld(U.makeTransform({ rot: 90 }), [1, 0]), [0, 1]);
});

test("scaleFromPoints: two clicked points a real distance apart set the scale", () => {
  // underlay shown at 0.01 m/px; user clicks two points 800 px apart (= 8 m by the current scale) that are really 12 m apart
  const t0 = U.makeTransform({ s: 0.01, ox: 5, oy: 5 });
  const a = U.srcToWorld(t0, [100, 100]), b = U.srcToWorld(t0, [900, 100]);
  near(U.dist(a, b), 8);
  const t1 = U.scaleFromPoints(t0, a, b, 12);
  near(t1.s, 0.015, 1e-12);
  // the pivot (first click) stays put and the clicked pair is now 12 m apart
  nearP(U.srcToWorld(t1, [100, 100]), a, 1e-9);
  near(U.dist(U.srcToWorld(t1, [100, 100]), U.srcToWorld(t1, [900, 100])), 12, 1e-9);
});
test("scaleFromPoints: degenerate input returns null", () => {
  const t = U.makeTransform({});
  assert.equal(U.scaleFromPoints(t, [1, 1], [1, 1], 5), null);
  assert.equal(U.scaleFromPoints(t, [0, 0], [1, 0], 0), null);
  assert.equal(U.scaleFromPoints(t, [0, 0], [1, 0], -2), null);
});

test("alignPoint: a feature on the underlay lands on the model point", () => {
  const t0 = U.makeTransform({ s: 0.02, rot: 10, ox: 1, oy: 2 });
  const feature = U.srcToWorld(t0, [321, 123]);
  const target = [40.5, 17.25];
  const t1 = U.alignPoint(t0, feature, target);
  nearP(U.srcToWorld(t1, [321, 123]), target, 1e-9);
  near(t1.s, t0.s); near(t1.rot, t0.rot);
});

test("rotateAbout keeps the pivot fixed", () => {
  const t0 = U.makeTransform({ s: 0.5, ox: 3, oy: 4 });
  const piv = U.srcToWorld(t0, [10, 20]);
  const t1 = U.rotateAbout(t0, piv, 90);
  nearP(U.srcToWorld(t1, [10, 20]), piv, 1e-9);
  near(t1.rot, 90);
  const t2 = U.rotateAbout(t1, piv, -180);
  near(t2.rot, 270);
});

test("fitTwoPoints: scale, rotation and move from two point pairs", () => {
  const t0 = U.makeTransform({ s: 0.01, rot: 0, ox: 0, oy: 0 });
  const a1 = U.srcToWorld(t0, [0, 0]), a2 = U.srcToWorld(t0, [1000, 0]); // 10 m long, along x
  const b1 = [20, 30], b2 = [20, 30 + 12]; // really 12 m, along y
  const t1 = U.fitTwoPoints(t0, a1, a2, b1, b2);
  nearP(U.srcToWorld(t1, [0, 0]), b1, 1e-9);
  nearP(U.srcToWorld(t1, [1000, 0]), b2, 1e-9);
  near(t1.s, 0.012, 1e-12); near(t1.rot, 90, 1e-9);
  assert.equal(U.fitTwoPoints(t0, a1, a1, b1, b2), null);
});

test("parseLength reads units, decimal comma and thousands separators", () => {
  near(U.parseLength("12.5"), 12.5);
  near(U.parseLength("12,5 m"), 12.5);
  near(U.parseLength("3400 mm"), 3.4);
  near(U.parseLength("34cm"), 0.34);
  near(U.parseLength("1.234,5 cm"), 12.345);
  near(U.parseLength("1,234.5 mm"), 1.2345);
  near(U.parseLength("10ft"), 3.048);
  near(U.parseLength("7500", "mm"), 7.5);
  assert.equal(U.parseLength(""), null);
  assert.equal(U.parseLength("abc"), null);
  assert.equal(U.parseLength("-3"), null);
  assert.equal(U.parseLength("5 parsec"), null);
});

test("pdf sizing: A3 at 1:100 and the fitted raster", () => {
  // 1 pt = 0.3528 mm on paper = 35.28 mm real at 1:100
  near(U.pdfMetersPerPx(1, 100), 0.035278, 1e-5);
  const f = U.fitRaster(1190, 842, 2380);
  assert.equal(f.w, 2380); assert.equal(f.h, 1684); near(f.pxPerPt, 2);
  near(U.pdfMetersPerPx(f.pxPerPt, 100), 0.017639, 1e-5);
  assert.equal(U.pdfMetersPerPx(0, 100), null);
  assert.equal(U.shrinkStep(800, 600, 700), null);
  const s = U.shrinkStep(2000, 1000, 800); assert.equal(s.w, 1500);
});
test("dataUrlBytes", () => { assert.equal(U.dataUrlBytes("data:image/png;base64,QUJD"), 3); });

/* ---------- DXF ---------- */
const dxf = (...rows) => rows.join("\n") + "\n";
const HEAD = (units) => ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", String(units), "0", "ENDSEC"];
const ENT = (...rest) => ["0", "SECTION", "2", "ENTITIES", ...rest, "0", "ENDSEC", "0", "EOF"];

test("DXF: LINE + closed LWPOLYLINE + units", () => {
  const text = dxf(...HEAD(4), ...ENT(
    "0", "LINE", "8", "WALL", "10", "0", "20", "0", "11", "5000", "21", "0",
    "0", "LWPOLYLINE", "8", "WALL", "90", "4", "70", "1", "10", "0", "20", "0", "10", "4000", "20", "0", "10", "4000", "20", "3000", "10", "0", "20", "3000"));
  const r = U.parseDxf(text);
  assert.ok(r.ok);
  assert.equal(r.segments, 5); // 1 line + 4 polyline edges
  assert.deepEqual(r.bbox, [0, 0, 5000, 3000]);
  assert.equal(r.insunits, 4); near(r.unitFactor, 0.001);
  assert.equal(r.layers.WALL, 2);
  // a known 5000-unit line is 5 m once the unit factor is applied
  near(Math.hypot(r.lines[2] - r.lines[0], r.lines[3] - r.lines[1]) * r.unitFactor, 5);
});
test("DXF: ARC and CIRCLE are tessellated on the right radius", () => {
  const r = U.parseDxf(dxf(...ENT("0", "CIRCLE", "10", "10", "20", "20", "40", "5", "0", "ARC", "10", "0", "20", "0", "40", "2", "50", "0", "51", "90")));
  assert.ok(r.ok);
  for (let i = 0; i < r.lines.length; i += 4) {
    const cx = r.lines[i] < 8 && r.lines[i + 1] < 3 ? 0 : 10, cy = cx === 0 ? 0 : 20, rad = cx === 0 ? 2 : 5;
    near(Math.hypot(r.lines[i] - cx, r.lines[i + 1] - cy), rad, 1e-6);
  }
  // the quarter arc ends at (2,0) and (0,2)
  const arc = r.lines.slice(-4 * 15);
  assert.ok(Math.abs(arc[0] - 2) < 1e-6 || Math.abs(arc[arc.length - 2] - 0) < 1e-6);
});
test("DXF: LWPOLYLINE bulge makes a semicircle", () => {
  const r = U.parseDxf(dxf(...ENT("0", "LWPOLYLINE", "90", "2", "70", "0", "10", "0", "20", "0", "42", "1", "10", "2", "20", "0")));
  assert.ok(r.ok);
  // semicircle of diameter 2 → centre (1,0), radius 1, bulging to the right/downwards (positive bulge = counter-clockwise)
  for (let i = 0; i < r.lines.length; i += 4) near(Math.hypot(r.lines[i] - 1, r.lines[i + 1]), 1, 1e-6);
  assert.ok(r.lines.some((v, i) => i % 2 === 1 && v < -0.9) , "arc passes below the chord for a positive bulge");
});
test("DXF: INSERT applies base point, scale, rotation and translation", () => {
  const text = dxf("0", "SECTION", "2", "BLOCKS", "0", "BLOCK", "2", "UNIT", "10", "0", "20", "0", "0", "LINE", "10", "0", "20", "0", "11", "1", "21", "0", "0", "ENDBLK", "0", "ENDSEC",
    ...ENT("0", "INSERT", "2", "UNIT", "10", "10", "20", "20", "41", "3", "42", "3", "50", "90"));
  const r = U.parseDxf(text);
  assert.ok(r.ok);
  assert.equal(r.segments, 1);
  nearP([r.lines[0], r.lines[1]], [10, 20], 1e-9);
  nearP([r.lines[2], r.lines[3]], [10, 23], 1e-9); // length 3, rotated 90°
});
test("DXF: classic POLYLINE/VERTEX/SEQEND", () => {
  const r = U.parseDxf(dxf(...ENT("0", "POLYLINE", "70", "1", "0", "VERTEX", "10", "0", "20", "0", "0", "VERTEX", "10", "2", "20", "0", "0", "VERTEX", "10", "2", "20", "2", "0", "SEQEND")));
  assert.ok(r.ok); assert.equal(r.segments, 3); // closed flag → 3 edges for a triangle
});
test("DXF: errors are readable", () => {
  assert.equal(U.parseDxf("").ok, false);
  assert.match(U.parseDxf("AutoCAD Binary DXF\r\n\x1a\x00").error, /binary/i);
  assert.match(U.parseDxf(dxf(...ENT("0", "TEXT", "10", "0", "20", "0", "1", "hi"))).error, /no lines/i);
  assert.equal(U.parseDxf("hello\nworld").ok, false);
});
test("DXF: tolerates CRLF and ignores TEXT/HATCH", () => {
  const text = dxf(...ENT("0", "TEXT", "10", "0", "20", "0", "1", "x", "0", "LINE", "10", "0", "20", "0", "11", "1", "21", "1", "0", "HATCH", "10", "0", "20", "0")).replace(/\n/g, "\r\n");
  const r = U.parseDxf(text);
  assert.ok(r.ok); assert.equal(r.segments, 1); assert.ok(r.skipped >= 2);
});
test("guessDxfUnit: INSUNITS wins, big drawings are millimetres", () => {
  assert.deepEqual(U.guessDxfUnit({ unitFactor: 0.01, bbox: [0, 0, 5, 5] }), { f: 0.01, guessed: false });
  assert.deepEqual(U.guessDxfUnit({ unitFactor: null, bbox: [0, 0, 60000, 25000] }), { f: 0.001, guessed: true });
  assert.deepEqual(U.guessDxfUnit({ unitFactor: null, bbox: [0, 0, 60, 25] }), { f: 1, guessed: true });
});

test("decimateLines keeps the longest segments within the budget", () => {
  const lines = [];
  for (let i = 0; i < 1000; i++) lines.push(0, i, 1 + i * 0.01, i); // increasing length
  const d = U.decimateLines(lines, 8 * 1000);
  assert.ok(d.dropped > 0);
  assert.ok(U.linesBytes(d.lines) <= 8 * 1000);
  const minKept = Math.min(...d.lines.filter((_, i) => i % 4 === 2));
  assert.ok(minKept > 1.5, "short segments were dropped first");
  assert.equal(U.decimateLines(lines, 1e9).dropped, 0);
});

test("sanitizeMeta repairs and rejects", () => {
  assert.equal(U.sanitizeMeta(null), null);
  assert.equal(U.sanitizeMeta({ id: "x" }), null);
  const m = U.sanitizeMeta({ id: "u1", kind: "pdf", rect: [0, 0, 100, 50], opacity: 5, t: { s: 0.1 }, visible: false });
  assert.equal(m.opacity, 1); assert.equal(m.visible, false); assert.equal(m.locked, false); near(m.t.s, 0.1);
});
