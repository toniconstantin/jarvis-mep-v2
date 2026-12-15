/* P26: terminal product pick + symmetric room layout, and the room-branch
   component chain (VAV/CAV controller + silencer) on each room's single feed.
   Products come from public/library (core.json); nothing is hard-coded here
   except the order in which controller series are preferred. */
(function () {
  "use strict";
  var CORR = /flur|corridor|gang|korridor|diele|foyer|halle|treppe|stair|aufzug|lift/i;
  var lib = function () { return window.JarvisLib || null; };

  function num(v) { return v == null || v === "" || !isFinite(+v) ? null : +v; }
  function hyp(a, b) { return Math.hypot(a, b); }
  function inPoly(x, y, P) {
    var c = false;
    for (var i = 0, j = P.length - 1; i < P.length; j = i++) {
      var xi = P[i][0], yi = P[i][1], xj = P[j][0], yj = P[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi) c = !c;
    }
    return c;
  }
  function isCorr(r) { return !!r && CORR.test((r.name || "") + " " + (r.use || "") + " " + (r.category || "")); }

  /* ------------------------------------------------------------------ */
  /* Terminals: capacity, family, count                                  */
  /* ------------------------------------------------------------------ */
  // flow one terminal can take: at <= dBmax from published sound points,
  // else published max, else nominal
  function capOf(c, dBmax) {
    var s = (c.sound && c.sound.points) || [], best = null;
    for (var i = 0; i < s.length; i++) {
      var p = s[i], f = num(p.flow_m3h), db = num(p.lwa_db);
      if (f == null || db == null || db > dBmax + 1e-6) continue;
      if (best == null || f > best) best = f;
    }
    if (best != null) return best;
    if (dBmax >= 40) {
      var a = c.airflow || {};
      if (num(a.max_m3h) != null) return +a.max_m3h;
      if (num(a.nominal_m3h) != null) return +a.nominal_m3h;
    }
    return null;
  }
  function fnOf(c) { return ((c.air_terminal && c.air_terminal.air_function) || "").toLowerCase(); }
  function servesSys(c, sys) {
    var f = fnOf(c);
    if (f.indexOf("supply_or_extract") >= 0 || f === "universal") return true;
    return sys === "SUP" ? f === "supply" : f === "extract";
  }
  var famCache = null, famKey = "";
  // series that publish a usable capacity, grouped per system
  function families() {
    var L = lib(); if (!L) return [];
    var all = L.query({ category: "air_terminal" }).rows;
    var key = all.length;
    if (famCache && famKey === key) return famCache;
    var by = {};
    all.forEach(function (c) {
      var cap = capOf(c, 40); if (!(cap > 0)) return;
      var k = c.manufacturer + "|" + c.series;
      var f = by[k] || (by[k] = { key: k, manufacturer: c.manufacturer, series: c.series, type: (c.air_terminal && c.air_terminal.terminal_type) || "", SUP: [], ETA: [] });
      ["SUP", "ETA"].forEach(function (sys) { if (servesSys(c, sys)) f[sys].push(c); });
    });
    var out = [];
    for (var k in by) {
      var f = by[k];
      ["SUP", "ETA"].forEach(function (sys) { f[sys].sort(function (a, b) { return (capOf(a, 40) || 0) - (capOf(b, 40) || 0) || (L.sizeMm(a) || 0) - (L.sizeMm(b) || 0); }); });
      out.push(f);
    }
    // ceiling diffusers first: they suit every room; nozzles/floor/displacement are special
    var rank = function (f) { return /swirl|ceiling/.test(f.type) ? 0 : /grille|valve/.test(f.type) ? 1 : 2; };
    out.sort(function (a, b) { return rank(a) - rank(b) || a.key.localeCompare(b.key); });
    famCache = out; famKey = key;
    return out;
  }
  // smallest model that takes "each" quietly (35 dB), else at 40 dB, else the largest
  function modelFor(list, each) {
    var i;
    for (i = 0; i < list.length; i++) { var c35 = capOf(list[i], 35); if (c35 != null && c35 >= each) return list[i]; }
    for (i = 0; i < list.length; i++) { if ((capOf(list[i], 40) || 0) >= each) return list[i]; }
    return list[list.length - 1];
  }
  function sizeFor(list, q, area, forceN) {
    if (!list.length) return null;
    var maxCap = capOf(list[list.length - 1], 40) || 1;
    var n = forceN > 0 ? forceN : Math.ceil(q / maxCap - 1e-9);
    // coverage: one diffuser covers roughly 80 m2 of ceiling
    if (!(forceN > 0) && area > 0) n = Math.max(n, Math.ceil(area / 80 - 1e-9));
    n = Math.max(1, Math.min(12, n));
    var each = q / n, m = modelFor(list, each);
    return { count: n, each: Math.round(each), comp: m };
  }
  /* Pick one family for the whole room (supply and extract from the same
     series when the library has one), minimum terminal count. need = { SUP: q, ETA: q } */
  function pickRoom(need, area, force) {
    var fams = families(); if (!fams.length) return null;
    var sysList = ["SUP", "ETA"].filter(function (s) { return need[s] > 0; });
    var best = null;
    fams.forEach(function (f) {
      if (!sysList.every(function (s) { return f[s].length; })) return;
      var res = {}, n = 0, loud = 0;
      sysList.forEach(function (s) { var r = sizeFor(f[s], need[s], area, force && force[s]); res[s] = r; n += r.count; if ((capOf(r.comp, 35) || 0) < r.each) loud++; });
      var score = n * 10 + loud * 3 + (/swirl|ceiling/.test(f.type) ? 0 : 5);
      if (!best || score < best.score) best = { score: score, fam: f, res: res, same: true };
    });
    if (best) return best;
    // no single series has both: best family per system
    var res = {};
    sysList.forEach(function (s) {
      var b = null;
      fams.forEach(function (f) { if (!f[s].length) return; var r = sizeFor(f[s], need[s], area, force && force[s]); if (!b || r.count < b.count) b = r; });
      if (b) res[s] = b;
    });
    return { fam: null, res: res, same: false };
  }

  /* ------------------------------------------------------------------ */
  /* Terminals: symmetric layout                                         */
  /* ------------------------------------------------------------------ */
  function bbox(P) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    P.forEach(function (p) { b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  // which side of the room faces a corridor: "x0" | "x1" | "y0" | "y1" | null
  function corridorSide(room, rooms) {
    var P = room.pts || []; if (P.length < 3) return null;
    var b = bbox(P), corr = (rooms || []).filter(function (r) { return r !== room && r.pts && r.pts.length > 2 && isCorr(r); });
    if (!corr.length) return null;
    var sides = {
      y0: function (t) { return [b.x0 + (b.x1 - b.x0) * t, b.y0 - 0.35]; },
      y1: function (t) { return [b.x0 + (b.x1 - b.x0) * t, b.y1 + 0.35]; },
      x0: function (t) { return [b.x0 - 0.35, b.y0 + (b.y1 - b.y0) * t]; },
      x1: function (t) { return [b.x1 + 0.35, b.y0 + (b.y1 - b.y0) * t]; }
    };
    var best = null, bl = 0;
    for (var s in sides) {
      var hit = 0, len = s[0] === "y" ? b.x1 - b.x0 : b.y1 - b.y0;
      for (var k = 1; k < 20; k++) { var p = sides[s](k / 20); if (corr.some(function (r) { return inPoly(p[0], p[1], r.pts); })) hit++; }
      var l = hit / 19 * len;
      if (l > bl + 1e-6) { bl = l; best = s; }
    }
    return bl > 0.6 ? best : null;
  }
  /* Positions for each system of one room. counts = { SUP: n, ETA: n }.
     The room is split into two halves side by side along the corridor wall:
     ZUL in one half, ABL in the other, each a straight column running away
     from the corridor (so each comb is one straight spine with one T-off and
     ZUL never crosses ABL inside the room). mid = storey centre x/y, the ZUL
     half is the one facing it (mirror-symmetric wings). */
  function layout(room, rooms, counts, mid) {
    var P = room.pts || [], cx = room.c ? room.c[0] : 0, cy = room.c ? room.c[1] : 0;
    var out = { SUP: [], ETA: [] };
    var sysList = ["SUP", "ETA"].filter(function (s) { return counts[s] > 0; });
    if (P.length < 3) {
      sysList.forEach(function (s, i) { for (var k = 0; k < counts[s]; k++) out[s].push([cx + (sysList.length > 1 ? (i ? 0.8 : -0.8) : 0), cy + (k - (counts[s] - 1) / 2) * 1.2]); });
      return out;
    }
    var b = bbox(P), side = corridorSide(room, rooms);
    // along = axis parallel to the corridor wall (the halves split it), depth = away from it
    var alongX;
    if (side) alongX = side[0] === "y";
    else alongX = (b.x1 - b.x0) >= (b.y1 - b.y0);
    var A0 = alongX ? b.x0 : b.y0, A1 = alongX ? b.x1 : b.y1, D0 = alongX ? b.y0 : b.x0, D1 = alongX ? b.y1 : b.x1;
    var midA = alongX ? (mid ? mid[0] : (A0 + A1) / 2) : (mid ? mid[1] : (A0 + A1) / 2);
    var rc = (A0 + A1) / 2;
    var zulLow = midA >= rc; // ZUL half faces the storey centre
    function half(sys) {
      if (sysList.length < 2) return [A0, A1];
      var low = sys === "SUP" ? zulLow : !zulLow;
      return low ? [A0, rc] : [rc, A1];
    }
    var minGap = 0.45;
    function inside(x, y) { return inPoly(x, y, P); }
    function pull(x, y) { if (inside(x, y)) return [x, y]; for (var s = 1; s <= 10; s++) { var u = s / 10, x2 = x + (cx - x) * u, y2 = y + (cy - y) * u; if (inside(x2, y2)) return [x2, y2]; } return [cx, cy]; }
    sysList.forEach(function (sys) {
      var n = counts[sys], h = half(sys), wH = h[1] - h[0], D = D1 - D0;
      var cols = (n >= 4 && wH >= 2.6 && D / Math.ceil(n / 2) >= 1.4) ? 2 : 1;
      var rows = Math.ceil(n / cols);
      for (var k = 0; k < n; k++) {
        var ci = cols === 1 ? 0 : k % cols, ri = cols === 1 ? k : Math.floor(k / cols);
        var nInRow = cols === 1 ? 1 : Math.min(cols, n - ri * cols);
        var a = nInRow === 1 ? (h[0] + h[1]) / 2 : h[0] + wH * (ci + 0.5) / cols;
        var d = D0 + D * (ri + 0.5) / rows;
        // keep a little off the walls
        a = Math.min(Math.max(a, A0 + minGap), A1 - minGap);
        d = Math.min(Math.max(d, D0 + minGap), D1 - minGap);
        var p = alongX ? pull(a, d) : pull(d, a);
        out[sys].push([+p[0].toFixed(3), +p[1].toFixed(3)]);
      }
    });
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Component chain on room feed branches                               */
  /* ------------------------------------------------------------------ */
  var RECT_VAV = ["TVJ", "TVT", "TVE-Q", "EN"], ROUND_VAV = ["TVR", "TVE", "RN", "TVZ", "VFC"];
  function conn0(c) { return (c.connections && c.connections[0]) || {}; }
  var vavCache = {}, silCache = {};
  function pickVav(Q, shape, wMm, hMm, dMm) {
    var L = lib(); if (!L) return null;
    var key = [Math.round(Q / 10), shape, wMm, hMm, dMm].join("|");
    if (key in vavCache) return vavCache[key];
    var rows = L.query({ category: "vav_controller" }).rows;
    function fits(c) { var fb = L.flowBox(c); return fb.min != null && fb.max != null && Q >= fb.min && Q <= fb.max; }
    function tryList(order, rect) {
      var best = null, bs = Infinity;
      rows.forEach(function (c) {
        var si = order.indexOf(c.series); if (si < 0 || !fits(c)) return;
        var k = conn0(c), s;
        if (rect) {
          var w = num(k.width_mm) || num((c.dimensions || {}).width_mm), h = num(k.height_mm) || num((c.dimensions || {}).height_mm);
          if (w == null || h == null) return;
          s = Math.abs(w - wMm) / Math.max(wMm, 1) + Math.abs(h - hMm) / Math.max(hMm, 1);
        } else {
          var d = num(k.diameter_mm) || num(k.nominal_size_mm) || L.sizeMm(c);
          if (d == null) return;
          s = Math.abs(d - dMm) / Math.max(dMm, 1);
        }
        // mid-range is the quiet, accurate part of a controller's range
        var fb = L.flowBox(c), pos = (Q - fb.min) / Math.max(1, fb.max - fb.min);
        s += si * 0.08 + Math.abs(pos - 0.5) * 0.3;
        if (s < bs) { bs = s; best = c; }
      });
      return best;
    }
    var rect = shape !== "round";
    var c = tryList(rect ? RECT_VAV : ROUND_VAV, rect) || tryList(rect ? ROUND_VAV : RECT_VAV, !rect);
    vavCache[key] = c;
    return c;
  }
  // nominal diameter of the controller, so the silencer behind it has the same DN
  // (rectangular: equal-friction equivalent diameter)
  function vavDn(c) {
    var k = conn0(c), d = num(k.nominal_size_mm) || num(k.diameter_mm);
    if (d) return Math.round(d / 5) * 5 >= d - 3 ? Math.round(d / 5) * 5 : d;
    var w = num(k.width_mm), h = num(k.height_mm);
    if (w && h) return 1.3 * Math.pow(w * h, 0.625) / Math.pow(w + h, 0.25);
    return lib().sizeMm(c) || 160;
  }
  function pickSilencer(dEq) {
    var L = lib(); if (!L) return null;
    var key = Math.round(dEq);
    if (key in silCache) return silCache[key];
    // DN from the spigot (dimensions.diameter_mm is the casing)
    var dnOf = function (c) { var k = conn0(c); return num(k.nominal_size_mm) || num(k.diameter_mm); };
    var rows = L.query({ category: "duct_silencer" }).rows.filter(function (c) { return dnOf(c) != null; });
    rows.sort(function (a, b) { return dnOf(a) - dnOf(b) || ((a.dimensions || {}).length_mm || 0) - ((b.dimensions || {}).length_mm || 0); });
    // smallest DN >= duct equivalent diameter; short (500 mm) up to DN 200, 1000 mm above
    var want = dEq <= 200 ? 500 : 1000, best = null;
    for (var i = 0; i < rows.length; i++) {
      var dn = dnOf(rows[i]);
      if (dn + 3 < dEq) continue;
      var cand = rows.filter(function (c) { return dnOf(c) === dn; });
      best = cand.filter(function (c) { return (c.dimensions || {}).length_mm === want; })[0] || cand[0];
      break;
    }
    if (!best && rows.length) best = rows[rows.length - 1];
    silCache[key] = best;
    return best;
  }
  function brief(c) {
    if (!c) return null;
    var d = c.dimensions || {};
    return { productId: c.id, manufacturer: c.manufacturer, series: c.series, model: c.model, nominal_size: c.nominal_size || null, lenM: (num(d.length_mm) || 400) / 1000 };
  }
  function roomOfNode(n, rooms, byId) {
    if (!n) return null;
    if (n.roomId != null && byId[String(n.roomId)]) return byId[String(n.roomId)];
    var no = n.roomNo != null ? String(n.roomNo) : "";
    for (var i = 0; i < rooms.length; i++) { var r = rooms[i]; if (r && (String(r.no) === no || String(r.id) === no)) return r; }
    return null;
  }
  function crossT(A, B, P) {
    // first parameter t along A->B where the segment meets the polygon boundary
    var best = null;
    for (var i = 0; i < P.length; i++) {
      var c = P[i], d = P[(i + 1) % P.length];
      var rX = B.x - A.x, rY = B.y - A.y, sX = d[0] - c[0], sY = d[1] - c[1], den = rX * sY - rY * sX;
      if (Math.abs(den) < 1e-12) continue;
      var t = ((c[0] - A.x) * sY - (c[1] - A.y) * sX) / den, u = ((c[0] - A.x) * rY - (c[1] - A.y) * rX) / den;
      if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && (best == null || t < best)) best = t;
    }
    return best;
  }
  function off() { try { return (window.ce && ce.inlineOff) || {}; } catch (e) { return {}; } }

  /* Called on every network calculation (live storey and Route storey card
     trials alike), so card Δp and Accept Δp include the same components. */
  function apply(model, rooms, net) {
    if (!net || !net.paths || !model || !model.nodes) return net;
    var L = lib(); if (!L) return net;
    rooms = rooms || [];
    var byId = {}; rooms.forEach(function (r) { if (r && r.id != null) byId[String(r.id)] = r; });
    var nodes = model.nodes, segs = net.segs || {}, adj = net.adj || {};
    var feeds = {}, offs = off();
    net.paths.forEach(function (p) {
      var T = nodes[p.terminal]; if (!T || !p.segs || !p.segs.length) return;
      var room = roomOfNode(T, rooms, byId); if (!room || !room.pts || room.pts.length < 3 || isCorr(room)) return;
      for (var i = 0; i < p.segs.length; i++) {
        var sg = segs[p.segs[i]]; if (!sg) return;
        var up = nodes[sg.up]; if (!up) return;
        if (!inPoly(up.x, up.y, room.pts)) {
          var f = feeds[p.segs[i]] || (feeds[p.segs[i]] = { seg: p.segs[i], idx: i, room: room, sys: T.sys, paths: [] });
          f.paths.push(p);
          return;
        }
        if (up.kind === "source" || up.kind === "riser") return;
      }
    });
    var parts = [];
    for (var fid in feeds) {
      var F = feeds[fid], sg = segs[fid], Q = sg.Q || 0;
      if (!(Q > 0)) continue;
      var rkey = (F.room.no || F.room.id) + "|" + F.sys;
      if (offs[rkey]) continue;
      var shape = sg.shape === "round" ? "round" : "rect";
      var wMm = Math.round((sg.w || 0.2) * 1000), hMm = Math.round((sg.h || sg.w || 0.2) * 1000), dMm = shape === "round" ? wMm : Math.round((sg.Dh || 0.2) * 1000);
      var vav = pickVav(Q, shape, wMm, hMm, dMm), sil = pickSilencer(vav ? vavDn(vav) : dMm);
      var vb = brief(vav), sb = brief(sil);
      var dpV = vav ? ((L.dpAt(vav, Q) || {}).pa || 0) : 0;
      var dpS = 0; // CA: published Δp equals a straight duct of the same length (already in the duct run)
      F.paths.forEach(function (p) { p.dpChain = dpV + dpS; p.dp = (p.dp || 0) + dpV + dpS; });
      // geometry: branch from the trunk tee, through the wall, to the comb's first split
      var pathSegs = F.paths[0].segs, i0 = F.idx;
      var down = [], cur = sg.down, k = i0 - 1;
      // downstream polyline (inside the room)
      var nA = nodes[sg.up], nB = nodes[sg.down];
      var tc = crossT(nA, nB, F.room.pts); if (tc == null) tc = 0.5;
      var C = { x: nA.x + (nB.x - nA.x) * tc, y: nA.y + (nB.y - nA.y) * tc };
      var inPts = [C, { x: nB.x, y: nB.y }];
      while (k >= 0) {
        var nd = nodes[cur];
        if (!nd || nd.kind === "terminal" || (adj[cur] || []).length !== 2) break;
        var s2 = segs[pathSegs[k]]; if (!s2) break;
        cur = s2.down; var n2 = nodes[cur]; if (!n2) break;
        inPts.push({ x: n2.x, y: n2.y }); k--;
      }
      // upstream polyline (towards the trunk tee), reversed so it starts at the wall
      var upPts = [C, { x: nA.x, y: nA.y }], uc = sg.up, j = i0 + 1;
      while (j < pathSegs.length) {
        var nu = nodes[uc];
        if (!nu || nu.kind === "riser" || nu.kind === "source" || (adj[uc] || []).length !== 2) break;
        var s3 = segs[pathSegs[j]]; if (!s3) break;
        uc = s3.up; var n3 = nodes[uc]; if (!n3) break;
        upPts.push({ x: n3.x, y: n3.y }); j++;
      }
      var lenOf = function (pts) { var l = 0; for (var q = 1; q < pts.length; q++) l += hyp(pts[q].x - pts[q - 1].x, pts[q].y - pts[q - 1].y); return l; };
      var Lin = lenOf(inPts), Lup = lenOf(upPts);
      var lenV = vb ? Math.min(0.6, vb.lenM) : 0.4, lenS = sb ? Math.min(1.0, sb.lenM) : 0.5, gap = 0.12, need = lenV + gap + lenS;
      // full branch as one polyline from the trunk tee to the comb split
      var poly = upPts.slice().reverse().concat(inPts.slice(1)), wallAt = Lup, start, scale = 1;
      var margin = 0.22;
      if (Lin >= need + margin + 0.15) start = wallAt + margin;                 // inside the room, right behind the wall
      else if (Lup >= need + margin + 0.15) start = wallAt - margin - need;     // corridor side, ending before the wall
      else { var avail = Math.max(0.3, Lin + Lup - 0.35); scale = Math.max(0.35, Math.min(1, avail / need)); start = Math.max(0.12, (Lin + Lup - need * scale) / 2); }
      var at = function (s) {
        var acc = 0;
        for (var q = 1; q < poly.length; q++) {
          var a = poly[q - 1], b = poly[q], l = hyp(b.x - a.x, b.y - a.y);
          if (acc + l >= s || q === poly.length - 1) { var t = l > 0 ? Math.min(1, Math.max(0, (s - acc) / l)) : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ang: Math.atan2(b.y - a.y, b.x - a.x) }; }
          acc += l;
        }
        return { x: poly[0].x, y: poly[0].y, ang: 0 };
      };
      var pv = at(start + lenV * scale / 2), ps = at(start + (lenV + gap) * scale + lenS * scale / 2);
      var common = { sys: F.sys, seg: fid, roomNo: F.room.no, roomId: F.room.id, roomName: F.room.name || "", Q: Math.round(Q), wM: sg.w || 0.2, hM: sg.h || 0.2, shape: shape };
      if (vb) parts.push(Object.assign({ id: "vav:" + fid, kind: "vav", label: "VAV", dp: +dpV.toFixed(1), x: +pv.x.toFixed(3), y: +pv.y.toFixed(3), ang: pv.ang, len: lenV * scale }, common, vb));
      if (sb) parts.push(Object.assign({ id: "sd:" + fid, kind: "silencer", label: "SD", dp: dpS, x: +ps.x.toFixed(3), y: +ps.y.toFixed(3), ang: ps.ang, len: lenS * scale, dOuter: ((sil.dimensions || {}).diameter_mm || dMm + 100) / 1000 }, common, sb));
    }
    // critical path per system after the components
    (net.systems || []).forEach(function (sy) {
      var best = null;
      net.paths.forEach(function (p) { if (p.source === sy.source && (!best || p.dp > best.dp)) best = p; });
      if (best) sy.crit = best;
    });
    net.chain = parts;
    return net;
  }

  /* ------------------------------------------------------------------ */
  /* Drawing, selection, inspector, CSV, save                            */
  /* ------------------------------------------------------------------ */
  function partsOf(st) { try { return (Us[st] && Us[st].chain) || []; } catch (e) { return []; } }
  function getPart(id) {
    try { for (var st in Us) { var l = (Us[st] && Us[st].chain) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return Object.assign({ st: st }, l[i]); } } catch (e) {}
    return null;
  }
  var COL = { vav: 0x6a3fb5, silencer: 0xb8955a };
  function draw(group, z) {
    if (typeof G === "undefined" || typeof Je === "undefined") return;
    var list = partsOf(G);
    for (var i = 0; i < list.length; i++) {
      var p = list[i], sel = typeof ve !== "undefined" && ve && ve.type === "chain" && ve.id === p.id;
      var w = Math.max(0.16, p.wM), h = Math.max(0.12, p.hM);
      var W = p.kind === "silencer" ? Math.max(w + 0.1, Math.min(w + 0.2, (p.dOuter || w) + 0.04)) : w + 0.08;
      var o = new Je(ts(Math.max(0.12, p.len), h + 0.14, W), jt(sel ? 0xffa500 : COL[p.kind]));
      o.position.copy(Oe(p.x, p.y, z)); o.rotation.y = p.ang; o.userData = { kind: "chain", id: p.id }; group.add(o);
      if (p.kind === "vav") {
        // damper blade: one white diagonal
        var bl = new Je(ts(Math.hypot(p.len, W) * 0.82, h + 0.16, 0.035), jt(0xffffff));
        bl.position.copy(o.position); bl.rotation.y = p.ang + Math.atan2(W, p.len); group.add(bl);
      } else {
        // silencer: two lining stripes
        [-1, 1].forEach(function (sg) {
          var st = new Je(ts(Math.max(0.08, p.len - 0.08), h + 0.16, 0.03), jt(0x6b5532));
          var dx = -Math.sin(p.ang) * sg * W * 0.3, dy = Math.cos(p.ang) * sg * W * 0.3;
          st.position.copy(Oe(p.x + dx, p.y + dy, z)); st.rotation.y = p.ang; group.add(st);
        });
      }
      if ((typeof ds !== "undefined" && ds) || sel) {
        var lb = Zn('<span class="bsklab' + (sel ? " labsel" : "") + '" style="background:' + (p.kind === "vav" ? "#6a3fb5" : "#8a6d3b") + '">' + (p.kind === "vav" ? p.series : "SD") + '</span>');
        lb.position.copy(Oe(p.x, p.y, z + 0.42)); group.add(lb);
      }
    }
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function props(el) {
    var p = getPart(ve && ve.id); if (!p) return false;
    var L = lib(), c = L && L.get(p.productId), fb = c ? L.flowBox(c) : {};
    var title = p.kind === "vav" ? "VAV/CAV controller" : "Silencer";
    var d = (c && c.dimensions) || {};
    var dims = [d.length_mm && "L " + d.length_mm, d.width_mm && "W " + d.width_mm, d.height_mm && "H " + d.height_mm, d.diameter_mm && "Ø " + d.diameter_mm].filter(Boolean).join(" · ");
    el.style.display = "block";
    el.innerHTML = '<div class="ptitle">' + title + "</div>" +
      '<div class="hudgrid"><span>Product</span><b>' + esc(p.manufacturer + " " + p.model) + "</b>" +
      "<span>Room</span><b>" + esc(p.st + " · " + p.roomNo + (p.roomName ? " " + p.roomName : "")) + " · " + (p.sys === "SUP" ? "supply" : "extract") + "</b>" +
      "<span>Flow</span><b>" + p.Q + " m³/h" + (fb.min != null ? " (range " + fb.min + "–" + fb.max + ")" : "") + "</b>" +
      "<span>Δp</span><b>" + (p.kind === "vav" ? p.dp.toFixed(1) + " Pa (Δpst,min)" : "as straight duct") + "</b>" +
      "<span>Size</span><b>" + esc(p.nominal_size || "") + (dims ? " · " + dims + " mm" : "") + "</b></div>" +
      '<div class="muted small">One per room branch, after the wall: BSK → VAV → silencer → comb. Picked from the library by branch flow and duct size.</div>' +
      '<div class="pbtns"><button id="chain-off">No ' + (p.kind === "vav" ? "VAV/silencer" : "silencer/VAV") + " on this branch</button></div>";
    var b = el.querySelector("#chain-off");
    b && (b.onclick = function () {
      var k = p.roomNo + "|" + p.sys;
      Ne(function () { ce.inlineOff = Object.assign({}, ce.inlineOff || {}); ce.inlineOff[k] = 1; });
      ve = null; try { Be(); } catch (e) {}
    });
    return true;
  }
  function csv() {
    var rows = [["storey", "component", "system", "room", "product_id", "manufacturer", "model", "nominal_size", "flow_m3h", "dp_Pa", "segment"].join(";")];
    var order = typeof ke !== "undefined" ? ke : Object.keys(Us || {});
    order.forEach(function (st) {
      partsOf(st).forEach(function (p) { rows.push([st, p.kind === "vav" ? "VAV/CAV" : "silencer", p.sys, p.roomNo, p.productId, p.manufacturer, p.model, p.nominal_size || "", p.Q, p.dp, p.seg].join(";")); });
      try {
        var nodes = ce.storeys[st].nodes;
        for (var id in nodes) { var n = nodes[id]; if (n.kind !== "terminal" || !n.productId) continue; var s = n.productSnap || {}; var tf = Us[st] && Us[st].termFlow && Us[st].termFlow[id]; rows.push([st, "air terminal", n.sys, n.roomNo, n.productId, s.manufacturer || "", s.model || "", s.nominal_size || "", Math.round(n.flowOverride > 0 ? n.flowOverride : (tf && tf.Q) || 0), "", id].join(";")); }
      } catch (e) {}
    });
    return rows.length > 1 ? rows.join("\n") : "";
  }
  /* The saved list (project.inlineComponents) is DERIVED, never authored: every
     calculation rebuilds the chain from the current ducts, and the project file
     only carries a snapshot of it. A snapshot is valid only while every entry's
     duct still exists on its storey, so entries whose duct id is gone (Route
     storey / Accept, a reroute, a deleted duct) are dropped instead of saved. */
  function liveSeg(p) { try { var b = ce.storeys[p.st]; return !!(b && b.segs && b.segs[p.seg]); } catch (e) { return false; } }
  function all() {
    var out = [];
    try { for (var st in Us) partsOf(st).forEach(function (p) { out.push({ st: st, id: p.id, kind: p.kind, sys: p.sys, room: p.roomNo, seg: p.seg, productId: p.productId, manufacturer: p.manufacturer, model: p.model, nominal_size: p.nominal_size, Q: p.Q, dp: p.dp, x: p.x, y: p.y }); }); } catch (e) {}
    return out.filter(liveSeg);
  }

  function hook() {
    // The model held in memory never carries a stored chain: a list read from a
    // file (or an undo snapshot) points at the duct ids of the moment it was saved
    // and would go stale at the next reroute. The chain comes from the network.
    if (typeof pv === "function" && !pv._chainFree) {
      var opv = pv;
      pv = function () { var m = opv.apply(this, arguments); try { if (m && typeof m === "object") delete m.inlineComponents; } catch (e) {} return m; };
      pv._chainFree = 1; pv._lib = opv._lib;
    }
    if (typeof Ml === "function" && !Ml._chain) {
      var orig = Ml;
      Ml = function (t, e) { var net = orig(t, e); try { apply(t, e, net); } catch (err) { console.warn("chain", err); } return net; };
      Ml._chain = 1; Ml._lib = orig._lib;
    }
    if (typeof qw === "function" && !qw._chain) {
      var oq = qw;
      qw = function () { var s = oq(); var c = csv(); return c ? s + "\n\n" + c : s; };
      qw._chain = 1;
    }
    if (typeof projBlob === "function" && !projBlob._chain) {
      var ob = projBlob;
      projBlob = function () { var o = ob(); try { o.inlineComponents = all(); } catch (e) {} return o; };
      projBlob._chain = 1; projBlob._lib = ob._lib;
    }
    // Ctrl+S / Save serialises through Vw(); an older file without the list rebuilds on open
    if (typeof Vw === "function" && !Vw._chain) {
      var ov = Vw;
      Vw = function () { var o = ov.apply(this, arguments); try { if (o && typeof o === "object") o.inlineComponents = all(); } catch (e) {} return o; };
      Vw._chain = 1;
    }
    if (typeof xI === "function" && !xI._chain) {
      var ox = xI;
      xI = function () {
        var list = []; try { list = (ox() || []).slice(); } catch (e) {}
        try {
          var p = partsOf(G); if (p.length) {
            var v = p.filter(function (x) { return x.kind === "vav"; }).length, s = p.length - v;
            list.push({ lvl: "info", msg: v + " VAV/CAV controller(s) and " + s + " silencer(s) on room branches on " + G + " (one per room feed, from the library).", items: p.map(function (x) { return { text: (x.kind === "vav" ? "VAV " : "SD ") + x.model + " · " + x.roomNo + " · " + x.Q + " m³/h", x: x.x, y: x.y, st: G }; }) });
          }
        } catch (e) {}
        return list;
      };
      xI._chain = 1;
    }
    // recalculate so the open project picks up the components
    try { if (typeof Be === "function") Be(); } catch (e) {}
  }

  function productFor(fam, sys, each) {
    var f = families().filter(function (x) { return x.key === fam; })[0];
    return f && f[sys] && f[sys].length ? modelFor(f[sys], each) : null;
  }
  window.JarvisChain = { productFor: productFor, pickRoom: pickRoom, layout: layout, families: families, capOf: capOf, apply: apply, draw: draw, props: props, get: getPart, parts: partsOf, all: all, csv: csv, isCorr: isCorr };
  window.__chainDraw = draw;
  window.__chainProps = props;
  window.__chainGet = getPart;
  var go = function () { try { hook(); } catch (e) { console.warn("chain hook", e); } };
  if (window.JarvisLib && JarvisLib.ready) JarvisLib.ready.then(function () { setTimeout(go, 0); });
  else window.addEventListener("load", go);
})();
