// 2D geometry helpers for the in-app IFC import (pure, no DOM; runs in the worker and in Node).
// Polygons use the polygon-clipping shapes: Ring = [x,y][] (closed or open), Polygon = Ring[], Multi = Polygon[].
import pc from "../vendor/polygon-clipping/polygon-clipping.js";

export const EPS_AREA = 1e-6;

export function ringArea(r) {
  // signed shoelace area; ignores a duplicated closing point
  let a = 0;
  const n = r.length;
  for (let i = 0; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function openRing(r) {
  if (r.length > 1) {
    const a = r[0], b = r[r.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) return r.slice(0, -1);
  }
  return r.slice();
}

export function polyArea(poly) {
  let a = Math.abs(ringArea(poly[0]));
  for (let i = 1; i < poly.length; i++) a -= Math.abs(ringArea(poly[i]));
  return a;
}

export function multiArea(m) { return m.reduce((s, p) => s + polyArea(p), 0); }

function ringCentroidAcc(r, acc, sign) {
  const ring = openRing(r);
  const a = ringArea(ring);
  if (!a) return;
  let cx = 0, cy = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const f = p[0] * q[1] - q[0] * p[1];
    cx += (p[0] + q[0]) * f;
    cy += (p[1] + q[1]) * f;
  }
  const A = Math.abs(a) * sign;
  acc.a += A;
  acc.x += (cx / (6 * a)) * A;
  acc.y += (cy / (6 * a)) * A;
}

/** Area centroid of a polygon or multipolygon (holes subtracted). */
export function centroid(geom) {
  const m = isMulti(geom) ? geom : [geom];
  const acc = { a: 0, x: 0, y: 0 };
  for (const poly of m) poly.forEach((r, i) => ringCentroidAcc(r, acc, i ? -1 : 1));
  if (!acc.a) {
    const r = m[0] && m[0][0];
    if (!r || !r.length) return [0, 0];
    return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
  }
  return [acc.x / acc.a, acc.y / acc.a];
}

export function isMulti(g) { return Array.isArray(g) && Array.isArray(g[0]) && Array.isArray(g[0][0]) && Array.isArray(g[0][0][0]); }

export function pointInRing(pt, ring) {
  let inside = false;
  const [x, y] = pt;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A point inside the ring: the centroid when it is inside, else the middle of the widest span on the mid scan line. */
export function interiorPoint(ring) {
  const r = openRing(ring);
  const c = centroid([r]);
  if (pointInRing(c, r)) return c;
  let minY = Infinity, maxY = -Infinity;
  for (const p of r) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const tries = [0.5, 0.25, 0.75, 0.4, 0.6, 0.1, 0.9];
  for (const t of tries) {
    const y = minY + (maxY - minY) * t;
    const xs = [];
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      if ((p[1] > y) !== (q[1] > y)) xs.push(p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1]));
    }
    xs.sort((a, b) => a - b);
    let best = null, w = 0;
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > w) { w = xs[i + 1] - xs[i]; best = [(xs[i] + xs[i + 1]) / 2, y]; }
    if (best) return best;
  }
  return c;
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function dp(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let md = 0, mi = -1;
    for (let i = s + 1; i < e; i++) {
      const d = segDist(pts[i], pts[s], pts[e]);
      if (d > md) { md = d; mi = i; }
    }
    if (mi >= 0 && md > tol) { keep[mi] = 1; stack.push([s, mi], [mi, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Douglas–Peucker on a closed ring (start point fixed, like shapely). Returns an OPEN ring. */
export function simplifyRing(ring, tol) {
  const r = openRing(ring);
  if (r.length <= 3) return r;
  const closed = dp([...r, r[0]], tol);
  const out = despike(closed.slice(0, -1), tol);
  if (out.length < 3 || Math.abs(ringArea(out)) < EPS_AREA) return r;
  return out;
}

/** Remove zero-length edges and spikes (vertex where the ring doubles back on itself), like shapely's buffer(±ε) cleanup. */
export function despike(ring, tol) {
  let r = ring.slice();
  let changed = true;
  while (changed && r.length > 3) {
    changed = false;
    for (let i = 0; i < r.length && r.length > 3; i++) {
      const a = r[(i - 1 + r.length) % r.length], p = r[i], b = r[(i + 1) % r.length];
      const lenA = Math.hypot(p[0] - a[0], p[1] - a[1]), lenB = Math.hypot(b[0] - p[0], b[1] - p[1]);
      if (lenA < 1e-9) { r.splice(i, 1); changed = true; i--; continue; }
      // p sits within tol of the line a-b and the turn at p is (almost) a reversal or a straight continuation
      const crossv = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
      const dot = (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]);
      const h = Math.abs(crossv) / Math.max(lenA, lenB, 1e-12);
      if (h <= tol && (dot < 0 || h < 1e-9)) { r.splice(i, 1); changed = true; i--; }
    }
  }
  return r;
}

export const rnd = (v, nd = 3) => { const f = Math.pow(10, nd); return Math.round(v * f) / f; };
export const rndPt = (p, nd = 3) => [rnd(p[0], nd), rnd(p[1], nd)];

/** Union of polygons in chunks (polygon-clipping is variadic). Returns a multipolygon. */
export function unionAll(polys) {
  const list = polys.filter((p) => p && p.length && p[0] && p[0].length >= 3);
  if (!list.length) return [];
  let acc = null;
  const CH = 400;
  for (let i = 0; i < list.length; i += CH) {
    const chunk = list.slice(i, i + CH);
    const u = acc ? pc.union(acc, ...chunk) : pc.union(chunk[0], ...chunk.slice(1));
    acc = u;
  }
  return acc || [];
}

export function multiUnion(geoms) {
  const polys = [];
  for (const g of geoms) { if (!g || !g.length) continue; if (isMulti(g)) polys.push(...g); else polys.push(g); }
  return unionAll(polys);
}

export function difference(a, b) {
  if (!a || !a.length) return [];
  if (!b || !b.length) return a;
  return pc.difference(a, b);
}

export function intersection(a, b) {
  if (!a || !a.length || !b || !b.length) return [];
  return pc.intersection(a, b);
}

/** Footprint of triangles given as flat [x1,y1,x2,y2,x3,y3, ...] (union of the non-degenerate ones). */
export function footprintOfTris(tris) {
  const polys = [];
  // snap to 0.1 mm: web-ifc vertices are float32, so touching solids otherwise leave hairline gaps/slivers
  const S = (v) => Math.round(v * 1e4) / 1e4;
  for (let i = 0; i + 5 < tris.length; i += 6) {
    const a = [S(tris[i]), S(tris[i + 1])], b = [S(tris[i + 2]), S(tris[i + 3])], c = [S(tris[i + 4]), S(tris[i + 5])];
    const ar = ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    if (Math.abs(ar) > EPS_AREA) polys.push([[a, b, c, a]]);
  }
  if (!polys.length) return null;
  let u;
  try { u = unionAll(polys); } catch (e) { u = null; }
  if (!u) {
    // robust fallback: union with coordinates snapped to 0.1 mm
    const snap = (p) => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4];
    try { u = unionAll(polys.map((p) => [p[0].map(snap)])); } catch (e2) { return hullPoly(polys.flatMap((p) => p[0])); }
  }
  // drop slivers and tiny holes created by float noise
  const out = [];
  for (const poly of u) {
    if (Math.abs(ringArea(poly[0])) < 1e-4) continue;
    out.push([poly[0], ...poly.slice(1).filter((h) => Math.abs(ringArea(h)) >= 1e-4)]);
  }
  return out.length ? out : null;
}

function hullPoly(points) { const h = convexHull(points); return h.length >= 3 ? [[[...h, h[0]]]] : null; }

export function convexHull(points) {
  const P = points.map((p) => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop();
  return lo.concat(up); // CCW, open
}

/** Minimum-area rotated rectangle of a point set: 4 corners, open ring. */
export function minRotatedRect(points) {
  const h = convexHull(points);
  if (h.length < 3) return h.length ? [h[0], h[h.length - 1], h[h.length - 1], h[0]] : [];
  let best = null;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!L) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    let mn0 = Infinity, mx0 = -Infinity, mn1 = Infinity, mx1 = -Infinity;
    for (const p of h) {
      const s = p[0] * ux + p[1] * uy, t = -p[0] * uy + p[1] * ux;
      if (s < mn0) mn0 = s; if (s > mx0) mx0 = s; if (t < mn1) mn1 = t; if (t > mx1) mx1 = t;
    }
    const area = (mx0 - mn0) * (mx1 - mn1);
    if (!best || area < best.area - 1e-12) best = { area, ux, uy, mn0, mx0, mn1, mx1 };
  }
  const { ux, uy, mn0, mx0, mn1, mx1 } = best;
  const P = (s, t) => [s * ux - t * uy, s * uy + t * ux];
  return [P(mn0, mn1), P(mx0, mn1), P(mx0, mx1), P(mn0, mx1)];
}

/** Round offset (Minkowski sum with a disc) of a convex point set; returns a closed polygon ring list. */
export function bufferConvex(points, d, segsPer90 = 4) {
  const h = convexHull(points);
  if (!h.length) return null;
  const out = [];
  const n = h.length;
  if (n < 3) {
    // segment or point: capsule
    const a = h[0], b = h[n - 1];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const steps = segsPer90 * 2;
    for (let k = 0; k <= steps; k++) { const t = ang + Math.PI / 2 + (Math.PI * k) / steps; out.push([a[0] + d * Math.cos(t), a[1] + d * Math.sin(t)]); }
    for (let k = 0; k <= steps; k++) { const t = ang - Math.PI / 2 + (Math.PI * k) / steps; out.push([b[0] + d * Math.cos(t), b[1] + d * Math.sin(t)]); }
    return [[...out, out[0]]];
  }
  for (let i = 0; i < n; i++) {
    const prev = h[(i - 1 + n) % n], p = h[i], next = h[(i + 1) % n];
    const a0 = Math.atan2(p[1] - prev[1], p[0] - prev[0]) - Math.PI / 2;
    let a1 = Math.atan2(next[1] - p[1], next[0] - p[0]) - Math.PI / 2;
    while (a1 < a0) a1 += 2 * Math.PI;
    const steps = Math.max(1, Math.ceil(((a1 - a0) / (Math.PI / 2)) * segsPer90));
    for (let k = 0; k <= steps; k++) { const t = a0 + ((a1 - a0) * k) / steps; out.push([p[0] + d * Math.cos(t), p[1] + d * Math.sin(t)]); }
  }
  return [[...out, out[0]]];
}

export function geomPoints(g) {
  const pts = [];
  const m = isMulti(g) ? g : [g];
  for (const poly of m) for (const r of poly) for (const p of r) pts.push(p);
  return pts;
}

export function translateGeom(g, dx, dy) {
  const m = isMulti(g) ? g : [g];
  return m.map((poly) => poly.map((r) => r.map((p) => [p[0] + dx, p[1] + dy])));
}
