/**
 * P50 — pinned ducts (I30): an accepted duct piece (or a whole run) can be pinned as one object.
 * Pure ES module, no DOM. The app glue is pins/boot.js.
 *
 * A pin is stored on the duct piece itself (ce.storeys[st].segs[id].pinned = 1), never in the project
 * rules (I30 corrects I23). Pinning freezes what the solver would otherwise re-derive:
 *   - size: the current solved section is written as the duct's own size (wMm / hMm or dMm + shape),
 *     flagged pinSize so unpinning gives sizing back to the solver (an existing size lock is kept);
 *   - height: the current solved elevation offset is kept as pinDz (the layer rule treats it as fixed);
 *   - geometry: both end nodes are fixed (moves, side-by-side, loop pruning and re-routes leave them).
 * The guard (snapshot + enforce) is the safety net behind the explicit refusals in the UI and the
 * routers: whatever path touched a pinned duct, it is put back as it was and reported.
 */

export const PIN_VERSION = 1;

/** Fields of a duct piece that a pin protects (everything else is solver output or bookkeeping). */
export const PIN_SEG_KEYS = ["a", "b", "pinned", "shape", "wMm", "hMm", "dMm", "dz", "pinDz", "sizeLock", "sys", "flex", "insul"];
const PIN_NODE_KEYS = ["x", "y", "kind"];

export const isPinned = s => !!(s && s.pinned);

/** Node ids that are an end of a pinned duct piece. */
export function fixedNodes(net) {
  const out = new Set();
  const segs = (net && net.segs) || {};
  for (const id in segs) { const s = segs[id]; if (isPinned(s)) { out.add(s.a); out.add(s.b); } }
  return out;
}
export function nodeFixed(net, nid) {
  const segs = (net && net.segs) || {};
  for (const id in segs) { const s = segs[id]; if (isPinned(s) && (s.a === nid || s.b === nid)) return true; }
  return false;
}

const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
function pick(o, keys) { const r = {}; for (const k of keys) if (o && o[k] !== undefined) r[k] = o[k]; return r; }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Snapshot of every pinned duct piece: key "st|id" → { st, id, seg (protected fields), nodes {id: {x,y,kind}}, full }. */
export function snapshot(storeys) {
  const base = {};
  for (const st in storeys || {}) {
    const S = storeys[st] || {}, segs = S.segs || {}, nodes = S.nodes || {};
    for (const id in segs) {
      const s = segs[id];
      if (!isPinned(s)) continue;
      const nd = {};
      for (const n of [s.a, s.b]) if (nodes[n]) nd[n] = clone(nodes[n]);
      base[st + "|" + id] = { st, id, seg: pick(s, PIN_SEG_KEYS), full: clone(s), nodes: nd };
    }
  }
  return base;
}

/**
 * Put every pinned duct of base back as it was in storeys (edited in place).
 * Returns [{ st, id, what: ["deleted" | "resized" | "moved" | "reconnected" | "lowered" | "unpinned" | "node deleted"] }].
 * New pins found in storeys that base does not know are adopted into base (returned in adopted).
 */
export function enforce(storeys, base) {
  const out = [], adopted = [];
  for (const key in base) {
    const b = base[key], S = storeys[b.st];
    if (!S) continue;
    S.segs = S.segs || {}; S.nodes = S.nodes || {};
    const what = [];
    let s = S.segs[b.id];
    if (!s) { S.segs[b.id] = s = clone(b.full); what.push("deleted"); }
    else {
      const now = pick(s, PIN_SEG_KEYS);
      if (!same(now, b.seg)) {
        if (now.a !== b.seg.a || now.b !== b.seg.b) what.push("reconnected");
        if (!now.pinned) what.push("unpinned");
        if (["shape", "wMm", "hMm", "dMm", "sizeLock"].some(k => !same(now[k], b.seg[k]))) what.push("resized");
        if (["dz", "pinDz"].some(k => !same(now[k], b.seg[k]))) what.push("lowered");
        if (!what.length) what.push("changed");
        for (const k of PIN_SEG_KEYS) { if (b.seg[k] === undefined) delete s[k]; else s[k] = clone(b.seg[k]); }
      }
    }
    for (const nid in b.nodes) {
      const n0 = b.nodes[nid], n = S.nodes[nid];
      if (!n) { S.nodes[nid] = clone(n0); what.push("node deleted"); continue; }
      const now = pick(n, PIN_NODE_KEYS), was = pick(n0, PIN_NODE_KEYS);
      if (!same(now, was)) { Object.assign(n, was); if (!what.includes("moved")) what.push("moved"); }
    }
    if (what.length) out.push({ st: b.st, id: b.id, what: [...new Set(what)] });
  }
  const fresh = snapshot(storeys);
  for (const k in fresh) if (!base[k]) { base[k] = fresh[k]; adopted.push(k); }
  out.adopted = adopted;
  return out;
}

