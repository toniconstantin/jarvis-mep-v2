/* Loads the active building from localStorage before any app script runs.
   No building → a start card, and the app bundle does not start. */
(function () {
  var KEY = "jarvis-building";
  var PENDING = "jarvis-pending-project";
  var SCHEMA = "jarvis-building/1";
  var MAX_BYTES = 3.5 * 1024 * 1024;
  var logged = false;

  function logOnce(msg) {
    if (logged) return;
    logged = true;
    try { console.warn(msg); } catch (e) { /* ignore */ }
  }

  function utf8(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 128) out.push(c);
      else if (c < 2048) out.push(192 | (c >> 6), 128 | (c & 63));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var c2 = s.charCodeAt(++i);
        var u = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
        out.push(240 | (u >> 18), 128 | ((u >> 12) & 63), 128 | ((u >> 6) & 63), 128 | (u & 63));
      } else out.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
    }
    return out;
  }

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256hex(str) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var bytes = utf8(str);
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    var hi = Math.floor(bitLen / 0x100000000);
    var lo = bitLen >>> 0;
    for (var s = 24; s >= 0; s -= 8) bytes.push((hi >>> s) & 255);
    for (s = 24; s >= 0; s -= 8) bytes.push((lo >>> s) & 255);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Array(64);
    for (var i = 0; i < bytes.length; i += 64) {
      for (var t = 0; t < 16; t++) {
        w[t] = ((bytes[i + t * 4] << 24) | (bytes[i + t * 4 + 1] << 16) | (bytes[i + t * 4 + 2] << 8) | bytes[i + t * 4 + 3]) >>> 0;
      }
      for (t = 16; t < 64; t++) {
        var s0 = (rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)) >>> 0;
        var s1 = (rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)) >>> 0;
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        s1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        var ch = ((e & f) ^ (~e & g)) >>> 0;
        var t1 = (h + s1 + ch + K[t] + w[t]) >>> 0;
        s0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        var maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        var t2 = (s0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var hex = "";
    for (i = 0; i < 8; i++) hex += ("00000000" + H[i].toString(16)).slice(-8);
    return hex;
  }

  function sortVal(v) {
    if (Array.isArray(v)) return v.map(sortVal);
    if (v && typeof v === "object") {
      var o = {};
      Object.keys(v).sort().forEach(function (k) { o[k] = sortVal(v[k]); });
      return o;
    }
    return v;
  }

  function finite(n) { return typeof n === "number" && isFinite(n); }

  function storeyIdOk(id) {
    return typeof id === "string" && /^(TG|EG|DA|[1-9]\d*\.UG|[1-9]\d?\.OG)$/.test(id);
  }

  function ringOf(pts) {
    if (!Array.isArray(pts) || !pts.length) return { pts: pts, holes: false };
    if (Array.isArray(pts[0]) && Array.isArray(pts[0][0])) return { pts: pts[0], holes: pts.length > 1 };
    return { pts: pts, holes: false };
  }

  function knownRooms(list) {
    var set = {};
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r) continue;
      if (r.no != null && r.no !== "") set[String(r.no)] = 1;
      if (r.id != null && r.id !== "") set[String(r.id)] = 1;
    }
    return set;
  }

  function shaftRing(sh) {
    if (!sh || typeof sh !== "object") return null;
    var pts = sh.pts || sh.outline || sh.polygon || sh.ring;
    return Array.isArray(pts) ? pts : null;
  }

  function pointFinite(p) {
    if (!p) return false;
    if (Array.isArray(p)) return finite(p[0]) && finite(p[1]);
    return finite(p.x) && finite(p.y);
  }

  function validate(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "Building file is not an object" };
    if (data.schema !== SCHEMA) return { ok: false, error: "Wrong schema (expected jarvis-building/1)" };
    if (!Array.isArray(data.storeys) || !data.storeys.length) return { ok: false, error: "No storeys" };
    if (data.storeys.length > 30) return { ok: false, error: "More than 30 storeys" };
    var seen = {};
    var warnings = [];
    var holeN = 0;
    var droppedDoors = 0;
    var droppedShafts = 0;
    var doorN = 0;
    var noDin = 0;
    var roomN = 0;
    var area = 0;
    var assumedIds = [];
    var voidIds = [];
    var prepared = [];
    for (var i = 0; i < data.storeys.length; i++) {
      var s = data.storeys[i];
      if (!s || typeof s !== "object") return { ok: false, error: "Storey is missing" };
      if (!storeyIdOk(s.id) || seen[s.id]) return { ok: false, error: "Duplicate or unparsable storey id" + (s.id ? " " + s.id : "") };
      seen[s.id] = 1;
      var table = s.table;
      var block = s.block;
      if (!table || typeof table !== "object" || !block || typeof block !== "object") return { ok: false, error: "Storey " + s.id + " without table" };
      if (!finite(table.OKFF)) return { ok: false, error: "Storey " + s.id + " without levels" };
      if (!(finite(table.UK_ceiling) && finite(table.UK_slab) && table.OKFF < table.UK_ceiling && table.UK_ceiling < table.UK_slab)) {
        return { ok: false, error: "Storey " + s.id + " heights must satisfy OKFF < UK_ceiling < UK_slab" };
      }
      var levels = block.levels && typeof block.levels === "object" ? block.levels : null;
      var voidH = levels && finite(levels.ceiling_void) ? levels.ceiling_void : (table.UK_slab - table.UK_ceiling);
      if (finite(voidH) && voidH < 0.25) voidIds.push(s.id);
      if (Array.isArray(table.assumed) && table.assumed.length) assumedIds.push(s.id);
      var walls = block.walls;
      if (walls != null && !Array.isArray(walls)) return { ok: false, error: "Storey " + s.id + " walls are not a list" };
      if (walls && walls.length > 25000) return { ok: false, error: "Storey " + s.id + " has more than 25000 walls" };
      var srcRooms = block.rooms;
      if (srcRooms == null) srcRooms = [];
      if (!Array.isArray(srcRooms)) return { ok: false, error: "Storey " + s.id + " rooms are not a list" };
      if (srcRooms.length && (!Array.isArray(block.outline) || !block.outline.length)) return { ok: false, error: "Storey " + s.id + " without outline" };
      var rooms = [];
      for (var r = 0; r < srcRooms.length; r++) {
        var room = srcRooms[r];
        roomN++;
        if (roomN > 5000) return { ok: false, error: "More than 5000 rooms" };
        if (!room || typeof room !== "object") return { ok: false, error: "Room on " + s.id + " has fewer than 3 points" };
        var ring = ringOf(room.pts);
        var pts = ring.pts;
        var holes = ring.holes || (Array.isArray(room.holes) && room.holes.length > 0) || (Array.isArray(room.rings) && room.rings.length > 1);
        if (holes) holeN++;
        if (!Array.isArray(pts) || pts.length < 3) return { ok: false, error: "Room on " + s.id + " has fewer than 3 points" };
        for (var p = 0; p < pts.length; p++) {
          var pt = pts[p];
          if (!pt || !finite(pt[0]) || !finite(pt[1])) return { ok: false, error: "Room on " + s.id + " has a non-finite point" };
        }
        if (room.c && (!finite(room.c[0]) || !finite(room.c[1]))) return { ok: false, error: "Room on " + s.id + " has a non-finite point" };
        if (!finite(room.area) || room.area <= 0.5) return { ok: false, error: "Room on " + s.id + " has area ≤ 0.5 m²" };
        if (room.din == null || room.din === "") noDin++;
        area += room.area;
        if (holes && pts !== room.pts) {
          var copy = {};
          for (var k in room) copy[k] = room[k];
          copy.pts = pts;
          rooms.push(copy);
        } else rooms.push(room);
      }
      var known = knownRooms(rooms);
      var srcDoors = block.doors == null ? [] : block.doors;
      if (!Array.isArray(srcDoors)) return { ok: false, error: "Storey " + s.id + " doors are not a list" };
      var doors = [];
      for (var d = 0; d < srcDoors.length; d++) {
        var door = srcDoors[d];
        if (!door || typeof door !== "object") { droppedDoors++; continue; }
        if (!finite(door.x) || !finite(door.y) || (door.w != null && !finite(door.w)) || (door.ang != null && !finite(door.ang))) {
          return { ok: false, error: "Storey " + s.id + " has a door with a non-finite number" };
        }
        var names = door.rooms == null ? [] : (Array.isArray(door.rooms) ? door.rooms : [door.rooms]);
        var unknown = false;
        for (var ni = 0; ni < names.length; ni++) {
          if (names[ni] == null || names[ni] === "") continue;
          if (!known[String(names[ni])]) { unknown = true; break; }
        }
        if (unknown) { droppedDoors++; continue; }
        doors.push(door);
        doorN++;
      }
      var srcShafts = block.shafts == null ? [] : block.shafts;
      if (!Array.isArray(srcShafts)) return { ok: false, error: "Storey " + s.id + " shafts are not a list" };
      var shafts = [];
      for (var h = 0; h < srcShafts.length; h++) {
        var sh = srcShafts[h];
        if (!sh || typeof sh !== "object") { droppedShafts++; continue; }
        if ((sh.x != null && !finite(sh.x)) || (sh.y != null && !finite(sh.y))) {
          return { ok: false, error: "Storey " + s.id + " has a shaft with a non-finite number" };
        }
        var spts = shaftRing(sh);
        if (spts) {
          var bad = false;
          for (var sp = 0; sp < spts.length; sp++) {
            if (!pointFinite(spts[sp])) { bad = true; break; }
          }
          if (bad) return { ok: false, error: "Storey " + s.id + " has a shaft with a non-finite number" };
          if (spts.length < 3) { droppedShafts++; continue; }
        } else { droppedShafts++; continue; }
        shafts.push(sh);
      }
      var blockOut = {};
      for (var bk in block) blockOut[bk] = block[bk];
      blockOut.rooms = rooms;
      blockOut.doors = doors;
      blockOut.shafts = shafts;
      if (!Array.isArray(blockOut.outline)) blockOut.outline = [];
      prepared.push({ id: s.id, table: table, block: blockOut });
    }
    prepared.sort(function (a, b) { return a.table.OKFF - b.table.OKFF || String(a.id).localeCompare(String(b.id)); });
    for (i = 1; i < prepared.length; i++) {
      if (prepared[i].table.OKFF === prepared[i - 1].table.OKFF) {
        return { ok: false, error: "Two storeys share OKFF " + prepared[i].table.OKFF };
      }
    }
    if (voidIds.length) warnings.push("Ceiling void under 0.25 m on " + voidIds.join(", ") + ".");
    if (roomN && noDin / roomN >= 0.2) warnings.push(Math.round(noDin / roomN * 100) + "% of rooms have no DIN use.");
    if (assumedIds.length) warnings.push("Assumed levels on " + assumedIds.join(", ") + ".");
    if (!doorN) warnings.push("No doors — overflow will use assumed room adjacency.");
    if (holeN) warnings.push(holeN + " room(s) have holes — only the outer ring is used.");
    if (droppedDoors) warnings.push("Dropped " + droppedDoors + " door(s) that name an unknown room.");
    if (droppedShafts) warnings.push("Dropped " + droppedShafts + " shaft polygon(s) with fewer than 3 points.");
    var source = data.source && typeof data.source === "object" ? data.source : {};
    var id = "";
    if (typeof source.sha256 === "string" && /^[0-9a-fA-F]{12,}$/.test(source.sha256)) id = source.sha256.slice(0, 12).toLowerCase();
    else id = sha256hex(JSON.stringify(sortVal(data))).slice(0, 12);
    var def = null;
    for (i = 0; i < prepared.length; i++) {
      if (!(prepared[i].table.OKFF >= 0)) continue;
      var hit = prepared[i].block.rooms.some(function (rm) { return rm.needs === "supply" || rm.needs === "extract"; });
      if (hit) { def = prepared[i].id; break; }
    }
    if (!def) def = prepared[0].id;
    var blocks = {};
    var storeys = [];
    for (i = 0; i < prepared.length; i++) {
      storeys.push({ id: prepared[i].id, table: prepared[i].table });
      blocks[prepared[i].id] = prepared[i].block;
    }
    var licence = typeof source.licence === "string" ? source.licence : (typeof data.licence === "string" ? data.licence : "");
    var sourceLine = [source.file, source.url].filter(function (x) { return typeof x === "string" && x; }).join(" · ");
    var info = {
      name: typeof data.name === "string" && data.name ? data.name : "Building",
      sourceLine: sourceLine,
      licence: licence,
      storeys: prepared.length,
      rooms: roomN,
      area: Math.round(area),
      doors: doorN,
      warnings: warnings,
    };
    return {
      ok: true,
      info: info,
      building: {
        id: id,
        name: info.name,
        source: source,
        storeys: storeys,
        blocks: blocks,
        defaultStorey: def,
        counts: { storeys: prepared.length, rooms: roomN, areaM2: Math.round(area), doors: doorN },
      },
    };
  }

  function byteLength(text) {
    try { return new TextEncoder().encode(text).length; } catch (e) { return utf8(text).length; }
  }

  function previewBuildingText(text) {
    if (typeof text !== "string" || !text.trim()) return { ok: false, error: "Empty building file" };
    if (byteLength(text) > MAX_BYTES) return { ok: false, error: "File is larger than 3.5 MB" };
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, error: "Building file is not JSON" }; }
    var v = validate(data);
    if (!v.ok) return v;
    return { ok: true, info: v.info, building: v.building };
  }

  function storeText(text) {
    var v = previewBuildingText(text);
    if (!v.ok) return v;
    try { localStorage.setItem(KEY, text); }
    catch (err) { return { ok: false, error: "Building too large for browser storage" }; }
    return { ok: true, building: v.building };
  }

  function readStored() {
    var text = null;
    try { text = localStorage.getItem(KEY); } catch (e) { text = null; }
    if (!text) return null;
    if (byteLength(text) > MAX_BYTES) {
      try { localStorage.removeItem(KEY); } catch (e2) { /* ignore */ }
      logOnce("jarvis-building ignored: File is larger than 3.5 MB");
      return null;
    }
    var data;
    try { data = JSON.parse(text); } catch (e3) {
      try { localStorage.removeItem(KEY); } catch (e4) { /* ignore */ }
      logOnce("jarvis-building ignored: Building file is not JSON");
      return null;
    }
    var v = validate(data);
    if (!v.ok) {
      try { localStorage.removeItem(KEY); } catch (e5) { /* ignore */ }
      logOnce("jarvis-building ignored: " + v.error);
      return null;
    }
    return v.building;
  }

  function projectError(project) {
    var b = project && project.building;
    if (!b || !b.id) return "This project has no building information (saved by an older version). Import the building and recreate the project.";
    var name = b.name || b.id;
    return "This project belongs to building " + name + ". Import that building first.";
  }

  function acceptProject(project, rawText) {
    var b = project && project.building;
    var cur = window.__BUILDING;
    if (b && b.id && cur && cur.id === b.id) return null;
    if (project && project.buildingGeo) {
      var v = validate(project.buildingGeo);
      if (!v.ok) return { error: v.error };
      var stored;
      try { stored = JSON.stringify(project.buildingGeo); } catch (e) { return { error: "Building file is not JSON" }; }
      var put = storeText(stored);
      if (!put.ok) return { error: put.error };
      var pending = project;
      try { pending = JSON.parse(rawText); } catch (e2) { pending = project; }
      pending.building = { id: v.building.id, name: v.building.name, source: v.building.source || null };
      delete pending.buildingGeo;
      try { sessionStorage.setItem(PENDING, JSON.stringify(pending)); } catch (e3) { /* still reload */ }
      try { sessionStorage.setItem("jarvis-skip-start", "1"); } catch (e4) {}
      location.reload();
      return "reload";
    }
    return { error: projectError(project) };
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "\u0026": "\u0026amp;", "<": "\u0026lt;", ">": "\u0026gt;", '"': "\u0026quot;" }[c];
    });
  }

  function showSummary(info, onImport, onCancel) {
    var old = document.getElementById("jb-sum");
    if (old) old.remove();
    if (!document.getElementById("jb-sum-css")) {
      var css = document.createElement("style");
      css.id = "jb-sum-css";
      css.textContent = "#jb-sum{position:fixed;inset:0;z-index:100001;background:rgba(15,27,43,.55);display:flex;align-items:center;justify-content:center;font:14px/1.45 ui-sans-serif,system-ui,sans-serif}#jb-sum .card{width:min(460px,calc(100% - 32px));background:#fff;color:#1c2733;border-radius:16px;padding:18px 18px 14px;box-shadow:0 18px 50px rgba(0,0,0,.28);max-height:min(80vh,640px);overflow:auto}#jb-sum h2{margin:0 0 8px;font-size:16px}#jb-sum p{margin:0 0 6px}#jb-sum .muted{color:#5c6b7a}#jb-sum ul{margin:6px 0 12px;padding-left:18px;color:#7a5a12}#jb-sum .row{display:flex;gap:8px}#jb-sum button{flex:1;padding:8px 10px;border-radius:10px;border:1px solid #d5dbe3;background:#fff;color:#1c2733;font:inherit;font-weight:600;cursor:pointer}#jb-sum button.main{background:#2f7de1;border-color:#2f7de1;color:#fff}";
      document.documentElement.appendChild(css);
    }
    var root = document.createElement("div");
    root.id = "jb-sum";
    var warn = (info.warnings || []).map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("");
    root.innerHTML = '<div class="card"><h2>Building</h2><p><b>' + esc(info.name) + '</b></p>'
      + '<p class="muted">' + esc(info.sourceLine || "No source file") + '</p>'
      + (info.licence ? '<p class="muted">' + esc(info.licence) + '</p>' : '')
      + '<p>' + info.storeys + ' storeys · ' + info.rooms + ' rooms · ' + info.area + ' m² · ' + info.doors + ' doors</p>'
      + (warn ? '<ul>' + warn + '</ul>' : '<p class="muted">No warnings.</p>')
      + '<div class="row"><button type="button" class="main" id="jb-sum-ok">Import</button><button type="button" id="jb-sum-no">Cancel</button></div></div>';
    (document.body || document.documentElement).appendChild(root);
    document.getElementById("jb-sum-ok").onclick = function () {
      root.remove();
      onImport && onImport();
    };
    document.getElementById("jb-sum-no").onclick = function () {
      root.remove();
      onCancel && onCancel();
    };
  }

  function commitText(text) {
    var r = storeText(text);
    if (!r.ok) return r;
    try { sessionStorage.setItem("jarvis-skip-start", "1"); } catch (e) {}
    var start = document.getElementById("jb-start"); if (start) start.remove();
    var sum = document.getElementById("jb-sum"); if (sum) sum.remove();
    location.reload();
    return r;
  }

  function offerText(text, onError) {
    var p = previewBuildingText(text);
    if (!p.ok) { onError && onError(p.error); return p; }
    showSummary(p.info, function () {
      var r = commitText(text);
      if (!r.ok && onError) onError(r.error);
    }, function () {});
    return p;
  }

  function pickText(fn, onError) {
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".json,application/json";
    inp.onchange = function () {
      var file = inp.files && inp.files[0];
      if (!file) return;
      file.text().then(fn).catch(function () { onError && onError("Could not read the file"); });
    };
    inp.click();
  }

  function importInteractive(onError) {
    pickText(function (text) { offerText(text, onError); }, onError);
  }

  function importExample(onError) {
    var url = "examples/AC20-Institute-jarvis-building.json";
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error("missing");
      return r.text();
    }).then(function (text) {
      offerText(text, onError);
    }).catch(function () {
      pickText(function (text) { offerText(text, onError); }, onError);
    });
  }

  function downloadBuilding() {
    var ev = window.event;
    if (!(ev && ev.isTrusted && (ev.type === "click" || ev.type === "keydown" || ev.type === "pointerup"))) return;
    var text = null;
    try { text = localStorage.getItem(KEY); } catch (e) { text = null; }
    if (!text) return;
    var name = (window.__BUILDING && window.__BUILDING.name) || "building";
    var safe = String(name).replace(/[^\w.\-]+/g, "-").replace(/^-+|-+$/g, "") || "building";
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = safe + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  window.__validateBuilding = validate;
  window.__previewBuildingText = previewBuildingText;
  window.__storeBuildingText = storeText;
  window.__acceptProjectBuilding = acceptProject;
  window.__showBuildingSummary = showSummary;
  window.__importBuildingInteractive = importInteractive;
  window.__importExampleBuilding = importExample;
  window.__downloadBuildingJSON = downloadBuilding;

  var building = readStored();
  if (building) {
    window.__BUILDING = building;
    return;
  }
  window.__BUILDING = null;
  try { window.jarvis = undefined; } catch (e0) { /* named element */ }
  document.addEventListener("DOMContentLoaded", function () {
    try { window.jarvis = undefined; } catch (e1) { /* named element */ }
  });

  var css = document.createElement("style");
  css.textContent = "#jb-start{position:fixed;inset:0;z-index:100000;background:#0f1b2b;color:#e7eef8;display:flex;align-items:center;justify-content:center;font:15px/1.45 ui-sans-serif,system-ui,sans-serif}#jb-start .card{width:min(420px,calc(100% - 32px));background:#162536;border:1px solid #2a415c;border-radius:16px;padding:22px 22px 18px;box-shadow:0 18px 50px rgba(0,0,0,.35)}#jb-start h1{margin:0 0 6px;font-size:22px;letter-spacing:-.02em}#jb-start p{margin:0 0 14px;color:#b7c6d9}#jb-start button{display:block;width:100%;margin:0 0 8px;padding:10px 12px;border-radius:10px;border:1px solid #3b5878;background:#1e334a;color:#fff;font:inherit;font-weight:600;cursor:pointer}#jb-start button.main{background:#2f7de1;border-color:#2f7de1}#jb-start .hint{margin:10px 0 0;font-size:12px;color:#8ea3ba}#jb-start .err{color:#ffb4b4;font-size:13px;margin:0 0 10px}";
  document.documentElement.appendChild(css);

  function mount() {
    if (document.getElementById("jb-start")) return;
    var root = document.createElement("div");
    root.id = "jb-start";
    root.innerHTML = '<div class="card"><h1>Jarvis MEP</h1><p>No building loaded.</p><p class="err" id="jb-err" hidden></p><button type="button" class="main" id="jb-imp">Import building…</button><button type="button" id="jb-ex">Import example…</button><button type="button" id="jb-open">Open project…</button><p class="hint">Import IFC… reads an .ifc in the browser (or drop it here). Offline: scripts/ifc2jarvis.py</p></div>';
    (document.body || document.documentElement).appendChild(root);
    var err = document.getElementById("jb-err");
    function show(msg) { err.hidden = !msg; err.textContent = msg || ""; }
    function pick(accept, fn) {
      var inp = document.createElement("input");
      inp.type = "file";
      inp.accept = accept;
      inp.onchange = function () {
        var file = inp.files && inp.files[0];
        if (!file) return;
        file.text().then(fn).catch(function () { show("Could not read the file"); });
      };
      inp.click();
    }
    document.getElementById("jb-imp").onclick = function () {
      show("");
      importInteractive(show);
    };
    document.getElementById("jb-ex").onclick = function () {
      show("");
      importExample(show);
    };
    document.getElementById("jb-open").onclick = function () {
      show("");
      pick(".json,application/json", function (text) {
        var project;
        try { project = JSON.parse(text); } catch (e) { show("Not a Jarvis vent project"); return; }
        if (!(project && ((project.nodes && project.segs) || project.storeys))) { show("Not a Jarvis vent project"); return; }
        var g = acceptProject(project, text);
        if (g && g.error) show(g.error);
      });
    };
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
