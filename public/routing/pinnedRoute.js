/**
 * P51 — Route storey keeps pinned ducts (I30 follow-up). Pure, no DOM.
 * pinnedRouteInput: the pinned pieces of the run hanging off riser node rid, as router input (fixedSegs) plus the
 * end nodes new pieces may connect to (anchors, with their node ids for rsWrite).
 * pinnedConnected: after the write, which pinned pieces are (not) connected to the riser.
 */
import { pinnedInRunFrom } from "../pins/core.js?v=1";

export function pinnedRouteInput(net, rid, widthOf) {
  const segs = (net && net.segs) || {}, nodes = (net && net.nodes) || {};
  const ids = pinnedInRunFrom(net, rid);
  const fixedSegs = [], anchors = [], seen = new Set();
  for (const id of ids) {
    const s = segs[id], a = s && nodes[s.a], b = s && nodes[s.b];
    if (!a || !b) continue;
    const w = (widthOf && widthOf(id)) || (s.wMm ? s.wMm / 1000 : s.dMm ? s.dMm / 1000 : 0.3);
    fixedSegs.push({ id, a: [+a.x, +a.y], b: [+b.x, +b.y], w });
    for (const nid of [s.a, s.b]) if (!seen.has(nid)) { seen.add(nid); anchors.push({ id: nid, x: +nodes[nid].x, y: +nodes[nid].y }); }
  }
  return { ids: fixedSegs.map(f => f.id), fixedSegs, anchors };
}

export function pinnedConnected(net, rid, ids) {
  const segs = (net && net.segs) || {}, nodes = (net && net.nodes) || {};
  const adj = {};
  for (const sid in segs) { const s = segs[sid]; if (!s) continue; (adj[s.a] || (adj[s.a] = [])).push(sid); (adj[s.b] || (adj[s.b] = [])).push(sid); }
  const seen = new Set([rid]), st = [rid], hit = new Set();
  while (st.length) {
    const u = st.pop(), nu = nodes[u];
    if (u !== rid && nu && (nu.kind === "riser" || nu.kind === "source")) continue;
    for (const sid of adj[u] || []) { if (hit.has(sid)) continue; hit.add(sid); const s = segs[sid], o = s.a === u ? s.b : s.a; if (!seen.has(o)) { seen.add(o); st.push(o); } }
  }
  const connected = [], loose = [];
  for (const id of ids || []) (hit.has(id) ? connected : loose).push(id);
  return { connected, loose };
}
