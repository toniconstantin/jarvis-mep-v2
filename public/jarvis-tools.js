/* Jarvis deterministic tools: exact live-model numbers and the same tested actions the
   engineer clicks, as tool calls for the in-app Jarvis chat (and for automated checks).
   Registry: window.JarvisTools = { definitions, names, execute(name, args), label(name, args) }.
   The tools are also registered with the chat's command table (Xf / _s / ny), so the LLM loop
   runs them through eh() like every other Jarvis command. Async tools are awaited by the loop.
   Also: TGA engineering rules appended to Jarvis's system prompt, and tool chips in the chat. */
(function () {
  "use strict";

  // ---- helpers ----------------------------------------------------------------------------------
  function r1(x) { return x == null || !isFinite(+x) ? null : Math.round(+x * 10) / 10; }
  function r0(x) { return x == null || !isFinite(+x) ? null : Math.round(+x); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function low(s) { return String(s == null ? "" : s).toLowerCase(); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function con() { return (ce && ce.constraints) || {}; }
  function storeyList() { try { if (typeof ke !== "undefined" && ke && ke.length) return ke.slice(); } catch (e) {} return Object.keys((ce && ce.storeys) || {}); }
  function activeSt() { try { return G; } catch (e) { return null; } }
  function sysLabel(s) { return s === "SUP" ? "ZUL" : s === "ETA" ? "ABL" : s === "ODA" ? "AUL" : s === "EHA" ? "FOL" : s; }
  function toast(t) { try { me(t); } catch (e) {} }
  function calcAll() { try { return Us || {}; } catch (e) { return {}; } }
  function normSt(s) {
    if (s == null || s === "") return null;
    var list = storeyList(), t = String(s).trim();
    if (/^(active|current|aktiv|curent)$/i.test(t)) return activeSt();
    for (var i = 0; i < list.length; i++) if (low(list[i]) === low(t) || low(list[i]).replace(/[\s.]/g, "") === low(t).replace(/[\s.]/g, "")) return list[i];
    try { var r = ty(z1(t)); if (list.indexOf(r) >= 0) return r; } catch (e) {}
    return undefined;
  }
  function badStorey(s) { return { error: "unknown storey " + s, storeys: storeyList(), summary: "Unknown storey " + s + " (storeys: " + storeyList().join(", ") + ")" }; }
  function ahuById(id) { var a = (con().ahus || []).filter(function (x) { return x.id === id; })[0]; return a || null; }
  function ahuName(id) { var a = ahuById(id); return a ? (a.name || a.id) : (id || null); }
  function variantsApi() { return window.JarvisVariants || null; }
  function activeVariant() { var V = variantsApi(), v = V && V.active(); return v ? { id: v.id, name: v.name } : null; }
  function liveMetrics() { var V = variantsApi(); return V ? V.metrics() : null; }
  function connSet(st) { var o = {}, U = calcAll()[st]; ((U && U.paths) || []).forEach(function (p) { o[p.terminal] = p; }); return o; }
  function roomRows(sts) { try { return nM(sts); } catch (e) { return []; } }
  function chainAll() { try { return window.JarvisChain ? JarvisChain.all() : []; } catch (e) { return []; } }
  function dampers() { try { return jarvis.dampers || []; } catch (e) { return []; } }
  function settle(ms) {
    var V = variantsApi();
    var t0 = Date.now();
    return (function loop() {
      if (V && V.computing && Date.now() - t0 < 60000) return wait(250).then(loop);
      return wait(ms == null ? 700 : ms);
    })();
  }
  function metricLine(m) {
    if (!m) return "no metrics";
    return m.conn + "/" + m.terms + " terminals connected, " + m.lengthM + " m duct, ZUL " + (m.sup ? r1(m.sup.dp) + " Pa (" + m.sup.st + ")" : "–") +
      ", ABL " + (m.eta ? r1(m.eta.dp) + " Pa (" + m.eta.st + ")" : "–") + ", " + m.bsk + " BSK / " + m.vav + " VAV / " + m.sil + " silencers, " + m.find + " findings";
  }
  function metricObj(m) {
    if (!m) return null;
    return {
      ahus: (m.ahus || []).map(function (a) { return a.storey + " · " + a.name; }),
      shafts: m.shafts, shaftMaxFillPct: m.fill, terminalsConnected: m.conn, terminalsTotal: m.terms, ductLengthM: m.lengthM,
      critZul: m.sup ? { pa: r1(m.sup.dp), storey: m.sup.st } : null, critAbl: m.eta ? { pa: r1(m.eta.dp), storey: m.eta.st } : null,
      bsk: m.bsk, vav: m.vav, silencers: m.sil, findings: { total: m.find, bad: m.bad || 0, warn: m.warn || 0 }
    };
  }
  function delta(a, b) {
    if (!a || !b) return null;
    var d = {}, k = [["terminalsConnected", "conn"], ["terminalsTotal", "terms"], ["ductLengthM", "lengthM"], ["bsk", "bsk"], ["vav", "vav"], ["silencers", "sil"], ["findings", "find"]];
    k.forEach(function (x) { if (a[x[1]] !== b[x[1]]) d[x[0]] = [a[x[1]], b[x[1]]]; });
    var pa = function (m, s) { return m[s] ? r1(m[s].dp) : null; };
    if (pa(a, "sup") !== pa(b, "sup")) d.critZulPa = [pa(a, "sup"), pa(b, "sup")];
    if (pa(a, "eta") !== pa(b, "eta")) d.critAblPa = [pa(a, "eta"), pa(b, "eta")];
    return d;
  }
  function terminalCount() { var n = 0; for (var st in (ce.storeys || {})) { var b = ce.storeys[st]; for (var id in b.nodes) if (b.nodes[id].kind === "terminal") n++; } return n; }

  // ---- schema helpers ---------------------------------------------------------------------------
  function obj(p, req) { return { type: "object", properties: p || {}, required: req || [], additionalProperties: false }; }
  function str(d, en) { var o = { type: "string", description: d }; if (en) o.enum = en; return o; }
  function num(d) { return { type: "number", description: d }; }
  function int(d) { return { type: "integer", description: d }; }
  function bool(d) { return { type: "boolean", description: d }; }

  // ---- read tools -------------------------------------------------------------------------------
  function getProjectSummary() {
    var m = liveMetrics(), rows = roomRows(storeyList()), c = con();
    var zul = 0, abl = 0, withAir = 0;
    rows.forEach(function (h) { var s = +h.f.qSup || 0, e = +h.f.qEta || 0; zul += s; abl += e; if (s > 0 || e > 0) withAir++; });
    var loads = {}; try { loads = jarvis.shaftLoads || {}; } catch (e) {}
    var shafts = (c.shafts || []).filter(function (s) { return s.status !== "ignored"; }).map(function (s) { var l = loads[s.id]; return { id: s.id, fillPct: l && isFinite(l.util) ? Math.round(l.util * 100) : null }; });
    var ff = window.__kcFindingCount ? __kcFindingCount() : { n: 0, bad: 0, warn: 0, groups: 0 };
    var B = window.__BUILDING || {};
    var v = activeVariant();
    var out = {
      building: B.name || ce.project || "Building", activeVariant: v && v.name, activeStorey: activeSt(),
      storeys: storeyList(), storeyCount: storeyList().length,
      rooms: rows.length, roomsWithAir: withAir, totalZulM3h: Math.round(zul), totalAblM3h: Math.round(abl),
      ahus: (c.ahus || []).filter(function (a) { return a.status !== "ignored"; }).map(function (a) { return { id: a.id, name: a.name || a.id, storey: a.storey || null, type: a.type || null }; }),
      shafts: { count: shafts.length, maxFillPct: m ? m.fill : null, list: shafts },
      terminals: { connected: m && m.conn, total: m && m.terms },
      ductLengthM: m && m.lengthM,
      critical: { zul: m && m.sup ? { pa: r1(m.sup.dp), storey: m.sup.st } : null, abl: m && m.eta ? { pa: r1(m.eta.dp), storey: m.eta.st } : null },
      components: { bsk: m && m.bsk, vav: m && m.vav, silencers: m && m.sil },
      findings: { total: ff.n, bad: ff.bad, warn: ff.warn, ruleGroups: ff.groups },
      settings: { vmaxMs: ce.settings && ce.settings.vmax, rmaxPaM: ce.settings && ce.settings.rmax }
    };
    out.summary = (v ? v.name.split(" — ")[0] + ": " : "") + metricLine(m) + "; " + out.rooms + " rooms, ZUL " + out.totalZulM3h + " / ABL " + out.totalAblM3h + " m³/h";
    return out;
  }

  function getFindings(a) {
    a = a || {};
    var sev = a.severity ? low(a.severity) : "all", st = a.storey ? normSt(a.storey) : null, lim = Math.max(1, Math.min(50, +a.limit || 20));
    if (a.storey && st === undefined) return badStorey(a.storey);
    var items = [];
    ((jarvis && jarvis.checks) || []).forEach(function (c) {
      if (!c) return;
      var lvl = c.lvl === "bad" ? "bad" : c.lvl === "warn" ? "warn" : "info";
      var its = (c.items || []).filter(function (x) { return !st || x.st === st || (!x.st && c.st === st); });
      if (st && !its.length && c.st !== st) return;
      items.push({ severity: lvl, rule: c.rule || null, step: c.step || null, message: c.msg, count: (c.items || []).length, onStorey: st ? its.length : undefined,
        items: its.slice(0, 5).map(function (x) { return x.text + (x.st ? " [" + x.st + "]" : ""); }) });
    });
    var rules = window.__rrRuleFindings ? __rrRuleFindings() : [];
    rules.forEach(function (g) {
      var objs = g.objects.filter(function (o) { return !st || o.storey === st; });
      if (!objs.length) return;
      var by = {}; objs.forEach(function (o) { by[o.storey || "?"] = (by[o.storey || "?"] || 0) + 1; });
      items.push({ severity: "rule", rule: g.rule, step: "routing-rules", message: "Routing rule \"" + g.rule + "\" broken by " + objs.length + " object(s)", count: g.count,
        onStorey: st ? objs.length : undefined, items: Object.keys(by).map(function (k) { return k + ": " + by[k]; }) });
    });
    try { var pr = window.__kcPendingResize ? __kcPendingResize() : []; if (pr && pr.length) items.push({ severity: "warn", rule: "SIZE", step: "sizing", message: pr.length + " duct(s) waiting for a resize", count: pr.length, items: [] }); } catch (e) {}
    var ff = window.__kcFindingCount ? __kcFindingCount() : { n: 0, bad: 0, warn: 0, groups: 0 };
    var want = items.filter(function (x) { return sev === "all" ? x.severity !== "info" : x.severity === sev; });
    var order = { bad: 0, warn: 1, rule: 2, info: 3 };
    want.sort(function (x, y) { return order[x.severity] - order[y.severity]; });
    var shown = want.slice(0, lim);
    return {
      totals: { total: ff.n, bad: ff.bad, warn: ff.warn, ruleGroups: ff.groups },
      filter: { severity: sev, storey: st || null }, matching: want.length, shown: shown.length, findings: shown,
      summary: ff.n + " findings (" + ff.bad + " bad · " + ff.warn + " warn · " + ff.groups + " rule groups)" + (sev !== "all" || st ? "; " + want.length + " match the filter" : "")
    };
  }

  function roomInfo(h, conn) {
    var st = h.st, b = ce.storeys[st] || { nodes: {} }, r = h.r;
    var terms = Object.keys(b.nodes).map(function (k) { return b.nodes[k]; }).filter(function (n) { return n.kind === "terminal" && (n.roomId === r.id || String(n.roomNo) === String(r.no)); });
    var cs = conn[st] || (conn[st] = connSet(st));
    var parts = chainAll().filter(function (p) { return p.st === st && String(p.room) === String(r.no); });
    var dsegs = {}; dampers().forEach(function (d) { if (d.st === st) { var k = String(d.key).split("|"); dsegs[k[k.length - 1]] = 1; } });
    var bsk = {};
    terms.forEach(function (t) { var p = cs[t.id]; ((p && p.segs) || []).forEach(function (s) { if (dsegs[s]) bsk[s] = 1; }); });
    var tl = terms.map(function (t) {
      var ps = t.productSnap || {};
      return { id: t.id, sys: sysLabel(t.sys), product: ps.model ? (ps.manufacturer + " " + ps.model) : (t.diffuser || null), series: ps.series || null, flowM3h: r0(t.flowOverride != null ? t.flowOverride : t.q), connected: !!cs[t.id] };
    });
    var nc = tl.filter(function (t) { return t.connected; }).length;
    var need = (+h.f.qSup || 0) > 0 || (+h.f.qEta || 0) > 0;
    return {
      key: h.key, storey: st, no: r.no, name: r.name, din: r.din || null, areaM2: r1(r.area),
      requirement: { zulM3h: r0(h.f.qSup), ablM3h: r0(h.f.qEta), overflowM3h: r0(h.f.overflow) || 0 },
      ahu: { zul: ahuName(h.ahu), abl: ahuName(h.ahuEta) },
      terminals: tl, terminalCounts: { zul: tl.filter(function (t) { return t.sys === "ZUL"; }).length, abl: tl.filter(function (t) { return t.sys === "ABL"; }).length, connected: nc },
      series: Array.from(new Set(tl.map(function (t) { return t.series; }).filter(Boolean))),
      status: !tl.length ? (need ? "no terminals" : "no air required") : nc === tl.length ? "connected" : nc ? "partly connected" : "not connected",
      inline: {
        vav: parts.filter(function (p) { return p.kind === "vav"; }).map(function (p) { return { sys: sysLabel(p.sys), model: p.manufacturer + " " + p.model, flowM3h: r0(p.Q), dpPa: r1(p.dp) }; }),
        silencers: parts.filter(function (p) { return p.kind !== "vav"; }).map(function (p) { return { sys: sysLabel(p.sys), model: p.manufacturer + " " + p.model, flowM3h: r0(p.Q), dpPa: r1(p.dp) }; }),
        bskOnPath: Object.keys(bsk).length
      }
    };
  }
  function getRoomDetails(a) {
    a = a || {};
    var st = a.storey ? normSt(a.storey) : null; if (a.storey && st === undefined) return badStorey(a.storey);
    var lim = Math.max(1, Math.min(40, +a.limit || 12));
    var rows = roomRows(st ? [st] : storeyList()), q = a.room != null ? String(a.room).trim() : "";
    var hit = rows;
    if (q) {
      var ql = low(q);
      hit = rows.filter(function (h) { return low(h.key) === ql || String(h.r.no) === q; });
      if (!hit.length) hit = rows.filter(function (h) { return low(h.r.name).indexOf(ql) >= 0 || low(h.r.no).indexOf(ql) >= 0; });
    } else if (!st) return { error: "give a room (number or name) or a storey", summary: "Need a room or a storey" };
    if (a.onlyWithAir) hit = hit.filter(function (h) { return (+h.f.qSup || 0) > 0 || (+h.f.qEta || 0) > 0; });
    var conn = {}, list = hit.slice(0, lim).map(function (h) { return roomInfo(h, conn); });
    var sumS = 0, sumE = 0; hit.forEach(function (h) { sumS += +h.f.qSup || 0; sumE += +h.f.qEta || 0; });
    return {
      matching: hit.length, shown: list.length, totals: { zulM3h: Math.round(sumS), ablM3h: Math.round(sumE) }, rooms: list,
      summary: hit.length ? hit.length + " room(s)" + (st ? " on " + st : "") + (q ? " matching \"" + q + "\"" : "") + ", ZUL " + Math.round(sumS) + " / ABL " + Math.round(sumE) + " m³/h" + (list.length === 1 ? " · " + list[0].no + " " + list[0].name + ": " + list[0].status : "") : "No room matches " + (q || st)
    };
  }

  function getShaftAnalysis() {
    var c = con(), loads = {}; try { loads = jarvis.shaftLoads || {}; } catch (e) {}
    var risers = ce.risers || {};
    var list = (c.shafts || []).filter(function (s) { return s.status !== "ignored"; }).map(function (s) {
      var l = loads[s.id] || {}, sts = s.storeys || [];
      var rz = l.rSup, ra = l.rEta;
      var dim = function (x) { return x ? { section: Math.round(x.w * 1000) + "×" + Math.round((x.h || x.d) * 1000) + " mm", velocityMs: r1(x.v), flowM3h: r0(x.Q) } : null; };
      var util = isFinite(l.util) ? l.util : null;
      return {
        id: s.id, name: s.name || s.id, core: s.core || null, storeys: sts.length ? sts[0] + "–" + sts[sts.length - 1] : null, storeyCount: sts.length,
        ahu: ahuName(s.ahuId), zulM3h: r0(l.qSup), ablM3h: r0(l.qEta),
        perStorey: Object.keys(l.perStorey || {}).map(function (k) { return { storey: k, zulM3h: r0(l.perStorey[k].qSup), ablM3h: r0(l.perStorey[k].qEta) }; }),
        riserZul: dim(rz), riserAbl: dim(ra),
        requiredM2: l.reqM2 != null ? Math.round(l.reqM2 * 1000) / 1000 : null, availableM2: s.areaM2 != null ? +s.areaM2 : (l.areaM2 != null ? +l.areaM2 : null),
        fillPct: util == null ? null : Math.round(util * 100),
        status: util == null ? "not sized" : util > 0.8 ? "over the 75–80 % target" : util > 0.75 ? "at the 75–80 % limit" : "ok",
        provisional: !!l.provisional,
        risers: Object.keys(risers).filter(function (k) { return risers[k].shaftId === s.id; }).map(function (k) { return { id: k, sys: sysLabel(risers[k].sys), name: risers[k].name }; })
      };
    });
    return { count: list.length, shafts: list, targetFillPct: "≤ 75–80 % net",
      summary: list.length ? list.map(function (s) { return s.id + " " + (s.fillPct == null ? "–" : s.fillPct + " %") + " (" + (s.ahu || "no AHU") + ", ZUL " + s.zulM3h + " m³/h)"; }).join("; ") : "No shafts" };
  }

  function nodeRoom(st, id) { var b = ce.storeys[st], n = b && b.nodes[id]; if (!n) return null; var r = null; try { r = ($e[st].data.rooms || []).filter(function (x) { return x.id === n.roomId || String(x.no) === String(n.roomNo); })[0]; } catch (e) {} return { terminal: id, room: n.roomNo || (r && r.no) || null, roomName: r ? r.name : null }; }
  function getCriticalPath(a) {
    a = a || {};
    var only = a.storey ? normSt(a.storey) : null; if (a.storey && only === undefined) return badStorey(a.storey);
    var overall = {};
    ["SUP", "ETA"].forEach(function (s) {
      var r = null; try { r = sysCritPa(s); } catch (e) {}
      overall[sysLabel(s)] = r ? { pa: r1(r.dp), storey: r.storey, path: r.name, storeyNetworkPa: r1(r.dpStorey), riserAndAhuSidePa: r1(r.up), lengthM: r1(r.L) } : null;
    });
    var U = calcAll(), per = [];
    storeyList().forEach(function (st) {
      if (only && st !== only) return;
      var u = U[st]; if (!u || !u.systems || !u.systems.length) return;
      var row = { storey: st };
      ["SUP", "ETA"].forEach(function (s) {
        var worst = null;
        u.systems.filter(function (x) { return x.sys === s && x.crit; }).forEach(function (x) { if (!worst || x.crit.dp > worst.crit.dp) worst = x; });
        if (!worst) return;
        var c = worst.crit;
        row[sysLabel(s)] = Object.assign({ pa: r1(c.dp), system: worst.name, flowM3h: r0(worst.Q), terminals: worst.nTerm, lengthM: r1(c.L), bends: c.nb,
          breakdown: { frictionPa: r1(c.dpR), fittingsPa: r1(c.dpZ), inlineChainPa: r1(c.dpChain) } }, nodeRoom(st, c.terminal) || {});
      });
      per.push(row);
    });
    var z = overall.ZUL, b = overall.ABL;
    return { overall: overall, perStorey: per, note: "Overall Δp = AHU → worst terminal incl. riser; per-storey values are the storey network from the shaft branch (friction + fittings + inline chain).",
      summary: "Critical ZUL " + (z ? z.pa + " Pa (" + z.storey + ")" : "–") + ", ABL " + (b ? b.pa + " Pa (" + b.storey + ")" : "–") };
  }

  function listVariants() {
    var V = variantsApi(); if (!V) return { error: "variants not loaded" };
    var list = V.list.map(function (v) { return { id: v.id, name: v.name, active: v.id === V.activeId, notes: v.notes || "", metrics: v.id === V.activeId ? metricObj(V.metrics()) : metricObj(v.metrics), metricsFresh: v.id === V.activeId }; });
    return { count: list.length, active: (V.active() || {}).name, variants: list, summary: list.length + " variant(s): " + list.map(function (v) { return v.name.split(" — ")[0] + (v.active ? " (active)" : ""); }).join(", ") };
  }
  function compareData() {
    var V = variantsApi();
    var rows = V.list.map(function (v) { var m = v.id === V.activeId ? V.metrics() : v.metrics; return { id: v.id, name: v.name, active: v.id === V.activeId, notes: v.notes || "", m: m }; });
    var best = {};
    [["ductLengthM", function (m) { return m.segs ? m.lengthM : null; }], ["critZulPa", function (m) { return m.segs && m.sup ? m.sup.dp : null; }], ["critAblPa", function (m) { return m.segs && m.eta ? m.eta.dp : null; }], ["findings", function (m) { return m.segs ? m.find : null; }]].forEach(function (k) {
      var bv = null, who = [];
      rows.forEach(function (r) { var x = r.m ? k[1](r.m) : null; if (x == null) return; if (bv == null || x < bv - 1e-9) { bv = x; who = [r.name]; } else if (Math.abs(x - bv) < 1e-9) who.push(r.name); });
      best[k[0]] = who.length && rows.filter(function (r) { return r.m && k[1](r.m) != null; }).length > 1 ? who : null;
    });
    best.allTerminalsConnected = rows.filter(function (r) { return r.m && r.m.terms > 0 && r.m.conn === r.m.terms; }).map(function (r) { return r.name; });
    return { variants: rows.map(function (r) { return Object.assign({ id: r.id, name: r.name, active: r.active, notes: r.notes, empty: !(r.m && (r.m.segs || r.m.terms)) }, metricObj(r.m) || {}); }), best: best };
  }
  function compareVariants(a) {
    var V = variantsApi(); if (!V) return Promise.resolve({ error: "variants not loaded" });
    var p = a && a.refresh === false ? Promise.resolve() : V.freshen(false);
    return Promise.resolve(p).then(function () { return settle(300); }).then(function () {
      var d = compareData();
      d.summary = d.variants.map(function (v) { return v.name.split(" — ")[0] + ": " + (v.empty ? "empty" : v.terminalsConnected + "/" + v.terminalsTotal + " term., " + v.ductLengthM + " m, ZUL " + (v.critZul ? v.critZul.pa : "–") + " Pa, ABL " + (v.critAbl ? v.critAbl.pa : "–") + " Pa, " + v.findings.total + " findings"); }).join(" | ");
      return d;
    });
  }

  var CAT = [
    [/^(air[_ ]?terminals?|terminals?|diffusers?|ausl(a|ä)sse?|luftauslass|grilles?|valves?|guri|anemostat\w*)$/i, "air_terminal"],
    [/^(vav|cav|vav\/cav|vav_controller|volume ?flow controllers?|vsr|regulator\w*)$/i, "vav_controller"],
    [/^(silencers?|duct_silencer|schalld(a|ä)mpfer|sd|atenuator\w*)$/i, "duct_silencer"],
    [/^(fire[_ ]?dampers?|bsk|brandschutzklappen?|clapet\w*)$/i, "fire_damper"],
    [/^(ahus?|air[_ ]?handling[_ ]?units?|rlt|cta|l(u|ü)ftungsger(a|ä)te?)$/i, "air_handling_unit"]
  ];
  function catOf(s) { if (!s) return null; s = String(s).trim(); for (var i = 0; i < CAT.length; i++) if (CAT[i][0].test(s) || s === CAT[i][1]) return CAT[i][1]; return undefined; }
  function searchLibrary(a) {
    a = a || {};
    var L = window.JarvisLib; if (!L) return Promise.resolve({ error: "library not loaded" });
    var cat = a.category ? catOf(a.category) : null;
    if (a.category && cat === undefined) return Promise.resolve({ error: "unknown category " + a.category, categories: CAT.map(function (c) { return c[1]; }) });
    var lim = Math.max(1, Math.min(20, +a.limit || 8));
    return Promise.resolve(L.ready).then(function () { return L.loadAll ? L.loadAll() : null; }).then(function () {
      var toks = low(a.query || "").split(/[\s,;]+/).filter(Boolean), mfr = a.manufacturer ? low(a.manufacturer) : null, rest = [];
      var mfrs = Array.from(new Set(L.all().map(function (c) { return c.manufacturer; })));
      toks.forEach(function (t) {
        var c2 = catOf(t);
        if (!cat && c2) { cat = c2; return; }
        var mm = mfrs.filter(function (m) { return low(m).replace(/\W/g, "") === t.replace(/\W/g, ""); })[0];
        if (!mfr && mm) { mfr = low(mm); return; }
        rest.push(t);
      });
      var flow = a.airflow_m3h != null && isFinite(+a.airflow_m3h) ? +a.airflow_m3h : null, size = a.size_mm != null && isFinite(+a.size_mm) ? +a.size_mm : null;
      var q = { category: cat || undefined, flow_m3h: flow == null ? undefined : flow };
      if (size != null) { q.sizeMin = Math.round(size * 0.85); q.sizeMax = Math.round(size * 1.15); }
      var pick = function (qq) {
        var qr = L.query(qq) || {}, rr = Array.isArray(qr) ? qr : (qr.rows || []);
        return rr.filter(function (c) {
          if (mfr && low(c.manufacturer).indexOf(mfr) < 0) return false;
          if (!rest.length) return true;
          var blob = low([c.manufacturer, c.series, c.model, c.nominal_size, c.description, c.category, c.id].join(" "));
          return rest.every(function (t) { return blob.indexOf(t) >= 0; });
        });
      };
      var rows = pick(q), flowIgnored = false;
      // silencers / fire dampers often carry no airflow range in the catalog: fall back to the other filters
      if (!rows.length && flow != null) { var q2 = Object.assign({}, q); delete q2.flow_m3h; rows = pick(q2); flowIgnored = rows.length > 0; }
      var fb = function (c) { try { return L.flowBox(c) || {}; } catch (e) { return {}; } };
      if (flow != null) rows.sort(function (x, y) {
        var mid = function (c) { var b = fb(c); return b.nominal != null ? b.nominal : b.min != null && b.max != null ? (b.min + b.max) / 2 : b.max || b.min || flow; };
        return Math.abs(mid(x) - flow) / flow - Math.abs(mid(y) - flow) / flow;
      });
      else if (size != null) rows.sort(function (x, y) { return Math.abs((L.sizeMm(x) || 0) - size) - Math.abs((L.sizeMm(y) || 0) - size); });
      var items = rows.slice(0, lim).map(function (c) {
        var b = fb(c), dp = null; try { dp = flow != null ? L.dpAt(c, flow) : null; if (dp && typeof dp === "object") dp = dp.pa; } catch (e) {}
        var sz = null; try { sz = L.sizeMm(c); } catch (e) {}
        return { id: c.id, category: c.category, manufacturer: c.manufacturer, series: c.series, model: c.model, nominalSize: c.nominal_size || null, sizeMm: sz,
          flowRangeM3h: (b.min != null || b.max != null) ? [b.min, b.max] : null, nominalFlowM3h: b.nominal != null ? b.nominal : null, dpAtFlowPa: dp == null ? null : r1(dp) };
      });
      return { total: (L.total && L.total()) || L.all().length, loaded: L.all().length, filter: { category: cat || null, manufacturer: mfr, text: rest.join(" ") || null, airflowM3h: flow, sizeMm: size },
        matching: rows.length, shown: items.length, items: items, flowFilterIgnored: flowIgnored || undefined,
        summary: rows.length + " catalog item(s)" + (cat ? " in " + cat : "") + (mfr ? " from " + mfr : "") + (flowIgnored ? " (no catalog airflow data – airflow filter skipped)" : "") + (items[0] ? "; top: " + items.slice(0, 3).map(function (i) { return i.manufacturer + " " + i.model; }).join(", ") : "") };
    });
  }

  // ---- action tools -----------------------------------------------------------------------------
  function findVariant(q) {
    var V = variantsApi(); if (!V || q == null) return null;
    var s = low(String(q).trim()), L = V.list;
    var hit = L.filter(function (v) { return v.id === q; })[0] || L.filter(function (v) { return low(v.name) === s; })[0];
    if (!hit) hit = L.filter(function (v) { return low(V.short ? V.short(v) : v.name.split(" — ")[0]) === s || low(v.name.split(" — ")[0]) === "variant " + s; })[0];
    if (!hit) hit = L.filter(function (v) { return low(v.name).indexOf(s) >= 0; })[0];
    return hit || null;
  }
  function switchVariant(a) {
    var V = variantsApi(); if (!V) return Promise.resolve({ error: "variants not loaded" });
    var v = findVariant(a && (a.variant || a.id || a.name));
    if (!v) return Promise.resolve({ error: "no variant matches " + (a && (a.variant || a.id || a.name)), variants: V.list.map(function (x) { return x.name; }), summary: "No such variant" });
    var from = V.active();
    if (v.id === V.activeId) return Promise.resolve({ ok: true, unchanged: true, active: v.name, metrics: metricObj(V.metrics()), summary: v.name + " is already active" });
    var before = V.metrics();
    if (!V.switchTo(v.id)) return Promise.resolve({ error: "switch refused (accept or reject the open preview first, or wait for metrics)", summary: "Switch refused" });
    return settle(900).then(function () {
      var m = V.metrics();
      return { ok: true, from: from && from.name, to: v.name, active: (V.active() || {}).name, before: metricObj(before), metrics: metricObj(m), note: "Undo history is cleared on a variant switch.", summary: "Switched to " + v.name.split(" — ")[0] + ": " + metricLine(m) };
    });
  }
  function createVariant(a) {
    a = a || {};
    var V = variantsApi(); if (!V) return Promise.resolve({ error: "variants not loaded" });
    var mode = a.mode === "blank" ? "blank" : "duplicate";
    var src = a.from ? findVariant(a.from) : V.active();
    if (a.from && !src) return Promise.resolve({ error: "no variant matches " + a.from });
    var v = mode === "blank" ? V.newBlank() : V.duplicate(src.id);
    if (!v) return Promise.resolve({ error: "could not create the variant" });
    if (a.name) { var nm = String(a.name).trim(); var sh = V.short ? V.short(v) : v.name.split(" — ")[0]; V.rename(v.id, /^variant\s+\S+/i.test(nm) ? nm : sh + " — " + nm); }
    if (a.notes) V.setNotes(v.id, String(a.notes));
    return settle(900).then(function () {
      var m = V.metrics();
      return { ok: true, mode: mode, created: { id: v.id, name: v.name, notes: v.notes || "" }, from: mode === "duplicate" ? src.name : null, active: (V.active() || {}).name, count: V.list.length, metrics: metricObj(m),
        summary: (mode === "blank" ? "Created blank " : "Duplicated " + src.name.split(" — ")[0] + " as ") + v.name + " (now active)" };
    });
  }
  function openCompare() {
    var V = variantsApi(); if (!V) return Promise.resolve({ error: "variants not loaded" });
    return Promise.resolve(V.openCompare()).then(function () { return settle(300); }).then(function () {
      var d = compareData(); d.ok = true; d.opened = !!document.getElementById("varcmp");
      d.summary = "Compare variants opened (" + d.variants.length + " variants)"; return d;
    });
  }
  function autoPlace(a) {
    a = a || {};
    var st = a.storey && !/^all$/i.test(a.storey) ? normSt(a.storey) : null; if (st === undefined) return Promise.resolve(badStorey(a.storey));
    if (typeof termPropose !== "function" || typeof termAccept !== "function") return Promise.resolve({ error: "auto-placement not available" });
    var before = terminalCount(), m0 = liveMetrics(), oldSel = null;
    try { oldSel = tt; if (st) tt = new Set(roomRows([st]).map(function (h) { return h.key; })); else tt = new Set(); } catch (e) {}
    var prop = null, rooms = 0, n = 0;
    try {
      termPropose(); prop = window.__termProp;
      if (prop) { rooms = Object.keys(prop).length; for (var k in prop) prop[k].forEach(function (it) { n += it.count || 0; }); termAccept(); }
    } finally { try { tt = oldSel || new Set(); } catch (e) {} }
    try { var bar = document.getElementById("tpbar"); if (bar) bar.remove(); } catch (e) {}
    return settle(1200).then(function () {
      var after = terminalCount(), m = liveMetrics();
      return { ok: true, scope: st || "all storeys", proposedRooms: rooms, proposedTerminals: n, terminalsBefore: before, terminalsAfter: after, placed: after - before, delta: delta(m0, m), metrics: metricObj(m),
        rule: "minimum count of one product series per room, ZUL and ABL symmetric columns; rooms that already have terminals are kept",
        summary: prop ? "Placed " + (after - before) + " terminal(s) in " + rooms + " room(s)" + (st ? " on " + st : "") : "No room without terminals" + (st ? " on " + st : "") + " – nothing placed" };
    });
  }
  function routeOne(st) {
    return new Promise(function (res) {
      var t0 = Date.now(), r;
      try { r = rsStart({ storey: st, fromChat: true }); } catch (e) { return res({ storey: st, error: String(e.message || e) }); }
      if (r && r.error) return res({ storey: st, error: r.error, message: r.summary || null });
      (function poll() {
        var ready = false;
        try {
          ready = !!(rtState && rtState.kind === "storey" && rtState.jobs && rtState.jobs.length && rtState.jobs.every(function (j) { return j.variants && j.variants.length; }) &&
            Array.prototype.some.call(document.querySelectorAll("button"), function (b) { return b.offsetParent && /Accept all/.test(b.textContent); }));
        } catch (e) {}
        if (ready) {
          var jobs = rtState.jobs.length;
          try { rsAccept("all"); } catch (e) { return res({ storey: st, error: "accept failed: " + e.message }); }
          return res({ storey: st, ok: true, jobs: jobs, seconds: r1((Date.now() - t0) / 1000) });
        }
        // the router prices every card on the real network first (rtState stays empty for several seconds)
        if (Date.now() - t0 > 180000) { try { rtDiscard(null, false); } catch (e) {} return res({ storey: st, error: "router timeout" }); }
        setTimeout(poll, 500);
      })();
    });
  }
  function routeStorey(a) {
    a = a || {};
    var st = a.storey ? normSt(a.storey) : activeSt(); if (st === undefined) return Promise.resolve(badStorey(a.storey));
    if (typeof rsStart !== "function") return Promise.resolve({ error: "router not available" });
    try { if (typeof fe !== "undefined" && fe && fe.kind === "model") return Promise.resolve({ error: "accept or reject the open Jarvis preview first" }); } catch (e) {}
    // P42: Jarvis only proposes. Accepting is the engineer's (Proposals panel) or accept_proposal on the engineer's explicit word.
    // _autoAccept is an internal switch for automated checks only (not in the tool schema).
    if (a._autoAccept !== true) {
      try { rsStart({ storey: st, fromChat: true }); } catch (e) { return Promise.resolve({ error: "route failed: " + e.message }); }
      var t0 = Date.now();
      return new Promise(function (res) {
        (function poll() {
          var ready = false;
          try { ready = !!(rtState && rtState.kind === "storey" && rtState.jobs && rtState.jobs.length && rtState.jobs.every(function (j) { return j.variants && j.variants.length; })); } catch (e) {}
          if (ready) {
            var P = window.JarvisProposals; try { P && P.sync(); } catch (e) {}
            var open = P ? P.list({ status: "pending" }).proposals.filter(function (p) { return p.kind === "routing" && p.live; }) : [];
            var pr = open[open.length - 1] || null;
            return res({ storey: st, proposed: true, proposal: pr, summary: (pr ? pr.id + ": " + pr.summary : "Route storey preview on " + st) + " – proposed, not applied. The engineer accepts or rejects it in the Proposals panel" + (pr ? " (or tells you to accept_proposal " + pr.id + ")" : "") + ". On a storey that already has ducts, accepting replaces each zone's old run." });
          }
          if (Date.now() - t0 > 180000) return res({ storey: st, error: "router timeout" });
          setTimeout(poll, 500);
        })();
      });
    }
    var m0 = liveMetrics();
    return routeOne(st).then(function (x) {
      return settle(1500).then(function () {
        var m = liveMetrics();
        x.delta = delta(m0, m); x.metrics = metricObj(m); x.undo = "Ctrl+Z undoes the routing";
        x.summary = x.ok ? "Routed " + st + " (" + x.jobs + " system(s), clean 2-level orthogonal router, accepted): " + metricLine(m) : "Route " + st + " failed: " + (x.message || x.error);
        return x;
      });
    });
  }
  function routeAll(a) {
    a = a || {};
    if (a._autoAccept !== true) {
      // P42: no bulk accept from the chat. Propose storey by storey; the engineer accepts each proposal.
      var first = activeSt() || storeyList()[0];
      return routeStorey({ storey: first }).then(function (x) {
        x.summary = (x.summary || "") + " Routing all storeys goes one proposal at a time: after the engineer decides on " + first + ", call route_storey for the next storey (" + storeyList().filter(function (s) { return s !== first; }).join(", ") + ").";
        return x;
      });
    }
    var sts = storeyList(), m0 = liveMetrics(), out = [], home = activeSt();
    var p = Promise.resolve();
    sts.forEach(function (st) { p = p.then(function () { return routeOne(st).then(function (x) { out.push(x); return settle(800); }); }); });
    return p.then(function () {
      try { if (home && activeSt() !== home) Yt(home); } catch (e) {}
      return settle(1200).then(function () {
        var m = liveMetrics(), ok = out.filter(function (x) { return x.ok; }).map(function (x) { return x.storey; });
        return { ok: ok.length > 0, storeys: out, delta: delta(m0, m), metrics: metricObj(m),
          summary: "Routed " + ok.length + "/" + sts.length + " storeys" + (ok.length < sts.length ? " (skipped: " + out.filter(function (x) { return !x.ok; }).map(function (x) { return x.storey + " – " + (x.message || x.error); }).join("; ") + ")" : "") + ": " + metricLine(m) };
      });
    });
  }
  function rebuildChain() {
    var m0 = liveMetrics();
    try { Be(); } catch (e) { return Promise.resolve({ error: "recalculation failed: " + e.message }); }
    return settle(900).then(function () {
      var m = liveMetrics(), parts = chainAll(), per = {};
      parts.forEach(function (p) { var o = per[p.st] || (per[p.st] = { vav: 0, silencers: 0 }); if (p.kind === "vav") o.vav++; else o.silencers++; });
      dampers().forEach(function (d) { var o = per[d.st] || (per[d.st] = { vav: 0, silencers: 0 }); o.bsk = (o.bsk || 0) + 1; });
      return { ok: true, order: "BSK → VAV/CAV → Silencer → Comb → Terminals", bsk: m.bsk, vav: m.vav, silencers: m.sil, perStorey: per,
        critZul: m.sup ? { pa: r1(m.sup.dp), storey: m.sup.st } : null, critAbl: m.eta ? { pa: r1(m.eta.dp), storey: m.eta.st } : null, delta: delta(m0, m),
        summary: "Inline chain rebuilt: " + m.bsk + " BSK, " + m.vav + " VAV/CAV, " + m.sil + " silencers; ZUL " + (m.sup ? r1(m.sup.dp) : "–") + " Pa, ABL " + (m.eta ? r1(m.eta.dp) : "–") + " Pa" };
    });
  }
  function focusView(a) {
    a = a || {};
    var st = a.storey ? normSt(a.storey) : null; if (a.storey && st === undefined) return badStorey(a.storey);
    var done = [], target = null;
    if (a.room) {
      var rows = roomRows(st ? [st] : storeyList()), q = String(a.room).trim(), ql = low(q);
      var h = rows.filter(function (x) { return String(x.r.no) === q || low(x.key) === ql; })[0] || rows.filter(function (x) { return low(x.r.name).indexOf(ql) >= 0; })[0];
      if (!h) return { error: "no room matches " + q, summary: "No room " + q };
      st = h.st; target = { kind: "room", storey: h.st, no: h.r.no, name: h.r.name };
      try { if (activeSt() !== st) Yt(st); } catch (e) {}
      try { _s.select_rooms({ selector: { rooms: [String(h.r.no)], storeys: [st], onlyWithAir: false } }); } catch (e) {}
      try { if (h.r.c) fr(h.r.c[0], h.r.c[1]); } catch (e) {}
      done.push("room " + h.r.no);
    } else if (a.shaft) {
      var s = (con().shafts || []).filter(function (x) { return low(x.id) === low(a.shaft) || low(x.name) === low(a.shaft); })[0];
      if (!s) return { error: "no shaft " + a.shaft, shafts: (con().shafts || []).map(function (x) { return x.id; }) };
      if (!st) st = activeSt();
      try { if (activeSt() !== st) Yt(st); } catch (e) {}
      var p = (s.byStorey && s.byStorey[st]) || s;
      try { fr(p.x, p.y); } catch (e) {}
      target = { kind: "shaft", id: s.id, storey: st }; done.push("shaft " + s.id);
    } else if (st) {
      try { if (activeSt() !== st) Yt(st); } catch (e) {}
      target = { kind: "storey", storey: st };
    } else return { error: "give a storey, room or shaft" };
    try { Be({ light: true }); } catch (e) {}
    return { ok: true, activeStorey: activeSt(), focused: target, summary: "Focused " + (done.length ? done.join(", ") + " on " : "storey ") + activeSt() };
  }

  // ---- registry -------------------------------------------------------------------------------
  var T = {
    get_project_summary: { fn: getProjectSummary, label: function () { return "Project summary"; },
      description: "Exact live numbers for the active design variant: building, storeys, rooms, total ZUL/ABL m³/h, AHUs and locations, shafts and max fill %, connected/total terminals, horizontal duct length, critical Δp ZUL/ABL (Pa + storey), BSK/VAV/silencer counts, findings. Call this before quoting any project number.",
      parameters: obj({}) },
    get_findings: { fn: getFindings, label: function (a) { return "Findings" + (a.severity && a.severity !== "all" ? " · " + a.severity : "") + (a.storey ? " · " + a.storey : ""); },
      description: "Current findings (checks + routing-rule groups) as in the status bar, filterable by severity and storey, capped with the total count.",
      parameters: obj({ severity: str("filter", ["all", "bad", "warn", "rule", "info"]), storey: str("storey id, e.g. EG"), limit: int("max findings to return (default 20)") }) },
    get_room_details: { fn: getRoomDetails, label: function (a) { return a.room ? "Room " + a.room : "Rooms " + (a.storey || ""); },
      description: "Inspect rooms by number/name or all rooms of a storey: area, ZUL/ABL requirement m³/h, assigned AHU, placed terminals with product series and connection status, inline VAV/silencers and BSK on the path.",
      parameters: obj({ room: str("room number (e.g. 101), storey|number key, or part of the room name"), storey: str("storey id"), onlyWithAir: bool("only rooms that need air"), limit: int("max rooms (default 12)") }) },
    get_shaft_analysis: { fn: getShaftAnalysis, label: function () { return "Shaft analysis"; },
      description: "All shafts: storey span, assigned AHU, ZUL/ABL airflows (total and per storey), sized riser sections and velocities, required vs available area m² and fill %.",
      parameters: obj({}) },
    get_critical_path: { fn: getCriticalPath, label: function (a) { return "Critical path" + (a.storey ? " " + a.storey : ""); },
      description: "Critical Δp for ZUL and ABL: overall worst path (AHU → worst terminal incl. riser) and the worst storey path per storey with room/terminal and friction/fittings/inline-chain breakdown.",
      parameters: obj({ storey: str("only this storey") }) },
    get_fan_duty: { fn: function () { return window.JarvisFan ? window.JarvisFan.report() : { error: "fan duty module not loaded" }; }, label: function () { return "Fan duty point / SFP"; },
      description: "Fan duty point and specific fan power per AHU: airflow, external Δp (critical path + terminal + openings + reserve), internal AHU Δp breakdown, system efficiency, power, SFP per fan and flow-weighted combined SFP with DIN EN 16798-3 class and the SFP-002 verdict. Heat recovery efficiency and class.",
      parameters: obj({}) },
    get_underlay: { fn: function () { return window.JarvisUnderlay ? window.JarvisUnderlay.report() : { error: "underlay module not loaded" }; }, label: function () { return "Floor plan underlay"; },
      description: "Floor plan underlays (PDF / DXF / image tracing aids) loaded per storey: file, whether the scale was calibrated by the user, whether it was aligned to the building, size in metres, visibility, lock, opacity. An underlay is only a tracing aid - do not quote dimensions from it unless scale_calibrated is true.",
      parameters: obj({}) },
    export_ifc: { fn: function (a) { var X = window.JarvisIfcExport; if (!X) return { error: "IFC export module not loaded" }; return X.exportNow({ inline: a.include_inline !== false, ahu: a.include_ahu !== false }).then(function (s) { s.summary = "Exported " + s.file + ": " + s.ductSegments + " duct segments, " + s.ductFittings + " fittings, " + s.airTerminals + " air terminals, " + s.ahu + " AHU; systems ZUL/ABL; " + s.coordinates; return s; }); }, action: true, label: function () { return "Export IFC"; },
      description: "Export the designed ventilation network as an IFC4 file (download): IfcDuctSegment (round/rect), IfcDuctFitting, IfcAirTerminal, AHU + fans, ZUL/ABL as IfcDistributionSystem, placed on the right storeys, flow/velocity property sets. MEP elements only, in the same coordinates as the imported architecture IFC. Returns the element counts.",
      parameters: obj({ include_inline: bool("include VAV, silencers and fire dampers (default true)"), include_ahu: bool("include AHU and fans (default true)") }) },
    list_variants: { fn: listVariants, label: function () { return "Variants"; },
      description: "List the Design Variants (shared building, separate MEP) with the active one and their last known metrics.",
      parameters: obj({}) },
    compare_variants: { fn: compareVariants, label: function () { return "Compare variants"; },
      description: "Exact side-by-side metrics of all Design Variants, identical to the Compare variants table (recomputes stale variants first): AHU location, shafts/fill, terminals connected, duct length, critical Δp ZUL/ABL, BSK/VAV/silencers, findings, plus the best variant per metric.",
      parameters: obj({ refresh: bool("recompute stale variants first (default true)") }) },
    search_library: { fn: searchLibrary, label: function (a) { return "Library · " + ([a.manufacturer, a.query, a.category].filter(Boolean).join(" ") || "search") + (a.airflow_m3h ? " " + a.airflow_m3h + " m³/h" : ""); },
      description: "Search the loaded product library (real catalog items: air terminals, VAV/CAV controllers, silencers, fire dampers, AHUs) by category, text/manufacturer, airflow m³/h or size mm.",
      parameters: obj({ category: str("air_terminal | vav_controller | duct_silencer | fire_damper | air_handling_unit (aliases like 'VAV', 'BSK', 'silencer' work)"), query: str("free text, e.g. 'TROX VAV' or 'SCHAKO DQJ'"), manufacturer: str("manufacturer"), airflow_m3h: num("design airflow m³/h"), size_mm: num("nominal size mm"), limit: int("max items (default 8)") }) },
    switch_variant: { fn: switchVariant, action: true, label: function (a) { return "Switch → " + (a.variant || a.id || a.name || "?"); },
      description: "Switch the live model to another Design Variant (by id, letter or name). Returns before/after metrics.",
      parameters: obj({ variant: str("variant id, name or letter, e.g. 'B' or 'Variant B'") }, ["variant"]) },
    create_variant: { fn: createVariant, action: true, label: function (a) { return a.mode === "blank" ? "New blank variant" : "Duplicate variant"; },
      description: "Create a new Design Variant: duplicate the current (or another) variant's MEP, or a blank MEP on the same building. The new variant becomes active.",
      parameters: obj({ mode: str("duplicate (default) or blank", ["duplicate", "blank"]), name: str("short concept name, e.g. 'roof AHU + 1 shaft'"), notes: str("optional notes"), from: str("variant to duplicate (default: active)") }) },
    open_compare_variants: { fn: openCompare, action: true, label: function () { return "Open compare"; },
      description: "Open the Compare variants table for the engineer (and return its metrics).",
      parameters: obj({}) },
    auto_place_terminals: { fn: autoPlace, action: true, label: function (a) { return "Auto-place " + (a.storey || "all"); },
      description: "Run the terminal auto-placement (minimum count, one product series per room, symmetric ZUL/ABL) for rooms without terminals on one storey or all storeys, and accept it.",
      parameters: obj({ storey: str("storey id or 'all' (default all)") }) },
    route_storey: { fn: routeStorey, action: true, label: function (a) { return "Route " + (a.storey || activeSt() || "storey"); },
      description: "Propose a route for one storey with the clean 2-level orthogonal router from the existing shafts/AHUs (ZUL and ABL). Never applies it: the result is a routing proposal (id) the engineer accepts or rejects. On a storey that already has ducts the proposal replaces each zone's old run when accepted.",
      parameters: obj({ storey: str("storey id (default: active)") }) },
    route_all_storeys: { fn: routeAll, action: true, label: function () { return "Route all storeys"; },
      description: "Start routing the whole building: proposes the active storey (one routing proposal); after the engineer decides, propose the next storey with route_storey. Never applies anything itself.",
      parameters: obj({}) },
    rebuild_inline_chain: { fn: rebuildChain, action: true, label: function () { return "Rebuild inline chain"; },
      description: "Recompute the deterministic branch chain BSK → VAV/CAV → silencer on every room branch and return counts per storey and the critical Δp.",
      parameters: obj({}) },
    propose_ceiling_void: { fn: function (a) { var P = window.JarvisProposals; if (!P) return { error: "proposals module not loaded" }; var st = a.storey ? normSt(a.storey) : activeSt(); if (st === undefined) return badStorey(a.storey); var n = P.voidNeed(st); var r = P.proposeVoid(st, { source: "jarvis", force: true }); return Object.assign({ storey: st, need: n }, r); }, action: true, label: function (a) { return "Ceiling void " + (a.storey || ""); },
      description: "Ceiling void check for a storey with the top-of-void rule (every duct as high as possible; only at a crossing one duct dips under the other): the void needed = max(largest duct + insulation + hanger, worst crossing), rounded up to 50 mm. If the current void is too small, creates a 'void' proposal (e.g. Raise ceiling void EG 300 → 650 mm) the engineer accepts or rejects. Returns the need either way.",
      parameters: obj({ storey: str("storey id (default: active)") }) },
    separate_side_by_side: { fn: function (a) { if (!window.__jmSeparate) return { error: "not loaded" }; var st = a.storey ? normSt(a.storey) : activeSt(); if (st === undefined) return badStorey(a.storey); return window.__jmSeparate(st); }, action: true, label: function (a) { return "Side by side " + (a.storey || ""); },
      description: "Preview (proposal) that moves ABL runs lying on a ZUL line in plan sideways (≈100 mm gap), so ducts are never stacked. The engineer accepts or rejects it.",
      parameters: obj({ storey: str("storey id (default: active)") }) },
    get_elevations: { fn: function (a) { if (!window.jmElevReport) return { error: "elevations not loaded" }; var st = a.storey ? normSt(a.storey) : (a.seg ? activeSt() : null); if (a.storey && st === undefined) return badStorey(a.storey); return window.jmElevReport(st, a.seg || null); }, label: function (a) { return "Elevations" + (a && a.storey ? " " + a.storey : ""); },
      description: "Absolute duct elevations (m from the building +-0.00, same frame as the storey levels and the IFC export): per storey the floor level (OKFF), suspended ceiling, slab underside, highest/lowest duct bottom (UK) and number of dips; with seg also that duct's axis, UK, OK and UK incl. insulation. Elevations follow the top-of-void rule and are not set by hand (only the elevation offset dz is).",
      parameters: obj({ storey: str("storey id (default: all storeys)"), seg: str("duct piece id (optional, on the given or active storey)") }) },
    get_vertical_pieces: { fn: function (a) { if (!window.jmVertReport) return { error: "not loaded" }; var st = a && a.storey ? normSt(a.storey) : null; if (a && a.storey && st === undefined) return badStorey(a.storey); return window.jmVertReport(st); }, label: function (a) { return "Vertical pieces" + (a && a.storey ? " " + a.storey : ""); },
      description: "Vertical duct pieces inside the storeys – real, stored network pieces with an id (VP12): crossing dips, offsets under obstacles, terminal drops and AHU connections, each with its length, elbows (count × 45°/90°, ζ each) and pressure drop (they count in the critical path, fan duty and SFP). Per storey a summary (counts per kind, elbows per angle, total length, Δp share on the critical paths).",
      parameters: obj({ storey: str("storey id (default: all)") }) },
    set_duct_elevation: { fn: function (a) { return window.__jmSetDuctElevation ? window.__jmSetDuctElevation(a || {}) : { error: "not loaded" }; }, action: true, label: function (a) { return "Duct elevation " + (a && a.seg || ""); },
      description: "Preview (proposal): put one duct piece (active storey) at a given bottom elevation UK in m from the building +-0.00, e.g. to pass under a beam or another obstacle; this creates vertical pieces with elbows at its ends. bottom_m 'auto' returns it to the rule (as high as possible under the slab). Only for a real obstacle – ducts are never stacked; always give the reason.",
      parameters: obj({ seg: str("duct piece id"), bottom_m: str("UK in m (absolute) or 'auto'"), reason: str("why, e.g. 'beam 400 mm'") }) },
    set_terminal_mount: { fn: function (a) { return window.__jmSetTerminalMount ? window.__jmSetTerminalMount(a || {}) : { error: "not loaded" }; }, action: true, label: function (a) { return "Terminal mount " + (a && a.terminal || ""); },
      description: "Preview (proposal): mount a terminal (active storey) on the wall at height_m above the finished floor – the duct drops to it as a vertical piece; 'ceiling' puts it back into the suspended ceiling.",
      parameters: obj({ terminal: str("terminal node id"), height_m: str("mounting height above FFL in m, or 'ceiling'") }) },
    add_vertical_piece: { fn: function (a) { return window.__jmAddVerticalPiece ? window.__jmAddVerticalPiece(a || {}) : { error: "not loaded" }; }, action: true, label: function (a) { return "Vertical piece on " + (a && a.seg || ""); },
      description: "Preview (proposal): draw a vertical piece on one duct (active storey) to pass under an obstacle: the duct splits at at_m (m from its upstream end, default the middle) and the part downstream drops drop_mm (default 250); with back_up_at_m it comes back up under the slab there (a local dip). Only for a real obstacle (beam, pipe, sprinkler main) – ducts are never stacked; always give the reason. If it no longer fits above the ceiling the result says which void would be needed.",
      parameters: obj({ seg: str("duct piece id"), at_m: str("m from the upstream end (default middle)"), drop_mm: str("how far down in mm (default 250)"), back_up_at_m: str("optional: m from the upstream end where it comes back up"), reason: str("why, e.g. 'beam 300 mm'"), bend: str("optional elbow angle 15, 30, 45, 90 or auto", ["15", "30", "45", "90", "auto"]) }) },
    edit_vertical_piece: { fn: function (a) { return window.__jmEditVerticalPiece ? window.__jmEditVerticalPiece(a || {}) : { error: "not loaded" }; }, action: true, label: function (a) { return "Vertical piece " + (a && a.id || ""); },
      description: "Preview (proposal): edit a vertical piece (id from get_vertical_pieces, active storey): height_mm = signed height (negative = down; moves the duct below it, or the terminal mount for a terminal drop), bend '45' | '90' | 'auto', rd = bend radius r/d (0 = mitred, 0.5 … 1.5), position_m = distance from the upstream joint (pieces on a straight run only), note = why.",
      parameters: obj({ id: str("vertical piece id, e.g. VP12"), height_mm: str("signed height in mm"), bend: str("elbow angle 15, 30, 45, 90 or auto (auto: 45° up to 0,5 m rise, else 90°; 15°/30° need a longer plan run = rise / tan α, a steeper angle is used if it does not fit)", ["15", "30", "45", "90", "auto"]), rd: str("bend radius r/d"), position_m: str("m from the upstream joint"), note: str("why") }) },
    delete_vertical_piece: { fn: function (a) { return window.__jmDeleteVerticalPiece ? window.__jmDeleteVerticalPiece(a || {}) : { error: "not loaded" }; }, action: true, label: function (a) { return "Remove vertical piece " + (a && a.id || ""); },
      description: "Preview (proposal): remove an offset vertical piece (the duct goes back under the slab). Crossing dips, terminal drops and AHU connections cannot be removed (they follow from the crossing, the terminal and the AHU).",
      parameters: obj({ id: str("vertical piece id") }) },
    pin_ducts: { fn: function (a) { return window.__jmPinDucts ? window.__jmPinDucts(a || {}) : { error: "not loaded" }; }, action: true, label: function (a) { return (a && /^(no|false|0|off|unpin|free)$/i.test(String(a.pinned)) ? "Unpin " : "Pin ") + ((a && (a.segs || a.seg)) || "") + (a && a.run && /^(1|yes|true|run)$/i.test(String(a.run)) ? " (run)" : ""); },
      description: "Preview (proposal): pin or unpin duct pieces (I30) on a storey. A pinned duct is a fixed object accepted by the engineer: its route, end points, size and height stay exactly as they are; Route storey keeps a zone with a pinned duct as it is, Fix / Reroute refuse its run, sizing keeps its section, side by side never moves it, and any preview that would change it gets it back unchanged (listed as refused in the proposal plan). run 'yes' takes the whole run (the chain of pieces up to the next tee / terminal / riser). Only when the engineer asks to pin (or unpin) – never pin on your own initiative. Unpinning gives the duct back to routing and sizing.",
      parameters: obj({ segs: str("duct piece id(s), comma separated, e.g. 'S120' or 'S120,S121'"), run: str("'yes' = the whole run of each piece", ["yes", "no"]), pinned: str("'yes' = pin (default), 'no' = unpin", ["yes", "no"]), storey: str("storey id (default: active)"), reason: str("the engineer's note, e.g. 'coordinated with structure'") }, ["segs"]) },
    get_pinned: { fn: function (a) { if (!window.jmPinReport) return { error: "not loaded" }; var st = a && a.storey ? normSt(a.storey) : null; if (a && a.storey && st === undefined) return badStorey(a.storey); return window.jmPinReport(st); }, label: function (a) { return "Pinned ducts" + (a && a.storey ? " " + a.storey : ""); },
      description: "Pinned duct pieces per storey: id, system, frozen size, length, flow, velocity, bottom elevation UK, the engineer's note, and conflicts of pins with the rules (PIN-HEIGHT: no longer as high as possible under the slab; PIN-STACK: crossing at the same height; PIN-SBS: ZUL/ABL on one line in plan). Also the last changes the pin guard refused.",
      parameters: obj({ storey: str("storey id (default: all)") }) },
    list_proposals: { fn: function (a) { var P = window.JarvisProposals; return P ? P.list(a || {}) : { error: "proposals module not loaded" }; }, label: function (a) { return "Proposals" + (a && a.status && a.status !== "open" ? " · " + a.status : ""); },
      description: "List Jarvis proposals: every preview (routing, auto-design, sizing, tool actions, variants, ceiling void) is one proposal with id, kind, summary, status pending/accepted/rejected/stale, a confidence (high/medium/low with why) and a plan: what changes (items with key), what stays, what was refused and why (by Jarvis: could not be done; by the engineer: declined, with reason). Proposals and the engineer's reasons are saved with the project. Default: the open ones (pending + stale). Pass id for the full plan of one proposal. A stale proposal was made on a model that changed since; it cannot be accepted, only recomputed.",
      parameters: obj({ status: str("open (default), pending, stale, accepted, rejected or all", ["open", "pending", "stale", "accepted", "rejected", "all"]), id: str("one proposal id for its full plan") }) },
    accept_proposal: { fn: function (a) { var P = window.JarvisProposals; if (!P) return { error: "proposals module not loaded" }; var dec = Array.isArray(a.decline) ? a.decline : a.decline ? String(a.decline).split(/[,;]\s*/) : null; var r = P.accept(String(a.id || ""), dec && dec.length ? { decline: dec, reason: a.reason || null } : undefined); return Object.assign({}, r, { proposal: r.proposal ? P.brief(r.proposal) : undefined, summary: r.ok ? a.id + (r.proposal && r.proposal.status === "rejected" ? " rejected (every item declined)" : dec && dec.length ? " partly accepted, declined: " + dec.join(", ") : " accepted") + " (one Ctrl+Z undoes it)" : r.error }); }, action: true, label: function (a) { return "Accept " + (a.id || "") + (a.decline && a.decline.length ? " (part)" : ""); },
      description: "Accept a pending proposal by id (applies it as one undo step). Only when the engineer explicitly told you to accept it. To accept only part, pass decline: the plan item keys (or 1-based item numbers from list_proposals) the engineer does not want, with his reason; the rest is applied and the declined items are kept in the plan as refused with that reason. Stale proposals are refused: recompute them first.",
      parameters: obj({ id: str("proposal id, e.g. P003"), decline: { type: "array", items: { type: "string" }, description: "plan item keys or numbers to leave out (optional)" }, reason: str("why those items are declined (optional)") }, ["id"]) },
    reject_proposal: { fn: function (a) { var P = window.JarvisProposals; if (!P) return { error: "proposals module not loaded" }; var r = P.reject(String(a.id || ""), a.note || null); return Object.assign({}, r, { proposal: r.proposal ? P.brief(r.proposal) : undefined, summary: r.ok ? a.id + " rejected" + (a.note ? " (" + a.note + ")" : "") : r.error }); }, action: true, label: function (a) { return "Reject " + (a.id || ""); },
      description: "Reject a pending or stale proposal by id, with the engineer's reason as note (goes to the Corrections log).",
      parameters: obj({ id: str("proposal id"), note: str("why (optional)") }, ["id"]) },
    recompute_proposal: { fn: function (a) { var P = window.JarvisProposals; if (!P) return { error: "proposals module not loaded" }; var r = P.recompute(String(a.id || "")); return Object.assign({}, r, { summary: r.ok ? a.id + " recomputed on the current model (new pending proposal follows)" : r.error }); }, action: true, label: function (a) { return "Recompute " + (a.id || ""); },
      description: "Recompute a stale proposal on the current model (re-runs the router or the same Jarvis tool calls). The result is a new pending proposal that replaces the stale one.",
      parameters: obj({ id: str("proposal id") }, ["id"]) },
    focus_view: { fn: focusView, action: true, label: function (a) { return "Focus " + (a.room || a.shaft || a.storey || ""); },
      description: "Point the view at what you are discussing: switch the active storey and/or focus and highlight a room or a shaft.",
      parameters: obj({ storey: str("storey id"), room: str("room number or name"), shaft: str("shaft id, e.g. SH-1") }) }
  };
  var NAMES = Object.keys(T);
  function definitions() { return NAMES.map(function (n) { return { type: "function", function: { name: n, description: T[n].description, parameters: T[n].parameters } }; }); }
  function humanize(n) { n = String(n || "").replace(/_/g, " "); return n.charAt(0).toUpperCase() + n.slice(1); }
  function label(name, args) { var t = T[name]; try { return t ? t.label(args || {}) : humanize(name); } catch (e) { return humanize(name); } }
  var history = [];
  function execute(name, args) {
    args = args || {};
    var t0 = performance.now();
    var t = T[name];
    var p;
    if (!t) {
      if (typeof _s !== "undefined" && _s[name] && typeof eh === "function") p = Promise.resolve(eh([{ id: "jt", name: name, args: args }], "api")).then(function (r) { return r[0]; });
      else return Promise.resolve({ error: "unknown tool " + name, tools: NAMES });
    } else {
      try { p = Promise.resolve(t.fn(args)); } catch (e) { p = Promise.resolve({ error: String(e && e.message || e) }); }
    }
    return p.then(function (r) { return r || {}; }, function (e) { return { error: String(e && e.message || e) }; }).then(function (r) {
      history.push({ name: name, args: args, ms: Math.round(performance.now() - t0), error: r.error || null }); if (history.length > 100) history.shift();
      return r;
    });
  }

  // ---- system prompt rules ----------------------------------------------------------------------
  var RULES = [
    "TGA engineering rules (non-residential ventilation, German practice):",
    "- Grounding: ALWAYS call the deterministic tools for numbers – airflows, Δp, shaft fill, velocities, findings, component counts, lengths and variant comparisons (get_project_summary, get_findings, get_room_details, get_shaft_analysis, get_critical_path, get_fan_duty, get_underlay, list_variants, compare_variants, search_library). Never estimate or invent a value; quote what the tool returned, with units. If a tool cannot answer, say so.",
    "- Standards & targets: DIN EN 16798-1 (IDA classes, outdoor air per person/m²), DIN 1946-4 where relevant, VDI 6022 hygiene (access/inspection openings, cleanable surfaces), M-LüAR / MLAR fire compartments (BSK where a duct crosses a fire-rated wall or slab, or a shaft with equal fire resistance). Velocities: main trunks 4–5 m/s, branches 2–3 m/s, risers ≤ 5–6 m/s; pressure gradient ≈ 1–2 Pa/m. Shaft fill target ≤ 75–80 % net before insulation and clearance – above that propose a second shaft or a larger shaft.",
    "- Routing & layout discipline: clean 2-level orthogonal routing – parallel ZUL/ABL lanes in the corridor, one T-off per room with an internal comb, strictly 0°/90°, no diagonal flex runs. Room terminals: minimum count, one product series per room, symmetric layout. Fixed branch order: BSK → VAV/CAV → silencer → comb → terminals.",
    "- Proposals: every change you preview (routing, auto-design, sizing, tool actions) is a proposal card with an id that the engineer accepts or rejects; list_proposals shows them. Never accept on your own – accept_proposal only when the engineer says so. A stale proposal (model changed since) must be recomputed (recompute_proposal), not accepted. Each proposal carries a confidence and a plan (what changes / what stays / what is refused and why); when you present one, say what changes, what stays and what could not be done, and respect the reasons the engineer gave when he declined items before (they are saved with the project). Where heights differ the network has real vertical pieces (crossing dips, terminal drops, AHU connections, offsets under obstacles) with their own length, elbows and Δp (get_vertical_pieces); they are stored pieces with an id (VP12); create one only for a real obstacle (add_vertical_piece, or set_duct_elevation for a whole duct) or a wall grille (set_terminal_mount), edit or remove it with edit_vertical_piece / delete_vertical_piece. If a duct no longer fits above the ceiling, propose another void height (propose_ceiling_void). Duct heights are real elevations (UK = bottom of duct, m from the building +-0.00; get_elevations), derived from that rule. Ducts are never stacked: every duct hangs as high as possible (top under the slab minus hanger), ZUL and ABL run side by side in plan; only at a crossing one duct dips under the other. Pinned ducts (I30, get_pinned) are fixed objects the engineer accepted: never propose to move, resize, reroute or delete them; if a change needs one of them, say so and ask him to unpin it (pin_ducts pinned no, only when he agrees). Pin only when he asks. A pin that breaks a rule (PIN-HEIGHT / PIN-STACK / PIN-SBS) is reported, not silently fixed. When PLENUM-CLEAR / PLENUM-CROSS fail, propose the void with propose_ceiling_void (or a flatter duct); PLENUM-PAR → separate_side_by_side.",
    "- Co-design: before trying an alternative AHU or shaft concept, propose create_variant (duplicate) so the current concept stays intact, then compare quantitatively with compare_variants. Use focus_view to show the engineer the room, shaft or storey you are talking about. Action tools change the live model (Ctrl+Z undoes; a variant switch clears undo) – say what you changed and the before/after numbers.",
    "- Communication: reply in the user's language (Romanian, German or English). Lead with the engineering answer and the numbers, then the reasoning. Be candid about trade-offs, open findings and what is still missing; keep it short."
  ].join("\n");

  // ---- chat integration -------------------------------------------------------------------------
  var turn = [];
  function compactResult(r) {
    try { var s = JSON.stringify(r, function (k, v) { return k === "summary_de" ? undefined : v; }); return s.length > 1800 ? s.slice(0, 1800) + "…" : s; } catch (e) { return ""; }
  }
  function record(calls, res, src) {
    if (src && src !== "jarvis") return;
    (calls || []).forEach(function (c, i) {
      var r = res[i] || {};
      turn.push({ name: c.name, label: label(c.name, c.args), args: c.args || {}, summary: r.summary || (r.error ? "" : ""), error: r.error || null, detail: compactResult(r) });
    });
  }
  var open = {};
  function chipsHtml(m, i) {
    return '<div class="jtools">' + m.tools.map(function (t, k) {
      var id = i + ":" + k;
      return '<button type="button" class="jtchip' + (t.error ? " err" : "") + (open[id] ? " on" : "") + '" data-jt="' + id + '" title="' + esc(t.summary || t.name) + '"><i>' + (t.error ? "!" : "✓") + "</i>" + esc(t.label) + "</button>";
    }).join("") + "</div>" + m.tools.map(function (t, k) {
      var id = i + ":" + k; if (!open[id]) return "";
      var args = JSON.stringify(t.args || {});
      return '<div class="jtdet"><div class="jtdh"><b>' + esc(t.name) + "</b>" + (args !== "{}" ? "<code>" + esc(args) + "</code>" : "") + "</div>" + (t.error ? '<div class="jterr">' + esc(t.error) + "</div>" : "") + (t.summary ? '<div class="jtsum">' + esc(t.summary) + "</div>" : "") + "<pre>" + esc(t.detail) + "</pre></div>";
    }).join("");
  }
  function decorate() {
    try {
      if (typeof Ln === "undefined" || Ln !== "chat" || !Ci) return;
      var log = document.getElementById("jlog"); if (!log) return;
      var els = log.querySelectorAll(":scope > .jm"), atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      for (var i = 0; i < nn.length && i < els.length; i++) {
        var m = nn[i]; if (!m || !m.tools || !m.tools.length) continue;
        var jb = els[i].querySelector(".jb"); if (!jb || jb.querySelector(".jtools")) continue;
        var box = document.createElement("div"); box.className = "jtwrap"; box.innerHTML = chipsHtml(m, i);
        jb.insertBefore(box, jb.firstChild);
      }
      if (atEnd) log.scrollTop = log.scrollHeight;
    } catch (e) { console.warn("jarvis tools chips", e); }
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest(".jtchip"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var id = b.getAttribute("data-jt"); open[id] = !open[id];
    var wrap = b.closest(".jtwrap"), i = +id.split(":")[0];
    if (wrap && nn[i]) wrap.innerHTML = chipsHtml(nn[i], i);
  }, true);

  function install() {
    if (typeof Xf === "undefined" || !Xf || typeof _s === "undefined" || typeof eh !== "function" || typeof Rs !== "function" || typeof Pt !== "function" || typeof h3 !== "function") return false;
    if (window.__jarvisToolsInstalled) return true;
    NAMES.forEach(function (n) {
      Xf[n] = { mutates: false, description: T[n].description, parameters: T[n].parameters };
      _s[n] = function (args) { return execute(n, args); };
    });
    try { if (typeof bL !== "undefined" && bL && bL !== Xf) NAMES.forEach(function (n) { bL[n] = Xf[n]; }); } catch (e) {}
    try { ny = Object.keys(Xf).map(function (n) { return { type: "function", function: { name: n, description: Xf[n].description, parameters: Xf[n].parameters } }; }); } catch (e) { console.warn("jarvis tools ny", e); }
    var oeh = eh;
    eh = function (calls, src) {
      var res = oeh.apply(this, arguments);
      var asyncs = res.some(function (r) { return r && typeof r.then === "function"; });
      if (!asyncs) { record(calls, res, src); return res; }
      return Promise.all(res.map(function (r) { return r && typeof r.then === "function" ? r.then(function (x) { return x || {}; }, function (e) { return { error: String(e && e.message || e) }; }) : r; }))
        .then(function (arr) { record(calls, arr, src); return arr; });
    };
    var oRs = Rs;
    Rs = function (who, text, opts) {
      opts = opts || {};
      if (who === "user") turn = [];
      else if (who === "jarvis" && turn.length && !opts.tools) { opts = Object.assign({}, opts, { tools: turn }); turn = []; }
      return oRs.call(this, who, text, opts);
    };
    var oPt = Pt;
    Pt = function () { var r = oPt.apply(this, arguments); decorate(); return r; };
    var oh3 = h3;
    h3 = function () { return oh3.apply(this, arguments) + "\n\n" + RULES; };
    window.__jarvisToolsInstalled = true;
    return true;
  }

  window.JarvisTools = {
    get definitions() { return definitions(); }, names: NAMES.slice(), execute: execute, run: execute, label: label, rules: RULES,
    get history() { return history.slice(); }, get installed() { return !!window.__jarvisToolsInstalled; }, install: install
  };
  function start() { if (install()) return; var n = 0, iv = setInterval(function () { if (install() || ++n > 60) clearInterval(iv); }, 500); }
  if (document.readyState === "complete") start(); else window.addEventListener("load", start);
})();
