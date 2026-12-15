/* Findings action center (P08 A), Corrections view (P08 C) and a quiet fire-layer toggle (P08 D).
   Reads the same sources as the status bar and JarvisTools.get_findings:
   jarvis.checks (bad/warn/info), routing-rule groups (__rrRuleFindings) and pending upstream resizes.
   Fix buttons call the app's existing fix / reroute / preview paths; nothing new is computed here. */
(function () {
  if (!window.__BUILDING) return;
  var CATS = [["all", "All"], ["air", "Air"], ["velocity", "Velocity"], ["shaft", "Shaft"], ["fire", "Fire"], ["routing", "Routing"]];
  var CATN = { air: "Air", velocity: "Velocity", shaft: "Shaft", fire: "Fire", routing: "Routing", other: "Other" };
  var S = { sev: "all", st: "all", cat: "all", q: "", showDis: false, sel: "", sig: "" };
  var FIRE_KEY = "jarvis-ui-fire";

  function $(id) { return document.getElementById(id); }
  function J() { return window.jarvis || window.__jarvisApi || null; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"; }); }
  function txt(s) { return String(s == null ? "" : s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }
  function toast(m) { try { if (typeof me === "function") me(m); } catch (e) { /* toast */ } }
  function bag() { try { return z(); } catch (e) { return {}; } }
  function uniq(a) { var o = []; a.forEach(function (x) { if (x && o.indexOf(x) < 0) o.push(x); }); return o; }
  function storeyList() {
    try { if (typeof ke !== "undefined" && ke && ke.length) return ke.slice(); } catch (e) { /* storeys */ }
    try { return Object.keys(ce.storeys); } catch (e) { return []; }
  }
  function activeSt() { var j = J(); return (j && j.activeSt) || null; }
  function cat(s) {
    s = String(s || "");
    if (/FIRE|BSK|HYG-005|damper|compartment/i.test(s)) return "fire";
    if (/SHAFT|RISER|Risers in shafts|shaft/i.test(s)) return "shaft";
    if (/VEL|SIZE|DP-|velocity|Pa\/m|pinned|m\/s|resize/i.test(s)) return "velocity";
    if (/^RR |Straight|Align|Clearance|Orthogonal|Bend|WALL|route|routing|Keep-outs|corridor|clash/i.test(s)) return "routing";
    if (/AIR|AHU|TERM|ROOM|OVF|air|terminal|room/i.test(s)) return "air";
    return "other";
  }

  /* ---------- dismissed routing-rule groups stay out of every count ---------- */
  function dis() { var b = bag(); return (b && b.dismissedFindings) || {}; }
  var rawRules = window.__rrRuleFindings;
  if (rawRules && !rawRules.__fc) {
    window.__rrRuleFindings = function () {
      var d = dis();
      return rawRules().filter(function (g) { var x = d["RR:" + g.rule]; return !(x && String(x.sig) === String(g.count)); });
    };
    window.__rrRuleFindings.__fc = 1;
  }
  var rawCount = window.__kcFindingCount;
  if (rawCount && !rawCount.__fc) {
    window.__kcFindingCount = function () {
      var r = rawCount();
      try {
        var d = dis(), n = 0;
        rawRules().forEach(function (g) { var x = d["RR:" + g.rule]; if (x && String(x.sig) === String(g.count)) n++; });
        if (n) { r.groups = Math.max(0, r.groups - n); r.n = Math.max(0, r.n - n); }
      } catch (e) { /* rules */ }
      return r;
    };
    window.__kcFindingCount.__fc = 1;
  }

  /* ---------- collect ---------- */
  function collect() {
    var out = [], j = J();
    ((j && j.checks) || []).forEach(function (c, i) {
      if (!c) return;
      var sev = c.lvl === "bad" ? "bad" : c.lvl === "warn" ? "warn" : "info";
      var its = c.items || [];
      var rule = c.rule || "CHECK";
      var msg = txt(c.msg).replace(new RegExp("^" + rule.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&") + "\\s*·\\s*"), "");
      out.push({
        src: "chk", idx: i, key: "c:" + rule + ":" + (c.sig || i), sev: sev, rule: rule, msg: msg, step: c.step || null,
        sts: uniq([c.st].concat(its.map(function (it) { return it && (it.st || it.storey); }))),
        items: its, cat: cat(rule + " " + msg), c: c
      });
    });
    var rules = [];
    try { rules = window.__rrRuleFindings ? window.__rrRuleFindings() : []; } catch (e) { rules = []; }
    rules.forEach(function (g) {
      out.push({
        src: "rr", key: "rr:" + g.rule, sev: "warn", rule: "RULE", name: g.rule, count: g.count,
        msg: "Routing rule “" + g.rule + "” broken by " + g.count + " object(s)",
        sts: uniq(g.objects.map(function (o) { return o.storey; })), objects: g.objects, cat: cat("RR " + g.rule)
      });
    });
    var jobs = [];
    try { jobs = window.__kcPendingResize ? window.__kcPendingResize() : []; } catch (e) { jobs = []; }
    if (jobs && jobs.length) out.push({ src: "size", key: "size-up", sev: "warn", rule: "SIZE-UP", msg: jobs.length + " duct(s) upstream of an edit wait for a resize", sts: uniq(jobs.map(function (x) { return x.st; })), jobs: jobs, cat: "velocity" });
    return out;
  }
  function onStorey(f, st) {
    if (f.src === "rr") return f.objects.some(function (o) { return o.storey === st; });
    if (f.src === "size") return f.sts.indexOf(st) >= 0;
    var its = f.items.filter(function (it) { return it && (it.st || it.storey) === st; });
    return its.length > 0 || f.c.st === st;
  }
  function filterSt() { return S.st === "all" ? null : S.st === "active" ? activeSt() : S.st; }
  function visible(all) {
    var st = filterSt(), q = S.q.toLowerCase();
    return all.filter(function (f) {
      if (S.sev === "all" ? f.sev === "info" : S.sev === "bad" ? f.sev !== "bad" : S.sev === "warn" ? f.sev !== "warn" : f.sev !== "info") return false;
      if (S.cat !== "all" && f.cat !== S.cat) return false;
      if (st && !onStorey(f, st)) return false;
      if (q && (f.rule + " " + (f.name || "") + " " + f.msg + " " + f.sts.join(" ")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  /* ---------- actions ---------- */
  function itemsOn(f) {
    var st = filterSt() || null;
    var its = (f.items || []).filter(function (it) { return it && it.x != null && isFinite(+it.x); });
    var pref = st || activeSt();
    var hit = its.filter(function (it) { return (it.st || it.storey) === pref; });
    return hit.length ? hit : its;
  }
  function selFor(st, id) {
    try { var b = ce.storeys[st] || {}; return (b.segs || {})[id] ? { type: "seg", id: id } : { type: "node", id: id }; } catch (e) { return { type: "node", id: id }; }
  }
  function ptOf(o) {
    try {
      if (o.kind === "seg") { var b = ce.storeys[o.storey], s = b.segs[o.id], a = b.nodes[s.a], c = b.nodes[s.b]; return [(a.x + c.x) / 2, (a.y + c.y) / 2]; }
      if (o.kind === "trunk") {
        var t = (bag().trunks || []).filter(function (x) { return x.id === o.id; })[0];
        var p = t && (t.pts || t.points || t.path);
        if (p && p.length) { var m = p[Math.floor(p.length / 2)]; return [+(m[0] != null ? m[0] : m.x), +(m[1] != null ? m[1] : m.y)]; }
      }
    } catch (e) { /* geometry */ }
    return null;
  }
  function openF(f) {
    if (typeof kcOpenFinding !== "function") return false;
    var w = window.__wheel, show = w && w.show, frontW = w && w.front;
    if (w) {
      w.show = function (id) { if (id !== "checks") return show.apply(w, arguments); };
      w.front = function (id) { if (id !== "checks") return frontW.apply(w, arguments); };
    }
    try { kcOpenFinding(f); } finally { if (w) { w.show = show; w.front = frontW; } }
    return true;
  }
  function focus(f, item) {
    S.sel = f.key;
    window.__kcSel = f.key;
    if (f.src === "rr") {
      var st = filterSt() || (f.sts.indexOf(activeSt()) >= 0 ? activeSt() : f.sts[0]);
      var objs = f.objects.filter(function (o) { return o.storey === st; });
      var o = item || objs[0];
      if (!o) return toast("No object on this storey");
      var multi = (item ? [item] : objs).slice(0, 24).map(function (x) { return { type: x.kind === "trunk" ? "trunk" : x.kind === "node" ? "node" : "seg", id: x.id }; });
      var p = ptOf(o) || [null, null];
      openF({ key: f.key, storey: o.storey, x: p[0], y: p[1], sel: multi[0], multi: multi.length > 1 ? multi : null, rule: f.name, msg: f.msg });
    } else if (f.src === "size") {
      var jb = f.jobs[0];
      var pp = ptOf({ kind: "seg", storey: jb.st, id: jb.id }) || [null, null];
      openF({ key: f.key, storey: jb.st, x: pp[0], y: pp[1], sel: { type: "seg", id: jb.id }, rule: f.rule, msg: f.msg });
    } else {
      var it = item || itemsOn(f)[0];
      if (!it) {
        var s0 = filterSt() || f.sts[0];
        if (s0) { try { J().setStorey(s0); } catch (e) { /* storey */ } toast(f.rule + ": no single location — storey " + s0 + " shown"); }
        else toast(f.rule + ": project-wide finding, no location on the plan");
        render(true);
        return;
      }
      var st2 = it.st || it.storey || f.c.st;
      openF({ key: f.key, step: f.step, rule: f.rule, msg: f.c.msg, why: f.c.why, items: [it], storey: st2, x: it.x, y: it.y, sel: it.sel ? selFor(st2, it.sel) : null });
    }
    render(true);
    setTimeout(function () { if (window.__uiDock) window.__uiDock.front("fcenter"); }, 30);
  }
  function fixOf(f) {
    var r = f.rule + " " + f.msg;
    if (f.src === "size") return { label: "Preview resize", go: function () { if (window.__kcPreviewResize) window.__kcPreviewResize(); } };
    if (f.src === "rr") {
      var st = filterSt() || (f.sts.indexOf(activeSt()) >= 0 ? activeSt() : f.sts[0]);
      var seg = f.objects.filter(function (o) { return o.kind === "seg" && o.storey === st; })[0];
      if (seg && window.__rrReroute) return { label: "Reroute", go: function () { focus(f, seg); toast("Re-routing " + seg.id + "…"); window.__rrReroute(seg.storey, seg.id); } };
      return null;
    }
    if (/^PLENUM-PAR/.test(f.rule) && window.__jmSeparate) {
      var stp = filterSt() || (f.sts.indexOf(activeSt()) >= 0 ? activeSt() : f.sts[0]);
      return { label: "Separate side by side", go: function () { var r = window.__jmSeparate(stp); if (r && r.summary) toast(r.summary); } };
    }
    if (/^PLENUM-(CLEAR|CROSS|FIT)/.test(f.rule) && window.JarvisProposals && window.JarvisProposals.proposeVoid) {
      var stv = filterSt() || (f.sts.indexOf(activeSt()) >= 0 ? activeSt() : f.sts[0]);
      var nd = window.JarvisProposals.voidNeed(stv);
      if (nd && !nd.fits) return { label: "Propose void " + nd.proposeMm + " mm", go: function () { var r = window.JarvisProposals.proposeVoid(stv, { source: "engineer", force: true }); toast(r.summary || r.error); } };
    }
    if (/^FIRE-001/.test(f.rule) && window.fcDamperTodos) {
      var todo = []; try { todo = window.fcDamperTodos(); } catch (e) { todo = []; }
      if (todo.length) return { label: "Place " + todo.length + " BSK", go: function () { window.fcAcceptDampers(); } };
    }
    if (/^FIRE-/.test(f.rule) && /NO_DATA|compartment/i.test(f.msg + " " + (f.items || []).map(function (i) { return i && i.text; }).join(" ")) && window.fcOpen) return { label: "Set compartments", go: function () { window.fcOpen(); } };
    if (f.rule === "AIR-004") return { label: "Fix", kc: true };
    if (f.rule === "AHU-CONN") return { label: "Connect", kc: true };
    if (/VEL|SIZE|DUCT/.test(r) && window.__kcPendingResize && window.__kcPendingResize().length) return { label: "Resize", kc: true };
    if (/TERM|CONN|NET|ROOM|not connected|terminal|unassigned/i.test(r) && f.sev !== "info") return { label: "Fix", kc: true };
    return null;
  }
  function runFix(f) {
    var fx = fixOf(f);
    if (!fx) return;
    if (!fx.kc) { fx.go(); setTimeout(function () { render(true); }, 400); return; }
    try { if (window.__kcRenderChecks) window.__kcRenderChecks(); } catch (e) { /* list */ }
    var list = (J() && J().checks) || [], o = -1;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].rule === f.c.rule && (list[i].sig || i) === (f.c.sig || f.idx)) { o = i; break; }
    if (o < 0) o = list.indexOf(f.c);
    var b = document.querySelector('#kcchk [data-kc="fix"][data-i="' + o + '"]');
    if (b) b.click(); else toast("No automatic fix for " + f.rule);
    setTimeout(function () { try { window.__kcRenderChecks(); } catch (e) { /* list */ } render(true); }, 500);
  }
  function elemText(f) {
    if (f.src === "rr") {
      var st = filterSt() || f.sts[0];
      var o = f.objects.filter(function (x) { return !st || x.storey === st; }).slice(0, 4);
      return o.map(function (x) { return x.kind + " " + x.id + (x.storey ? " (" + x.storey + ")" : ""); }).join(", ");
    }
    if (f.src === "size") return f.jobs.slice(0, 4).map(function (x) { return "seg " + x.id + " (" + x.st + ")"; }).join(", ");
    var it = itemsOn(f)[0] || (f.items || [])[0];
    return it ? txt(it.text) + (it.sel ? " [" + it.sel + "]" : "") : "";
  }
  function ask(f) {
    var j = J();
    var sevT = f.sev === "bad" ? "error" : f.sev === "warn" ? "warning" : "info";
    var st = filterSt() || (f.sts.length === 1 ? f.sts[0] : f.sts.length ? f.sts.join(", ") : "project-wide");
    var el = elemText(f);
    var q = "Finding " + (f.src === "rr" ? "routing rule “" + f.name + "”" : f.rule) + " (" + sevT + ") on " + st + ": " + f.msg + (el ? " — element: " + el : "") + ". Diagnose it with your tools and propose a fix as a preview.";
    try { if (j && !j.jarvisOpen) j.toggleJarvis(true); } catch (e) { /* panel */ }
    try { if (j && j.setJarvisTab) j.setJarvisTab("chat"); } catch (e) { /* tab */ }
    var tries = 0;
    (function fill() {
      var inp = $("jin");
      if (!inp && tries++ < 20) return setTimeout(fill, 60);
      if (!inp) return;
      inp.value = q;
      try { inp.focus(); inp.setSelectionRange(q.length, q.length); } catch (e) { /* focus */ }
      window.__fcAsked = q;
      if (window.__uiDock) window.__uiDock.front("jarvis");
    })();
  }
  function dismiss(f) {
    if (f.src === "size") return;
    var k = f.src === "rr" ? "RR:" + f.name : f.c.rule || f.rule;
    var sig = f.src === "rr" ? String(f.count) : f.c.sig;
    if (f.src !== "rr" && sig == null) { try { sig = p05eSig(f.c); } catch (e) { /* signature */ } }
    var rec = { sig: sig, reason: "", at: new Date().toISOString(), msg: f.src === "rr" ? f.msg : f.msg, st: f.sts.join(", "), sev: f.sev };
    var run = function () {
      var b = bag();
      b.dismissedFindings = b.dismissedFindings || {};
      b.dismissedFindings[k] = rec;
      try { cdPush({ diff: [k + " · " + rec.msg] }, { result: "dismissed", reason: "Dismissed " + k }); } catch (e) { /* log */ }
    };
    try { if (typeof Ne === "function") Ne(run); else run(); } catch (e) { run(); }
    try { if (window.__kcRenderChecks) window.__kcRenderChecks(); } catch (e) { /* list */ }
    toast("Dismissed " + k + " until the result changes");
    render(true);
  }
  function restore(k) {
    var run = function () { var b = bag(); if (b.dismissedFindings) delete b.dismissedFindings[k]; };
    try { if (typeof Ne === "function") Ne(run); else run(); } catch (e) { run(); }
    try { if (window.__kcRenderChecks) window.__kcRenderChecks(); } catch (e) { /* list */ }
    toast("Restored " + k);
    render(true);
  }

  /* ---------- render ---------- */
  function root() {
    var el = $("fcenter");
    if (el) return el;
    el = document.createElement("div");
    el.id = "fcenter";
    el.innerHTML = '<div class="fc-head"><b>Findings</b><span class="fc-total"></span><span class="sp"></span><button type="button" class="fc-x" title="Close">✕</button></div>'
      + '<div class="fc-bar fc-sevs"></div>'
      + '<div class="fc-filt"><select class="fc-stsel" title="Storey"></select><input class="fc-q" placeholder="Search rule, room, text…" spellcheck="false"></div>'
      + '<div class="fc-bar fc-cats"></div><div class="fc-list"></div>'
      + '<div class="fc-foot"><button type="button" data-fa="showdis"></button><span class="sp"></span><button type="button" data-fa="classic" title="Old checks list with routing-rule details">Classic list</button></div>';
    el.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
    el.addEventListener("keydown", function (ev) { ev.stopPropagation(); if (ev.key === "Escape") close(); });
    el.querySelector(".fc-x").onclick = close;
    el.querySelector(".fc-q").oninput = function () { S.q = this.value; render(true); };
    el.querySelector(".fc-stsel").onchange = function () { S.st = this.value; render(true); };
    el.addEventListener("click", onClick);
    document.body.appendChild(el);
    return el;
  }
  var cache = [];
  function onClick(ev) {
    var b = ev.target.closest("[data-fa]");
    if (!b) return;
    ev.preventDefault();
    var a = b.dataset.fa;
    if (a === "sev") { S.sev = b.dataset.v; return render(true); }
    if (a === "cat") { S.cat = b.dataset.v; return render(true); }
    if (a === "showdis") { S.showDis = !S.showDis; return render(true); }
    if (a === "restore") return restore(b.dataset.k);
    if (a === "classic") { if (window.__fcOldOpen) window.__fcOldOpen(); return; }
    var f = cache.filter(function (x) { return x.key === b.closest("[data-k]").dataset.k; })[0];
    if (!f) return;
    if (a === "focus") return focus(f);
    if (a === "item") {
      var i = +b.dataset.i;
      return focus(f, f.src === "rr" ? f.objects[i] : f.items[i]);
    }
    if (a === "fix") return runFix(f);
    if (a === "ask") return ask(f);
    if (a === "dis") return dismiss(f);
  }
  function stPill(f) {
    if (!f.sts.length) return '<span class="fc-st" style="background:#f1f4f8;color:#5b6673">Project</span>';
    var st = filterSt();
    if (st && f.sts.indexOf(st) >= 0) return '<span class="fc-st">' + esc(st) + (f.sts.length > 1 ? " +" + (f.sts.length - 1) : "") + "</span>";
    return '<span class="fc-st" title="' + esc(f.sts.join(", ")) + '">' + esc(f.sts[0]) + (f.sts.length > 1 ? " +" + (f.sts.length - 1) : "") + "</span>";
  }
  function itemsHtml(f) {
    var rows = [], st = filterSt();
    if (f.src === "rr") {
      f.objects.forEach(function (o, i) { if (!st || o.storey === st) rows.push('<a data-fa="item" data-i="' + i + '">' + esc(o.storey + " · " + o.kind + " " + o.id) + "</a>"); });
    } else if (f.src === "chk") {
      f.items.forEach(function (it, i) {
        if (!it) return;
        var s = it.st || it.storey;
        if (st && s && s !== st) return;
        var loc = it.x != null && isFinite(+it.x);
        rows.push(loc ? '<a data-fa="item" data-i="' + i + '">' + esc(txt(it.text)) + "</a>" : "<div>" + esc(txt(it.text)) + "</div>");
      });
    }
    if (!rows.length) return "";
    if (rows.length === 1) return '<div class="fc-it">' + rows[0] + "</div>";
    var more = rows.length > 12 ? '<div class="fc-note">+' + (rows.length - 12) + " more</div>" : "";
    return '<details class="fc-it"><summary>' + rows.length + " element" + (rows.length === 1 ? "" : "s") + "</summary>" + rows.slice(0, 12).join("") + more + "</details>";
  }
  function card(f) {
    var fx = fixOf(f);
    var canFocus = f.src !== "chk" || itemsOn(f).length || f.sts.length;
    var n = f.src === "rr" ? f.count : f.src === "chk" ? f.items.length : f.jobs.length;
    var code = f.src === "rr" ? "RULE · " + f.name : f.rule;
    return '<div class="fc-card ' + f.sev + (S.sel === f.key ? " sel" : "") + '" data-k="' + esc(f.key) + '">'
      + '<div class="fc-r1"><span class="fc-dot"></span><span class="fc-code" title="' + esc(code) + '">' + esc(code) + "</span>" + stPill(f) + '<span class="fc-cat">' + CATN[f.cat] + '</span><span class="sp" style="flex:1"></span>' + (n > 1 ? '<span class="fc-n">' + n + "×</span>" : "") + "</div>"
      + '<div class="fc-msg">' + esc(f.msg) + "</div>" + itemsHtml(f)
      + '<div class="fc-acts">' + (canFocus ? '<button type="button" data-fa="focus" title="Switch storey, select and frame">Focus</button>' : "")
      + (fx ? '<button type="button" class="pri" data-fa="fix">' + esc(fx.label) + "</button>" : "")
      + '<button type="button" class="ask" data-fa="ask" title="Open Jarvis with this finding">Ask Jarvis</button>'
      + (f.src !== "size" ? '<button type="button" class="quiet" data-fa="dis" title="Hide until the result changes">Dismiss</button>' : "")
      + "</div></div>";
  }
  function disList() {
    var d = dis(), keys = Object.keys(d);
    return keys.map(function (k) {
      var r = d[k] || {};
      return '<div class="fc-card dis" data-k="dis:' + esc(k) + '"><div class="fc-r1"><span class="fc-dot"></span><span class="fc-code">' + esc(k.indexOf("RR:") === 0 ? "RULE · " + k.slice(3) : k) + "</span>" + (r.st ? '<span class="fc-st">' + esc(String(r.st).split(", ")[0]) + "</span>" : "") + '<span class="sp" style="flex:1"></span><span class="fc-n">' + esc(String(r.at || "").slice(0, 10)) + "</span></div>"
        + '<div class="fc-msg">' + esc(r.msg || r.reason || "Dismissed until the result changes") + "</div>"
        + '<div class="fc-acts"><button type="button" data-fa="restore" data-k="' + esc(k) + '">Restore</button></div></div>';
    }).join("");
  }
  function render(force) {
    var el = $("fcenter");
    if (!el || !el.classList.contains("on")) return;
    var all = collect();
    cache = all;
    var cnt = window.__kcFindingCount ? window.__kcFindingCount() : null;
    var nb = all.filter(function (f) { return f.sev === "bad"; }).length, nw = all.filter(function (f) { return f.sev === "warn"; }).length, ni = all.filter(function (f) { return f.sev === "info"; }).length;
    var total = nb + nw;
    var nd = Object.keys(dis()).length;
    var sig = [total, ni, nd, activeSt(), S.sev, S.st, S.cat, S.q, S.showDis, S.sel, all.map(function (f) { return f.key + f.msg.length; }).join("|")].join("#");
    if (!force && sig === S.sig) return;
    S.sig = sig;
    var tot = el.querySelector(".fc-total");
    tot.textContent = String(cnt ? cnt.n : total);
    tot.className = "fc-total" + (nb ? "" : nw ? " warn" : " ok");
    el.dataset.total = String(total);
    var pill = function (v, l, n, col) { return '<button type="button" class="fc-pill' + (S.sev === v ? " on" : "") + '" data-fa="sev" data-v="' + v + '">' + (col ? '<i style="background:' + col + '"></i>' : "") + l + " <b>" + n + "</b></button>"; };
    el.querySelector(".fc-sevs").innerHTML = pill("all", "All", total) + pill("bad", "Errors", nb, "#d92d20") + pill("warn", "Warnings", nw, "#f59e0b") + pill("info", "Info", ni, "#5b8fc7");
    var base = all.filter(function (f) { return S.sev === "all" ? f.sev !== "info" : f.sev === S.sev; });
    el.querySelector(".fc-cats").innerHTML = CATS.map(function (c) {
      var n = c[0] === "all" ? base.length : base.filter(function (f) { return f.cat === c[0]; }).length;
      return '<button type="button" class="fc-pill chip' + (S.cat === c[0] ? " on" : "") + '" data-fa="cat" data-v="' + c[0] + '">' + c[1] + (c[0] === "all" ? "" : " <b>" + n + "</b>") + "</button>";
    }).join("");
    var ss = el.querySelector(".fc-stsel");
    var opts = '<option value="all">All storeys</option><option value="active">Active storey' + (activeSt() ? " (" + esc(activeSt()) + ")" : "") + "</option>" + storeyList().map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + "</option>"; }).join("");
    if (ss.dataset.o !== opts) { ss.innerHTML = opts; ss.dataset.o = opts; }
    ss.value = S.st;
    var vis = visible(all);
    var list = el.querySelector(".fc-list");
    var keep = list.scrollTop;
    var html = vis.length ? vis.map(card).join("") : '<div class="fc-empty">' + (all.length ? "No findings match these filters." : "No findings. ✓") + "</div>";
    if (S.sev === "info" && vis.length) html = '<div class="fc-note">Info notes are not counted in the status bar.</div>' + html;
    if (S.showDis) html += '<div class="fc-note" style="margin-top:6px">Dismissed (' + nd + ")</div>" + (disList() || '<div class="fc-empty">Nothing dismissed.</div>');
    list.innerHTML = html;
    list.scrollTop = keep;
    el.querySelector('[data-fa="showdis"]').textContent = (S.showDis ? "Hide dismissed" : "Show dismissed") + " (" + nd + ")";
  }
  function open() {
    var el = root();
    el.classList.add("on");
    try { if (window.__kcRenderChecks) window.__kcRenderChecks(); } catch (e) { /* list */ }
    render(true);
    if (window.__uiDock) window.__uiDock.front("fcenter");
  }
  function close() {
    var el = $("fcenter");
    if (el) el.classList.remove("on");
    if (window.__uiDock) window.__uiDock.layout();
  }
  window.__fcOpen = open;
  window.__fcClose = close;
  window.__fcState = function () { return { filter: JSON.parse(JSON.stringify(S)), total: +(($("fcenter") || {}).dataset || {}).total || 0, shown: document.querySelectorAll("#fcenter .fc-list .fc-card:not(.dis)").length }; };
  window.__fcOldOpen = window.__kcOpenFindings;
  window.__kcOpenFindings = function () { open(); };
  window.__rrShowFindings = function () { open(); };
  setInterval(function () { try { render(false); } catch (e) { /* list */ } }, 1000);

  /* ---------- quiet fire layer: remembered toggle ---------- */
  window.__uiFire = function (v) {
    if (v != null) {
      try { localStorage.setItem(FIRE_KEY, v ? "1" : "0"); } catch (e) { /* private mode */ }
      if (window.__fcShow) window.__fcShow(!!v);
      toast("Fire layer " + (v ? "on" : "off"));
    }
    return window.__fcShow ? !!window.__fcShow() : false;
  };
  try { var fv = localStorage.getItem(FIRE_KEY); if (fv != null && window.__fcShow) window.__fcShow(fv === "1"); } catch (e) { /* private mode */ }

  /* ---------- Corrections view ---------- */
  var CD = { q: "", step: "", res: "" };
  function resCls(r) { r = String(r || ""); return /partly/.test(r) ? "partly" : /accept/.test(r) ? "accepted" : /reject/.test(r) ? "rejected" : /edit/.test(r) ? "edited" : /dismiss/.test(r) ? "dismissed" : ""; }
  function target(r) {
    var t = [];
    var txtAll = (r.proposal || []).join(" ") + " " + (r.reason || "");
    var m = txtAll.match(/\b(\d\.(?:UG|OG)|EG|DA|UG)\b/);
    if (m) t.push(m[1]);
    if (r.change && r.change.rooms && r.change.rooms.length) t.push(r.change.rooms.length + " room(s)");
    if (r.change && r.change.segs && r.change.segs.length) t.push(r.change.segs.length + " duct(s)");
    if (r.routing) { try { t.push(typeof rtSum === "function" ? rtSum(r.routing) : "routing"); } catch (e) { t.push("routing"); } }
    return t;
  }
  function cdRender2() {
    var el = $("cdview");
    if (!el) return;
    el.classList.add("uip-cd");
    var rows = (bag().corrections || []).slice();
    var steps = uniq(rows.map(function (r) { return r.step; }));
    var results = uniq(rows.map(function (r) { return r.result; }).concat(["accepted", "rejected", "partly accepted", "edited", "dismissed"]));
    var q = CD.q.toLowerCase();
    var view = rows.filter(function (r) {
      if (CD.step && r.step !== CD.step) return false;
      if (CD.res && r.result !== CD.res) return false;
      if (q && JSON.stringify(r).toLowerCase().indexOf(q) < 0) return false;
      return true;
    }).reverse();
    var list = view.map(function (r) {
      var d = r.at ? new Date(r.at) : null;
      var tm = d && !isNaN(d) ? ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) : "–";
      var dt = d && !isNaN(d) ? d.toLocaleDateString(undefined, { day: "2-digit", month: "short" }) : "";
      var prop = (r.proposal || []).map(txt).filter(Boolean);
      return '<div class="cd-row"><div class="cd-time">' + tm + "<small>" + esc(dt) + '</small></div><div class="cd-top"><span class="cd-res ' + resCls(r.result) + '">' + esc(r.result || "entry") + "</span>"
        + (r.step ? '<span class="cd-step">' + esc(r.step) + "</span>" : "") + target(r).map(function (t) { return '<span class="cd-tgt">' + esc(t) + "</span>"; }).join("") + "</div>"
        + (prop.length ? '<div class="cd-txt">' + esc(prop.slice(0, 3).join(" · ")) + (prop.length > 3 ? " · +" + (prop.length - 3) : "") + "</div>" : "")
        + (r.reason ? '<div class="cd-note">' + esc(r.reason) + "</div>" : "") + "</div>";
    }).join("") || '<div class="cd-empty">' + (rows.length ? "No entries match." : "No corrections yet. Accepted, rejected, edited and dismissed proposals land here.") + "</div>";
    var active = document.activeElement && document.activeElement.id === "cdq";
    el.innerHTML = '<div class="cd-head"><b>Corrections</b><span class="cd-n">' + view.length + (view.length !== rows.length ? " / " + rows.length : "") + '</span><span class="sp"></span><button type="button" id="cdx" title="Close">✕</button></div>'
      + '<div class="cd-filt"><input id="cdq" placeholder="Search…" value="' + esc(CD.q) + '" spellcheck="false"><select id="cdstep"><option value="">All steps</option>' + steps.map(function (s) { return '<option value="' + esc(s) + '"' + (s === CD.step ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + '</select><select id="cdres"><option value="">All results</option>' + results.map(function (s) { return '<option value="' + esc(s) + '"' + (s === CD.res ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + '</select><button type="button" class="cd-ex" id="cdex">Export JSON</button></div>'
      + '<div class="cd-list">' + list + "</div>";
    if (!el._uip) { el._uip = 1; el.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); }); }
    el.querySelector("#cdx").onclick = function () { el.remove(); };
    var qi = el.querySelector("#cdq");
    qi.oninput = function () { CD.q = this.value; cdRender2(); };
    qi.onkeydown = function (ev) { ev.stopPropagation(); };
    if (active) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
    el.querySelector("#cdstep").onchange = function () { CD.step = this.value; cdRender2(); };
    el.querySelector("#cdres").onchange = function () { CD.res = this.value; cdRender2(); };
    el.querySelector("#cdex").onclick = function () {
      var blob = new Blob([JSON.stringify(bag().corrections || [], null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "jarvis-corrections.json";
      a.click();
    };
    if (window.__uiDock) window.__uiDock.front("cdview");
  }
  if (typeof window.cdRender === "function") window.cdRender = cdRender2;
})();
