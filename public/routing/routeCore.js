import { DEFAULT_WEIGHTS } from "./weights.js?v=2";

export { DEFAULT_WEIGHTS };

const CELL = 0.1;
const CLEAR = 0.1;

const HX = [1, 0, -1, 0];
const HY = [0, 1, 0, -1];

function hypot(x, y) { return Math.hypot(x, y); }

function angDist90(a, b) {
  let d = Math.abs(a - b) % (Math.PI / 2);
  if (d > Math.PI / 4) d = Math.PI / 2 - d;
  return d;
}

function heapPush(h, it) {
  h.push(it);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p].f <= h[i].f) break;
    const t = h[p]; h[p] = h[i]; h[i] = t;
    i = p;
  }
}
function heapPop(h) {
  if (!h.length) return null;
  const top = h[0];
  const last = h.pop();
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1;
      let m = i;
      if (l < h.length && h[l].f < h[m].f) m = l;
      if (r < h.length && h[r].f < h[m].f) m = r;
      if (m === i) break;
      const t = h[m]; h[m] = h[i]; h[i] = t;
      i = m;
    }
  }
  return top;
}

export function pointInPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi) c = !c;
  }
  return c;
}

function segHit(a, b, c, d) {
  const rX = b[0] - a[0], rY = b[1] - a[1], sX = d[0] - c[0], sY = d[1] - c[1];
  const den = rX * sY - rY * sX;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * sY - (c[1] - a[1]) * sX) / den;
  const u = ((c[0] - a[0]) * rY - (c[1] - a[1]) * rX) / den;
  if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) return { t, u };
  return null;
}

function segHitIncl(a, b, c, d) {
  const rX = b[0] - a[0], rY = b[1] - a[1], sX = d[0] - c[0], sY = d[1] - c[1];
  const den = rX * sY - rY * sX;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * sY - (c[1] - a[1]) * sX) / den;
  const u = ((c[0] - a[0]) * rY - (c[1] - a[1]) * rX) / den;
  if (t >= -1e-6 && t <= 1 + 1e-6 && u > 0.02 && u < 0.98) return { t, u };
  return null;
}

function distPointSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function projectPoint(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  if (l2 < 1e-12) return [a[0], a[1]];
  let t = ((px - a[0]) * dx + (py - a[1]) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return [a[0] + t * dx, a[1] + t * dy];
}

function dominantAngles(walls) {
  const N = 180;
  const bins = new Float64Array(N);
  const binCos = new Float64Array(N);
  const binSin = new Float64Array(N);
  let total = 0;
  for (const w of walls) {
    if (w.kind === "column") continue;
    const dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1];
    const len = hypot(dx, dy);
    if (len < 1e-4) continue;
    let deg = Math.atan2(dy, dx) * 180 / Math.PI;
    deg = ((deg % 90) + 90) % 90;
    const bi = Math.min(N - 1, Math.floor(deg / 0.5));
    const rad = deg * Math.PI / 180;
    bins[bi] += len;
    binCos[bi] += len * Math.cos(rad * 4);
    binSin[bi] += len * Math.sin(rad * 4);
    total += len;
  }
  if (total < 1e-6) return [0];
  const s = new Float64Array(N);
  for (let i = 0; i < N; i++) s[i] = bins[i] * 0.5 + bins[(i + N - 1) % N] * 0.25 + bins[(i + 1) % N] * 0.25;
  const peaks = [];
  for (let i = 0; i < N; i++) {
    if (s[i] >= s[(i + N - 1) % N] && s[i] > s[(i + 1) % N] && s[i] > total * 0.08) {
      let c = 0, sn = 0;
      for (const k of [-1, 0, 1]) {
        const j = (i + k + N) % N;
        c += binCos[j]; sn += binSin[j];
      }
      let deg = Math.atan2(sn, c) * 45 / Math.PI;
      deg = ((deg % 90) + 90) % 90;
      peaks.push({ deg, w: s[i] });
    }
  }
  peaks.sort((a, b) => b.w - a.w);
  const kept = [];
  for (const p of peaks) {
    const rad = p.deg * Math.PI / 180;
    if (kept.some(k => angDist90(k, rad) < 2 * Math.PI / 180)) continue;
    kept.push(rad);
    if (kept.length >= 4) break;
  }
  return kept.length ? kept : [0];
}

function polyFrame(poly, dominants) {
  const edges = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    edges.push({ a, b, kind: "light" });
  }
  const own = dominantAngles(edges)[0];
  let best = dominants[0], bd = 99;
  for (const d of dominants) {
    const diff = angDist90(d, own);
    if (diff < bd) { bd = diff; best = d; }
  }
  return bd <= Math.PI / 180 ? best : own;
}

const CORR = /flur|\bgang\b|korridor|halle|foyer|vorraum|corridor|hallway|lobby|diele/i;
function isCorr(room) {
  return CORR.test(`${room.use || ""} ${room.name || ""} ${room.category || ""} ${room.no || ""}`);
}

function buildGrid(input, weights) {
  const half = input.halfWidth == null ? 0.1 : +input.halfWidth;
  const rules = input.rules || {};
  const clearM = rules.clearOn === false ? 0 : (rules.clearM != null ? +rules.clearM : CLEAR);
  const R = Math.max(0, clearM) + half;
  const pts = [input.source];
  for (const w of input.walls || []) { pts.push(w.a, w.b); }
  for (const r of input.rooms || []) for (const p of r.polygon) pts.push(p);
  for (const p of input.blocked || []) for (const q of p) pts.push(q);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  minX -= 0.6; minY -= 0.6; maxX += 0.6; maxY += 0.6;
  let W = Math.ceil((maxX - minX) / CELL);
  let H = Math.ceil((maxY - minY) / CELL);
  if (W < 2 || H < 2) throw new Error("empty plan");
  if (W * H > 2500000) {
    const cx = input.source.x, cy = input.source.y;
    minX = cx - 60; maxX = cx + 60; minY = cy - 60; maxY = cy + 60;
    W = Math.ceil((maxX - minX) / CELL); H = Math.ceil((maxY - minY) / CELL);
  }
  const N = W * H;
  const blocked = new Uint8Array(N);
  const clear = new Uint8Array(N);
  const roomOf = new Int16Array(N); roomOf.fill(-1);
  const pref = new Uint8Array(N);
  const frame = new Float32Array(N);
  const walls = (input.walls || []).map(w => ({ a: w.a, b: w.b, kind: w.kind || "solid", dx: w.b[0] - w.a[0], dy: w.b[1] - w.a[1] }));
  const rooms = input.rooms || [];
  const dominants = dominantAngles(walls);
  const roomFrame = rooms.map(r => polyFrame(r.polygon, dominants));
  const roomCorr = rooms.map(isCorr);

  function idx(ix, iy) { return iy * W + ix; }
  function inb(ix, iy) { return ix >= 0 && iy >= 0 && ix < W && iy < H; }
  function cellCenter(ix, iy) { return [minX + (ix + 0.5) * CELL, minY + (iy + 0.5) * CELL]; }
  function cellAt(x, y) {
    const ix = Math.floor((x - minX) / CELL), iy = Math.floor((y - minY) / CELL);
    return inb(ix, iy) ? [ix, iy] : null;
  }

  for (let ri = 0; ri < rooms.length; ri++) {
    const poly = rooms[ri].polygon;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const ix0 = Math.max(0, Math.floor((x0 - minX) / CELL)), iy0 = Math.max(0, Math.floor((y0 - minY) / CELL));
    const ix1 = Math.min(W - 1, Math.floor((x1 - minX) / CELL)), iy1 = Math.min(H - 1, Math.floor((y1 - minY) / CELL));
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const c = cellCenter(ix, iy);
      if (pointInPoly(c[0], c[1], poly)) {
        const id = idx(ix, iy);
        roomOf[id] = ri;
        frame[id] = roomFrame[ri];
      }
    }
  }
  for (const poly of input.blocked || []) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const ix0 = Math.max(0, Math.floor((x0 - minX) / CELL) - 1), iy0 = Math.max(0, Math.floor((y0 - minY) / CELL) - 1);
    const ix1 = Math.min(W - 1, Math.floor((x1 - minX) / CELL) + 1), iy1 = Math.min(H - 1, Math.floor((y1 - minY) / CELL) + 1);
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const c = cellCenter(ix, iy);
      if (pointInPoly(c[0], c[1], poly)) blocked[idx(ix, iy)] = 1;
    }
  }
  for (const poly of input.preferred || []) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const ix0 = Math.max(0, Math.floor((x0 - minX) / CELL)), iy0 = Math.max(0, Math.floor((y0 - minY) / CELL));
    const ix1 = Math.min(W - 1, Math.floor((x1 - minX) / CELL)), iy1 = Math.min(H - 1, Math.floor((y1 - minY) / CELL));
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const c = cellCenter(ix, iy);
      if (pointInPoly(c[0], c[1], poly)) pref[idx(ix, iy)] = 1;
    }
  }
  // P33: cells taken by the other air system (cooperative ZUL/ABL routing)
  const foreign = new Uint8Array(N);
  let nForeign = 0;
  for (const s of input.avoidSegs || []) {
    const a = asPt(s && s.a), b = asPt(s && s.b);
    if (!a || !b) continue;
    const len = hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / (CELL * 0.5)));
    for (let i = 0; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      const ix = Math.floor((x - minX) / CELL), iy = Math.floor((y - minY) / CELL);
      // P44: the band covers the side-by-side spacing, so a parallel run at less than sideBySideM pays alongOtherPerM
      const R = Math.max(1, Math.round(((input.sepM || (input.weights && input.weights.sideBySideM) || DEFAULT_WEIGHTS.sideBySideM || 0.5) - 0.05) / CELL));
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        if (!inb(ix + dx, iy + dy)) continue;
        const id = idx(ix + dx, iy + dy);
        if (!foreign[id]) { foreign[id] = 1; nForeign++; }
      }
    }
  }
  // P44: hard occupancy. Every already-routed duct (other system, or another run of the same system) takes its
  // width + clearance (≈100 mm) + this duct's half width. Travel ALONG it there is forbidden; crossing it
  // perpendicular is allowed (crossing cost). Bits = 12 direction bins of 15° (mod 180°).
  const occ = new Uint16Array(N);
  let nOcc = 0;
  const occClear = input.occClearM != null ? +input.occClearM : 0.1;
  // P51: pinned ducts of the run (input.fixedSegs) are occupied too: nothing may run along / stack on them
  const nFixedFrom = (input.avoidSegs || []).length + (input.occupiedSegs || []).length;
  let segNo = -1;
  for (const s of (input.avoidSegs || []).concat(input.occupiedSegs || [], input.fixedSegs || [])) {
    segNo++;
    const isFixed = segNo >= nFixedFrom;
    const a = asPt(s && s.a), b = asPt(s && s.b);
    if (!a || !b) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = hypot(dx, dy);
    if (len < 0.05) continue;
    const ang = ((Math.atan2(dy, dx) % Math.PI) + Math.PI) % Math.PI;
    const bit = 1 << (Math.round(ang / (Math.PI / 12)) % 12);
    const bandM = (s.w > 0 ? +s.w : 0.3) / 2 + occClear + half;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    const nA = Math.max(1, Math.ceil(len / (CELL * 0.5))), nB = Math.max(1, Math.ceil(bandM / (CELL * 0.5)));
    for (let i = 0; i <= nA; i++) for (let j = -nB; j <= nB; j++) {
      const t = i / nA, o = (j / nB) * bandM;
      // P51: a pinned duct is closed in every direction (no running along it, no crossing it at the same level),
      // except the last 0.16 m at each end node, where new pieces connect
      if (isFixed && (t * len < 0.16 || t * len > len - 0.16)) continue;
      const x = a[0] + dx * t + nx * o, y = a[1] + dy * t + ny * o;
      const ix = Math.floor((x - minX) / CELL), iy = Math.floor((y - minY) / CELL);
      if (!inb(ix, iy)) continue;
      const id = idx(ix, iy);
      if (!occ[id]) nOcc++;
      occ[id] |= isFixed ? 0xfff : bit;
    }
  }
  const bucket = new Map();
  const BS = 1;
  function bkey(x, y) { return (Math.floor(x / BS) + 5000) + "," + (Math.floor(y / BS) + 5000); }
  walls.forEach((w, wi) => {
    const steps = Math.max(1, Math.ceil(hypot(w.dx, w.dy) / BS));
    for (let s = 0; s <= steps; s++) {
      const x = w.a[0] + w.dx * s / steps, y = w.a[1] + w.dy * s / steps;
      const k = bkey(x, y);
      let arr = bucket.get(k);
      if (!arr) { arr = []; bucket.set(k, arr); }
      if (!arr.includes(wi)) arr.push(wi);
    }
  });
  function nearWalls(x, y) {
    const out = [];
    const ix = Math.floor(x / BS), iy = Math.floor(y / BS);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const arr = bucket.get((ix + dx + 5000) + "," + (iy + dy + 5000));
      if (arr) for (const wi of arr) out.push(wi);
    }
    return out;
  }
  for (let iy = 0; iy < H; iy++) for (let ix = 0; ix < W; ix++) {
    const c = cellCenter(ix, iy);
    const id = idx(ix, iy);
    if (blocked[id]) continue;
    let hitCol = false, hitClear = false;
    for (const wi of nearWalls(c[0], c[1])) {
      const w = walls[wi];
      const d = distPointSeg(c[0], c[1], w.a[0], w.a[1], w.b[0], w.b[1]);
      if (d < R) {
        if (w.kind === "column") hitCol = true;
        else hitClear = true;
      }
    }
    if (hitCol) blocked[id] = 1;
    else if (hitClear) clear[id] = 1;
  }
  // leftover cells inherit the nearest room frame
  const qx = new Int16Array(N), qy = new Int16Array(N);
  let qs = 0, qe = 0;
  const seen = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (roomOf[i] >= 0) {
    seen[i] = 1; qx[qe] = i % W; qy[qe] = (i / W) | 0; qe++;
  }
  while (qs < qe) {
    const ix = qx[qs], iy = qy[qs]; qs++;
    const f = frame[idx(ix, iy)];
    for (let k = 0; k < 4; k++) {
      const nx = ix + HX[k], ny = iy + HY[k];
      if (!inb(nx, ny)) continue;
      const id = idx(nx, ny);
      if (seen[id]) continue;
      seen[id] = 1;
      if (roomOf[id] < 0) frame[id] = f;
      qx[qe] = nx; qy[qe] = ny; qe++;
    }
  }
  function zoneCost(id, targetRoom) {
    if (pref[id]) return weights.corridorPerM * 0.85;
    const ri = roomOf[id];
    if (ri < 0) return weights.otherPerM;
    if (ri === targetRoom) return weights.targetPerM;
    if (roomCorr[ri]) return weights.corridorPerM;
    return weights.roomPerM;
  }
  function dirs(f) {
    const c = Math.cos(f), s = Math.sin(f);
    return [[c, s], [-s, c], [-c, -s], [s, -c]];
  }
  function crossWall(x0, y0, x1, y1) {
    let hit = null;
    for (const wi of nearWalls((x0 + x1) / 2, (y0 + y1) / 2)) {
      const w = walls[wi];
      const h = segHit([x0, y0], [x1, y1], w.a, w.b);
      if (!h) continue;
      if (!hit || h.t < hit.t) hit = { t: h.t, w, wi };
    }
    return hit;
  }
  return {
    W, H, N, minX, minY, half, R, blocked, clear, roomOf, pref, frame, walls, rooms, roomCorr, dominants, foreign, nForeign, occ, nOcc, occSoft: false, occFallback: [],
    idx, inb, cellCenter, cellAt, zoneCost, dirs, crossWall, nearWalls, weights
  };
}

