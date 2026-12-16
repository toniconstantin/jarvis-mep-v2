/* global Us, G, Q, ce, $e, jmPlenumLevels, Cw, kcSegSame, ve:writable, fe:writable, si:writable, Ne, Be, me, Nt, Xt, tm, Vt, Sa, Ti, tc, Ds */
/* P46/P47 — vertical duct pieces in the UI and for Jarvis.
   Pieces are computed in routing/vertical.js on every solve and STORED in the storey network (ce.storeys[st].verts,
   id "VP12"), so they are real network objects: selectable in 3D/plan (own properties panel), drawable with the
   "Vertical" tool (Shift+D: click a duct → it splits there and drops under the obstacle; click a lowered duct → it
   comes back up under the slab), editable (height, elbows 15°/30°/45°/90°, bend radius, position along the duct, note) and
   deletable. Their height stays tied to the absolute-Z model: editing a piece edits the elevation of the duct below
   it or the terminal mount. Jarvis: add_vertical_piece / edit_vertical_piece / delete_vertical_piece (previews). */
(function () {
  "use strict";
  var DROP_MM = 250;
  function fmtL(m) { return Math.round(m * 1000) + " mm"; }
  function pa(v) { return (Math.round(v * 10) / 10).toFixed(1).replace(".", ",") + " Pa"; }
  function code(s) { return { SUP: "ZUL", ETA: "ABL", ODA: "AUL", EHA: "FOL" }[s] || "duct"; }
  function U(st) { try { return Us[st || G]; } catch (e) { return null; } }
  function V() { var u = U(); return u && u.vert; }
  function piece(id) { var v = V(); return v && v.pieces[id] || null; }
  function rec(id) { var r = Q(); return r.verts && r.verts[id] || null; }
  function JR() { return window.JarvisRoute; }
  function toast(m) { try { me(m); } catch (e) { /* no app */ } }
  var KIND = { dip: "crossing dip", offset: "offset (obstacle)", terminal: "terminal drop", source: "AHU connection" };
  function one(p) { return p.id + " " + p.kind + " " + (p.dir === "down" ? "↓" : "↑") + " " + fmtL(p.rise != null ? p.rise : p.L) + (p.run ? " (slope " + fmtL(p.L) + ", run " + fmtL(p.run) + ")" : "") + " · " + p.elbows + "×" + p.angle + "°" + " · Δp " + pa(p.dp); }
  function adjOf(raw, nid) { var out = []; for (var k in raw.segs) { var s = raw.segs[k]; if (s && (s.a === nid || s.b === nid)) out.push(k); } return out; }
  function critDp() { var u = U(); return (u && u.systems || []).map(function (s) { return s.crit ? Math.round(s.crit.dp * 10) / 10 : 0; }); }

  /* 3D / plan pick: a vertical piece wins over the joint under it unless the joint is clearly in front */
  window.jmVertPick = function (hits) {
    var v = null, n = null;
    for (var i = 0; i < hits.length; i++) { var k = hits[i].object.userData.kind; if (!v && k === "vert") v = hits[i]; if (!n && k === "node") n = hits[i]; }
    if (!v) return null;
    return !n || v.distance <= n.distance + 0.05 ? v : null;
  };
  window.jmVertSegText = function (id) {
    var u = U(), Vv = u && u.vert;
    if (!Vv) return "—";
    var s = u.segs[id], all = [];
    for (var k in Vv.pieces) { var p = Vv.pieces[k]; if (p.seg === id || (s && p.kind !== "terminal" && p.parent === id)) all.push(p); }
    return all.length ? all.map(one).join(" | ") : "none (horizontal at one height)";
  };
  window.jmVertNodeText = function (nid) {
    var Vv = V();
    if (!Vv) return "—";
    var ids = Vv.byNode[nid] || [];
    return ids.length ? ids.map(function (k) { return one(Vv.pieces[k]); }).join(" | ") : "none";
  };
  window.jmVertReport = function (st) {
    var out = {};
    (st ? [st] : Object.keys(Us || {})).forEach(function (k) {
      var u = Us[k];
      if (!u || !u.vert) return;
      out[k] = { summary: u.vertSum, pieces: u.vert.list.filter(function (p) { return p.kind !== "terminal"; }).slice(0, 30).map(function (p) { return { id: p.id, kind: p.kind, duct: p.seg, node: p.node, z0: p.z0, z1: p.z1, L: p.L, elbows: p.elbows, angle: p.angle, zetaEach: p.zeta, dp: p.dp, bend: p.bend || "auto", note: p.note || "", size: Math.round(p.w * 1000) + (p.shape === "round" ? "" : "×" + Math.round(p.h * 1000)) }; }) };
    });
    return out;
  };

  /* ---------- edits (all run inside Ne / cc / a preview) ---------- */
  function ductDz(id) { var u = U(); return u && u.segs[id] && u.segs[id].dz != null ? +u.segs[id].dz : (+Q().segs[id].dz || 0); }
  function voidCheck(zUK) {
    try {
      var e = $e[G], lv = jmPlenumLevels(G) || e;
      if (zUK < +lv.UK_ceiling - 1e-3) return " It does not fit above the suspended ceiling: this needs a void of about " + Math.ceil((+lv.UK_slab - zUK) * 20) * 50 + " mm (now " + Math.round((+lv.UK_slab - +lv.UK_ceiling) * 1000) + " mm) – change the void or route around.";
    } catch (e2) { /* ignore */ }
    return "";
  }
  /** set the signed height Δz (m) of a piece: offset/dip → elevation of the duct below (or the lowered duct above it),
   *  terminal → wall mount height. Returns a message or null. */
  function setHeight(id, dzM) {
    var p = piece(id), raw = Q(), u = U();
    if (!p) return "no vertical piece " + id;
    if (p.kind === "source") return p.id + " follows the AHU outlet height – move the AHU or change the duct instead.";
    if (p.kind === "terminal") {
      var n = raw.nodes[p.node], e = $e[G], zt = p.z0 + dzM, lv = jmPlenumLevels(G) || e;
      if (!n) return "no terminal";
      if (zt >= +lv.UK_ceiling - 0.005) { delete n.mountMm; return null; }
      n.mountMm = Math.max(100, Math.round((zt - +e.OKFF) * 1000));
      return null;
    }
    var child = raw.segs[p.seg], parent = p.parent ? raw.segs[p.parent] : null;
    var useParent = parent && parent.dz && !child.dz;
    if (useParent) {
      var nd = +(ductDz(p.parent) - (dzM - (p.z1 - p.z0))).toFixed(3);
      parent.dz = nd; if (!parent.dzWhy) parent.dzWhy = rec(id) && rec(id).note || "vertical piece " + id;
    } else {
      child.dz = JR().dzForPieceHeight(p, ductDz(p.seg), dzM);
      if (!child.dz) child.dz = 0.0001;
      if (!child.dzWhy) child.dzWhy = rec(id) && rec(id).note || "vertical piece " + id;
    }
    var s = u.segs[useParent ? p.parent : p.seg];
    return s && s.zUK != null ? voidCheck(+s.zUK + (useParent ? -(dzM - (p.z1 - p.z0)) : dzM - (p.z1 - p.z0))) || null : null;
  }
  function posInfo(id) {
    var p = piece(id), raw = Q(), u = U();
    if (!p || (p.kind !== "dip" && p.kind !== "offset") || !p.parent) return null;
    var n = raw.nodes[p.node], adj = adjOf(raw, p.node);
    if (!n || n.kind !== "joint" || adj.length !== 2) return null;
    var up = u.segs[p.parent] && u.segs[p.parent].up, dn = u.segs[p.seg] && u.segs[p.seg].down;
    var A = raw.nodes[up], B = raw.nodes[dn];
    if (!A || !B) return null;
    var cross = (n.x - A.x) * (B.y - A.y) - (n.y - A.y) * (B.x - A.x);
    if (Math.abs(cross) > 1e-3 * Math.hypot(B.x - A.x, B.y - A.y)) return null;   // not on one straight run
    return { A: A, B: B, n: n, d: Math.hypot(n.x - A.x, n.y - A.y), L: Math.hypot(B.x - A.x, B.y - A.y) };
  }
  function setPos(id, m) {
    var I = posInfo(id);
    if (!I) return id + " sits at a junction or bend – it moves with that joint.";
    var q = JR().pointAlong(I.A, I.B, m, 0.15);
    I.n.x = q.x; I.n.y = q.y;
    return null;
  }
  /** split duct sid at plan point (x, y) (or use it whole when the point is at its upstream end) and lower / restore the
   *  downstream part. mode "drop" (dropM, default 0.25) or "rise" (back to the top-of-void rule). → { node, seg } */
  function splitAt(sid, x, y, mode, dropM, why) {
    var raw = Q(), u = U(), s = raw.segs[sid], us = u.segs[sid];
    if (!s || !us) return { error: "no duct " + sid };
    var A = raw.nodes[us.up], B = raw.nodes[us.down];
    if (!A || !B) return { error: "duct " + sid + " is not connected" };
    var L = Math.hypot(B.x - A.x, B.y - A.y), t = L > 0 ? ((x - A.x) * (B.x - A.x) + (y - A.y) * (B.y - A.y)) / (L * L) : 0, d = t * L;
    var node, down;
    if (d < 0.2) { node = us.up; down = sid; }
    else if (L - d < 0.2) return { error: "too close to the downstream joint – click a bit before it" };
    else {
      var q = JR().pointAlong(A, B, d, 0.15);
      var aWasUp = s.a === us.up;
      node = Cw(sid, q.x, q.y);
      raw.nodes[node].vpSplit = 1;
      var nw = adjOf(raw, node).filter(function (k) { return k !== sid; })[0];
      down = aWasUp ? nw : sid;
    }
    var ds = raw.segs[down];
    if (mode === "rise") { delete ds.dz; delete ds.dzWhy; }
    else { ds.dz = +(ductDz(sid) - (dropM || DROP_MM / 1000)).toFixed(3); ds.dzWhy = why || "obstacle"; }
    return { node: node, seg: down, zUK: us.zUK != null ? +us.zUK - (mode === "rise" ? 0 : (dropM || DROP_MM / 1000)) : null };
  }
  function findPiece(node, seg) {
    var v = V(); if (!v) return null;
    var id = v.byKey[node + "|" + seg];
    if (id) return v.pieces[id];
    var l = v.byNode[node] || [];
    return l.length ? v.pieces[l[0]] : null;
  }
  function delPiece(id) {
    var p = piece(id), raw = Q();
    if (!p) return "no vertical piece " + id;
    if (p.kind === "source") return id + " connects the AHU outlet to the duct under the slab – it cannot be removed.";
    if (p.kind === "terminal") { var n = raw.nodes[p.node]; if (n && n.mountMm) { delete n.mountMm; return null; } return id + " is the drop to the terminal face – every terminal needs it."; }
    var child = raw.segs[p.seg], parent = p.parent ? raw.segs[p.parent] : null;
    if (!(child && child.dz) && !(parent && parent.dz)) return id + " is a crossing dip (ZUL/ABL never stacked): it goes away when the crossing does – route around or let Jarvis propose.";
    if (child && child.dz) { delete child.dz; delete child.dzWhy; } else { delete parent.dz; delete parent.dzWhy; }
    // merge the joint the Vertical tool created when both sides are equal again
    var nd = raw.nodes[p.node], adj = adjOf(raw, p.node);
    if (nd && nd.vpSplit && adj.length === 2) {
      var s1 = raw.segs[adj[0]], s2 = raw.segs[adj[1]];
      if (typeof kcSegSame !== "function" || kcSegSame(s1, s2)) {
        var far = s2.a === p.node ? s2.b : s2.a;
        if (s1.a === p.node) s1.a = far; else s1.b = far;
        delete raw.segs[adj[1]]; delete raw.nodes[p.node];
      }
    }
    return null;
  }

  /* ---------- properties panel (selection type "vert") ---------- */
  window.jmVertProps = function () {
    var g = function (f) { return function (id) { var p = piece(id); return p ? f(p, id) : "—"; }; };
    return [
      { k: "kind", label: "Kind", kind: "ro", get: g(function (p) { return (KIND[p.kind] || p.kind) + (p.user ? " · drawn" : "") + (p.manual ? " · manual" : ""); }) },
      { k: "duct", label: "Duct", kind: "ro", get: g(function (p) { return code(p.sys) + " " + p.seg + " · " + (p.shape === "round" ? "Ø" + Math.round(p.w * 1000) : Math.round(p.w * 1000) + "×" + Math.round(p.h * 1000)) + " mm · " + Math.round(p.Q) + " m³/h · " + p.v.toFixed(2).replace(".", ",") + " m/s"; }) },
      { k: "dz", label: "Height Δz mm (− = down)", kind: "num", step: 50, ph: "", get: function (id) { var p = piece(id); return p ? Math.round((p.z1 - p.z0) * 1000) : ""; },
        set: function (id, v) { var m = setHeight(id, (+v || 0) / 1000); if (m) setTimeout(function () { toast(m); }, 0); } },
      { k: "elev", label: "From → to (abs.)", kind: "ro", get: g(function (p) { return p.z0.toFixed(2).replace(".", ",") + " → " + p.z1.toFixed(2).replace(".", ",") + " m (" + fmtL(p.L) + ")"; }) },
      { k: "bend", label: "Elbows", kind: "sel", opts: [["", "auto (45° up to 0,5 m rise, else 90°)"], ["15", "15°"], ["30", "30°"], ["45", "45°"], ["90", "90°"]], get: function (id) { var r = rec(id); return r && r.bend || ""; },
        set: function (id, v) { var r = rec(id); if (!r) return; if (v) r.bend = v; else delete r.bend; } },
      { k: "rd", label: "Bend radius r/d", kind: "sel", opts: [["", "standard (0.75)"], ["0", "mitred (no vanes)"], ["0.5", "0.5 (tight)"], ["1", "1.0"], ["1.5", "1.5 (smooth)"]], get: function (id) { var r = rec(id); return r && r.rd != null ? String(r.rd) : ""; },
        set: function (id, v) { var r = rec(id); if (!r) return; if (v !== "" && v != null) r.rd = +v; else delete r.rd; } },
      { k: "zeta", label: "Elbow losses", kind: "ro", get: g(function (p) { return p.elbows + " × " + p.angle + "° · ζ " + String(p.zeta).replace(".", ",") + " each · " + pa(p.dpZ); }) },
      { k: "pos", label: "Position m (from upstream joint)", kind: "num", step: 0.1, ph: "at a joint", get: function (id) { var I = posInfo(id); return I ? +I.d.toFixed(2) : ""; },
        set: function (id, v) { var m = setPos(id, +v); if (m) setTimeout(function () { toast(m); }, 0); } },
      { k: "note", label: "Note (why)", kind: "text", get: function (id) { var r = rec(id); return r && r.note || ""; }, set: function (id, v) { var r = rec(id); if (!r) return; if (v) r.note = String(v).slice(0, 80); else delete r.note; } },
      { k: "dp", label: "Δp", kind: "ro", get: g(function (p) { return "R·L " + pa(p.dpR) + " + elbows " + pa(p.dpZ) + " = " + pa(p.dp) + " (on every path through it)"; }) }
    ];
  };
  /** why a piece cannot be removed (null = it can) – checked before anything changes */
  function refuse(id) {
    var p = piece(id), raw = Q();
    if (!p) return "no vertical piece " + id;
    if (p.kind === "source") return id + " connects the AHU outlet to the duct under the slab – it cannot be removed.";
    if (p.kind === "terminal") return (raw.nodes[p.node] || {}).mountMm ? null : id + " is the drop to the terminal face – every terminal needs it.";
    if (!(raw.segs[p.seg] || {}).dz && !(p.parent && (raw.segs[p.parent] || {}).dz)) return id + " is a crossing dip (ZUL/ABL never stacked): it goes away when the crossing does – route around or let Jarvis propose.";
    return null;
  }
  window.jmVertDelete = function (id) {
    var msg = null;
    var p = piece(id);
    if (!p) return;
    var why = refuse(id);
    if (why) { toast(why); return; }
    ve = null;
    Ne(function () { msg = delPiece(id); });
    toast(msg || id + " removed – the duct is back under the slab");
  };

  /* ---------- the Vertical tool ---------- */
  window.jmVertToolClick = function (ev) {
    var pt = Nt(ev, Xt());
    if (!pt) return;
    var raw = Q(), u = U(), best = null;
    for (var sid in raw.segs) {
      var s = raw.segs[sid], us = u && u.segs[sid];
      if (!us || !us.sys) continue;
      var a = raw.nodes[s.a], b = raw.nodes[s.b];
      if (!a || !b) continue;
      var h = tm(pt.x, pt.y, a, b);
      if (h.d < Math.max(0.35, (+us.w || 0) / 2 + 0.15) && (!best || h.d < best.d)) best = { d: h.d, sid: sid, x: h.x, y: h.y };
    }
    if (!best) { toast("Click on a duct"); return; }
    var lowered = !!raw.segs[best.sid].dz, res = null;
    Ne(function () { res = splitAt(best.sid, best.x, best.y, lowered ? "rise" : "drop", (+(ce.settings && ce.settings.vertDropMm) || DROP_MM) / 1000, "drawn: obstacle"); });
    if (!res || res.error) { toast(res ? res.error : "not possible here"); return; }
    var p = findPiece(res.node, res.seg);
    if (p) { var r = rec(p.id); if (r && !r.user) { r.user = true; } ve = { type: "vert", id: p.id }; Be(); }
    toast(p ? p.id + ": " + code(p.sys) + " " + (lowered ? "back up " : "drops ") + fmtL(p.rise != null ? p.rise : p.L) + " here (" + p.elbows + " × " + p.angle + "°, " + pa(p.dp) + "). " + (lowered ? "" : "Click further on to bring it back up; set the exact height in the properties.") + (res.zUK != null && !lowered ? voidCheck(res.zUK) : "") : (lowered ? "Duct back under the slab" : "Duct lowered"));
  };
  document.addEventListener("keydown", function (e) {
    if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || (e.key !== "D" && e.key !== "d")) return;
    var t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    try { e.preventDefault(); e.stopPropagation(); Vt("vert"); } catch (err) { /* app not ready */ }
  }, true);
  (function icon() { try { if (typeof Sa === "object" && Sa && !Sa.vert) { Sa.vert = '<path d="M4 6h7v10h9"/><path d="M8 13l3 3 3-3" stroke-width="1.4"/>'; return; } } catch (e) { /* not yet */ } setTimeout(icon, 500); })();

  /* ---------- Jarvis / engineer actions as a live preview (proposal card) ---------- */
  function preview(instr, call, apply) {
    if (fe) { try { me("Accept or reject the open preview first"); } catch (e) { /* ignore */ } return { error: "open preview" }; }
    var f = Ti(); f.instr = instr; f.calls = [call]; fe = f; si++;
    var r;
    try { r = apply(); } finally { si--; }
    try { f.diff = tc(); } catch (e) { /* ignore */ }
    try { Be(); } catch (e) { /* ignore */ }
    return r;
  }
  function pinfo(p) { return p ? { id: p.id, kind: p.kind, dir: p.dir, L: p.L, elbows: p.elbows, angle: p.angle, zetaEach: p.zeta, dp: p.dp } : null; }
  /** Bottom of duct (UK) at an absolute elevation (m), e.g. to pass under a beam; null / "auto" = back to the rule. */
  window.__jmSetDuctElevation = function (a) {
    a = a || {};
    var id = a.seg, raw = Q(), s = raw.segs[id], u = U();
    if (!s || !u || !u.segs[id]) return { error: "no duct " + id + " on " + G };
    var auto = a.bottom_m == null || a.bottom_m === "auto";
    var dz = auto ? null : JR().dzForBottom(u.elev.voidCentre, +a.bottom_m, u.segs[id].h);
    var before = critDp();
    return preview((auto ? "Duct " + id + " back to the top-of-void rule" : "Duct " + id + " UK " + (+a.bottom_m).toFixed(2) + " m" + (a.reason ? " (" + a.reason + ")" : "")), { name: "set_duct_elevation", args: a }, function () {
      if (auto) delete s.dz; else s.dz = dz;
      if (a.reason && !auto) s.dzWhy = String(a.reason).slice(0, 80); else delete s.dzWhy;
      Be();
      var v = U().vert, us = U().segs[id];
      var pids = Object.keys(v.pieces).filter(function (k) { var p = v.pieces[k]; return p.node === us.up || p.node === us.down; });
      pids.forEach(function (k) { var r = Q().verts && Q().verts[k]; if (r && a.reason && !auto) r.note = String(a.reason).slice(0, 80); });
      return { ok: true, seg: id, dz: dz, verticalPieces: pids.map(function (k) { return pinfo(v.pieces[k]); }), critDpBefore: before, critDpAfter: critDp(),
        summary: "Preview: " + code(us.sys) + " " + id + (auto ? " back under the slab" : " UK " + (+a.bottom_m).toFixed(2).replace(".", ",") + " m") + ", vertical piece(s) " + pids.join(", ") + " at its ends. Accept or reject." + (auto ? "" : voidCheck(+a.bottom_m)) };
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
      return { ok: true, terminal: id, drop: ids.map(function (k) { return pinfo(v.pieces[k]); }), critDpBefore: before, critDpAfter: critDp(),
        summary: "Preview: terminal " + id + (clear ? " back in the ceiling" : " on the wall at " + (+a.height_m).toFixed(2).replace(".", ",") + " m") + (ids.length ? ", drop " + ids[0] + " " + fmtL(v.pieces[ids[0]].L) : "") + ". Accept or reject." };
    });
  };
  /** Draw a vertical piece: split duct seg at at_m (from its upstream end) and drop the part downstream by drop_mm;
   *  with back_up_at_m it comes back under the slab there (a local dip under a beam). */
  window.__jmAddVerticalPiece = function (a) {
    a = a || {};
    var raw = Q(), u = U(), sid = a.seg, us = u && u.segs[sid];
    if (!raw.segs[sid] || !us) return { error: "no duct " + sid + " on " + G };
    var A = raw.nodes[us.up], B = raw.nodes[us.down];
    if (!A || !B) return { error: "duct " + sid + " is not connected" };
    var L = Math.hypot(B.x - A.x, B.y - A.y), at = a.at_m != null && a.at_m !== "" ? +a.at_m : L / 2, drop = (a.drop_mm != null && a.drop_mm !== "" ? +a.drop_mm : DROP_MM) / 1000;
    var back = a.back_up_at_m != null && a.back_up_at_m !== "" ? +a.back_up_at_m : null;
    if (back != null && back <= at + 0.3) return { error: "back_up_at_m must be at least 0.3 m after at_m" };
    var before = critDp();
    return preview("Vertical piece on " + sid + " at " + at.toFixed(2) + " m, " + Math.round(drop * 1000) + " mm down" + (a.reason ? " (" + a.reason + ")" : ""), { name: "add_vertical_piece", args: a }, function () {
      var q = JR().pointAlong(A, B, at, 0.2);
      var r1 = splitAt(sid, q.x, q.y, "drop", drop, a.reason ? String(a.reason).slice(0, 80) : "obstacle");
      if (r1.error) return { error: r1.error };
      var r2 = null;
      if (back != null) {
        Be();
        var u2 = U(), s2 = u2.segs[r1.seg], A2 = Q().nodes[s2.up], B2 = Q().nodes[s2.down];
        var q2 = JR().pointAlong(A2, B2, back - at, 0.2);
        r2 = splitAt(r1.seg, q2.x, q2.y, "rise", 0, "");
      }
      Be();
      var made = [findPiece(r1.node, r1.seg)];
      if (r2 && !r2.error) made.push(findPiece(r2.node, r2.seg)); else { var s1 = U().segs[r1.seg]; (U().vert.byNode[s1.down] || []).forEach(function (k) { if (U().vert.pieces[k].kind !== "terminal") made.push(U().vert.pieces[k]); }); }
      made = made.filter(Boolean);
      var bd = a.bend != null && ["15", "30", "45", "90"].indexOf(String(+a.bend)) >= 0 ? String(+a.bend) : null;
      made.forEach(function (p) { var r = Q().verts && Q().verts[p.id]; if (r) { r.user = true; if (a.reason) r.note = String(a.reason).slice(0, 80); if (bd) r.bend = bd; } });
      if (bd) { Be(); made = made.map(function (p) { return piece(p.id) || p; }); }
      return { ok: true, pieces: made.map(pinfo), critDpBefore: before, critDpAfter: critDp(),
        summary: "Preview: " + code(us.sys) + " " + sid + " drops " + Math.round(drop * 1000) + " mm at " + at.toFixed(2).replace(".", ",") + " m" + (back != null ? " and comes back up at " + back.toFixed(2).replace(".", ",") + " m" : "") + " – vertical piece(s) " + made.map(function (p) { return p.id; }).join(", ") + ". Accept or reject." + (r1.zUK != null ? voidCheck(r1.zUK) : "") };
    });
  };
  window.__jmEditVerticalPiece = function (a) {
    a = a || {};
    var p = piece(a.id);
    if (!p) return { error: "no vertical piece " + a.id + " on " + G };
    var before = critDp(), id = a.id;
    return preview("Vertical piece " + id + " edited", { name: "edit_vertical_piece", args: a }, function () {
      var msgs = [];
      var r = rec(id);
      if (a.bend != null && a.bend !== "") { if (String(a.bend) === "auto") delete r.bend; else if (["15", "30", "45", "90"].indexOf(String(+a.bend)) >= 0) r.bend = String(+a.bend); else msgs.push("bend must be 15, 30, 45, 90 or auto"); }
      if (a.rd != null && a.rd !== "") r.rd = +a.rd;
      if (a.note != null) { if (a.note) r.note = String(a.note).slice(0, 80); else delete r.note; }
      if (a.height_mm != null && a.height_mm !== "") { var m = setHeight(id, +a.height_mm / 1000); if (m) msgs.push(m); }
      if (a.position_m != null && a.position_m !== "") { var m2 = setPos(id, +a.position_m); if (m2) msgs.push(m2); }
      Be();
      var q = piece(id) || findPiece(p.node, p.seg);
      return { ok: true, piece: pinfo(q), notes: msgs, critDpBefore: before, critDpAfter: critDp(), summary: "Preview: " + (q ? one(q) : id) + (msgs.length ? " – " + msgs.join(" ") : "") + ". Accept or reject." };
    });
  };
  window.__jmDeleteVerticalPiece = function (a) {
    a = a || {};
    var p = piece(a.id);
    if (!p) return { error: "no vertical piece " + a.id + " on " + G };
    var why = refuse(a.id);
    if (why) return { error: why };
    var before = critDp(), err = null;
    var res = preview("Vertical piece " + a.id + " removed", { name: "delete_vertical_piece", args: a }, function () {
      err = delPiece(a.id);
      Be();
      return err ? { error: err } : { ok: true, critDpBefore: before, critDpAfter: critDp(), summary: "Preview: " + a.id + " removed, the duct is back under the slab. Accept or reject." };
    });
    if (err) { try { Ds(); } catch (e) { /* reject the empty preview */ } }
    return res;
  };
})();
