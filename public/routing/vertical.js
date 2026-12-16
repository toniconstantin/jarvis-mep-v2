/**
 * P46/P47 — vertical duct pieces inside a storey (pure ES module, no DOM).
 *
 * The router stays planar and every horizontal duct keeps its height from the top-of-void rule (layers.js → dz,
 * elevation.js → absolute z). Where two connected ducts end up at different heights, or where a duct meets its
 * terminal or its AHU, the network has a real vertical piece. A vertical piece is a local transition only:
 *   dip      – at a crossing dip (the smaller duct drops under the other and comes back up)
 *   offset   – an offset under an obstacle (beam, pipe): drawn by the engineer or proposed by Jarvis
 *   terminal – the drop from the duct to the terminal (ceiling diffuser face or wall-mounted terminal)
 *   source   – the rise from the AHU outlet to the duct under the slab
 *
 * P47: pieces are STORED network elements (net.verts = { id: record }) with their own id ("VP12"), their own
 * properties (bend 45°/90°, bend radius, note) and their cached geometry (z0, z1, L, elbows, Δp), so they are saved
 * with the project, selectable and editable as objects and exported as IfcDuctSegment + IfcDuctFitting (bends).
 * Their HEIGHT stays consistent with the absolute-Z model: the geometry follows from the duct heights (top-of-void
 * rule, dips, a duct's elevation offset, a terminal's mount) and is re-synchronised on every solve; editing a piece
 * edits that input (e.g. its height → the elevation of the duct below it). Matching is by node + duct, then node +
 * kind, so a piece keeps its id and its properties while the network is edited around it.
 *
 * Each piece: plan point, z0 (upstream end) / z1 (downstream end), length |Δz|, the section, flow, velocity and
 * friction of the duct it belongs to, and its elbows: 2 for an offset/dip between two horizontal ducts (45° by
 * default for a short offset, 90° above offset45MaxDz), 1 × 90° at a ceiling terminal or an AHU, 2 × 90° at a
 * wall-mounted terminal. ζ per elbow from the fitting tables (ζ90 by r/d, angle factor K45 ≈ 0.6). Δp = R·L + Σζ·p_dyn,
 * counted on every terminal path through the piece (critical path, fan duty, SFP).
 */

export const VERT_DEFAULTS = { minDz: 0.02, offset45MaxDz: 0.5, rd: 0.75 };
const r3 = v => Math.round(v * 1000) / 1000;
const r2 = v => Math.round(v * 100) / 100;