function freeCell(g, ix, iy) {
  if (!g.inb(ix, iy)) return false;
  const id = g.idx(ix, iy);
  return !g.blocked[id] && !g.clear[id];
}

function nearestFree(g, x, y, max = 1.6) {
  const c = g.cellAt(x, y);
  if (c && freeCell(g, c[0], c[1])) return { ix: c[0], iy: c[1], ...xy(g, c[0], c[1]) };
  let best = null, bd = max;
  const R = Math.ceil(max / CELL);
  const c0 = g.cellAt(x, y) || [0, 0];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const ix = c0[0] + dx, iy = c0[1] + dy;
    if (!freeCell(g, ix, iy)) continue;
    const p = g.cellCenter(ix, iy);
    const d = hypot(p[0] - x, p[1] - y);
    if (d < bd) { bd = d; best = { ix, iy, x: p[0], y: p[1] }; }
  }
  return best;
}
function xy(g, ix, iy) { const p = g.cellCenter(ix, iy); return { x: p[0], y: p[1] }; }

/** P44: A* with hard occupancy; only when nothing is found, once more with occupied parallel cells at a very
 *  high cost (occupiedPerM). Every such fallback is recorded in g.occFallback (→ result.occupancyFallback). */
function astar(g, sx, sy, six, siy, isGoal, goalHint, targetRoom, weights) {
  const r = astarCore(g, sx, sy, six, siy, isGoal, goalHint, targetRoom, weights);
  if (r || !g.nOcc || g.occSoft) return r;
  g.occSoft = true;
  let r2 = null;
  try { r2 = astarCore(g, sx, sy, six, siy, isGoal, goalHint, targetRoom, weights); } finally { g.occSoft = false; }
  if (r2) g.occFallback.push({ x: +sx.toFixed(2), y: +sy.toFixed(2), room: targetRoom >= 0 && g.rooms[targetRoom] ? g.rooms[targetRoom].id || null : null });
  return r2;
}
function occParallel(g, id, d) {
  const m = g.occ[id];
  if (!m) return false;
  const ang = ((Math.atan2(d[1], d[0]) % Math.PI) + Math.PI) % Math.PI;
  const b = Math.round(ang / (Math.PI / 12)) % 12;
  return !!(m & ((1 << b) | (1 << ((b + 1) % 12)) | (1 << ((b + 11) % 12))));
}
function astarCore(g, sx, sy, six, siy, isGoal, goalHint, targetRoom, weights) {
  const key = (ix, iy, h) => (iy * g.W + ix) * 4 + h;
  const gScore = new Map();
  const parent = new Map();
  const open = [];
  const dirs0 = g.dirs(g.frame[g.idx(six, siy)] || 0);
  for (let h = 0; h < 4; h++) {
    const k = key(six, siy, h);
    gScore.set(k, 0);
    parent.set(k, null);
    const pen = 0;
    heapPush(open, { f: hypot(sx - goalHint.x, sy - goalHint.y) * weights.corridorPerM, g: 0, ix: six, iy: siy, h, x: sx, y: sy, pen });
  }
  let expanded = 0;
  const CAP = 400000;
  while (open.length && expanded < CAP) {
    const cur = heapPop(open);
    expanded++;
    const ck = key(cur.ix, cur.iy, cur.h);
    if (cur.g !== gScore.get(ck)) continue;
    if (isGoal(cur.ix, cur.iy)) return { end: cur, parent, key };
    const id = g.idx(cur.ix, cur.iy);
    const f = g.frame[id] || 0;
    const dirs = g.dirs(f);
    for (let turn = -1; turn <= 1; turn++) {
      const nh = (cur.h + turn + 4) & 3;
      const turnCost = turn === 0 ? 0 : weights.turn;
      const d = dirs[nh];
      let travel = 0, nx = cur.x, ny = cur.y, nix = cur.ix, niy = cur.iy;
      let guard = 0;
      while (nix === cur.ix && niy === cur.iy && guard < 6) {
        travel += CELL;
        nx = cur.x + d[0] * travel;
        ny = cur.y + d[1] * travel;
        const c = g.cellAt(nx, ny);
        if (!c) { nix = -1; break; }
        nix = c[0]; niy = c[1];
        guard++;
      }
      if (nix < 0) continue;
      let penAdd = 0, landX = nx, landY = ny, landIx = nix, landIy = niy;
      const lid = g.idx(nix, niy);
      const blocked = g.blocked[lid], clearance = g.clear[lid];
      if (blocked) continue;
      if (clearance || !freeCell(g, nix, niy)) {
        const jump = jumpPen(g, cur.x, cur.y, d[0], d[1], weights);
        if (!jump) continue;
        penAdd = 1;
        landX = jump.x; landY = jump.y; landIx = jump.ix; landIy = jump.iy;
        travel = jump.dist;
      }
      const nid = g.idx(landIx, landIy);
      const nf = g.frame[nid] || 0;
      let kink = 0;
      if (angDist90(f, nf) > 0.5 * Math.PI / 180 && angDist90(f, nf) < Math.PI / 4) kink = weights.frameKink;
      let other = 0;
      if (g.nOcc && occParallel(g, nid, d)) {
        if (!g.occSoft) continue;                         // hard: never run along an occupied duct
        other += travel * (weights.occupiedPerM || 200);   // fallback only
      }
      if (g.nForeign && g.foreign[nid]) {
        other = travel * (weights.alongOtherPerM || 0);
        if (!g.foreign[id]) other += weights.crossOther || 0;
      }
      const stepCost = travel * g.zoneCost(nid, targetRoom) + turnCost + (penAdd ? weights.penetration : 0) + kink + other;
      const ng = cur.g + stepCost;
      const nk = key(landIx, landIy, nh);
      if (ng + 1e-6 < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, ng);
        parent.set(nk, { ix: cur.ix, iy: cur.iy, h: cur.h, x: cur.x, y: cur.y, pen: penAdd });
        const heur = hypot(landX - goalHint.x, landY - goalHint.y) * weights.corridorPerM;
        heapPush(open, { f: ng + heur, g: ng, ix: landIx, iy: landIy, h: nh, x: landX, y: landY });
      }
    }
  }
  return null;
}

function jumpPen(g, x, y, dx, dy, weights) {
  const max = (g.R * 2 + 0.8);
  let dist = CELL;
  while (dist <= max) {
    const nx = x + dx * dist, ny = y + dy * dist;
    const hit = g.crossWall(x, y, nx, ny);
    if (hit && hit.w.kind === "column") return null;
    if (hit) {
      const wlen = hypot(hit.w.dx, hit.w.dy) || 1;
      const wx = hit.w.dx / wlen, wy = hit.w.dy / wlen;
      const dot = Math.abs(dx * wx + dy * wy);
      if (dot > 0.35) return null; // not perpendicular
    }
    const c = g.cellAt(nx, ny);
    if (!c) return null;
    if (freeCell(g, c[0], c[1]) && dist > CELL * 0.8) {
      // the jump must actually cross a non-column wall
      const crossed = g.crossWall(x, y, nx, ny);
      if (!crossed || crossed.w.kind === "column") return null;
      // and must not cross a blocked polygon
      const mid = [(x + nx) / 2, (y + ny) / 2];
      if (g.blocked[g.idx(c[0], c[1])]) return null;
      return { x: g.cellCenter(c[0], c[1])[0], y: g.cellCenter(c[0], c[1])[1], ix: c[0], iy: c[1], dist };
    }
    if (g.blocked[g.idx(c[0], c[1])]) return null;
    dist += CELL * 0.5;
  }
  return null;
}

function reconstruct(found) {
  const pts = [];
  let cur = found.end;
  const k0 = found.key(cur.ix, cur.iy, cur.h);
  pts.push({ x: cur.x, y: cur.y, h: cur.h, pen: 0 });
  let p = found.parent.get(k0);
  let guard = 0;
  while (p && guard++ < 20000) {
    pts.push({ x: p.x, y: p.y, h: p.h, pen: p.pen || 0 });
    const pk = found.key(p.ix, p.iy, p.h);
    p = found.parent.get(pk);
  }
  pts.reverse();
  return pts;
}

function simplify(pts) {
  if (!pts || pts.length < 2) return [];
  const segs = [];
  let pens = 0;
  let ax = pts[0].x, ay = pts[0].y;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].pen) pens++;
    const last = i === pts.length - 1;
    const turn = !last && pts[i].h !== pts[i + 1].h;
    let kink = false;
    if (!last) {
      const dx1 = pts[i].x - ax, dy1 = pts[i].y - ay;
      const dx2 = pts[i + 1].x - pts[i].x, dy2 = pts[i + 1].y - pts[i].y;
      const l1 = Math.hypot(dx1, dy1);
      if (l1 > 0.04 && Math.abs(dx1 * dy2 - dy1 * dx2) / l1 > 0.08) kink = true;
    }
    if (turn || last || pts[i].pen || kink) {
      const bx = pts[i].x, by = pts[i].y;
      if (hypot(bx - ax, by - ay) > 0.04) segs.push({ a: [ax, ay], b: [bx, by], pen: pts[i].pen ? 1 : 0 });
      ax = bx; ay = by;
    }
  }
  // merge collinear
  const out = [];
  for (const s of segs) {
    const prev = out[out.length - 1];
    if (prev) {
      const cross = (prev.b[0] - prev.a[0]) * (s.b[1] - s.a[1]) - (prev.b[1] - prev.a[1]) * (s.b[0] - s.a[0]);
      const touch = hypot(prev.b[0] - s.a[0], prev.b[1] - s.a[1]) < 0.08;
      const plen = hypot(prev.b[0] - prev.a[0], prev.b[1] - prev.a[1]) || 1;
      if (touch && Math.abs(cross) / plen < 0.02) {
        prev.b = s.b;
        prev.pen = prev.pen || s.pen;
        continue;
      }
    }
    out.push({ a: s.a.slice(), b: s.b.slice(), pen: s.pen });
  }
  return { segs: out, pens };
}

function rasterSeg(g, a, b, set) {
  const len = hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.ceil(len / (CELL * 0.5)));
  for (let i = 0; i <= n; i++) {
    const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
    const c = g.cellAt(x, y);
    if (c) set.add(c[1] * g.W + c[0]);
  }
}

function segHitsBlocked(a, b, blocked) {
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const poly of blocked || []) {
    if (pointInPoly(mid[0], mid[1], poly)) return true;
    for (let i = 0; i < poly.length; i++) {
      if (segHit(a, b, poly[i], poly[(i + 1) % poly.length])) return true;
    }
  }
  return false;
}

function metricsOf(segments, terminals, source, g, preferred) {
  let lengthM = 0, bends = 0, penetrations = 0, corrLen = 0, prefLen = 0;
  for (const s of segments) {
    const len = hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    lengthM += len;
    const samples = Math.max(1, Math.ceil(len / 0.4));
    for (let i = 0; i < samples; i++) {
      const x = s.a[0] + (s.b[0] - s.a[0]) * (i + 0.5) / samples, y = s.a[1] + (s.b[1] - s.a[1]) * (i + 0.5) / samples;
      const c = g.cellAt(x, y);
      const bit = len / samples;
      if (c) {
        const id = g.idx(c[0], c[1]);
        const ri = g.roomOf[id];
        if (ri >= 0 && g.roomCorr[ri]) corrLen += bit;
        if (g.pref[id]) prefLen += bit;
      }
    }
  }
  const hits = [];
  for (const s of segments) {
    for (const w of g.walls || []) {
      if (w.kind === "column") continue;
      const h = segHit(s.a, s.b, w.a, w.b);
      if (!h) continue;
      const x = s.a[0] + (s.b[0] - s.a[0]) * h.t, y = s.a[1] + (s.b[1] - s.a[1]) * h.t;
      if (hits.some(p => hypot(p[0] - x, p[1] - y) < 0.3)) continue;
      hits.push([x, y]);
    }
  }
  penetrations = hits.length;
  // bends: heading change at joints
  const at = new Map();
  const k = p => p[0].toFixed(2) + "," + p[1].toFixed(2);
  for (const s of segments) {
    const ang = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
    for (const [pt, dir] of [[s.a, ang], [s.b, ang + Math.PI]]) {
      const key = k(pt);
      if (!at.has(key)) at.set(key, []);
      at.get(key).push(dir);
    }
  }
  for (const dirs of at.values()) {
    if (dirs.length < 2) continue;
    for (let i = 0; i < dirs.length; i++) for (let j = i + 1; j < dirs.length; j++) {
      let d = Math.abs(dirs[i] - dirs[j]) % Math.PI;
      if (d > Math.PI / 2) d = Math.PI - d;
      if (d > 0.4 && d < 2.2) bends++;
    }
  }
  bends = Math.round(bends / 2);
  let criticalM = 0;
  for (const t of terminals) {
    criticalM = Math.max(criticalM, pathLenTo(segments, source, t));
  }
  return {
    lengthM: +lengthM.toFixed(2),
    bends,
    penetrations,
    access: lengthM > 0 ? +(corrLen / lengthM).toFixed(3) : 0,
    preferred: lengthM > 0 ? +(prefLen / lengthM).toFixed(3) : 0,
    criticalM: +criticalM.toFixed(2),
    penPts: hits
  };
}

function pathLenTo(segments, source, term) {
  // walk unique tree from terminal back toward source by nearest connectivity
  const adj = new Map();
  const kk = p => p[0].toFixed(2) + "," + p[1].toFixed(2);
  for (const s of segments) {
    const a = kk(s.a), b = kk(s.b), len = hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ n: b, len });
    adj.get(b).push({ n: a, len });
  }
  const start = kk([term.x, term.y]), goal = kk([source.x, source.y]);
  const seen = new Set([start]);
  const q = [[start, 0]];
  for (let i = 0; i < q.length; i++) {
    const [n, d] = q[i];
    if (n === goal) return d;
    for (const e of adj.get(n) || []) if (!seen.has(e.n)) { seen.add(e.n); q.push([e.n, d + e.len]); }
  }
  return hypot(term.x - source.x, term.y - source.y);
}

// P33: plan crossings of a segment list with the other system's segments
function properCross(a, b, c, d) {
  const o3 = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const e = 1e-9;
  const d1 = o3(c, d, a), d2 = o3(c, d, b), d3 = o3(a, b, c), d4 = o3(a, b, d);
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

export function crossCount(segs, avoid) {
  if (!avoid || !avoid.length || !segs || !segs.length) return 0;
  const B = [];
  for (const s of avoid) { const a = asPt(s && s.a), b = asPt(s && s.b); if (a && b) B.push([a, b, Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1])]); }
  let n = 0;
  for (const s of segs) {
    const a = asPt(s.a), b = asPt(s.b);
    if (!a || !b) continue;
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    for (const q of B) {
      if (q[3] < x0 || q[2] > x1 || q[5] < y0 || q[4] > y1) continue;
      if (properCross(a, b, q[0], q[1])) n++;
    }
  }
  return n;
}

function rawScore(m, w) {
  return w.wLength * m.lengthM + w.wBend * m.bends + w.wPen * m.penetrations + w.wCritical * m.criticalM - w.wAccess * m.access * 10 - w.wPreferred * m.preferred * 10 + (w.wCross || 0) * (m.crossOther || 0);
}

