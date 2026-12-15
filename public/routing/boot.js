import { routeTree, routeVariants, runSelfTest, crossCount, DEFAULT_WEIGHTS } from "./routeCore.js?v=9";
import { fromProject } from "./fromProject.js";
import { assignLayers, plenumOf, planCrossings, clashes3d, plenumClearance, insulMm } from "./layers.js?v=4";
import { breakNewLoops, loopSegments, dropRunFrom } from "./netLoopGuard.js?v=2";

window.JarvisRoute = { routeTree, routeVariants, runSelfTest, crossCount, fromProject, DEFAULT_WEIGHTS, assignLayers, plenumOf, planCrossings, clashes3d, plenumClearance, insulMm, breakNewLoops, loopSegments };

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
function snap() { const N = Q(); return { s: new Set(Object.keys(N.segs)), n: new Set(Object.keys(N.nodes)) }; }
function installLoopGuard() {
  if (typeof gv("rsWrite") !== "function" || typeof gv("Q") !== "function") return false;
  const ow = gv("rsWrite");
  if (!ow.__jmLoop) {
    const w = function (job) { try { dropOldRun(job); } catch (e) { console.warn("replace run", e); } const s0 = snap(); const r = ow.apply(this, arguments); guardAfter(s0); return r; };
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
    if (!fails.length || window.__jmHidePlenum) return;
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
  let a = installLoopGuard(), b = installPlenumView();
  if (a && b) return;
  let n = 0;
  const iv = setInterval(() => { a = a || installLoopGuard(); b = b || installPlenumView(); if ((a && b) || ++n > 80) clearInterval(iv); }, 500);
})();