// fallback ζ tables (same as public/physics/airPhysics.js, simplified ASHRAE / VDI 3803, rough ±30 %)
const BEND90_ROUND = [[0, 1.2], [0.5, 0.71], [0.75, 0.33], [1.0, 0.22], [1.5, 0.15], [2.0, 0.13]];
const BEND90_RECT = [[0, 1.25], [0.5, 0.62], [0.75, 0.35], [1.0, 0.25], [1.5, 0.18], [2.0, 0.15]];
const BEND_ANGLE = [[0, 0], [15, 0.2325], [20, 0.31], [30, 0.45], [45, 0.6], [60, 0.78], [75, 0.9], [90, 1.0]];
function lerp(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const a = tab[i - 1], b = tab[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
  return tab[tab.length - 1][1];
}
/** ζ of one elbow in the vertical plane. For a rectangular duct the bend plane contains its HEIGHT, so the
 *  "W" of r/W is the duct height and the aspect factor (flat duct bent the hard way) does not apply. */
export function elbowZeta(angle, o) {
  o = o || {};
  const rd = o.rd != null && isFinite(+o.rd) ? +o.rd : VERT_DEFAULTS.rd;
  return lerp(o.shape === "round" ? BEND90_ROUND : BEND90_RECT, Math.max(0, rd)) * lerp(BEND_ANGLE, Math.max(0, Math.min(90, +angle || 90)));
}

export const ELBOW_ANGLES = [15, 30, 45, 90];
/** P48: auto elbow angle of an offset / dip from its height difference Δz:
 *  ≤ 150 mm → 15°, ≤ 300 mm → 30°, ≤ 500 mm → 45°, above → 90°. A shallower angle makes a longer, gentler slope
 *  (plan run = Δz / tan θ); if that run does not fit on the two ducts (avail = plan length available, m), the next
 *  steeper standard angle is used. */
export function autoAngle(L, avail) {
  let a = L <= 0.5 + 1e-9 ? 45 : 90; // auto = classic 45° offset up to 0,5 m; 15°/30° only when chosen (long plan run)
  if (avail != null && isFinite(avail)) while (a < 90 && L / Math.tan(a * Math.PI / 180) > avail + 1e-9) a = ELBOW_ANGLES[ELBOW_ANGLES.indexOf(a) + 1];
  return a;
}
const fits = (L, a, avail) => a >= 90 || avail == null || !isFinite(avail) || L / Math.tan(a * Math.PI / 180) <= avail + 1e-9;
/** Elbows of a piece: { n, angle }. pref = stored bend "15" | "30" | "45" | "90" | undefined (auto). */
export function elbowPlan(kind, L, pref, wall, maxDz45, avail) {
  if (kind === "dip" || kind === "offset") {
    const want = ELBOW_ANGLES.includes(+pref) && pref != null && pref !== "" ? +pref : null;
    if (!want) return { n: 2, angle: autoAngle(L, avail) };
    let a = want;
    while (!fits(L, a, avail)) a = ELBOW_ANGLES[ELBOW_ANGLES.indexOf(a) + 1];
    return { n: 2, angle: a };
  }
  return { n: kind === "terminal" && wall ? 2 : 1, angle: 90 };
}
/** Plan run (m) of the sloped part of an offset with elbow angle θ: Δz / tan θ (0 for 90°). */
export function slopeRun(L, angle) { return angle >= 90 ? 0 : L / Math.tan(angle * Math.PI / 180); }

/**
 * raw    = { nodes, segs, verts? } of the storey (verts = stored pieces from the last solve, matched for ids/properties)
 * U      = solved storey (Ml + jmLayers + jmElev): segs[id] = { z, h, w, shape, Q, v, R, sys, up, down, dz }
 * opts   = { termZ(nid) → absolute face z of a terminal | null, sourceZ(nid) → AHU outlet z | null,
 *            wall(nid) → true for a wall-mounted terminal, manual(id) → true when the duct has an elevation offset,
 *            dips: Set of dipped duct ids, bendZeta(angle, {rd, shape, w, h}) (default elbowZeta),
 *            zetaElbow (legacy constant ζ per 90° elbow, scaled by the angle factor), rd (default bend r/d),
 *            pd(v, sys) → dynamic pressure Pa (default ρ=1.2), minDz, offset45MaxDz, stored, newId() → id }
 * Returns { pieces: { id: piece }, byNode: { nid: [id] }, bySeg: { segId: [id] }, list: [piece], byKey }.
 */
export function verticalPieces(raw, U, opts) {
  const o = { ...VERT_DEFAULTS, ...(opts || {}) };
  const minDz = o.minDz;
  const pd = o.pd || ((v) => 0.6 * v * v);
  const S = (U && U.segs) || {}, nodes = (raw && raw.nodes) || {};
  const dips = o.dips || new Set(), manual = o.manual || (() => false), wall = o.wall || (() => false);
  const stored = o.stored || (raw && raw.verts) || {};
  const pieces = {}, byNode = {}, bySeg = {}, list = [], byKey = {};
  const parentOf = {};
  // identity: stored records by key (node|seg) and by node+kind for re-binding after the duct below was split/renamed
  const sKey = {}, sNodeKind = {}, used = new Set();
  let maxN = 0;
  for (const id in stored) {
    const r = stored[id]; if (!r) continue;
    sKey[r.key || (r.node + "|" + r.seg)] = r;
    (sNodeKind[r.node + "|" + r.kind] = sNodeKind[r.node + "|" + r.kind] || []).push(r);
    const m = /^VP(\d+)$/.exec(id); if (m) maxN = Math.max(maxN, +m[1]);
  }
  const newId = o.newId || (() => "VP" + (++maxN));
  const topOf = (s) => (s.zOK != null ? +s.zOK + (s.zUK != null && s.zUKins != null ? +s.zUK - +s.zUKins : 0) : +s.z + (+s.h || 0.2) / 2);
  for (const id in S) { const s = S[id]; if (s && s.down != null) parentOf[s.down] = id; }
  const zetaOf = (angle, p) => {
    if (o.bendZeta) return +o.bendZeta(angle, { rd: p.rd != null ? p.rd : o.rd, shape: p.shape, w: p.h || p.w, h: p.w });
    if (o.zetaElbow != null) return +o.zetaElbow * lerp(BEND_ANGLE, angle);
    return elbowZeta(angle, { rd: p.rd != null ? p.rd : o.rd, shape: p.shape });
  };
  const pending = [];
  const add = (p) => { if (p.L >= minDz) pending.push(p); };
  const base = (id, node, kind, z0, z1) => {
    const s = S[id], n = nodes[node] || {};
    return { key: node + "|" + id, node, seg: id, kind, x: +n.x, y: +n.y, z0: r3(z0), z1: r3(z1), zLo: r3(Math.min(z0, z1)), zHi: r3(Math.max(z0, z1)),
      L: Math.abs(z1 - z0), dir: z1 < z0 ? "down" : "up", sys: s.sys || null, shape: s.shape === "round" ? "round" : "rect", w: +s.w || 0, h: +s.h || 0,
      Q: +s.Q || 0, v: +s.v || 0, R: +s.R || 0 };
  };
  for (const id in S) {
    const s = S[id];
    if (!s || s.z == null || !s.sys) continue;
    // 1) at the upstream node: parent duct → this duct (offset / dip), or AHU outlet → duct
    const up = s.up, pid = up != null ? parentOf[up] : null;
    if (pid && S[pid] && S[pid].z != null) {
      const dTop = topOf(s) - topOf(S[pid]);
      if (Math.abs(dTop) >= minDz) {
        const isMan = !!(manual(id) || manual(pid));
        const p = base(id, up, isMan ? "offset" : dips.has(id) || dips.has(pid) ? "dip" : "offset", s.z - dTop, s.z);
        p.manual = isMan; p.parent = pid;
        add(p);
      }
    } else if (up != null && nodes[up] && nodes[up].kind === "source" && o.sourceZ) {
      const z0 = o.sourceZ(up);
      if (z0 != null && Math.abs(s.z - z0) >= minDz) add(base(id, up, "source", z0, s.z));
    }
    // 2) at the downstream node: duct → terminal face
    const dn = s.down;
    if (dn != null && nodes[dn] && nodes[dn].kind === "terminal" && o.termZ) {
      const zt = o.termZ(dn);
      if (zt != null && Math.abs(s.z - zt) >= minDz) { const p = base(id, dn, "terminal", s.z, zt); p.wall = !!wall(dn); add(p); }
    }
  }
  // ids + stored properties: exact key first, then node + kind; new pieces get the next free VPn
  const bind = (p, r) => {
    used.add(r.id); p.id = r.id;
    for (const k of ["bend", "rd", "note", "user", "name"]) if (r[k] != null && r[k] !== "") p[k] = r[k];
  };
  for (const p of pending) { const r = sKey[p.key]; if (r && !used.has(r.id)) bind(p, r); }
  for (const p of pending) {
    if (p.id) continue;
    const r = (sNodeKind[p.node + "|" + p.kind] || []).find((x) => !used.has(x.id));
    if (r) { bind(p, r); continue; }
    if (p.kind === "dip" || p.kind === "offset") {   // a dip that became an offset (or back) at the same joint
      const alt = (sNodeKind[p.node + "|" + (p.kind === "dip" ? "offset" : "dip")] || []).find((x) => !used.has(x.id));
      if (alt) { bind(p, alt); continue; }
    }
    p.id = newId();
  }
  const plen = (a, b) => { const A = nodes[a], B = nodes[b]; return A && B ? Math.hypot(B.x - A.x, B.y - A.y) : 0; };
  for (const p of pending) {
    p.rise = r3(p.L);
    if ((p.kind === "dip" || p.kind === "offset") && p.parent && S[p.parent]) {
      const P = S[p.parent], C = S[p.seg];
      const A = nodes[P.up], N = nodes[p.node], B = nodes[C.down];
      let dx = 0, dy = 0;
      if (A && B && Math.hypot(B.x - A.x, B.y - A.y) > 1e-6) { dx = B.x - A.x; dy = B.y - A.y; }
      else if (A && N) { dx = N.x - A.x; dy = N.y - A.y; }
      // P48: slope direction. Straight run (parent ∥ seg): along the run. Piece into a branch / after a bend
      // (parent ⊥ seg): the slope lies on the downstream piece, starting at the joint.
      const dirOf = (sg) => { if (!sg) return null; const a = nodes[sg.up], b = nodes[sg.down]; if (!a || !b) return null; const l = Math.hypot(b.x - a.x, b.y - a.y); return l > 1e-6 ? [(b.x - a.x) / l, (b.y - a.y) / l] : null; };
      const dP = dirOf(P), dC = dirOf(C);
      p.slopeAt = "mid";
      if (dP && dC && Math.abs(dP[0] * dC[0] + dP[1] * dC[1]) < 0.95) { dx = dC[0]; dy = dC[1]; p.slopeAt = "seg"; }
      else if (dP) { dx = dP[0]; dy = dP[1]; }
      const dl = Math.hypot(dx, dy) || 1;
      p.dx = Math.round(dx / dl * 1000) / 1000 || 0; p.dy = Math.round(dy / dl * 1000) / 1000 || 0;
      const side = (seg, farNode) => {
        let a = Math.max(0, plen(seg.up, seg.down) - 0.1);
        const nb = pending.find((q) => q !== p && (q.kind === "dip" || q.kind === "offset") && q.node === farNode && (q.seg === seg.id || q.parent === seg.id));
        if (nb) a = a / 2;   // two vertical pieces share this duct
        return a;
      };
      p.avail = r3((side(P, P.up) + side(C, C.down)));
    }
  }
  for (const p of pending) {
    const e = elbowPlan(p.kind, p.rise, p.bend, p.wall, o.offset45MaxDz, p.avail);
    p.elbows = e.n; p.angle = e.angle;
    p.zeta = r3(zetaOf(e.angle, p));
    p.L = r3(p.L);
    if (p.elbows === 2 && (p.kind === "dip" || p.kind === "offset")) {
      p.run = r3(slopeRun(p.rise, p.angle));          // plan length of the sloped piece
      p.L = r3(p.angle >= 90 ? p.rise : p.rise / Math.sin(p.angle * Math.PI / 180));   // developed length along the slope
      if (p.bend && +p.bend !== p.angle) p.bendLimited = +p.bend;
    }
    p.dpR = r2(p.R * p.L);
    p.dpZ = r2(p.elbows * p.zeta * pd(p.v, p.sys));
    p.dp = r2(p.dpR + p.dpZ);
    pieces[p.id] = p; list.push(p); byKey[p.key] = p.id;
    (byNode[p.node] = byNode[p.node] || []).push(p.id);
    (bySeg[p.seg] = bySeg[p.seg] || []).push(p.id);
  }
  return { pieces, byNode, bySeg, list, byKey };
}

/** The stored form of the pieces (net.verts): identity, properties and cached geometry. */
export function storedRecords(vert) {
  const out = {};
  for (const p of vert.list) {
    const r = { id: p.id, key: p.key, node: p.node, seg: p.seg, kind: p.kind, dir: p.dir, z0: p.z0, z1: p.z1, L: p.L, elbows: p.elbows, angle: p.angle, zeta: p.zeta, dp: p.dp };
    if (p.run != null) { r.rise = p.rise; r.run = p.run; if (p.slopeAt) r.slopeAt = p.slopeAt; }
    for (const k of ["bend", "rd", "note", "user", "name"]) if (p[k] != null && p[k] !== "") r[k] = p[k];
    out[p.id] = r;
  }
  return out;
}

/** Writes the pieces into net.verts when anything changed. Returns true when net.verts was replaced. */
export function syncStored(net, vert) {
  const next = storedRecords(vert);
  if (JSON.stringify(next) === JSON.stringify(net.verts || {})) return false;
  net.verts = next;
  return true;
}

/** Height edit of an offset/dip piece: the new stored dz of the duct below it (keeps the absolute-Z model). */
export function dzForPieceHeight(piece, childDz, newDeltaZ) {
  const cur = +piece.z1 - +piece.z0;
  return r3((+childDz || 0) + (+newDeltaZ - cur));
}

/** Point at distance d (m) from a along a→b, clamped inside the segment by margin m. */
export function pointAlong(a, b, d, m) {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, mm = m != null ? m : 0.15;
  const t = Math.max(mm, Math.min(L - mm, +d)) / L;
  return { x: r3(a.x + (b.x - a.x) * t), y: r3(a.y + (b.y - a.y) * t), t, L };
}

/**
 * Adds the vertical pieces to the terminal paths (Ml paths: { terminal, source, L, dpR, dpZ, dp, nb, segs }) and
 * re-picks the critical path per system. A piece counts on a path when its duct is on that path.
 * Returns { paths, changed, addDp: { terminal: Pa } }; paths and systems are updated in place.
 */
export function applyToPaths(paths, systems, vert) {
  const addDp = {};
  let changed = 0;
  for (const p of paths || []) {
    if (p.vert) { p.L -= p.vert.L; p.dpR -= p.vert.dpR; p.dpZ -= p.vert.dpZ; p.dp -= p.vert.dpR + p.vert.dpZ; p.nb -= p.vert.elbows; }   // idempotent re-apply
    const v = { L: 0, dpR: 0, dpZ: 0, elbows: 0, e45: 0, e90: 0, ids: [] };
    for (const sid of p.segs || []) for (const vid of (vert.bySeg[sid] || [])) {
      const q = vert.pieces[vid];
      v.L += q.L; v.dpR += q.dpR; v.dpZ += q.dpZ; v.elbows += q.elbows; v.ids.push(vid);
      if (q.angle === 45) v.e45 += q.elbows; else v.e90 += q.elbows;
    }
    v.L = r3(v.L); v.dpR = r2(v.dpR); v.dpZ = r2(v.dpZ);
    p.vert = v;
    p.L += v.L; p.dpR += v.dpR; p.dpZ += v.dpZ; p.dp += v.dpR + v.dpZ; p.nb = (p.nb || 0) + v.elbows;
    if (v.ids.length) { changed++; addDp[p.terminal] = r2(v.dpR + v.dpZ); }
  }
  for (const sy of systems || []) {
    const mine = (paths || []).filter(p => p.source === sy.source);
    if (mine.length) sy.crit = mine.reduce((a, b) => (!a || b.dp > a.dp ? b : a), null);
  }
  return { paths, changed, addDp };
}

/** Per storey: counts per kind, elbows per angle, total length, Δp of the pieces on the critical paths. */
export function verticalSummary(vert, systems) {
  const byKind = { dip: 0, offset: 0, terminal: 0, source: 0 }, elbows = { e45: 0, e90: 0 };
  let L = 0;
  for (const p of vert.list) { byKind[p.kind] = (byKind[p.kind] || 0) + 1; L += p.L; if (p.angle === 45) elbows.e45 += p.elbows; else elbows.e90 += p.elbows; }
  const crit = (systems || []).map(sy => sy.crit && sy.crit.vert ? { source: sy.source, sys: sy.sys, dpVert: r2(sy.crit.vert.dpR + sy.crit.vert.dpZ), Lvert: sy.crit.vert.L, e45: sy.crit.vert.e45, e90: sy.crit.vert.e90, dp: r2(sy.crit.dp) } : null).filter(Boolean);
  return { count: vert.list.length, byKind, elbows, L: r2(L), crit };
}

/** Findings: VERT-INFO (what is there) and VERT-MANUAL (offsets under obstacles: keep them only with a reason). */
export function verticalFindings(vert, opts) {
  const o = opts || {}, lab = o.label || (id => id);
  const out = [];
  const man = vert.list.filter(p => p.manual);
  const s = verticalSummary(vert, o.systems);
  if (vert.list.length) out.push({ rule: "VERT-INFO", lvl: "info",
    msg: vert.list.length + " vertical duct piece(s), " + String(s.L).replace(".", ",") + " m (" + s.byKind.dip + " at crossing dips, " + s.byKind.terminal + " terminal drops, " + s.byKind.source + " AHU connections, " + s.byKind.offset + " offsets; " + s.elbows.e45 + " × 45° and " + s.elbows.e90 + " × 90° elbows). Their length, elbows and Δp count in the critical path.",
    items: vert.list.filter(p => p.kind !== "terminal").slice(0, 40).map(p => ({ text: p.id + " " + p.kind + " " + lab(p.seg) + " · " + (p.dir === "down" ? "↓ " : "↑ ") + Math.round(p.L * 1000) + " mm · " + p.elbows + "×" + p.angle + "° · " + String(p.dp).replace(".", ",") + " Pa", x: p.x, y: p.y, sel: p.seg, vert: p.id })) });
  if (man.length) out.push({ rule: "VERT-MANUAL", lvl: "info",
    msg: man.length + " vertical piece(s) come from offsets under obstacles. Ducts stay as high as possible under the slab; keep an offset only to pass an obstacle (beam, pipe) and note why.",
    items: man.slice(0, 40).map(p => ({ text: p.id + " " + lab(p.seg) + " · " + Math.round(p.L * 1000) + " mm" + (p.note ? " · " + p.note : ""), x: p.x, y: p.y, sel: p.seg, vert: p.id })) });
  return out;
}

/** UK target (absolute, m) → stored dz (offset from the model void centre) for a duct of outer height h. */
export function dzForBottom(voidCentreZ, ukTarget, h) { return r3(+ukTarget + (+h || 0) / 2 - voidCentreZ); }
