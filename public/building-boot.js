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

  function validate(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "Building file is not an object" };
    if (data.schema !== SCHEMA) return { ok: false, error: "Wrong schema (expected jarvis-building/1)" };
    if (!Array.isArray(data.storeys) || !data.storeys.length) return { ok: false, error: "No storeys" };
    if (data.storeys.length > 30) return { ok: false, error: "More than 30 storeys" };
    var seen = {};
    var rooms = 0;
    var area = 0;
    for (var i = 0; i < data.storeys.length; i++) {
      var s = data.storeys[i];
      if (!s || typeof s !== "object") return { ok: false, error: "Storey is missing" };
      if (!storeyIdOk(s.id) || seen[s.id]) return { ok: false, error: "Duplicate or unparsable storey id" + (s.id ? " " + s.id : "") };
      seen[s.id] = 1;
      var table = s.table;
      var block = s.block;
      if (!table || typeof table !== "object" || !block || typeof block !== "object") return { ok: false, error: "Storey " + s.id + " without table" };
      if (!Array.isArray(block.rooms) || !block.rooms.length) return { ok: false, error: "Storey " + s.id + " without rooms" };
      if (!Array.isArray(block.outline) || !block.outline.length) return { ok: false, error: "Storey " + s.id + " without outline" };
      if (!(finite(table.OKFF) && finite(table.UK_ceiling) && finite(table.UK_slab) && table.OKFF < table.UK_ceiling && table.UK_ceiling < table.UK_slab)) {
        return { ok: false, error: "Storey " + s.id + " heights must satisfy OKFF < UK_ceiling < UK_slab" };
      }
      for (var r = 0; r < block.rooms.length; r++) {
        var room = block.rooms[r];
        rooms++;
        if (rooms > 5000) return { ok: false, error: "More than 5000 rooms" };
        if (!room || !Array.isArray(room.pts) || room.pts.length < 3) return { ok: false, error: "Room on " + s.id + " has fewer than 3 points" };
        for (var p = 0; p < room.pts.length; p++) {
          var pt = room.pts[p];
          if (!pt || !finite(pt[0]) || !finite(pt[1])) return { ok: false, error: "Room on " + s.id + " has a non-finite point" };
        }
        if (room.c && (!finite(room.c[0]) || !finite(room.c[1]))) return { ok: false, error: "Room on " + s.id + " has a non-finite point" };
        if (!finite(room.area) || room.area <= 0.5) return { ok: false, error: "Room on " + s.id + " has area ≤ 0.5 m²" };
        area += room.area;
      }
    }
    var source = data.source && typeof data.source === "object" ? data.source : {};
    var id = "";
    if (typeof source.sha256 === "string" && /^[0-9a-fA-F]{12,}$/.test(source.sha256)) id = source.sha256.slice(0, 12).toLowerCase();
    else id = sha256hex(JSON.stringify(sortVal(data))).slice(0, 12);
    var ordered = data.storeys.slice().sort(function (a, b) { return a.table.OKFF - b.table.OKFF; });
    var def = null;
    for (i = 0; i < ordered.length; i++) {
      if (!(ordered[i].table.OKFF >= 0)) continue;
      var hit = ordered[i].block.rooms.some(function (rm) { return rm.needs === "supply" || rm.needs === "extract"; });
      if (hit) { def = ordered[i].id; break; }
    }
    if (!def) def = ordered[0].id;
    var blocks = {};
    var storeys = [];
    for (i = 0; i < data.storeys.length; i++) {
      storeys.push({ id: data.storeys[i].id, table: data.storeys[i].table });
      blocks[data.storeys[i].id] = data.storeys[i].block;
    }
    return {
      ok: true,
      building: {
        id: id,
        name: typeof data.name === "string" && data.name ? data.name : "Building",
        source: source,
        storeys: storeys,
        blocks: blocks,
        defaultStorey: def,
        counts: { storeys: data.storeys.length, rooms: rooms, areaM2: Math.round(area) },
      },
    };
  }

  function byteLength(text) {
    try { return new TextEncoder().encode(text).length; } catch (e) { return utf8(text).length; }
  }

  function storeText(text) {
    if (typeof text !== "string" || !text.trim()) return { ok: false, error: "Empty building file" };
    if (byteLength(text) > MAX_BYTES) return { ok: false, error: "File is larger than 3.5 MB" };
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, error: "Building file is not JSON" }; }
    var v = validate(data);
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
    if (!b || !b.id) return "This project belongs to building DOV01 (no longer built in). Import that building first.";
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
      location.reload();
      return "reload";
    }
    return { error: projectError(project) };
  }

  window.__validateBuilding = validate;
  window.__storeBuildingText = storeText;
  window.__acceptProjectBuilding = acceptProject;

  var building = readStored();
  if (building) {
    window.__BUILDING = building;
    return;
  }
  window.__BUILDING = null;

  var css = document.createElement("style");
  css.textContent = "#jb-start{position:fixed;inset:0;z-index:100000;background:#0f1b2b;color:#e7eef8;display:flex;align-items:center;justify-content:center;font:15px/1.45 ui-sans-serif,system-ui,sans-serif}#jb-start .card{width:min(420px,calc(100% - 32px));background:#162536;border:1px solid #2a415c;border-radius:16px;padding:22px 22px 18px;box-shadow:0 18px 50px rgba(0,0,0,.35)}#jb-start h1{margin:0 0 6px;font-size:22px;letter-spacing:-.02em}#jb-start p{margin:0 0 14px;color:#b7c6d9}#jb-start button{display:block;width:100%;margin:0 0 8px;padding:10px 12px;border-radius:10px;border:1px solid #3b5878;background:#1e334a;color:#fff;font:inherit;font-weight:600;cursor:pointer}#jb-start button.main{background:#2f7de1;border-color:#2f7de1}#jb-start .hint{margin:10px 0 0;font-size:12px;color:#8ea3ba}#jb-start .err{color:#ffb4b4;font-size:13px;margin:0 0 10px}";
  document.documentElement.appendChild(css);

  function mount() {
    if (document.getElementById("jb-start")) return;
    var root = document.createElement("div");
    root.id = "jb-start";
    root.innerHTML = '<div class="card"><h1>Jarvis MEP</h1><p>No building loaded.</p><p class="err" id="jb-err" hidden></p><button type="button" class="main" id="jb-imp">Import building…</button><button type="button" id="jb-open">Open project…</button><p class="hint">Convert IFC offline with scripts/ifc2jarvis.py</p></div>';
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
      pick(".json,application/json", function (text) {
        var r = storeText(text);
        if (!r.ok) { show(r.error); return; }
        location.reload();
      });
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