function farOutside(s, rooms) {
  const len = hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
  if (len < 1.2 || !rooms || !rooms.length) return false;
  const mx = (s.a[0] + s.b[0]) / 2, my = (s.a[1] + s.b[1]) / 2;
  for (const r of rooms) {
    const poly = r.polygon;
    if (!poly || poly.length < 3) continue;
    if (pointInPoly(mx, my, poly)) return false;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (distPointSeg(mx, my, a[0], a[1], b[0], b[1]) < 1.2) return false;
    }
  }
  return true;
}

// A branch that ends on a trunk line is not connected until the trunk is split
// at that point. Split every near-hit in one pass and bridge with the
// perpendicular foot. Do not drag an existing joint onto another segment —
// that pulls one side of the joint away and the tree falls apart.
function weldGraph(segments) {
  const tol = 0.55;
  let segs = (segments || []).map(s => ({
    a: [+s.a[0], +s.a[1]],
    b: [+s.b[0], +s.b[1]],
    pen: s.pen || 0
  })).filter(s => hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.04);
  const verts = [];
  function take(p) {
    for (const v of verts) if (hypot(v[0] - p[0], v[1] - p[1]) <= 0.16) return v;
    const v = [p[0], p[1]];
    verts.push(v);
    return v;
  }
  segs = segs.map(s => ({ a: take(s.a), b: take(s.b), pen: s.pen }))
    .filter(s => s.a !== s.b && hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 0.04);
  const cuts = segs.map(() => []);
  const stubs = [];
  for (const v of verts) {
    let best = null;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (s.a === v || s.b === v) continue;
      const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], l2 = dx * dx + dy * dy;
      if (l2 < 1e-8) continue;
      const t = ((v[0] - s.a[0]) * dx + (v[1] - s.a[1]) * dy) / l2;
      const tc = Math.max(0, Math.min(1, t));
      const px = s.a[0] + tc * dx, py = s.a[1] + tc * dy;
      const d = hypot(v[0] - px, v[1] - py);
      if (d > tol) continue;
      if (!best || d < best.d) best = { i, t: tc, d, px, py, v };
    }
    if (!best) continue;
    if (best.d <= 0.012) {
      best.v[0] = best.px;
      best.v[1] = best.py;
    }
    if (best.t > 0.012 && best.t < 0.988) cuts[best.i].push(best);
    else if (best.d > 0.012) {
      const s = segs[best.i];
      const end = best.t < 0.5 ? s.a : s.b;
      if (hypot(best.v[0] - end[0], best.v[1] - end[1]) > 0.012) stubs.push([best.v, end]);
    }
  }
  const out = [];
  const seen = new Set();
  function push(a, b, pen) {
    if (!a || !b) return;
    if (hypot(a[0] - b[0], a[1] - b[1]) <= 0.008) return;
    const k1 = a[0].toFixed(3) + "," + a[1].toFixed(3);
    const k2 = b[0].toFixed(3) + "," + b[1].toFixed(3);
    const k = k1 < k2 ? k1 + "|" + k2 : k2 + "|" + k1;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ a: [+a[0].toFixed(3), +a[1].toFixed(3)], b: [+b[0].toFixed(3), +b[1].toFixed(3)], pen: pen || 0 });
  }
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const list = cuts[i].slice().sort((a, b) => a.t - b.t);
    let pt = 0, pp = s.a;
    for (const c of list) {
      const foot = [c.px, c.py];
      if (c.t - pt >= 0.008) {
        push(pp, foot, pt === 0 ? s.pen : 0);
        pt = c.t;
        pp = foot;
      }
      push(c.v, foot, 0);
    }
    push(pp, s.b, pt === 0 ? s.pen : 0);
  }
  for (const st of stubs) push(st[0], st[1], 0);
  return out;
}

function graphParts(segments, source, extra) {
  const kk = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
  const parent = new Map();
  function find(a) { if (parent.get(a) !== a) parent.set(a, find(parent.get(a))); return parent.get(a); }
  function uni(a, b) { a = find(a); b = find(b); if (a !== b) parent.set(b, a); }
  let sn = null, bd = Infinity;
  for (const s of segments) {
    for (const p of [s.a, s.b]) {
      const k = kk(p);
      if (!parent.has(k)) parent.set(k, k);
      const d = hypot(p[0] - source.x, p[1] - source.y);
      if (d < bd) { bd = d; sn = k; }
    }
    uni(kk(s.a), kk(s.b));
  }
  const own = new Set(parent.keys());
  // P51: pinned ducts (extra) connect what they touch but are not returned
  for (const s of extra || []) {
    for (const p of [s.a, s.b]) { const k = kk(p); if (!parent.has(k)) parent.set(k, k); const d = hypot(p[0] - source.x, p[1] - source.y); if (d < bd) { bd = d; sn = k; } }
    uni(kk(s.a), kk(s.b));
  }
  const root = sn ? find(sn) : null;
  const keep = segments.filter(s => root && find(kk(s.a)) === root);
  let parts = 0;
  const seen = new Set();
  for (const k of own) {
    const r = find(k);
    if (seen.has(r)) continue;
    seen.add(r);
    parts++;
  }
  return { keep, parts, root, srcDist: bd };
}

/** P51: pinned ducts of the run (input.fixedSegs [{ id, a, b, w }]) grouped into connected runs with their end nodes. */
function fixedRuns(input) {
  const kk = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
  const segs = [];
  for (const s of input.fixedSegs || []) { const a = asPt(s && s.a), b = asPt(s && s.b); if (a && b && hypot(b[0] - a[0], b[1] - a[1]) > 0.01) segs.push({ id: s.id || null, a, b, w: +s.w || 0 }); }
  const parent = new Map();
  const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  for (const s of segs) for (const p of [s.a, s.b]) if (!parent.has(kk(p))) parent.set(kk(p), kk(p));
  for (const s of segs) { const x = find(kk(s.a)), y = find(kk(s.b)); if (x !== y) parent.set(y, x); }
  const byRoot = new Map(), comps = [];
  for (const s of segs) {
    const r = find(kk(s.a));
    if (!byRoot.has(r)) { byRoot.set(r, comps.length); comps.push({ ids: [], anchors: [], keys: new Set(), failed: false }); }
    const ci = byRoot.get(r), c = comps[ci];
    s.comp = ci;
    if (s.id) c.ids.push(s.id);
    for (const p of [s.a, s.b]) if (!c.keys.has(kk(p))) { c.keys.add(kk(p)); c.anchors.push(p.slice()); }
  }
  return { segs, comps };
}
/** P51: new pieces that end next to a pinned end node (≤ 0.25 m) end exactly on it, so they connect there. */
/** P51: the trunk polyline goes through a pinned run lying along it (both ends ≤ 1 m from the line): the points in
 *  between are replaced by the run's two ends, and that pair is a jump (index i → i+1) the trunk does not route. */
function trunkThroughFixed(pts, fixed) {
  const jumps = new Set();
  if (!fixed || !fixed.comps.length) return jumps;
  for (const comp of fixed.comps) {
    const deg = new Map(), kk = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
    for (const s of fixed.segs) if (fixed.comps[s.comp] === comp) for (const p of [s.a, s.b]) deg.set(kk(p), (deg.get(kk(p)) || 0) + 1);
    const ends = comp.anchors.filter(p => deg.get(kk(p)) === 1);
    if (ends.length !== 2) continue;
    const proj = p => {
      let best = null, acc = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const q = projectPoint(p[0], p[1], pts[i], pts[i + 1]), L = hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        const d = hypot(p[0] - q[0], p[1] - q[1]);
        if (!best || d < best.d) best = { d, s: acc + hypot(q[0] - pts[i][0], q[1] - pts[i][1]) };
        acc += L;
      }
      return best;
    };
    const pa = proj(ends[0]), pb = proj(ends[1]);
    if (!pa || !pb || pa.d > 1 || pb.d > 1 || Math.abs(pa.s - pb.s) < 0.5) continue;
    const [e0, e1, s0, s1] = pa.s <= pb.s ? [ends[0], ends[1], pa.s, pb.s] : [ends[1], ends[0], pb.s, pa.s];
    const keep = [], cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    let at = -1;
    for (let i = 0; i < pts.length; i++) {
      if (cum[i] > s0 && cum[i] < s1) continue;
      if (at < 0 && cum[i] >= s1) { at = keep.length; keep.push(e0.slice(), e1.slice()); }
      keep.push(pts[i]);
    }
    if (at < 0) { at = keep.length; keep.push(e0.slice(), e1.slice()); }
    // shift existing jumps that sit after the insert point
    const old = [...jumps]; jumps.clear();
    pts.length = 0; for (const p of keep) pts.push(p);
    for (const j of old) jumps.add(j); // earlier comps: indices recomputed below by position
    jumps.add(at);
  }
  // recompute jump indices by matching consecutive anchor pairs (robust to the re-indexing above)
  const out = new Set();
  for (let i = 0; i < pts.length - 1; i++) for (const comp of fixed.comps) {
    const has = p => comp.anchors.some(q => hypot(q[0] - p[0], q[1] - p[1]) < 1e-6);
    if (has(pts[i]) && has(pts[i + 1])) out.add(i);
  }
  return out;
}
function snapAnchors(segs, anchors, tol) {
  if (!anchors || !anchors.length) return;
  for (const s of segs) for (const k of ["a", "b"]) {
    const p = s[k];
    let best = null, bd = tol || 0.3;
    for (const q of anchors) { const d = hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = q; } }
    if (best) s[k] = [best[0], best[1]];
  }
}
/** P51: a pinned end node is one goal cell (not 3×3: a branch must not stop inside the pinned duct). */
function anchorCell(g, p, tree) {
  const c = g.cellAt(p[0], p[1]);
  if (!c) return;
  if (freeCell(g, c[0], c[1])) tree.add(c[1] * g.W + c[0]);
  else { const f = nearestFree(g, p[0], p[1], 0.4); if (f) tree.add(f.iy * g.W + f.ix); else rasterPoint(g, p[0], p[1], tree); }
}
function onSeg(p, f) {
  const q = projectPoint(p[0], p[1], f.a, f.b);
  return hypot(p[0] - q[0], p[1] - q[1]) < 0.06;
}

function componentMap(segments) {
  const parent = new Map();
  const pts = new Map();
  function find(a) { if (parent.get(a) !== a) parent.set(a, find(parent.get(a))); return parent.get(a); }
  function uni(a, b) { a = find(a); b = find(b); if (a !== b) parent.set(b, a); }
  const kk = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
  for (const s of segments) {
    for (const p of [s.a, s.b]) {
      const k = kk(p);
      if (!parent.has(k)) { parent.set(k, k); pts.set(k, p); }
    }
    uni(kk(s.a), kk(s.b));
  }
  return { find, pts, kk };
}

function reattachLoose(g, segments, weights, source, blocked, extra, anchors) {
  for (let pass = 0; pass < 4; pass++) {
    const noded = weldGraph(segments);
    snapAnchors(noded, anchors || []);
    const parted = graphParts(noded, source, extra);
    if (parted.parts <= 1) {
      segments.length = 0;
      for (const s of noded) segments.push(s);
      return;
    }
    const rootSegs = parted.keep;
    const tree = new Set();
    rasterPoint(g, source.x, source.y, tree);
    for (const s of rootSegs) rasterSeg(g, s.a, s.b, tree);
    for (const p of anchors || []) anchorCell(g, p, tree);
    const { find, pts } = componentMap(noded);
    // P51: the root is what graphParts keeps (it may reach parts through pinned ducts)
    const kk0 = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
    const rootKeys = new Set();
    for (const s of rootSegs) { rootKeys.add(kk0(s.a)); rootKeys.add(kk0(s.b)); }
    if (!rootKeys.size) return;
    const rootFinds = new Set([...pts.keys()].filter(k => rootKeys.has(k)).map(k => find(k)));
    const loose = new Map();
    for (const [k, p] of pts) {
      if (rootFinds.has(find(k))) continue;
      if (!loose.has(find(k))) loose.set(find(k), []);
      loose.get(find(k)).push(p);
    }
    const cands = [];
    for (const arr of loose.values()) {
      let gap = Infinity, from = null, goal = null;
      for (const p of arr) {
        let best = null, d0 = Infinity;
        for (const s of rootSegs) {
          const q = projectPoint(p[0], p[1], s.a, s.b);
          const d = hypot(p[0] - q[0], p[1] - q[1]);
          if (d < d0) { d0 = d; best = { x: q[0], y: q[1] }; }
        }
        if (best && d0 < gap) { gap = d0; from = p; goal = best; }
      }
      if (from && gap > 0.04 && gap <= 12) cands.push({ gap, from, goal });
    }
    cands.sort((a, b) => a.gap - b.gap);
    let progressed = false;
    for (const c of cands) {
      const cell = g.cellAt(c.from[0], c.from[1]);
      let start = null;
      if (cell && !g.blocked[g.idx(cell[0], cell[1])]) start = { ix: cell[0], iy: cell[1], x: c.from[0], y: c.from[1] };
      else start = nearestFree(g, c.from[0], c.from[1], 1);
      if (!start || tree.has(start.iy * g.W + start.ix)) continue;
      const found = astar(g, start.x, start.y, start.ix, start.iy, (ix, iy) => tree.has(iy * g.W + ix), c.goal, -1, weights);
      if (!found) continue;
      const path = reconstruct(found);
      if (path.length < 2) continue;
      const sim = simplify(path);
      const add = sim.segs || [];
      if (!add.length) continue;
      if (blocked && add.some(s => segHitsBlocked(s.a, s.b, blocked))) continue;
      for (const s of add) segments.push(s);
      progressed = true;
      break;
    }
    if (!progressed) {
      segments.length = 0;
      for (const s of noded) segments.push(s);
      return;
    }
  }
  const done = weldGraph(segments);
  segments.length = 0;
  for (const s of done) segments.push(s);
}

function asPt(p) {
  if (!p) return null;
  const x = p.x != null ? +p.x : +p[0];
  const y = p.y != null ? +p.y : +p[1];
  if (!isFinite(x) || !isFinite(y)) return null;
  return [x, y];
}

function adoptPath(g, found, tree, segments, treeSegs, srcFree) {
  const pts = reconstruct(found);
  if (pts.length < 2) return;
  const end = pts[pts.length - 1];
  const join = nearestTreePoint(end.x, end.y, treeSegs, srcFree);
  orthoAttach(pts, join.point);
  const sim = simplify(pts);
  for (const s of sim.segs || []) {
    segments.push(s);
    treeSegs.push(s);
    rasterSeg(g, s.a, s.b, tree);
  }
}

function linkToTree(g, x, y, tree, segments, treeSegs, srcFree, weights) {
  const A = nearestFree(g, x, y, 2.4);
  if (!A) return false;
  if (tree.has(A.iy * g.W + A.ix)) { rasterPoint(g, A.x, A.y, tree); return true; }
  const hint = nearestTreePoint(A.x, A.y, treeSegs, srcFree);
  const isGoal = (ix, iy) => tree.has(iy * g.W + ix);
  const found = astar(g, A.x, A.y, A.ix, A.iy, isGoal, hint.point, -1, weights);
  if (!found) return false;
  adoptPath(g, found, tree, segments, treeSegs, srcFree);
  return true;
}

