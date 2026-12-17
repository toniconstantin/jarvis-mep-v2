/**
 * P42 — NET-LOOP guard for the router write step (pure ES module, no DOM).
 *
 * Root cause of the closed duct loops (NET-LOOP, e.g. KIT AC20 EG, S1209 in p41):
 * Route storey / Route rooms write the new route *into* the existing network
 * (rsWrite merges by node and drops only geometric duplicates). When a storey is
 * routed again, or a room was already reached by another run, the new run ends
 * on terminals that are already fed by the old run. Both runs hang off the same
 * riser, so the write closes a loop (riser → old run → terminal ← new run ← riser,
 * or terminal ↔ terminal through the new corridor line).
 *
 * Fix: after the write, add the new segments to a union-find of the existing
 * network one by one; a new segment whose two ends are already connected would
 * close a loop and is dropped. The dead-end stubs this leaves behind (new joints
 * with one duct) are pruned. Connectivity is unchanged: every terminal that was
 * fed before or by the new route is still fed, through exactly one path.
 */

function uf() {
  const p = new Map();
  const find = x => { let r = x; while (p.has(r) && p.get(r) !== r) r = p.get(r); let c = x; while (p.has(c) && p.get(c) !== r) { const n = p.get(c); p.set(c, r); c = n; } if (!p.has(r)) p.set(r, r); return r; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra === rb) return false; p.set(ra, rb); return true; };
  return { find, union };
}

const idNum = id => { const m = /(\d+)$/.exec(String(id)); return m ? +m[1] : 0; };

/**
 * nodes / segs: the storey network ({id: {kind, ...}} / {id: {a, b, ...}}), edited in place.
 * newIds: ids of the segments the write just created (any order; sorted by creation number).
 * opts.prunable: Set of node ids that may be deleted when they become dead ends (the
 *   nodes the write created). Terminals, risers, sources and pinned nodes are never pruned.
 * Returns { removedSegs, removedNodes, loopsBroken }.
 */
export function breakNewLoops(nodes, segs, newIds, opts) {
  const o = opts || {};
  const isNew = new Set(newIds || []);
  const order = [...isNew].filter(id => segs[id]).sort((a, b) => idNum(a) - idNum(b));
  const u = uf();
  for (const id in segs) { if (isNew.has(id)) continue; const s = segs[id]; if (s && nodes[s.a] && nodes[s.b]) u.union(s.a, s.b); }
  const removedSegs = [], removedNodes = [];
  for (const id of order) {
    const s = segs[id];
    if (!s || !nodes[s.a] || !nodes[s.b]) continue;
    if (!u.union(s.a, s.b)) { delete segs[id]; removedSegs.push(id); }
  }
  const loopsBroken = removedSegs.length;
  if (loopsBroken) {
    const prunable = o.prunable instanceof Set ? o.prunable : new Set(o.prunable || []);
    const canPrune = nid => { const n = nodes[nid]; return !!n && prunable.has(nid) && n.kind === "joint" && !n.pinned; };
    let changed = true, guard = 0;
    while (changed && guard++ < 10000) {
      changed = false;
      const deg = {}, segOf = {};
      for (const id in segs) { const s = segs[id]; if (!s) continue; deg[s.a] = (deg[s.a] || 0) + 1; deg[s.b] = (deg[s.b] || 0) + 1; segOf[s.a] = id; segOf[s.b] = id; }
      for (const nid of prunable) {
        if (!canPrune(nid)) continue;
        const d = deg[nid] || 0;
        if (d > 1) continue;
        if (d === 1) { const sid = segOf[nid]; if (!isNew.has(sid)) continue; delete segs[sid]; removedSegs.push(sid); }
        delete nodes[nid]; removedNodes.push(nid); changed = true;
      }
    }
  }
  return { removedSegs, removedNodes, loopsBroken };
}

/** Closed loops of a network: ids of the segments that close a cycle (0 = tree / forest). */
export function loopSegments(nodes, segs) {
  const u = uf(), out = [];
  const ids = Object.keys(segs).sort((a, b) => idNum(a) - idNum(b));
  for (const id of ids) { const s = segs[id]; if (!s || !nodes[s.a] || !nodes[s.b]) continue; if (!u.union(s.a, s.b)) out.push(id); }
  return out;
}

/**
 * P42 — re-route replaces the zone's old run. Removes the network hanging off riser node rid
 * (all ducts of its connected component, without walking into another riser or source) and the
 * free joints of that run. Terminals, risers, sources and pinned joints stay; P50: pinned ducts (I30)
 * and their end nodes stay too (the app refuses such a zone before it gets here). Edits in place.
 * Returns { segs, nodes } (counts).
 */
export function dropRunFrom(nodes, segs, rid) {
  if (!rid || !nodes[rid]) return { segs: 0, nodes: 0 };
  const adj = {};
  for (const sid in segs) { const s = segs[sid]; if (!s) continue; (adj[s.a] || (adj[s.a] = [])).push(sid); (adj[s.b] || (adj[s.b] = [])).push(sid); }
  if (!(adj[rid] || []).length) return { segs: 0, nodes: 0 };
  const seenN = new Set([rid]), hit = new Set(), st = [rid];
  while (st.length) {
    const u = st.pop(), nu = nodes[u];
    if (u !== rid && nu && (nu.kind === "riser" || nu.kind === "source")) continue;
    for (const sid of adj[u] || []) {
      if (hit.has(sid)) continue;
      hit.add(sid);
      const s = segs[sid], o = s.a === u ? s.b : s.a;
      if (!seenN.has(o)) { seenN.add(o); st.push(o); }
    }
  }
  let n = 0;
  const keepN = new Set();
  let gone = 0;
  for (const sid of hit) { const s = segs[sid]; if (s && s.pinned) { keepN.add(s.a); keepN.add(s.b); continue; } delete segs[sid]; gone++; }
  for (const nid of seenN) { const x = nodes[nid]; if (x && x.kind === "joint" && !x.pinned && !keepN.has(nid) && nid !== rid) { delete nodes[nid]; n++; } }
  return { segs: gone, nodes: n };
}
