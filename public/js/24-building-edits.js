/* Building edits live in the project (constraints), never in the imported file.
   Walls, doors, split rooms and merged rooms replay on top of the import. */
(function () {
  if (!window.__BUILDING) return;

  function css() {
    if (document.getElementById("be-css")) return;
    var s = document.createElement("style");
    s.id = "be-css";
    s.textContent = "#bedit{position:fixed;top:64px;left:176px;width:min(360px,calc(100vw - 200px));max-height:calc(100vh - 160px);z-index:36;display:none;flex-direction:column;background:rgba(255,255,255,.97);border-radius:14px;box-shadow:0 8px 28px rgba(20,40,70,.2);font:13px/1.35 system-ui,sans-serif;color:#1b2430}"
      + "#bedit.on{display:flex}"
      + "#bedit .beh{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #edf0f4;font-weight:800}"
      + "#bedit .beh .sp{flex:1}"
      + "#bedit .beb{overflow:auto;padding:8px 12px 12px}"
      + "#bedit .btns{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}"
      + "#bedit button{font:inherit;padding:5px 8px;border-radius:8px;border:1px solid #cfd6df;background:#fff;cursor:pointer}"
      + "#bedit button.on{background:#0d6e86;border-color:#0d6e86;color:#fff}"
      + "#bedit .note{color:#5b6673;font-size:12px;margin:4px 0}"
      + "#bedit .ed{padding:3px 0;border-top:1px solid #f0f2f5}"
      + "#beghost{position:fixed;inset:0;pointer-events:none;z-index:5}"
      + "body.jopen #toolbar .tool{padding-left:4px!important;padding-right:4px!important}";
    document.head.appendChild(s);
  }

  function edits() {
    var c = z();
    if (!c.bldgEdits) c.bldgEdits = { walls: {}, doors: { add: [], del: [] } };
    c.bldgEdits.walls = c.bldgEdits.walls || {};
    c.bldgEdits.doors = c.bldgEdits.doors || { add: [], del: [] };
    c.bldgEdits.doors.add = c.bldgEdits.doors.add || [];
    c.bldgEdits.doors.del = c.bldgEdits.doors.del || [];
    return c.bldgEdits;
  }
  function wallBag(st) {
    var e = edits();
    if (!e.walls[st]) e.walls[st] = { del: [], add: [] };
    return e.walls[st];
  }
  function sigOf(w) {
    var x1 = +w[0], y1 = +w[1], x2 = +w[2], y2 = +w[3];
    if (x1 > x2 || (x1 === x2 && y1 > y2)) { var t = x1; x1 = x2; x2 = t; t = y1; y1 = y2; y2 = t; }
    return x1.toFixed(3) + "," + y1.toFixed(3) + "," + x2.toFixed(3) + "," + y2.toFixed(3);
  }
  function note(text) {
    try { cdPush({ wt: (z().stepKey || "building"), diff: [text] }, { result: "edited", reason: "Building · " + text }); } catch (e) {}
  }
  function distSeg(x, y, w) {
    var dx = w[2] - w[0], dy = w[3] - w[1], L2 = dx * dx + dy * dy;
    if (L2 < 1e-8) return Math.hypot(x - w[0], y - w[1]);
    var u = Math.max(0, Math.min(1, ((x - w[0]) * dx + (y - w[1]) * dy) / L2));
    return Math.hypot(x - (w[0] + dx * u), y - (w[1] + dy * u));
  }
  function distRing(x, y, pts) {
    var best = 1e9;
    for (var i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      best = Math.min(best, distSeg(x, y, [a[0], a[1], b[0], b[1]]));
    }
    return best;
  }

  function baseOf(t) {
    if (!t.data.walls0) t.data.walls0 = (t.data.walls || []).map(function (w) { return w.slice(); });
    if (!t.data.doors0) t.data.doors0 = JSON.parse(JSON.stringify(t.data.doors || []));
  }
  function editSig(id) {
    var e = z().bldgEdits;
    if (!e) return "";
    return JSON.stringify({ w: (e.walls || {})[id] || null, d: e.doors || null });
  }
  function rebuildGrid(t) {
    if (typeof Ta === "undefined" || typeof Sw !== "function") return;
    var n = t.data.walls || [], s = new Map();
    n.forEach(function (i, r) {
      if (!i || i.length < 4) return;
      var o = Math.floor(Math.min(i[0], i[2]) / Ta), a = Math.floor(Math.max(i[0], i[2]) / Ta);
      var l = Math.floor(Math.min(i[1], i[3]) / Ta), c = Math.floor(Math.max(i[1], i[3]) / Ta);
      for (var u = o; u <= a; u++) for (var d = l; d <= c; d++) {
        var h = Sw(u, d), f = s.get(h);
        if (!f) s.set(h, f = []);
        f.push(r);
      }
    });
    t.wallGrid = s;
    if (t.id === G) Ew = s;
  }
  function rebuildMeshes(t) {
    if (!t.group || typeof kt !== "function" || typeof Oe !== "function") return;
    var kill = [];
    t.group.children.forEach(function (ch) { if (ch && (ch.name === "walls" || ch.name === "plan")) kill.push(ch); });
    kill.forEach(function (ch) {
      t.group.remove(ch);
      try { ch.geometry && ch.geometry.dispose(); } catch (e) {}
      try { ch.material && ch.material.dispose && ch.material.dispose(); } catch (e2) {}
    });
    var n = typeof an === "function" ? an(t) : { slab: 3 };
    var pal = [[0.42, 0.46, 0.52], [0.62, 0.66, 0.72], [0.3, 0.33, 0.38]];
    var o = [], a = [], l = [], c = [];
    (t.data.walls || []).forEach(function (w) {
      if (!w || w.length < 4) return;
      var v = pal[w[4]] || pal[0];
      var b = Oe(w[0], w[1], 0), x = Oe(w[2], w[3], 0), topA = Oe(w[0], w[1], n.slab), topB = Oe(w[2], w[3], n.slab);
      [b, x, topB, b, topB, topA].forEach(function (E) { o.push(E.x, E.y, E.z); a.push(v[0], v[1], v[2]); });
      [b, x, topA, topB].forEach(function (E) { l.push(E.x, E.y + 0.01, E.z); c.push(v[0] * 0.8, v[1] * 0.8, v[2] * 0.8); });
    });
    if (o.length) {
      var geo = new kt();
      geo.setAttribute("position", new Mt(o, 3));
      geo.setAttribute("color", new Mt(a, 3));
      try { geo.computeVertexNormals(); } catch (e) {}
      var mesh = new Je(geo, new Mi({ vertexColors: true, transparent: true, opacity: 0.28, side: Kn, depthWrite: false }));
      mesh.renderOrder = 1;
      mesh.name = "walls";
      mesh.visible = Ft === "3d";
      t.group.add(mesh);
      var lg = new kt();
      lg.setAttribute("position", new Mt(l, 3));
      lg.setAttribute("color", new Mt(c, 3));
      var line = new yn(lg, new qt({ vertexColors: true }));
      line.name = "plan";
      t.group.add(line);
    }
    if (t.ghost && t.ghost.children && t.ghost.children[0]) {
      var pts = [];
      (t.data.walls || []).forEach(function (w) { if (w && w.length >= 4) pts.push(w[0], 0.01, -w[1], w[2], 0.01, -w[3]); });
      try {
        var g0 = t.ghost.children[0];
        g0.geometry && g0.geometry.dispose();
        var ng = new kt();
        ng.setAttribute("position", new Mt(pts, 3));
        g0.geometry = ng;
      } catch (e2) {}
    }
  }
  function applyStorey(t) {
    if (!t || !t.data || typeof z !== "function") return;
    baseOf(t);
    var sig = editSig(t.id);
    if (t._beSig === sig) return;
    var first = t._beSig == null;
    t._beSig = sig;
    if (first && !sig) return;
    var bag = (z().bldgEdits && z().bldgEdits.walls && z().bldgEdits.walls[t.id]) || { del: [], add: [] };
    var gone = {};
    (bag.del || []).forEach(function (s) { gone[s] = 1; });
    var walls = t.data.walls0.filter(function (w) { return w && !gone[sigOf(w)]; });
    (bag.add || []).forEach(function (a) { walls.push([a.x1, a.y1, a.x2, a.y2, a.flag == null ? 1 : a.flag]); });
    t.data.walls = walls;
    var doorsEd = (z().bldgEdits && z().bldgEdits.doors) || { add: [], del: [] };
    var ddel = {};
    (doorsEd.del || []).forEach(function (d) { if (d && d.st === t.id) ddel[d.id] = 1; });
    var doors = (t.data.doors0 || []).filter(function (d) { return d && !ddel[d.id]; });
    (doorsEd.add || []).forEach(function (d) { if (d && d.st === t.id) doors.push(d); });
    t.data.doors = doors;
    t.shFaces = null;
    rebuildGrid(t);
    if (t.id === G) { ss = t.data.walls; hv = t.data; }
    try { rebuildMeshes(t); } catch (e) {}
  }

  function snap(x, y) {
    var best = null, bd = 0.45;
    var walls = ($e[G] && $e[G].data && $e[G].data.walls) || [];
    walls.forEach(function (w) {
      if (!w || w.length < 4) return;
      [[w[0], w[1]], [w[2], w[3]]].forEach(function (p) {
        var d = Math.hypot(p[0] - x, p[1] - y);
        if (d < bd) { bd = d; best = { x: p[0], y: p[1] }; }
      });
      var dx = w[2] - w[0], dy = w[3] - w[1], L2 = dx * dx + dy * dy;
      if (L2 > 0.04) {
        var u = ((x - w[0]) * dx + (y - w[1]) * dy) / L2;
        if (u > 0.02 && u < 0.98) {
          var px = w[0] + dx * u, py = w[1] + dy * u, d2 = Math.hypot(px - x, py - y);
          if (d2 < 0.28 && d2 < bd) { bd = d2; best = { x: px, y: py }; }
        }
      }
    });
    var rooms = ($e[G] && $e[G].data && $e[G].data.rooms) || [];
    rooms.forEach(function (r) {
      (r.pts || []).forEach(function (p) {
        var d = Math.hypot(p[0] - x, p[1] - y);
        if (d < bd) { bd = d; best = { x: p[0], y: p[1] }; }
      });
    });
    if (!best) return { x: +x.toFixed(2), y: +y.toFixed(2) };
    return { x: +best.x.toFixed(3), y: +best.y.toFixed(3) };
  }
  function roomsCut(a, b) {
    var rooms = ($e[G] && $e[G].data && $e[G].data.rooms) || [];
    var out = [];
    rooms.forEach(function (r) {
      if (!r || !r.pts || r.pts.length < 3) return;
      var inside = false;
      for (var i = 1; i < 8; i++) {
        var t = i / 8, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        if (Sn(x, y, r.pts)) inside = true;
      }
      if (!inside) return;
      var parts = null;
      try { parts = m$(r.pts, [a.x, a.y], [b.x, b.y]); } catch (e) { parts = null; }
      if (!parts || !parts[0] || !parts[1]) return;
      out.push(r);
    });
    out.sort(function (p, q) { return (p.area || 0) - (q.area || 0); });
    return out;
  }
  function compOf(room) {
    try {
      if (window.__fcProp && Object.prototype.hasOwnProperty.call(window.__fcProp.rooms, ia(G, room))) return window.__fcProp.rooms[ia(G, room)] || "";
      var ed = (z().roomEdits || {})[ia(G, room)];
      return ed && ed.compartmentId ? ed.compartmentId : "";
    } catch (e) { return ""; }
  }
  function giveComp(st, roomId, comp, oldId) {
    if (window.__fcProp) {
      if (oldId) delete window.__fcProp.rooms[st + "#" + oldId];
      if (comp) window.__fcProp.rooms[st + "#" + roomId] = comp;
    }
    if (!comp) return;
    var c = z();
    c.roomEdits = c.roomEdits || {};
    var k = st + "#" + roomId;
    var h = c.roomEdits[k] || (c.roomEdits[k] = {});
    h.compartmentId = comp;
  }
  function addWall(a, b, splits) {
    var bag = wallBag(G);
    bag.add.push({ id: "W" + Date.now().toString(36), x1: a.x, y1: a.y, x2: b.x, y2: b.y, flag: 1, splits: splits || [] });
  }
  function wallInside(x, y) {
    var data = null;
    try { data = Nn($e[G]); } catch (e) { data = $e[G] && $e[G].data; }
    var rings = data && data.outline || [];
    if (!rings.length) return true;
    for (var i = 0; i < rings.length; i++) {
      var ring = rings[i] || {};
      var outer = ring.outer || ring;
      if (!outer || outer.length < 3 || typeof Sn !== "function" || !Sn(x, y, outer)) continue;
      var holes = ring.holes || [];
      var inHole = holes.some(function (h) { return h && h.length >= 3 && Sn(x, y, h); });
      if (!inHole) return true;
    }
    return false;
  }
  function commitWall(a, b) {
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.2) { me("That wall is too short"); return; }
    if (!wallInside(a.x, a.y) || !wallInside(b.x, b.y)) { me("That wall sits outside the building footprint"); return; }
    var hits = roomsCut(a, b);
    Ne(function () {
      var prev = si;
      si = 1;
      try {
        var names = [];
        var splits = [];
        hits.forEach(function (r) {
          var comp = compOf(r);
          var old = { id: r.id, no: r.no, name: r.name, added: !!r.added, comp: comp };
          if (r.added) {
            var adds0 = (z().roomGeo && z().roomGeo[G] && z().roomGeo[G].add) || [];
            var found = null;
            adds0.forEach(function (a0) { if (a0 && a0.id === r.id) found = a0; });
            if (found) { try { old.snap = JSON.parse(JSON.stringify(found)); } catch (e0) { old.snap = null; } }
          }
          var res = null;
          try { res = iS(dt(G, r), [a.x, a.y], [b.x, b.y]); } catch (e) { res = null; }
          if (!res) return;
          var add = (z().roomGeo && z().roomGeo[G] && z().roomGeo[G].add) || [];
          var pair = add.slice(-2);
          if (pair.length === 2 && pair[0] && pair[1]) {
            var small = pair[1];
            small.name = (r.name || "Room") + " " + small.no;
            giveComp(G, pair[0].id, comp, old.id);
            giveComp(G, small.id, comp, null);
            splits.push({ st: G, old: old, neu: [pair[0].id, pair[1].id] });
          }
          names.push(r.no || r.name || r.id);
        });
        addWall(a, b, splits);
        note(names.length ? "Split " + names.join(", ") + " with a wall on " + G : "Wall on " + G);
      } finally { si = prev; }
    });
    window.__bePt = null;
    ghost();
    me(hits.length ? "Wall saved. Room split into two — areas, names and flows follow." : "Wall saved in the project. The building file is unchanged.");
    try { if (typeof rs !== "undefined" && rs) Bn(); } catch (e) {}
    render();
  }
  function nearestWall(x, y) {
    var walls = ($e[G] && $e[G].data && $e[G].data.walls) || [];
    var best = null, bd = 0.45;
    walls.forEach(function (w) {
      if (!w || w.length < 4) return;
      var d = distSeg(x, y, w);
      if (d < bd) { bd = d; best = w; }
    });
    return best;
  }
  function unsplit(rec) {
    if (!rec || !rec.splits) return;
    rec.splits.forEach(function (sp) {
      if (!sp || !sp.old) return;
      var geo = (z().roomGeo || {})[sp.st];
      if (!geo) return;
      var neu = sp.neu || [];
      var present = neu.filter(function (id) { return (geo.add || []).some(function (a) { return a && a.id === id; }); });
      if (present.length !== neu.length || !neu.length) return;
      geo.add = (geo.add || []).filter(function (a) { return neu.indexOf(a.id) < 0; });
      if (sp.old.added && sp.old.snap) geo.add.push(sp.old.snap);
      else geo.del = (geo.del || []).filter(function (id) { return id !== sp.old.id; });
      neu.forEach(function (id) {
        var k = sp.st + "#" + id;
        if (z().roomEdits && z().roomEdits[k]) {
          delete z().roomEdits[k].compartmentId;
          if (!Object.keys(z().roomEdits[k]).length) delete z().roomEdits[k];
        }
        if (window.__fcProp && window.__fcProp.rooms) delete window.__fcProp.rooms[k];
      });
      if (sp.old.comp) giveComp(sp.st, sp.old.id, sp.old.comp, null);
    });
  }
  function dropWall(w, st, keepRooms) {
    st = st || G;
    var bag = wallBag(st);
    var idx = -1;
    (bag.add || []).forEach(function (a, i) {
      if (idx >= 0) return;
      var same = Math.hypot(a.x1 - w[0], a.y1 - w[1]) < 0.03 && Math.hypot(a.x2 - w[2], a.y2 - w[3]) < 0.03;
      var rev = Math.hypot(a.x1 - w[2], a.y1 - w[3]) < 0.03 && Math.hypot(a.x2 - w[0], a.y2 - w[1]) < 0.03;
      if (same || rev) idx = i;
    });
    if (idx >= 0) {
      var rec = bag.add[idx];
      bag.add.splice(idx, 1);
      if (!keepRooms) unsplit(rec);
    }
    else {
      var s = sigOf(w);
      if (bag.del.indexOf(s) < 0) bag.del.push(s);
    }
  }
  function deleteWallAt(p) {
    var w = nearestWall(p.x, p.y);
    if (!w) { me("No wall there"); return; }
    Ne(function () { dropWall(w); });
    me("Wall removed. Undo brings it back.");
    render();
  }
  function nearestDoor(x, y) {
    var doors = ($e[G] && $e[G].data && $e[G].data.doors) || [];
    var best = null, bd = 0.55;
    doors.forEach(function (d) {
      if (!d || d.x == null) return;
      var dist = Math.hypot(d.x - x, d.y - y);
      if (dist < bd) { bd = dist; best = d; }
    });
    return best;
  }
  function sideRoom(x, y, ang, sign) {
    var px = x + Math.cos(ang + sign * Math.PI / 2) * 0.45;
    var py = y + Math.sin(ang + sign * Math.PI / 2) * 0.45;
    var r = typeof Ya === "function" ? Ya(px, py) : null;
    return r ? String(r.no || r.id) : "";
  }
  function doorAt(p) {
    var hit = nearestDoor(p.x, p.y);
    if (hit) {
      Ne(function () {
        var e = edits();
        var idx = -1;
        e.doors.add.forEach(function (d, i) { if (d && d.id === hit.id && d.st === G) idx = i; });
        if (idx >= 0) e.doors.add.splice(idx, 1);
        else e.doors.del.push({ st: G, id: hit.id });
        note("Removed door " + (hit.id || "") + " on " + G);
      });
      me("Door removed.");
      render();
      return;
    }
    var w = nearestWall(p.x, p.y);
    if (!w) { me("Click a wall to add a door, or a door to remove it"); return; }
    var dx = w[2] - w[0], dy = w[3] - w[1], L = Math.hypot(dx, dy) || 1;
    var u = Math.max(0.08, Math.min(0.92, ((p.x - w[0]) * dx + (p.y - w[1]) * dy) / (L * L)));
    var x = +(w[0] + dx * u).toFixed(3), y = +(w[1] + dy * u).toFixed(3);
    var ang = Math.atan2(dy, dx);
    var width = Math.min(0.9, Math.max(0.7, L * 0.45));
    var na = sideRoom(x, y, ang, 1), nb = sideRoom(x, y, ang, -1);
    var rooms = [];
    if (na) rooms.push(na);
    if (nb && nb !== na) rooms.push(nb);
    Ne(function () {
      edits().doors.add.push({ id: "D" + Date.now().toString(36), st: G, x: x, y: y, w: +width.toFixed(2), ang: ang, rooms: rooms, ext: rooms.length < 2, added: true });
      note("Door on " + G + (rooms.length ? " between " + rooms.join(" and ") : ""));
    });
    me(rooms.length ? "Door added. A rated wall shows it as T30/RS, T60/RS or T90/RS." : "Door added on the wall.");
    render();
  }
  function mergePair(ka, kb) {
    var a = Xn(ka), b = Xn(kb);
    if (!a || !b) { me("Pick two rooms"); return; }
    if (a.st !== b.st) { me("Rooms on different storeys"); return; }
    var ring = null;
    try { ring = h$([a.r.pts, b.r.pts]); } catch (e) { ring = null; }
    if (!ring) { me("These rooms do not touch"); return; }
    var big = (a.r.area || 0) >= (b.r.area || 0) ? a.r : b.r;
    var comp = compOf(big);
    var ok = false;
    Ne(function () {
      var prev = si;
      si = 1;
      try {
        var res = sS([ka, kb]);
        if (!res) return;
        ok = true;
        if (comp) {
          var add = (z().roomGeo && z().roomGeo[a.st] && z().roomGeo[a.st].add) || [];
          var neu = add[add.length - 1];
          if (neu) giveComp(a.st, neu.id, comp, null);
        }
        var walls = (($e[a.st] && $e[a.st].data && $e[a.st].data.walls) || []).slice();
        walls.forEach(function (w) {
          var mx = (w[0] + w[2]) / 2, my = (w[1] + w[3]) / 2;
          if (!Sn(mx, my, ring.ring)) return;
          if (distRing(mx, my, ring.ring) < 0.28) return;
          dropWall(w, a.st, true);
        });
        note("Merged " + (a.r.no || a.r.id) + " and " + (b.r.no || b.r.id) + " on " + a.st);
      } finally { si = prev; }
    });
    window.__beMerge = null;
    if (!ok) { me("Could not merge those rooms"); return; }
    me("Rooms merged. Area and flows are on the remaining room.");
    try { if (typeof rs !== "undefined" && rs) Bn(); } catch (e) {}
    render();
  }
  function mergeAt(p) {
    var room = typeof Ya === "function" ? Ya(p.x, p.y) : null;
    if (!room) { me("Click a room"); return; }
    var key = dt(G, room);
    var picked = [];
    try { picked = [...tt]; } catch (e) { picked = []; }
    if (!window.__beMerge && picked.length >= 2) { mergePair(picked[0], picked[1]); return; }
    if (!window.__beMerge) { window.__beMerge = key; me("Now the neighbouring room"); return; }
    var first = window.__beMerge;
    window.__beMerge = null;
    if (first === key) { me("Pick the other room"); window.__beMerge = first; return; }
    mergePair(first, key);
  }

  function ghost() {
    var layer = document.getElementById("beghost");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "beghost";
      document.body.appendChild(layer);
    }
    if (At !== "bwall" || !window.__bePt || typeof ks === "undefined" || !ks) { layer.innerHTML = ""; return; }
    var p = null;
    try { p = Nt(ks, 0); } catch (e) { p = null; }
    if (!p || typeof jarvis === "undefined" || !jarvis.toScreen) { layer.innerHTML = ""; return; }
    var q = snap(p.x, p.y);
    var A = jarvis.toScreen(window.__bePt.x, window.__bePt.y, 0);
    var B = jarvis.toScreen(q.x, q.y, 0);
    if (!A || !B) { layer.innerHTML = ""; return; }
    layer.innerHTML = '<svg width="100%" height="100%"><line x1="' + A[0] + '" y1="' + A[1] + '" x2="' + B[0] + '" y2="' + B[1] + '" stroke="#0d6e86" stroke-width="2"/></svg>';
  }
  function doorsOverlay() {
    var layer = document.getElementById("bedoors");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "bedoors";
      layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:5";
      document.body.appendChild(layer);
    }
    var doors = ($e[G] && $e[G].data && $e[G].data.doors) || [];
    if (!doors.length || typeof jarvis === "undefined" || !jarvis.toScreen) { layer.innerHTML = ""; return; }
    var html = "";
    doors.forEach(function (d) {
      if (!d || d.x == null) return;
      var s = jarvis.toScreen(d.x, d.y, 0);
      if (!s) return;
      var ang = d.ang || 0;
      var w = d.w || 0.9;
      var x2 = d.x + Math.cos(ang) * w, y2 = d.y + Math.sin(ang) * w;
      var e = jarvis.toScreen(x2, y2, 0);
      if (!e) return;
      html += '<line x1="' + s[0] + '" y1="' + s[1] + '" x2="' + e[0] + '" y2="' + e[1] + '" stroke="#c2185b" stroke-width="3"/>';
    });
    layer.innerHTML = html ? '<svg width="100%" height="100%">' + html + "</svg>" : "";
  }

  function arm(mode) {
    window.__bePt = null;
    window.__beMerge = null;
    var map = { wall: "bwall", del: "bdel", door: "bdoor", merge: "bmerge" };
    try { Vt(map[mode] || "select"); } catch (e) { At = map[mode] || "select"; }
    var msg = {
      wall: "Draw wall: click the start, then the end. Snaps to corners. A wall through a room splits it. Esc cancels.",
      del: "Delete wall: click the wall. Esc cancels.",
      door: "Door: click a wall to add one, or click a door to remove it. Esc cancels.",
      merge: "Merge: click two neighbouring rooms. Esc cancels."
    };
    me(msg[mode] || "Building edit");
    open();
  }
  function editRows() {
    var rows = [];
    var e = z().bldgEdits;
    var splitIds = {};
    if (e && e.walls) Object.keys(e.walls).forEach(function (st) {
      var bag = e.walls[st] || {};
      (bag.add || []).forEach(function (a) {
        if (a.splits && a.splits.length) {
          var names = a.splits.map(function (sp) { return sp.old && (sp.old.no || sp.old.id); }).filter(Boolean);
          a.splits.forEach(function (sp) { (sp.neu || []).forEach(function (id) { splitIds[sp.st + "#" + id] = 1; }); });
          rows.push("Split " + (names.join(", ") || "a room") + " with a wall on " + st);
        } else rows.push("Wall on " + st);
      });
      (bag.del || []).forEach(function () { rows.push("Deleted a wall on " + st); });
    });
    if (e && e.doors) {
      (e.doors.add || []).forEach(function (d) { rows.push("Door on " + ((d && d.st) || "")); });
      (e.doors.del || []).forEach(function (d) { rows.push("Removed a door on " + ((d && d.st) || "")); });
    }
    var geo = z().roomGeo || {};
    Object.keys(geo).forEach(function (st) {
      ((geo[st] && geo[st].add) || []).forEach(function (a) {
        if (!a || !a.from || a.from.length < 2) return;
        if (splitIds[st + "#" + a.id]) return;
        rows.push("Merged " + a.from.join(" and ") + " on " + st);
      });
    });
    return rows;
  }
  function render() {
    css();
    var root = document.getElementById("bedit");
    if (!root) {
      root = document.createElement("div");
      root.id = "bedit";
      root.innerHTML = '<div class="beh"><b>Edit building</b><span class="sp"></span><button type="button" id="be-x">✕</button></div><div class="beb" id="be-body"></div>';
      document.body.appendChild(root);
      root.querySelector("#be-x").onclick = function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        window.__noPlaceUntil = performance.now() + 500;
        root.classList.remove("on");
        try { if (At === "bwall" || At === "bdel" || At === "bdoor" || At === "bmerge") Vt("select"); } catch (e) {}
      };
      root.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); window.__noPlaceUntil = performance.now() + 400; });
    }
    var body = root.querySelector("#be-body");
    var mode = At === "bwall" ? "wall" : At === "bdel" ? "del" : At === "bdoor" ? "door" : At === "bmerge" ? "merge" : "";
    var rows = editRows();
    body.innerHTML = '<p class="note">Edits stay in the project. A re-import of the same building keeps them. The imported file is not changed.</p>'
      + '<div class="btns">'
      + '<button type="button" data-m="wall"' + (mode === "wall" ? ' class="on"' : "") + ">Draw wall</button>"
      + '<button type="button" data-m="del"' + (mode === "del" ? ' class="on"' : "") + ">Delete wall</button>"
      + '<button type="button" data-m="merge"' + (mode === "merge" ? ' class="on"' : "") + ">Merge rooms</button>"
      + '<button type="button" data-m="door"' + (mode === "door" ? ' class="on"' : "") + ">Door</button>"
      + "</div>"
      + '<p class="note">Draw wall is two clicks and snaps to existing corners. A wall that crosses a room splits it. Merge only joins neighbours. Doors in a rated wall show as T30/RS.</p>'
      + (rows.length ? rows.slice().reverse().slice(0, 12).map(function (r) { return '<div class="ed">' + oe(r) + "</div>"; }).join("") : '<p class="note">No building edits yet. They are listed in Corrections too.</p>');
    body.querySelectorAll("[data-m]").forEach(function (b) {
      b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); arm(b.getAttribute("data-m")); };
    });
  }
  function open() {
    css();
    render();
    var root = document.getElementById("bedit");
    if (root) root.classList.add("on");
  }
  function mountBar() {
    var t = document.getElementById("toolbar");
    if (!t || t.querySelector("[data-a=bedit]")) {
      var have = t && t.querySelector("[data-a=bedit]");
      if (have) have.classList.toggle("active", At === "bwall" || At === "bdel" || At === "bdoor" || At === "bmerge");
      return;
    }
    var b = document.createElement("button");
    b.type = "button";
    b.className = "tool";
    b.dataset.a = "bedit";
    b.title = "Edit the building: walls, doors, split and merge. Saved as project edits, not in the import.";
    b.innerHTML = "<span>Building</span><kbd>I</kbd>";
    b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); };
    t.appendChild(b);
  }

  if (typeof eS === "function") {
    eS = (function (orig) {
      return function (t) {
        var r = orig.apply(this, arguments);
        try { applyStorey(t); } catch (e) {}
        return r;
      };
    })(eS);
  }

  function anchorMainDraft(){
    if(typeof pt==="undefined"||!pt||!pt.pts||pt.pts.length<2)return;
    if(typeof ao!=="undefined"&&ao==="dist")return;
    if(pt.parent||pt.joinTee)return;
    if(typeof ao==="undefined"||ao!=="main")return;
    var cons=z();
    var ahu=null;
    if(pt.ahuId)ahu=(cons.ahus||[]).find(function(a){return a.id===pt.ahuId});
    if(!ahu&&pt.cp0&&pt.cp0.id)ahu=(cons.ahus||[]).find(function(a){return a.id===pt.cp0.id});
    var on=(cons.ahus||[]).filter(function(a){return a.storey===G});
    if(!ahu){
      var p0=pt.pts[0],best=1e9,near=null;
      on.forEach(function(a){var d=Math.hypot(a.x-p0[0],a.y-p0[1]);if(d<best){best=d;near=a}});
      if(near&&(best<8||on.length===1))ahu=near;
    }
    if(ahu&&ahu.storey===G){
      pt.ahuId=ahu.id;
      var xy=null;
      try{if(window.__ahuConnXY)xy=__ahuConnXY(ahu.id,pt.sys||"SUP")}catch(e){}
      if(!xy){try{var m=lS(ahu),c=m[pt.sys||"SUP"]||m.SUP||m.ETA;if(c)xy=c}catch(e){}}
      var sx=xy?+xy.x:+ahu.x,sy=xy?+xy.y:+ahu.y,q0=pt.pts[0];
      if(Math.hypot(q0[0]-sx,q0[1]-sy)>0.2)pt.pts.unshift([+sx.toFixed(2),+sy.toFixed(2)]);
      else pt.pts[0]=[+sx.toFixed(2),+sy.toFixed(2)];
    }
    var sh=null;
    if(pt.shaftId)sh=(cons.shafts||[]).find(function(s){return s.id===pt.shaftId&&s.status!=="ignored"});
    if(!sh){
      var last=pt.pts[pt.pts.length-1],bd=3;
      (cons.shafts||[]).forEach(function(s){
        if(!s||s.status==="ignored"||!(s.storeys||[]).includes(G))return;
        var sp=shaftAt(s,G),d=Math.hypot(sp.x-last[0],sp.y-last[1]);
        if(d<bd){bd=d;sh=s}
      });
    }
    if(sh){
      pt.shaftId=sh.id;
      if(!pt.ahuId&&sh.ahuId)pt.ahuId=sh.ahuId;
      var want=pt.sys||(typeof Vn!=="undefined"?Vn:"SUP");
      var sp=shaftAt(sh,G), target={x:sp.x,y:sp.y}, hold=null;
      Object.values(ce.risers||{}).forEach(function(r){
        if(!r||r.shaftId!==sh.id)return;
        if(r.storeys&&r.storeys.length&&r.storeys.indexOf(G)<0)return;
        var xy=typeof riserXY==="function"?riserXY(r,G):{x:r.x,y:r.y};
        var d=Math.hypot(xy.x-last[0],xy.y-last[1])+(r.sys===want?0:0.35);
        if(d>1.6)return;
        if(!hold||d<hold.d)hold={d:d,r:r,x:xy.x,y:xy.y};
      });
      if(!hold&&typeof rsPlanPoint==="function"){
        var pl=rsPlanPoint(sh,want);
        if(pl&&Math.hypot(pl.x-last[0],pl.y-last[1])<1.6)target={x:pl.x,y:pl.y};
      }else if(hold){
        target={x:hold.x,y:hold.y};
        pt.riserId=hold.r.id;
        if(!pt.sys)pt.sys=hold.r.sys;
        if(!pt.ahuId&&hold.r.ahuId)pt.ahuId=hold.r.ahuId;
      }
      var q1=pt.pts[pt.pts.length-1];
      if(Math.hypot(q1[0]-target.x,q1[1]-target.y)>0.2)pt.pts.push([+target.x.toFixed(2),+target.y.toFixed(2)]);
      else pt.pts[pt.pts.length-1]=[+target.x.toFixed(2),+target.y.toFixed(2)];
    }else{
      var last=pt.pts[pt.pts.length-1], bd=1.25, fr=null, fxy=null;
      Object.values(ce.risers||{}).forEach(function(r){
        if(!r||r.shaftId)return;
        if(r.storeys&&r.storeys.length&&r.storeys.indexOf(G)<0)return;
        var xy=typeof riserXY==="function"?riserXY(r,G):{x:r.x,y:r.y};
        var d=Math.hypot(xy.x-last[0],xy.y-last[1]);
        if(d<bd){bd=d;fr=r;fxy=xy}
      });
      if(fr&&fxy){
        pt.riserId=fr.id;
        if(!pt.sys)pt.sys=fr.sys;
        if(!pt.ahuId&&fr.ahuId)pt.ahuId=fr.ahuId;
        pt.pts[pt.pts.length-1]=[+fxy.x.toFixed(2),+fxy.y.toFixed(2)];
      }
    }
  }

  if (typeof $o === "function") {
    $o = (function (orig) {
      return function () {
        if (typeof pt !== "undefined" && pt && pt.pts && pt.pts.length) {
          var p = [], last = null;
          pt.pts.forEach(function (q) {
            if (!q) return;
            if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < 0.15) return;
            p.push(q);
            last = q;
          });
          pt.pts = p;
          if (p.length < 2) {
            pt = null;
            try { rn(Ct); } catch (e) {}
            try { me("Main line needs at least 2 points — cancelled"); } catch (e2) {}
            return;
          }
          if (pt.askSys && !pt.sys && !pt.cp0) {
            try { O$({ x: p[0][0], y: p[0][1] }); } catch (e3) {}
            return;
          }
        }
        try { anchorMainDraft(); } catch (e4) {}
        var before = {};
        try { (z().trunks || []).forEach(function (t) { before[t.id] = 1; }); } catch (e5) {}
        var prevNe = Ne;
        Ne = function (fn) {
          return prevNe(function () {
            fn();
            try {
              (z().trunks || []).forEach(function (tr) {
                if (tr && !before[tr.id] && tr.kind === "ahu-shaft" && typeof linkDrawnMain === "function") linkDrawnMain(tr);
              });
            } catch (e6) {}
          });
        };
        var ret;
        try { ret = orig.apply(this, arguments); }
        finally { Ne = prevNe; }
        return ret;
      };
    })($o);
  }
  if (typeof Vt === "function") {
    Vt = (function (orig) {
      return function (t) {
        if (t !== "bwall") window.__bePt = null;
        if (t !== "bmerge") window.__beMerge = null;
        var r = orig.apply(this, arguments);
        try { mountBar(); } catch (e) {}
        try { ghost(); } catch (e2) {}
        return r;
      };
    })(Vt);
  }
  if (typeof AI === "function") {
    AI = (function (orig) {
      return function (t, e) {
        if (At === "bwall" || At === "bdel" || At === "bdoor" || At === "bmerge") return;
        return orig.apply(this, arguments);
      };
    })(AI);
  }
  if (typeof Be === "function") {
    Be = (function (orig) {
      return function (t) {
        try { if (typeof riserMigrate === "function") riserMigrate(); } catch (e0) {}
        var r = orig.apply(this, arguments);
        try { doorsOverlay(); } catch (e) {}
        try { ghost(); } catch (e2) {}
        try { if (document.getElementById("bedit") && document.getElementById("bedit").classList.contains("on")) render(); } catch (e3) {}
        return r;
      };
    })(Be);
  }
  if (typeof Ww === "function") {
    Ww = (function (orig) {
      return function () {
        var r = orig.apply(this, arguments);
        try { doorsOverlay(); ghost(); } catch (e) {}
        return r;
      };
    })(Ww);
  }
  if (typeof hs === "function") {
    hs = (function (orig) {
      return function () {
        var r = orig.apply(this, arguments);
        try { mountBar(); } catch (e) {}
        return r;
      };
    })(hs);
  }
  if (ht && ht.domElement) {
    ht.domElement.addEventListener("pointerdown", function (ev) {
      if (ev.button !== 0) return;
      if (At !== "bwall" && At !== "bdel" && At !== "bdoor" && At !== "bmerge") return;
      if (ev.target !== ht.domElement) return;
      ev.stopPropagation();
      var p = null;
      try { p = Nt(ev, 0); } catch (e) { p = null; }
      if (!p) return;
      if (At === "bwall") {
        var s = snap(p.x, p.y);
        if (!window.__bePt) { window.__bePt = s; me("Now the second point of the wall"); ghost(); return; }
        var a = window.__bePt;
        window.__bePt = null;
        commitWall(a, s);
        return;
      }
      if (At === "bdel") { deleteWallAt(p); return; }
      if (At === "bdoor") { doorAt(p); return; }
      if (At === "bmerge") { mergeAt(p); return; }
    }, true);
    addEventListener("pointermove", function () { if (At === "bwall" && window.__bePt) ghost(); });
  }
  addEventListener("keydown", function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) return;
    var ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    if (document.getElementById("shpal")) return;
    if (ev.key === "i" || ev.key === "I") { ev.preventDefault(); open(); }
  });

  window.__wallInside = wallInside;
  window.__commitWall = commitWall;
  css();
  try { mountBar(); } catch (e) {}
  try {
    var sts = typeof Ji !== "undefined" && Ji && Ji.length ? Ji : Object.keys($e || {}).map(function (id) { return $e[id]; });
    sts.forEach(function (t) { if (t && t.data) applyStorey(t); });
  } catch (e) {}
  try { doorsOverlay(); } catch (e2) {}
  if (window.__freshTool) {
    try { Vt("select"); } catch (e3) {}
    try {
      var bed0 = document.getElementById("bedit");
      if (bed0) {
        bed0.classList.remove("on");
        bed0.querySelectorAll("button.on").forEach(function (b) { b.classList.remove("on"); });
      }
      var tb0 = document.querySelector('#toolbar [data-a="bedit"]');
      if (tb0) tb0.classList.remove("active");
    } catch (e4) {}
  }

  window.ductReadLen = function () {
    if (window.__ductLen > 0.05) return +window.__ductLen;
    if (typeof Vi === "string" && Vi) {
      var n = parseFloat(String(Vi).replace(",", "."));
      if (n > 0.05) return n;
    }
    return null;
  };
  window.ductCommitTyped = function () {
    var len = window.ductReadLen();
    if (!(len > 0.05)) {
      Vi = "";
      try { $l(ks); } catch (e) {}
      return;
    }
    var w = null;
    try { if (ks) w = Nt(ks, Xt()); } catch (e) {}
    if ((!w || !isFinite(w.x)) && typeof $y !== "undefined" && $y && $y.end) w = { x: $y.end.x, y: $y.end.y };
    if ((!w || !isFinite(w.x)) && Jt && Jt.last) w = { x: Jt.last.x + (Jt.last.aim ? Math.cos(Jt.last.aim) : 1), y: Jt.last.y + (Jt.last.aim ? Math.sin(Jt.last.aim) : 0) };
    if (!w || !isFinite(w.x)) {
      try { me("Move the mouse to set the direction"); } catch (e) {}
      return;
    }
    window.__ductLen = len;
    try { Ow(w); } finally { window.__ductLen = null; }
    Vi = "";
    $r = null;
    try { Fw(w); } catch (e) {}
    try { $l(ks); } catch (e) {}
  };
  if (typeof Sv === "function") {
    Sv = (function (orig) {
      function aimOf(t, last) {
        var dx = t.x - last.x, dy = t.y - last.y, ang;
        if (Math.hypot(dx, dy) > 0.02) ang = Math.atan2(dy, dx);
        else if (typeof last.aim === "number") ang = last.aim;
        else ang = 0;
        var diagonal = typeof Ba !== "undefined" && Ba;
        if (!diagonal) {
          var step = Math.PI / 2, base = typeof $s === "number" ? $s : 0;
          ang = base + Math.round((ang - base) / step) * step;
        }
        return ang;
      }
      function put(p, x, y, ang, exclude, snapEnd) {
        var near = null;
        if (snapEnd) { try { near = jd({ x: x, y: y }, exclude); } catch (e) {} }
        if (near && near.d <= 0.25) {
          p.end = { x: near.x, y: near.y };
          p.endTg = near;
          p.kind = near.type === "node" ? "end" : "on";
        } else {
          p.end = { x: x, y: y };
          p.endTg = { type: "free", x: x, y: y };
          p.kind = "free";
        }
        p.ang = ang;
        p.corner = null;
        p.line = null;
        p.dir = { ang: ang, src: (typeof Ba !== "undefined" && Ba) ? "free" : "grid" };
        return p;
      }
      return function (t) {
        var p = orig(t);
        if (!p || typeof Jt === "undefined" || !Jt || !Jt.last || !t) return p;
        var len = window.ductReadLen();
        var hit = p.endTg && (p.endTg.type === "node" || p.endTg.type === "seg" || p.endTg.type === "conn");
        if (len == null && hit && !(typeof Ba !== "undefined" && Ba)) return p;
        var ang = aimOf(t, Jt.last);
        if (Math.hypot(t.x - Jt.last.x, t.y - Jt.last.y) > 0.02) Jt.last.aim = ang;
        if (len == null && typeof Ba !== "undefined" && Ba) {
          var near = null;
          try { near = jd(t, Jt.lastNode); } catch (e) {}
          if (near) {
            p.end = { x: near.x, y: near.y };
            p.endTg = near;
            p.ang = Math.atan2(near.y - Jt.last.y, near.x - Jt.last.x);
            p.corner = null;
            p.kind = near.type === "node" ? "end" : "on";
            p.dir = { ang: p.ang, src: "free" };
            if (Math.hypot(near.x - Jt.last.x, near.y - Jt.last.y) > 0.02) Jt.last.aim = p.ang;
          }
          return p;
        }
        if (len == null) {
          var dx = t.x - Jt.last.x, dy = t.y - Jt.last.y;
          var along = dx * Math.cos(ang) + dy * Math.sin(ang);
          if (along < 0.05) return p;
          return put(p, +(Jt.last.x + along * Math.cos(ang)).toFixed(3), +(Jt.last.y + along * Math.sin(ang)).toFixed(3), ang, Jt.lastNode, false);
        }
        return put(p, +(Jt.last.x + len * Math.cos(ang)).toFixed(3), +(Jt.last.y + len * Math.sin(ang)).toFixed(3), ang, Jt.lastNode, true);
      };
    })(Sv);
  }
  window.ductTag = function (d) {
    if (!d) return "";
    var code = d.sys ? ({ SUP: "ZUL", ETA: "ABL", ODA: "AUL", EHA: "FOL" }[d.sys] || "") : "";
    var size = d.w > 0 && d.h > 0 ? (d.shape === "round" ? "Ø" + $(d.w * 1e3) : $(d.w * 1e3) + "×" + $(d.h * 1e3)) : "";
    var live = d.Q > 0 && d.sys && d.w > 0 && d.h > 0;
    var s = [code, size].filter(Boolean).join(" · ");
    if (live) s += (s ? " · " : "") + $(d.v, 1) + " m/s";
    return s;
  };
  function ductStamp(ids, sys) {
    if (!sys || !ids) return;
    ids.forEach(function (id) {
      var seg = Q().segs[id];
      if (seg && !seg.sys) seg.sys = sys;
    });
  }
  function ductSysNear(ids) {
    var segs = Q().segs, nodes = Q().nodes, seen = {}, q = [];
    (ids || []).forEach(function (id) {
      var s = segs[id];
      if (!s) return;
      if (s.a) q.push(s.a);
      if (s.b) q.push(s.b);
    });
    var step = 0;
    while (q.length && step++ < 500) {
      var id = q.shift();
      if (!id || seen[id]) continue;
      seen[id] = 1;
      var n = nodes[id];
      if (n && (n.kind === "terminal" || n.kind === "riser" || n.kind === "source")) {
        if (n.sys) return n.sys;
        if (n.kind === "riser" && ce.risers[n.riserId] && ce.risers[n.riserId].sys) return ce.risers[n.riserId].sys;
      }
      if (typeof mt !== "undefined" && mt.nodeSys && mt.nodeSys[id]) return mt.nodeSys[id];
      for (var sid in segs) {
        var sg = segs[sid];
        if (!sg || (sg.a !== id && sg.b !== id)) continue;
        if (sg.sys && ids.indexOf(sid) < 0) return sg.sys;
        var o = sg.a === id ? sg.b : sg.a;
        if (o && !seen[o]) q.push(o);
      }
    }
    return null;
  }
  function ductOpenAsk() {
    if (document.getElementById("airtype")) return;
    window.__ductAsk = 1;
    var e = document.createElement("div");
    e.id = "airtype";
    e.className = "panel";
    e.dataset.duct = "1";
    var rows = typeof hS !== "undefined" ? hS : [["SUP", "ZUL", "1"], ["ETA", "ABL", "2"], ["ODA", "AUL", "3"], ["EHA", "FOL", "4"]];
    e.innerHTML = '<div class="at-h">Air type of this duct</div><div class="at-b">' + rows.map(function (r) {
      return '<button type="button" data-sys="' + r[0] + '" style="--c:' + (ps[r[0]] || "#888") + '"><i></i><b>' + r[1] + '</b><small>' + ((Br[r[0]] || "").split(" ").slice(1).join(" ")) + '</small><kbd>' + r[2] + '</kbd></button>';
    }).join("") + '</div><div class="at-f">Once is enough. Esc leaves it unset.</div>';
    document.body.appendChild(e);
    var x = (typeof ks !== "undefined" && ks && ks.clientX) || innerWidth / 2;
    var y = (typeof ks !== "undefined" && ks && ks.clientY) || 140;
    e.style.left = Math.max(8, Math.min(innerWidth - 300, x + 14)) + "px";
    e.style.top = Math.max(60, Math.min(innerHeight - 180, y + 10)) + "px";
    e.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
    e.querySelectorAll("[data-sys]").forEach(function (b) {
      b.onclick = function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        window.ductApplySys(b.getAttribute("data-sys"));
      };
    });
  }
  window.ductApplySys = function (sys) {
    window.__ductAsk = 0;
    var el = document.getElementById("airtype");
    if (el && el.dataset.duct) el.remove();
    if (!sys) return;
    __kcDrawMem = Object.assign({}, __kcDrawMem || {}, { sys: sys, picked: 1 });
    try { Vn = sys; } catch (e) {}
    var ids = (window.__ductStroke || []).slice();
    if (typeof ve !== "undefined" && ve && ve.type === "seg" && ids.indexOf(ve.id) < 0) ids.push(ve.id);
    Ne(function () { ductStamp(ids, sys); });
    try { me((Br[sys] || sys) + " — remembered for this duct"); } catch (e) {}
  };
  window.ductNote = function (fresh) {
    if (!fresh || !fresh.length) return;
    window.__ductStroke = window.__ductStroke || [];
    fresh.forEach(function (id) { if (window.__ductStroke.indexOf(id) < 0) window.__ductStroke.push(id); });
    var found = null;
    try { found = ductSysNear(fresh); } catch (e) {}
    var sys = found || (__kcDrawMem && __kcDrawMem.sys) || null;
    if (sys) {
      var ids = found ? (window.__ductStroke || []).slice() : fresh;
      ids.forEach(function (id) {
        var seg = Q().segs[id];
        if (!seg) return;
        if (found || !seg.sys) seg.sys = sys;
      });
      if (found || !__kcDrawMem || __kcDrawMem.sys !== sys) __kcDrawMem = Object.assign({}, __kcDrawMem || {}, { sys: sys });
      try { Vn = sys; } catch (e) {}
      window.__ductAsk = 0;
      var el = document.getElementById("airtype");
      if (el && el.dataset.duct) el.remove();
      try { Be(); } catch (e) {}
      return;
    }
    if (!window.__ductAsked) {
      window.__ductAsked = 1;
      ductOpenAsk();
    }
  };
  function ductFresh(before) {
    var fresh = [];
    try { for (var id in Q().segs) if (!before[id]) fresh.push(id); } catch (e) {}
    return fresh;
  }
  if (typeof Ow === "function") {
    Ow = (function (orig) {
      return function (t) {
        var starting = typeof Jt === "undefined" || !Jt;
        if (starting) {
          window.__ductStroke = [];
          window.__ductAsked = 0;
        }
        var before = {};
        try { for (var id in Q().segs) before[id] = 1; } catch (e) {}
        var r = orig(t);
        try { window.ductNote(ductFresh(before)); } catch (e) {}
        return r;
      };
    })(Ow);
  }
  if (typeof ductFinish === "function") {
    ductFinish = (function (orig) {
      return function (world) {
        var before = {};
        try { for (var id in Q().segs) before[id] = 1; } catch (e) {}
        var r = orig(world);
        try { window.ductNote(ductFresh(before)); } catch (e) {}
        return r;
      };
    })(ductFinish);
  }
  if (typeof Na === "function") {
    Na = (function (orig) {
      return function () {
        window.__ductAsked = 0;
        window.__ductAsk = 0;
        var el = document.getElementById("airtype");
        if (el && el.dataset.duct) el.remove();
        return orig();
      };
    })(Na);
  }
  if (typeof _m === "function") {
    _m = (function (orig) {
      return function () {
        var el = document.getElementById("airtype");
        if (el && el.dataset.duct) el.remove();
        window.__ductAsk = 0;
        return orig();
      };
    })(_m);
  }
  if (typeof Ml === "function") {
    Ml = (function (orig) {
      return function (t, e) {
        var r = orig(t, e);
        try {
          if (r && r.segs && t && t.segs) {
            for (var id in r.segs) {
              var raw = t.segs[id], c = r.segs[id];
              if (c && !c.sys && raw && raw.sys) c.sys = raw.sys;
            }
          }
        } catch (err) {}
        return r;
      };
    })(Ml);
  }
  if (typeof Bp === "function") {
    Bp = (function (orig) {
      return function () {
        var r = orig();
        try {
          var old = document.getElementById("kc-sys");
          if (old) old.remove();
          if (!ve || ve.type !== "seg") return r;
          var el = Pe("#props");
          if (!el || el.style.display === "none") return r;
          var seg = Q().segs[ve.id], calc = mt.segs[ve.id];
          if (!seg || seg.sys || (calc && calc.sys)) return r;
          var d = document.createElement("div");
          d.id = "kc-sys";
          d.innerHTML = '<div class="muted small">Air type is not set yet.</div><div class="pbtns"><button type="button" data-sys="SUP">ZUL</button><button type="button" data-sys="ETA">ABL</button></div>';
          el.appendChild(d);
          d.querySelectorAll("button").forEach(function (b) {
            b.onclick = function () {
              window.__ductStroke = [ve.id];
              window.ductApplySys(b.getAttribute("data-sys"));
            };
          });
        } catch (e) {}
        return r;
      };
    })(Bp);
  }
  if (typeof Fw === "function") {
    Fw = (function (orig) {
      return function (t) {
        var r = orig(t);
        try {
          if (typeof At === "undefined" || At !== "duct" || typeof Jt === "undefined" || !Jt || !Jt.last || typeof $y === "undefined" || !$y || $y.phase !== "end" || !$y.end) return r;
          if (!window.__ductBandMat) window.__ductBandMat = new cn({ color: 0xc026d3, transparent: true, opacity: 0.96, depthTest: false, depthWrite: false });
          var z = (typeof Xt === "function" ? Xt() : 0) + 0.7;
          var seq = [Jt.last];
          if ($y.corner) seq.push($y.corner);
          seq.push($y.end);
          for (var i = 1; i < seq.length; i++) {
            var p = seq[i - 1], q = seq[i];
            var dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
            if (d < 0.08) continue;
            var m = new Je(new es(d, 0.16, 0.46), window.__ductBandMat);
            m.position.copy(Oe((p.x + q.x) / 2, (p.y + q.y) / 2, z));
            m.rotation.y = Math.atan2(dy, dx);
            m.renderOrder = 40;
            Ct.add(m);
          }
        } catch (e) {}
        return r;
      };
    })(Fw);
  }
  addEventListener("keydown", function (t) {
    if (typeof At !== "undefined" && At === "duct" && Jt && !t.ctrlKey && !t.metaKey) {
      var ae0 = document.activeElement;
      if (!(ae0 && /^(INPUT|TEXTAREA|SELECT)$/.test(ae0.tagName)) && !document.getElementById("shpal")) {
        var k0 = t.key;
        if (/^[0-9.,]$/.test(k0)) {
          t.preventDefault();
          t.stopImmediatePropagation();
          Vi += k0 === "," ? "." : k0;
          $r = null;
          try { $l(ks); } catch (e) {}
          try { if (ks) Ol(ks); } catch (e) {}
          return;
        }
        if (k0 === "Backspace" && Vi) {
          t.preventDefault();
          t.stopImmediatePropagation();
          Vi = Vi.slice(0, -1);
          try { $l(ks); } catch (e) {}
          try { if (ks) Ol(ks); } catch (e) {}
          return;
        }
        if (k0 === "Enter" || k0 === "NumpadEnter") {
          t.preventDefault();
          t.stopImmediatePropagation();
          if (Vi) window.ductCommitTyped();
          else {
            var w0 = null;
            try { if (ks) w0 = Nt(ks, Xt()); } catch (e2) {}
            if ((!w0 || !isFinite(w0.x)) && typeof $y !== "undefined" && $y && $y.end) w0 = { x: $y.end.x, y: $y.end.y };
            if (w0 && isFinite(w0.x)) {
              try { Ow(w0); } catch (e3) {}
              try { Fw(w0); } catch (e4) {}
              try { $l(ks); } catch (e5) {}
            }
          }
          return;
        }
        if (k0 === "Escape" || k0 === "Esc") {
          try { if (typeof ovEscTransient === "function" && ovEscTransient()) return; } catch (e) {}
          t.preventDefault();
          t.stopImmediatePropagation();
          Vi = "";
          $r = null;
          try { Na(); } catch (e) {}
          try { Be(); } catch (e) {}
          try { me("Segment cancelled"); } catch (e) {}
          return;
        }
      }
    }
    if (window.__ductAsk && document.getElementById("airtype")) {
      var pick = { "1": "SUP", "2": "ETA", "3": "ODA", "4": "EHA" }[t.key];
      if (t.key === "Escape" || t.key === "Esc") {
        t.preventDefault();
        t.stopImmediatePropagation();
        window.__ductAsk = 0;
        var el = document.getElementById("airtype");
        if (el && el.dataset.duct) el.remove();
        return;
      }
      if (pick) {
        t.preventDefault();
        t.stopImmediatePropagation();
        window.ductApplySys(pick);
        return;
      }
      if (t.key === "Enter" || t.key === "NumpadEnter") {
        t.preventDefault();
        t.stopImmediatePropagation();
        return;
      }
    }
    if (typeof At === "undefined" || At !== "duct" || !Jt) return;
    var ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
    if (document.getElementById("shpal")) return;
    if (t.ctrlKey || t.metaKey) return;
    var key = t.key;
    if (/^[0-9.,]$/.test(key)) {
      t.preventDefault();
      t.stopImmediatePropagation();
      Vi += key === "," ? "." : key;
      $r = null;
      try { $l(ks); } catch (e) {}
      try { if (ks) Ol(ks); } catch (e) {}
      return;
    }
    if (key === "Backspace" && Vi) {
      t.preventDefault();
      t.stopImmediatePropagation();
      Vi = Vi.slice(0, -1);
      try { $l(ks); } catch (e) {}
      try { if (ks) Ol(ks); } catch (e) {}
      return;
    }
    if (key === "Enter" || key === "NumpadEnter") {
      t.preventDefault();
      t.stopImmediatePropagation();
      if (Vi) window.ductCommitTyped();
      else {
        var w = null;
        try { if (ks) w = Nt(ks, Xt()); } catch (e2) {}
        if ((!w || !isFinite(w.x)) && typeof $y !== "undefined" && $y && $y.end) w = { x: $y.end.x, y: $y.end.y };
        if (w && isFinite(w.x)) {
          try { Ow(w); } catch (e3) {}
          try { Fw(w); } catch (e4) {}
          try { $l(ks); } catch (e5) {}
        }
      }
      return;
    }
    if (key === "Escape" || key === "Esc") {
      try { if (typeof ovEscTransient === "function" && ovEscTransient()) return; } catch (e) {}
      t.preventDefault();
      t.stopImmediatePropagation();
      Vi = "";
      $r = null;
      try { Na(); } catch (e) {}
      try { Be(); } catch (e) {}
      try { me("Segment cancelled"); } catch (e) {}
    }
  }, true);

  window.beOpen = open;
  window.beArm = arm;
  window.beApply = applyStorey;
})();
