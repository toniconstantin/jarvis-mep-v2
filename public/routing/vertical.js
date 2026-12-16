/**
 * P46 — vertical duct pieces inside a storey (pure ES module, no DOM).
 *
 * The router stays planar and every horizontal duct keeps its height from the top-of-void rule (layers.js → dz,
 * elevation.js → absolute z). Where two connected ducts end up at different heights, or where a duct meets its
 * terminal or its AHU, the network needs a real vertical piece. These are derived on every solve – never stored as
 * input – so old projects load unchanged. A vertical piece is a local transition only:
 *   dip      – at a crossing dip (the smaller duct drops under the other and comes back up)
 *   offset   – a manual elevation offset (e.g. to pass under a beam)
 *   terminal – the drop from the duct to the terminal (ceiling diffuser face or wall-mounted terminal)
 *   source   – the rise from the AHU outlet to the duct under the slab
 * Each piece: plan point, z0 (upstream end) / z1 (downstream end), length |Δz|, the section, flow, velocity and
 * friction of the duct it belongs to (the downstream "child"), and its elbows (2 for an offset between two horizontal
 * ducts, 1 at a terminal or AHU). Its Δp = R·L + Σζ·p_dyn counts on every terminal path through it.
 */

export const VERT_DEFAULTS = { minDz: 0.02, zetaElbow: null };
const r3 = v => Math.round(v * 1000) / 1000;
const r2 = v => Math.round(v * 100) / 100;

/**
 * raw    = { nodes, segs } of the storey
 * U      = solved storey (Ml + jmLayers + jmElev): segs[id] = { z, h, w, shape, Q, v, R, sys, up, down, dz }
 * opts   = { termZ(nid) → absolute face z of a terminal | null, sourceZ(nid) → AHU outlet z | null,
 *            manual(id) → true when the duct has a manual elevation offset, dips: Set of dipped duct ids,
 *            zetaElbow (default 0.3 per 90° elbow), pd(v, sys) → dynamic pressure Pa (default ρ=1.2), minDz }
 * Returns { pieces: { id: piece }, byNode: { nid: [id] }, bySeg: { segId: [id] }, list: [piece] }.
 */
