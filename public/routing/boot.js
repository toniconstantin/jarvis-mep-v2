import { routeTree, routeVariants, runSelfTest, crossCount, DEFAULT_WEIGHTS, laneApart, mergeDoubled } from "./routeCore.js?v=11";
import { fromProject } from "./fromProject.js";
import { assignLayers, plenumOf, planCrossings, clashes3d, plenumClearance, insulMm } from "./layers.js?v=6";
import { breakNewLoops, loopSegments, dropRunFrom } from "./netLoopGuard.js?v=3";
import { separateParallel } from "./sideBySide.js?v=3";
import { pinnedRouteInput, pinnedConnected } from "./pinnedRoute.js?v=1";
import { parallelOverlaps, plantRoomsOf, plantExcludeOf } from "./layers.js?v=6";
import { verticalPieces, applyToPaths, verticalSummary, verticalFindings, dzForBottom, syncStored, storedRecords, dzForPieceHeight, pointAlong, elbowZeta, elbowPlan } from "./vertical.js?v=4";
import { voidCentre, zFromDz, dzFromZ, segElevation, storeyElevations, fmtLevel, elevationFindings, elevationSummary } from "./elevation.js?v=1";

window.JarvisRoute = { plantRoomsOf, plantExcludeOf, laneApart, mergeDoubled, separateParallel, parallelOverlaps, routeTree, routeVariants, runSelfTest, crossCount, fromProject, DEFAULT_WEIGHTS, assignLayers, plenumOf, planCrossings, clashes3d, plenumClearance, insulMm, breakNewLoops, loopSegments, voidCentre, zFromDz, dzFromZ, segElevation, storeyElevations, fmtLevel, elevationFindings, elevationSummary, verticalPieces, syncStored, storedRecords, dzForPieceHeight, pointAlong, elbowZeta, elbowPlan, applyToPaths, verticalSummary, verticalFindings, dzForBottom };

/* P42 — NET-LOOP guard: every router write (Route storey, Route rooms, Fix, Reroute) drops the new
   segments that would close a loop with the existing network, then prunes the dead-end stubs.
   See netLoopGuard.js for the root cause. */
const gv = n => { try { return (0, eval)(n); } catch (e) { return undefined; } };
const setGlobal = (n, v) => { globalThis.__jmSet = v; (0, eval)(n + "=__jmSet"); delete globalThis.__jmSet; };
function guardAfter(snap) {
  if (window.__jmNoLoopGuard) return null;
  try {
    const N = Q();
    const newIds = Object.keys(N.segs).filter(id => !snap.s.has(id));
    if (!newIds.length) return null;
    const prunable = new Set(Object.keys(N.nodes).filter(id => !snap.n.has(id)));
    const res = breakNewLoops(N.nodes, N.segs, newIds, { prunable });
    if (res.loopsBroken) {
      (window.__jmLoopGuardLog || (window.__jmLoopGuardLog = [])).push({ storey: gv("G"), at: Date.now(), loopsBroken: res.loopsBroken, removedSegs: res.removedSegs.slice(0, 40), removedNodes: res.removedNodes.length });
      console.info("NET-LOOP guard: " + res.loopsBroken + " loop(s) avoided, " + res.removedSegs.length + " new duct piece(s) dropped");
    }
    return res;
  } catch (e) { console.warn("loop guard", e); return null; }
}
/* P42 — Re-route replaces the zone's old run: before Route storey writes a zone job, the existing
   network hanging off that job's riser on this storey (same component, ducts + free joints) is removed,
   so the new run replaces it instead of being merged into it. Terminals, risers and pinned joints stay;
   the new run reconnects the terminals. Accepting the route proposal is the engineer's confirmation
   (one undo step, like every accept). The card prices use the same write, so they show the real run. */
