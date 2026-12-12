import { DEFAULT_WEIGHTS } from "./weights.js";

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
    W, H, N, minX, minY, half, R, blocked, clear, roomOf, pref, frame, walls, rooms, roomCorr, dominants,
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

function astar(g, sx, sy, six, siy, isGoal, goalHint, targetRoom, weights) {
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
      const stepCost = travel * g.zoneCost(nid, targetRoom) + turnCost + (penAdd ? weights.penetration : 0) + kink;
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

function rawScore(m, w) {
  return w.wLength * m.lengthM + w.wBend * m.bends + w.wPen * m.penetrations + w.wCritical * m.criticalM - w.wAccess * m.access * 10 - w.wPreferred * m.preferred * 10;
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

function graphParts(segments, source) {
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
  const root = sn ? find(sn) : null;
  const keep = segments.filter(s => root && find(kk(s.a)) === root);
  let parts = 0;
  const seen = new Set();
  for (const k of parent.keys()) {
    const r = find(k);
    if (seen.has(r)) continue;
    seen.add(r);
    parts++;
  }
  return { keep, parts, root, srcDist: bd };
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

function reattachLoose(g, segments, weights, source, blocked) {
  for (let pass = 0; pass < 4; pass++) {
    const noded = weldGraph(segments);
    const parted = graphParts(noded, source);
    if (parted.parts <= 1) {
      segments.length = 0;
      for (const s of noded) segments.push(s);
      return;
    }
    const rootSegs = parted.keep;
    const tree = new Set();
    rasterPoint(g, source.x, source.y, tree);
    for (const s of rootSegs) rasterSeg(g, s.a, s.b, tree);
    const { find, pts } = componentMap(noded);
    let sn = null, bd = Infinity;
    for (const [k, p] of pts) {
      const d = hypot(p[0] - source.x, p[1] - source.y);
      if (d < bd) { bd = d; sn = k; }
    }
    if (!sn) return;
    const root = find(sn);
    const loose = new Map();
    for (const [k, p] of pts) {
      if (find(k) === root) continue;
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
  // Outside the rooms is never cheap for a trunk: that is how trunks ended up
  // running outside the building footprint.
  const outside = Math.max(weights.otherPerM, weights.roomPerM) * 2;
  const w = input.trunkMode === "along"
    ? { ...weights, roomPerM: weights.corridorPerM, otherPerM: outside, targetPerM: weights.corridorPerM }
    : { ...weights, otherPerM: outside };
  let bestI = 0, bd = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = hypot(pts[i][0] - srcFree.x, pts[i][1] - srcFree.y);
    if (d < bd) { bd = d; bestI = i; }
  }
  linkToTree(g, pts[bestI][0], pts[bestI][1], tree, segments, treeSegs, srcFree, w);
  for (let i = bestI; i < pts.length - 1; i++) linkPair(g, pts[i], pts[i + 1], tree, segments, treeSegs, srcFree, w);
  for (let i = bestI; i > 0; i--) linkPair(g, pts[i], pts[i - 1], tree, segments, treeSegs, srcFree, w);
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
    if (isCorr(room) || SKIP_ROOM.test(`${room.use || ""} ${room.name || ""} ${room.category || ""}`)) continue;
    const hits = terms.filter(t => String(t.roomId) === String(room.id) || String(t.roomId) === String(room.no) || String(t.no) === String(room.no) || String(t.no) === String(room.id));
    const pushFail = () => { if (!failed.has(room.id)) { failed.add(room.id); unreachable.push(room.id); if (input.__why) input.__why[room.id] = "no free spot in the room"; } };
    if (hits.length) {
      for (const t of hits) {
        const key = (+t.x).toFixed(2) + "," + (+t.y).toFixed(2);
        if (seen.has(key)) continue;
        seen.add(key);
        const cell = cellInRoom(g, ri, +t.x, +t.y) || nearestFree(g, +t.x, +t.y, 1.8);
        if (!cell) { pushFail(); continue; }
        targets.push({ room, ri, ...cell, far: hypot(cell.x - source.x, cell.y - source.y) });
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
  for (const r of input.rooms || []) {
    if (!isCorr(r) || !r.polygon || r.polygon.length < 3) continue;
    const b = boxOf(r.polygon);
    if (Math.max(b.w, b.h) < 1.5) continue;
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
  for (const t of targets) {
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
  if (graphParts(clean, source).parts > 1) reattachLoose(g, clean, weights, source, input.blocked);
  clean = weldGraph(clean);
  const parted = graphParts(clean, source);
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
  clean = pruneDeadEnds(clean, keptTerms, srcFree, source);
  const linked = keptTerms.length > 0 && parted.srcDist < 1.5 && keptTerms.length >= Math.ceil(Math.max(terminals.length, 1) * 0.6);
  const metrics = metricsOf(clean, keptTerms, source, g, input.preferred);
  return {
    segments: clean.map(s => ({ a: [+s.a[0].toFixed(3), +s.a[1].toFixed(3)], b: [+s.b[0].toFixed(3), +s.b[1].toFixed(3)] })),
    tees,
    terminals: keptTerms,
    unreachable,
    why,
    metrics: { lengthM: metrics.lengthM, bends: metrics.bends, penetrations: metrics.penetrations, access: metrics.access, preferred: metrics.preferred, criticalM: metrics.criticalM },
    _penPts: metrics.penPts,
    _dominants: g.dominants,
    trunkSegs,
    linked: !!linked
  };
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

// ZUL and ABL share corridors: give each its own lane so the two trunks run
// side by side instead of on top of each other.
function laneShift(pts, lane, rooms) {
  if (!pts || !lane) return pts;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = hypot(dx, dy);
    if (l < 1e-6) { out.push(pts[i]); continue; }
    dx /= l; dy /= l;
    // snap the normal to the dominant axis so the lane stays orthogonal
    let nx = -dy, ny = dx;
    if (Math.abs(nx) > Math.abs(ny)) { nx = Math.sign(nx); ny = 0; } else { ny = Math.sign(ny) || 1; nx = 0; }
    const q = [pts[i][0] + nx * lane, pts[i][1] + ny * lane];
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
  if (central && corr) skeletons.push({ id: "central", label: "Central riser", pts: corridorPolyline({ ...input, source: central }) || corr, mode: "corridor", source: central });
  if (input.lane) for (const sk of skeletons) if (!/^drawn/.test(sk.id)) sk.pts = laneShift(sk.pts, +input.lane, input.rooms || []);
  const made = [];
  const soft = [];
  function take(sk, result, clearance) {
    if (!result || !(result.segments || []).length || !(result.terminals || []).length) return;
    if (result.linked === false) return;
    if (!(result.trunkSegs > 0) && sk.id !== "direct") return;
    const want = (input.targets || []).length;
    if (want >= 4 && result.terminals.length < Math.ceil(want * 0.55)) return;
    if (!rules || rules.ortho !== false) {
      if (!mostlyOrtho(result, rules ? rules.orthoTol : null)) return;
    }
    if ((!rules || rules.keepOn !== false) && (input.blocked || []).length && result.segments.some(s => segHitsBlocked(s.a, s.b, input.blocked))) return;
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
      const hit = segHit(s.a, s.b, w.a, w.b);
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
