/* Floor plan underlay (Phase 2 · PDF / DXF underlay).
   File ▾ → Floor plan underlay… : load a PDF page, a DXF, or a PNG/JPG per storey, calibrate it with two clicks + a real
   distance, align it to a known building corner, then trace over it. Shown in the plan and (fainter) on the storey floor in 3D.
   Settings (file name, scale, position, opacity, show/lock) live in project.underlays[storey] and travel with the project;
   the picture itself is a downscaled PNG/JPEG or the DXF lines, kept in IndexedDB and embedded into saved project files
   (never into the browser autosave, which is small). Math and parsers: underlay/core.js (tests/underlay.test.mjs).
   pdf.js is vendored under vendor/pdfjs. DWG is not read in the browser: the user is asked for a DXF/PDF export. */
(function () {
  "use strict";
  var DB = "jarvis-underlay", STORE = "assets";
  var MAX_FILE_MB = 60, RASTER_LONG = 2400, DXF_TEX_LONG = 3072, FAINT_3D = 0.55;
  var core = null, corePromise = null, pdfjs = null;
  var assets = {}, rt = {}, loading = {}, missing = {}, meshes = {};
  var open = false, flow = null, lastSig = "", panelSig = "", ver = 0, modalState = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"; }); }
  function toast(m) { try { if (typeof me === "function") { me(m); return; } } catch (e) { /* no app */ } try { console.info(m); } catch (e2) { /* ignore */ } }
  function loadCore() { return corePromise || (corePromise = import("./underlay/core.js?v=1").then(function (m) { core = m; return m; })); }
  function proj() { try { return window.jarvis && window.jarvis.project; } catch (e) { return null; } }
  function activeSt() { try { return window.jarvis.activeSt; } catch (e) { return null; } }
  function viewMode() { try { return window.jarvis.view; } catch (e) { return "3d"; } }
  function allMeta() { var p = proj(); return (p && p.underlays) || {}; }
  function metaOf(st) { return core ? core.sanitizeMeta(allMeta()[st]) : null; }
  function rawMeta(st) { return allMeta()[st] || null; }
  function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function f1(n) { return (Math.round(n * 10) / 10).toString(); }

  /* ---------- IndexedDB (assets) ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error("no indexedDB")); return; }
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE, { keyPath: "id" }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function putAsset(rec) {
    return idb().then(function (db) { return new Promise(function (res, rej) { var tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(rec); tx.oncomplete = function () { res(true); }; tx.onerror = function () { rej(tx.error); }; }); }).catch(function (e) { try { console.warn("underlay: could not keep the picture in IndexedDB", e && e.message); } catch (e2) { /* ignore */ } return false; });
  }
  function getAsset(id) {
    return idb().then(function (db) { return new Promise(function (res, rej) { var rq = db.transaction(STORE).objectStore(STORE).get(id); rq.onsuccess = function () { res(rq.result || null); }; rq.onerror = function () { rej(rq.error); }; }); }).catch(function () { return null; });
  }
  function assetFor(m) {
    if (assets[m.id]) return assets[m.id];
    var p = proj(), emb = p && p.underlayAssets && p.underlayAssets[m.id];
    if (emb) { assets[m.id] = emb; putAsset(emb); return emb; }
    if (!loading[m.id] && !missing[m.id]) {
      loading[m.id] = getAsset(m.id).then(function (rec) {
        loading[m.id] = 0;
        if (rec) assets[m.id] = rec; else missing[m.id] = 1;
        ver++; lastSig = ""; sync();
      });
    }
    return null;
  }

  /* ---------- three.js handles (the bundle is minified: feature-detect, never assume) ---------- */
  function T() {
    try {
      var o = { Mesh: Je, Geo: kt, Mat: cn, Tex: rr, Vec: ee, Attr: Mt };
      var g = new o.Geo();
      if (typeof o.Mesh !== "function" || !new o.Mesh(g, new o.Mat()).isMesh || typeof o.Tex !== "function" || typeof o.Attr !== "function") return null;
      return o;
    } catch (e) { return null; }
  }
  var th = null;

  function floorY(st) {
    try { var e = $e[st]; return (e && e.group ? e.group.position.y : e ? e.OKFF : 0) || 0; } catch (e2) { return 0; }
  }

  /* ---------- textures ---------- */
  function drawLines(canvas, lines, rect, color, lw) {
    var ctx = canvas.getContext("2d");
    var W = canvas.width, H = canvas.height, sx = W / (rect[2] - rect[0]), sy = H / (rect[3] - rect[1]);
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = color || "#27374a"; ctx.lineWidth = lw || 1.2; ctx.lineCap = "round";
    ctx.beginPath();
    for (var i = 0; i < lines.length; i += 4) {
      ctx.moveTo((lines[i] - rect[0]) * sx, H - (lines[i + 1] - rect[1]) * sy);
      ctx.lineTo((lines[i + 2] - rect[0]) * sx, H - (lines[i + 3] - rect[1]) * sy);
    }
    ctx.stroke();
  }
  function texFor(m) {
    var r = rt[m.id];
    if (r) return r.tex || null;
    var a = assetFor(m);
    if (!a || !th) return null;
    r = rt[m.id] = { tex: null };
    function make(src, w, h) {
      var t = new th.Tex(src);
      try { t.colorSpace = "srgb"; } catch (e) { /* older */ }
      t.needsUpdate = true;
      r.tex = t; r.w = w; r.h = h; ver++; lastSig = ""; sync(); window.__needDraw = 1;
    }
    if (a.kind === "dxf") {
      var rect = m.rect, aspect = (rect[2] - rect[0]) / (rect[3] - rect[1]);
      var cv = document.createElement("canvas");
      cv.width = aspect >= 1 ? DXF_TEX_LONG : Math.max(64, Math.round(DXF_TEX_LONG * aspect));
      cv.height = aspect >= 1 ? Math.max(64, Math.round(DXF_TEX_LONG / aspect)) : DXF_TEX_LONG;
      drawLines(cv, a.lines, rect, "#27374a", 1.3);
      make(cv, cv.width, cv.height);
    } else {
      var img = new Image();
      img.onload = function () { make(img, img.naturalWidth, img.naturalHeight); };
      img.onerror = function () { missing[m.id] = 1; ver++; lastSig = ""; sync(); };
      img.src = a.url;
    }
    return null;
  }

  /* ---------- scene meshes ---------- */
  function dropMesh(id) {
    var ms = meshes[id];
    if (!ms) return;
    try { if (ms.parent) ms.parent.remove(ms); ms.geometry.dispose(); ms.material.dispose(); } catch (e) { /* ignore */ }
    delete meshes[id];
  }
  function ensureMesh(m, tex) {
    var ms = meshes[m.id];
    if (ms && ms.material.map === tex) return ms;
    if (ms) dropMesh(m.id);
    var g = new th.Geo();
    g.setAttribute("position", new th.Attr(new Float32Array(12), 3));
    g.setAttribute("uv", new th.Attr(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    var mat = new th.Mat({ map: tex, transparent: true, depthWrite: false, side: 2, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    ms = new th.Mesh(g, mat);
    ms.name = "underlay"; ms.userData.kind = "underlay"; ms.userData.uid = m.id;
    ms.renderOrder = 3; ms.frustumCulled = false; ms.raycast = function () { /* never pickable */ };
    mi.add(ms);
    meshes[m.id] = ms;
    return ms;
  }
  function sync() {
    if (!core) { loadCore().then(function () { lastSig = ""; sync(); }); return; }
    var p = proj();
    if (!p) return;
    var st = activeSt(), v = viewMode();
    var ul = p.underlays || {};
    var vis = []; try { vis = window.jarvis.visibleStoreys || []; } catch (e) { vis = []; }
    var sig = JSON.stringify([ul, st, v, vis, ver]);
    if (sig === lastSig) return;
    lastSig = sig;
    var seen = {};
    Object.keys(ul).forEach(function (sid) {
      var m = core.sanitizeMeta(ul[sid]);
      if (!m) return;
      seen[m.id] = 1;
      assetFor(m);
      if (!th) th = T();
      var want = m.visible && (v === "2d" ? sid === st : vis.indexOf(sid) >= 0);
      var tex = th && want ? texFor(m) : (rt[m.id] && rt[m.id].tex) || null;
      if (!th || !tex) { if (meshes[m.id]) meshes[m.id].visible = false; return; }
      var ms = ensureMesh(m, tex);
      var c = core.cornersWorld(m.t, m.rect), y = floorY(sid) + 0.03;
      var pos = ms.geometry.attributes.position, arr = pos.array;
      for (var i = 0; i < 4; i++) { arr[i * 3] = c[i][0]; arr[i * 3 + 1] = y; arr[i * 3 + 2] = -c[i][1]; }
      pos.needsUpdate = true;
      ms.material.opacity = m.opacity * (v === "3d" ? FAINT_3D : 1);
      ms.visible = !!want;
    });
    Object.keys(meshes).forEach(function (id) { if (!seen[id]) dropMesh(id); });
    window.__needDraw = 1;
    refreshPanel(false);
  }

  /* ---------- model edits (undoable) ---------- */
  function edit(fn) {
    var p = proj();
    if (!p) return;
    if (typeof Ne === "function") Ne(fn); else { fn(); }
    if (typeof __saveSoon === "function") try { __saveSoon(); } catch (e) { /* ignore */ }
    lastSig = ""; sync();
  }
  function quiet(fn) { fn(); if (typeof __saveSoon === "function") try { __saveSoon(); } catch (e) { /* ignore */ } lastSig = ""; sync(); }
  function setMeta(st, meta) {
    edit(function () { var p = proj(); if (!p.underlays) p.underlays = {}; if (meta) p.underlays[st] = meta; else delete p.underlays[st]; });
  }

  /* ---------- geometry helpers (screen → plan) ---------- */
  function pickWorld(cx, cy, y) {
    var cam = pn(), r = ht.domElement.getBoundingClientRect();
    var nx = (cx - r.left) / r.width * 2 - 1, ny = -((cy - r.top) / r.height) * 2 + 1;
    cam.updateMatrixWorld();
    var a = new th.Vec(nx, ny, -1).unproject(cam), b = new th.Vec(nx, ny, 1).unproject(cam);
    var dy = b.y - a.y;
    if (Math.abs(dy) < 1e-9) return null;
    var t = (y - a.y) / dy;
    return [a.x + (b.x - a.x) * t, -(a.z + (b.z - a.z) * t)];
  }
  function toScreen(x, y, wy) {
    var cam = pn(); cam.updateMatrixWorld();
    var s = new th.Vec(x, wy, -y).project(cam), r = ht.domElement.getBoundingClientRect();
    return [r.left + (s.x + 1) / 2 * r.width, r.top + (1 - s.y) / 2 * r.height];
  }
  function modelPoints() {
    var out = [];
    try {
      var d = $e[activeSt()].data;
      (d.walls || []).forEach(function (w) { out.push(w[0], w[1], w[2], w[3]); });
      (d.rooms || []).forEach(function (r) { (r.pts || []).forEach(function (q) { out.push(q[0], q[1]); }); });
    } catch (e) { /* no data */ }
    return out;
  }
  function underPoints(m) {
    var a = assets[m.id], out = [];
    if (!a || a.kind !== "dxf") return out;
    var stride = Math.max(1, Math.ceil(a.lines.length / 4 / 20000));
    for (var i = 0; i < a.lines.length; i += 4 * stride) {
      var p = core.srcToWorld(m.t, [a.lines[i], a.lines[i + 1]]), q = core.srcToWorld(m.t, [a.lines[i + 2], a.lines[i + 3]]);
      out.push(p[0], p[1], q[0], q[1]);
    }
    return out;
  }
  function nearest(list, p, tol) {
    var best = null, bd = tol * tol;
    for (var i = 0; i + 1 < list.length; i += 2) {
      var dx = list[i] - p[0], dy = list[i + 1] - p[1], d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = [list[i], list[i + 1]]; }
    }
    return best;
  }

  /* ---------- calibration / alignment flow ---------- */
  var cur = { x: 0, y: 0, p: null, snap: false };
  var raf = 0;
  function flowActive() { return !!(flow && flow.picking); }
  function startFlow(type) {
    var st = activeSt(), m = metaOf(st);
    if (!m) return;
    if (m.locked) { toast("Underlay is locked — unlock it first"); return; }
    try { if (viewMode() !== "2d") Zl("2d"); } catch (e) { /* ignore */ }
    try { Vt("select"); } catch (e2) { /* ignore */ }
    flow = { type: type, st: st, step: 0, pts: [], picking: true, snapList: null, pair: [] };
    prepareSnaps();
    document.body.classList.add("ul-picking");
    try { ht.domElement.style.cursor = "crosshair"; } catch (e3) { /* ignore */ }
    ensureSvg(); loop(); refreshPanel(true);
  }
  function prepareSnaps() {
    if (!flow) return;
    var m = metaOf(flow.st);
    flow.model = modelPoints();
    flow.under = m ? underPoints(m) : [];
  }
  function endFlow(keepMsg) {
    if (flow && flow.picking) { document.body.classList.remove("ul-picking"); try { ht.domElement.style.cursor = ""; } catch (e) { /* ignore */ } }
    if (!keepMsg) flow = null;
    else flow.picking = false;
    cancelAnimationFrame(raf); raf = 0; drawSvg();
    refreshPanel(true);
  }
  function wantsModelSnap() { return flow && ((flow.type === "align" || flow.type === "refine") && flow.step % 2 === 1); }
  function snapCandidate(cx, cy, noSnap) {
    var y = floorY(flow.st), p = pickWorld(cx, cy, y);
    if (!p) return { p: null };
    var q = pickWorld(cx + 10, cy, y), tol = q ? Math.hypot(q[0] - p[0], q[1] - p[1]) * 1.2 : 0;
    if (!noSnap && tol > 0) {
      var s = nearest(wantsModelSnap() ? flow.model : flow.under, p, tol);
      if (s) return { p: s, snap: true };
    }
    return { p: p, snap: false };
  }
  function onMove(ev) {
    if (!flowActive()) return;
    var t = ev.target;
    if (t !== ht.domElement && !(jl && jl.domElement === t)) { cur.p = null; return; }
    var c = snapCandidate(ev.clientX, ev.clientY, ev.altKey);
    cur.p = c.p; cur.snap = !!c.snap;
  }
  function inCanvas(ev) { var t = ev.target; return t === ht.domElement || (typeof jl !== "undefined" && jl && jl.domElement === t); }
  function onDown(ev) {
    if (!flowActive() || ev.button !== 0 || !inCanvas(ev)) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    var c = snapCandidate(ev.clientX, ev.clientY, ev.altKey);
    if (c.p) onPoint(c.p);
  }
  function swallow(ev) { if (flowActive() && ev.button === 0 && inCanvas(ev)) { ev.stopImmediatePropagation(); ev.preventDefault(); } }
  function onKey(ev) {
    if (!flow) return;
    if (ev.key === "Escape") { ev.stopImmediatePropagation(); ev.preventDefault(); endFlow(false); toast("Cancelled"); }
  }
  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", swallow, true);
  window.addEventListener("click", swallow, true);
  window.addEventListener("dblclick", swallow, true);
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("keydown", onKey, true);

  function onPoint(p) {
    var st = flow.st, m = metaOf(st);
    if (!m) { endFlow(false); return; }
    if (flow.type === "scale") {
      flow.pts.push(p); flow.step = flow.pts.length;
      if (flow.pts.length === 2) { flow.picking = false; endFlowPicking(); }
    } else if (flow.type === "align") {
      if (flow.step === 0) { flow.from = p; flow.step = 1; prepareSnaps(); }
      else {
        var from = flow.from, to = p;
        edit(function () { var mm = rawMeta(st); var t2 = core.alignPoint(m.t, from, to); mm.t = t2; mm.aligned = true; });
        flow.anchor = to; flow.step = 2; flow.picking = false; endFlowPicking(true);
      }
    } else if (flow.type === "refine") {
      if (flow.step === 0) { flow.from = p; flow.step = 1; prepareSnaps(); }
      else {
        var a1 = flow.anchor, a2 = flow.from, b2 = p;
        var t3 = core.fitTwoPoints(m.t, a1, a2, a1, b2);
        if (!t3) { toast("The two points are too close together"); flow.step = 0; prepareSnaps(); }
        else {
          edit(function () { var mm = rawMeta(st); mm.t = t3; mm.aligned = true; });
          flow.step = 2; flow.picking = false; endFlowPicking(true);
        }
      }
    }
    drawSvg(); refreshPanel(true);
  }
  function endFlowPicking(keep) {
    document.body.classList.remove("ul-picking");
    try { ht.domElement.style.cursor = ""; } catch (e) { /* ignore */ }
    cancelAnimationFrame(raf); raf = 0;
    drawSvg(); refreshPanel(true);
  }
  function applyDistance(text) {
    var m = metaOf(flow.st); if (!m) return;
    var real = core.parseLength(text, "m");
    if (!real) { toast("Enter a distance such as 12.5 m or 3400 mm"); return; }
    var a = flow.pts[0], b = flow.pts[1], st = flow.st;
    var t2 = core.scaleFromPoints(m.t, a, b, real);
    if (!t2) { toast("The two points are identical"); return; }
    var before = core.dist(a, b);
    edit(function () { var mm = rawMeta(st); mm.t = t2; mm.calibrated = true; mm.scaleSource = "user"; mm.note = ""; });
    toast("Scale set · " + f1(before) + " m → " + f1(real) + " m");
    flow = { type: "scaled", st: st, step: 9, picking: false, pts: [] };
    drawSvg(); refreshPanel(true);
  }

  /* ---------- svg overlay for picked points ---------- */
  var svg = null;
  function ensureSvg() {
    if (svg) return;
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.id = "ul-svg";
    document.body.appendChild(svg);
  }
  function drawSvg() {
    if (!svg) return;
    if (!flow || !flow.picking && flow.step !== 2 && !(flow.type === "scale" && flow.pts.length)) { svg.innerHTML = ""; return; }
    var y = floorY(flow.st) + 0.03, h = "";
    var pts = (flow.pts || []).slice();
    if (flow.type !== "scale") { if (flow.from) pts = [flow.from]; if (flow.anchor && flow.step === 2) pts = [flow.anchor]; }
    var sc = pts.map(function (q) { return toScreen(q[0], q[1], y); });
    sc.forEach(function (q, i) {
      h += '<g><circle cx="' + q[0] + '" cy="' + q[1] + '" r="6" class="pt"/><path d="M' + (q[0] - 12) + " " + q[1] + "h24M" + q[0] + " " + (q[1] - 12) + 'v24" class="pt"/><text x="' + (q[0] + 10) + '" y="' + (q[1] - 9) + '">' + (flow.type === "scale" ? "AB"[i] : flow.type === "align" ? (flow.step === 2 ? "✓" : "1") : "2") + "</text></g>";
    });
    if (flow.picking && cur.p) {
      var c = toScreen(cur.p[0], cur.p[1], y);
      if (sc.length === 1 && flow.type === "scale") h += '<path d="M' + sc[0][0] + " " + sc[0][1] + "L" + c[0] + " " + c[1] + '" class="rb"/>';
      if (flow.type !== "scale" && flow.step === 1 && sc.length === 1) h += '<path d="M' + sc[0][0] + " " + sc[0][1] + "L" + c[0] + " " + c[1] + '" class="rb"/>';
      h += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + (cur.snap ? 9 : 4) + '" class="' + (cur.snap ? "snap" : "cur") + '"/>';
    }
    svg.innerHTML = h;
  }
  function loop() { cancelAnimationFrame(raf); var tick = function () { drawSvg(); if (flowActive()) raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); }

  /* ---------- panel ---------- */
  var css = document.createElement("style");
  css.id = "ul-css";
  css.textContent = [
    "#ul-panel{position:fixed;left:12px;top:96px;z-index:9001;width:292px;background:#fff;color:#1c2733;border:1px solid #d9e0e8;border-radius:12px;box-shadow:0 10px 30px rgba(15,27,43,.18);font:12.5px/1.4 ui-sans-serif,system-ui,sans-serif;padding:10px 12px 11px}",
    "#ul-panel .ulh{display:flex;align-items:center;gap:8px;margin-bottom:8px}#ul-panel .ulh b{font-size:13px}#ul-panel .ulst{background:#eef4fb;color:#24476e;border-radius:6px;padding:1px 7px;font-weight:700;font-size:11.5px}",
    "#ul-panel .ulx{margin-left:auto;border:0;background:none;font-size:18px;line-height:1;cursor:pointer;color:#5c6b7a}",
    "#ul-panel .muted{color:#5c6b7a}#ul-panel .small{font-size:11.5px}#ul-panel p{margin:4px 0}",
    "#ul-panel button.b{padding:6px 9px;border-radius:8px;border:1px solid #d5dbe3;background:#fff;color:#1c2733;font:inherit;font-weight:600;cursor:pointer}#ul-panel button.b:hover{background:#f3f6fa}",
    "#ul-panel button.b.main{background:#2f7de1;border-color:#2f7de1;color:#fff}#ul-panel button.b:disabled{opacity:.45;cursor:default}",
    "#ul-panel .row{display:flex;gap:6px;flex-wrap:wrap;margin:7px 0}#ul-panel .row>button{flex:1 1 auto}",
    "#ul-panel .kv{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:6px 0}#ul-panel .kv span:nth-child(odd){color:#5c6b7a}",
    "#ul-panel .w{background:#fff6e0;color:#7a5a12;border-radius:8px;padding:5px 8px;margin:6px 0;font-size:12px}#ul-panel .e{background:#fdecec;color:#8d1c1c;border-radius:8px;padding:5px 8px;margin:6px 0}",
    "#ul-panel .ok{color:#1f7a3a;font-weight:700}#ul-panel input[type=text]{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;font:inherit;margin:4px 0}",
    "#ul-panel .sl{display:flex;align-items:center;gap:8px;margin:6px 0}#ul-panel .sl input{flex:1}",
    "#ul-panel .chk{display:flex;gap:14px;margin:6px 0}#ul-panel .chk label{display:flex;gap:5px;align-items:center;cursor:pointer}",
    "#ul-panel .step{font-weight:700;color:#2f7de1}",
    "#ul-svg{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9000}#ul-svg .pt{fill:rgba(255,255,255,.7);stroke:#d6336c;stroke-width:2}#ul-svg path.pt{fill:none}#ul-svg text{font:700 13px ui-sans-serif,system-ui,sans-serif;fill:#d6336c;paint-order:stroke;stroke:#fff;stroke-width:3px}",
    "#ul-svg .rb{stroke:#d6336c;stroke-width:1.6;stroke-dasharray:5 4;fill:none}#ul-svg .snap{fill:none;stroke:#1f9d55;stroke-width:2.5}#ul-svg .cur{fill:#d6336c;opacity:.7}",
    "#ul-modal{position:fixed;inset:0;z-index:100002;background:rgba(15,27,43,.55);display:flex;align-items:center;justify-content:center;font:13px/1.45 ui-sans-serif,system-ui,sans-serif}",
    "#ul-modal .card{width:min(720px,calc(100% - 32px));max-height:calc(100vh - 40px);overflow:auto;background:#fff;color:#1c2733;border-radius:14px;padding:16px 18px 14px;box-shadow:0 18px 50px rgba(0,0,0,.3)}",
    "#ul-modal h2{margin:0 0 4px;font-size:16px}#ul-modal .muted{color:#5c6b7a}#ul-modal .grid{display:grid;grid-template-columns:1fr 300px;gap:14px;margin-top:8px}",
    "#ul-modal canvas{width:300px;height:220px;border:1px solid #e1e6ec;border-radius:10px;background:#fff;object-fit:contain}#ul-modal label{display:flex;gap:8px;align-items:center;margin:7px 0}",
    "#ul-modal input[type=number],#ul-modal input[type=text],#ul-modal select{padding:5px 8px;border:1px solid #d5dbe3;border-radius:8px;font:inherit;width:90px}",
    "#ul-modal .row{display:flex;gap:8px;margin-top:12px}#ul-modal button{flex:1;padding:8px 10px;border-radius:9px;border:1px solid #d5dbe3;background:#fff;color:#1c2733;font:inherit;font-weight:600;cursor:pointer}#ul-modal button.main{background:#2f7de1;border-color:#2f7de1;color:#fff}#ul-modal button:disabled{opacity:.5}",
    "#ul-modal .w{background:#fff6e0;color:#7a5a12;border-radius:8px;padding:5px 8px;margin:6px 0}#ul-modal .e{background:#fdecec;color:#8d1c1c;border-radius:8px;padding:6px 9px;margin:6px 0}"
  ].join("");
  document.documentElement.appendChild(css);

  function shield(el) { ["pointerdown", "keydown", "wheel", "click", "dblclick", "pointerup"].forEach(function (t) { el.addEventListener(t, function (ev) { ev.stopPropagation(); }); }); }
  function openPanel() { open = true; ensurePanel(); refreshPanel(true); }
  function closePanel() { if (flow && flow.picking) endFlow(false); open = false; var r = $("ul-panel"); if (r) r.remove(); panelSig = ""; }
  function ensurePanel() {
    var r = $("ul-panel");
    if (r) return r;
    r = document.createElement("div"); r.id = "ul-panel";
    shield(r);
    document.body.appendChild(r);
    return r;
  }
  function planSizeText(m) {
    var c = core.cornersWorld(m.t, m.rect);
    var w = core.dist(c[0], c[1]), h = core.dist(c[0], c[3]);
    return f1(w) + " × " + f1(h) + " m";
  }
  function scaleText(m) {
    if (m.kind === "dxf") return "1 drawing unit = " + (m.t.s >= 0.1 ? f1(m.t.s) + " m" : f1(m.t.s * 1000) + " mm");
    return "1 px = " + f1(m.t.s * 1000) + " mm";
  }
  function refreshPanel(force) {
    if (!open) return;
    if (!core) { loadCore().then(function () { refreshPanel(true); }); return; }
    var st = activeSt(), m = metaOf(st);
    var o = rawMeta(st);
    var sig = JSON.stringify([st, m && Object.assign({}, m, { opacity: 0 }), o && o.scaleSource, flow && [flow.type, flow.step, flow.st, flow.picking, flow.pts && flow.pts.length], missing[m && m.id] ? 1 : 0, !!(m && assets[m.id]), ver]);
    if (!force && sig === panelSig) return;
    panelSig = sig;
    var r = ensurePanel();
    var h = '<div class="ulh"><b>Floor plan underlay</b><span class="ulst">' + esc(st) + '</span><button class="ulx" id="ul-x" title="Close">×</button></div>';
    if (flow && flow.st === st) h += flowHtml(m);
    else if (!m) h += emptyHtml();
    else h += metaHtml(m, o);
    r.innerHTML = h;
    bindPanel(m);
  }
  function emptyHtml() {
    return '<p class="muted">Load an architectural floor plan for this storey and trace over it. PDF (one page), DXF, PNG or JPG.</p>'
      + '<div class="row"><button class="b main" id="ul-add">Choose file…</button></div>'
      + '<p class="muted small">DWG: export it as DXF or PDF from your CAD program first.</p>';
  }
  function metaHtml(m, o) {
    var a = assets[m.id];
    var h = '<div class="kv"><span>File</span><span>' + esc(m.name) + (m.kind === "pdf" ? " · p." + m.page : "") + "</span>"
      + "<span>Plan size</span><span>" + planSizeText(m) + "</span>"
      + "<span>Scale</span><span>" + esc(scaleText(m)) + (m.calibrated ? ' <span class="ok">✓ set</span>' : "") + "</span>"
      + "<span>Position</span><span>" + (m.aligned ? '<span class="ok">✓ aligned</span>' : "not aligned yet") + "</span>"
      + "<span>Stored</span><span>" + (a ? kb(m.bytes || 0) : "—") + "</span></div>";
    if (missing[m.id] && !a) h += '<div class="e">The picture of this underlay is not in this browser (the project was opened elsewhere). Use <b>Replace…</b> and load the file again.</div>';
    else if (!m.calibrated) h += '<div class="w">Scale is only a guess' + (o && o.scaleSource === "paper" ? " (from the sheet scale you gave)" : o && o.scaleSource === "units" ? " (from the DXF units)" : " (fitted to the building)") + ". Use <b>1 · Set scale</b> and give one real distance.</div>";
    if (m.note) h += '<div class="w">' + esc(m.note) + "</div>";
    var dis = m.locked ? " disabled" : "";
    h += '<div class="row"><button class="b main" id="ul-scale"' + dis + '>1 · Set scale</button><button class="b main" id="ul-align"' + dis + ">2 · Align</button></div>"
      + '<div class="sl"><span>Opacity</span><input type="range" id="ul-op" min="5" max="100" value="' + Math.round(m.opacity * 100) + '"><span id="ul-opv">' + Math.round(m.opacity * 100) + "%</span></div>"
      + '<div class="chk"><label><input type="checkbox" id="ul-vis"' + (m.visible ? " checked" : "") + "> Show</label><label><input type=\"checkbox\" id=\"ul-lock\"" + (m.locked ? " checked" : "") + "> Lock</label></div>"
      + '<div class="row"><button class="b" id="ul-rot"' + dis + '>Rotate 90°</button><button class="b" id="ul-rep"' + dis + '>Replace…</button><button class="b" id="ul-del"' + dis + ">Remove</button></div>"
      + '<p class="muted small">Ctrl+Z undoes scale / align / rotate. The picture is kept in this browser and embedded when you Save the project.</p>';
    return h;
  }
  function flowHtml(m) {
    var h = "", cancel = '<div class="row"><button class="b" id="ul-cancel">' + (flow.type === "aligned" || flow.step === 2 || flow.type === "scaled" ? "Done" : "Cancel (Esc)") + "</button></div>";
    var tip = '<p class="muted small">Wheel zooms, right-drag pans. Corners snap (hold Alt to switch snapping off).</p>';
    if (flow.type === "scale") {
      if (flow.pts.length === 0) h = '<p><span class="step">Set scale · 1/3</span><br>Click the first point <b>A</b> on the underlay — one end of a distance you know (a dimensioned wall, a grid line).</p>' + tip;
      else if (flow.pts.length === 1) h = '<p><span class="step">Set scale · 2/3</span><br>Click the second point <b>B</b>.</p>' + tip;
      else {
        var cur2 = flow.pts.length === 2 ? core.dist(flow.pts[0], flow.pts[1]) : 0;
        h = '<p><span class="step">Set scale · 3/3</span><br>Real distance between A and B:</p><input type="text" id="ul-dist" placeholder="e.g. 12.5 m or 3400 mm" autocomplete="off"><p class="muted small">Now measured on the underlay: ' + f1(cur2) + ' m (a guess). No unit = metres.</p><div class="row"><button class="b main" id="ul-dist-ok">Apply</button></div>';
      }
    } else if (flow.type === "scaled") {
      h = '<p class="ok">✓ Scale set.</p><p class="muted">Next: <b>2 · Align</b> so the underlay sits on the building.</p><div class="row"><button class="b main" id="ul-next-align">2 · Align</button></div>';
    } else if (flow.type === "align" || flow.type === "refine") {
      var tag = flow.type === "align" ? "Align" : "Second point pair";
      if (flow.step === 0) h = '<p><span class="step">' + tag + ' · 1/2</span><br>Click a point <b>on the underlay</b> that you also know in the model — e.g. a building corner.</p>' + tip;
      else if (flow.step === 1) h = '<p><span class="step">' + tag + ' · 2/2</span><br>Now click <b>the same point in the model</b> (wall and room corners snap).</p>' + tip;
      else if (flow.type === "align") h = '<p class="ok">✓ Moved so the points match.</p><p class="muted">If it is still rotated or slightly off, add a second point pair far from the first.</p><div class="row"><button class="b" id="ul-refine">Add 2nd point pair…</button></div>';
      else h = '<p class="ok">✓ Rotated / refined with the second pair.</p>';
    }
    return h + cancel;
  }
  function bindPanel(m) {
    var st = activeSt();
    var x = $("ul-x"); if (x) x.onclick = closePanel;
    if ($("ul-add")) $("ul-add").onclick = pickFile;
    if ($("ul-rep")) $("ul-rep").onclick = pickFile;
    if ($("ul-scale")) $("ul-scale").onclick = function () { startFlow("scale"); };
    if ($("ul-align")) $("ul-align").onclick = function () { startFlow("align"); };
    if ($("ul-next-align")) $("ul-next-align").onclick = function () { flow = null; startFlow("align"); };
    if ($("ul-refine")) $("ul-refine").onclick = function () { var anchor = flow.anchor; startFlow("refine"); if (flow) { flow.anchor = anchor; } };
    if ($("ul-cancel")) $("ul-cancel").onclick = function () { endFlow(false); };
    if ($("ul-dist")) { var inp = $("ul-dist"); inp.focus(); inp.onkeydown = function (ev) { if (ev.key === "Enter") applyDistance(inp.value); }; }
    if ($("ul-dist-ok")) $("ul-dist-ok").onclick = function () { applyDistance($("ul-dist").value); };
    if (!m) return;
    if ($("ul-op")) $("ul-op").oninput = function () {
      var v = +this.value / 100; $("ul-opv").textContent = Math.round(v * 100) + "%";
      quiet(function () { var mm = rawMeta(st); if (mm) mm.opacity = v; });
    };
    if ($("ul-vis")) $("ul-vis").onchange = function () { var v = this.checked; quiet(function () { var mm = rawMeta(st); if (mm) mm.visible = v; }); };
    if ($("ul-lock")) $("ul-lock").onchange = function () { var v = this.checked; quiet(function () { var mm = rawMeta(st); if (mm) mm.locked = v; }); refreshPanel(true); };
    if ($("ul-rot")) $("ul-rot").onclick = function () {
      var c = core.cornersWorld(m.t, m.rect), mid = [(c[0][0] + c[2][0]) / 2, (c[0][1] + c[2][1]) / 2];
      edit(function () { var mm = rawMeta(st); mm.t = core.rotateAbout(m.t, mid, 90); });
    };
    if ($("ul-del")) $("ul-del").onclick = function () { setMeta(st, null); toast("Underlay removed from " + st + " (Ctrl+Z brings it back)"); };
  }

  /* ---------- adding a file ---------- */
  function pickFile() {
    var inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".pdf,.dxf,.dwg,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";
    inp.id = "ul-file";
    inp.onchange = function () { var f = inp.files && inp.files[0]; if (f) addFile(f); };
    inp.style.display = "none"; document.body.appendChild(inp);
    inp.click();
    setTimeout(function () { if (inp.parentNode) inp.remove(); }, 60000);
  }
  function modal(html) {
    var r = $("ul-modal");
    if (!r) { r = document.createElement("div"); r.id = "ul-modal"; shield(r); document.body.appendChild(r); }
    r.innerHTML = '<div class="card">' + html + "</div>";
    return r;
  }
  function closeModal() { var r = $("ul-modal"); if (r) r.remove(); modalState = null; }
  function errModal(title, msg) {
    modal("<h2>" + esc(title) + '</h2><div class="e">' + msg + '</div><div class="row"><button type="button" id="ul-m-x">Close</button></div>');
    $("ul-m-x").onclick = closeModal;
  }

  function addFile(file, opts) {
    opts = opts || {};
    return loadCore().then(function () {
      var name = file.name || "file", ext = (name.match(/\.([a-z0-9]+)$/i) || [0, ""])[1].toLowerCase();
      if (!open) openPanel();
      if (file.size > MAX_FILE_MB * 1048576) { errModal("Underlay", esc(name) + " is " + Math.round(file.size / 1048576) + " MB. The limit is " + MAX_FILE_MB + " MB — export just the floor plan page."); return; }
      if (ext === "dwg") { errModal("DWG is not read in the browser", "<b>" + esc(name) + "</b> is a DWG (closed binary CAD format). The only open-source browser reader (LibreDWG as WebAssembly) is GPL-licensed and about 10 MB, so Jarvis does not ship it.<br><br>Please export the floor plan from your CAD program as <b>DXF</b> (ASCII, any release) or as <b>PDF</b>, then load that file."); return; }
      if (ext === "pdf") return addPdf(file, opts);
      if (ext === "dxf") return addDxf(file, opts);
      if (ext === "png" || ext === "jpg" || ext === "jpeg") return addImage(file, opts);
      errModal("Underlay", "Unsupported file type <b>." + esc(ext || "?") + "</b>. Use PDF, DXF, PNG or JPG.");
    });
  }

  function newId() { return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function buildingBox() {
    try {
      var d = $e[activeSt()].data, xs = [], ys = [];
      (d.walls || []).forEach(function (w) { xs.push(w[0], w[2]); ys.push(w[1], w[3]); });
      (d.rooms || []).forEach(function (r) { (r.pts || []).forEach(function (q) { xs.push(q[0]); ys.push(q[1]); }); });
      if (!xs.length) return null;
      return [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
    } catch (e) { return null; }
  }
  /* first placement: true scale when known, else fitted into the building; centred on the building */
  function firstTransform(rect, mPerUnit) {
    var bb = buildingBox() || [0, 0, 60, 30];
    var cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, rw = rect[2] - rect[0], rh = rect[3] - rect[1];
    var s = mPerUnit || Math.min((bb[2] - bb[0]) / rw, (bb[3] - bb[1]) / rh) * 0.95;
    return core.makeTransform({ s: s, rot: 0, ox: cx - s * (rect[0] + rw / 2), oy: cy - s * (rect[1] + rh / 2) });
  }

  function keyWhite(cv) {
    var ctx = cv.getContext("2d"), im = ctx.getImageData(0, 0, cv.width, cv.height), d = im.data;
    for (var i = 0; i < d.length; i += 4) {
      var mn = Math.min(d[i], d[i + 1], d[i + 2]), a = 255 - mn;
      if (a <= 2) { d[i + 3] = 0; continue; }
      var k = 255 / a;
      d[i] = Math.max(0, Math.min(255, 255 - (255 - d[i]) * k));
      d[i + 1] = Math.max(0, Math.min(255, 255 - (255 - d[i + 1]) * k));
      d[i + 2] = Math.max(0, Math.min(255, 255 - (255 - d[i + 2]) * k));
      d[i + 3] = a;
    }
    ctx.putImageData(im, 0, 0);
  }
  function encode(cv, keyed) { return keyed ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", 0.85); }
  /* render() draws the source into a canvas of the given pixel size; shrinks until the stored picture fits the budget */
  function fitStore(render, w, h, keyed) {
    var notes = [], url, bytes, cv;
    for (var guard = 0; guard < 8; guard++) {
      cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      return render(cv, w, h).then(function () {
        if (keyed) keyWhite(cv);
        url = encode(cv, keyed); bytes = core.dataUrlBytes(url);
        if (bytes <= core.BYTES.asset) return { url: url, w: w, h: h, bytes: bytes, notes: notes };
        var nx = core.shrinkStep(w, h, 800);
        if (!nx) { notes.push("The picture is still " + kb(bytes) + " at " + w + "×" + h + " px — consider a simpler PDF page."); return { url: url, w: w, h: h, bytes: bytes, notes: notes }; }
        notes.push("Reduced to " + nx.w + "×" + nx.h + " px to fit browser storage.");
        return fitStore(render, nx.w, nx.h, keyed).then(function (r) { r.notes = notes.concat(r.notes); return r; });
      });
    }
  }

  function commit(st, meta, asset) {
    assets[meta.id] = asset; delete missing[meta.id]; delete rt[meta.id];
    var first = rawMeta(st);
    return putAsset(asset).then(function () {
      meta.bytes = asset.kind === "dxf" ? core.linesBytes(asset.lines) : core.dataUrlBytes(asset.url);
      edit(function () { var p = proj(); if (!p.underlays) p.underlays = {}; p.underlays[st] = meta; });
      if (first && first.id && first.id !== meta.id) { delete assets[first.id]; dropMesh(first.id); delete rt[first.id]; }
      try { if (viewMode() !== "2d" && false) Zl("2d"); } catch (e) { /* ignore */ }
      flow = null; ver++; lastSig = ""; sync(); refreshPanel(true);
      var tot = 0; Object.keys(allMeta()).forEach(function (k) { tot += (allMeta()[k].bytes | 0); });
      if (tot > core.BYTES.warnAll) toast("Underlays now total " + kb(tot) + " — the saved project file gets large");
      return meta;
    });
  }

  /* ----- PDF ----- */
  function loadPdfjs() {
    if (pdfjs) return Promise.resolve(pdfjs);
    return import("./vendor/pdfjs/pdf.min.mjs?v=1").then(function (m) {
      m.GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs/pdf.worker.min.mjs?v=1", document.baseURI).href;
      pdfjs = m; return m;
    });
  }
  function addPdf(file, opts) {
    modal("<h2>Underlay · PDF</h2><p class=muted>" + esc(file.name) + " · " + kb(file.size) + "</p><p>Reading the PDF…</p>");
    return Promise.all([loadPdfjs(), file.arrayBuffer()]).then(function (a) {
      return a[0].getDocument({ data: a[1], useSystemFonts: true }).promise;
    }).then(function (pdf) {
      var st = activeSt();
      var state = modalState = { kind: "pdf", pdf: pdf, page: Math.min(Math.max(1, opts.page || 1), pdf.numPages), denom: opts.denom || 0, key: opts.keyWhite !== false, file: file };
      var h = "<h2>Underlay · PDF</h2><p class=muted>" + esc(file.name) + " · " + pdf.numPages + " page" + (pdf.numPages === 1 ? "" : "s") + " · for storey <b>" + esc(st) + "</b></p>"
        + '<div class="grid"><div>'
        + '<label>Page <input type="number" id="ul-pg" min="1" max="' + pdf.numPages + '" value="' + state.page + '"> of ' + pdf.numPages + "</label>"
        + '<label>Sheet scale 1: <input type="number" id="ul-den" min="0" step="10" value="' + (state.denom || "") + '" placeholder="optional"></label>'
        + '<p class="muted small">If the sheet is printed at a known scale (1:100, 1:50) the underlay starts at about the right size. You calibrate it with two clicks afterwards either way.</p>'
        + '<label><input type="checkbox" id="ul-key"' + (state.key ? " checked" : "") + '> White background transparent</label>'
        + '<div id="ul-m-info" class="muted small"></div></div><canvas id="ul-prev"></canvas></div>'
        + '<div class="row"><button type="button" id="ul-m-x">Cancel</button><button type="button" class="main" id="ul-m-ok">Add underlay</button></div>';
      modal(h);
      $("ul-m-x").onclick = closeModal;
      var prev = function () {
        state.page = Math.min(pdf.numPages, Math.max(1, +$("ul-pg").value || 1));
        pdf.getPage(state.page).then(function (pg) {
          var vp0 = pg.getViewport({ scale: 1 }), f = core.fitRaster(vp0.width, vp0.height, 600), vp = pg.getViewport({ scale: f.pxPerPt });
          var cv = $("ul-prev"); if (!cv) return;
          cv.width = vp.width; cv.height = vp.height;
          $("ul-m-info").textContent = "Sheet " + Math.round(vp0.width / 72 * 25.4) + " × " + Math.round(vp0.height / 72 * 25.4) + " mm";
          return pg.render({ canvasContext: cv.getContext("2d"), viewport: vp, background: "#ffffff" }).promise;
        }).catch(function (e) { var i = $("ul-m-info"); if (i) i.textContent = "Preview failed: " + (e && e.message); });
      };
      $("ul-pg").onchange = prev; prev();
      $("ul-m-ok").onclick = function () {
        state.denom = +$("ul-den").value || 0; state.key = $("ul-key").checked; state.page = Math.min(pdf.numPages, Math.max(1, +$("ul-pg").value || 1));
        $("ul-m-ok").disabled = true; $("ul-m-ok").textContent = "Rendering…";
        finishPdf(state, st).then(closeModal, function (e) { errModal("Underlay", "Could not render the page: " + esc(e && e.message)); });
      };
      if (opts.auto) { $("ul-m-ok").click(); }
    }).catch(function (e) { errModal("Underlay · PDF", "Could not read " + esc(file.name) + ": " + esc((e && e.message) || e) + ". Password-protected or damaged PDFs cannot be used."); });
  }
  function finishPdf(state, st) {
    return state.pdf.getPage(state.page).then(function (pg) {
      var vp0 = pg.getViewport({ scale: 1 }), f = core.fitRaster(vp0.width, vp0.height, RASTER_LONG);
      var render = function (cv, w, h) { return pg.render({ canvasContext: cv.getContext("2d"), viewport: pg.getViewport({ scale: w / vp0.width }), background: "#ffffff" }).promise; };
      return fitStore(render, f.w, f.h, state.key).then(function (r) {
        var pxPerPt = r.w / vp0.width, mpp = state.denom ? core.pdfMetersPerPx(pxPerPt, state.denom) : null;
        var rect = [0, 0, r.w, r.h];
        var meta = { id: newId(), kind: "pdf", name: state.file.name, page: state.page, rect: rect, t: firstTransform(rect, mpp), calibrated: false, aligned: false, opacity: 0.6, visible: true, locked: false, scaleSource: mpp ? "paper" : "fit", note: r.notes.join(" ") };
        return commit(st, meta, { id: meta.id, kind: "raster", mime: state.key ? "image/png" : "image/jpeg", url: r.url, w: r.w, h: r.h });
      });
    });
  }

  /* ----- image ----- */
  function addImage(file, opts) {
    var st = activeSt();
    var url = URL.createObjectURL(file), img = new Image();
    return new Promise(function (res) {
      img.onload = function () {
        var h = "<h2>Underlay · image</h2><p class=muted>" + esc(file.name) + " · " + img.naturalWidth + "×" + img.naturalHeight + " px · for storey <b>" + esc(st) + '</b></p><div class="grid"><div>'
          + '<label><input type="checkbox" id="ul-key"' + (opts.keyWhite ? " checked" : "") + '> White background transparent</label>'
          + '<p class="muted small">The size is a guess; calibrate it with two clicks afterwards.</p></div><canvas id="ul-prev"></canvas></div>'
          + '<div class="row"><button type="button" id="ul-m-x">Cancel</button><button type="button" class="main" id="ul-m-ok">Add underlay</button></div>';
        modal(h);
        var pc = $("ul-prev"); pc.width = 300; pc.height = Math.round(300 * img.naturalHeight / img.naturalWidth); pc.getContext("2d").drawImage(img, 0, 0, pc.width, pc.height);
        $("ul-m-x").onclick = function () { URL.revokeObjectURL(url); closeModal(); };
        $("ul-m-ok").onclick = function () {
          var key = $("ul-key").checked, k = Math.min(1, RASTER_LONG / Math.max(img.naturalWidth, img.naturalHeight));
          var render = function (cv, w, hh) { cv.getContext("2d").fillStyle = "#fff"; cv.getContext("2d").fillRect(0, 0, w, hh); cv.getContext("2d").drawImage(img, 0, 0, w, hh); return Promise.resolve(); };
          fitStore(render, Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k), key).then(function (r) {
            var rect = [0, 0, r.w, r.h];
            var meta = { id: newId(), kind: "image", name: file.name, page: 0, rect: rect, t: firstTransform(rect, null), calibrated: false, aligned: false, opacity: 0.6, visible: true, locked: false, scaleSource: "fit", note: r.notes.join(" ") };
            return commit(st, meta, { id: meta.id, kind: "raster", mime: key ? "image/png" : "image/jpeg", url: r.url, w: r.w, h: r.h });
          }).then(function () { URL.revokeObjectURL(url); closeModal(); res(); }, function (e) { errModal("Underlay", "Could not use the image: " + esc(e && e.message)); res(); });
        };
        if (opts.auto) $("ul-m-ok").click();
      };
      img.onerror = function () { errModal("Underlay", "Could not read " + esc(file.name) + " as an image."); res(); };
      img.src = url;
    });
  }

  /* ----- DXF ----- */
  function addDxf(file, opts) {
    var st = activeSt();
    return file.text().then(function (text) {
      var r = core.parseDxf(text);
      if (!r.ok) { errModal("Underlay · DXF", esc(r.error)); return; }
      var g = core.guessDxfUnit(r);
      var b = r.bbox, c = r.core, area = function (q) { return (q[2] - q[0]) * (q[3] - q[1]); };
      var rect = area(b) <= 4 * area(c) ? b.slice() : (function () { var px = (c[2] - c[0]) * 0.03, py = (c[3] - c[1]) * 0.03; return [c[0] - px, c[1] - py, c[2] + px, c[3] + py]; })();
      var unitOpts = [["0.001", "mm"], ["0.01", "cm"], ["1", "m"], ["0.0254", "inch"], ["0.3048", "feet"]];
      var sel = String(g.f);
      var h = "<h2>Underlay · DXF</h2><p class=muted>" + esc(file.name) + " · " + r.segments.toLocaleString("en-US") + " line segments from " + r.entities.toLocaleString("en-US") + " entities" + (r.skipped ? " (" + r.skipped + " text/hatch/other skipped)" : "") + " · for storey <b>" + esc(st) + '</b></p><div class="grid"><div>'
        + '<label>Drawing units <select id="ul-un">' + unitOpts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === sel ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>"
        + '<div class="muted small" id="ul-un-info"></div>'
        + (g.guessed ? '<div class="w">The file does not say its units — guessed from the size. Check the plan size above, or calibrate with two clicks afterwards.</div>' : "")
        + '</div><canvas id="ul-prev"></canvas></div><div class="row"><button type="button" id="ul-m-x">Cancel</button><button type="button" class="main" id="ul-m-ok">Add underlay</button></div>';
      modal(h);
      var pc = $("ul-prev"), aspect = (rect[2] - rect[0]) / (rect[3] - rect[1]);
      pc.width = 600; pc.height = Math.max(40, Math.round(600 / aspect)); drawLines(pc, r.lines, rect, "#27374a", 1);
      var info = function () { var f = +$("ul-un").value; $("ul-un-info").textContent = "Drawing size ≈ " + f1((rect[2] - rect[0]) * f) + " × " + f1((rect[3] - rect[1]) * f) + " m"; };
      $("ul-un").onchange = info; info();
      $("ul-m-x").onclick = closeModal;
      $("ul-m-ok").onclick = function () {
        var f = +$("ul-un").value;
        var q = core.roundLines(r.lines, f <= 0.001 ? 0.1 : f <= 0.01 ? 0.01 : 0.001), dec = core.decimateLines(q, core.BYTES.asset), notes = [];
        if (dec.dropped) notes.push("The DXF is very detailed: " + dec.dropped.toLocaleString("en-US") + " of " + (q.length / 4).toLocaleString("en-US") + " segments (the shortest) were left out to fit browser storage.");
        var meta = { id: newId(), kind: "dxf", name: file.name, page: 0, rect: rect, t: firstTransform(rect, f), calibrated: false, aligned: false, opacity: 0.7, visible: true, locked: false, scaleSource: g.guessed && f === g.f ? "fit" : "units", note: notes.join(" ") };
        if (!g.guessed || f !== g.f) meta.scaleSource = "units";
        commit(st, meta, { id: meta.id, kind: "dxf", lines: dec.lines, rect: rect }).then(closeModal);
      };
      if (opts.auto) $("ul-m-ok").click();
    });
  }

  /* ---------- project save/load glue ---------- */
  function wrapGlobals() {
    try {
      if (typeof projBlob === "function" && !projBlob.__ul) {
        var pb = projBlob; window.projBlob = function () { var o = pb.apply(this, arguments); try { delete o.underlayAssets; } catch (e) { /* ignore */ } return o; }; window.projBlob.__ul = 1;
      }
      if (typeof Vw === "function" && !Vw.__ul) {
        var vw = Vw;
        window.Vw = function () {
          var o = vw.apply(this, arguments);
          try {
            if (window.__ulEmbed && o && o.underlays) {
              var emb = {};
              Object.keys(o.underlays).forEach(function (k) { var u = o.underlays[k]; if (u && u.id && assets[u.id]) emb[u.id] = assets[u.id]; });
              if (Object.keys(emb).length) o.underlayAssets = emb;
            }
          } catch (e) { /* ignore */ }
          return o;
        };
        window.Vw.__ul = 1;
      }
      if (typeof Gw === "function" && !Gw.__ul) {
        var gw = Gw;
        window.Gw = function () { window.__ulEmbed = 1; try { return gw.apply(this, arguments); } finally { window.__ulEmbed = 0; } };
        window.Gw.__ul = 1;
        var sb = $("savebtn"); if (sb) sb.onclick = window.Gw;
      }
      if (typeof Rv === "function" && !Rv.__ul) {
        var rv = Rv;
        window.Rv = function () { var r = rv.apply(this, arguments); try { adoptEmbedded(); } catch (e) { /* ignore */ } return r; };
        window.Rv.__ul = 1;
      }
      if (typeof Be === "function" && !Be.__ul) {
        var be = Be;
        window.Be = function () { var r = be.apply(this, arguments); try { sync(); } catch (e) { console.error(e); } return r; };
        window.Be.__ul = 1;
      }
    } catch (e) { console.error(e); }
  }
  function adoptEmbedded() {
    var p = proj();
    if (!p || !p.underlayAssets) return;
    Object.keys(p.underlayAssets).forEach(function (id) { var rec = p.underlayAssets[id]; if (rec && rec.id) { assets[id] = rec; delete missing[id]; delete rt[id]; putAsset(rec); } });
    delete p.underlayAssets;
    ver++; lastSig = ""; sync();
  }

  /* ---------- Jarvis ---------- */
  function report() {
    var out = [], p = proj();
    if (!core) return { error: "underlay module still loading" };
    var ul = (p && p.underlays) || {};
    Object.keys(ul).forEach(function (sid) {
      var m = core.sanitizeMeta(ul[sid]);
      if (!m) return;
      var c = core.cornersWorld(m.t, m.rect);
      out.push({
        storey: sid, file: m.name, kind: m.kind, page: m.kind === "pdf" ? m.page : undefined, visible: m.visible, locked: m.locked, opacity: Math.round(m.opacity * 100) / 100,
        scale_calibrated: m.calibrated, aligned_to_building: m.aligned, scale_source: ul[sid].scaleSource || null,
        size_m: [Math.round(core.dist(c[0], c[1]) * 10) / 10, Math.round(core.dist(c[0], c[3]) * 10) / 10],
        picture_in_browser: !!assets[m.id], note: m.note || undefined
      });
    });
    return { storeys_with_underlay: out.length, underlays: out, active_storey: activeSt(), hint: out.length ? "An underlay is a tracing aid only: never take dimensions from it unless scale_calibrated is true." : "No floor plan underlay loaded. The user can load one via File ▾ → Floor plan underlay…" };
  }
  window.JarvisUnderlay = { pick: function (cx, cy) { return th ? pickWorld(cx, cy, floorY(activeSt())) : null; }, open: openPanel, close: closePanel, addFile: addFile, report: report, sync: function () { lastSig = ""; sync(); }, state: function () { return { flow: flow && { type: flow.type, step: flow.step, pts: flow.pts, from: flow.from, anchor: flow.anchor }, assets: Object.keys(assets), meshes: Object.keys(meshes), missing: Object.keys(missing) }; } };

  /* ---------- menu + boot ---------- */
  function addMenuItem() {
    var pop = $("uimenu-file");
    if (!pop || $("uiunderlay")) return !!pop;
    var b = document.createElement("button");
    b.type = "button"; b.id = "uiunderlay"; b.textContent = "Floor plan underlay…"; b.title = "Load a PDF / DXF / image floor plan as a tracing underlay for the active storey";
    b.onclick = function () { openPanel(); try { document.body.click(); } catch (e) { /* ignore */ } };
    var anchor = $("uiifc");
    pop.insertBefore(b, anchor ? anchor.nextSibling : pop.children[1] || null);
    return true;
  }
  function boot() {
    loadCore().then(function () {
      var tries = 0;
      (function again() { wrapGlobals(); if ((typeof Be === "function" && Be.__ul) || ++tries > 60) { adoptEmbedded(); sync(); return; } setTimeout(again, 250); })();
    });
    var n = 0;
    (function menu() { if (addMenuItem() || ++n > 40) return; setTimeout(menu, 250); })();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