/** Degree of each node in a storey network. */
function degrees(segs) { const d = {}; for (const id in segs) { const s = segs[id]; if (!s) continue; d[s.a] = (d[s.a] || 0) + 1; d[s.b] = (d[s.b] || 0) + 1; } return d; }

/**
 * The run of a duct piece: the chain of pieces through plain joints (degree 2) until a tee, a terminal,
 * a riser / source or a dead end. Returns segment ids in order (the piece itself included).
 */
export function runOf(net, segId) {
  const segs = (net && net.segs) || {}, nodes = (net && net.nodes) || {};
  if (!segs[segId]) return [];
  const deg = degrees(segs), adj = {};
  for (const id in segs) { const s = segs[id]; if (!s) continue; (adj[s.a] || (adj[s.a] = [])).push(id); (adj[s.b] || (adj[s.b] = [])).push(id); }
  const through = n => { const x = nodes[n]; return !!x && x.kind === "joint" && deg[n] === 2; };
  const out = [segId], seen = new Set([segId]);
  for (const dir of [0, 1]) {
    let cur = segId, n = dir ? segs[segId].b : segs[segId].a, guard = 0;
    while (through(n) && guard++ < 10000) {
      const nxt = (adj[n] || []).find(k => !seen.has(k));
      if (!nxt) break;
      seen.add(nxt);
      if (dir) out.push(nxt); else out.unshift(nxt);
      const s = segs[nxt]; n = s.a === n ? s.b : s.a; cur = nxt;
    }
  }
  return out;
}

/**
 * Pin / unpin duct pieces in a storey network (edited in place).
 * liveOf(id) → solved piece { shape, w, h, d, dz } (m) to freeze; opts.why = the engineer's note.
 * Returns { changed: [ids], skipped: [ids] }.
 */
export function applyPin(net, ids, on, liveOf, opts) {
  const segs = (net && net.segs) || {}, o = opts || {}, changed = [], skipped = [];
  for (const id of ids || []) {
    const s = segs[id];
    if (!s) { skipped.push(id); continue; }
    if (on) {
      if (s.pinned) { skipped.push(id); continue; }
      const L = (liveOf && liveOf(id)) || {};
      if (!s.sizeLock && !s.flex) {
        const round = L.shape === "round";
        if (round && (L.d || L.w) > 0) { s.shape = "round"; s.dMm = Math.round((L.d || L.w) * 1000); delete s.wMm; delete s.hMm; s.pinSize = 1; }
        else if (L.w > 0 && L.h > 0) { s.shape = "rect"; s.wMm = Math.round(L.w * 1000); s.hMm = Math.round(L.h * 1000); delete s.dMm; s.pinSize = 1; }
      }
      if (!s.dz && L.dz != null && isFinite(+L.dz)) s.pinDz = Math.round(+L.dz * 10000) / 10000;
      s.pinned = 1;
      if (o.why) s.pinWhy = String(o.why).slice(0, 80); else delete s.pinWhy;
      if (o.at) s.pinAt = o.at;
      changed.push(id);
    } else {
      if (!s.pinned) { skipped.push(id); continue; }
      delete s.pinned; delete s.pinDz; delete s.pinWhy; delete s.pinAt;
      if (s.pinSize) { delete s.wMm; delete s.hMm; delete s.dMm; if (!s.shapePick) delete s.shape; delete s.pinSize; }
      changed.push(id);
    }
  }
  return { changed, skipped };
}

