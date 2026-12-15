/* Floor plan underlay — pure math and parsers (no DOM, tested in tests/underlay.test.mjs).

   Source space ("src"): the underlay's own units with y pointing UP.
     raster (PDF page / image): pixels, origin bottom-left of the picture
     DXF: drawing units
   World space: plan metres (x east, y north) — the same x/y the building data uses.
   Transform t = { s, rot, ox, oy }:  world = O + s · R(rot) · src     (rot in degrees, counter-clockwise)
   Everything here is deliberately rough: the underlay is a tracing aid, not a measuring tool. */

const D2R = Math.PI / 180;
const finite = (n) => typeof n === "number" && isFinite(n);

/* ---------- transform ---------- */
export function makeTransform(o) {
  o = o || {};
  return { s: finite(o.s) && o.s > 0 ? o.s : 1, rot: finite(o.rot) ? o.rot : 0, ox: finite(o.ox) ? o.ox : 0, oy: finite(o.oy) ? o.oy : 0 };
}
export function srcToWorld(t, p) {
  const c = Math.cos(t.rot * D2R) * t.s, s = Math.sin(t.rot * D2R) * t.s;
  return [t.ox + c * p[0] - s * p[1], t.oy + s * p[0] + c * p[1]];
}
export function worldToSrc(t, w) {
  const c = Math.cos(t.rot * D2R) / t.s, s = Math.sin(t.rot * D2R) / t.s;
  const dx = w[0] - t.ox, dy = w[1] - t.oy;
  return [c * dx + s * dy, -s * dx + c * dy];
}
export function dist(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
export function cornersWorld(t, rect) {
  return [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]].map((p) => srcToWorld(t, p));
}

/** Scale the whole underlay about a world pivot (the pivot stays where it is). */
export function scaleAbout(t, pivot, k) {
  return makeTransform({ s: t.s * k, rot: t.rot, ox: pivot[0] + k * (t.ox - pivot[0]), oy: pivot[1] + k * (t.oy - pivot[1]) });
}
/** Calibrate: the user clicked world points a and b on the underlay and says they are really `realMeters` apart. */
export function scaleFromPoints(t, a, b, realMeters) {
  const d = dist(a, b);
  if (!(d > 1e-9) || !(realMeters > 0)) return null;
  return scaleAbout(t, a, realMeters / d);
}
export function moveBy(t, dx, dy) { return makeTransform({ s: t.s, rot: t.rot, ox: t.ox + dx, oy: t.oy + dy }); }
/** Align: world point `from` (a feature on the underlay) must land on world point `to` (the matching model point). */
export function alignPoint(t, from, to) { return moveBy(t, to[0] - from[0], to[1] - from[1]); }
export function rotateAbout(t, pivot, deg) {
  const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
  const dx = t.ox - pivot[0], dy = t.oy - pivot[1];
  return makeTransform({ s: t.s, rot: ((t.rot + deg) % 360 + 360) % 360, ox: pivot[0] + c * dx - s * dy, oy: pivot[1] + s * dx + c * dy });
}
/** Two point pairs: world points a1,a2 on the underlay must land on b1,b2 (scale + rotation + move). */
export function fitTwoPoints(t, a1, a2, b1, b2) {
  const da = dist(a1, a2), db = dist(b1, b2);
  if (!(da > 1e-9) || !(db > 1e-9)) return null;
  const k = db / da;
  const ang = (Math.atan2(b2[1] - b1[1], b2[0] - b1[0]) - Math.atan2(a2[1] - a1[1], a2[0] - a1[0])) / D2R;
  const c = Math.cos(ang * D2R) * k, s = Math.sin(ang * D2R) * k;
  const dx = t.ox - a1[0], dy = t.oy - a1[1];
  return makeTransform({ s: t.s * k, rot: ((t.rot + ang) % 360 + 360) % 360, ox: b1[0] + c * dx - s * dy, oy: b1[1] + s * dx + c * dy });
}

