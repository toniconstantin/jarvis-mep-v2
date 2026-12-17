/**
 * P43 — ZUL and ABL never run on top of each other: where an ABL run lies on the same plan line as a
 * ZUL run (parallelOverlaps), the ABL run is moved sideways by (wZUL + wABL)/2 + gap (≈ 100 mm).
 * Free joints of the run move; a fixed end (terminal, riser, branch joint with a collinear duct of its
 * own, pinned joint, end of a pinned duct) keeps its place and gets a short sideways jog piece instead.
 * P50: a run that contains a pinned duct (I30) is never moved (PIN-SBS reports it). Pure, edits in place.
 * opts: { gapM = 0.1, passes = 3, addNode(x, y, like) -> id, addSeg(a, b, like) -> id }
 * Returns { moved: [segIds], jogs: [segIds], shiftedRuns, remaining }.
 */
import { parallelOverlaps } from "./layers.js";

/**
 * Two ducts of the same system leaving one node along the same line (e.g. two ABL branches out of one riser
 * running on top of each other) become one trunk with a tee: the longer piece is re-hung on the far joint of
 * the shorter one. Topology stays a tree (the far joint is already connected to the shared node).
 * Returns the re-hung segment ids.
 */
export function mergeSharedTrunks(nodes, segs, sysOf) {
  const merged = [];
  for (let it = 0; it < 50; it++) {
    let hit = null;
    const at = {};
    for (const k in segs) { const s = segs[k]; if (!s || !nodes[s.a] || !nodes[s.b]) continue; (at[s.a] = at[s.a] || []).push(k); (at[s.b] = at[s.b] || []).push(k); }
    outer: for (const n in at) {
      const list = at[n].filter(k => { const y = sysOf(k); return y === "SUP" || y === "ETA"; });
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const A = segs[list[i]], B = segs[list[j]];
        if (sysOf(list[i]) !== sysOf(list[j])) continue;
        const fa = A.a === n ? A.b : A.a, fb = B.a === n ? B.b : B.a;
        if (fa === fb) continue;
        const N0 = nodes[n], Pa = nodes[fa], Pb = nodes[fb];
        const va = [Pa.x - N0.x, Pa.y - N0.y], vb = [Pb.x - N0.x, Pb.y - N0.y];
        const la = Math.hypot(...va), lb = Math.hypot(...vb);
        if (la < 0.05 || lb < 0.05) continue;
        const cos = (va[0] * vb[0] + va[1] * vb[1]) / (la * lb), crossD = Math.abs(va[0] * vb[1] - va[1] * vb[0]) / Math.max(la, lb);
        if (cos < 0.999 || crossD > 0.02) continue; // same direction, same line
        const [shortId, longId, far] = la <= lb ? [list[i], list[j], fa] : [list[j], list[i], fb];
        if (!nodes[far] || nodes[far].kind !== "joint" || A.pinned || B.pinned) continue;
        hit = { longId, far, n }; break outer;
      }
    }
    if (!hit) break;
    const L = segs[hit.longId];
    if (L.a === hit.n) L.a = hit.far; else L.b = hit.far;
    merged.push(hit.longId);
  }
  return merged;
}

export function separateParallel(nodes, segs, sysOf, sizeOf, opts) {
  const o = { gapM: 0.1, passes: 3, ...(opts || {}) };
  const merged = o.merge === false ? [] : mergeSharedTrunks(nodes, segs, sysOf);
  let nid = 0, sid = 0;
  const addNode = o.addNode || ((x, y, like) => { let id; do id = "NP" + (++nid); while (nodes[id]); nodes[id] = { ...(like || {}), id, kind: "joint", x, y }; return id; });
  const addSeg = o.addSeg || ((a, b, like) => { let id; do id = "SP" + (++sid); while (segs[id]); segs[id] = { ...(like || {}), id, a, b }; return id; });
  const moved = new Set(), jogs = [];
  let shiftedRuns = 0;
  const wOf = id => { const s = sizeOf(id) || {}; return s.w > 0 ? +s.w : 0.2; };
  const segsAt = n => Object.keys(segs).filter(k => segs[k] && (segs[k].a === n || segs[k].b === n));
  const axisOf = id => { const s = segs[id], a = nodes[s.a], b = nodes[s.b]; return Math.abs(b.y - a.y) < 0.02 ? "h" : Math.abs(b.x - a.x) < 0.02 ? "v" : null; };
  for (let pass = 0; pass < o.passes; pass++) {
    const par = parallelOverlaps(nodes, segs, sysOf, sizeOf, { gapM: o.gapM - 1e-4 });
    if (!par.length) break;
    const done = new Set();
    for (const p of par) {
      if (done.has(p.eta) || !segs[p.eta] || !segs[p.sup]) continue;
      const hz = p.hz, ax = hz ? "h" : "v";
      const lineOf = id => { const s = segs[id], a = nodes[s.a]; return hz ? a.y : a.x; };
      // the ABL run: collinear ABL pieces on the same line, connected
      const c0 = lineOf(p.eta), run = new Set([p.eta]), st = [p.eta];
      while (st.length) {
        const s = segs[st.pop()];
        for (const n of [s.a, s.b]) for (const k of segsAt(n)) {
          if (run.has(k) || sysOf(k) !== "ETA" || axisOf(k) !== ax || Math.abs(lineOf(k) - c0) > 0.01) continue;
          run.add(k); st.push(k);
        }
      }
      // how far and which way: away from every ZUL piece this run overlaps
      let need = 0, dirVote = 0;
      for (const q of par) if (run.has(q.eta)) {
        const sc = lineOf(q.sup), d = Math.abs(c0 - sc), want = (wOf(q.sup) + wOf(q.eta)) / 2 + o.gapM - d;
        need = Math.max(need, want); dirVote += c0 - sc === 0 ? 0 : Math.sign(c0 - sc) * q.overlapM;
      }
      if (need <= 1e-4) continue;
      if ([...run].some(k => segs[k] && segs[k].pinned)) continue;
      const dir = dirVote >= 0 ? 1 : -1, shift = +(dir * need).toFixed(3);
      const runNodes = new Set(); for (const k of run) { runNodes.add(segs[k].a); runNodes.add(segs[k].b); }
      const like = { ...segs[p.eta] }; delete like.id; delete like.a; delete like.b; delete like.dz;
      for (const n of runNodes) {
        const nd = nodes[n]; if (!nd) continue;
        const others = segsAt(n).filter(k => !run.has(k));
        const free = nd.kind === "joint" && !nd.pinned && !others.some(k => segs[k].pinned) && others.every(k => axisOf(k) && axisOf(k) !== ax);
        if (free) { if (hz) nd.y = +(nd.y + shift).toFixed(3); else nd.x = +(nd.x + shift).toFixed(3); continue; }
        const nn = addNode(hz ? nd.x : +(nd.x + shift).toFixed(3), hz ? +(nd.y + shift).toFixed(3) : nd.y, { sys: nd.sys, gewerk: nd.gewerk, routeId: nd.routeId });
        for (const k of run) { if (segs[k].a === n) segs[k].a = nn; if (segs[k].b === n) segs[k].b = nn; }
        jogs.push(addSeg(n, nn, like));
      }
      for (const k of run) { moved.add(k); done.add(k); }
      shiftedRuns++;
    }
  }
  const remaining = parallelOverlaps(nodes, segs, sysOf, sizeOf, { gapM: 0 }).length;
  return { moved: [...moved], jogs, shiftedRuns, remaining, merged };
}