/** Pinned pieces in the component hanging off node rid (what a zone re-route would replace). */
export function pinnedInRunFrom(net, rid) {
  const segs = (net && net.segs) || {}, nodes = (net && net.nodes) || {};
  if (!rid || !nodes[rid]) return [];
  const adj = {};
  for (const sid in segs) { const s = segs[sid]; if (!s) continue; (adj[s.a] || (adj[s.a] = [])).push(sid); (adj[s.b] || (adj[s.b] = [])).push(sid); }
  const seen = new Set([rid]), hit = new Set(), st = [rid];
  while (st.length) {
    const u = st.pop(), nu = nodes[u];
    if (u !== rid && nu && (nu.kind === "riser" || nu.kind === "source")) continue;
    for (const sid of adj[u] || []) {
      if (hit.has(sid)) continue;
      hit.add(sid);
      const s = segs[sid], o = s.a === u ? s.b : s.a;
      if (!seen.has(o)) { seen.add(o); st.push(o); }
    }
  }
  return [...hit].filter(id => isPinned(segs[id]));
}

/**
 * Toni's rules against the pins of one storey: ducts never stacked, every duct as high as possible
 * under the slab, ZUL and ABL side by side. A pin is kept, the conflict is reported.
 * pinned: ids; dz: dz with pins fixed; dzFree: dz the rule would give without the pins;
 * clashes: [{sup, eta}] (3D clashes); parallel: [{sup, eta, overlapM, x, y}] (stacked in plan); label(id).
 * Returns findings [{ rule, lvl, msg, items }].
 */
export function pinRuleFindings(pinned, o) {
  const P = new Set(pinned || []), lab = (o && o.label) || (id => id), out = [];
  if (!P.size) return out;
  const tolM = (o && o.tolM) || 0.02;
  const high = [];
  for (const id of P) {
    const a = o.dz && o.dz[id], b = o.dzFree && o.dzFree[id];
    if (a == null || b == null) continue;
    if (b - a > tolM) high.push({ id, text: lab(id) + ": pinned " + Math.round((b - a) * 1000) + " mm lower than the rule (as high as possible under the slab)", sel: id, seg: id });
    else if (a - b > tolM) high.push({ id, text: lab(id) + ": pinned " + Math.round((a - b) * 1000) + " mm higher than the rule now allows", sel: id, seg: id });
  }
  if (high.length) out.push({ rule: "PIN-HEIGHT", lvl: "warn", msg: "PIN-HEIGHT: " + high.length + " pinned duct(s) no longer sit where the top-of-void rule puts them. The pin keeps them; unpin to let them follow the rule.", items: high });
  const st = (o.clashes || []).filter(c => P.has(c.sup) || P.has(c.eta)).map(c => ({ text: "ZUL " + c.sup + " / ABL " + c.eta + " at the same height (" + (P.has(c.sup) ? c.sup : c.eta) + " pinned)", sel: P.has(c.sup) ? c.sup : c.eta, x: c.x, y: c.y }));
  if (st.length) out.push({ rule: "PIN-STACK", lvl: "bad", msg: "PIN-STACK: " + st.length + " crossing(s) of a pinned duct at the same height. The other duct cannot dip because it is pinned too, or the pin blocks it: unpin one or reroute.", items: st });
  const par = (o.parallel || []).filter(p => P.has(p.sup) || P.has(p.eta)).map(p => ({ text: "ZUL " + p.sup + " / ABL " + p.eta + " · " + p.overlapM + " m on one line (" + (P.has(p.sup) ? p.sup : p.eta) + " pinned)", sel: P.has(p.sup) ? p.sup : p.eta, x: p.x, y: p.y }));
  if (par.length) out.push({ rule: "PIN-SBS", lvl: "warn", msg: "PIN-SBS: " + par.length + " place(s) where a pinned duct and a duct of the other system lie on one line in plan (stacked). Side by side only moves the free one; if both are pinned, unpin one.", items: par });
  return out;
}
