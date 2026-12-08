/* Fire compartments: room groups in the project, walls derived from them.
   The imported building is not edited. Nothing here is written until Accept
   or an explicit edit. */
(function () {
  if (!window.__BUILDING) return;
  var COLORS = ["#e5484d", "#2f7de1", "#d4a017", "#7b3fe4", "#2fb36b", "#e0592a", "#1aa5a5", "#c2185b", "#6d4c41", "#16a085"];
  var KINDS = { flur: ["Flurwand", 30], schacht: ["Schacht", 90], treppenraum: ["Treppenraum", 90], brandwand: ["Brandwand", 90] };
  var segCache = { key: "", list: [] };
  var stroke = null;
  var show = true;

  function css() {
    if (document.getElementById("fc-css")) return;
    var s = document.createElement("style");
    s.id = "fc-css";
    s.textContent = "#fcomp{position:fixed;top:64px;left:50%;transform:translateX(-50%);width:min(420px,calc(100vw - 24px));max-height:calc(100vh - 150px);z-index:36;display:none;flex-direction:column;background:rgba(255,255,255,.97);border-radius:14px;box-shadow:0 8px 28px rgba(20,40,70,.2);font:13px/1.35 system-ui,sans-serif;color:#1b2430}"
      + "#fcomp.on{display:flex}"
      + "#fcomp .fch{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #edf0f4;font-weight:800}"
      + "#fcomp .fch .sp{flex:1}"
      + "#fcomp .fcb{overflow:auto;padding:8px 12px 12px}"
      + "#fcomp .fcr{display:flex;align-items:center;gap:6px;margin:4px 0}"
      + "#fcomp .fcr i{width:12px;height:12px;border-radius:3px;flex:none}"
      + "#fcomp input[type=text],#fcomp select,#fcomp input[type=number]{font:inherit;padding:3px 6px;border:1px solid #cfd6df;border-radius:7px}"
      + "#fcomp .fcr input[type=text]{flex:1;min-width:0;font-weight:700}"
      + "#fcomp .note{color:#5b6673;font-size:12px;margin:4px 0}"
      + "#fcomp .btns{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}"
      + "#rooms td.fcc, #rooms th.fcc{min-width:108px}"
      + "#rooms select.fcc{font:inherit;font-size:11px;max-width:140px}"
      + "#fcov{position:fixed;inset:0;pointer-events:none;z-index:4}"
      + "#fc-ask{position:fixed;inset:0;z-index:80;background:rgba(15,27,43,.35);display:flex;align-items:center;justify-content:center}"
      + "#fc-ask .card{width:min(380px,calc(100% - 32px));background:#fff;border-radius:14px;padding:14px 16px;box-shadow:0 16px 40px rgba(20,40,70,.28)}"
      + "#fc-ask p{margin:6px 0;color:#5b6673}"
      + "#fc-ask .row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}"
      + "#fc-ask button{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid #cfd6df;background:#fff;cursor:pointer}"
      + "#fc-ask button.go{background:#2f7de1;border-color:#2f7de1;color:#fff}";
    document.head.appendChild(s);
  }

  function roomsOf(st) {
    var rec = $e[st];
    if (!rec) return [];
    try { if (!rec.data && typeof Nn === "function") Nn(rec); } catch (e) {}
    return (rec.data && rec.data.rooms) || [];
  }
  function doorsOf(st) {
    var rec = $e[st];
    if (!rec || !rec.data) return [];
    return rec.data.doors || (rec.data.block && rec.data.block.doors) || [];
  }
  function storeys() {
    try { if (typeof ke !== "undefined" && ke && ke.length) return ke.slice(); } catch (e) {}
    var ids = [];
    for (var id in ($e || {})) ids.push(id);
    return ids;
  }
  function byKey(key) {
    var i = String(key).indexOf("|");
    if (i < 0) return null;
    var st = key.slice(0, i), no = key.slice(i + 1), rooms = roomsOf(st);
    for (var k = 0; k < rooms.length; k++) {
      var r = rooms[k];
      if (String(r.no || r.id) === no) return { st: st, room: r };
    }
    return null;
  }
  function cls(room) {
    var n = String((room && room.name) || "") + " " + String((room && room.no) || "");
    var low = n.toLowerCase();
    if (/schacht|\bshaft\b/.test(low)) return "shaft";
    if (/aufzug|\blift\b|fahrstuhl/.test(low) && !/treppe|treppenraum|treppenhaus|\bstair|\btrh\b/.test(low)) return "shaft";
    if (/treppe|treppenraum|treppenhaus|\bstair|\btrh\b/.test(low)) return "stair";
    if (typeof isStairOrLift === "function" && isStairOrLift(room)) return "stair";
    if (/\bflur\b|\bcorridor\b|\bkorridor\b|\bgang\b|notwendiger?\s*flur|necessary corridor/i.test(n)) return "corridor";
    return "room";
  }
  function list() {
    var p = window.__fcProp;
    if (p) return p.comps || [];
    return (z().compartments || []).map(function (c) {
      return { id: c.id, name: c.name || c.id, rating: c.resistanceMin, color: c.color || "#e5484d", kind: c.kind || "" };
    });
  }
  function recOf(id) {
    if (!id) return null;
    var all = list();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    var c = typeof kcCompById === "function" ? kcCompById(id) : null;
    if (!c) return null;
    return { id: c.id, name: c.name || c.id, rating: c.resistanceMin, color: c.color, kind: c.kind || "" };
  }
  function idOf(st, room) {
    var key = ia(st, room);
    var p = window.__fcProp;
    if (p && Object.prototype.hasOwnProperty.call(p.rooms, key)) return p.rooms[key] || "";
    var ed = (z().roomEdits || {})[key];
    return ed && ed.compartmentId ? String(ed.compartmentId) : "";
  }
  function writeRoom(st, room, id) {
    var key = ia(st, room);
    if (window.__fcProp) {
      if (!id) delete window.__fcProp.rooms[key];
      else window.__fcProp.rooms[key] = id;
      return;
    }
    var c = z();
    c.roomEdits = c.roomEdits || {};
    var h = c.roomEdits[key] || (c.roomEdits[key] = {});
    if (!id) delete h.compartmentId;
    else h.compartmentId = id;
    if (!Object.keys(h).length) delete c.roomEdits[key];
  }
  function tag(min) {
    var n = min == null || !isFinite(+min) ? 30 : Math.round(+min);
    return "T" + n + "/RS";
  }
  function fLabel(min) {
    if (min == null || min === "" || !isFinite(+min)) return "F?";
    return "F" + Math.round(+min);
  }
  function hex(c) {
    var s = String(c || "#e5484d").replace("#", "");
    var n = parseInt(s, 16);
    return isFinite(n) ? n : 0xe5484d;
  }
  function nextId(prefix) {
    var n = 1, id;
    do { id = prefix + n; n++; } while (recOf(id) || (z().compartments || []).some(function (c) { return c.id === id; }));
    return id;
  }
  function overlap(ea, eb) {
    var ax = ea.q[0] - ea.p[0], ay = ea.q[1] - ea.p[1];
    var L = Math.hypot(ax, ay);
    if (L < 0.2) return null;
    var ux = ax / L, uy = ay / L;
    var vx = eb.q[0] - eb.p[0], vy = eb.q[1] - eb.p[1];
    var Lb = Math.hypot(vx, vy);
    if (Lb < 0.2) return null;
    if (Math.abs(ux * vy / Lb - uy * vx / Lb) > 0.25) return null;
    var dist = Math.abs((eb.p[0] - ea.p[0]) * uy - (eb.p[1] - ea.p[1]) * ux);
    if (dist > 0.55 || dist < 0.02) return null;
    function proj(p) { return (p[0] - ea.p[0]) * ux + (p[1] - ea.p[1]) * uy; }
    var t0 = proj(eb.p), t1 = proj(eb.q);
    var lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(L, Math.max(t0, t1));
    if (hi - lo < 0.35) return null;
    var ox = eb.p[0] - (ea.p[0] + ux * proj(eb.p)), oy = eb.p[1] - (ea.p[1] + uy * proj(eb.p));
    return { a: [+(ea.p[0] + ux * lo + ox * 0.5).toFixed(3), +(ea.p[1] + uy * lo + oy * 0.5).toFixed(3)], b: [+(ea.p[0] + ux * hi + ox * 0.5).toFixed(3), +(ea.p[1] + uy * hi + oy * 0.5).toFixed(3)] };
  }
  function adjacency(st, rooms) {
    rooms = rooms || roomsOf(st);
    var edges = [];
    rooms.forEach(function (r) {
      var pts = r.pts || [];
      for (var i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length];
        if (Math.hypot((b[0] - a[0]), (b[1] - a[1])) >= 0.2) edges.push({ room: r, p: a, q: b });
      }
    });
    var out = [], seen = {};
    for (var i = 0; i < edges.length; i++) {
      for (var j = i + 1; j < edges.length; j++) {
        if (edges[i].room === edges[j].room) continue;
        var ov = overlap(edges[i], edges[j]);
        if (!ov) continue;
        var ra = edges[i].room, rb = edges[j].room;
        var sig = st + "|" + [ra.id, rb.id].sort().join("|") + "|" + ov.a[0].toFixed(1) + "," + ov.a[1].toFixed(1);
        if (seen[sig]) continue;
        seen[sig] = 1;
        out.push({ st: st, a: ov.a, b: ov.b, roomA: ra, roomB: rb, noA: String(ra.no || ra.id), noB: String(rb.no || rb.id) });
      }
    }
    return out;
  }
  function ratedSegments() {
    var p = window.__fcProp;
    var shKey = (z().shafts || []).map(function (s) { return (s && s.id) + ":" + ((p && p.shafts && p.shafts[s.id]) || (s && s.compartmentId) || ""); }).join(",");
    var key = (window.__kcXiRev || 0) + "|" + (p ? p.comps.length + ":" + Object.keys(p.rooms).length + ":" + (p.walls || []).length : "0") + "|" + ((z().fireWalls || []).length) + "|" + shKey;
    if (segCache.key === key) return segCache.list;
    var listS = [];
    storeys().forEach(function (st) {
      adjacency(st).forEach(function (seg) {
        var ida = idOf(st, seg.roomA), idb = idOf(st, seg.roomB);
        if (!ida || !idb || ida === idb) return;
        var ca = recOf(ida), cb = recOf(idb);
        var ra = ca && ca.rating != null && isFinite(+ca.rating) ? +ca.rating : null;
        var rb = cb && cb.rating != null && isFinite(+cb.rating) ? +cb.rating : null;
        var kind = "boundary";
        if ((ca && ca.kind) === "stair" || (cb && cb.kind) === "stair") kind = "treppenraum";
        else if ((ca && ca.kind) === "shaft" || (cb && cb.kind) === "shaft") kind = "schacht";
        listS.push({ st: st, a: seg.a, b: seg.b, idA: ida, idB: idb, noA: seg.noA, noB: seg.noB, rating: ra == null || rb == null ? null : Math.max(ra, rb), kind: kind, needs: ra == null || rb == null });
      });
    });
    (z().shafts || []).forEach(function (sh) {
      if (!sh || sh.status === "ignored" || !sh.outline || sh.outline.length < 3) return;
      var cid = (p && p.shafts && p.shafts[sh.id]) || sh.compartmentId || "";
      if (!cid) return;
      var rec = recOf(cid);
      var rating = rec && rec.rating != null && isFinite(+rec.rating) ? +rec.rating : 90;
      var sts = sh.storeys && sh.storeys.length ? sh.storeys : storeys();
      sts.forEach(function (st) {
        var o = sh.outline;
        for (var i = 0; i < o.length; i++) {
          var a = o[i], b = o[(i + 1) % o.length];
          if (!a || !b || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.2) continue;
          listS.push({ st: st, a: [+a[0], +a[1]], b: [+b[0], +b[1]], idA: cid, idB: cid, rating: rating, kind: "schacht", needs: false });
        }
      });
    });
    function pushW(w) {
      if (!w || !w.a || !w.b) return;
      listS.push({ st: w.st, a: w.a, b: w.b, idA: w.kind || "wall", idB: w.kind || "wall", noA: w.noA || "", noB: w.noB || "", rating: +w.rating || 30, kind: w.kind || "flur", needs: false, manual: true });
    }
    (z().fireWalls || []).forEach(pushW);
    if (p) (p.walls || []).forEach(pushW);
    segCache = { key: key, list: listS };
    return listS;
  }
  function slabOn() { return z().fireSlabRated !== false; }
  function slabMin() {
    var v = z().fireSlabMin;
    return v != null && isFinite(+v) && +v > 0 ? +v : 90;
  }
  function segHit(a, b, c, d) {
    var rx = b.x - a.x, ry = b.y - a.y, sx = d[0] - c[0], sy = d[1] - c[1];
    var den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-8) return null;
    var qx = c[0] - a.x, qy = c[1] - a.y;
    var t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
    if (t < 0.02 || t > 0.98 || u < -0.05 || u > 1.05) return null;
    return { t: t, x: a.x + rx * t, y: a.y + ry * t };
  }
  function near(x, y, seg, tol) {
    var ax = seg.a[0], ay = seg.a[1], bx = seg.b[0], by = seg.b[1];
    var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    if (L2 < 1e-6) return Math.hypot(x - ax, y - ay) <= tol;
    var u = ((x - ax) * dx + (y - ay) * dy) / L2;
    if (u < -0.05 || u > 1.05) return false;
    var px = ax + dx * Math.max(0, Math.min(1, u)), py = ay + dy * Math.max(0, Math.min(1, u));
    return Math.hypot(x - px, y - py) <= tol;
  }
  function mergeCrossings(list) {
    if (slabOn()) {
      list.forEach(function (c) {
        if (c.kind === "slab" && c.pair && c.pair.status === "ok") {
          var m = Math.max(c.pair.min || 0, slabMin());
          c.pair = { status: "ok", min: m };
        }
      });
    }
    var extra = [];
    var seen = {};
    function add(row) { kcPushCross(extra, seen, row); }
    var segs = ratedSegments().filter(function (s) { return !window.__fcProp || s.manual || s.kind === "boundary"; });
    if (window.__fcProp) segs = [];
    storeys().forEach(function (st) {
      var walls = ratedSegments().filter(function (s) { return s.st === st; });
      if (window.__fcProp) return;
      var bag = ce.storeys[st];
      if (!bag) return;
      function consider(geom, segId, trunk) {
        walls.forEach(function (w) {
          var hit = segHit(geom.a, geom.b, w.a, w.b);
          if (!hit) return;
          add({
            kind: "wall", st: st, seg: segId || null, trunk: trunk || null, x: hit.x, y: hit.y, t: hit.t,
            idA: w.idA, idB: w.idB, missingSide: false,
            pair: w.needs ? { status: "NEEDS_VALUE", min: null } : { status: "ok", min: w.rating },
            label: st + " " + (w.manual ? (KINDS[w.kind] ? KINDS[w.kind][0] : w.kind) : (w.idA + " / " + w.idB)) + " " + fLabel(w.rating)
          });
        });
      }
      if (bag.segs && bag.nodes) {
        for (var sid in bag.segs) {
          var g = kcSegGeom(st, sid);
          if (g) consider(g, sid, null);
        }
      }
      (z().trunks || []).forEach(function (tr) {
        if (!tr || tr.storey !== st || !tr.pts || tr.pts.length < 2 || tr.status === "ignored") return;
        for (var i = 0; i < tr.pts.length - 1; i++) {
          var a = tr.pts[i], b = tr.pts[i + 1];
          consider({ a: { x: +a[0], y: +a[1] }, b: { x: +b[0], y: +b[1] } }, null, tr.id);
        }
      });
    });
    if (!window.__fcProp && slabOn()) {
      var risers = ce.risers || {};
      Object.keys(risers).forEach(function (rid) {
        var riser = risers[rid];
        if (!riser) return;
        var order = (riser.storeys || []).filter(function (st) { return kcInScope(st) && typeof ke !== "undefined" && ke.indexOf(st) >= 0; });
        order.sort(function (a, b) { return ke.indexOf(a) - ke.indexOf(b); });
        for (var i = 0; i < order.length - 1; i++) {
          var s0 = order[i], s1 = order[i + 1];
          if (list.some(function (c) { return c.kind === "slab" && c.riser === rid && c.st === s0 && c.st2 === s1; })) continue;
          var p0 = kcRiserXY(rid, s0);
          var c0 = kcCompAt(s0, p0.x, p0.y), c1 = kcCompAt(s1, p0.x, p0.y);
          var pair = { status: "ok", min: slabMin() };
          if (c0.id && c1.id && c0.id !== c1.id) {
            var pr = kcPairRes(c0.id, c1.id);
            if (pr.status === "ok") pair = { status: "ok", min: Math.max(slabMin(), pr.min || 0) };
            else pair = pr;
          }
          var place = kcRiserSeg(rid, s0) || kcRiserSeg(rid, s1);
          add({
            kind: "slab", st: s0, st2: s1, seg: place ? place.seg : null, t: place ? place.t : null, riser: rid,
            x: p0.x, y: p0.y, idA: c0.id || "slab", idB: c1.id || "slab", missingSide: false, pair: pair,
            label: s0 + "–" + s1 + " slab " + (pair.status === "ok" ? fLabel(pair.min) : pair.status)
          });
        }
      });
    }
    var drop = {};
    list.forEach(function (c, i) {
      if (!c || !c.missingSide) return;
      extra.forEach(function (e) {
        if (e.st === c.st && ((e.seg && e.seg === c.seg) || (e.trunk && e.trunk === c.trunk)) && Math.hypot((e.x || 0) - (c.x || 0), (e.y || 0) - (c.y || 0)) < 2) drop[i] = 1;
      });
    });
    var out = [];
    for (var i = 0; i < list.length; i++) if (!drop[i]) out.push(list[i]);
    extra.forEach(function (e) {
      var dup = out.some(function (c) {
        return c.st === e.st && !c.missingSide && Math.hypot((c.x || 0) - (e.x || 0), (c.y || 0) - (e.y || 0)) < 0.8 && ((c.seg && c.seg === e.seg) || (c.trunk && c.trunk === e.trunk) || c.kind === e.kind);
      });
      if (!dup) out.push(e);
    });
    function minOf(id) {
      if (!id) return null;
      var rec = recOf(id);
      if (rec && rec.rating != null && isFinite(+rec.rating)) return +rec.rating;
      try {
        var comp = typeof kcCompById === "function" ? kcCompById(id) : null;
        if (comp && comp.resistanceMin != null && isFinite(+comp.resistanceMin)) return +comp.resistanceMin;
      } catch (err) {}
      return null;
    }
    out.forEach(function (c) {
      if (!c || c.kind === "slab") return;
      var ma = minOf(c.idA), mb = minOf(c.idB), m = null;
      if (ma != null || mb != null) m = Math.max(ma || 0, mb || 0);
      if (!(m > 0) && c.x != null) {
        var hit = ratedSegments().filter(function (s) {
          return s.st === c.st && !s.needs && s.rating > 0 && near(c.x, c.y, s, 0.9);
        })[0];
        if (hit) {
          m = +hit.rating;
          if (!c.idA) c.idA = hit.idA;
          if (!c.idB) c.idB = hit.idB;
        }
      }
      if (!(m > 0)) return;
      if (c.missingSide || !c.pair || c.pair.status !== "ok") {
        c.missingSide = false;
        c.pair = { status: "ok", min: m };
      }
    });
    return out;
  }

  function polyBox(room) {
    var pts = (room && room.pts) || [];
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    if (!pts.length && room && room.c) {
      return { x0: room.c[0] - 0.3, y0: room.c[1] - 0.3, x1: room.c[0] + 0.3, y1: room.c[1] + 0.3 };
    }
    for (var i = 0; i < pts.length; i++) {
      x0 = Math.min(x0, pts[i][0]); y0 = Math.min(y0, pts[i][1]);
      x1 = Math.max(x1, pts[i][0]); y1 = Math.max(y1, pts[i][1]);
    }
    return { x0: x0, y0: y0, x1: x1, y1: y1 };
  }
  function boxOverlap(a, b) {
    var x = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
    var y = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
    return x * y;
  }
  function clusterVertical(items) {
    var groups = [];
    items.forEach(function (it) {
      var hit = null;
      for (var i = 0; i < groups.length; i++) {
        var g = groups[i];
        if (g.some(function (o) { return o.st === it.st; })) continue;
        if (g.some(function (o) { return boxOverlap(o.box, it.box) > 1; })) { hit = g; break; }
      }
      if (hit) hit.push(it);
      else groups.push([it]);
    });
    return groups;
  }
  function storeyCompId(st, exceptId) {
    var comps = list().filter(function (c) { return c && c.id !== exceptId; });
    var named = comps.filter(function (c) {
      return c.kind === "storey" && (c.id === "BA-" + st || c.name === st);
    })[0];
    if (named) return named.id;
    var counts = {};
    roomsOf(st).forEach(function (r) {
      if (!r || !r.c) return;
      var id = idOf(st, r);
      if (!id || id === exceptId) return;
      var rec = recOf(id);
      if (rec && (rec.kind === "stair" || rec.kind === "shaft")) return;
      counts[id] = (counts[id] || 0) + 1;
    });
    var best = "", n = 0;
    Object.keys(counts).forEach(function (id) { if (counts[id] > n) { n = counts[id]; best = id; } });
    return best;
  }
  function propose() {
    if (window.__fcProp && !(window.__fcProp.comps || []).length) window.__fcProp = null;
    if (!list().length) sweepDangling();
    var existing = list().slice();
    var free = 0;
    storeys().forEach(function (st) {
      roomsOf(st).forEach(function (r) { if (r && r.c && !idOf(st, r)) free++; });
    });
    if (existing.length && !free) {
      me("Compartments already exist. Delete them if you want a fresh proposal.");
      open();
      return;
    }
    var filling = existing.length > 0;
    var comps = [], rooms = {}, walls = [], shafts = {}, colorN = 0;
    if (filling) existing.forEach(function (c) {
      comps.push({ id: c.id, name: c.name, rating: c.rating, color: c.color, kind: c.kind || "" });
      colorN++;
    });
    function add(id, name, rating, kind) {
      var n = id, i = 2;
      while (comps.some(function (c) { return c.id === n; })) { n = id + "-" + i; i++; }
      comps.push({ id: n, name: name, rating: rating, color: COLORS[colorN++ % COLORS.length], kind: kind });
      return n;
    }
    var stairs = [], shaftsR = [], plain = {};
    storeys().forEach(function (st) {
      roomsOf(st).filter(function (r) { return r && r.c && !(filling && idOf(st, r)); }).forEach(function (r) {
        var it = { st: st, room: r, box: polyBox(r) };
        var k = cls(r);
        if (k === "stair") stairs.push(it);
        else if (k === "shaft") shaftsR.push(it);
        else (plain[st] || (plain[st] = [])).push(it);
      });
    });
    clusterVertical(stairs).forEach(function (g, i) {
      var id = add(i ? "BA-TR-" + (i + 1) : "BA-TR", i ? "Treppenraum " + (i + 1) : "Treppenraum", 90, "stair");
      g.forEach(function (it) { rooms[ia(it.st, it.room)] = id; });
    });
    clusterVertical(shaftsR).forEach(function (g, i) {
      var id = add(i ? "BA-SH-" + (i + 1) : "BA-SH", i ? "Schacht " + (i + 1) : "Schacht", 90, "shaft");
      g.forEach(function (it) { rooms[ia(it.st, it.room)] = id; });
    });
    (z().shafts || []).forEach(function (sh) {
      if (!sh || sh.status === "ignored") return;
      if (filling && sh.compartmentId) { shafts[sh.id] = sh.compartmentId; return; }
      shafts[sh.id] = add("BA-" + sh.id, sh.name || ("Shaft " + sh.id), 90, "shaft");
    });
    storeys().forEach(function (st) {
      (plain[st] || []).forEach(function (it) {
        var taken = "";
        (z().shafts || []).forEach(function (sh) {
          if (taken || !sh || !shafts[sh.id] || !sh.outline || sh.outline.length < 3) return;
          if (sh.storeys && sh.storeys.length && sh.storeys.indexOf(st) < 0) return;
          if (Sn(it.room.c[0], it.room.c[1], sh.outline)) taken = shafts[sh.id];
        });
        if (taken) rooms[ia(st, it.room)] = taken;
      });
      var left = (plain[st] || []).filter(function (it) { return !rooms[ia(st, it.room)]; });
      if (!left.length) return;
      var have = filling && comps.filter(function (c) { return c.kind === "storey" && (c.id === "BA-" + st || c.name === st); })[0];
      var storeyId = have ? have.id : add("BA-" + st, st, 90, "storey");
      left.forEach(function (it) { rooms[ia(st, it.room)] = storeyId; });
    });
    storeys().forEach(function (st) {
      var rs = roomsOf(st).filter(function (r) { return r && r.c; });
      adjacency(st, rs).forEach(function (seg) {
        var ida = rooms[ia(st, seg.roomA)] || (filling ? idOf(st, seg.roomA) : "");
        var idb = rooms[ia(st, seg.roomB)] || (filling ? idOf(st, seg.roomB) : "");
        if (!ida || ida !== idb) return;
        var ca = cls(seg.roomA), cb = cls(seg.roomB);
        if ((ca === "corridor") === (cb === "corridor")) return;
        var mx = (seg.a[0] + seg.b[0]) / 2, my = (seg.a[1] + seg.b[1]) / 2;
        var dup = (z().fireWalls || []).some(function (w) {
          return w && w.st === st && Math.hypot(((w.a && w.a[0]) || 0) + ((w.b && w.b[0]) || 0) - 2 * mx, ((w.a && w.a[1]) || 0) + ((w.b && w.b[1]) || 0) - 2 * my) < 0.8;
        }) || walls.some(function (w) { return w.st === st && Math.hypot(w.a[0] + w.b[0] - 2 * mx, w.a[1] + w.b[1] - 2 * my) < 0.8; });
        if (dup) return;
        walls.push({ id: "fw-" + st + "-" + walls.length, st: st, a: seg.a, b: seg.b, kind: "flur", rating: 30, noA: seg.noA, noB: seg.noB, source: "proposal" });
      });
    });
    window.__fcProp = { comps: comps, rooms: rooms, walls: walls, shafts: shafts };
    segCache.key = "";
    me(filling ? "Proposal for the rooms left unassigned. Accept writes it. Nothing else changes yet." : "Proposal only — edit the list, then accept. Nothing is written yet.");
    open();
    try { Bn(); } catch (e) {}
    try { Cv(); } catch (e) {}
    overlay();
  }
  function accept() {
    var p = window.__fcProp;
    if (!p) { me("Nothing to accept"); return; }
    if (typeof fe !== "undefined" && fe && fe.kind === "model") { me("Accept or reject the open preview first"); return; }
    Ne(function () {
      p.comps.forEach(function (src) {
        var hit = kcEnsureComp(src.id);
        hit.name = src.name;
        hit.resistanceMin = src.rating == null ? null : Math.round(+src.rating);
        hit.color = src.color;
        hit.kind = src.kind || "";
      });
      var c = z();
      c.roomEdits = c.roomEdits || {};
      Object.keys(p.rooms).forEach(function (k) {
        if (!p.rooms[k]) return;
        var h = c.roomEdits[k] || (c.roomEdits[k] = {});
        h.compartmentId = p.rooms[k];
      });
      (c.shafts || []).forEach(function (s) { if (p.shafts && p.shafts[s.id]) s.compartmentId = p.shafts[s.id]; });
      c.fireWalls = (c.fireWalls || []).concat(p.walls || []);
      window.__fcProp = null;
    });
    segCache.key = "";
    if (!window.__fcProp) me("Compartments saved in the project. The building file is unchanged.");
    render();
    try { Bn(); } catch (e) {}
  }
  function discard() {
    window.__fcProp = null;
    segCache.key = "";
    me("Proposal discarded");
    render();
    try { Bn(); } catch (e) {}
    try { Cv(); } catch (e) {}
    overlay();
  }
  function addComp(name, rating) {
    var id = nextId("BA-");
    var rec = { id: id, name: name || ("Compartment " + id.slice(3)), rating: rating == null ? 90 : rating, color: COLORS[(list().length) % COLORS.length], kind: "room" };
    if (window.__fcProp) { window.__fcProp.comps.push(rec); render(); return rec; }
    Ne(function () {
      var hit = kcEnsureComp(id);
      hit.name = rec.name;
      hit.resistanceMin = rec.rating;
      hit.color = rec.color;
      hit.kind = "room";
    });
    render();
    return rec;
  }
  function setField(id, field, val) {
    if (window.__fcProp) {
      var r = window.__fcProp.comps.filter(function (c) { return c.id === id; })[0];
      if (!r) return;
      if (field === "name") r.name = val;
      else r.rating = val === "" || !isFinite(+val) ? null : Math.round(+val);
      segCache.key = "";
      try { Cv(); } catch (e) {}
      return;
    }
    Ne(function () {
      var hit = kcEnsureComp(id);
      if (field === "name") hit.name = val;
      else hit.resistanceMin = val === "" || !isFinite(+val) ? null : Math.round(+val);
    });
  }
  function roomsOfComp(id) {
    var n = 0;
    storeys().forEach(function (st) {
      roomsOf(st).forEach(function (r) { if (r && idOf(st, r) === id) n++; });
    });
    return n;
  }
  function sweepDangling() {
    if ((list() || []).length) return;
    if (window.__fcProp) return;
    var ed = z().roomEdits || {};
    Object.keys(ed).forEach(function (k) {
      if (!ed[k] || !ed[k].compartmentId) return;
      delete ed[k].compartmentId;
      if (!Object.keys(ed[k]).length) delete ed[k];
    });
    (z().shafts || []).forEach(function (s) { if (s && s.compartmentId) delete s.compartmentId; });
  }
  function applyDel(id, mode) {
    var into = mode && mode.into || "";
    function write(st, r) {
      if (idOf(st, r) !== id) return;
      writeRoom(st, r, into);
    }
    if (window.__fcProp) {
      var p = window.__fcProp;
      storeys().forEach(function (st) { roomsOf(st).forEach(function (r) { if (r) write(st, r); }); });
      p.comps = p.comps.filter(function (c) { return c.id !== id; });
      if (p.shafts) Object.keys(p.shafts).forEach(function (k) { if (p.shafts[k] === id) { if (into) p.shafts[k] = into; else delete p.shafts[k]; } });
      if (!(p.comps || []).length) window.__fcProp = null;
      segCache.key = "";
      me(into ? "Rooms merged into " + into + "." : "Rooms left unassigned. Propose compartments can fill them again.");
      render();
      try { Bn(); } catch (e) {}
      try { Cv(); } catch (e2) {}
      return;
    }
    Ne(function () {
      storeys().forEach(function (st) { roomsOf(st).forEach(function (r) { if (r) write(st, r); }); });
      var c = z();
      c.compartments = (c.compartments || []).filter(function (x) { return x.id !== id; });
      (c.shafts || []).forEach(function (s) {
        if (!s || s.compartmentId !== id) return;
        if (into) s.compartmentId = into;
        else delete s.compartmentId;
      });
    });
    sweepDangling();
    me(into ? "Rooms merged into " + into + "." : "Rooms left unassigned. Propose compartments can fill them again.");
    render();
    try { Bn(); } catch (e) {}
  }
  function askDelete(id) {
    var n = roomsOfComp(id);
    if (!n) { applyDel(id, { leave: true }); return; }
    var old = document.getElementById("fc-ask");
    if (old) old.remove();
    var others = list().filter(function (c) { return c.id !== id; });
    var rec = recOf(id);
    var prefer = "";
    storeys().forEach(function (st) {
      if (prefer) return;
      var hit = others.filter(function (c) { return c.kind === "storey" && (c.id === "BA-" + st || c.name === st); })[0];
      if (hit) prefer = hit.id;
    });
    if (!prefer && others.length) prefer = others[0].id;
    var root = document.createElement("div");
    root.id = "fc-ask";
    root.innerHTML = '<div class="card"><b>Delete ' + oe((rec && rec.name) || id) + '?</b>'
      + '<p>' + n + ' room' + (n === 1 ? '' : 's') + ' ' + (n === 1 ? 'is' : 'are') + ' in this compartment.</p>'
      + (others.length ? '<label class="note">Merge rooms into <select id="fc-ask-into">' + others.map(function (c) {
        return '<option value="' + oe(c.id) + '"' + (c.id === prefer ? ' selected' : '') + '>' + oe(c.name || c.id) + '</option>';
      }).join('') + '</select></label>' : '<p>No other compartment to merge into.</p>')
      + '<div class="row">'
      + (others.length ? '<button type="button" class="go" id="fc-ask-merge">Merge rooms into …</button>' : '')
      + '<button type="button" id="fc-ask-leave">Leave unassigned</button>'
      + '<button type="button" id="fc-ask-no">Cancel</button></div></div>';
    document.body.appendChild(root);
    root.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
    function close() { root.remove(); }
    var merge = root.querySelector("#fc-ask-merge");
    if (merge) merge.onclick = function () {
      var sel = root.querySelector("#fc-ask-into");
      var into = sel ? sel.value : "";
      close();
      if (into) applyDel(id, { into: into });
    };
    root.querySelector("#fc-ask-leave").onclick = function () { close(); applyDel(id, { leave: true }); };
    root.querySelector("#fc-ask-no").onclick = close;
  }
  function delComp(id) { askDelete(id); }
  function arm(id) {
    window.__fcBrush = id;
    var r = recOf(id);
    try { Vt("fcomp"); } catch (e) { At = "fcomp"; }
    me("Painting " + ((r && r.name) || id) + ". Drag across rooms. Esc stops.");
  }
  function mark(kind) {
    window.__fcMark = kind;
    try { Vt("fwall"); } catch (e) { At = "fwall"; }
    me("Click a room edge to mark " + (KINDS[kind] ? KINDS[kind][0] : kind) + ". Esc cancels.");
  }
  function nearestEdge(st, x, y) {
    var best = null, bestD = 0.8;
    roomsOf(st).forEach(function (r) {
      var pts = r.pts || [];
      for (var i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length];
        var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        if (L2 < 0.04) continue;
        var u = ((x - a[0]) * dx + (y - a[1]) * dy) / L2;
        if (u < 0 || u > 1) continue;
        var px = a[0] + dx * u, py = a[1] + dy * u, d = Math.hypot(x - px, y - py);
        if (d < bestD) { bestD = d; best = { a: [+a[0].toFixed(3), +a[1].toFixed(3)], b: [+b[0].toFixed(3), +b[1].toFixed(3)] }; }
      }
    });
    return best;
  }
  function markAt(ev) {
    if (ev.target !== ht.domElement) return;
    var p = Nt(ev, 0);
    if (!p) return;
    var edge = nearestEdge(G, p.x, p.y);
    if (!edge) { me("No room edge there"); return; }
    var kind = window.__fcMark || "flur";
    var rating = KINDS[kind] ? KINDS[kind][1] : 90;
    var host = window.__fcProp;
    var rec = { id: "fw" + Date.now().toString(36), st: G, a: edge.a, b: edge.b, kind: kind, rating: rating, source: "manual" };
    if (host) { host.walls = host.walls || []; host.walls.push(rec); }
    else Ne(function () { var c = z(); c.fireWalls = c.fireWalls || []; c.fireWalls.push(rec); });
    segCache.key = "";
    me((KINDS[kind] ? KINDS[kind][0] : kind) + " " + fLabel(rating) + " marked");
    try { Vt("select"); } catch (e) {}
    render();
    overlay();
  }
  function paintAt(ev) {
    if (!window.__fcBrush) { me("Choose a compartment to paint"); return; }
    if (ev.target !== ht.domElement) return;
    var p = Nt(ev, 0);
    if (!p) return;
    var room = typeof Ya === "function" ? Ya(p.x, p.y) : null;
    if (!room) return;
    var key = ia(G, room);
    if (paintAt.last === key) return;
    paintAt.last = key;
    if (stroke && stroke.preview) { me("Accept or reject the open preview first"); return; }
    writeRoom(G, room, window.__fcBrush);
    if (stroke) stroke.n++;
    segCache.key = "";
    try { Cv(); } catch (e) {}
    overlay();
  }
  function strokeDown() {
    if (stroke) return;
    var blocked = typeof fe !== "undefined" && fe && fe.kind === "model";
    var before = null;
    if (!blocked && !window.__fcProp) { try { before = mn(); } catch (e) {} }
    stroke = { before: before, n: 0, preview: blocked };
    paintAt.last = "";
  }
  function strokeUp() {
    if (!stroke) return;
    var s = stroke;
    stroke = null;
    paintAt.last = "";
    if (s.n && s.before) { Dt.push(s.before); Os = []; try { window.__saveHold = false; } catch (e) {} }
    if (s.n) {
      try { Be(); } catch (e) {}
      try { if (rs) Bn(); } catch (e2) {}
      render();
    }
  }

  function tint() {
    if (!show) return;
    if (!list().length) return;
    function paintMesh(st, mesh) {
      var room = mesh.userData && mesh.userData.room;
      if (!room || !mesh.material || !mesh.material.color) return;
      var id = idOf(st, room);
      if (!id) return;
      var rec = recOf(id);
      mesh.material.color.setHex(hex(rec && rec.color));
      mesh.material.transparent = true;
      mesh.material.opacity = 0.48;
      mesh.material.depthWrite = false;
    }
    if (typeof zr !== "undefined" && zr && zr.length) {
      for (var n = 0; n < zr.length; n++) paintMesh(G, zr[n]);
    }
    if (typeof Ji !== "undefined" && Ji) {
      for (var s = 0; s < Ji.length; s++) {
        var meshes = Ji[s].roomMeshes || [];
        for (var m = 0; m < meshes.length; m++) paintMesh(Ji[s].id, meshes[m]);
      }
    }
  }
  function screen(x, y) {
    try { return window.jarvis && jarvis.toScreen ? jarvis.toScreen(x, y) : null; } catch (e) { return null; }
  }
  function damperTodos() {
    if (window.__fcProp) return [];
    if (typeof kcFireReady !== "function" || !kcFireReady()) return [];
    if (typeof kcEval001 !== "function" || typeof kcFireCrossings !== "function") return [];
    var dampers = [], crosses = [];
    try { dampers = kcDampers(); crosses = kcFireCrossings() || []; } catch (e) { return []; }
    var out = [], seen = {};
    crosses.forEach(function (c) {
      if (!c || !c.st || c.x == null || (!c.seg && !c.trunk)) return;
      var it = null;
      try { it = kcEval001(c, dampers); } catch (e) { it = null; }
      if (!it || it.status !== "FAIL") return;
      var sig = c.st + "|" + (c.seg || c.trunk) + "|" + Math.round((c.x || 0) * 10) + "," + Math.round((c.y || 0) * 10);
      if (seen[sig]) return;
      seen[sig] = 1;
      out.push({ st: c.st, seg: c.seg || null, trunk: c.trunk || null, t: c.t == null ? 0.5 : c.t, x: c.x, y: c.y, label: c.label || "FIRE-001" });
    });
    return out;
  }
  function acceptDampers() {
    var listD = damperTodos();
    if (!listD.length) { me("No duct crossing needs a damper"); return; }
    if (typeof fe !== "undefined" && fe && fe.kind === "model") { me("Accept or reject the open preview first"); return; }
    Ne(function () {
      listD.forEach(function (c) {
        if (c.seg && typeof kcPlaceManual === "function") kcPlaceManual(c.st, c.seg, c.t);
        else {
          var bag = z();
          bag.manualDampers = bag.manualDampers || [];
          bag.fireSeq = (bag.fireSeq || 0) + 1;
          var id = "fd" + bag.fireSeq;
          bag.manualDampers.push({ id: id, st: c.st, x: c.x, y: c.y, t: c.t, trunk: c.trunk || null, riser: "m:" + id, seg: c.seg || ("xy:" + id) });
        }
      });
    });
    me(listD.length + " fire damper" + (listD.length === 1 ? "" : "s") + " placed. FIRE-001 reads them once they sit in the wall.");
    render();
    overlay();
  }
  function overlay() {
    var layer = document.getElementById("fcov");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "fcov";
      document.body.appendChild(layer);
    }
    var segs = ratedSegments().filter(function (s) { return s.st === G; });
    var todos = [];
    try { todos = damperTodos().filter(function (d) { return d.st === G; }); } catch (e) { todos = []; }
    if (!show || (!segs.length && !todos.length)) { layer.innerHTML = ""; return; }
    var lines = "", labels = "";
    segs.forEach(function (s) {
      var p = screen(s.a[0], s.a[1]), q = screen(s.b[0], s.b[1]);
      if (!p || !q) return;
      var col = s.kind === "flur" ? "#d4a017" : s.kind === "brandwand" ? "#9b1c1c" : s.kind === "schacht" ? "#7b3fe4" : s.kind === "treppenraum" ? "#1aa5a5" : "#e5484d";
      var w = s.kind === "brandwand" ? 4 : 2.5;
      lines += '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"/>';
      var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      var text = s.manual ? ((KINDS[s.kind] ? KINDS[s.kind][0] : s.kind) + " " + fLabel(s.rating)) : ((s.kind === "treppenraum" ? "Treppenraum " : s.kind === "schacht" ? "Schacht " : "") + fLabel(s.rating));
      labels += '<div style="position:absolute;left:' + mx + 'px;top:' + my + 'px;transform:translate(-50%,-50%);background:#fff;border:1px solid ' + col + ';border-radius:6px;padding:0 4px;font:10px/1.4 system-ui;color:#1b2430">' + oe(text) + '</div>';
    });
    doorsOf(G).forEach(function (d) {
      if (d.x == null) return;
      var hit = null;
      var rs = d.rooms || [];
      if (rs.length >= 2) {
        hit = segs.filter(function (s) {
          return s.noA && s.noB && ((s.noA === String(rs[0]) && s.noB === String(rs[1])) || (s.noA === String(rs[1]) && s.noB === String(rs[0])));
        })[0] || null;
      }
      if (!hit) hit = segs.filter(function (s) { return near(d.x, d.y, s, 0.75); })[0] || null;
      if (!hit || hit.rating == null) return;
      var p = screen(d.x, d.y);
      if (!p) return;
      labels += '<div style="position:absolute;left:' + p[0] + 'px;top:' + p[1] + 'px;transform:translate(-50%,-140%);background:#1b2430;color:#fff;border-radius:6px;padding:1px 5px;font:700 10px/1.4 system-ui">' + oe(tag(hit.rating)) + '</div>';
    });
    todos.forEach(function (d) {
      if (d.x == null) return;
      var p = screen(d.x, d.y);
      if (!p) return;
      labels += '<div style="position:absolute;left:' + p[0] + 'px;top:' + p[1] + 'px;transform:translate(-50%,-50%);background:#fff7e8;border:1px dashed #e0592a;color:#9a3412;border-radius:6px;padding:1px 5px;font:700 10px/1.4 system-ui">BSK</div>';
    });
    layer.innerHTML = '<svg width="100%" height="100%" style="position:absolute;inset:0">' + lines + '</svg>' + labels;
  }
  function doorTags(st) {
    var segs = ratedSegments().filter(function (s) { return s.st === (st || G); });
    var out = [];
    doorsOf(st || G).forEach(function (d) {
      var rs = d.rooms || [];
      var hit = null;
      if (rs.length >= 2) {
        hit = segs.filter(function (s) {
          return s.noA && s.noB && ((s.noA === String(rs[0]) && s.noB === String(rs[1])) || (s.noA === String(rs[1]) && s.noB === String(rs[0])));
        })[0] || null;
      }
      if (!hit && d.x != null) hit = segs.filter(function (s) { return near(d.x, d.y, s, 0.75); })[0] || null;
      if (hit && hit.rating != null) out.push({ id: d.id, rooms: rs, tag: tag(hit.rating), rating: hit.rating, kind: hit.kind });
    });
    return out;
  }

  function options(sel) {
    var html = '<option value="">—</option>';
    list().forEach(function (c) {
      html += '<option value="' + oe(c.id) + '"' + (sel === c.id ? " selected" : "") + '>' + oe((c.name || c.id) + " " + fLabel(c.rating)) + "</option>";
    });
    return html;
  }
  function roomsCol() {
    var table = document.querySelector("#rooms table");
    if (!table) return;
    var hr = table.querySelector("thead tr");
    if (hr && !hr.querySelector("th.fcc")) {
      var th = document.createElement("th");
      th.className = "fcc";
      th.textContent = "Compartment";
      var cells = hr.children;
      if (cells[5]) hr.insertBefore(th, cells[5]);
      else hr.appendChild(th);
    }
    table.querySelectorAll("tbody tr[data-k]").forEach(function (tr) {
      if (tr.querySelector("td.fcc")) return;
      var td = document.createElement("td");
      td.className = "fcc";
      var hit = byKey(tr.dataset.k);
      var id = hit ? idOf(hit.st, hit.room) : "";
      var sel = document.createElement("select");
      sel.className = "fcc";
      sel.innerHTML = options(id);
      sel.onpointerdown = function (ev) { ev.stopPropagation(); };
      sel.onclick = function (ev) { ev.stopPropagation(); };
      sel.onchange = function (ev) {
        ev.stopPropagation();
        if (!hit) return;
        var v = sel.value;
        if (window.__fcProp) { writeRoom(hit.st, hit.room, v); segCache.key = ""; try { Cv(); } catch (e) {} overlay(); }
        else Ne(function () { writeRoom(hit.st, hit.room, v); });
      };
      td.appendChild(sel);
      var kids = tr.children;
      if (kids[5]) tr.insertBefore(td, kids[5]);
      else tr.appendChild(td);
    });
    var head = document.querySelector("#rooms .rmhead");
    if (head && !head.querySelector("#fc-open")) {
      var b = document.createElement("button");
      b.id = "fc-open";
      b.type = "button";
      b.textContent = "Compartments";
      b.title = "Fire compartments";
      b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); };
      var close = head.querySelector("#rm-close");
      if (close) head.insertBefore(b, close);
      else head.appendChild(b);
    }
    if (head && !head.querySelector("#fc-assign")) {
      var as = document.createElement("select");
      as.id = "fc-assign";
      as.title = "Assign the ticked rooms to a compartment";
      as.innerHTML = '<option value="">Assign selection…</option>' + list().map(function (c) {
        return '<option value="' + oe(c.id) + '">' + oe(c.name || c.id) + "</option>";
      }).join("");
      as.onchange = function () {
        var id = as.value;
        as.value = "";
        if (!id) return;
        var keys = [];
        try { keys = [...tt]; } catch (e) { keys = []; }
        if (!keys.length) { me("Tick rooms in the table first"); return; }
        function go() { keys.forEach(function (k) { var h = byKey(k); if (h) writeRoom(h.st, h.room, id); }); }
        if (window.__fcProp) { go(); segCache.key = ""; }
        else Ne(go);
        try { Bn(); } catch (e) {}
        try { Cv(); } catch (e2) {}
      };
      var anchor = head.querySelector("#fc-open");
      if (anchor) head.insertBefore(as, anchor);
      else head.appendChild(as);
    }
  }

  function render() {
    css();
    var root = document.getElementById("fcomp");
    if (!root) {
      root = document.createElement("div");
      root.id = "fcomp";
      root.innerHTML = '<div class="fch"><b>Fire compartments</b><span class="sp"></span><button type="button" id="fc-x" title="Close">✕</button></div><div class="fcb" id="fc-body"></div>';
      document.body.appendChild(root);
      root.querySelector("#fc-x").onclick = function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        window.__noPlaceUntil = performance.now() + 500;
        root.classList.remove("on");
      };
      root.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
    }
    var body = root.querySelector("#fc-body");
    var pending = !!window.__fcProp;
    var comps = list();
    var counts = {};
    storeys().forEach(function (st) {
      roomsOf(st).forEach(function (r) {
        if (!r || !r.c) return;
        var id = idOf(st, r);
        if (id) counts[id] = (counts[id] || 0) + 1;
      });
    });
    var html = "";
    if (pending) html += '<p class="note">Proposal — not in the project until you accept. Paint and the column edit this list.</p><div class="btns"><button type="button" class="go" id="fc-acc">Accept</button><button type="button" id="fc-rej">Discard</button></div>';
    html += '<label class="pin"><input type="checkbox" id="fc-show"' + (show ? " checked" : "") + '> Colours and walls on the plan</label>';
    html += '<label class="pin"><input type="checkbox" id="fc-slab"' + (slabOn() ? " checked" : "") + '> Slabs between storeys rated <input id="fc-slabmin" type="number" min="0" step="30" style="width:64px" value="' + slabMin() + '"> min</label>';
    html += '<div class="btns"><button type="button" id="fc-add">Add compartment</button>' + (pending ? "" : '<button type="button" id="fc-prop">Propose compartments</button>') + '</div>';
    html += '<p class="note">Stairwells and shafts are one compartment through every storey, with F90 walls. Necessary corridors stay Flurwand F30 inside the storey. Deleting a compartment asks whether its rooms move or stay unassigned.</p>';
    if (!comps.length) html += '<p class="note">No compartments yet.</p>';
    comps.forEach(function (c) {
      html += '<div class="fcr" data-id="' + oe(c.id) + '"><i style="background:' + oe(c.color || "#ccc") + '"></i>'
        + '<input type="text" data-fn="name" value="' + oe(c.name || c.id) + '">'
        + '<select data-fn="rating">' + [30, 60, 90].map(function (n) { return '<option value="' + n + '"' + (+c.rating === n ? " selected" : "") + ">F" + n + "</option>"; }).join("") + '<option value=""' + (c.rating == null || c.rating === "" ? " selected" : "") + '>?</option></select>'
        + '<span class="note">' + (counts[c.id] || 0) + '</span>'
        + '<button type="button" data-fn="paint">Paint</button>'
        + '<button type="button" data-fn="del" title="Delete">✕</button></div>';
    });
    var nw = (z().fireWalls || []).length + (pending ? (window.__fcProp.walls || []).length : 0);
    var nd = 0;
    try { nd = damperTodos().length; } catch (e) { nd = 0; }
    if (nd) html += '<div class="btns"><button type="button" class="go" id="fc-damp">Accept ' + nd + ' proposed damper' + (nd === 1 ? "" : "s") + '</button></div><p class="note">FIRE-001: a duct through a rated wall or slab needs a damper. The mark on the plan is only a proposal until you accept it.</p>';
    html += '<p class="note">' + nw + ' marked wall' + (nw === 1 ? "" : "s") + ' (exceptions and corridor walls).</p>';
    html += '<div class="btns"><span class="note">Mark a wall:</span>'
      + '<button type="button" data-mark="flur">Flurwand F30</button>'
      + '<button type="button" data-mark="schacht">Schacht</button>'
      + '<button type="button" data-mark="treppenraum">Treppenraum</button>'
      + '<button type="button" data-mark="brandwand">Brandwand</button></div>';
    body.innerHTML = html;
    var acc = body.querySelector("#fc-acc"); if (acc) acc.onclick = accept;
    var rej = body.querySelector("#fc-rej"); if (rej) rej.onclick = discard;
    var add = body.querySelector("#fc-add"); if (add) add.onclick = function () { addComp(); try { Bn(); } catch (e) {} };
    var pr = body.querySelector("#fc-prop"); if (pr) pr.onclick = propose;
    var damp = body.querySelector("#fc-damp"); if (damp) damp.onclick = acceptDampers;
    var sh = body.querySelector("#fc-show");
    if (sh) sh.onchange = function () { show = sh.checked; try { Cv(); } catch (e) {} overlay(); };
    var sb = body.querySelector("#fc-slab");
    if (sb) sb.onchange = function () { Ne(function () { z().fireSlabRated = sb.checked; }); };
    var sm = body.querySelector("#fc-slabmin");
    if (sm) sm.onchange = function () { var v = +sm.value; Ne(function () { z().fireSlabMin = isFinite(v) && v > 0 ? Math.round(v) : 90; }); };
    body.querySelectorAll(".fcr").forEach(function (row) {
      var id = row.getAttribute("data-id");
      row.querySelector("[data-fn=name]").onchange = function () { setField(id, "name", this.value.trim() || id); };
      row.querySelector("[data-fn=rating]").onchange = function () { setField(id, "rating", this.value); overlay(); };
      row.querySelector("[data-fn=paint]").onclick = function () { arm(id); };
      row.querySelector("[data-fn=del]").onclick = function () { delComp(id); };
    });
    body.querySelectorAll("[data-mark]").forEach(function (b) {
      b.onclick = function () { mark(b.getAttribute("data-mark")); };
    });
  }
  function open() {
    css();
    render();
    var root = document.getElementById("fcomp");
    if (root) root.classList.add("on");
  }

  css();
  if (typeof kcComputeCrossings === "function") {
    kcComputeCrossings = (function (orig) {
      return function () {
        var list = [];
        try { list = orig() || []; } catch (e) { list = []; }
        if (typeof kcFireReady === "function" && !kcFireReady()) return list;
        try { return mergeCrossings(list); } catch (e) { return list; }
      };
    })(kcComputeCrossings);
  }
  if (typeof kcFireRuleHtml === "function") {
    kcFireRuleHtml = (function (orig) {
      return function () {
        var html = "";
        try { html = orig() || ""; } catch (e) { html = ""; }
        return html + '<div class="rbsec"><button type="button" data-fcopen="1">Fire compartments</button></div>';
      };
    })(kcFireRuleHtml);
  }
  if (typeof Jl === "function") {
    Jl = (function (orig) {
      return function () {
        orig();
        document.querySelectorAll("[data-fcopen]").forEach(function (b) {
          b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); };
        });
      };
    })(Jl);
  }
  if (typeof Bn === "function") {
    Bn = (function (orig) {
      return function () {
        var r = orig.apply(this, arguments);
        try { roomsCol(); } catch (e) {}
        return r;
      };
    })(Bn);
  }
  if (typeof Cv === "function") {
    Cv = (function (orig) {
      return function () {
        var r = orig.apply(this, arguments);
        try { tint(); } catch (e) {}
        return r;
      };
    })(Cv);
  }
  if (typeof Be === "function") {
    Be = (function (orig) {
      return function (t) {
        var r = orig.apply(this, arguments);
        try { overlay(); } catch (e) {}
        return r;
      };
    })(Be);
  }
  if (typeof Ww === "function") {
    Ww = (function (orig) {
      return function () {
        var r = orig.apply(this, arguments);
        try { if (show && (list().length || (z().fireWalls || []).length)) overlay(); } catch (e) {}
        return r;
      };
    })(Ww);
  }
  if (typeof AI === "function") {
    AI = (function (orig) {
      return function (t, e) {
        if (At === "fcomp" || At === "fwall") return;
        return orig(t, e);
      };
    })(AI);
  }
  if (ht && ht.domElement) {
    ht.domElement.addEventListener("pointerdown", function (ev) {
      if (ev.button !== 0) return;
      if (At === "fcomp") { ev.stopPropagation(); strokeDown(); paintAt(ev); }
      else if (At === "fwall") { ev.stopPropagation(); markAt(ev); }
    }, true);
    addEventListener("pointermove", function (ev) {
      if (!stroke || At !== "fcomp" || (ev.buttons & 1) === 0) return;
      paintAt(ev);
    });
    addEventListener("pointerup", function () { if (At === "fcomp") strokeUp(); });
  }

  if (typeof kcAttachFireDampers === "function") {
    kcAttachFireDampers = (function (orig) {
      return function (pack) {
        var outP = orig(pack) || pack;
        if (!outP || !outP.dampers) return outP;
        var have = {};
        outP.dampers.forEach(function (d) { if (d && d.id) have[d.id] = 1; });
        (z().manualDampers || []).forEach(function (m) {
          if (!m || m.x == null || have[m.id]) return;
          if (m.seg && String(m.seg).indexOf("xy:") !== 0) return;
          outP.dampers.push({ manual: true, id: m.id, riser: m.riser || ("m:" + m.id), st: m.st, seg: m.seg || null, x: m.x, y: m.y, ang: 0, Q: 0 });
        });
        return outP;
      };
    })(kcAttachFireDampers);
  }
  if (typeof kcEval001 === "function") {
    kcEval001 = (function (orig) {
      return function (cross, dampers) {
        var it = orig(cross, dampers);
        if (it && it.status === "FAIL" && cross && cross.st && cross.seg && String(it.text || "").indexOf("damper proposed") < 0) it.text += " · damper proposed";
        return it;
      };
    })(kcEval001);
  }
  addEventListener("keydown", function (ev) {
    var pal = document.getElementById("shpal");
    var ae = document.activeElement;
    var field = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName);
    if (pal && (ev.key === "Escape" || ev.key === "Esc")) {
      try { shPalClose(); } catch (e) {}
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    if (!pal && !field) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === "Escape" || ev.key === "Esc") return;
    var inp = pal ? document.getElementById("shpalq") : null;
    if (pal && inp && ae !== inp) {
      inp.focus();
      if (ev.key && ev.key.length === 1) {
        inp.value += ev.key;
        try { inp.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
      }
      ev.preventDefault();
      ev.stopPropagation();
    }
  }, true);

  window.fcOpen = open;
  window.fcPropose = propose;
  window.fcAccept = accept;
  window.fcDiscard = discard;
  window.fcAdd = addComp;
  window.fcArm = arm;
  window.fcRatedSegments = ratedSegments;
  window.fcDoorTags = doorTags;
  window.fcClass = cls;
  window.fcDamperTodos = damperTodos;
  window.fcAcceptDampers = acceptDampers;
  window.__fcShow = function (v) { if (v != null) { show = !!v; try { Cv(); } catch (e) {} overlay(); } return show; };
})();