/* ---------- lengths ---------- */
const UNIT_M = { mm: 0.001, cm: 0.01, dm: 0.1, m: 1, km: 1000, in: 0.0254, '"': 0.0254, ft: 0.3048, "'": 0.3048 };
/** "12.5", "12,5 m", "3400 mm", "1.234,5 cm", "10ft" → metres (null when it cannot be read). */
export function parseLength(str, defaultUnit) {
  if (str == null) return null;
  const m = String(str).trim().toLowerCase().replace(/\s+/g, "").match(/^([+-]?[0-9.,]+)([a-z"']*)$/);
  if (!m) return null;
  let num = m[1];
  const lc = num.lastIndexOf(","), ld = num.lastIndexOf(".");
  if (lc >= 0 && ld >= 0) num = lc > ld ? num.replace(/\./g, "").replace(",", ".") : num.replace(/,/g, "");
  else if (lc >= 0) num = num.replace(",", ".");
  const v = Number(num);
  const u = m[2] || defaultUnit || "m";
  const f = UNIT_M[u];
  if (!finite(v) || !f || !(v > 0)) return null;
  return v * f;
}

/* ---------- PDF / raster sizing ---------- */
/** Metres per rendered pixel when a PDF page is rendered at `pxPerPt` pixels per PDF point and the sheet is printed at 1:`denom`. */
export function pdfMetersPerPx(pxPerPt, denom) {
  if (!(pxPerPt > 0) || !(denom > 0)) return null;
  return (0.0254 / 72 / pxPerPt) * denom;
}
/** Pixel size and pxPerPt so the long side is at most maxPx. */
export function fitRaster(wPt, hPt, maxPx) {
  const k = Math.min(maxPx / Math.max(wPt, hPt), 6);
  return { pxPerPt: k, w: Math.max(1, Math.round(wPt * k)), h: Math.max(1, Math.round(hPt * k)) };
}
/** Next smaller raster when a stored image is over the byte budget. */
export function shrinkStep(w, h, minLong) {
  const long = Math.max(w, h);
  if (long * 0.75 < (minLong || 800)) return null;
  return { w: Math.max(1, Math.round(w * 0.75)), h: Math.max(1, Math.round(h * 0.75)) };
}
export const BYTES = { asset: 1.2 * 1024 * 1024, warnAll: 2.5 * 1024 * 1024 };
/** Bytes of a data: URL payload (base64). */
export function dataUrlBytes(u) {
  if (typeof u !== "string") return 0;
  const i = u.indexOf(",");
  const b64 = i >= 0 ? u.length - i - 1 : u.length;
  return Math.floor(b64 * 3 / 4);
}

/* ---------- line sets (DXF) ---------- */
export function bboxOfLines(lines) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < lines.length; i += 4) {
    const ax = lines[i], ay = lines[i + 1], bx = lines[i + 2], by = lines[i + 3];
    if (ax < x0) x0 = ax; if (bx < x0) x0 = bx; if (ax > x1) x1 = ax; if (bx > x1) x1 = bx;
    if (ay < y0) y0 = ay; if (by < y0) y0 = by; if (ay > y1) y1 = ay; if (by > y1) y1 = by;
  }
  return x0 === Infinity ? null : [x0, y0, x1, y1];
}
export function linesBytes(lines) { return Math.round(lines.length * 7.5) + 16; }
/** Keep the longest segments so the JSON stays under maxBytes. Returns { lines, dropped }. */
export function decimateLines(lines, maxBytes) {
  const n = lines.length / 4;
  const keep = Math.max(1, Math.floor((maxBytes - 16) / (4 * 7.5)));
  if (n <= keep) return { lines, dropped: 0 };
  const idx = new Array(n);
  const len = new Float64Array(n);
  for (let i = 0; i < n; i++) { idx[i] = i; len[i] = Math.hypot(lines[4 * i + 2] - lines[4 * i], lines[4 * i + 3] - lines[4 * i + 1]); }
  idx.sort((a, b) => len[b] - len[a]);
  const sel = idx.slice(0, keep).sort((a, b) => a - b);
  const out = [];
  for (const i of sel) out.push(lines[4 * i], lines[4 * i + 1], lines[4 * i + 2], lines[4 * i + 3]);
  return { lines: out, dropped: n - keep };
}
export function roundLines(lines, step) {
  const f = 1 / (step || 0.01);
  return lines.map((v) => Math.round(v * f) / f);
}

/* ---------- DXF (ASCII) ---------- */
const INSUNITS = { 1: 0.0254, 2: 0.3048, 3: 1609.344, 4: 0.001, 5: 0.01, 6: 1, 7: 1000, 8: 2.54e-8, 9: 2.54e-5, 10: 0.9144, 14: 0.1, 15: 10, 16: 100 };
export function unitsFromInsunits(code) { return INSUNITS[code] || null; }

function pairs(text) {
  const rows = String(text).split(/\r\n|\n|\r/);
  const out = [];
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const c = parseInt(rows[i], 10);
    if (isNaN(c)) { i -= 1; continue; } // tolerate a stray blank line
    out.push([c, rows[i + 1].trim()]);
  }
  return out;
}