function linkPair(g, a, b, tree, segments, treeSegs, srcFree, weights) {
  const A = nearestFree(g, a[0], a[1], 2.4);
  const B = nearestFree(g, b[0], b[1], 2.4);
  if (!A || !B) return false;
  if (A.ix === B.ix && A.iy === B.iy) { rasterPoint(g, A.x, A.y, tree); return true; }
  const isGoal = (ix, iy) => (ix === B.ix && iy === B.iy) || (tree.has(iy * g.W + ix) && hypot(g.cellCenter(ix, iy)[0] - B.x, g.cellCenter(ix, iy)[1] - B.y) < 0.45);
  const found = astar(g, A.x, A.y, A.ix, A.iy, isGoal, { x: B.x, y: B.y }, -1, weights);
  if (!found) return linkToTree(g, b[0], b[1], tree, segments, treeSegs, srcFree, weights);
  adoptPath(g, found, tree, segments, treeSegs, srcFree);
  rasterPoint(g, B.x, B.y, tree);
  return true;
}

function seedTrunk(g, input, tree, segments, treeSegs, srcFree, weights) {
  const pts = [];
  for (const p of input.trunk) {
    const q = asPt(p);
    if (!q) continue;
    if (pts.length && hypot(pts[pts.length - 1][0] - q[0], pts[pts.length - 1][1] - q[1]) < 0.35) continue;
    pts.push(q);
  }
  if (pts.length < 2) return;
  const jumps = trunkThroughFixed(pts, fixedRuns(input));
  // Outside the rooms is never cheap for a trunk: that is how trunks ended up
  // running outside the building footprint.
  const outside = Math.max(weights.otherPerM, weights.roomPerM) * 6;
  const w = input.trunkMode === "along"
    ? { ...weights, roomPerM: weights.corridorPerM, otherPerM: outside, targetPerM: weights.corridorPerM }
    : { ...weights, otherPerM: outside };
  let bestI = 0, bd = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = hypot(pts[i][0] - srcFree.x, pts[i][1] - srcFree.y);
    if (d < bd) { bd = d; bestI = i; }
  }
  linkToTree(g, pts[bestI][0], pts[bestI][1], tree, segments, treeSegs, srcFree, w);
  // P51: a stretch of the trunk that a pinned run already covers is not routed again (the pinned run is that piece)
  const jump = (i, j) => jumps.has(Math.min(i, j));
  for (let i = bestI; i < pts.length - 1; i++) { if (jump(i, i + 1)) { rasterPoint(g, pts[i + 1][0], pts[i + 1][1], tree); continue; } linkPair(g, pts[i], pts[i + 1], tree, segments, treeSegs, srcFree, w); }
  for (let i = bestI; i > 0; i--) { if (jump(i, i - 1)) { rasterPoint(g, pts[i - 1][0], pts[i - 1][1], tree); continue; } linkPair(g, pts[i], pts[i - 1], tree, segments, treeSegs, srcFree, w); }
}

const SKIP_ROOM = /flur|\bgang\b|korridor|corridor|hallway|lobby|diele|foyer|halle|treppe|stair|lift|aufzug|schacht|shaft|\bkern\b|\bcore\b/i;

function cellInRoom(g, ri, x, y) {
  const poly = g.rooms[ri].polygon;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  const ix0 = Math.max(0, Math.floor((x0 - g.minX) / CELL)), iy0 = Math.max(0, Math.floor((y0 - g.minY) / CELL));
  const ix1 = Math.min(g.W - 1, Math.floor((x1 - g.minX) / CELL)), iy1 = Math.min(g.H - 1, Math.floor((y1 - g.minY) / CELL));
  let best = null, bd = Infinity, soft = null, sd = Infinity;
  const step = (ix1 - ix0) * (iy1 - iy0) > 4000 ? 2 : 1;
  for (let iy = iy0; iy <= iy1; iy += step) for (let ix = ix0; ix <= ix1; ix += step) {
    const id = g.idx(ix, iy);
    if (g.roomOf[id] !== ri || g.blocked[id]) continue;
    const p = g.cellCenter(ix, iy);
    const d = hypot(p[0] - x, p[1] - y);
    if (!g.clear[id] && d < bd) { bd = d; best = { ix, iy, x: p[0], y: p[1] }; }
    if (d < sd) { sd = d; soft = { ix, iy, x: p[0], y: p[1] }; }
  }
  return best || soft;
}

function collectTargets(g, input, source, targets, unreachable) {
  const terms = input.terminals || [];
  const anchors = [];
  for (let ri = 0; ri < g.rooms.length; ri++) {
    if (!g.roomCorr[ri]) continue;
    const poly = g.rooms[ri].polygon;
    let cx = 0, cy = 0;
    for (const p of poly) { cx += p[0]; cy += p[1]; }
    anchors.push([cx / poly.length, cy / poly.length]);
  }
  const seen = new Set();
  const failed = new Set();
  for (const id of input.targets || []) {
    const ri = g.rooms.findIndex(r => r.id === id || String(r.id) === String(id) || String(r.no) === String(id));
    if (ri < 0) continue;
    const room = g.rooms[ri];
    const hits = terms.filter(t => String(t.roomId) === String(room.id) || String(t.roomId) === String(room.no) || String(t.no) === String(room.no) || String(t.no) === String(room.id));
    // corridors / foyers are lanes, not targets - unless terminals were placed in them on purpose (entrance hall)
    if (!hits.length && (isCorr(room) || SKIP_ROOM.test(`${room.use || ""} ${room.name || ""} ${room.category || ""}`))) continue;
    const pushFail = () => { if (!failed.has(room.id)) { failed.add(room.id); unreachable.push(room.id); if (input.__why) input.__why[room.id] = "no free spot in the room"; } };
    if (hits.length) {
      for (const t of hits) {
        const key = (+t.x).toFixed(2) + "," + (+t.y).toFixed(2);
        if (seen.has(key)) continue;
        seen.add(key);
        const cell = cellInRoom(g, ri, +t.x, +t.y) || nearestFree(g, +t.x, +t.y, 1.8);
        if (!cell) { pushFail(); continue; }
        targets.push({ room, ri, ...cell, tx: +t.x, ty: +t.y, far: hypot(cell.x - source.x, cell.y - source.y) });
      }
    } else {
      let aim = null, ad = Infinity;
      const poly = room.polygon;
      let cx = 0, cy = 0;
      for (const p of poly) { cx += p[0]; cy += p[1]; }
      cx /= poly.length; cy /= poly.length;
      const refs = anchors.length ? anchors : [[source.x, source.y]];
      for (const a of refs) {
        const d = hypot(cx - a[0], cy - a[1]);
        if (d < ad) { ad = d; aim = a; }
      }
      // point inside the room, toward the corridor (or the source)
      const tx = cx + (aim[0] - cx) * 0.65, ty = cy + (aim[1] - cy) * 0.65;
      const cell = cellInRoom(g, ri, tx, ty) || cellInRoom(g, ri, cx, cy);
      if (!cell) { pushFail(); continue; }
      targets.push({ room, ri, ...cell, far: hypot(cell.x - source.x, cell.y - source.y) });
    }
  }
}

function boxOf(poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of poly) {
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
  }
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}

function buildingBox(rooms) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rooms || []) for (const p of r.polygon || []) {
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
  }
  if (!isFinite(x0)) return null;
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

function sampleLine(x0, y0, x1, y1, step) {
  const len = hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.round(len / step));
  const out = [];
  for (let i = 0; i <= n; i++) out.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]);
  return out;
}

function insideAny(rooms, x, y) {
  for (const r of rooms || []) if (r.polygon && pointInPoly(x, y, r.polygon)) return true;
  return false;
}

function pullInside(rooms, x, y, cx, cy) {
  if (insideAny(rooms, x, y)) return [x, y];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    const px = x + (cx - x) * t, py = y + (cy - y) * t;
    if (insideAny(rooms, px, py)) return [px, py];
  }
  return null;
}

function corridorPolyline(input) {
  const src = input.source || { x: 0, y: 0 };
  const lines = [];
  // only corridors this job can use: not a blocked stair hall, and lined by at
  // least one target room (a trunk into a corridor it cannot reach went round
  // the outside of the building)
  const ids = new Set((input.targets || []).map(String));
  const tBoxes = (input.rooms || []).filter(r => r.polygon && r.polygon.length >= 3 && (ids.has(String(r.id)) || ids.has(String(r.no)))).map(r => boxOf(r.polygon));
  const lined = (b) => {
    if (!tBoxes.length) return true;
    return tBoxes.some(t => {
      const ox = Math.min(b.x1, t.x1) - Math.max(b.x0, t.x0), oy = Math.min(b.y1, t.y1) - Math.max(b.y0, t.y0);
      return (ox > 1 && oy > -1.2) || (oy > 1 && ox > -1.2);
    });
  };
  // P26: the job's own wing. With two shafts (zone split) a corridor whose
  // axis lies outside the target rooms' extent (a central foyer between the
  // wings) is not this job's trunk: each shaft drops into its own wing.
  let T = null;
  for (const t of tBoxes) T = T ? { x0: Math.min(T.x0, t.x0), y0: Math.min(T.y0, t.y0), x1: Math.max(T.x1, t.x1), y1: Math.max(T.y1, t.y1) } : { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1 };
  const ownWing = (b) => {
    if (!T) return true;
    return b.w >= b.h ? (b.cy >= T.y0 - 0.3 && b.cy <= T.y1 + 0.3) : (b.cx >= T.x0 - 0.3 && b.cx <= T.x1 + 0.3);
  };
  for (const r of input.rooms || []) {
    if (!isCorr(r) || !r.polygon || r.polygon.length < 3) continue;
    const b = boxOf(r.polygon);
    if (Math.max(b.w, b.h) < 1.5) continue;
    if (!ownWing(b)) continue;
    if ((input.blocked || []).some(poly => pointInPoly(b.cx, b.cy, poly))) continue;
    if (!lined(b)) continue;
    if (b.w >= b.h) lines.push([[b.x0 + Math.min(0.45, b.w * 0.08), b.cy], [b.x1 - Math.min(0.45, b.w * 0.08), b.cy]]);
    else lines.push([[b.cx, b.y0 + Math.min(0.45, b.h * 0.08)], [b.cx, b.y1 - Math.min(0.45, b.h * 0.08)]]);
  }
  if (!lines.length) return null;
  const used = new Set();
  let cx = src.x, cy = src.y;
  const poly = [];
  while (used.size < lines.length) {
    let best = -1, bd = 1e9, flip = false;
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i)) continue;
      const a = lines[i][0], b = lines[i][1];
      const da = hypot(a[0] - cx, a[1] - cy), db = hypot(b[0] - cx, b[1] - cy);
      if (Math.min(da, db) < bd) { bd = Math.min(da, db); best = i; flip = db < da; }
    }
    if (best < 0) break;
    used.add(best);
    const a = flip ? lines[best][1] : lines[best][0];
    const b = flip ? lines[best][0] : lines[best][1];
    for (const p of sampleLine(a[0], a[1], b[0], b[1], 4)) {
      if (!poly.length || hypot(poly[poly.length - 1][0] - p[0], poly[poly.length - 1][1] - p[1]) > 0.3) poly.push(p);
    }
    cx = b[0]; cy = b[1];
  }
  return poly.length >= 2 ? poly : null;
}

function facadePolyline(input, which) {
  const rooms = input.rooms || [];
  const b = buildingBox(rooms);
  if (!b || b.w < 3 || b.h < 2) return null;
  const src = input.source || { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const horiz = b.w >= b.h;
  const inset = 0.75;
  const edges = horiz
    ? [
      { d: Math.abs(src.y - b.y0), pts: sampleLine(b.x0 + 0.6, b.y0 + inset, b.x1 - 0.6, b.y0 + inset, 3.2) },
      { d: Math.abs(src.y - b.y1), pts: sampleLine(b.x0 + 0.6, b.y1 - inset, b.x1 - 0.6, b.y1 - inset, 3.2) }
    ]
    : [
      { d: Math.abs(src.x - b.x0), pts: sampleLine(b.x0 + inset, b.y0 + 0.6, b.x0 + inset, b.y1 - 0.6, 3.2) },
      { d: Math.abs(src.x - b.x1), pts: sampleLine(b.x1 - inset, b.y0 + 0.6, b.x1 - inset, b.y1 - 0.6, 3.2) }
    ];
  edges.sort((a, c) => a.d - c.d);
  const e = edges[which === "far" ? 1 : 0];
  if (!e) return null;
  const out = [];
  for (const p of e.pts) {
    const q = pullInside(rooms, p[0], p[1], cx, cy);
    if (!q) continue;
    if (!out.length || hypot(out[out.length - 1][0] - q[0], out[out.length - 1][1] - q[1]) > 0.45) out.push(q);
  }
  return out.length >= 2 ? out : null;
}

function roomsPolyline(input) {
  const ids = new Set((input.targets || []).map(String));
  const pool = (input.rooms || []).filter(r => r.polygon && r.polygon.length >= 3 && !isCorr(r) && !SKIP_ROOM.test(`${r.use || ""} ${r.name || ""} ${r.category || ""}`));
  const picked = pool.filter(r => ids.has(String(r.id)) || ids.has(String(r.no)));
  const list = (picked.length ? picked : pool).map(r => ({ b: boxOf(r.polygon) }));
  const b = buildingBox(picked.length ? picked : pool);
  if (!b || list.length < 2) return null;
  const horiz = b.w >= b.h;
  const mid = horiz ? (b.y0 + b.y1) / 2 : (b.x0 + b.x1) / 2;
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  function band(pred) {
    const sub = list.filter(pred);
    if (!sub.length) return [];
    if (horiz) {
      const ys = sub.map(s => s.b.cy).sort((a, c) => a - c);
      const y = ys[ys.length >> 1];
      const x0 = Math.min(...sub.map(s => s.b.x0)) + 0.4;
      const x1 = Math.max(...sub.map(s => s.b.x1)) - 0.4;
      if (x1 - x0 < 2) return [];
      const out = [];
      for (const p of sampleLine(x0, y, x1, y, 3.2)) {
        const q = pullInside(input.rooms, p[0], p[1], cx, cy) || p;
        if (!out.length || hypot(out[out.length - 1][0] - q[0], out[out.length - 1][1] - q[1]) > 0.4) out.push(q);
      }
      return out;
    }
    const xs = sub.map(s => s.b.cx).sort((a, c) => a - c);
    const x = xs[xs.length >> 1];
    const y0 = Math.min(...sub.map(s => s.b.y0)) + 0.4;
    const y1 = Math.max(...sub.map(s => s.b.y1)) - 0.4;
    if (y1 - y0 < 2) return [];
    return sampleLine(x, y0, x, y1, 3.2);
  }
  const south = band(s => (horiz ? s.b.cy : s.b.cx) <= mid);
  const north = band(s => (horiz ? s.b.cy : s.b.cx) > mid);
  const src = input.source || { x: cx, y: cy };
  if (south.length && north.length) {
    return horiz
      ? [...south, [src.x, south[0][1]], [src.x, north[0][1]], ...north]
      : [...south, [south[0][0], src.y], [north[0][0], src.y], ...north];
  }
  const one = south.length >= 2 ? south : north;
  return one.length >= 2 ? one : null;
}

function centralSource(input) {
  const poly = input.freeShaft;
  if (!poly || poly.length < 3) return null;
  const ids = new Set((input.targets || []).map(String));
  let cx = 0, cy = 0, n = 0;
  for (const r of input.rooms || []) {
    if (isCorr(r)) continue;
    if (!ids.has(String(r.id)) && !ids.has(String(r.no))) continue;
    const b = boxOf(r.polygon);
    cx += b.cx; cy += b.cy; n++;
  }
  if (!n) return null;
  cx /= n; cy /= n;
  const src = input.source || { x: cx, y: cy };
  if (hypot(src.x - cx, src.y - cy) < 6) return null;
  const b = boxOf(poly);
  let best = null, bd = Infinity;
  for (let y = b.y0; y <= b.y1; y += 0.45) for (let x = b.x0; x <= b.x1; x += 0.45) {
    if (!pointInPoly(x, y, poly)) continue;
    const d = hypot(x - cx, y - cy);
    if (d < bd) { bd = d; best = { x, y }; }
  }
  if (!best) return null;
  if (hypot(src.x - cx, src.y - cy) - hypot(best.x - cx, best.y - cy) < 3) return null;
  return best;
}

function occCells(result) {
  const set = new Set();
  for (const s of result.segments || []) {
    const len = hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const n = Math.max(1, Math.ceil(len / 1.6));
    for (let i = 0; i <= n; i++) {
      const x = s.a[0] + (s.b[0] - s.a[0]) * i / n;
      const y = s.a[1] + (s.b[1] - s.a[1]) * i / n;
      set.add(Math.round(x) + "," + Math.round(y));
    }
  }
  return set;
}

function overlapFrac(a, b) {
  if (!a || !b || !a.size || !b.size) return 0;
  const small = a.size < b.size ? a : b;
  const big = small === a ? b : a;
  let n = 0;
  for (const k of small) if (big.has(k)) n++;
  return n / small.size;
}

function mostlyOrtho(result, tolDeg) {
  if (orthogonalEnough(result, tolDeg)) return true;
  for (const s of result.segments) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    if (Math.abs(dx) > 0.25 && Math.abs(dy) > 0.25 && hypot(dx, dy) > 1.4) return false;
  }
  return true;
}

