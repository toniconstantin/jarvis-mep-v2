/* Design Variants: one shared building (rooms, air quantities, rules) and several
   ventilation concepts A/B/C/D, each with its own MEP network. Switching swaps the MEP part of
   the live project through the normal open path (Rv), so sizing, checks and the inline chain
   are recomputed exactly like after Open. Saved files keep the active variant at top level. */
(function () {
  "use strict";
  // MEP keys that belong to one concept; everything else in the project is shared.
  var TOP = ["storeys", "risers", "nextId"];
  var CON = ["ahus", "roomAssignment", "roomAssignmentEta", "shafts", "zones", "trunks", "damperMeta",
    "manualDampers", "fireExempt", "fireDev", "designConstraints", "rconn", "pins", "roomOverflow",
    "step", "stepKey", "lp2", "phase", "decisions", "corrections"];
  var KEEP_ON_BLANK = { step: 1, stepKey: 1, lp2: 1, phase: 1 };

  var S = { list: [], active: null, computing: null };
  var busy = false, internal = false, quiet = false;

  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function uid() { return "V" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function con() { return ce.constraints || {}; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function toast(t) { try { me(t); } catch (e) {} }
  function byId(id) { for (var i = 0; i < S.list.length; i++) if (S.list[i].id === id) return S.list[i]; return null; }
  function active() { return byId(S.active); }
  function nextName() {
    var max = -1; S.list.forEach(function (v) { var m = /^Variant ([A-Z])(?![A-Za-z])/.exec(v.name || ""); if (m) max = Math.max(max, m[1].charCodeAt(0) - 65); });
    return max < 25 ? "Variant " + String.fromCharCode(65 + max + 1) : "Variant " + (S.list.length + 1);
  }
  function short(v) { var n = (v && v.name) || "Variant"; var i = n.indexOf(" — "); if (i < 0) i = n.indexOf(" - "); return i > 0 ? n.slice(0, i) : n; }
  function sub(v) { var n = (v && v.name) || ""; var i = n.indexOf(" — "); if (i < 0) i = n.indexOf(" - "); return i > 0 ? n.slice(i + 3) : ""; }
  function isRoomOrigin(k) { return /^room:/.test(k); }
  function splitOrigins(o, rooms) { var r = {}; for (var k in (o || {})) if (isRoomOrigin(k) === rooms) r[k] = o[k]; return r; }
  function sharedSig() { try { var c = con(); return JSON.stringify([c.airQuantities, c.requirements, c.compartments, ce.settings, c.rules, c.routingRules]).length + ":" + hash(JSON.stringify([c.airQuantities, c.requirements, ce.settings, c.compartments])); } catch (e) { return ""; } }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  // ---- MEP snapshots ---------------------------------------------------------------------------
  function chainParts() { try { return window.JarvisChain ? JarvisChain.all() : []; } catch (e) { return []; } }
  function fromLive() {
    var o = {}; TOP.forEach(function (k) { o[k] = clone(ce[k]); });
    o.inlineComponents = chainParts();
    try { o.decisionSnapshots = clone(Zi) || {}; } catch (e) { o.decisionSnapshots = {}; }
    var c = con(); o.constraints = {}; CON.forEach(function (k) { if (k in c) o.constraints[k] = clone(c[k]); });
    o.origins = splitOrigins(c.origins, false);
    return o;
  }
  function fromProject(p) {
    var o = {}; TOP.forEach(function (k) { if (k in p) o[k] = clone(p[k]); });
    if (!o.storeys) o.storeys = {};
    if (!o.risers) o.risers = {};
    o.inlineComponents = clone(p.inlineComponents) || [];
    o.decisionSnapshots = clone(p.decisionSnapshots) || {};
    var c = p.constraints || {}; o.constraints = {}; CON.forEach(function (k) { if (k in c) o.constraints[k] = clone(c[k]); });
    o.origins = splitOrigins(c.origins, false);
    return o;
  }
  function blank() {
    var o = { storeys: {}, risers: {}, nextId: ce.nextId || 1, inlineComponents: [], decisionSnapshots: {}, constraints: {}, origins: {} };
    Object.keys(ce.storeys || {}).forEach(function (st) { o.storeys[st] = { nodes: {}, segs: {} }; });
    var d = {}; try { d = _a(); } catch (e) {}
    var c = con();
    CON.forEach(function (k) {
      if (KEEP_ON_BLANK[k]) { if (k in c) o.constraints[k] = clone(c[k]); }
      else if (k in d) o.constraints[k] = clone(d[k]);
    });
    o.constraints.decisions = []; o.constraints.corrections = [];
    return o;
  }
  // Put a MEP snapshot into the live project via the normal open path.
  function apply(mep) {
    var cam = null, st = null;
    try { cam = { t: $n.target.clone(), p: Ls.position.clone(), ht: hi.target.clone(), hp: ns.position.clone(), z: ns.zoom }; } catch (e) {}
    try { st = G; } catch (e) {}
    try { if (typeof rtState !== "undefined" && rtState && typeof rtDiscard === "function") rtDiscard(); } catch (e) {}
    var blob = clone(Vw());
    delete blob.variants; delete blob.activeVariantId;
    TOP.forEach(function (k) { if (k in mep) blob[k] = clone(mep[k]); else delete blob[k]; });
    blob.inlineComponents = clone(mep.inlineComponents) || [];
    blob.decisionSnapshots = clone(mep.decisionSnapshots) || {};
    var c = clone(con()); delete c.derived;
    CON.forEach(function (k) { if (mep.constraints && k in mep.constraints) c[k] = clone(mep.constraints[k]); else delete c[k]; });
    c.origins = Object.assign(splitOrigins(con().origins, true), clone(mep.origins) || {});
    blob.constraints = c;
    if (st) blob.activeStorey = st;
    internal = true;
    try { Rv(blob); } finally { internal = false; }
    try { if (st && st !== G && typeof jarvis !== "undefined" && jarvis.setStorey && ke.indexOf(st) >= 0) jarvis.setStorey(st); } catch (e) {}
    if (cam) try { $n.target.copy(cam.t); Ls.position.copy(cam.p); hi.target.copy(cam.ht); ns.position.copy(cam.hp); ns.zoom = cam.z; ns.updateProjectionMatrix(); } catch (e) {}
    try { Be(); } catch (e) {}
    try { ql = mn(); } catch (e) {}
  }

  // ---- metrics (same sources as the status bar and step panels) ------------------------------------
  function metricsNow() {
    var m = { t: Date.now(), sig: sharedSig() }, L = 0, nSeg = 0, T = 0, C = 0;
    for (var st in (ce.storeys || {})) {
      var b = ce.storeys[st], U = (typeof Us !== "undefined" && Us) ? Us[st] : null, conn = {};
      ((U && U.paths) || []).forEach(function (p) { conn[p.terminal] = 1; });
      for (var sid in b.segs) { var s = b.segs[sid], a = b.nodes[s.a], e = b.nodes[s.b]; if (a && e) { L += Math.hypot(a.x - e.x, a.y - e.y); nSeg++; } }
      for (var id in b.nodes) if (b.nodes[id].kind === "terminal") { T++; if (conn[id]) C++; }
    }
    m.lengthM = Math.round(L); m.segs = nSeg; m.terms = T; m.conn = C;
    var c = con();
    m.ahus = (c.ahus || []).filter(function (a) { return a.status !== "ignored"; }).map(function (a) { return { name: a.name || a.id, storey: a.storey || "" }; });
    var loads = {}; try { loads = jarvis.shaftLoads || {}; } catch (e) {}
    var sh = (c.shafts || []).filter(function (s) { return s.status !== "ignored"; });
    m.shafts = sh.length; m.fill = null;
    sh.forEach(function (s) { var l = loads[s.id]; if (l && isFinite(l.util)) m.fill = Math.max(m.fill || 0, Math.round(l.util * 100)); });
    m.risers = Object.keys(ce.risers || {}).length;
    function crit(sys) { try { var r = sysCritPa(sys); return r ? { dp: +r.dp, st: r.storey } : null; } catch (e) { return null; } }
    m.sup = crit("SUP"); m.eta = crit("ETA");
    try { m.bsk = (jarvis.dampers || []).length; } catch (e) { m.bsk = 0; }
    var parts = chainParts(); m.vav = parts.filter(function (p) { return p.kind === "vav"; }).length; m.sil = parts.length - m.vav;
    try { var f = window.__kcFindingCount ? __kcFindingCount() : null; m.find = f ? f.n : 0; m.bad = f ? f.bad : 0; m.warn = f ? f.warn : 0; } catch (e) { m.find = 0; }
    return m;
  }
  function refreshActive() { var v = active(); if (v) v.metrics = metricsNow(); return v; }

  // ---- switching -----------------------------------------------------------------------------
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function sameM(x, y) { var p = function (m) { var c = Object.assign({}, m); delete c.t; return JSON.stringify(c); }; return p(x) === p(y); }
  // sizing and checks finish on the next tick after an open; read the numbers once they are stable
  function settle() {
    return wait(80).then(function () { var x = metricsNow(); return wait(160).then(function () { var y = metricsNow(); return sameM(x, y) ? y : wait(500).then(metricsNow); }); });
  }
  function core(id, force) {
    if (busy || id === S.active) return false;
    var to = byId(id), from = active(); if (!to || !to.mep) return false;
    try { if (typeof fe !== "undefined" && fe && fe.kind === "model" && !force) { toast("Accept or reject Jarvis’s preview first"); return false; } } catch (e) {}
    busy = true;
    try {
      if (from) { from.metrics = metricsNow(); from.mep = fromLive(); }
      apply(to.mep);
      to.mep = null; S.active = to.id;
      to.metrics = metricsNow();
    } catch (err) { console.error("variant switch", err); toast("Could not switch variant: " + err.message); return false; }
    finally { busy = false; }
    return true;
  }
  var gen = 0;
  function switchTo(id, opt) {
    opt = opt || {};
    if (S.computing && !opt.force) { toast("Still computing variant metrics…"); return false; }
    var ok = core(id, opt.force); if (!ok) return false;
    var to = active(), my = ++gen;
    paint();
    if (!opt.silent) toast(short(to) + " active" + (sub(to) ? " · " + sub(to) : ""));
    settle().then(function (m) { if (my === gen && S.active === to.id) { to.metrics = m; paint(); } });
    return true;
  }
  function visit(id) { if (!core(id, true)) return Promise.resolve(); var v = active(); gen++; return settle().then(function (m) { if (S.active === v.id) v.metrics = m; }); }
  // Compute metrics for inactive variants by visiting them, then come back.
  function freshen(force) {
    if (S.computing) return S.computing;
    var home = S.active, sig = sharedSig();
    var todo = S.list.filter(function (v) { return v.id !== home && (force || !v.metrics || v.metrics.sig !== sig); });
    if (!todo.length) { return settle().then(function (m) { var v = active(); if (v) v.metrics = m; paint(); return 0; }); }
    var p = Promise.resolve();
    todo.forEach(function (v) { p = p.then(function () { return visit(v.id); }); });
    S.computing = p.then(function () { return visit(home); }).then(function () { S.computing = null; paint(); return todo.length; }, function (e) { S.computing = null; console.error(e); paint(); return 0; });
    paint();
    return S.computing;
  }
  function add(v) { S.list.push(v); switchTo(v.id); paint(); return v; }

  function duplicate(id) {
    var src = byId(id || S.active); if (!src) return;
    var mep = src.id === S.active ? fromLive() : clone(src.mep);
    var v = { id: uid(), name: nextName() + " — copy of " + short(src), notes: src.notes || "", createdAt: new Date().toISOString(), metrics: clone(src.id === S.active ? metricsNow() : src.metrics), mep: mep };
    add(v); toast(short(v) + " created from " + short(src));
    return v;
  }
  function newBlank() {
    var v = { id: uid(), name: nextName() + " — Blank", notes: "", createdAt: new Date().toISOString(), metrics: null, mep: blank() };
    add(v); toast(short(v) + " · empty MEP on the same building");
    return v;
  }
  function remove(id) {
    if (S.list.length < 2) return;
    var v = byId(id); if (!v) return;
    if (!confirm("Delete " + (v.name || "this variant") + "? Its ducts, shafts and AHUs are removed from the project.")) return;
    if (id === S.active) { var other = S.list.filter(function (x) { return x.id !== id; })[0]; if (!switchTo(other.id, { silent: true, force: true })) return; }
    S.list = S.list.filter(function (x) { return x.id !== id; });
    paint(); toast((v.name || "Variant") + " deleted");
  }
  function importText(text, name) {
    var p; try { p = JSON.parse(text); } catch (e) { toast("Not a JSON file"); return null; }
    if (!p || !(p.storeys || (p.nodes && p.segs))) { toast("Not a Jarvis project file"); return null; }
    var cur = window.__BUILDING;
    if (p.building && p.building.id && cur && cur.id && p.building.id !== cur.id) { toast("That file is for another building (" + (p.building.name || p.building.id) + ")"); return null; }
    var meps = [];
    if (Array.isArray(p.variants) && p.variants.length) {
      p.variants.forEach(function (x) { meps.push({ name: x.name, notes: x.notes, mep: x.id === p.activeVariantId || !x.mep ? fromProject(p) : clone(x.mep) }); });
    } else meps.push({ name: null, notes: "", mep: fromProject(p) });
    var made = [];
    meps.forEach(function (x, i) {
      var mep = x.mep;
      Object.keys(ce.storeys || {}).forEach(function (st) { if (!mep.storeys[st]) mep.storeys[st] = { nodes: {}, segs: {} }; });
      var v = { id: uid(), name: (i === 0 && name) || x.name || (nextName() + " — " + (p.project ? "imported" : "imported")), notes: x.notes || "", createdAt: new Date().toISOString(), metrics: null, mep: mep };
      S.list.push(v); made.push(v);
    });
    paint();
    var home = S.active, p = Promise.resolve();
    made.forEach(function (v) { p = p.then(function () { return visit(v.id); }); });
    S.computing = p.then(function () { return visit(home); }).then(function () { S.computing = null; paint(); return made; }, function (e) { S.computing = null; console.error(e); paint(); return made; });
    paint();
    return S.computing;
  }

  // ---- persistence ---------------------------------------------------------------------------
  function serial() {
    refreshActive();
    return S.list.map(function (v) { return { id: v.id, name: v.name, notes: v.notes || "", createdAt: v.createdAt, metrics: v.metrics || null, mep: v.id === S.active ? null : v.mep }; });
  }
  function decorate(o) {
    if (!o || typeof o !== "object") return o;
    if (S.list.length > 1 || (active() && (active().name !== "Variant A" || active().notes))) { o.variants = serial(); o.activeVariantId = S.active; }
    else { delete o.variants; delete o.activeVariantId; }
    return o;
  }
  function adopt() {
    var vs = ce && ce.variants, act = ce && ce.activeVariantId;
    try { delete ce.variants; delete ce.activeVariantId; } catch (e) {}
    S.list = []; S.active = null;
    if (Array.isArray(vs) && vs.length) {
      vs.forEach(function (x) { if (x && x.id) S.list.push({ id: x.id, name: x.name || nextName(), notes: x.notes || "", createdAt: x.createdAt || new Date().toISOString(), metrics: x.metrics || null, mep: x.mep || null }); });
      S.active = byId(act) ? act : (S.list.filter(function (x) { return !x.mep; })[0] || S.list[0]).id;
      S.list.forEach(function (x) { if (x.id === S.active) x.mep = null; else if (!x.mep) x.mep = blank(); });
    }
    if (!S.list.length) { var v = { id: uid(), name: "Variant A", notes: "", createdAt: new Date().toISOString(), metrics: null, mep: null }; S.list.push(v); S.active = v.id; }
    try { ql = mn(); } catch (e) {}
    setTimeout(function () { try { refreshActive(); paint(); } catch (e) {} }, 0);
  }
  function hook() {
    if (typeof Rv === "function" && !Rv._variants) {
      var orv = Rv;
      Rv = function () { var r = orv.apply(this, arguments); if (!internal && r !== "reload") { try { adopt(); } catch (e) { console.warn("variants adopt", e); } closeAll(); } return r; };
      Rv._variants = 1;
    }
    if (typeof Vw === "function" && !Vw._variants) {
      var ov = Vw;
      Vw = function () { var o = ov.apply(this, arguments); return internal ? o : decorate(o); };
      Vw._variants = 1; Vw._chain = ov._chain;
    }
    if (typeof projBlob === "function" && !projBlob._variants) {
      var ob = projBlob;
      projBlob = function () { return decorate(ob.apply(this, arguments)); };
      projBlob._variants = 1; projBlob._chain = ob._chain;
    }
  }

  // ---- UI ------------------------------------------------------------------------------------
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="8" height="7" rx="1.5"/><rect x="13" y="4" width="8" height="7" rx="1.5"/><rect x="8" y="13" width="8" height="7" rx="1.5"/></svg>';
  var IC = {"ren":"<svg viewBox=\"0 0 24 24\" width=\"15\" height=\"15\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20h4L19 9l-4-4L4 16z\"/><path d=\"M13.5 6.5l4 4\"/></svg>","dup":"<svg viewBox=\"0 0 24 24\" width=\"15\" height=\"15\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"8\" y=\"8\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2\"/></svg>","del":"<svg viewBox=\"0 0 24 24\" width=\"15\" height=\"15\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13\"/></svg>"};
  function fmtPa(x) { return x == null ? "–" : (Math.round(x * 10) / 10).toFixed(1).replace(".", ",") + " Pa"; }
  function fmtN(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function subtitle(v) {
    var m = v.metrics; if (!m) return "not computed yet";
    if (!m.segs && !m.terms) return "empty MEP · " + (m.shafts ? m.shafts + " shaft(s)" : "no shafts");
    return fmtN(m.lengthM) + " m · ZUL " + fmtPa(m.sup && m.sup.dp) + " · " + m.conn + "/" + m.terms + " term.";
  }
  function ensureBtn() {
    var top = document.getElementById("top"); if (!top) return null;
    var b = document.getElementById("varbtn");
    if (!b) {
      b = document.createElement("button"); b.id = "varbtn"; b.type = "button"; b.className = "ib wide varpill";
      b.title = "Design variants: switch, duplicate, compare (shared building, separate MEP)";
      b.onclick = function (e) { e.stopPropagation(); toggleMenu(); };
      var anchor = document.getElementById("newbtn");
      if (anchor && anchor.parentNode === top) top.insertBefore(b, anchor); else top.appendChild(b);
    }
    return b;
  }
  function paint() {
    var b = ensureBtn(); if (!b) return;
    var v = active();
    var html = ICON + '<span class="vp-name">' + esc(short(v)) + '</span>' + (S.list.length > 1 ? '<span class="vp-n">' + S.list.length + '</span>' : "") + '<span class="vp-car">▾</span>';
    if (b.__h !== html) { b.innerHTML = html; b.__h = html; }
    b.classList.toggle("on", !!document.getElementById("varmenu"));
    var menu = document.getElementById("varmenu"); if (menu && !menu.__editing) renderMenu(menu);
    var cmp = document.getElementById("varcmp"); if (cmp && !cmp.__editing) renderCompare(cmp);
  }
  function closeAll() { ["varmenu", "varcmp"].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); }); paint(); }
  function toggleMenu() {
    var m = document.getElementById("varmenu"); if (m) { m.remove(); paint(); return; }
    refreshActive();
    m = document.createElement("div"); m.id = "varmenu"; m.className = "varpop";
    document.body.appendChild(m);
    m.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    m.addEventListener("keydown", function (e) { e.stopPropagation(); });
    renderMenu(m); place(m); paint();
  }
  function place(m) {
    var b = document.getElementById("varbtn"); if (!b) return;
    var r = b.getBoundingClientRect();
    m.style.top = Math.round(r.bottom + 8) + "px";
    m.style.left = Math.round(Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8))) + "px";
  }
  function renderMenu(m) {
    var rows = S.list.map(function (v) {
      var on = v.id === S.active, one = S.list.length < 2;
      return '<div class="vrow' + (on ? " on" : "") + '" data-vid="' + v.id + '">' +
        '<button class="vsel" data-vact="switch" title="' + (on ? "Active variant" : "Switch to this variant") + '"><i class="vdot"></i><span class="vtx"><b>' + esc(short(v)) + '</b>' + (sub(v) ? '<span class="vsub">' + esc(sub(v)) + '</span>' : "") + '<small>' + esc(subtitle(v)) + '</small></span>' + (on ? '<em class="vbadge">active</em>' : "") + '</button>' +
        '<span class="vacts"><button data-vact="rename" title="Rename">' + IC.ren + '</button><button data-vact="dup" title="Duplicate">' + IC.dup + '</button><button data-vact="del" title="' + (one ? "The last variant cannot be deleted" : "Delete") + '"' + (one ? " disabled" : "") + '>' + IC.del + '</button></span></div>';
    }).join("");
    m.innerHTML = '<div class="vhead"><b>Design variants</b><span>shared building · separate MEP</span></div><div class="vlist">' + rows + '</div>' +
      '<div class="vfoot"><button data-vact="dupcur">＋ Duplicate current</button><button data-vact="blank">＋ New blank MEP</button><button data-vact="import">Import JSON as variant…</button><button class="go" data-vact="compare">Compare variants</button></div>' +
      '<input type="file" id="varfile" accept=".json,application/json" hidden>';
    m.querySelectorAll("[data-vact]").forEach(function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var row = el.closest(".vrow"), id = row && row.getAttribute("data-vid"), a = el.getAttribute("data-vact");
        if (a === "switch") { if (id !== S.active) switchTo(id); }
        else if (a === "rename") rename(row, id);
        else if (a === "dup") duplicate(id);
        else if (a === "del") remove(id);
        else if (a === "dupcur") duplicate(S.active);
        else if (a === "blank") newBlank();
        else if (a === "import") m.querySelector("#varfile").click();
        else if (a === "compare") { m.remove(); openCompare(); }
      };
    });
    var f = m.querySelector("#varfile");
    f.onchange = function () {
      var file = f.files && f.files[0]; if (!file) return;
      file.text().then(function (t) {
        var base = file.name.replace(/\.json$/i, "");
        var r = importText(t, null);
        if (r && r.then) r.then(function (made) { if (made && made.length) toast("Imported " + made.length + " variant(s) from " + base); });
      });
      f.value = "";
    };
  }
  function rename(row, id) {
    var v = byId(id); if (!v || !row) return;
    var menu = document.getElementById("varmenu"); if (menu) menu.__editing = true;
    var tx = row.querySelector(".vtx");
    tx.innerHTML = '<input class="vren" value="' + esc(v.name) + '" placeholder="Variant C — 2 WC shafts, roof AHU">';
    var inp = tx.querySelector("input"); inp.focus(); inp.select();
    inp.onclick = function (e) { e.stopPropagation(); };
    var done = function (save) { if (menu) menu.__editing = false; if (save) { var n = inp.value.trim(); if (n) v.name = n; } paint(); };
    inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === "Enter") done(true); else if (e.key === "Escape") done(false); };
    inp.onblur = function () { done(true); };
  }

  // ---- compare -------------------------------------------------------------------------------
  var ROWS = [
    { k: "ahu", label: "AHU location", txt: function (m) { return m.ahus.length ? m.ahus.map(function (a) { return a.storey + " · " + a.name; }).join(", ") : "–"; } },
    { k: "shafts", label: "Shafts", txt: function (m) { return m.shafts ? m.shafts + " · max " + (m.fill == null ? "–" : m.fill + " %") : "0"; } },
    { k: "terms", label: "Terminals connected", txt: function (m) { return m.conn + " / " + m.terms; }, best: function (m) { return m.terms > 0 && m.conn === m.terms; } },
    { k: "len", label: "Duct length (storeys)", txt: function (m) { return fmtN(m.lengthM) + " m"; }, num: function (m) { return m.segs ? m.lengthM : null; } },
    { k: "sup", label: "Critical Δp ZUL", txt: function (m) { return m.sup ? fmtPa(m.sup.dp) + " · " + m.sup.st : "–"; }, num: function (m) { return m.sup ? m.sup.dp : null; } },
    { k: "eta", label: "Critical Δp ABL", txt: function (m) { return m.eta ? fmtPa(m.eta.dp) + " · " + m.eta.st : "–"; }, num: function (m) { return m.eta ? m.eta.dp : null; } },
    { k: "comp", label: "BSK · VAV · Silencers", txt: function (m) { return m.bsk + " · " + m.vav + " · " + m.sil; } },
    { k: "find", label: "Findings", txt: function (m) { return m.find + (m.find ? ' <small>(' + (m.bad || 0) + " bad · " + (m.warn || 0) + " warn)</small>" : ""); }, num: function (m) { return m.segs ? m.find : null; }, html: true }
  ];
  function openCompare() {
    var old = document.getElementById("varcmp"); if (old) old.remove();
    var o = document.createElement("div"); o.id = "varcmp"; o.className = "varovl";
    o.addEventListener("pointerdown", function (e) { if (e.target === o) closeAll(); e.stopPropagation(); });
    o.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Escape") closeAll(); });
    document.body.appendChild(o); renderCompare(o); paint();
    return freshen(false).then(function (n) { paint(); if (n) toast("Compare: metrics refreshed for " + n + " variant(s)"); return n; });
  }
  function bestIdx(row) {
    var vals = S.list.map(function (v) { return v.metrics && row.num ? row.num(v.metrics) : null; });
    var min = null; vals.forEach(function (x) { if (x != null && (min == null || x < min)) min = x; });
    var cnt = vals.filter(function (x) { return x != null; }).length;
    return vals.map(function (x) { return x != null && cnt > 1 && x === min; });
  }
  function renderCompare(o) {
    var vs = S.list;
    var head = vs.map(function (v) {
      var on = v.id === S.active;
      return '<th class="' + (on ? "on" : "") + '"><div class="vch"><b>' + esc(short(v)) + "</b>" + (on ? '<em class="vbadge">active</em>' : "") + "</div>" + (sub(v) ? '<div class="vcs">' + esc(sub(v)) + "</div>" : "") +
        (on ? '<button class="vsw" disabled>Active</button>' : '<button class="vsw go" data-cvid="' + v.id + '">Switch</button>') + "</th>";
    }).join("");
    var body = ROWS.map(function (r) {
      var best = r.num ? bestIdx(r) : vs.map(function (v) { return !!(r.best && v.metrics && r.best(v.metrics)); });
      return "<tr><td class=\"vk\">" + r.label + "</td>" + vs.map(function (v, i) {
        var m = v.metrics, t = m ? r.txt(m) : "computing…";
        return '<td class="' + (best[i] ? "best" : "") + (v.id === S.active ? " on" : "") + '">' + (r.html ? t : esc(t)) + "</td>";
      }).join("") + "</tr>";
    }).join("") +
      '<tr><td class="vk">Notes</td>' + vs.map(function (v) { return '<td class="' + (v.id === S.active ? "on" : "") + '"><input class="vnote" data-nvid="' + v.id + '" value="' + esc(v.notes || "") + '" placeholder="short note"></td>'; }).join("") + "</tr>";
    o.innerHTML = '<div class="vcard"><div class="vctop"><div><b>Compare variants</b><span>' + vs.length + " concepts on " + esc((window.__BUILDING && __BUILDING.name) || ce.project || "this building") + '</span></div><button class="vx" title="Close">×</button></div>' +
      (S.computing ? '<div class="vbusy">Computing metrics for every variant…</div>' : "") + '<div class="vtwrap"><table class="vtab"><thead><tr><th class="vk"></th>' + head + "</tr></thead><tbody>" + body + "</tbody></table></div>" +
      '<div class="vcfoot"><span class="muted small">Green = best value. Duct length = horizontal ducts on all storeys; Δp = AHU → worst terminal incl. riser; findings as in the status bar.</span><span class="vcb"><button data-cact="recalc">↻ Recompute</button><button data-cact="csv">Export comparison CSV</button><button class="go" data-cact="close">Close</button></span></div></div>';
    o.querySelector(".vx").onclick = closeAll;
    o.querySelectorAll("[data-cvid]").forEach(function (b) { b.onclick = function () { switchTo(b.getAttribute("data-cvid")); }; });
    o.querySelectorAll("[data-cact]").forEach(function (b) {
      b.onclick = function () { var a = b.getAttribute("data-cact"); if (a === "close") closeAll(); else if (a === "csv") exportCsv(); else if (a === "recalc") { freshen(true).then(function () { toast("Metrics recomputed for all variants"); }); } };
    });
    o.querySelectorAll(".vnote").forEach(function (inp) {
      inp.onfocus = function () { o.__editing = true; };
      inp.onblur = function () { o.__editing = false; var v = byId(inp.getAttribute("data-nvid")); if (v) v.notes = inp.value.trim(); };
      inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === "Enter") inp.blur(); };
    });
  }
  function csvText() {
    var q = function (s) { s = String(s == null ? "" : s); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var lines = [["metric"].concat(S.list.map(function (v) { return v.name; })).map(q).join(";")];
    var R = [
      ["active", function (m, v) { return v.id === S.active ? "yes" : ""; }],
      ["ahu_location", function (m) { return m.ahus.map(function (a) { return a.storey + " " + a.name; }).join(", "); }],
      ["shafts", function (m) { return m.shafts; }], ["shaft_max_fill_pct", function (m) { return m.fill == null ? "" : m.fill; }],
      ["terminals_connected", function (m) { return m.conn; }], ["terminals_total", function (m) { return m.terms; }],
      ["duct_length_m", function (m) { return m.lengthM; }],
      ["crit_dp_zul_pa", function (m) { return m.sup ? m.sup.dp : ""; }], ["crit_dp_zul_storey", function (m) { return m.sup ? m.sup.st : ""; }],
      ["crit_dp_abl_pa", function (m) { return m.eta ? m.eta.dp : ""; }], ["crit_dp_abl_storey", function (m) { return m.eta ? m.eta.st : ""; }],
      ["bsk", function (m) { return m.bsk; }], ["vav_cav", function (m) { return m.vav; }], ["silencers", function (m) { return m.sil; }],
      ["findings", function (m) { return m.find; }], ["notes", function (m, v) { return v.notes || ""; }]
    ];
    R.forEach(function (r) { lines.push([r[0]].concat(S.list.map(function (v) { return v.metrics ? r[1](v.metrics, v) : ""; })).map(q).join(";")); });
    return lines.join("\n");
  }
  function exportCsv() {
    var name = "variants-comparison"; try { name = (window.__proj ? __proj.fileBase(ce.project, G) : "project") + "-variants"; } catch (e) {}
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + csvText()], { type: "text/csv" })); a.download = name + ".csv";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast("Comparison CSV exported");
  }

  document.addEventListener("pointerdown", function (e) {
    var m = document.getElementById("varmenu");
    if (m && !m.contains(e.target) && !(e.target.closest && e.target.closest("#varbtn"))) { m.remove(); paint(); }
  });
  window.addEventListener("resize", function () { var m = document.getElementById("varmenu"); if (m) place(m); });

  function start() {
    if (typeof ce === "undefined" || typeof Rv !== "function") return; // start screen: no building loaded yet
    hook(); adopt(); paint();
    setInterval(function () { try { hook(); if (!document.getElementById("varbtn")) paint(); } catch (e) {} }, 1000);
  }
  window.JarvisVariants = {
    get list() { return S.list; }, get activeId() { return S.active; }, active: active,
    switchTo: switchTo, duplicate: duplicate, newBlank: newBlank, remove: remove, importText: importText,
    rename: function (id, name) { var v = byId(id); if (v && name) { v.name = name; paint(); } return v; },
    setNotes: function (id, t) { var v = byId(id); if (v) { v.notes = t || ""; paint(); } return v; },
    metrics: metricsNow, refreshActive: refreshActive, short: short, freshen: freshen, get computing() { return !!S.computing; }, openCompare: openCompare, closeAll: closeAll, csv: csvText
  };
  if (document.readyState === "complete") start(); else window.addEventListener("load", start);
})();