function arcPts(cx, cy, r, a0, a1, stepDeg) {
  let sweep = a1 - a0;
  while (sweep <= 0) sweep += 360;
  const n = Math.max(2, Math.ceil(sweep / (stepDeg || 6)));
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (a0 + sweep * i / n) * D2R; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}
function bulgePts(p, q, bulge) {
  if (!bulge || Math.abs(bulge) < 1e-9) return [p, q];
  const th = 4 * Math.atan(bulge); // signed included angle
  const c = dist(p, q);
  if (c < 1e-12) return [p, q];
  const r = c / (2 * Math.sin(Math.abs(th) / 2));
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  const h = Math.sqrt(Math.max(0, r * r - (c / 2) * (c / 2)));
  const nx = -(q[1] - p[1]) / c, ny = (q[0] - p[0]) / c; // left normal
  const sign = (bulge > 0 ? 1 : -1) * (Math.abs(th) > Math.PI ? -1 : 1);
  const cx = mx + nx * h * sign, cy = my + ny * h * sign;
  const a0 = Math.atan2(p[1] - cy, p[0] - cx);
  const n = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI / 30)));
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + th * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  pts[0] = p; pts[n] = q;
  return pts;
}

/** Parse an ASCII DXF into line segments (flat [x1,y1,x2,y2,…] in drawing units). */
export function parseDxf(text, opts) {
  const maxSeg = (opts && opts.maxSegments) || 600000;
  if (typeof text !== "string" || !text.length) return { ok: false, error: "Empty DXF file" };
  if (text.slice(0, 22).indexOf("AutoCAD Binary DXF") === 0) return { ok: false, error: "This is a binary DXF. Save it as ASCII DXF (or export a PDF) and try again." };
  const P = pairs(text);
  if (P.length < 4) return { ok: false, error: "This does not look like a DXF file" };

  // sections
  let insunits = null, i = 0;
  const entities = [], blocks = {};
  let section = "";
  const entStart = (type) => ({ type, layer: "0", v: [], pts: [], bulges: [], flags: 0, name: "", x: 0, y: 0, x2: 0, y2: 0, r: 0, a0: 0, a1: 360, sx: 1, sy: 1, rot: 0, ratio: 1, p0: 0, p1: Math.PI * 2, ez: 1, base: [0, 0], fit: [], corners: [] });
  let cur = null, curBlock = null, polyOpen = null;
  const flush = () => {
    if (!cur) return;
    const e = cur; cur = null;
    if (e.type === "BLOCK-HEAD") return;
    if (e.type === "VERTEX" && polyOpen) { polyOpen.pts.push([e.x, e.y]); polyOpen.bulges.push(e.bulge || 0); return; }
    if (e.type === "SEQEND") { if (polyOpen) { (curBlock ? curBlock.ents : entities).push(polyOpen); polyOpen = null; } return; }
    if (e.type === "POLYLINE") { polyOpen = e; return; }
    (curBlock ? curBlock.ents : entities).push(e);
  };
  for (; i < P.length; i++) {
    const [c, v] = P[i];
    if (c === 0) {
      flush();
      if (v === "SECTION" || v === "ENDSEC") { section = v === "ENDSEC" ? "" : section; if (v === "ENDSEC") curBlock = null; continue; }
      if (v === "EOF") break;
      if (section === "BLOCKS" && v === "BLOCK") { curBlock = { name: "", base: [0, 0], ents: [] }; cur = { type: "BLOCK-HEAD", blk: curBlock, x: 0, y: 0, name: "" }; continue; }
      if (v === "ENDBLK") { curBlock = null; continue; }
      if (section === "ENTITIES" || (section === "BLOCKS" && curBlock)) cur = entStart(v);
      continue;
    }
    if (c === 2 && !cur && !section) { /* section name arrives after SECTION */ }
    if (!cur) {
      if (c === 2 && P[i - 1] && P[i - 1][0] === 0 && P[i - 1][1] === "SECTION") section = v;
      else if (section === "HEADER" && c === 9 && v === "$INSUNITS" && P[i + 1] && P[i + 1][0] === 70) insunits = parseInt(P[i + 1][1], 10);
      continue;
    }
    if (cur.type === "BLOCK-HEAD") {
      if (c === 2 && !cur.name) { cur.name = v; cur.blk.name = v; blocks[v] = cur.blk; }
      else if (c === 10) cur.blk.base[0] = +v;
      else if (c === 20) cur.blk.base[1] = +v;
      continue;
    }
    const n = +v;
    switch (c) {
      case 8: cur.layer = v; break;
      case 2: cur.name = v; break;
      case 10: cur.x = n; if (cur.type === "LWPOLYLINE" || cur.type === "SPLINE") cur.pts.push([n, 0]); if (cur.type === "3DFACE" || cur.type === "SOLID") cur.corners[0] = [n, 0]; break;
      case 20: cur.y = n; if ((cur.type === "LWPOLYLINE" || cur.type === "SPLINE") && cur.pts.length) cur.pts[cur.pts.length - 1][1] = n; if ((cur.type === "3DFACE" || cur.type === "SOLID") && cur.corners[0]) cur.corners[0][1] = n; break;
      case 11: cur.x2 = n; if (cur.type === "SPLINE") cur.fit.push([n, 0]); if (cur.type === "3DFACE" || cur.type === "SOLID") cur.corners[1] = [n, 0]; break;
      case 21: cur.y2 = n; if (cur.type === "SPLINE" && cur.fit.length) cur.fit[cur.fit.length - 1][1] = n; if ((cur.type === "3DFACE" || cur.type === "SOLID") && cur.corners[1]) cur.corners[1][1] = n; break;
      case 12: if (cur.type === "3DFACE" || cur.type === "SOLID") cur.corners[2] = [n, 0]; break;
      case 22: if ((cur.type === "3DFACE" || cur.type === "SOLID") && cur.corners[2]) cur.corners[2][1] = n; break;
      case 13: if (cur.type === "3DFACE" || cur.type === "SOLID") cur.corners[3] = [n, 0]; break;
      case 23: if ((cur.type === "3DFACE" || cur.type === "SOLID") && cur.corners[3]) cur.corners[3][1] = n; break;
      case 40: cur.r = n; if (cur.type === "ELLIPSE") cur.ratio = n; break;
      case 41: if (cur.type === "INSERT") cur.sx = n; else if (cur.type === "ELLIPSE") cur.p0 = n; break;
      case 42: if (cur.type === "INSERT") cur.sy = n; else if (cur.type === "ELLIPSE") cur.p1 = n; else if (cur.type === "VERTEX") cur.bulge = n; else if (cur.type === "LWPOLYLINE" && cur.pts.length) cur.bulges[cur.pts.length - 1] = n; break;
      case 50: cur.rot = n; cur.a0 = n; break;
      case 51: cur.a1 = n; break;
      case 70: cur.flags = parseInt(v, 10) || 0; break;
      case 230: cur.ez = n; break;
      default: break;
    }
    if (cur.type === "ELLIPSE" && c === 40) cur.ratio = n;
  }
  flush();

  const out = [];
  let skipped = 0, count = 0;
  const layers = {};
  const push = (a, b, M) => {
    if (out.length / 4 >= maxSeg) return;
    const p = M ? M(a) : a, q = M ? M(b) : b;
    if (!finite(p[0]) || !finite(p[1]) || !finite(q[0]) || !finite(q[1])) return;
    if (p[0] === q[0] && p[1] === q[1]) return;
    out.push(p[0], p[1], q[0], q[1]);
  };
  const poly = (pts, closed, M) => { for (let k = 0; k + 1 < pts.length; k++) push(pts[k], pts[k + 1], M); if (closed && pts.length > 2) push(pts[pts.length - 1], pts[0], M); };
  const flipX = (e) => (e.ez < 0 ? (p) => [-p[0], p[1]] : null);
  const compose = (M, f) => (f ? (p) => M ? M(f(p)) : f(p) : M);

  const emit = (e, M, depth) => {
    if (e.layer) layers[e.layer] = (layers[e.layer] || 0) + 1;
    count++;
    switch (e.type) {
      case "LINE": push([e.x, e.y], [e.x2, e.y2], M); break;
      case "LWPOLYLINE": {
        const MM = compose(M, flipX(e));
        const pts = e.pts, closed = (e.flags & 1) === 1;
        for (let k = 0; k < pts.length; k++) {
          const nxt = k + 1 < pts.length ? pts[k + 1] : closed ? pts[0] : null;
          if (!nxt) break;
          poly(bulgePts(pts[k], nxt, e.bulges[k] || 0), false, MM);
        }
        break;
      }
      case "POLYLINE": {
        const closed = (e.flags & 1) === 1;
        const pts = e.pts;
        for (let k = 0; k < pts.length; k++) {
          const nxt = k + 1 < pts.length ? pts[k + 1] : closed ? pts[0] : null;
          if (!nxt) break;
          poly(bulgePts(pts[k], nxt, e.bulges[k] || 0), false, M);
        }
        break;
      }
      case "CIRCLE": poly(arcPts(e.x, e.y, e.r, 0, 360, 8), false, compose(M, flipX(e))); break;
      case "ARC": poly(arcPts(e.x, e.y, e.r, e.a0, e.a1, 6), false, compose(M, flipX(e))); break;
      case "ELLIPSE": {
        const ma = Math.hypot(e.x2, e.y2), mi = ma * e.ratio, ang = Math.atan2(e.y2, e.x2);
        let sweep = e.p1 - e.p0; while (sweep <= 0) sweep += Math.PI * 2;
        const nn = Math.max(8, Math.ceil(sweep / (Math.PI / 24)));
        const pts = [];
        for (let k = 0; k <= nn; k++) { const t = e.p0 + sweep * k / nn; const ex = ma * Math.cos(t), ey = mi * Math.sin(t); pts.push([e.x + ex * Math.cos(ang) - ey * Math.sin(ang), e.y + ex * Math.sin(ang) + ey * Math.cos(ang)]); }
        poly(pts, false, M);
        break;
      }
      case "SPLINE": poly(e.fit.length > 1 ? e.fit : e.pts, (e.flags & 1) === 1, M); break; // control/fit polygon: rough on purpose
      case "SOLID": case "3DFACE": {
        const cs = e.corners.filter(Boolean);
        if (e.type === "SOLID" && cs.length === 4) cs.splice(2, 2, cs[3], cs[2]); // SOLID corner order is Z-shaped
        poly(cs, true, M);
        break;
      }
      case "INSERT": {
        const b = blocks[e.name];
        if (!b || depth > 6) { skipped++; break; }
        const c = Math.cos(e.rot * D2R), s = Math.sin(e.rot * D2R);
        const T = (p) => { const x = (p[0] - b.base[0]) * e.sx, y = (p[1] - b.base[1]) * e.sy; return [e.x + c * x - s * y, e.y + s * x + c * y]; };
        const MM = M ? (p) => M(T(p)) : T;
        for (const be of b.ents) emit(be, MM, depth + 1);
        break;
      }
      default: skipped++; break; // TEXT, MTEXT, HATCH, DIMENSION, IMAGE, …
    }
  };
  for (const e of entities) emit(e, null, 0);

  if (!out.length) return { ok: false, error: "The DXF has no lines, polylines or arcs (only text/hatches/3D?). Export the floor plan as 2D lines." };
  const bbox = bboxOfLines(out);
  // a few stray far-away entities ruin the extent: use a 0.5–99.5 % robust box of the segment midpoints
  const mx = [], my = [];
  for (let k = 0; k < out.length; k += 4) { mx.push((out[k] + out[k + 2]) / 2); my.push((out[k + 1] + out[k + 3]) / 2); }
  mx.sort((a, b) => a - b); my.sort((a, b) => a - b);
  const q = (arr, f) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(f * (arr.length - 1))))];
  const core = [q(mx, 0.005), q(my, 0.005), q(mx, 0.995), q(my, 0.995)];
  return {
    ok: true, lines: out, bbox, core, segments: out.length / 4, entities: count, skipped,
    insunits, unitFactor: unitsFromInsunits(insunits), layers
  };
}

