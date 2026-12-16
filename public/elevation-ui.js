/* P45 — absolute duct elevations in the UI.
   - Properties panel: "Elevation (abs.)" row for a duct piece / fitting (jmElevText / jmElevNodeText).
   - Plan labels: "UK +6,45" at duct pieces (2D and 3D), dips marked ↓; toggle "Elevations" next to the ceiling void in the HUD.
   - Section: a small true-scale section across the selected duct (slab underside, suspended ceiling, ducts cut by the plane).
   Z itself is computed in routing/elevation.js on every solve (Us[st].segs[id].z / zUK / zOK, Us[st].nodeZ). */
(function () {
  "use strict";
  var KEY = "jm.elevLabels";
  function on() { try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; } }
  function setOn(v) { try { localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) { /* ignore */ } lastSig = ""; }
  function fmt(z, unit) {
    var R = window.JarvisRoute;
    if (R && R.fmtLevel) return R.fmtLevel(z, unit);
    var v = Math.round(z * 100) / 100;
    return (v === 0 ? "±" : v > 0 ? "+" : "−") + Math.abs(v).toFixed(2).replace(".", ",") + (unit === false ? "" : " m");
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function U() { try { return Us && Us[G]; } catch (e) { return null; } }
  function lev() { try { return $e[G]; } catch (e) { return null; } }
  function eff() { try { return jmPlenumLevels(G); } catch (e) { return null; } }
  function code(s) { return { SUP: "ZUL", ETA: "ABL", ODA: "AUL", EHA: "FOL" }[s] || "duct"; }
  function dipOf(id) {
    var L = window.__jmLayer && window.__jmLayer[G];
    var d = L && (L.dips || []).find(function (x) { return x.id === id; });
    return d || null;
  }
  var CL = "<" + "/";

  window.jmElevText = function (id) {
    var u = U(), s = u && u.segs[id], e = lev();
    if (!s || s.zUK == null || !e) return "—";
    var t = "UK " + fmt(s.zUK) + " · OK " + fmt(s.zOK) + " · " + fmt(s.zUK - (+e.OKFF || 0)).replace(/^[+±]/, "") + " above FFL";
    if (s.zUKins != null && s.zUKins < s.zUK - 0.001) t += " · UK insul. " + fmt(s.zUKins);
    var d = dipOf(id);
    if (d) t += " · dips under " + code(u.segs[d.under] && u.segs[d.under].sys) + " " + d.under;
    return t;
  };
  window.jmElevNodeText = function (id) {
    var u = U(), n = u && u.nodeZ && u.nodeZ[id];
    if (!n) return "—";
    if (n.zMax - n.zMin > 0.02) return "axis " + fmt(n.zMin, false) + " … " + fmt(n.zMax) + " (vertical offset " + Math.round((n.zMax - n.zMin) * 1000) + " mm)";
    return "axis " + fmt(n.z) + (n.ukMin != null ? " · UK " + fmt(n.ukMin) : "");
  };
  /** Per storey (or one duct) for Jarvis and tests. */
  window.jmElevReport = function (st, segId) {
    var out = {};
    var list = st ? [st] : Object.keys(Us || {});
    list.forEach(function (k) {
      var u = Us[k], e = $e[k];
      if (!u || !e || !u.elev) return;
      var R = window.JarvisRoute, sum = R && R.elevationSummary ? R.elevationSummary(u.elev) : null;
      var L = window.__jmLayer && window.__jmLayer[k], ef = null;
      try { ef = jmPlenumLevels(k); } catch (e2) { /* ignore */ }
      out[k] = { OKFF: +e.OKFF, UK_ceiling: ef ? +(+ef.UK_ceiling).toFixed(3) : +e.UK_ceiling, UK_ceiling_model: +e.UK_ceiling, UK_slab: +e.UK_slab, voidCentre: u.elev.voidCentre, summary: sum, dips: L ? (L.dips || []).length : 0,
        text: sum ? "UK " + fmt(sum.ukMax) + " (highest) … " + fmt(sum.ukMin) + " (lowest), FFL " + fmt(+e.OKFF) : "" };
    });
    if (segId && st && Us[st] && Us[st].segs[segId]) {
      var s = Us[st].segs[segId];
      out.seg = { id: segId, sys: s.sys, w: s.w, h: s.h, z: s.z, uk: s.zUK, ok: s.zOK, ukInsulated: s.zUKins, dz: s.dz };
    }
    return out;
  };

  // ---------------------------------------------------------------- plan labels + section
  var layer = null, lastSig = "", tick = 0;
  function ensureLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement("div"); layer.id = "jmelev";
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:5;font:10px/1.25 system-ui,sans-serif";
    document.body.appendChild(layer);
    return layer;
  }
  function selSegs() {
    var ids = [];
    try { var l = typeof os === "function" ? os() || [] : []; l.forEach(function (x) { if (x && x.type === "seg") ids.push(x.id); }); } catch (e) { /* ignore */ }
    try { if (typeof ve !== "undefined" && ve && ve.type === "seg" && ids.indexOf(ve.id) < 0) ids.push(ve.id); } catch (e) { /* ignore */ }
    return ids;
  }
  function camSig() {
    try { var c = pn(); c.updateMatrixWorld(); return c.matrixWorld.elements.map(function (v) { return v.toFixed(3); }).join(",") + "|" + c.projectionMatrix.elements.slice(0, 6).map(function (v) { return v.toFixed(4); }).join(","); } catch (e) { return ""; }
  }
  function hudToggle() {
    var h = document.getElementById("jmplen");
    if (!h || document.getElementById("jmelev-cb")) return;
    var l = document.createElement("label");
    l.style.cssText = "display:inline-flex;gap:3px;align-items:center;cursor:pointer";
    l.title = "Show the bottom-of-duct elevation (UK, m from the building ±0.00) on the plan";
    l.innerHTML = '<input type="checkbox" id="jmelev-cb"' + (on() ? " checked" : "") + '>Elevations';
    h.appendChild(l);
    l.querySelector("input").onchange = function (ev) { setOn(ev.target.checked); };
  }
  function render() {
    var el = ensureLayer();
    var u = U(), raw = null;
    try { raw = Q(); } catch (e) { /* ignore */ }
    if (!on() || !u || !raw || !u.elev) { el.innerHTML = ""; return; }
    var is3d = false; try { is3d = Ft === "3d"; } catch (e) { /* ignore */ }
    var base = 0; try { base = Xt(); } catch (e) { /* ignore */ }
    var rect; try { rect = ht.domElement.getBoundingClientRect(); } catch (e) { return; }
    var sel = selSegs(), selSet = {};
    sel.forEach(function (id) { selSet[id] = 1; });
    var L = window.__jmLayer && window.__jmLayer[G], dips = {};
    ((L && L.dips) || []).forEach(function (d) { dips[d.id] = d; });
    var cand = [];
    for (var id in raw.segs) {
      var s = u.segs[id], rs = raw.segs[id];
      if (!s || s.zUK == null || !/^(SUP|ETA|ODA|EHA)$/.test(s.sys || "")) continue;
      var a = raw.nodes[rs.a], b = raw.nodes[rs.b];
      if (!a || !b) continue;
      var zl = base + (+s.dz || 0);
      var A = jarvis.toScreen(a.x, a.y, zl), B = jarvis.toScreen(b.x, b.y, zl);
      if (!A || !B) continue;
      var len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      var mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
      if (mx < rect.left + 4 || mx > rect.right - 4 || my < rect.top + 4 || my > rect.bottom - 4) continue;
      var pri = selSet[id] ? 1e9 : dips[id] ? 1e6 + len : len;
      if (!selSet[id] && len < (is3d ? 90 : 70)) continue;
      cand.push({ id: id, s: s, x: mx, y: my, pri: pri });
    }
    cand.sort(function (p, q) { return q.pri - p.pri; });
    var placed = [], html = "", max = is3d ? 30 : 70;
    for (var i = 0; i < cand.length && placed.length < max; i++) {
      var c = cand[i], isSel = !!selSet[c.id], dip = !!dips[c.id];
      var txt = (dip ? "↓ " : "") + "UK " + fmt(c.s.zUK, false) + (isSel ? " · OK " + fmt(c.s.zOK, false) + " m" : "");
      var w = txt.length * 5.6 + 10, h = 14, x0 = c.x - w / 2, y0 = c.y - h - 3;
      if (placed.some(function (r) { return x0 < r[2] && x0 + w > r[0] && y0 < r[3] && y0 + h > r[1]; }) && !isSel) continue;
      placed.push([x0 - 2, y0 - 1, x0 + w + 2, y0 + h + 1]);
      var col = "#64748b"; try { col = (fn[c.s.sys] && fn[c.s.sys].css) || col; } catch (e) { /* ignore */ }
      html += '<div class="jmelev-l" data-seg="' + esc(c.id) + '" style="position:absolute;left:' + Math.round(x0) + "px;top:" + Math.round(y0) + "px;white-space:nowrap;padding:0 4px;border-radius:4px;border:1px solid " + col +
        ";background:" + (isSel ? "#fffbeb" : dip ? "#fff7ed" : "rgba(255,255,255,.92)") + ";color:#1b2430;" + (isSel ? "font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.25)" : "") + '">' + esc(txt) + CL + "div>";
    }
    if (sel.length === 1 && u.segs[sel[0]]) html += sectionHtml(sel[0], u, raw, rect);
    el.innerHTML = html;
  }

  // true-scale section across the selected duct (at its dip crossing when it dips)
  function sectionHtml(id, u, raw, rect) {
    var rs = raw.segs[id], s = u.segs[id], a = raw.nodes[rs.a], b = raw.nodes[rs.b], e = lev(), ef = eff() || e;
    if (!a || !b || !e) return "";
    var dx = b.x - a.x, dy = b.y - a.y, L0 = Math.hypot(dx, dy);
    if (L0 < 1e-6) return "";
    var ux = dx / L0, uy = dy / L0, nx = -uy, ny = ux;
    var d = dipOf(id), mx = d ? d.x : (a.x + b.x) / 2, my = d ? d.y : (a.y + b.y) / 2;
    var HALF = 1.4, items = [];
    for (var k in raw.segs) {
      var q = u.segs[k], r = raw.segs[k];
      if (!q || q.zUK == null) continue;
      var p0 = raw.nodes[r.a], p1 = raw.nodes[r.b];
      if (!p0 || !p1) continue;
      var ex = p1.x - p0.x, ey = p1.y - p0.y, el = Math.hypot(ex, ey);
      if (el < 1e-6) continue;
      var den = ex * ny - ey * nx;   // component across the cut line (≠0 → the piece crosses the section plane)
      if (Math.abs(den) / el > 0.3) {
        var tt = ((mx - p0.x) * ny - (my - p0.y) * nx) / den;
        if (tt < -1e-6 || tt > 1 + 1e-6) continue;
        var ix = p0.x + ex * tt, iy = p0.y + ey * tt, t = (ix - mx) * nx + (iy - my) * ny;
        if (Math.abs(t) > HALF + q.w / 2) continue;
        items.push({ id: k, t0: t - q.w / 2, t1: t + q.w / 2, q: q });
      } else {
        var dist = Math.abs((p0.x - mx) * ux + (p0.y - my) * uy);
        if (dist > q.w / 2 + 0.02) continue;
        var ta = (p0.x - mx) * nx + (p0.y - my) * ny, tb = (p1.x - mx) * nx + (p1.y - my) * ny;
        var lo = Math.max(-HALF, Math.min(ta, tb)), hi = Math.min(HALF, Math.max(ta, tb));
        if (hi - lo < 0.02) continue;
        items.push({ id: k, t0: lo, t1: hi, q: q, along: true });
      }
    }
    var ceil = +ef.UK_ceiling, slab = +e.UK_slab;
    var zLo = Math.min(ceil, Math.min.apply(null, items.map(function (i) { return i.q.zUK; }).concat([ceil]))) - 0.12, zHi = slab + 0.18;
    var Wd = 360, padL = 8, padR = 74, sx = (Wd - padL - padR) / (2 * HALF), Hd = Math.round((zHi - zLo) * sx) + 28;
    var X = function (t) { return padL + (t + HALF) * sx; }, Y = function (z) { return 14 + (zHi - z) * sx; };
    var svg = '<svg width="' + Wd + '" height="' + Hd + '" style="display:block">';
    svg += '<rect x="' + padL + '" y="' + Y(zHi) + '" width="' + (Wd - padL - padR) + '" height="' + (Y(slab) - Y(zHi)) + '" fill="#cbd5e1"/>';
    svg += '<line x1="' + padL + '" x2="' + (Wd - padR) + '" y1="' + Y(slab) + '" y2="' + Y(slab) + '" stroke="#475569"/>';
    svg += '<line x1="' + padL + '" x2="' + (Wd - padR) + '" y1="' + Y(ceil) + '" y2="' + Y(ceil) + '" stroke="#94a3b8" stroke-dasharray="4 3"/>';
    items.forEach(function (it) {
      var col = "#64748b"; try { col = (fn[it.q.sys] && fn[it.q.sys].css) || col; } catch (e2) { /* ignore */ }
      var mine = it.id === id;
      svg += '<rect x="' + X(Math.max(-HALF, it.t0)).toFixed(1) + '" y="' + Y(it.q.zOK).toFixed(1) + '" width="' + Math.max(1, (Math.min(HALF, it.t1) - Math.max(-HALF, it.t0)) * sx).toFixed(1) + '" height="' + (it.q.h * sx).toFixed(1) + '" fill="' + col + '" fill-opacity="' + (it.along ? 0.25 : 0.55) + '" stroke="' + (mine ? "#b45309" : col) + '" stroke-width="' + (mine ? 2 : 1) + '"/>';
    });
    var tx = Wd - padR + 4;
    svg += '<text x="' + tx + '" y="' + (Y(slab) + 3) + '" font-size="9" fill="#334155">' + esc(fmt(slab, false)) + " slab" + CL + "text>";
    svg += '<text x="' + tx + '" y="' + (Y(ceil) + 3) + '" font-size="9" fill="#334155">' + esc(fmt(ceil, false)) + " ceil." + CL + "text>";
    var yUK = Y(s.zUK) + 3; if (Math.abs(yUK - Y(ceil) - 3) < 10) yUK = Y(ceil) + 3 + (s.zUK < ceil ? 10 : -10); if (Math.abs(yUK - Y(slab) - 3) < 10) yUK = Y(slab) + 13;
    svg += '<text x="' + tx + '" y="' + yUK + '" font-size="9" font-weight="600" fill="#b45309">UK ' + esc(fmt(s.zUK, false)) + CL + "text>";
    svg += CL + "svg>";
    var head = "Section at " + code(s.sys) + " " + id + (d ? " (dip crossing)" : "") + " · true scale, ±" + HALF.toFixed(1).replace(".", ",") + " m";
    var x = rect.right - Wd - 90, y = rect.bottom - Hd - 130;   // bottom right, clear of the storey list, toolbar and the Jarvis button
    return '<div id="jmelev-sec" style="position:absolute;left:' + Math.round(x) + "px;top:" + Math.round(y) + 'px;background:#fff;border:1px solid #d7dee8;border-radius:8px;padding:6px 8px;box-shadow:0 2px 8px rgba(15,23,42,.15);color:#1b2430"><div style="font-weight:600;margin-bottom:2px">' + esc(head) + CL + "div>" + svg + '<div style="color:#64748b">m from building ±0,00 · FFL ' + esc(fmt(+e.OKFF, false)) + CL + "div>" + CL + "div>";
  }

  function loop() {
    try {
      hudToggle();
      tick++;
      var u = U(), s = selSegs().join(",");
      var sig = (on() ? 1 : 0) + "|" + (typeof G !== "undefined" ? G : "") + "|" + (typeof Ft !== "undefined" ? Ft : "") + "|" + s + "|" + (window.__kcXiRev || 0) + "|" + (u && u.elev ? Object.keys(u.segs).length : 0) + "|" + camSig() + "|" + innerWidth + "x" + innerHeight;
      if (sig !== lastSig || tick % 60 === 0) { lastSig = sig; render(); }
    } catch (e) { /* app not ready */ }
    requestAnimationFrame(loop);
  }
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(loop);
})();