export function routeTree(input, weightOverride) {
  const weights = { ...DEFAULT_WEIGHTS, ...(input.weights || {}), ...(weightOverride || {}) };
  const g = buildGrid(input, weights);
  const srcFree = nearestFree(g, input.source.x, input.source.y, 2);
  if (!srcFree) {
    return { segments: [], tees: [], terminals: [], unreachable: (input.targets || []).slice(), metrics: { lengthM: 0, bends: 0, penetrations: 0, access: 0, preferred: 0, criticalM: 0 } };
  }
  const source = { x: input.source.x, y: input.source.y };
  const tree = new Set();
  rasterPoint(g, srcFree.x, srcFree.y, tree);
  const segments = [];
  const tees = [];
  const terminals = [];
  const unreachable = [];
  const treeSegs = [];
  if (input.trunk && input.trunk.length >= 2) seedTrunk(g, input, tree, segments, treeSegs, srcFree, weights);
  if (input.terminals && input.terminals.length && segments.length > 1) {
    // one straight trunk run per leg: no stray joints for T-offs to snap onto
    const merged = mergeCollinear(segments);
    segments.length = 0; treeSegs.length = 0;
    for (const s of merged) { segments.push(s); treeSegs.push(s); }
  }
  const trunkSegs = segments.length;
  const targets = [];
  const why = {};
  input.__why = why;
  const branched = (input.trunk && input.trunk.length >= 2) || (input.terminals && input.terminals.length);
  if (branched) collectTargets(g, input, source, targets, unreachable);
  else for (const id of input.targets || []) {
    const ri = g.rooms.findIndex(r => r.id === id || r.no === id || String(r.id) === String(id));
    if (ri < 0) { unreachable.push(id); continue; }
    const poly = g.rooms[ri].polygon;
    let cx = 0, cy = 0;
    for (const p of poly) { cx += p[0]; cy += p[1]; }
    cx /= poly.length; cy /= poly.length;
    // terminal: free cell inside the room, biased toward the source
    let best = null, bd = Infinity;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
    const ix0 = Math.max(0, Math.floor((x0 - g.minX) / CELL)), iy0 = Math.max(0, Math.floor((y0 - g.minY) / CELL));
    const ix1 = Math.min(g.W - 1, Math.floor((x1 - g.minX) / CELL)), iy1 = Math.min(g.H - 1, Math.floor((y1 - g.minY) / CELL));
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      if (g.roomOf[g.idx(ix, iy)] !== ri || !freeCell(g, ix, iy)) continue;
      const p = g.cellCenter(ix, iy);
      const d = hypot(p[0] - source.x, p[1] - source.y);
      if (d < bd) { bd = d; best = { ix, iy, x: p[0], y: p[1] }; }
    }
    if (!best) { unreachable.push(g.rooms[ri].id); continue; }
    targets.push({ room: g.rooms[ri], ri, ...best, far: bd });
  }
  targets.sort((a, b) => b.far - a.far);
  const combMode = !!(input.terminals && input.terminals.length);
  const combSegs = [];
  const trunkList = segments.slice(0, trunkSegs);
  // P51: pinned runs are fixed existing pieces of this tree: linked once to the tree at the anchor nearest the
  // source (unless they start at the source), then every end node is a place where new branches may connect.
  const fixed = fixedRuns(input);
  const fixedFail = [];
  for (const comp of fixed.comps) {
    let near = null, nd = Infinity;
    for (const p of comp.anchors) { const d = Math.min(hypot(p[0] - srcFree.x, p[1] - srcFree.y), hypot(p[0] - source.x, p[1] - source.y)); if (d < nd) { nd = d; near = p; } }
    let ok = nd < 0.6;
    if (!ok && near && nearestFree(g, near[0], near[1], 0.4)) ok = linkToTree(g, near[0], near[1], tree, segments, treeSegs, srcFree, weights);
    if (!ok) { fixedFail.push({ ids: comp.ids, x: near ? +near[0].toFixed(2) : null, y: near ? +near[1].toFixed(2) : null, why: "no free path from the shaft to the pinned run" }); comp.failed = true; continue; }
    for (const p of comp.anchors) { anchorCell(g, p, tree); treeSegs.push({ a: p.slice(), b: p.slice(), pen: 0 }); }
  }
  const anchors = fixed.comps.filter(c => !c.failed).flatMap(c => c.anchors);
  if (combMode) {
    const groups = new Map();
    for (const t of targets) {
      if (t.tx == null) { t.tx = t.x; t.ty = t.y; }
      if (!groups.has(t.ri)) groups.set(t.ri, []);
      groups.get(t.ri).push(t);
    }
    const order = [...groups.values()].sort((a, b) => Math.max(...b.map(t => t.far)) - Math.max(...a.map(t => t.far)));
    const laneNum = input.lane && typeof input.lane === "object" ? (+input.lane.sign || +input.lane.y || +input.lane.x || 0) : (+input.lane || 0);
    const laneSign = laneNum >= 0 ? 1 : -1;
    g.avoid = (input.avoidPts || []).map(asPt).filter(Boolean);
    g.joints = [];
    for (const s of segments) g.joints.push(s.a, s.b);
    for (const group of order) {
      const ri = group[0].ri, room = group[0].room;
      const c0 = g.cellAt(group[0].tx, group[0].ty);
      const ax = frameAxes(c0 ? g.frame[g.idx(c0[0], c0[1])] : (g.dominants[0] || 0));
      let comb = [], S = null, path = null;
      if (group.length >= 2) {
        let cx = 0, cy = 0;
        for (const t of group) { cx += t.tx; cy += t.ty; }
        cx /= group.length; cy /= group.length;
        const tp = nearestTreePoint(cx, cy, trunkList.length ? trunkList : treeSegs, srcFree).point;
        const built = buildComb(group, ax, [tp.x, tp.y], laneSign);
        if (trunkList.length) {
          // P33: with the other system known, take the feed that crosses it least
          const coop = (input.avoidSegs || []).length > 0;
          let bestX = Infinity;
          for (const c of built.cands) {
            if (!c.dir) continue;
            const r = rayToTrunk(g, c.S, c.dir, trunkList, ri);
            if (!r) continue;
            if (!coop) { path = [c.S, r.hit]; S = c.S; comb = c.segs(); break; }
            const segsC = c.segs();
            const x = crossCount([{ a: c.S, b: r.hit }, ...segsC], input.avoidSegs);
            if (x < bestX) { bestX = x; path = [c.S, r.hit]; S = c.S; comb = segsC; if (!x) break; }
          }
          if (!path) for (const c of built.cands) {
            const p = feedPath(g, c.S, trunkList, ri, built.ax);
            if (p) { path = p; S = c.S; comb = c.segs(); break; }
          }
        }
        if (!path) { S = built.cands[0].S; comb = built.cands[0].segs(); }
      } else {
        S = [group[0].tx, group[0].ty];
        path = trunkList.length ? feedPath(g, S, trunkList, ri, ax) : null;
      }
      if (path) {
        for (let i = 0; i < path.length - 1; i++) {
          const s = { a: path[i].slice(), b: path[i + 1].slice(), pen: 0 };
          segments.push(s); treeSegs.push(s); rasterSeg(g, s.a, s.b, tree);
          g.joints.push(s.a, s.b);
        }
      } else {
        const c = g.cellAt(S[0], S[1]);
        let start = c && !g.blocked[g.idx(c[0], c[1])] ? { ix: c[0], iy: c[1], x: S[0], y: S[1] } : null;
        if (!start) start = nearestFree(g, S[0], S[1], 1.8);
        let ok = false;
        if (start) {
          const hint = nearestTreePoint(start.x, start.y, treeSegs, srcFree);
          const found = astar(g, start.x, start.y, start.ix, start.iy, (ix, iy) => tree.has(iy * g.W + ix), hint.point, ri, weights);
          const pts = found ? reconstruct(found) : [];
          if (pts.length >= 2) {
            const end = pts[pts.length - 1];
            orthoAttach(pts, nearestTreePoint(end.x, end.y, treeSegs, srcFree).point);
            const sim = simplify(pts);
            if (hypot(start.x - S[0], start.y - S[1]) > 0.02) {
              const mid = [start.x, S[1]];
              for (const s of [{ a: [S[0], S[1]], b: mid, pen: 0 }, { a: mid, b: [start.x, start.y], pen: 0 }]) if (hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.01) segments.push(s);
            }
            for (const s of sim.segs) { segments.push(s); treeSegs.push(s); rasterSeg(g, s.a, s.b, tree); }
            ok = true;
          }
        }
        if (!ok) {
          if (!unreachable.includes(room.id)) unreachable.push(room.id);
          why[room.id] = why[room.id] || "no path past walls or blocked areas";
          continue;
        }
      }
      for (const s of comb) combSegs.push(s);
      for (const t of group) terminals.push({ roomId: t.room.id, no: t.room.no, x: +(+t.tx).toFixed(3), y: +(+t.ty).toFixed(3) });
    }
  }
  for (const t of (combMode ? [] : targets)) {
    const hint = nearestTreePoint(t.x, t.y, treeSegs, srcFree);
    const isGoal = (ix, iy) => tree.has(iy * g.W + ix);
    const found = astar(g, t.x, t.y, t.ix, t.iy, isGoal, hint.point, t.ri, weights);
    if (!found) { unreachable.push(t.room.id); why[t.room.id] = why[t.room.id] || "no path past walls or blocked areas"; continue; }
    const pts = reconstruct(found);
    if (pts.length < 2) { unreachable.push(t.room.id); why[t.room.id] = why[t.room.id] || "no path past walls or blocked areas"; continue; }
    const end = pts[pts.length - 1];
    const join = nearestTreePoint(end.x, end.y, treeSegs, srcFree);
    orthoAttach(pts, join.point);
    const sim = simplify(pts);
    for (const s of sim.segs) {
      if (segHitsBlocked(s.a, s.b, input.blocked)) { /* drop illegal later */ }
      segments.push(s);
      treeSegs.push(s);
      rasterSeg(g, s.a, s.b, tree);
    }
    terminals.push({ roomId: t.room.id, no: t.room.no, x: t.x, y: t.y });
    const jp = pts[pts.length - 1];
    const nearSrc = hypot(jp.x - srcFree.x, jp.y - srcFree.y) < 0.35;
    const nearTerm = terminals.some(tt => tt !== terminals[terminals.length - 1] && hypot(tt.x - jp.x, tt.y - jp.y) < 0.3);
    if (!nearSrc && !nearTerm) tees.push([+jp.x.toFixed(3), +jp.y.toFixed(3)]);
  }
  // drop segments that cross blocked areas, then node T-junctions so the
  // trunk and every branch are one tree. Loose pieces are not returned.
  let clean = segments.filter(s => !segHitsBlocked(s.a, s.b, input.blocked));
  if (input.trunk && input.trunk.length >= 2) clean = clean.filter(s => !farOutside(s, input.rooms || []));
  const fixedLive = fixed.segs.filter(s => !fixed.comps[s.comp].failed);
  snapAnchors(clean, anchors);
  if (graphParts(clean, source, fixedLive).parts > 1) reattachLoose(g, clean, weights, source, input.blocked, fixedLive, anchors);
  clean = weldGraph(clean);
  snapAnchors(clean, anchors);
  // the room combs are noded already: welding them would snap spines onto stubs
  for (const s of combSegs) {
    if (segHitsBlocked(s.a, s.b, input.blocked)) continue;
    clean.push({ a: [+s.a[0].toFixed(3), +s.a[1].toFixed(3)], b: [+s.b[0].toFixed(3), +s.b[1].toFixed(3)], pen: 0 });
  }
  snapAnchors(clean, anchors);
  clean = clean.filter(s => hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.005);
  const parted = graphParts(clean, source, fixedLive);
  clean = parted.keep;
  const kk = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
  const onTree = new Set();
  for (const s of clean) { onTree.add(kk(s.a)); onTree.add(kk(s.b)); }
  const keptTerms = [];
  for (const t of terminals) {
    let near = false;
    for (const k of onTree) {
      const xy = k.split(",");
      if (hypot(+xy[0] - t.x, +xy[1] - t.y) < 0.55) { near = true; break; }
    }
    if (near) keptTerms.push(t);
    else if (t.roomId && !unreachable.includes(t.roomId)) { unreachable.push(t.roomId); why[t.roomId] = "branch crossed a blocked area and was dropped"; }
  }
  delete input.__why;
  // A trunk ends at its last branch: drop dead-end pieces that feed no
  // terminal (they ran into the other shaft's wing and doubled its trunk).
  clean = pruneDeadEnds(clean, keptTerms.concat(anchors.map(p => ({ x: p[0], y: p[1] }))), srcFree, source);
  clean = orthoFix(clean, g, input);
  // P44: router-native side by side. Same-system doubled branches become one trunk with a tee, and runs on the
  // other system's plan line move sideways to the side-by-side spacing (jog at terminals / the source).
  const fixedPts = keptTerms.map(t => [t.x, t.y]).concat([[source.x, source.y], [srcFree.x, srcFree.y]], anchors.map(p => p.slice()));
  const sbs = { merged: mergeDoubled(clean, fixedPts), runs: 0, jogs: 0, left: 0 };
  if ((input.avoidSegs || []).length && input.sideBySide !== false) Object.assign(sbs, laneApart(clean, input.avoidSegs, { sepM: input.sepM || weights.sideBySideM || 0.5, fixedPts, rooms: input.rooms || [], laneSign: (input.lane && typeof input.lane === "object" ? +input.lane.sign : +input.lane) || 1 }));
  const linked = keptTerms.length > 0 && parted.srcDist < 2.5 && keptTerms.length >= Math.ceil(Math.max(terminals.length, 1) * 0.6);
  // P51: with the pinned run the result must stay one tree: a new piece that closes a loop through it is dropped
  let fixedLoops = 0;
  if (fixedLive.length) {
    const par = new Map(), fnd = k => { while (par.get(k) !== k) { par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
    const key = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2), add = k => { if (!par.has(k)) par.set(k, k); };
    for (const s of fixedLive) { add(key(s.a)); add(key(s.b)); const x = fnd(key(s.a)), y = fnd(key(s.b)); if (x !== y) par.set(y, x); }
    const kept = [];
    for (const s of clean) { add(key(s.a)); add(key(s.b)); const x = fnd(key(s.a)), y = fnd(key(s.b)); if (x === y) { fixedLoops++; continue; } par.set(y, x); kept.push(s); }
    if (fixedLoops) clean = pruneDeadEnds(kept, keptTerms.concat(anchors.map(p => ({ x: p[0], y: p[1] }))), srcFree, source);
  }
  // P51: never a piece on top of a pinned duct (the pinned run itself is not returned: it stays as it is)
  let fixedOverlap = 0;
  if (anchors.length) { snapAnchors(clean, anchors, 0.06); clean = clean.filter(s => hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.005); }
  if (fixed.segs.length) clean = clean.filter(s => { const hit = hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.12 && fixed.segs.some(f => onSeg(s.a, f) && onSeg(s.b, f)); if (hit) fixedOverlap++; return !hit; });
  const metrics = metricsOf(clean, keptTerms, source, g, input.preferred);
  return {
    fixed: fixed.comps.length ? { runs: fixed.comps.length, linked: fixed.comps.filter(c => !c.failed).length, anchors: anchors.length, fail: fixedFail, overlapDropped: fixedOverlap, loopsDropped: fixedLoops } : null,
    segments: clean.map(s => ({ a: [+s.a[0].toFixed(3), +s.a[1].toFixed(3)], b: [+s.b[0].toFixed(3), +s.b[1].toFixed(3)] })),
    tees,
    terminals: keptTerms,
    unreachable,
    why,
    metrics: { lengthM: metrics.lengthM, bends: metrics.bends, penetrations: metrics.penetrations, access: metrics.access, preferred: metrics.preferred, criticalM: metrics.criticalM, crossOther: crossCount(clean, input.avoidSegs) },
    _penPts: metrics.penPts,
    _dominants: g.dominants,
    trunkSegs,
    linked: !!linked,
    occupancyFallback: g.occFallback.slice(),
    sideBySide: sbs
  };
}