export function verticalPieces(raw, U, opts) {
  const o = { ...VERT_DEFAULTS, ...(opts || {}) };
  const minDz = o.minDz, zeta = o.zetaElbow != null ? +o.zetaElbow : 0.3;
  const pd = o.pd || ((v) => 0.6 * v * v);
  const S = (U && U.segs) || {}, nodes = (raw && raw.nodes) || {};
  const dips = o.dips || new Set(), manual = o.manual || (() => false);
  const pieces = {}, byNode = {}, bySeg = {}, list = [];
  const parentOf = {};
  // under the top-of-void rule ducts of different size share the same TOP (incl. insulation): a reducer there is
  // top-flat and needs no vertical piece. A vertical piece is the change of that top level (dip, offset).
  const topOf = (s) => (s.zOK != null ? +s.zOK + (s.zUK != null && s.zUKins != null ? +s.zUK - +s.zUKins : 0) : +s.z + (+s.h || 0.2) / 2);
  for (const id in S) { const s = S[id]; if (s && s.down != null) parentOf[s.down] = id; }
  const add = (p) => {
    if (!(p.L >= minDz)) return;
    p.L = r3(p.L);
    p.dpR = r2(p.R * p.L);
    p.dpZ = r2(p.elbows * zeta * pd(p.v, p.sys));
    p.dp = r2(p.dpR + p.dpZ);
    pieces[p.id] = p; list.push(p);
    (byNode[p.node] = byNode[p.node] || []).push(p.id);
    (bySeg[p.seg] = bySeg[p.seg] || []).push(p.id);
  };
  const base = (id, node, kind, z0, z1, elbows) => {
    const s = S[id], n = nodes[node] || {};
    return { id: "V:" + node + ":" + id, node, seg: id, kind, x: +n.x, y: +n.y, z0: r3(z0), z1: r3(z1), zLo: r3(Math.min(z0, z1)), zHi: r3(Math.max(z0, z1)),
      L: Math.abs(z1 - z0), dir: z1 < z0 ? "down" : "up", elbows, sys: s.sys || null, shape: s.shape === "round" ? "round" : "rect", w: +s.w || 0, h: +s.h || 0,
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
        const p = base(id, up, isMan ? "offset" : dips.has(id) || dips.has(pid) ? "dip" : "offset", s.z - dTop, s.z, 2);
        p.manual = isMan;
        add(p);
      }
    } else if (up != null && nodes[up] && nodes[up].kind === "source" && o.sourceZ) {
      const z0 = o.sourceZ(up);
      if (z0 != null && Math.abs(s.z - z0) >= minDz) add(base(id, up, "source", z0, s.z, 1));
    }
    // 2) at the downstream node: duct → terminal face
    const dn = s.down;
    if (dn != null && nodes[dn] && nodes[dn].kind === "terminal" && o.termZ) {
      const zt = o.termZ(dn);
      if (zt != null && Math.abs(s.z - zt) >= minDz) add(base(id, dn, "terminal", s.z, zt, 1));
    }
  }
  return { pieces, byNode, bySeg, list };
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
    const v = { L: 0, dpR: 0, dpZ: 0, elbows: 0, ids: [] };
    for (const sid of p.segs || []) for (const vid of (vert.bySeg[sid] || [])) {
      const q = vert.pieces[vid];
      v.L += q.L; v.dpR += q.dpR; v.dpZ += q.dpZ; v.elbows += q.elbows; v.ids.push(vid);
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

/** Per storey: counts per kind, total length, Δp of the pieces on the critical paths. */
export function verticalSummary(vert, systems) {
  const byKind = { dip: 0, offset: 0, terminal: 0, source: 0 };
  let L = 0;
  for (const p of vert.list) { byKind[p.kind] = (byKind[p.kind] || 0) + 1; L += p.L; }
  const crit = (systems || []).map(sy => sy.crit && sy.crit.vert ? { source: sy.source, sys: sy.sys, dpVert: r2(sy.crit.vert.dpR + sy.crit.vert.dpZ), Lvert: sy.crit.vert.L, dp: r2(sy.crit.dp) } : null).filter(Boolean);
  return { count: vert.list.length, byKind, L: r2(L), crit };
}

/** Findings: VERT-INFO (what was added) and VERT-MANUAL (manual offsets: only to pass an obstacle). */
export function verticalFindings(vert, opts) {
  const o = opts || {}, lab = o.label || (id => id);
  const out = [];
  const man = vert.list.filter(p => p.manual);
  const s = verticalSummary(vert, o.systems);
  if (vert.list.length) out.push({ rule: "VERT-INFO", lvl: "info",
    msg: vert.list.length + " vertical duct piece(s), " + String(s.L).replace(".", ",") + " m (" + s.byKind.dip + " at crossing dips, " + s.byKind.terminal + " terminal drops, " + s.byKind.source + " AHU connections, " + s.byKind.offset + " offsets). Their length, elbows and Δp count in the critical path.",
    items: vert.list.filter(p => p.kind !== "terminal").slice(0, 40).map(p => ({ text: p.kind + " " + lab(p.seg) + " · " + (p.dir === "down" ? "↓ " : "↑ ") + Math.round(p.L * 1000) + " mm · " + p.elbows + " elbow(s) · " + String(p.dp).replace(".", ",") + " Pa", x: p.x, y: p.y, sel: p.seg })) });
  if (man.length) out.push({ rule: "VERT-MANUAL", lvl: "info",
    msg: man.length + " vertical piece(s) come from manual elevation offsets. Ducts stay as high as possible under the slab; keep an offset only to pass an obstacle (beam, pipe) and say why.",
    items: man.slice(0, 40).map(p => ({ text: lab(p.seg) + " · " + Math.round(p.L * 1000) + " mm", x: p.x, y: p.y, sel: p.seg })) });
  return out;
}

/** UK target (absolute, m) → stored dz (offset from the model void centre) for a duct of outer height h. */
export function dzForBottom(voidCentreZ, ukTarget, h) { return r3(+ukTarget + (+h || 0) / 2 - voidCentreZ); }