function dropOldRun(job) {
  if (window.__jmNoReplace) return null;
  const rid = job && job.riser && job.riser.nodeId;
  const N = Q();
  if (!rid || !N.nodes[rid]) return null;
  const res = dropRunFrom(N.nodes, N.segs, rid);
  if (!res.segs) return null;
  const rec = { storey: gv("G"), riser: rid, sys: job.sys || null, zone: job.zone && job.zone.id, segs: res.segs, nodes: res.nodes };
  (window.__jmReplaceLog || (window.__jmReplaceLog = [])).push(rec);
  return rec;
}
/* P43 — side by side: after every router write, ABL runs that lie on a ZUL line in plan move sideways. */
function rawSys(N, id) { const s = N.segs[id]; if (!s) return null; if (s.sys) return s.sys; const a = N.nodes[s.a], b = N.nodes[s.b]; return (a && a.kind !== "terminal" && a.sys) || (b && b.kind !== "terminal" && b.sys) || (a && a.sys) || (b && b.sys) || null; }
function sideBySide(st) {
  if (window.__jmNoSideBySide) return null;
  const N = Q(), U = (gv("Us") || {})[st || gv("G")];
  const sizeOf = id => { const u = U && U.segs && U.segs[id]; if (u && u.w > 0) return u; const s = N.segs[id]; if (s && s.w > 0) return s; return { w: 0.3, h: 0.25 }; };
  const res = separateParallel(N.nodes, N.segs, id => rawSys(N, id), sizeOf, {
    addNode: (x, y, like) => mr("joint", x, y, Object.assign({}, like || {})),
    addSeg: (a, b, like) => { const id = Lr(a, b); if (id && N.segs[id]) { for (const k in like || {}) if (N.segs[id][k] === undefined) N.segs[id][k] = like[k]; } return id; }
  });
  if (res.shiftedRuns || res.merged.length) (window.__jmSideLog || (window.__jmSideLog = [])).push({ storey: gv("G"), at: Date.now(), runs: res.shiftedRuns, merged: res.merged.length, jogs: res.jogs.length, remaining: res.remaining });
  return res;
}
window.__jmSeparate = function (st) {
  // engineer / Jarvis action on an existing network: a live preview (= proposal) that moves ABL runs beside ZUL
  if (st && st !== gv("G") && typeof Yt === "function") Yt(st);
  if (gv("fe")) { try { me("Accept or reject the open preview first"); } catch (e) {} return { error: "open preview" }; }
  const f = Ti(); f.instr = "Separate ZUL/ABL side by side on " + gv("G") + " (no stacked ducts)";
  f.calls = [{ name: "separate_side_by_side", args: { storey: gv("G") } }];
  globalThis.__jmSet = f; (0, eval)("fe=__jmSet"); delete globalThis.__jmSet;
  (0, eval)("si++");
  let res; try { res = sideBySide(gv("G")); } finally { (0, eval)("si--"); }
  try { f.diff = tc(); } catch (e) {}
  try { Be(); } catch (e) {}
  return { ok: true, runs: res && res.shiftedRuns, merged: res && res.merged.length, jogs: res && res.jogs.length, remaining: res && res.remaining, summary: "Preview: " + (res ? res.shiftedRuns : 0) + " ABL run(s) moved beside ZUL" + (res && res.merged.length ? ", " + res.merged.length + " doubled branch(es) merged into one trunk" : "") + (res && res.remaining ? ", " + res.remaining + " overlap(s) left" : "") + " – accept or reject the proposal" };
};
/* P44 — occupancy fallback: the router only runs along an occupied duct when a terminal is unreachable otherwise.
   Each written route that needed it is logged and shown as a ROUTE-OCC finding on its storey. */