// ---------------------------------------------------------------------------
// P25: room-as-a-unit routing. A room's terminals of one system are joined by
// one straight internal comb (spine along the terminal row, 90° stubs), and
// the comb reaches the trunk through ONE perpendicular T-off. Rays are exact
// geometry (not grid cells), so the result is strictly 0°/90°.
function frameAxes(f) {
  const c = Math.cos(f || 0), s = Math.sin(f || 0);
  return { u: [c, s], v: [-s, c] };
}
function dot2(p, d) { return p[0] * d[0] + p[1] * d[1]; }
function fromUV(a, b, ax) { return [ax.u[0] * a + ax.v[0] * b, ax.u[1] * a + ax.v[1] * b]; }

// Straight run inside the own room / corridors only: no blocked cell, no
// column, no unrelated room, at most a wall pair crossed.
function clearRun(g, A, B, ri, maxWalls) {
  const len = hypot(B[0] - A[0], B[1] - A[1]);
  if (len < 1e-6) return true;
  // keep clear of the other system's terminals (a ZUL run over an ABL grille)
  for (const p of g.avoid || []) if (distPointSeg(p[0], p[1], A[0], A[1], B[0], B[1]) < 0.3) return false;
  const n = Math.max(1, Math.ceil(len / 0.05));
  for (let i = 0; i <= n; i++) {
    const x = A[0] + (B[0] - A[0]) * i / n, y = A[1] + (B[1] - A[1]) * i / n;
    const c = g.cellAt(x, y);
    if (!c) return false;
    const id = g.idx(c[0], c[1]);
    if (g.blocked[id]) return false;
    const r = g.roomOf[id];
    if (r >= 0 && r !== ri && !g.roomCorr[r]) return false;
  }
  let walls = 0;
  const pens = [];
  for (const w of g.walls) {
    const h = segHit(A, B, w.a, w.b);
    if (!h) continue;
    if (w.kind === "column") return false;
    walls++;
    if (walls > (maxWalls == null ? 3 : maxWalls)) return false;
    pens.push([A[0] + (B[0] - A[0]) * h.t, A[1] + (B[1] - A[1]) * h.t]);
  }
  // wall clearance along the run (crossings excepted), as clearanceOk checks it
  const m = Math.max(1, Math.ceil(len / 0.1));
  for (let i = 0; i <= m; i++) {
    const x = A[0] + (B[0] - A[0]) * i / m, y = A[1] + (B[1] - A[1]) * i / m;
    if (pens.some(p => hypot(p[0] - x, p[1] - y) < 0.2)) continue;
    for (const wi of g.nearWalls(x, y)) {
      const w = g.walls[wi];
      if (w.kind === "column") continue;
      if (distPointSeg(x, y, w.a[0], w.a[1], w.b[0], w.b[1]) < 0.14) return false;
    }
  }
  return true;
}

// First trunk segment hit by a ray from S along unit d (perpendicular hits only).
function rayToTrunk(g, S, d, trunk, ri, maxLen) {
  let best = null;
  for (const s of trunk) {
    const sx = s.b[0] - s.a[0], sy = s.b[1] - s.a[1];
    const L = hypot(sx, sy);
    if (L < 0.05) continue;
    if (Math.abs((sx * d[0] + sy * d[1]) / L) > 0.03) continue;
    const den = d[0] * sy - d[1] * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((s.a[0] - S[0]) * sy - (s.a[1] - S[1]) * sx) / den;
    const u = ((s.a[0] - S[0]) * d[1] - (s.a[1] - S[1]) * d[0]) / den;
    if (t < 0.12 || t > (maxLen || 14) || u < -1e-6 || u > 1 + 1e-6) continue;
    if (!best || t < best.t) best = { t, hit: [S[0] + d[0] * t, S[1] + d[1] * t] };
  }
  if (!best) return null;
  // a T-off right next to an existing joint would be welded onto it (skew)
  for (const v of g.joints || []) {
    const d = hypot(v[0] - best.hit[0], v[1] - best.hit[1]);
    if (d > 0.005 && d < 0.2) return null;
  }
  if (!clearRun(g, S, best.hit, ri)) return null;
  return best;
}

// Shortest clean way from S to the trunk: straight first, then one L inside
// the room. Returns a point list S..hit or null.
function feedPath(g, S, trunk, ri, ax, dirsPref) {
  const dirs = dirsPref || [ax.u, ax.v, [-ax.u[0], -ax.u[1]], [-ax.v[0], -ax.v[1]]];
  let best = null;
  for (const d of dirs) {
    const r = rayToTrunk(g, S, d, trunk, ri);
    if (r && (!best || r.t < best.cost)) best = { cost: r.t, pts: [S, r.hit] };
  }
  if (best) return best.pts;
  // the first metre at a terminal becomes a flexible connector; a corner
  // inside it turns the flex diagonal, so short first legs cost extra and a
  // straight metre then a side step (Z) is tried as well
  const all = [ax.u, ax.v, [-ax.u[0], -ax.u[1]], [-ax.v[0], -ax.v[1]]];
  const lFrom = (P0, lead, extra, d1) => {
    for (let k = 0.3; k <= 4.01; k += 0.1) {
      const P = [P0[0] + d1[0] * k, P0[1] + d1[1] * k];
      const c = g.cellAt(P[0], P[1]);
      if (!c || g.roomOf[g.idx(c[0], c[1])] !== ri || !clearRun(g, P0, P, ri, 0)) break;
      for (const d2 of [[-d1[1], d1[0]], [d1[1], -d1[0]]]) {
        if (lead && Math.abs(d2[0] * lead[0] + d2[1] * lead[1]) < 0.5) continue;
        const r = rayToTrunk(g, P, d2, trunk, ri);
        if (!r) continue;
        const short = !lead && k < 1.0 ? 2.5 : 0;
        const cost = extra + k + r.t + 1.2 + short;
        if (!best || cost < best.cost) best = { cost, pts: lead ? [S, P0, P, r.hit] : [S, P, r.hit] };
      }
    }
  };
  for (const d1 of all) lFrom(S, null, 0, d1);
  for (const d0 of all) {
    const P0 = [S[0] + d0[0] * 1.05, S[1] + d0[1] * 1.05];
    const c = g.cellAt(P0[0], P0[1]);
    if (!c || g.roomOf[g.idx(c[0], c[1])] !== ri || !clearRun(g, S, P0, ri, 0)) continue;
    for (const d1 of [[-d0[1], d0[0]], [d0[1], -d0[0]]]) lFrom(P0, d0, 1.05 + 1.2, d1);
  }
  return best ? best.pts : null;
}

function mergeCollinear(segs) {
  const kk = p => (+p[0]).toFixed(3) + "," + (+p[1]).toFixed(3);
  let out = segs.map(s => ({ a: s.a.slice(), b: s.b.slice(), pen: s.pen || 0 }));
  for (let pass = 0; pass < 200; pass++) {
    const deg = new Map();
    for (const s of out) for (const p of [s.a, s.b]) deg.set(kk(p), (deg.get(kk(p)) || 0) + 1);
    let done = false;
    for (let i = 0; i < out.length && !done; i++) for (let j = i + 1; j < out.length && !done; j++) {
      const A = out[i], B = out[j];
      let shared = null, ea = null, eb = null;
      if (kk(A.b) === kk(B.a)) { shared = A.b; ea = A.a; eb = B.b; }
      else if (kk(A.a) === kk(B.b)) { shared = A.a; ea = A.b; eb = B.a; }
      else if (kk(A.a) === kk(B.a)) { shared = A.a; ea = A.b; eb = B.b; }
      else if (kk(A.b) === kk(B.b)) { shared = A.b; ea = A.a; eb = B.a; }
      if (!shared || deg.get(kk(shared)) !== 2) continue;
      const ux = shared[0] - ea[0], uy = shared[1] - ea[1], vx = eb[0] - shared[0], vy = eb[1] - shared[1];
      const lu = hypot(ux, uy), lv = hypot(vx, vy);
      if (lu < 1e-6 || lv < 1e-6) continue;
      if (Math.abs(ux * vy - uy * vx) / (lu * lv) > 0.002 || ux * vx + uy * vy <= 0) continue;
      out[i] = { a: ea, b: eb, pen: A.pen || B.pen };
      out.splice(j, 1);
      done = true;
    }
    if (!done) break;
  }
  return out;
}

// Last pass: a skewed piece left by the path search or the weld becomes a
// clean 90° L (corner on the side that stays inside the rooms and clear).
function orthoFix(segs, g, input) {
  const f = (g.dominants && g.dominants[0]) || 0;
  const ax = frameAxes(f);
  const out = [];
  for (const s of segs) {
    const da = dot2(s.b, ax.u) - dot2(s.a, ax.u), db = dot2(s.b, ax.v) - dot2(s.a, ax.v);
    if (Math.abs(da) <= 0.004 || Math.abs(db) <= 0.004) { out.push(s); continue; }
    const c1 = fromUV(dot2(s.b, ax.u), dot2(s.a, ax.v), ax), c2 = fromUV(dot2(s.a, ax.u), dot2(s.b, ax.v), ax);
    const ok = c => insideAny(input.rooms || [], c[0], c[1]) && !segHitsBlocked(s.a, c, input.blocked) && !segHitsBlocked(c, s.b, input.blocked);
    const c = ok(c1) ? c1 : (ok(c2) ? c2 : c1);
    const r3 = p => [+p[0].toFixed(3), +p[1].toFixed(3)];
    out.push({ a: s.a, b: r3(c), pen: s.pen || 0 }, { a: r3(c), b: s.b, pen: 0 });
  }
  return out;
}

function outsideLen(result, rooms) {
  let L = 0;
  for (const s of result.segments) {
    const len = hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const n = Math.max(1, Math.ceil(len / 0.25));
    for (let i = 0; i < n; i++) {
      const x = s.a[0] + (s.b[0] - s.a[0]) * (i + 0.5) / n, y = s.a[1] + (s.b[1] - s.a[1]) * (i + 0.5) / n;
      if (insideAny(rooms, x, y)) continue;
      let near = false;
      for (const r of rooms) { const P = r.polygon || []; for (let k = 0; k < P.length && !near; k++) { const q = P[(k + 1) % P.length]; if (distPointSeg(x, y, P[k][0], P[k][1], q[0], q[1]) < 0.45) near = true; } if (near) break; }
      if (!near) L += len / n;
    }
  }
  return L;
}

function rowsOf(list, key, tol) {
  const s = list.slice().sort((a, b) => a[key] - b[key]);
  const rows = [];
  for (const p of s) {
    const r = rows[rows.length - 1];
    if (r && Math.abs(p[key] - r.ref) <= tol) { r.items.push(p); r.ref = r.items.reduce((m, q) => m + q[key], 0) / r.items.length; }
    else rows.push({ ref: p[key], items: [p] });
  }
  return rows;
}

