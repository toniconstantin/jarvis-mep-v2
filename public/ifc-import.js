/* In-app IFC import (Phase 2 · item 2, part 1).
   File ▾ → Import IFC…, the Import step, the start card, or drop an .ifc anywhere.
   The IFC is parsed in a module worker (public/ifc/worker.js, web-ifc WASM vendored under public/vendor/web-ifc)
   into the same jarvis-building/1 file scripts/ifc2jarvis.py writes. Preview → Accept stores it like
   "Import building…" (checkpoint of the current project first); "Undo import" restores the previous
   building and project. */
(function () {
  var KEY = "jarvis-building";
  var UNDO = "jarvis-ifc-undo";
  var DONE = "jarvis-ifc-imported";
  var WORKER = "ifc/worker.js?v=1";
  var MAX_MB = 400;
  var job = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"; }); }
  function toast(m) { try { if (typeof me === "function") { me(m); return; } } catch (e) { /* no app */ } try { console.info(m); } catch (e2) { /* ignore */ } }
  function fmt(n) { return Math.round(n).toLocaleString("de-DE"); }
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { sessionStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function ssDel(k) { try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ } }

  var css = document.createElement("style");
  css.id = "ifc-imp-css";
  css.textContent = [
    "#ifc-imp{position:fixed;inset:0;z-index:100002;background:rgba(15,27,43,.55);display:flex;align-items:center;justify-content:center;font:13px/1.45 ui-sans-serif,system-ui,sans-serif}",
    "#ifc-imp .card{width:min(760px,calc(100% - 32px));max-height:calc(100vh - 40px);overflow:auto;background:#fff;color:#1c2733;border-radius:14px;padding:16px 18px 14px;box-shadow:0 18px 50px rgba(0,0,0,.3)}",
    "#ifc-imp h2{margin:0 0 4px;font-size:16px}#ifc-imp .muted{color:#5c6b7a}#ifc-imp .bar{height:8px;border-radius:6px;background:#e6ebf1;overflow:hidden;margin:10px 0 6px}",
    "#ifc-imp .bar i{display:block;height:100%;width:0;background:#2f7de1;transition:width .2s}#ifc-imp .row{display:flex;gap:8px;margin-top:12px}",
    "#ifc-imp button{flex:1;padding:8px 10px;border-radius:9px;border:1px solid #d5dbe3;background:#fff;color:#1c2733;font:inherit;font-weight:600;cursor:pointer}",
    "#ifc-imp button.main{background:#2f7de1;border-color:#2f7de1;color:#fff}#ifc-imp button:disabled{opacity:.5;cursor:default}",
    "#ifc-imp .grid{display:grid;grid-template-columns:1fr 300px;gap:14px}#ifc-imp table{border-collapse:collapse;width:100%;font-size:12px}",
    "#ifc-imp td,#ifc-imp th{padding:3px 6px;border-bottom:1px solid #edf0f4;text-align:right}#ifc-imp td:first-child,#ifc-imp th:first-child{text-align:left}",
    "#ifc-imp tr.on td{background:#eef5ff}#ifc-imp tr[data-s]{cursor:pointer}#ifc-imp canvas{width:300px;height:220px;border:1px solid #e1e6ec;border-radius:10px;background:#fafbfd}",
    "#ifc-imp ul.f{list-style:none;margin:8px 0 0;padding:0}#ifc-imp ul.f li{padding:5px 8px;border-radius:8px;margin:0 0 4px;font-size:12px}",
    "#ifc-imp li.error{background:#fdecec;color:#8d1c1c}#ifc-imp li.warn{background:#fff6e0;color:#7a5a12}#ifc-imp li.info{background:#eef4fb;color:#24476e}",
    "#ifc-imp li b{font-weight:700;margin-right:6px}#ifc-imp label.nm{display:flex;gap:8px;align-items:center;margin:8px 0}#ifc-imp label.nm input{flex:1;padding:6px 8px;border:1px solid #d5dbe3;border-radius:8px;font:inherit}",
    "#ifc-imp .tot{font-size:14px;margin:4px 0 8px}#ifc-imp .tot b{font-size:15px}",
    "#ifc-drop{position:fixed;inset:0;z-index:100003;background:rgba(47,125,225,.18);border:3px dashed #2f7de1;display:none;align-items:center;justify-content:center;pointer-events:none;font:600 20px ui-sans-serif,system-ui,sans-serif;color:#0f3f7a}",
    "#ifc-drop.on{display:flex}#ifc-drop span{background:#fff;padding:14px 22px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.2)}",
    "#ifc-banner{position:fixed;left:50%;top:96px;transform:translateX(-50%);z-index:9000;background:#fff;color:#1c2733;border:1px solid #cfe0f5;border-left:4px solid #2fa84f;border-radius:10px;padding:7px 10px;box-shadow:0 8px 24px rgba(0,0,0,.15);font:12.5px/1.4 ui-sans-serif,system-ui,sans-serif;display:flex;gap:8px;align-items:center;max-width:calc(100% - 40px)}",
    "#ifc-banner button{padding:4px 9px;border-radius:7px;border:1px solid #d5dbe3;background:#fff;font:inherit;font-weight:600;cursor:pointer}#ifc-banner button.x{border:0;font-size:15px;padding:2px 6px}"
  ].join("");
  document.documentElement.appendChild(css);

  /* ---------- worker ---------- */
  function runInline(buf, name, opts, onProg) {
    return import("./ifc/importCore.js?v=1").then(function (m) { return m.runImport(buf, name, opts, onProg); });
  }
  function run(file, opts, onProg) {
    return file.arrayBuffer().then(function (buf) {
      return new Promise(function (resolve, reject) {
        var w;
        try { w = new Worker(WORKER, { type: "module" }); } catch (e) { w = null; }
        if (!w) { runInline(buf, file.name, opts, onProg).then(resolve, reject); return; }
        job = { worker: w, reject: reject };
        var started = false;
        w.onmessage = function (ev) {
          var d = ev.data || {};
          started = true;
          if (d.type === "progress") onProg(d);
          else if (d.type === "done") { w.terminate(); job = null; resolve(d); }
          else if (d.type === "error") { w.terminate(); job = null; reject(new Error(d.error)); }
        };
        w.onerror = function (e) {
          w.terminate(); job = null;
          if (!started) {
            // module workers unavailable (old browser / CSP): parse on the main thread instead
            file.arrayBuffer().then(function (b2) { return runInline(b2, file.name, opts, onProg); }).then(resolve, reject);
          } else reject(new Error((e && e.message) || "IFC worker failed"));
        };
        w.postMessage({ type: "import", buffer: buf, fileName: file.name, opts: opts }, [buf]);
      });
    });
  }

  /* ---------- modal ---------- */
  function modal(html) {
    var root = $("ifc-imp");
    if (!root) {
      root = document.createElement("div");
      root.id = "ifc-imp";
      ["pointerdown", "keydown", "wheel"].forEach(function (t) { root.addEventListener(t, function (ev) { ev.stopPropagation(); }); });
      (document.body || document.documentElement).appendChild(root);
    }
    root.innerHTML = '<div class="card">' + html + "</div>";
    return root;
  }
  function closeModal() { var r = $("ifc-imp"); if (r) r.remove(); }

  function progressView(file) {
    modal('<h2>Import IFC</h2><p class="muted">' + esc(file.name) + " · " + (file.size / 1048576).toFixed(1) + ' MB</p><div class="bar"><i id="ifc-pb"></i></div><p id="ifc-ph" class="muted">Starting…</p><div class="row"><button type="button" id="ifc-cancel">Cancel</button></div>');
    $("ifc-cancel").onclick = function () {
      if (job) { try { job.worker.terminate(); } catch (e) { /* ignore */ } var rj = job.reject; job = null; rj(new Error("cancelled")); }
      closeModal();
    };
  }
  function onProg(p) {
    var pb = $("ifc-pb"), ph = $("ifc-ph");
    if (pb && p.pct != null) pb.style.width = Math.max(2, Math.min(100, p.pct)) + "%";
    if (ph && p.phase) ph.textContent = p.phase + "…";
  }

  function importFile(file, opts) {
    opts = opts || {};
    if (!file) return;
    if (!/\.ifc$/i.test(file.name)) { toast("Choose an .ifc file (IFC2x3 / IFC4)"); return; }
    if (file.size > MAX_MB * 1048576) { modal('<h2>Import IFC</h2><ul class="f"><li class="error"><b>IFC-TOO-LARGE</b>' + esc(file.name) + " is " + Math.round(file.size / 1048576) + " MB. The browser import handles up to " + MAX_MB + ' MB; export the architecture model only (no MEP/furniture) or split it.</li></ul><div class="row"><button type="button" id="ifc-x">Close</button></div>'); $("ifc-x").onclick = closeModal; return; }
    progressView(file);
    run(file, opts, onProg).then(function (res) { preview(file, res); }, function (err) {
      if (err && err.message === "cancelled") return;
      modal('<h2>Import IFC</h2><ul class="f"><li class="error"><b>IFC-PARSE</b>Could not read ' + esc(file.name) + ": " + esc(err && err.message) + '</li></ul><div class="row"><button type="button" id="ifc-x">Close</button></div>');
      $("ifc-x").onclick = closeModal;
    });
  }

  function drawPlan(cv, block) {
    var ctx = cv.getContext("2d");
    var W = cv.width = 600, H = cv.height = 440;
    ctx.clearRect(0, 0, W, H);
    if (!block) return;
    var xs = [], ys = [];
    (block.outline || []).forEach(function (o) { o.outer.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
    block.rooms.forEach(function (r) { r.pts.forEach(function (p) { xs.push(p[0]); ys.push(p[1]); }); });
    if (!xs.length) return;
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var s = Math.min((W - 30) / (maxX - minX || 1), (H - 30) / (maxY - minY || 1));
    var X = function (x) { return 15 + (x - minX) * s + ((W - 30) - (maxX - minX) * s) / 2; };
    var Y = function (y) { return H - 15 - (y - minY) * s - ((H - 30) - (maxY - minY) * s) / 2; };
    var path = function (pts) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); }); ctx.closePath(); };
    (block.outline || []).forEach(function (o) { path(o.outer); ctx.fillStyle = "#eef1f5"; ctx.fill(); });
    var col = { supply: "rgba(47,125,225,.18)", extract: "rgba(240,196,0,.25)", none: "rgba(140,150,160,.12)" };
    block.rooms.forEach(function (r) { path(r.pts); ctx.fillStyle = col[r.needs] || col.none; ctx.fill(); ctx.strokeStyle = "#8aa0b8"; ctx.lineWidth = 1; ctx.stroke(); });
    ctx.strokeStyle = "#1c2733";
    (block.walls || []).forEach(function (w) { ctx.lineWidth = w[4] === 1 ? 1 : 1.6; ctx.beginPath(); ctx.moveTo(X(w[0]), Y(w[1])); ctx.lineTo(X(w[2]), Y(w[3])); ctx.stroke(); });
    ctx.fillStyle = "#c0392b";
    (block.doors || []).forEach(function (d) { ctx.fillRect(X(d.x) - 2, Y(d.y) - 2, 4, 4); });
    ctx.fillStyle = "#24476e"; ctx.font = "10px ui-sans-serif,system-ui"; ctx.textAlign = "center";
    if (s > 6) block.rooms.forEach(function (r) { ctx.fillText(r.no || "", X(r.c[0]), Y(r.c[1]) + 3); });
  }

  function preview(file, res) {
    var b = res.building, rep = res.report || {}, st = rep.stats || {}, f = rep.findings || [];
    var order = { error: 0, warn: 1, info: 2 };
    f.sort(function (a, c) { return order[a.sev] - order[c.sev]; });
    var fl = f.map(function (x) { return '<li class="' + esc(x.sev) + '"><b>' + esc(x.code) + "</b>" + esc(x.text) + "</li>"; }).join("");
    var check = b ? (window.__previewBuildingText ? window.__previewBuildingText(JSON.stringify(b)) : { ok: true }) : null;
    if (check && !check.ok) fl = '<li class="error"><b>IFC-INVALID</b>' + esc(check.error) + "</li>" + fl;
    var ms = rep.timing ? (rep.timing.totalMs / 1000).toFixed(1) + " s" : "";
    var rows = b ? b.storeys.map(function (s, i) {
      var bl = s.block, ar = bl.rooms.reduce(function (a, r) { return a + r.area; }, 0);
      return '<tr data-s="' + i + '"><td><b>' + esc(s.id) + "</b> <span class=muted>" + esc(s.ifcName) + "</span></td><td>" + s.table.OKFF.toFixed(2) + "</td><td>" + bl.rooms.length + "</td><td>" + fmt(ar) + "</td><td>" + bl.walls.length + "</td><td>" + bl.doors.length + "</td><td>" + (s.table.UK_ceiling - s.table.OKFF).toFixed(2) + (s.table.assumed.length ? "*" : "") + "</td></tr>";
    }).join("") : "";
    var canAccept = !!(b && (!check || check.ok));
    var html = '<h2>Import IFC — preview</h2><p class="muted">' + esc(rep.fileName || file.name) + " · " + esc(rep.ifcSchema || "") + " · " + (file.size / 1048576).toFixed(1) + " MB · parsed in " + ms + " (web-ifc, in this browser)</p>";
    if (b) {
      html += '<label class="nm">Name <input id="ifc-name" value="' + esc(b.name) + '"></label>'
        + '<p class="tot"><b>' + st.storeys + "</b> storeys · <b>" + st.rooms + "</b> rooms · <b>" + fmt(st.area) + "</b> m² · " + st.walls + " wall segments · " + st.doors + " doors</p>"
        + '<div class="grid"><div><table><tr><th>Storey</th><th>OKFF</th><th>Rooms</th><th>m²</th><th>Walls</th><th>Doors</th><th>Ceiling</th></tr>' + rows + '</table><p class="muted" style="font-size:11px;margin-top:4px">* assumed ceiling height. Click a storey to preview it.</p></div><canvas id="ifc-cv"></canvas></div>';
    }
    html += fl ? '<ul class="f">' + fl + "</ul>" : '<p class="muted">No findings.</p>';
    html += '<div class="row">' + (canAccept ? '<button type="button" class="main" id="ifc-ok">Accept import</button>' : "") + (rep.noSpaces && !b ? '<button type="button" class="main" id="ifc-zones">Import one zone per storey</button>' : "") + '<button type="button" id="ifc-no">' + (canAccept ? "Cancel" : "Close") + "</button></div>";
    if (canAccept) html += '<p class="muted" style="font-size:11px;margin:8px 0 0">Accept replaces the building' + (window.__BUILDING ? " (the current project is kept as a checkpoint; Undo import restores it)" : "") + ".</p>";
    modal(html);
    $("ifc-no").onclick = closeModal;
    if ($("ifc-zones")) $("ifc-zones").onclick = function () { importFile(file, { fallbackZones: true }); };
    if (b) {
      var cv = $("ifc-cv");
      var def = 0;
      b.storeys.forEach(function (s, i) { if (!def && s.table.OKFF >= 0 && s.block.rooms.length > 3) def = i; });
      var sel = function (i) {
        document.querySelectorAll("#ifc-imp tr[data-s]").forEach(function (tr) { tr.classList.toggle("on", +tr.getAttribute("data-s") === i); });
        drawPlan(cv, b.storeys[i].block);
      };
      document.querySelectorAll("#ifc-imp tr[data-s]").forEach(function (tr) { tr.onclick = function () { sel(+tr.getAttribute("data-s")); }; });
      sel(def);
    }
    if (canAccept) $("ifc-ok").onclick = function () {
      var nm = ($("ifc-name").value || "").trim();
      if (nm) { b.name = nm; b.storeys.forEach(function (s) { s.block.project = nm; }); }
      $("ifc-ok").disabled = true;
      accept(b, rep);
    };
  }

  /* ---------- accept / undo ---------- */
  function checkpoint() {
    return new Promise(function (done) {
      try {
        if (!(window.__BUILDING && window.__proj && typeof projBlob === "function")) { done(); return; }
        var step = "import", proj = "";
        try { step = z().stepKey || "import"; } catch (e) { /* ignore */ }
        try { proj = ce.project || ""; } catch (e2) { /* ignore */ }
        var rec = { id: "cp-" + Date.now().toString(36), name: "Before IFC import", t: new Date().toISOString(), stepKey: step, project: proj, blob: projBlob() };
        window.__proj.put(rec).then(function () { done(); }, function () { done(); });
      } catch (e3) { done(); }
    });
  }

  function accept(b, rep) {
    b.importReport = { file: rep.fileName || "", at: new Date().toISOString(), findings: (rep.findings || []).slice(0, 50) };
    var text = JSON.stringify(b);
    var p = window.__previewBuildingText ? window.__previewBuildingText(text) : { ok: false, error: "App not ready" };
    if (!p.ok) { toast(p.error); return; }
    var prevB = null, prevP = null;
    try { prevB = localStorage.getItem(KEY); } catch (e) { prevB = null; }
    try { if (window.__BUILDING && typeof projBlob === "function") prevP = projBlob(); if (prevP && typeof prevP !== "string") prevP = JSON.stringify(prevP); } catch (e2) { prevP = null; }
    var undo = { at: Date.now(), prevBuilding: prevB, prevName: window.__BUILDING ? window.__BUILDING.name : "", prevProject: prevP, name: b.name };
    if (!ssSet(UNDO, JSON.stringify(undo))) { undo.prevProject = null; undo.projectDropped = true; ssSet(UNDO, JSON.stringify(undo)); }
    var same = !!(window.__BUILDING && p.building && window.__BUILDING.id === p.building.id);
    checkpoint().then(function () {
      var r = window.__storeBuildingText(text);
      if (!r.ok) { toast(r.error); ssDel(UNDO); return; }
      var stats = rep.stats || {};
      ssSet(DONE, JSON.stringify({ name: b.name, stats: stats, findings: rep.findings || [], timing: rep.timing || null, file: rep.fileName || "", same: same }));
      ssSet("jarvis-skip-start", "1");
      if (!same) { ssSet("jarvis-new-project", "1"); ssDel("jarvis-pending-project"); }
      location.reload();
    });
  }

  function undoImport() {
    var u = null;
    try { u = JSON.parse(ssGet(UNDO) || "null"); } catch (e) { u = null; }
    if (!u) { toast("Nothing to undo"); return false; }
    try {
      if (u.prevBuilding) localStorage.setItem(KEY, u.prevBuilding);
      else localStorage.removeItem(KEY);
    } catch (e2) { toast("Could not restore the previous building"); return false; }
    ssDel(UNDO); ssDel(DONE);
    if (u.prevBuilding) {
      if (u.prevProject) ssSet("jarvis-pending-project", u.prevProject);
      else ssSet("jarvis-new-project", "1");
      ssSet("jarvis-skip-start", "1");
    }
    location.reload();
    return true;
  }

  function showReport() {
    var d = null;
    try { d = JSON.parse(ssGet(DONE) || "null"); } catch (e) { d = null; }
    if (!d) return;
    var fl = (d.findings || []).map(function (x) { return '<li class="' + esc(x.sev) + '"><b>' + esc(x.code) + "</b>" + esc(x.text) + "</li>"; }).join("");
    modal("<h2>IFC import — findings</h2><p class=muted>" + esc(d.file) + "</p>" + (fl ? '<ul class="f">' + fl + "</ul>" : "<p class=muted>No findings.</p>") + '<div class="row"><button type="button" id="ifc-x">Close</button></div>');
    $("ifc-x").onclick = closeModal;
  }

  function banner() {
    var d = null;
    try { d = JSON.parse(ssGet(DONE) || "null"); } catch (e) { d = null; }
    if (!d || !window.__BUILDING) return;
    var st = d.stats || {};
    var nf = (d.findings || []).filter(function (x) { return x.sev !== "info"; }).length;
    var el = document.createElement("div");
    el.id = "ifc-banner";
    el.innerHTML = "<span>✓ IFC imported: <b>" + esc(d.name) + "</b> · " + st.storeys + " storeys · " + st.rooms + " rooms · " + fmt(st.area || 0) + " m²" + (d.timing ? " · " + (d.timing.totalMs / 1000).toFixed(1) + " s" : "") + (d.same ? " · project edits kept" : "") + "</span>"
      + '<button type="button" id="ifc-b-f">Findings (' + (d.findings || []).length + (nf ? ", " + nf + " to check" : "") + ")</button>"
      + (ssGet(UNDO) ? '<button type="button" id="ifc-b-u">Undo import</button>' : "")
      + '<button type="button" class="x" id="ifc-b-x" title="Dismiss">×</button>';
    document.body.appendChild(el);
    $("ifc-b-f").onclick = showReport;
    if ($("ifc-b-u")) $("ifc-b-u").onclick = undoImport;
    $("ifc-b-x").onclick = function () { el.remove(); ssDel(DONE); };
  }

  /* ---------- Findings center: IFC import findings join jarvis checks (xI) ---------- */
  function storedFindings() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY) || "null");
      var f = d && d.importReport && d.importReport.findings;
      return Array.isArray(f) ? f.filter(function (x) { return x && x.sev !== "info"; }) : [];
    } catch (e) { return []; }
  }
  function hookChecks() {
    if (typeof xI !== "function") return false;
    if (xI.__ifc) return true;
    var list = storedFindings();
    if (!list.length) return true;
    var orig = xI;
    var wrapped = function () {
      var t = orig.apply(this, arguments);
      try {
        if (Array.isArray(t)) list.forEach(function (x) { t.push({ lvl: x.sev === "error" ? "bad" : "warn", msg: "IFC import · " + x.code + ": " + x.text }); });
      } catch (e) { /* ignore */ }
      return t;
    };
    wrapped.__ifc = 1;
    window.xI = wrapped;
    try { if (typeof window.__kcRenderChecks === "function") window.__kcRenderChecks(); } catch (e2) { /* ignore */ }
    return true;
  }
  function addStartDialogButton() {
    var dlg = document.getElementById("startdlg");
    var ban = document.getElementById("ifc-banner");
    if (ban) { var r = dlg && dlg.getBoundingClientRect(); ban.style.display = r && r.width > 0 && getComputedStyle(dlg).display !== "none" ? "none" : ""; }
    var imp = document.querySelector("#startdlg #sd-imp");
    if (!imp || document.getElementById("sd-ifc")) return;
    var b = imp.cloneNode(false);
    b.id = "sd-ifc";
    b.innerHTML = "<b>Import IFC\u2026</b><small>Reads an .ifc in this browser. Preview first; the project is kept as a checkpoint.</small>";
    b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); pick(); };
    imp.parentNode.insertBefore(b, imp);
  }

  function pick() {
    var inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".ifc";
    inp.onchange = function () { var f = inp.files && inp.files[0]; if (f) importFile(f); };
    inp.click();
  }

  /* ---------- entry points ---------- */
  function addMenuItems() {
    var pop = $("uimenu-file");
    if (!pop || $("uiifc")) return !!pop;
    var b = document.createElement("button");
    b.type = "button"; b.id = "uiifc"; b.textContent = "Import IFC…"; b.title = "Import an IFC model (rooms, walls, doors, storeys) in the browser";
    b.onclick = pick;
    var hr = pop.querySelector("hr");
    pop.insertBefore(b, pop.children[1] || null);
    if (ssGet(UNDO)) {
      var u = document.createElement("button");
      u.type = "button"; u.id = "uiifcundo"; u.textContent = "Undo IFC import"; u.title = "Restore the building and project from before the last IFC import";
      u.onclick = undoImport;
      pop.insertBefore(u, b.nextSibling);
    }
    return true;
  }
  function addStartButton() {
    var card = document.querySelector("#jb-start .card");
    if (!card || $("jb-ifc")) return;
    var b = document.createElement("button");
    b.type = "button"; b.id = "jb-ifc"; b.textContent = "Import IFC…";
    b.onclick = pick;
    var imp = $("jb-imp");
    card.insertBefore(b, imp ? imp.nextSibling : null);
  }

  var depth = 0;
  function hasFiles(ev) { var t = ev.dataTransfer && ev.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, "Files") >= 0; }
  function dropUi(on) {
    var d = $("ifc-drop");
    if (!d) { d = document.createElement("div"); d.id = "ifc-drop"; d.innerHTML = "<span>Drop the .ifc file to import it</span>"; document.body.appendChild(d); }
    d.classList.toggle("on", on);
  }
  window.addEventListener("dragenter", function (ev) { if (!hasFiles(ev)) return; depth++; dropUi(true); ev.preventDefault(); });
  window.addEventListener("dragover", function (ev) { if (!hasFiles(ev)) return; ev.preventDefault(); if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy"; });
  window.addEventListener("dragleave", function (ev) { if (!hasFiles(ev)) return; depth = Math.max(0, depth - 1); if (!depth) dropUi(false); });
  window.addEventListener("drop", function (ev) {
    if (!hasFiles(ev)) return;
    depth = 0; dropUi(false);
    var f = ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (!f) return;
    if (/\.ifc$/i.test(f.name)) { ev.preventDefault(); ev.stopPropagation(); importFile(f); }
    else if (/\.ifczip$/i.test(f.name)) { ev.preventDefault(); toast("Unzip the .ifczip first and drop the .ifc"); }
  }, true);

  window.__ifcImportPick = pick;
  window.__ifcImportFile = importFile;
  window.__ifcUndoImport = undoImport;
  window.__ifcImportReport = showReport;

  function boot() {
    addStartButton();
    banner();
    var tries = 0;
    (function again() { if (addMenuItems() || ++tries > 40) return; setTimeout(again, 250); })();
    var tc = 0;
    (function hk() { if (hookChecks() || ++tc > 80) return; setTimeout(hk, 250); })();
    try { new MutationObserver(addStartDialogButton).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* ignore */ }
    addStartDialogButton();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