/** Metres per DXF unit: from $INSUNITS when present, else a guess from the drawing size (large numbers → millimetres). */
export function guessDxfUnit(parsed) {
  if (parsed.unitFactor) return { f: parsed.unitFactor, guessed: false };
  const b = parsed.core || parsed.bbox;
  const diag = Math.hypot(b[2] - b[0], b[3] - b[1]);
  return { f: diag > 600 ? 0.001 : 1, guessed: true };
}

/* ---------- project metadata ---------- */
export function emptyMeta() { return {}; }
export function sanitizeMeta(m) {
  if (!m || typeof m !== "object" || !m.id) return null;
  const t = makeTransform(m.t);
  const rect = Array.isArray(m.rect) && m.rect.length === 4 && m.rect.every(finite) ? m.rect.slice() : null;
  if (!rect) return null;
  return {
    id: String(m.id), kind: m.kind === "dxf" ? "dxf" : m.kind === "pdf" ? "pdf" : "image", name: String(m.name || "underlay").slice(0, 120),
    page: m.page | 0, rect, t, calibrated: !!m.calibrated, aligned: !!m.aligned,
    opacity: finite(m.opacity) ? Math.min(1, Math.max(0.05, m.opacity)) : 0.6, visible: m.visible !== false, locked: !!m.locked,
    bytes: m.bytes | 0, note: m.note ? String(m.note).slice(0, 300) : ""
  };
}