function logOcc(job) {
  const v = job && job.variants && job.variants[job.i || 0], r = v && v.result;
  const st = gv("G"), log = window.__jmOccLog || (window.__jmOccLog = {});
  const rec = { sys: job.sys || null, riser: job.riser && job.riser.nodeId || null, fallback: (r && r.occupancyFallback) || [], sideBySide: (r && r.sideBySide) || null };
  // keyed per run: the last write of a run (the accepted one) wins; preview writes of the same run are replaced
  (log[st] || (log[st] = {}))[(rec.sys || "") + "@" + (rec.riser || "")] = rec;
}
function installOccFindings() {
  const o = gv("jmLayerFindings");
  if (typeof o !== "function" || o.__jmOcc) return !!(o && o.__jmOcc);
  const w = function () {
    const out = o.apply(this, arguments) || [];
    const st = gv("G"), recs = Object.values((window.__jmOccLog || {})[st] || {});
    const fb = recs.flatMap(r => r.fallback.map(p => ({ ...p, sys: r.sys })));
    if (fb.length) out.push({ lvl: "warn", rule: "ROUTE-OCC", msg: "ROUTE-OCC: " + fb.length + " branch(es) could only be routed along an occupied duct (no free lane). Check these places: move a duct, widen the corridor lane or route them by hand.", items: fb.map(p => ({ text: (p.sys === "ETA" ? "ABL" : "ZUL") + " along an occupied duct" + (p.room ? " · room " + p.room : ""), x: p.x, y: p.y })) });
    return out;
  };
  w.__jmOcc = true; setGlobal("jmLayerFindings", w);
  return true;
}
/* P44 — plant / AHU / technical rooms of a storey (by DIN 277 TF, name or the AHU's room) stay out of void sizing. */
window.jmPlantOf = function (st, raw) {
  try {
    const L = gv("$e"), rooms = (L && L[st] && L[st].data && L[st].data.rooms) || [];
    const src = Object.values(raw.nodes || {}).filter(n => n && n.kind === "source").map(n => [n.x, n.y]);
    return plantExcludeOf(raw, rooms, src);
  } catch (e) { return null; }
};
/* P51 — Route storey keeps pinned ducts (I30): the zone is re-routed around / onto its pinned run. The router gets
   the pinned pieces as fixed segments (no running along, no crossing, new branches connect at their end nodes);
   rsWrite connects new pieces to the real pinned end nodes. A zone is refused only when the router finds no valid
   connection to its pinned run (reason in the proposal plan). */
function installPinnedCoop() {
  const o = gv("jmCoop");
  if (typeof o !== "function") return false;
  if (o.__jmPin) return true;
  const w = function (input, jobs, job) {
    const r = o.apply(this, arguments);
    try {
      const N = gv("Q")(), U = (gv("Us") || {})[gv("G")], rid = job && job.riser && job.riser.nodeId;
      const p = rid ? pinnedRouteInput(N, rid, id => { const u = U && U.segs && U.segs[id]; return u && u.w > 0 ? +u.w : 0; }) : null;
      delete job.pinSkip; delete job.pinWhy;
      if (p && p.fixedSegs.length) { input.fixedSegs = p.fixedSegs; job.pinIds = p.ids; job.pinAnchors = p.anchors; }
      else { delete job.pinIds; delete job.pinAnchors; }
    } catch (e) { console.warn("pins: route input", e); }
    return r;
  };
  w.__jmPin = true; setGlobal("jmCoop", w);
  return true;
}
function pinRefuse(job) {
  if (!job || !job.pinIds || !job.pinIds.length) return false;
  const v = job.variants && job.variants[job.i || 0], fx = v && v.result && v.result.fixed;
  const why = !fx ? "the router could not take the pinned run into account" : (fx.fail && fx.fail.length ? fx.fail[0].why : null);
  if (!why) return false;
  job.pinSkip = job.pinIds.slice(); job.pinWhy = why;
  (window.__jmPinSkipLog || (window.__jmPinSkipLog = [])).push({ storey: gv("G"), zone: job.zone && job.zone.id, sys: job.sys || null, pinned: job.pinIds.slice(0, 20), why });
  console.info("pins: zone " + ((job.zone && job.zone.id) || "") + " keeps its run: " + why);
  return true;
}
function pinCheck(job) {
  if (!job || !job.pinIds || !job.pinIds.length) return;
  const rid = job.riser && job.riser.nodeId, res = pinnedConnected(gv("Q")(), rid, job.pinIds);
  (window.__jmPinRouteLog || (window.__jmPinRouteLog = [])).push({ storey: gv("G"), zone: job.zone && job.zone.id, sys: job.sys || null, pinned: job.pinIds.length, connected: res.connected, loose: res.loose });
  if (res.loose.length) console.warn("pins: pinned duct(s) not connected to the riser after re-route", res.loose);
}
function snap() { const N = Q(); return { s: new Set(Object.keys(N.segs)), n: new Set(Object.keys(N.nodes)) }; }
function installLoopGuard() {
  if (typeof gv("rsWrite") !== "function" || typeof gv("Q") !== "function") return false;
  const ow = gv("rsWrite");
  if (!ow.__jmLoop) {
    const w = function (job) { if (pinRefuse(job)) return null; try { logOcc(job); } catch (e) { console.warn("occ log", e); } try { dropOldRun(job); } catch (e) { console.warn("replace run", e); } const s0 = snap(); const r = ow.apply(this, arguments); guardAfter(s0); try { sideBySide(); } catch (e) { console.warn("side by side", e); } try { pinCheck(job); } catch (e) { console.warn("pins", e); } return r; };
    w.__jmLoop = true; setGlobal("rsWrite", w);
  }
  for (const name of ["rtAccept", "rrFixAccept", "rrReAccept"]) {
    const o = gv(name);
    if (typeof o !== "function" || o.__jmLoop) continue;
    const w = function () { const s0 = snap(); const r = o.apply(this, arguments); const res = guardAfter(s0); if (res && res.loopsBroken) { try { Be(); } catch (e) {} } return r; };
    w.__jmLoop = true; setGlobal(name, w);
  }
  return true;
}

