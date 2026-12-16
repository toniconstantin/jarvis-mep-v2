/* P46 — vertical duct pieces in the UI and for Jarvis.
   Pieces are computed in routing/vertical.js on every solve (Us[st].vert); this file only shows them and offers the
   two modest ways to create one where it is needed: a duct's bottom elevation (to pass under a beam) and a terminal's
   wall-mount height (drop to a wall grille). Both go through the normal preview → Accept / Reject flow. */
(function () {
  "use strict";
  function fmtL(m) { return Math.round(m * 1000) + " mm"; }
  function pa(v) { return (Math.round(v * 10) / 10).toFixed(1).replace(".", ",") + " Pa"; }
  function code(s) { return { SUP: "ZUL", ETA: "ABL", ODA: "AUL", EHA: "FOL" }[s] || "duct"; }
  function U(st) { try { return Us[st || G]; } catch (e) { return null; } }
  function one(p) { return p.kind + " " + (p.dir === "down" ? "↓" : "↑") + " " + fmtL(p.L) + " · " + p.elbows + " elbow" + (p.elbows > 1 ? "s" : "") + " · Δp " + pa(p.dp); }
  window.jmVertSegText = function (id) {
    var u = U(), V = u && u.vert;
    if (!V) return "—";
    var ids = V.bySeg[id] || [];
    var at = [];
    for (var k in V.pieces) { var p = V.pieces[k]; if (ids.indexOf(k) < 0 && u.segs[id] && (p.node === u.segs[id].up || p.node === u.segs[id].down) && p.seg !== id && p.kind !== "terminal") at.push(p); }
    var all = ids.map(function (k) { return V.pieces[k]; }).concat(at);
    return all.length ? all.map(one).join(" | ") : "none (horizontal at one height)";
  };
  window.jmVertNodeText = function (nid) {
    var u = U(), V = u && u.vert;
    if (!V) return "—";
    var ids = V.byNode[nid] || [];
    return ids.length ? ids.map(function (k) { return one(V.pieces[k]); }).join(" | ") : "none";
  };
  window.jmVertReport = function (st) {
    var out = {};
    (st ? [st] : Object.keys(Us || {})).forEach(function (k) {
      var u = Us[k];
      if (!u || !u.vert) return;
      out[k] = { summary: u.vertSum, pieces: u.vert.list.filter(function (p) { return p.kind !== "terminal"; }).slice(0, 30).map(function (p) { return { id: p.id, kind: p.kind, duct: p.seg, node: p.node, z0: p.z0, z1: p.z1, L: p.L, elbows: p.elbows, dp: p.dp, size: Math.round(p.w * 1000) + (p.shape === "round" ? "" : "×" + Math.round(p.h * 1000)) }; }) };
    });
    return out;
  };
  // Jarvis / engineer actions as a live preview (proposal card), like separate_side_by_side
  function preview(instr, call, apply) {
    if (fe) { try { me("Accept or reject the open preview first"); } catch (e) { /* ignore */ } return { error: "open preview" }; }
    var f = Ti(); f.instr = instr; f.calls = [call]; fe = f; si++;
    var r;
    try { r = apply(); } finally { si--; }
    try { f.diff = tc(); } catch (e) { /* ignore */ }
    try { Be(); } catch (e) { /* ignore */ }
    return r;
  }
  function critDp() { var u = U(); return (u && u.systems || []).map(function (s) { return s.crit ? Math.round(s.crit.dp * 10) / 10 : 0; }); }
  /** Bottom of duct (UK) at an absolute elevation (m), e.g. to pass under a beam; null / "auto" = back to the rule. */
  window.__jmSetDuctElevation = function (a) {
    a = a || {};
    var id = a.seg, raw = Q(), s = raw.segs[id], u = U();
    if (!s || !u || !u.segs[id]) return { error: "no duct " + id + " on " + G };
    var auto = a.bottom_m == null || a.bottom_m === "auto";
    var dz = auto ? null : window.JarvisRoute.dzForBottom(u.elev.voidCentre, +a.bottom_m, u.segs[id].h);
    var before = critDp();
    return preview((auto ? "Duct " + id + " back to the top-of-void rule" : "Duct " + id + " UK " + (+a.bottom_m).toFixed(2) + " m" + (a.reason ? " (" + a.reason + ")" : "")), { name: "set_duct_elevation", args: a }, function () {
      if (auto) delete s.dz; else s.dz = dz;
      if (a.reason && !auto) s.dzWhy = String(a.reason).slice(0, 80); else delete s.dzWhy;
      Be();
      var v = U().vert, ids = (v.bySeg[id] || []).slice();
      var us = U().segs[id], pids = Object.keys(v.pieces).filter(function (k) { var p = v.pieces[k]; return p.node === us.up || p.node === us.down; });
      return { ok: true, seg: id, dz: dz, verticalPieces: pids.map(function (k) { var p = v.pieces[k]; return { id: k, kind: p.kind, L: p.L, elbows: p.elbows, dp: p.dp }; }), critDpBefore: before, critDpAfter: critDp(),
        summary: "Preview: " + code(us.sys) + " " + id + (auto ? " back under the slab" : " UK " + (+a.bottom_m).toFixed(2).replace(".", ",") + " m") + ", " + pids.length + " vertical piece(s) at its ends. Accept or reject." };
    });
  };
  /** Wall-mounted terminal at height_m above the finished floor (drop from the duct); null = ceiling terminal. */
  window.__jmSetTerminalMount = function (a) {
    a = a || {};
    var id = a.terminal, n = Q().nodes[id];
    if (!n || n.kind !== "terminal") return { error: "no terminal " + id + " on " + G };
    var before = critDp(), clear = a.height_m == null || a.height_m === "ceiling";
    return preview("Terminal " + id + (clear ? " in the ceiling" : " wall-mounted at " + (+a.height_m).toFixed(2) + " m"), { name: "set_terminal_mount", args: a }, function () {
      if (clear) delete n.mountMm; else n.mountMm = Math.round(+a.height_m * 1000);
      Be();
      var v = U().vert, ids = v.byNode[id] || [];
      return { ok: true, terminal: id, drop: ids.map(function (k) { var p = v.pieces[k]; return { L: p.L, elbows: p.elbows, dp: p.dp }; }), critDpBefore: before, critDpAfter: critDp(),
        summary: "Preview: terminal " + id + (clear ? " back in the ceiling" : " on the wall at " + (+a.height_m).toFixed(2).replace(".", ",") + " m") + (ids.length ? ", drop " + fmtL(v.pieces[ids[0]].L) : "") + ". Accept or reject." };
    });
  };
})();