// Internal comb for >= 2 terminals of one room. Returns { segs, feedStarts }:
// segs are the comb (already noded), feedStarts candidate points on the comb
// (best first) with the ray direction to try from each.
function buildComb(group, ax0, towards, laneSign) {
  let ax = ax0;
  const P0 = group.map(t => [t.tx, t.ty]);
  const spread = (axis) => { const v = P0.map(p => dot2(p, axis)); return Math.max(...v) - Math.min(...v); };
  if (spread(ax.v) > spread(ax.u) + 1e-6) ax = { u: ax0.v, v: [-ax0.u[0], -ax0.u[1]] };
  const pts = group.map(t => ({ t, a: dot2([t.tx, t.ty], ax.u), b: dot2([t.tx, t.ty], ax.v) }));
  const rows = rowsOf(pts, "b", 0.35);
  for (const r of rows) {
    const same = r.items.every(p => Math.abs(p.b - r.items[0].b) < 0.02);
    r.b = same ? r.items[0].b : r.items.slice().sort((p, q) => p.b - q.b)[r.items.length >> 1].b;
    r.items.sort((p, q) => p.a - q.a);
    r.a0 = r.items[0].a; r.a1 = r.items[r.items.length - 1].a;
  }
  const minA = Math.min(...rows.map(r => r.a0)), maxA = Math.max(...rows.map(r => r.a1));
  const tA = dot2(towards, ax.u), tB = dot2(towards, ax.v);
  const midB = (rows[0].b + rows[rows.length - 1].b) / 2;
  const lateral = (tA >= minA - 0.3 && tA <= maxA + 0.3) || Math.abs(tB - midB) > Math.max(minA - tA, tA - maxA);
  const cands = [];
  if (lateral) {
    const dirB = tB >= midB ? 1 : -1;
    const near = dirB > 0 ? rows[rows.length - 1] : rows[0];
    const allA = pts.map(p => p.a).sort((p, q) => p - q);
    const centre = (minA + maxA) / 2;
    let base = centre;
    if (allA.length >= 2) {
      let bd = Infinity;
      for (let i = 0; i < allA.length - 1; i++) {
        const m = (allA[i] + allA[i + 1]) / 2;
        if (allA[i + 1] - allA[i] < 0.3) continue;
        const d = Math.abs(m - centre);
        if (d < bd) { bd = d; base = m; }
      }
    }
    // ZUL feeds stay on one side of the room centre, ABL on the other, so the
    // two T-offs of a room never share a line
    const tries = [0.35, 0.55, 0.75, 0.2, 1.0, 1.3, 1.7, 2.2, 2.8, 3.4, 0, -0.35, -0.7, -1.05, -1.4, -2, -2.6];
    for (const off of tries) {
      const a = base + laneSign * off;
      if (a < minA - 0.01 || a > maxA + 0.01) continue;
      if (pts.some(p => Math.abs(p.a - a) < 0.2) && rows.length === 1 && Math.abs(off) > 0) continue;
      cands.push({ a, b: near.b, dir: [ax.v[0] * dirB, ax.v[1] * dirB] });
    }
  } else {
    const dirA = tA >= (minA + maxA) / 2 ? 1 : -1;
    const endA = dirA > 0 ? maxA : minA;
    const byNear = rows.slice().sort((p, q) => Math.abs(p.b - tB) - Math.abs(q.b - tB));
    for (const r of byNear) cands.push({ a: endA, b: r.b, dir: [ax.u[0] * dirA, ax.u[1] * dirA] });
  }
  if (!cands.length) cands.push({ a: (minA + maxA) / 2, b: rows[0].b, dir: null });
  function combFor(c) {
    const segs = [];
    const push = (pa, pb) => {
      const A = fromUV(pa[0], pa[1], ax), B = fromUV(pb[0], pb[1], ax);
      if (hypot(B[0] - A[0], B[1] - A[1]) > 0.02) segs.push({ a: A, b: B, pen: 0 });
    };
    const multi = rows.length > 1;
    for (const r of rows) {
      const cuts = new Set(r.items.map(p => +p.a.toFixed(4)));
      const lo = Math.min(r.a0, multi ? c.a : r.a0), hi = Math.max(r.a1, multi ? c.a : r.a1);
      cuts.add(+lo.toFixed(4)); cuts.add(+hi.toFixed(4));
      if (c.a >= lo - 1e-6 && c.a <= hi + 1e-6) cuts.add(+c.a.toFixed(4));
      const list = [...cuts].sort((p, q) => p - q);
      for (let i = 0; i < list.length - 1; i++) push([list[i], r.b], [list[i + 1], r.b]);
      for (const p of r.items) if (Math.abs(p.b - r.b) > 0.02) push([p.a, r.b], [p.a, p.b]);
    }
    if (multi) {
      const bs = rows.map(r => r.b).sort((p, q) => p - q);
      for (let i = 0; i < bs.length - 1; i++) push([c.a, bs[i]], [c.a, bs[i + 1]]);
    }
    return segs;
  }
  return { ax, cands: cands.map(c => ({ S: fromUV(c.a, c.b, ax), dir: c.dir, segs: () => combFor(c) })) };
}

function pruneDeadEnds(segs, terms, srcFree, source) {
  const kk = p => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2);
  let out = segs.slice();
  const keep = (p) => {
    if (hypot(p[0] - srcFree.x, p[1] - srcFree.y) < 0.6 || hypot(p[0] - source.x, p[1] - source.y) < 0.6) return true;
    for (const t of terms) if (hypot(p[0] - t.x, p[1] - t.y) < 0.55) return true;
    return false;
  };
  for (let pass = 0; pass < 400; pass++) {
    const deg = new Map();
    for (const s of out) for (const p of [s.a, s.b]) deg.set(kk(p), (deg.get(kk(p)) || 0) + 1);
    const next = out.filter(s => {
      for (const p of [s.a, s.b]) if (deg.get(kk(p)) === 1 && !keep(p)) return false;
      return true;
    });
    if (next.length === out.length || !next.length) break;
    out = next;
  }
  return out;
}

function orthoAttach(pts, join) {
  const end = pts[pts.length - 1];
  const prev = pts.length > 1 ? pts[pts.length - 2] : end;
  let d0 = 1, d1 = 0;
  const back = hypot(end.x - prev.x, end.y - prev.y);
  if (back > 1e-4) { d0 = (end.x - prev.x) / back; d1 = (end.y - prev.y) / back; }
  const dx = join.x - end.x, dy = join.y - end.y;
  const dist = hypot(dx, dy);
  if (dist <= 0.05) return;
  const along = dx * d0 + dy * d1;
  if (along < -0.08) return;
  const lx = dx - d0 * along, ly = dy - d1 * along;
  const lat = hypot(lx, ly);
  if (lat < 0.12) {
    pts.push({ x: end.x + d0 * along, y: end.y + d1 * along, h: end.h, pen: 0 });
    return;
  }
  if (dist > 2.5) return;
  const corner = { x: end.x + d0 * along, y: end.y + d1 * along, h: (end.h + 1) & 3, pen: 0 };
  if (hypot(corner.x - end.x, corner.y - end.y) > 0.04) pts.push(corner);
  pts.push({ x: join.x, y: join.y, h: corner.h, pen: 0 });
}

function rasterPoint(g, x, y, set) {
  const c = g.cellAt(x, y);
  if (!c) return;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (g.inb(c[0] + dx, c[1] + dy)) set.add((c[1] + dy) * g.W + (c[0] + dx));
  }
}

function nearestTreePoint(x, y, segs, src) {
  let best = { x: src.x, y: src.y }, bd = hypot(x - src.x, y - src.y);
  for (const s of segs) {
    const p = projectPoint(x, y, s.a, s.b);
    const d = hypot(x - p[0], y - p[1]);
    if (d < bd) { bd = d; best = { x: p[0], y: p[1] }; }
  }
  return { point: best, d: bd };
}

function sigOf(result) {
  return result.segments.map(s => s.a[0].toFixed(1) + "," + s.a[1].toFixed(1) + ">" + s.b[0].toFixed(1) + "," + s.b[1].toFixed(1)).sort().join("|");
}

function orthogonalEnough(result, tolDeg) {
  const frames = result._dominants && result._dominants.length ? result._dominants : [0];
  const slack = ((tolDeg == null ? 12 : 12 + (+tolDeg || 0))) * Math.PI / 180;
  for (const s of result.segments) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    const len = hypot(dx, dy);
    if (len < 0.15) continue;
    const ang = Math.atan2(dy, dx);
    const ok = frames.some(f => angDist90(ang, f) < slack);
    if (!ok) return false;
  }
  return true;
}

// ZUL and ABL share corridors: each gets its own lane on a fixed side (ZUL
// -x/-y, ABL +x/+y, whatever the run direction), so the two trunks run as a
// parallel pair with constant spacing and never on top of each other.
function laneShift(pts, lane, rooms) {
  if (!pts || !lane) return pts;
  // P33: lane may be { x, y }: separate offsets for vertical and horizontal runs
  const lx = typeof lane === "object" ? +lane.x || 0 : +lane, ly = typeof lane === "object" ? +lane.y || 0 : +lane;
  const axisOf = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (hypot(dx, dy) < 1e-6) return null;
    return Math.abs(dx) >= Math.abs(dy) ? "h" : "v";
  };
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const near = new Set();
    if (i > 0) near.add(axisOf(pts[i - 1], pts[i]));
    if (i < pts.length - 1) near.add(axisOf(pts[i], pts[i + 1]));
    let ox = 0, oy = 0;
    if (near.has("h")) oy = ly;
    if (near.has("v")) ox = lx;
    let q = [pts[i][0] + ox, pts[i][1] + oy];
    if (!insideAny(rooms, q[0], q[1])) q = [pts[i][0] + ox * 0.5, pts[i][1] + oy * 0.5];
    out.push(insideAny(rooms, q[0], q[1]) ? q : pts[i]);
  }
  return out;
}

export function routeVariants(input) {
  const base = { ...DEFAULT_WEIGHTS, ...(input.weights || {}) };
  const rules = input.rules || null;
  const skeletons = [];
  const corr = corridorPolyline(input);
  if (corr) skeletons.push({ id: "corridor", label: "Corridor trunk", pts: corr, mode: "corridor" });
  const near = facadePolyline(input, "near");
  if (near) skeletons.push({ id: "facade", label: "Facade trunk", pts: near, mode: "along" });
  const far = facadePolyline(input, "far");
  if (far) skeletons.push({ id: "facade-far", label: "Far facade", pts: far, mode: "along" });
  const through = roomsPolyline(input);
  if (through) skeletons.push({ id: "rooms", label: "Through rooms", pts: through, mode: "along" });
  const drawn = [];
  if (input.drawn && input.drawn.length >= 2) drawn.push(input.drawn);
  for (const d of input.drawnList || []) if (d && d.length >= 2) drawn.push(d);
  drawn.slice(0, 2).forEach((pts, i) => skeletons.push({ id: "drawn" + (i || ""), label: "Drawn main", pts, mode: "along" }));
  const central = centralSource(input);
  if (central && corr && !(input.fixedSegs || []).length) skeletons.push({ id: "central", label: "Central riser", pts: corridorPolyline({ ...input, source: central }) || corr, mode: "corridor", source: central });
  if (input.lane) for (const sk of skeletons) if (!/^drawn/.test(sk.id)) sk.pts = laneShift(sk.pts, typeof input.lane === "object" ? input.lane : +input.lane, input.rooms || []);
  const made = [];
  const soft = [];
  const dropped = input.__dropped || null;
  function take(sk, result, clearance) {
    const drop = (why) => { if (dropped) dropped.push(sk.label + ": " + why); };
    if (!result || !(result.segments || []).length || !(result.terminals || []).length) return drop("empty");
    if (result.linked === false) return drop("not linked");
    if (!(result.trunkSegs > 0) && sk.id !== "direct") return drop("no trunk");
    const want = (input.targets || []).length;
    if (want >= 4 && result.terminals.length < Math.ceil(want * 0.55)) return drop("too few terminals");
    if (!rules || rules.ortho !== false) {
      if (!mostlyOrtho(result, rules ? rules.orthoTol : null)) return drop("not orthogonal");
    }
    if ((!rules || rules.keepOn !== false) && (input.blocked || []).length && result.segments.some(s => segHitsBlocked(s.a, s.b, input.blocked))) return drop("crosses a blocked area");
    // a trunk never leaves the building envelope
    if (outsideLen(result, input.rooms || []) > 2) return drop("runs outside the building");
    const badges = [];
    if (rules && rules.bendOn !== false && isFinite(+rules.bendMax) && result.metrics.bends > +rules.bendMax) badges.push(rules.bendName || "Bends per branch");
    const raw = rawScore(result.metrics, base);
    const row = { id: sk.id, label: sk.label, source: sk.source || null, weights: base, result, metrics: result.metrics, raw, badges };
    if (clearance === "fail") soft.push(row);
    else made.push(row);
  }
  for (const sk of skeletons) {
    const src = sk.source || input.source;
    let result = null;
    try { result = routeTree({ ...input, source: src, trunk: sk.pts, trunkMode: sk.mode }, {}); }
    catch (e) { result = null; }
    let clearance = "ok";
    if (result && (rules ? rules.clearOn !== false : true) && !clearanceOk(result, input, rules && rules.clearM != null ? rules.clearM : 0.1)) clearance = "fail";
    take(sk, result, clearance);
  }
  if (made.length < 2) for (const row of soft) made.push(row);
  if (!made.length) {
    let result = null;
    try { result = routeTree(input, {}); } catch (e) { result = null; }
    if (result && result.segments && result.segments.length) {
      result.trunkSegs = result.trunkSegs || 1;
      take({ id: "direct", label: "Direct" }, result, "ok");
    }
  }
  const merged = [];
  for (const v of made) {
    const sig = sigOf(v.result);
    const hit = merged.find(m => m.sig === sig);
    if (hit) { hit.labels.push(v.label); if (v.raw < hit.raw) Object.assign(hit, v, { labels: hit.labels }); }
    else merged.push({ ...v, sig, labels: [v.label], occ: occCells(v.result) });
  }
  merged.sort((a, b) => a.raw - b.raw || (b.result.terminals.length - a.result.terminals.length));
  const diverse = [];
  function different(a, b) {
    const as = a.source, bs = b.source;
    if (as && (!bs || hypot(as.x - (input.source && input.source.x), as.y - (input.source && input.source.y)) > 2)) return true;
    if (bs && (!as || hypot(bs.x - (input.source && input.source.x), bs.y - (input.source && input.source.y)) > 2)) return true;
    return overlapFrac(a.occ, b.occ) < 0.75;
  }
  for (const v of merged) {
    if (diverse.some(d => !different(d, v))) continue;
    diverse.push(v);
    if (diverse.length >= 3) break;
  }
  // the corridor trunk is the standard layout: always offer it when valid
  const corrVar = merged.find(v => v.id === "corridor");
  if (corrVar && !diverse.includes(corrVar)) {
    if (diverse.length >= 3) diverse.pop();
    diverse.push(corrVar);
  }
  const centralVar = merged.find(v => v.id === "central");
  if (centralVar && !diverse.some(v => v.id === "central")) {
    if (diverse.length >= 3) diverse.pop();
    diverse.push(centralVar);
  }
  const picked = diverse.length ? diverse : merged.slice(0, 3);
  const lo = picked.length ? Math.min(...picked.map(v => v.raw)) : 0;
  const hi = picked.length ? Math.max(...picked.map(v => v.raw)) : 0;
  for (const v of picked) {
    v.score = hi === lo ? 100 : Math.max(1, Math.round(100 * (hi - v.raw) / (hi - lo)));
    v.label = v.labels.join(" · ");
    delete v.occ;
  }
  picked.sort((a, b) => a.raw - b.raw);
  return picked;
}