/* P42 — plenum clearance in the 2D / 3D view: duct pieces that do not fit the ceiling void
   (duct + insulation + hanger, finding PLENUM-CLEAR) get a red dashed outline and a label. */
function drawPlenum() {
  try {
    const r = window.__jmLayer && window.__jmLayer[gv("G")];
    const fails = (r && r.clear && r.clear.fails) || [];
    const dips = (r && r.dips) || [];
    if ((!fails.length && !dips.length) || window.__jmHidePlenum) return;
    const net = Q(), U = gv("mt"), two = gv("Ft") === "2d";
    const base = two ? gv("gt") + 0.12 : Xt();
    let labels = 0;
    for (const f of fails) {
      const s = net.segs[f.id]; if (!s) continue;
      const a = net.nodes[s.a], b = net.nodes[s.b]; if (!a || !b) continue;
      const dz = two ? 0 : ((U && U.segs && U.segs[f.id] && U.segs[f.id].dz) || 0) + f.hM / 2 + 0.03;
      const mat = new ar({ color: 0xdc2626, dashSize: 0.25, gapSize: 0.12, transparent: true, opacity: 0.95, depthTest: false });
      const line = new ai(new kt().setFromPoints([Oe(a.x, a.y, base + dz), Oe(b.x, b.y, base + dz)]), mat);
      line.computeLineDistances(); line.renderOrder = 12; line.userData = { kind: "seg", id: f.id }; zt.add(line);
      if (labels < 14 && Math.hypot(b.x - a.x, b.y - a.y) > 0.8) {
        labels++;
        const lb = Zn('<span class="jmplen-tag" title="PLENUM-CLEAR: needs ' + Math.round(f.needM * 1000) + ' mm">⚠ ' + Math.round(f.needM * 1000) + " mm</span>");
        lb.position.copy(Oe((a.x + b.x) / 2, (a.y + b.y) / 2, base + dz)); zt.add(lb);
      }
    }
    // local dips at crossings ("Etage"): orange dashed outline on the piece that goes under
    for (const d of dips) {
      const s = net.segs[d.id]; if (!s) continue;
      const a = net.nodes[s.a], b = net.nodes[s.b]; if (!a || !b) continue;
      const z = two ? base + 0.02 : base + ((U && U.segs && U.segs[d.id] && U.segs[d.id].dz) || 0);
      const line = new ai(new kt().setFromPoints([Oe(a.x, a.y, z), Oe(b.x, b.y, z)]), new ar({ color: 0xf59e0b, dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.95, depthTest: false }));
      line.computeLineDistances(); line.renderOrder = 11; zt.add(line);
    }
  } catch (e) { console.warn("plenum view", e); }
}
function installPlenumView() {
  const M = gv("Mu");
  if (typeof M !== "function") return false;
  if (M.__jmPlen) return true;
  const w = function () { const r = M.apply(this, arguments); drawPlenum(); return r; };
  w.__jmPlen = true; setGlobal("Mu", w);
  if (!document.getElementById("jmplen-css")) {
    const s = document.createElement("style"); s.id = "jmplen-css";
    s.textContent = ".jmplen-tag{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;border-radius:6px;padding:0 5px;font:600 10px system-ui,sans-serif;white-space:nowrap}";
    document.head.appendChild(s);
  }
  try { Be(); } catch (e) {}
  return true;
}
(function start() {
  let a = installLoopGuard(), b = installPlenumView(), c = installOccFindings(), d = installPinnedCoop();
  if (a && b && c && d) return;
  let n = 0;
  const iv = setInterval(() => { a = a || installLoopGuard(); b = b || installPlenumView(); c = c || installOccFindings(); d = d || installPinnedCoop(); if ((a && b && c && d) || ++n > 80) clearInterval(iv); }, 500);
})();