function rect(x0, y0, x1, y1) { return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
function wallsOf(poly, kind = "light") {
  const w = [];
  for (let i = 0; i < poly.length; i++) w.push({ a: poly[i], b: poly[(i + 1) % poly.length], kind });
  return w;
}
function rot(p, a, ox = 0, oy = 0) {
  const c = Math.cos(a), s = Math.sin(a), x = p[0] - ox, y = p[1] - oy;
  return [ox + x * c - y * s, oy + x * s + y * c];
}
function rotPoly(poly, a, ox, oy) { return poly.map(p => rot(p, a, ox, oy)); }

function straightFixture() {
  const corr = rect(0, 0, 22, 2);
  const rooms = [0, 1, 2, 3].map(i => {
    const x = 1 + i * 5;
    return { id: "R" + (i + 1), no: "R" + (i + 1), name: "Office " + (i + 1), use: "Büro", polygon: rect(x, 2, x + 4, 6) };
  });
  const walls = [...wallsOf(corr, "solid"), ...rooms.flatMap(r => wallsOf(r.polygon, "light"))];
  return {
    name: "straight corridor",
    input: {
      walls, rooms: [{ id: "C", no: "C", name: "Flur", use: "Flur", polygon: corr }, ...rooms],
      source: { x: 0.5, y: 1 }, targets: rooms.map(r => r.id), blocked: [], preferred: [], halfWidth: 0.1
    }
  };
}

function lFixture() {
  const h = rect(0, 0, 18, 2.4);
  const v = rect(0, 2.4, 2.4, 16);
  const rooms = [];
  for (let i = 0; i < 3; i++) rooms.push({ id: "H" + i, no: "H" + i, name: "Room", use: "Büro", polygon: rect(3 + i * 5, 2.4, 7 + i * 5, 6.2) });
  for (let i = 0; i < 3; i++) rooms.push({ id: "V" + i, no: "V" + i, name: "Room", use: "Büro", polygon: rect(2.4, 4 + i * 4, 6.2, 7.2 + i * 4) });
  const walls = [...wallsOf(h, "solid"), ...wallsOf(v, "solid"), ...rooms.flatMap(r => wallsOf(r.polygon, "light"))];
  return {
    name: "L corridor",
    input: {
      walls,
      rooms: [{ id: "CH", no: "CH", name: "Flur", use: "Flur", polygon: h }, { id: "CV", no: "CV", name: "Flur", use: "Flur", polygon: v }, ...rooms],
      source: { x: 1.2, y: 1.2 }, targets: rooms.map(r => r.id), blocked: [], preferred: [], halfWidth: 0.08
    }
  };
}

function blockFixture() {
  const corr = rect(0, 0, 24, 6);
  const far = { id: "FAR", no: "FAR", name: "Office", use: "Büro", polygon: rect(18, 6, 22, 10) };
  const enc = { id: "ENC", no: "ENC", name: "Closed", use: "Büro", polygon: rect(40, 40, 44, 44) };
  const keep = rect(10, 1.5, 14, 4.5);
  const walls = [...wallsOf(corr, "solid"), ...wallsOf(far.polygon, "light"), ...wallsOf(enc.polygon, "light")];
  return {
    name: "keep-out",
    input: {
      walls,
      rooms: [{ id: "C", no: "C", name: "Flur", use: "Flur", polygon: corr }, far, enc],
      source: { x: 1, y: 3 }, targets: ["FAR", "ENC"], blocked: [keep, rect(39.5, 39.5, 44.5, 44.5)], preferred: [], halfWidth: 0.08
    },
    keep
  };
}

function rotFixture() {
  const a = 3.5 * Math.PI / 180;
  const b = 5 * Math.PI / 180;
  const h = rotPoly(rect(0, 0, 16, 2.4), a);
  const v = rotPoly(rect(0, 2.4, 2.4, 12), a);
  const rooms = [];
  for (let i = 0; i < 2; i++) rooms.push({ id: "A" + i, no: "A" + i, name: "Office", use: "Büro", polygon: rotPoly(rect(3 + i * 6, 2.4, 8 + i * 6, 6), a) });
  // wing at 5° attached past the vertical corridor end
  const wingBase = rotPoly(rect(0, 12, 2.4, 16), a);
  const wingRooms = [0, 1].map(i => ({
    id: "W" + i, no: "W" + i, name: "Wing", use: "Büro",
    polygon: rotPoly(rect(2.4, 12.4 + i * 3.2, 6.2, 15 + i * 3.2), b)
  }));
  const allRooms = [
    { id: "CH", no: "CH", name: "Flur", use: "Flur", polygon: h },
    { id: "CV", no: "CV", name: "Flur", use: "Flur", polygon: v },
    { id: "CW", no: "CW", name: "Flur", use: "Flur", polygon: wingBase },
    ...rooms, ...wingRooms
  ];
  const walls = allRooms.filter(r => !/Flur/.test(r.name) || true).flatMap(r => wallsOf(r.polygon, /Flur/.test(r.use) ? "solid" : "light"));
  const src = rot([1.2, 1.2], a);
  return {
    name: "rotated frames",
    input: {
      walls, rooms: allRooms, source: { x: src[0], y: src[1] },
      targets: [...rooms, ...wingRooms].map(r => r.id), blocked: [], preferred: [], halfWidth: 0.08
    }
  };
}

function clearanceOk(result, input, clearM) {
  const need = clearM == null ? 0.1 : +clearM;
  const walls = input.walls.filter(w => w.kind !== "column");
  const pens = [];
  for (const s of result.segments) {
    for (const w of walls) {
      // a joint that sits on the wall face is a penetration too
      const hit = segHitIncl(s.a, s.b, w.a, w.b);
      if (hit) {
        const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
        pens.push([s.a[0] + hit.t * dx, s.a[1] + hit.t * dy]);
      }
    }
  }
  for (const s of result.segments) {
    const len = hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    const n = Math.max(1, Math.ceil(len / 0.2));
    for (let i = 0; i <= n; i++) {
      const x = s.a[0] + (s.b[0] - s.a[0]) * i / n, y = s.a[1] + (s.b[1] - s.a[1]) * i / n;
      let md = Infinity;
      for (const w of walls) {
        const d = distPointSeg(x, y, w.a[0], w.a[1], w.b[0], w.b[1]);
        if (d < md) md = d;
      }
      if (md < need) {
        const near = pens.some(p => hypot(p[0] - x, p[1] - y) < 0.22);
        if (!near) return false;
      }
    }
  }
  return true;
}

function orthoToWalls(result, input) {
  const walls = input.walls;
  for (const s of result.segments) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
    const len = hypot(dx, dy);
    if (len < 0.2) continue;
    const ang = Math.atan2(dy, dx);
    let best = 99, bw = null;
    const mid = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
    for (const w of walls) {
      const d = distPointSeg(mid[0], mid[1], w.a[0], w.a[1], w.b[0], w.b[1]);
      if (d < best) { best = d; bw = w; }
    }
    if (!bw) continue;
    const wa = Math.atan2(bw.b[1] - bw.a[1], bw.b[0] - bw.a[0]);
    if (angDist90(ang, wa) > 12 * Math.PI / 180) return false;
    if (s.pen || segHit(s.a, s.b, bw.a, bw.b)) {
      const wx = bw.b[0] - bw.a[0], wy = bw.b[1] - bw.a[1], wl = hypot(wx, wy) || 1;
      const dot = Math.abs((dx / len) * (wx / wl) + (dy / len) * (wy / wl));
      if (dot > 0.45) return false;
    }
  }
  return true;
}

export function runSelfTest() {
  const out = [];
  const s1 = straightFixture();
  const r1 = routeTree(s1.input);
  let pens = 0;
  const wallY = [{ a: [0, 2], b: [22, 2] }];
  for (const seg of r1.segments) if (segHit(seg.a, seg.b, wallY[0].a, wallY[0].b)) pens++;
  const trunk = r1.metrics.access;
  const diag = r1.segments.some(s => {
    const dx = Math.abs(s.b[0] - s.a[0]), dy = Math.abs(s.b[1] - s.a[1]);
    return dx > 0.2 && dy > 0.2;
  });
  const branches = r1.terminals.length === 4 && pens === 4;
  out.push({ name: "straight corridor + 4 rooms", pass: branches && !diag && r1.unreachable.length === 0 && trunk > 0.4, detail: `rooms ${r1.terminals.length}, penetrations ${pens}, access ${(trunk * 100).toFixed(0)}%, unreachable ${r1.unreachable.length}, diagonal ${diag}` });

  const s2 = lFixture();
  const r2 = routeTree(s2.input);
  const clear = clearanceOk(r2, s2.input);
  out.push({ name: "L corridor + 6 rooms", pass: r2.terminals.length === 6 && r2.unreachable.length === 0 && clear, detail: `reached ${r2.terminals.length}, clear ${clear}, len ${r2.metrics.lengthM}` });

  const s3 = blockFixture();
  const r3 = routeTree(s3.input);
  const crossed = r3.segments.some(s => segHitsBlocked(s.a, s.b, [s3.keep]));
  const enc = r3.unreachable.includes("ENC");
  const far = r3.terminals.some(t => t.roomId === "FAR");
  out.push({ name: "keep-out and enclosed room", pass: !crossed && enc && far, detail: `keep-out crossed ${crossed}, enclosed unreachable ${enc}, far reached ${far}` });

  const s4 = rotFixture();
  const r4 = routeTree(s4.input);
  const ortho = orthoToWalls(r4, s4.input);
  out.push({ name: "rotated L + wing", pass: r4.unreachable.length === 0 && ortho && r4.terminals.length === 4, detail: `reached ${r4.terminals.length}, orthogonal ${ortho}, unreachable ${r4.unreachable.join(",")}` });
  return out;
}

// ---- P44: router-native side by side ----------------------------------------------------------------
const pk = p => (+p[0]).toFixed(3) + "," + (+p[1]).toFixed(3);
const axisOfSeg = s => { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1]; if (hypot(dx, dy) < 0.05) return null; return Math.abs(dy) < 0.02 ? "h" : Math.abs(dx) < 0.02 ? "v" : null; };
const lineC = (s, ax) => ax === "h" ? (s.a[1] + s.b[1]) / 2 : (s.a[0] + s.b[0]) / 2;
const spanOf = (s, ax) => ax === "h" ? [Math.min(s.a[0], s.b[0]), Math.max(s.a[0], s.b[0])] : [Math.min(s.a[1], s.b[1]), Math.max(s.a[1], s.b[1])];
const isFixed = (p, fixedPts) => fixedPts.some(f => f && hypot(f[0] - p[0], f[1] - p[1]) < 0.03);

/** Two pieces of one route leaving one point in the same direction on one line: the longer one is re-hung on the
 *  far end of the shorter one (one trunk + tee). Far ends that are terminals/the source are left alone. Edits in place. */
export function mergeDoubled(segs, fixedPts) {
  let n = 0;
  for (let it = 0; it < 60; it++) {
    const at = new Map();
    segs.forEach((s, i) => { for (const p of [s.a, s.b]) { const k = pk(p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
    let hit = null;
    outer: for (const [k, list] of at) {
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const A = segs[list[i]], B = segs[list[j]];
        const P = pk(A.a) === k ? A.a : A.b;
        const fa = pk(A.a) === k ? A.b : A.a, fb = pk(B.a) === k ? B.b : B.a;
        const va = [fa[0] - P[0], fa[1] - P[1]], vb = [fb[0] - P[0], fb[1] - P[1]];
        const la = hypot(...va), lb = hypot(...vb);
        if (la < 0.05 || lb < 0.05) continue;
        if ((va[0] * vb[0] + va[1] * vb[1]) / (la * lb) < 0.999) continue;
        if (Math.abs(va[0] * vb[1] - va[1] * vb[0]) / Math.max(la, lb) > 0.02) continue;
        const [L, far] = la <= lb ? [B, fa] : [A, fb];
        if (Math.abs(la - lb) < 0.02) continue;
        if (isFixed(far, fixedPts || [])) continue;
        hit = { L, P, far }; break outer;
      }
    }
    if (!hit) break;
    if (pk(hit.L.a) === pk(hit.P)) hit.L.a = hit.far.slice(); else hit.L.b = hit.far.slice();
    n++;
  }
  return n;
}

/** Runs of this route that lie on a plan line of the other system (avoid) closer than sepM (centre to centre)
 *  are moved sideways to sepM. Free points move (perpendicular branches stretch); terminals and the source keep
 *  their place and get a jog piece. A shift that would leave the rooms is tried on the other side, else skipped.
 *  Edits segs in place. Returns { runs, jogs, left }. */
export function laneApart(segs, avoid, opts) {
  const o = { sepM: 0.5, minM: 0.3, passes: 3, fixedPts: [], rooms: [], laneSign: 1, ...(opts || {}) };
  const av = (avoid || []).map(t => ({ a: asPt(t.a), b: asPt(t.b) })).filter(t => t.a && t.b).map(t => ({ ...t, ax: axisOfSeg(t) })).filter(t => t.ax);
  let runs = 0, jogs = 0;
  const overlapsOf = s => {
    const ax = axisOfSeg(s); if (!ax) return [];
    const c = lineC(s, ax), [lo, hi] = spanOf(s, ax), out = [];
    for (const t of av) {
      if (t.ax !== ax) continue;
      const [tl, th] = spanOf(t, ax), ov = Math.min(hi, th) - Math.max(lo, tl);
      if (ov < o.minM) continue;
      const d = Math.abs(c - lineC(t, ax));
      if (d < o.sepM - 1e-3) out.push({ ov, tc: lineC(t, ax), d });
    }
    return out;
  };
  const inRooms = p => !o.rooms.length || insideAny(o.rooms, p[0], p[1]);
  for (let pass = 0; pass < o.passes; pass++) {
    let moved = false;
    const done = new Set();
    for (let i = 0; i < segs.length; i++) {
      if (done.has(i)) continue;
      const s0 = segs[i], ov0 = overlapsOf(s0);
      if (!ov0.length) continue;
      const ax = axisOfSeg(s0), c0 = lineC(s0, ax);
      // the run: connected pieces on the same line
      const run = new Set([i]), st = [i];
      while (st.length) {
        const s = segs[st.pop()];
        for (let j = 0; j < segs.length; j++) {
          if (run.has(j)) continue;
          const q = segs[j];
          if (axisOfSeg(q) !== ax || Math.abs(lineC(q, ax) - c0) > 0.01) continue;
          const ks = [pk(s.a), pk(s.b)];
          if (ks.includes(pk(q.a)) || ks.includes(pk(q.b))) { run.add(j); st.push(j); }
        }
      }
      let need = 0, vote = 0;
      for (const j of run) for (const x of overlapsOf(segs[j])) { need = Math.max(need, o.sepM - x.d); vote += (c0 - x.tc === 0 ? o.laneSign * 1e-3 : Math.sign(c0 - x.tc)) * x.ov; }
      for (const j of run) done.add(j);
      if (need <= 1e-3) continue;
      const pts = new Map();
      for (const j of run) for (const p of [segs[j].a, segs[j].b]) pts.set(pk(p), p.slice());
      const tryShift = sh => [...pts.values()].every(p => inRooms(ax === "h" ? [p[0], p[1] + sh] : [p[0] + sh, p[1]]));
      let dir = vote >= 0 ? 1 : -1, shift = dir * need;
      if (!tryShift(shift)) {
        // other side: past the other line by sepM
        const tc = overlapsOf(s0)[0].tc, alt = (tc - dir * o.sepM) - c0;
        if (tryShift(alt)) shift = alt; else if (tryShift(shift / 2) && need / 2 > 0.05) shift = shift / 2; else continue;
      }
      shift = +shift.toFixed(3);
      for (const [k, p] of pts) {
        const np = ax === "h" ? [p[0], +(p[1] + shift).toFixed(3)] : [+(p[0] + shift).toFixed(3), p[1]];
        const others = segs.map((q, j) => j).filter(j => !run.has(j) && (pk(segs[j].a) === k || pk(segs[j].b) === k));
        const free = !isFixed(p, o.fixedPts) && others.every(j => { const a2 = axisOfSeg(segs[j]); return a2 && a2 !== ax; });
        if (free) {
          for (const j of others) { if (pk(segs[j].a) === k) segs[j].a = np.slice(); else segs[j].b = np.slice(); }
        } else { segs.push({ a: p.slice(), b: np.slice(), pen: 0 }); jogs++; }
        for (const j of run) { if (pk(segs[j].a) === k) segs[j].a = np.slice(); if (pk(segs[j].b) === k) segs[j].b = np.slice(); }
      }
      runs++; moved = true;
    }
    if (!moved) break;
  }
  const left = segs.reduce((n, s) => n + (overlapsOf(s).length ? 1 : 0), 0);
  return { runs, jogs, left };
}
