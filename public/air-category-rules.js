/* Air quantities by room category (BUG-008 / BUG-019).
   One editable rule per room category: method (standard method of the category, m³/(h·m²),
   m³/(h·pers), 1/h ACH, fixed m³/h or none), value, m²/person and air side
   (balanced, extract only, supply only, transfer/overflow).
   Stored in project rules (z().rules.catRules[catId]), saved with the project, undoable.
   There is no default area rate: a category without a value is NEEDS_VALUE, never 3.3 or any other fallback. */
(function () {
  "use strict";
  if (typeof z !== "function" || typeof etBase !== "function") return;

  var METHODS = [
    ["std", "Standard", ""],
    ["m2", "m\u00B3/(h\u00B7m\u00B2) \u00B7 per area", "m\u00B3/(h\u00B7m\u00B2)"],
    ["pp", "m\u00B3/(h\u00B7pers) \u00B7 per person", "m\u00B3/(h\u00B7pers)"],
    ["ach", "1/h \u00B7 air changes (room volume)", "1/h"],
    ["fixed", "m\u00B3/h \u00B7 fixed per room", "m\u00B3/h"],
    ["none", "none \u00B7 not ventilated", ""]
  ];
  var SIDES = [
    ["auto", "auto"],
    ["both", "balanced ZUL = ABL"],
    ["extract", "extract only (ABL)"],
    ["supply", "supply only (ZUL)"],
    ["transfer", "transfer / overflow (no own air)"]
  ];
  var UNIT = {};
  METHODS.forEach(function (m) { UNIT[m[0]] = m[2]; });

  function esc(s) { return typeof oe === "function" ? oe(s == null ? "" : String(s)) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function rules(n) { n = n || z(); return n.rules || {}; }
  function catRule(id, n) { var r = rules(n); return (r.catRules && r.catRules[id]) || null; }
  function keyOf(st, room) { try { return dt(st, room); } catch (e) { return st + "|" + (room.no != null ? room.no : room.id); } }
  function catOf(st, room, n) { try { return dc(st, room, n || z()); } catch (e) { return null; } }
  function isNum(v) { return v !== "" && v != null && isFinite(+v) && +v >= 0; }
  function stdName(cat) {
    var info = typeof Tn !== "undefined" && cat ? Tn[cat.m] : null;
    return info ? info.n : (cat && cat.m) || "standard";
  }
  function defSide(cat) {
    var s = cat && cat.sys;
    if (s === "supply" || s === "extract" || s === "both" || s === "none") return s;
    return "both";
  }
  function roomPersonal(st, room, n) {
    var key = keyOf(st, room), rr = rules(n);
    if (rr.roomMethod && rr.roomMethod[key]) return true;
    var sp = n.airQuantities && n.airQuantities.roomSpecs && n.airQuantities.roomSpecs[key];
    return !!(sp && (sp.basis || (sp.sys && sp.sys !== "auto")));
  }

  /* Flow of one room from its category rule. null = standard method of the category decides. */
  function catFlow(st, room, n) {
    n = n || z();
    if (roomPersonal(st, room, n)) return null;
    var d = catOf(st, room, n);
    var id = d && d.cat && d.cat.id;
    var rr = rules(n);
    if (!id && rr.roomCat) id = rr.roomCat[keyOf(st, room)];
    if (!id) return null;
    var cr = catRule(id, n);
    var b = (cr && cr.b) || "std";
    if (cr && cr.sys === "transfer") return { qSup: 0, qEta: 0, transfer: true };
    if (b === "std") {
      if (d && d.mid === "rate") return { qSup: 0, qEta: 0, needs: "no rule for category " + ((d.cat && d.cat.n) || id) };
      return null;
    }
    if (b === "none") return { qSup: 0, qEta: 0 };
    if (!isNum(cr.v)) return { qSup: 0, qEta: 0, needs: "value missing \u00B7 " + ((d && d.cat && d.cat.n) || id) };
    var v = +cr.v, area = +room.area || 0, h = +room.h > 0 ? +room.h : 3, q = 0;
    if (b === "m2") q = area * v;
    else if (b === "ach") q = area * h * v;
    else if (b === "fixed") q = v;
    else if (b === "pp") {
      var sp = n.airQuantities && n.airQuantities.roomSpecs && n.airQuantities.roomSpecs[keyOf(st, room)];
      var mpp = +cr.mpp > 0 ? +cr.mpp : 10;
      var persons = sp && sp.persons != null && sp.persons !== "" ? +sp.persons : Math.max(1, Math.round(area / mpp));
      q = persons * v;
    } else return null;
    q = Math.round(q);
    var side = cr.sys && cr.sys !== "auto" ? cr.sys : defSide(d && d.cat);
    if (side === "supply") return { qSup: q, qEta: 0 };
    if (side === "extract") return { qSup: 0, qEta: q };
    if (side === "none") return { qSup: 0, qEta: 0 };
    return { qSup: q, qEta: q };
  }
  kcCatFlow = catFlow;
  window.kcCatFlow = catFlow;

  /* Outermost etBase: carry NEEDS_VALUE, never a silent default. */
  var prevEtBase = etBase;
  etBase = function (st, room, n) {
    n = n || z();
    var blocked = false;
    try { blocked = (window.__ovfOnly && window.__ovfOnly(st, room)) || (typeof kcBlocked === "function" && kcBlocked(st, room)); } catch (e) {}
    if (!blocked) {
      var f = null;
      try { f = catFlow(st, room, n); } catch (e) { f = null; }
      if (f && f.needs) {
        var o = (n.airQuantities && n.airQuantities.overrides && n.airQuantities.overrides[keyOf(st, room)]) || {};
        var has = o.qSup != null || o.qEta != null;
        return { qSup: Math.round(+o.qSup || 0), qEta: Math.round(+o.qEta || 0), override: has, spec: false, needsValue: has ? null : f.needs };
      }
    }
    return prevEtBase(st, room, n);
  };

  /* Transfer / overflow categories behave like circulation: supplied by overflow only. */
  var prevOvf = window.__ovfOnly;
  if (typeof prevOvf === "function") {
    window.__ovfOnly = function (st, room) {
      try {
        if (room && !roomPersonal(st, room, z())) {
          var d = catOf(st, room);
          var cr = d && d.cat && catRule(d.cat.id);
          if (cr && cr.sys === "transfer") return true;
        }
      } catch (e) {}
      return prevOvf(st, room);
    };
  }

  /* Label for the Rooms table "rule" column. */
  window.__acrRuleLabel = function (t) {
    try {
      var room = t.r, st = t.st || (room && room.st) || (typeof G !== "undefined" ? G : "");
      var d = catOf(st, room);
      if (!d || !d.cat) return "category rule";
      var cr = catRule(d.cat.id), b = (cr && cr.b) || "std";
      if (b === "std") return d.cat.n + " \u00B7 " + stdName(d.cat);
      if (b === "none") return d.cat.n + " \u00B7 none";
      return d.cat.n + " \u00B7 " + (isNum(cr.v) ? (+cr.v) + " " + UNIT[b] : "NEEDS_VALUE");
    } catch (e) { return "category rule"; }
  };

  /* Findings: NEEDS_VALUE for rooms whose category has no usable rule. */
  function needsRows() {
    var out = [], n = z();
    var sts = typeof Fn === "function" ? Fn() : [];
    for (var s = 0; s < sts.length; s++) {
      var st = sts[s];
      if (window.__scopeStorey && !window.__scopeStorey(st.id)) continue;
      for (var r = 0; r < (st.rooms || []).length; r++) {
        var room = st.rooms[r];
        if (window.__scopeRoom && !window.__scopeRoom(st.id, room)) continue;
        var b = null; try { b = etBase(st.id, room, n); } catch (e) {}
        if (b && b.needsValue) out.push({ st: st.id, room: room, why: b.needsValue });
      }
    }
    return out;
  }
  if (typeof airFindings === "function") {
    var prevAF = airFindings;
    airFindings = function () {
      var out = prevAF.apply(this, arguments) || [];
      try {
        if (!out.some(function (f) { return f && f.rule === "AIR-NV"; })) {
          var rows = needsRows();
          if (rows.length) out.push({
            lvl: "warn", rule: "AIR-NV", step: "air-quantities",
            msg: rows.length + " room(s) have no air quantity: their room category has no air rule or no value yet",
            why: "Air quantities come only from room-category rules. Set a method and value in Requirements \u2192 Air quantities by room category.",
            items: rows.slice(0, 200).map(function (x) { return { text: (x.room.no || "") + " " + (x.room.name || "") + " \u00B7 " + x.why, st: x.st, key: keyOf(x.st, x.room) }; })
          });
        }
      } catch (e) {}
      return out;
    };
  }

  /* ---------- editor ---------- */
  function aggregate() {
    var n = z(), rr = rules(n), agg = {};
    (rr.cats || []).forEach(function (c) { agg[c.id] = { n: 0, area: 0, sup: 0, eta: 0, need: 0 }; });
    var sts = typeof Fn === "function" ? Fn() : [];
    for (var s = 0; s < sts.length; s++) {
      var st = sts[s];
      if (window.__scopeStorey && !window.__scopeStorey(st.id)) continue;
      for (var r = 0; r < (st.rooms || []).length; r++) {
        var room = st.rooms[r];
        if (window.__scopeRoom && !window.__scopeRoom(st.id, room)) continue;
        var d = catOf(st.id, room, n);
        if (!d || !d.cat || !agg[d.cat.id]) continue;
        var a = agg[d.cat.id];
        a.n++; a.area += +room.area || 0;
        var q = { qSup: 0, qEta: 0 };
        try { q = Et(st.id, room, n); } catch (e) {}
        a.sup += +q.qSup || 0; a.eta += +q.qEta || 0;
        try { var b = etBase(st.id, room, n); if (b && b.needsValue) a.need++; } catch (e) {}
      }
    }
    return agg;
  }
  function sel(id, k, list, cur, extra) {
    return "<select data-acr='" + k + "' data-cat='" + esc(id) + "'" + (extra || "") + ">" + list.map(function (p) {
      return "<option value='" + esc(p[0]) + "'" + (String(p[0]) === String(cur) ? " selected" : "") + ">" + esc(p[1]) + "</option>";
    }).join("") + "</select>";
  }
  function acrHtml(where) {
    var compact = where !== "pop";
    var rr = rules();
    if (!rr.cats || !rr.cats.length) return "<div class='acr' data-where='" + where + "'><p class='muted small'>No room categories in the project rules.</p></div>";
    var agg = aggregate(), tot = { n: 0, sup: 0, eta: 0, need: 0 };
    var rows = rr.cats.map(function (cat) {
      var cr = (rr.catRules && rr.catRules[cat.id]) || {};
      var b = cr.b || "std", a = agg[cat.id] || { n: 0, area: 0, sup: 0, eta: 0, need: 0 };
      tot.n += a.n; tot.sup += a.sup; tot.eta += a.eta; tot.need += a.need;
      var stdLbl = "Standard \u00B7 " + stdName(cat);
      var mlist = METHODS.map(function (m) { return m[0] === "std" ? ["std", stdLbl] : [m[0], m[1]]; });
      var valOn = b !== "std" && b !== "none";
      var needV = valOn && !isNum(cr.v);
      var sideAuto = "auto \u00B7 " + (b === "std" ? (cat.sys && cat.sys !== "auto" ? cat.sys : "by method") : defSide(cat));
      var sides = SIDES.map(function (p) { return p[0] === "auto" ? ["auto", sideAuto] : p; });
      var status = a.need || needV || (b === "std" && cat.m === "rate" && a.n) ? "<b class='acr-nv'>NEEDS_VALUE</b>" : b === "none" || (b === "std" && cat.m === "none") ? "<span class='muted'>no air</span>" : a.n ? "ok" : "\u2014";
      var custom = /^c_/.test(cat.id);
      var miss = needV || a.need ? " class='acr-miss'" : "";
      var nameHtml = custom ? "<input data-acr='name' data-cat='" + esc(cat.id) + "' value='" + esc(cat.n) + "' style='width:118px'>" : esc(cat.n || cat.id);
      var valHtml = "<input data-acr='v' data-cat='" + esc(cat.id) + "' type='number' step='any' min='0' value='" + (valOn && isNum(cr.v) ? esc(cr.v) : "") + "'" + (valOn ? " placeholder='value'" : " disabled") + ">";
      var mppHtml = "<input data-acr='mpp' data-cat='" + esc(cat.id) + "' type='number' step='any' min='0' value='" + (b === "pp" && isNum(cr.mpp) ? esc(cr.mpp) : "") + "'" + (b === "pp" ? " placeholder='m\u00B2/P'" : " disabled") + " style='width:52px' title='Area per person (m\u00B2/person). Persons = area / this, or the persons set on the room.'>";
      var acts = (cr.b || cr.sys ? "<button type='button' data-acr-act='rowreset' data-cat='" + esc(cat.id) + "' title='Back to the standard rule'>\u21BA</button>" : "") + (custom ? "<button type='button' data-acr-act='del' data-cat='" + esc(cat.id) + "' title='Delete category'>\u2715</button>" : "");
      if (!compact) return "<tr data-acr-row='" + esc(cat.id) + "'" + miss + ">" +
        "<td class='acr-n'>" + nameHtml + "</td>" +
        "<td class='r'>" + a.n + "</td>" +
        "<td>" + sel(cat.id, "b", mlist, b, " class='acr-m'") + "</td>" +
        "<td class='acr-v'>" + valHtml + "<small>" + esc(UNIT[b] || "") + "</small></td>" +
        "<td>" + mppHtml + "</td>" +
        "<td>" + sel(cat.id, "sys", sides, cr.sys || "auto") + "</td>" +
        "<td class='r'>" + Math.round(a.sup) + "</td><td class='r'>" + Math.round(a.eta) + "</td>" +
        "<td>" + status + "</td>" +
        "<td class='r'>" + acts + "</td></tr>";
      return "<tbody data-acr-row='" + esc(cat.id) + "'" + miss + ">" +
        "<tr class='acr-h'><td class='acr-n'>" + nameHtml + " <small class='muted'>\u00B7 " + a.n + " room" + (a.n === 1 ? "" : "s") + "</small></td>" +
        "<td colspan='2' class='r acr-st'>" + status + " " + acts + "</td></tr>" +
        "<tr><td colspan='3'>" + sel(cat.id, "b", mlist, b, " class='acr-m'") + "</td></tr>" +
        "<tr class='acr-p'><td colspan='3'><label>Value <span class='acr-v'>" + valHtml + "<small>" + esc(UNIT[b] || "") + "</small></span></label> " +
        "<label>m\u00B2/P " + mppHtml + "</label> " +
        "<label>Air " + sel(cat.id, "sys", sides, cr.sys || "auto") + "</label>" +
        "<span class='acr-q'>\u2191 " + Math.round(a.sup) + " \u00B7 \u2193 " + Math.round(a.eta) + " m\u00B3/h</span></td></tr>" +
        "</tbody>";
    }).join("");
    var ov = rr.cats.map(function (cat) {
      var cr = (rr.catRules && rr.catRules[cat.id]) || {};
      var ovIn = cr.ovIn || (cat.ovIn === false || cat.id === "lab" ? "no" : "auto");
      return "<tr><td>" + esc(cat.n || cat.id) + "</td><td>" + sel(cat.id, "ovIn", [["auto", "auto"], ["yes", "yes"], ["no", "no"]], ovIn) + "</td><td>" +
        sel(cat.id, "ovCap", [["both", "own flow or ACH"], ["own", "own flow"], ["ach", "ACH only"], ["none", "no extra"]], cr.ovCap || "both") +
        "</td><td><input data-acr='ovAch' data-cat='" + esc(cat.id) + "' type='number' step='any' min='0' placeholder='10' value='" + (cr.ovAch == null ? "" : esc(cr.ovAch)) + "' style='width:52px'></td></tr>";
    }).join("");
    return "<div class='acr' data-where='" + where + "'><i data-catrule='' style='display:none'></i>" +
      "<div class='sec'>Air quantities by room category</div>" +
      "<p class='muted small'>One rule per category. Changing it recalculates every room of the category at once. No default rate: a missing value is <b>NEEDS_VALUE</b>. A room's own method (Rooms table) still wins.</p>" +
      (compact
        ? "<div class='acr-wrap acr-c'><table class='rtab acr-t acr-ct'>" + rows +
          "<tbody class='acr-tot'><tr><td>Total \u00B7 " + tot.n + " rooms" + (tot.need ? " <b class='acr-nv'>\u00B7 " + tot.need + " NEEDS_VALUE</b>" : "") + "</td><td colspan='2' class='r' data-acr-tot='sup'>\u2191 " + Math.round(tot.sup) + " \u00B7 \u2193 <span data-acr-tot='eta'>" + Math.round(tot.eta) + "</span> m\u00B3/h</td></tr></tbody></table></div>"
        : "<div class='acr-wrap'><table class='rtab acr-t'><thead><tr><th>Category</th><th class='r'>Rooms</th><th>Method</th><th>Value</th><th>m\u00B2/P</th><th>Air side</th><th class='r'>\u2191 ZUL m\u00B3/h</th><th class='r'>\u2193 ABL m\u00B3/h</th><th>Status</th><th></th></tr></thead><tbody>" + rows +
          "<tr class='acr-tot'><td>Total</td><td class='r'>" + tot.n + "</td><td colspan='4'>" + (tot.need ? "<b class='acr-nv'>" + tot.need + " room(s) NEEDS_VALUE</b>" : "") + "</td><td class='r' data-acr-tot='sup'>" + Math.round(tot.sup) + "</td><td class='r' data-acr-tot='eta'>" + Math.round(tot.eta) + "</td><td colspan='2'></td></tr></tbody></table></div>") +
      "<div class='rbrow acr-btns'><button type='button' data-acr-act='add'>+ Custom category</button><button type='button' data-acr-act='reset' title='All categories back to their standard method (DIN EN 16798-1 / DIN 1946-6 / category tables)'>Reset to standards</button></div>" +
      "<details class='acr-ov'><summary>Overflow per category</summary><table class='rtab'><tr><th>Category</th><th>Overflow in</th><th>Donor cap</th><th>ACH</th></tr>" + ov + "</table><p class='muted small'>ACH empty means 10.</p></details></div>";
  }
  window.__acrHtml = acrHtml;
  kcCatHtml = function () { return acrHtml("req"); };
  catAirHtml = function () { return acrHtml("air"); };

  function refresh(focus) {
    document.querySelectorAll(".acr").forEach(function (el) {
      var w = el.dataset.where || "req";
      var tmp = document.createElement("div");
      tmp.innerHTML = acrHtml(w);
      var nu = tmp.firstChild;
      var det = el.querySelector("details.acr-ov");
      if (det && det.open) { var d2 = nu.querySelector("details.acr-ov"); if (d2) d2.open = true; }
      el.replaceWith(nu);
    });
    if (focus) {
      var inp = document.querySelector(".acr [data-acr='v'][data-cat='" + focus + "']");
      if (inp && !inp.disabled) inp.focus();
    }
  }
  window.__acrRefresh = refresh;

  function after(focus) {
    try { if (typeof Bn === "function") Bn(); } catch (e) {}
    setTimeout(function () { refresh(focus); }, 0);
  }
  function setRule(id, patch, focus) {
    if (typeof window.__kcSetCatRule === "function") window.__kcSetCatRule(id, patch);
    else {
      Ne(function () { var r = z(); r.rules = r.rules || {}; r.rules.catRules = r.rules.catRules || {}; var cur = r.rules.catRules[id] || {}; for (var k in patch) cur[k] = patch[k]; r.rules.catRules[id] = cur; });
      try { Be(); } catch (e) {}
    }
    after(focus);
  }
  function bump() { try { airGen++; airCache = null; ovCache = null; } catch (e) {} try { Be(); } catch (e) {} }

  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (!t || !t.closest || !t.closest(".acr") || !t.dataset || !t.dataset.acr) return;
    ev.stopPropagation();
    var id = t.dataset.cat, k = t.dataset.acr, v = t.value;
    if (k === "name") {
      Ne(function () { var c = (z().rules.cats || []).filter(function (x) { return x.id === id; })[0]; if (c) c.n = v || c.n; });
      bump(); after();
      return;
    }
    if (k === "v" || k === "mpp" || k === "ovAch") {
      if (v !== "" && !(+v >= 0)) { if (typeof me === "function") me("Enter a number \u2265 0"); return; }
      v = v === "" ? "" : +v;
    }
    var patch = {}; patch[k] = v;
    var focus = null;
    if (k === "b") {
      if (v === "std" || v === "none") { patch.v = ""; patch.mpp = ""; }
      else {
        var cur = catRule(id) || {};
        if (cur.b !== v) patch.v = "";
        if (v !== "pp") patch.mpp = "";
        focus = id;
      }
    }
    setRule(id, patch, focus);
  }, true);

  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest("[data-acr-act]");
    if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    var act = b.dataset.acrAct, id = b.dataset.cat;
    if (act === "open") return openPop();
    if (act === "close") { var p = document.getElementById("acr-pop"); if (p) p.remove(); return; }
    if (act === "rowreset") {
      Ne(function () { var cr = z().rules.catRules && z().rules.catRules[id]; if (cr) { delete cr.b; delete cr.v; delete cr.mpp; delete cr.sys; } });
      bump(); after(); return;
    }
    if (act === "reset") {
      if (!confirm("Reset all categories to their standard method (DIN EN 16798-1 / DIN 1946-6)? Custom values are removed; overflow settings are kept.")) return;
      Ne(function () { var all = z().rules.catRules || {}; for (var k in all) { delete all[k].b; delete all[k].v; delete all[k].mpp; delete all[k].sys; } });
      bump(); after(); return;
    }
    if (act === "add") {
      var name = prompt("Name of the new room category", "Custom category");
      if (name == null) return;
      name = String(name).trim() || "Custom category";
      var nid = "c_" + Date.now().toString(36);
      Ne(function () {
        var r = z().rules; r.cats = r.cats || [];
        var at = r.cats.findIndex(function (c) { return c.id === "unknown"; });
        var cat = { id: nid, n: name, m: "rate", in: {}, sys: "auto" };
        if (at < 0) r.cats.push(cat); else r.cats.splice(at, 0, cat);
        r.catRules = r.catRules || {}; r.catRules[nid] = { b: "m2", v: "" };
      });
      bump(); after(nid); return;
    }
    if (act === "del") {
      if (!confirm("Delete this category? Its rooms go back to automatic assignment.")) return;
      Ne(function () {
        var r = z().rules;
        r.cats = (r.cats || []).filter(function (c) { return c.id !== id; });
        if (r.nameRules) r.nameRules = r.nameRules.filter(function (x) { return x[1] !== id; });
        if (r.roomCat) for (var k in r.roomCat) if (r.roomCat[k] === id) delete r.roomCat[k];
        if (r.catRules) delete r.catRules[id];
      });
      bump(); after(); return;
    }
  }, true);

  /* Rooms / Air quantities view: button to open the same editor. */
  function openPop() {
    var p = document.getElementById("acr-pop");
    if (p) { p.remove(); return; }
    p = document.createElement("div");
    p.id = "acr-pop"; p.className = "panel";
    p.innerHTML = "<div class='acr-pop-h'><b>Room categories \u00B7 air quantity rules</b><button type='button' data-acr-act='close' title='Close'>\u2715</button></div>" + acrHtml("pop");
    ["pointerdown", "wheel", "keydown"].forEach(function (e) { p.addEventListener(e, function (ev) { ev.stopPropagation(); }); });
    document.body.appendChild(p);
  }
  window.__acrOpen = openPop;
  setInterval(function () {
    var f = document.getElementById("rb-flow");
    if (f && !document.getElementById("acr-open")) {
      var b = document.createElement("button");
      b.id = "acr-open"; b.type = "button"; b.dataset.acrAct = "open";
      b.textContent = "Category rules\u2026"; b.title = "Air quantity rule per room category";
      var head = f.closest("#rooms") && f.closest("#rooms").querySelector(".rmhead");
      if (head) { var ap = head.querySelector("#rm-auto"); if (ap) head.insertBefore(b, ap); else head.appendChild(b); }
      else { var host = f.parentElement; host.parentElement.insertBefore(b, host.nextSibling); }
    }
  }, 600);

  /* BUG-019: strip the old 3.3 m³/(h·m²) default wherever an old file still carries it. */
  function strip33() {
    try { if (ce && ce.settings && ce.settings.specFlow != null && Math.abs(+ce.settings.specFlow - 3.3) < 0.005) delete ce.settings.specFlow; } catch (e) {}
    try { var q = z().airQuantities && z().airQuantities.rules; if (q && q.officeSpecific != null && Math.abs(+q.officeSpecific - 3.3) < 0.005) q.officeSpecific = null; } catch (e) {}
  }
  if (typeof Be === "function") {
    var prevBe = Be;
    Be = function () { strip33(); return prevBe.apply(this, arguments); };
  }
  strip33();

  var css = document.createElement("style");
  css.textContent = [
    ".acr{margin:6px 0 10px}",
    ".acr .acr-wrap{max-height:340px;overflow:auto;border:1px solid #e3e8ef;border-radius:6px}",
    ".acr .acr-t{width:100%;font-size:11px;border-collapse:collapse}",
    ".acr .acr-t th{position:sticky;top:0;background:#f6f8fb;z-index:1;text-align:left;font-weight:600;padding:3px 4px;white-space:nowrap}",
    ".acr .acr-t td{padding:2px 4px;border-top:1px solid #eef1f5;vertical-align:middle}",
    ".acr .acr-t .r{text-align:right}",
    ".acr .acr-t select{max-width:170px;font-size:11px}",
    ".acr .acr-t select.acr-m{max-width:190px}",
    ".acr .acr-v{white-space:nowrap}.acr .acr-v input{width:58px}.acr .acr-v small{margin-left:3px;color:#5b6675}",
    ".acr input[disabled]{background:#f2f4f7;color:#aab}",
    ".acr tr.acr-miss td{background:#fff6e5}",
    ".acr .acr-nv{color:#b45309;font-size:10px}",
    ".acr tr.acr-tot td{font-weight:600;background:#f6f8fb}",
    ".acr .acr-btns{display:flex;gap:6px;margin-top:6px}",
    ".acr details.acr-ov{margin-top:6px;font-size:11px}",
    ".acr .acr-ct{width:100%}",
    ".acr .acr-ct tbody[data-acr-row]{border-top:1px solid #e3e8ef}",
    ".acr .acr-ct tbody[data-acr-row] td{border-top:0}",
    ".acr .acr-ct tr.acr-h td{padding-top:5px;font-weight:600}",
    ".acr .acr-ct tr.acr-h td.acr-n{font-weight:600}",
    ".acr .acr-ct select.acr-m{max-width:100%;width:100%}",
    ".acr .acr-ct tr.acr-p td{padding-bottom:5px}",
    ".acr .acr-ct tr.acr-p label{display:inline-flex;align-items:center;gap:3px;margin-right:8px;color:#3b4654;white-space:nowrap}",
    ".acr .acr-ct tr.acr-p select{max-width:150px}",
    ".acr .acr-ct .acr-q{float:right;font-variant-numeric:tabular-nums;color:#1b2430;white-space:nowrap}",
    ".acr .acr-ct tbody.acr-miss td{background:#fff6e5}",
    ".acr .acr-ct tbody.acr-tot td{font-weight:600;background:#f6f8fb;border-top:1px solid #d7dee8}",
    "#acr-pop{position:fixed;left:50%;top:70px;transform:translateX(-50%);width:min(980px,94vw);max-height:80vh;overflow:auto;z-index:60;background:#fff;border:1px solid #d7dee8;border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.18);padding:10px 12px}",
    "#acr-pop .acr-pop-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}",
    "#acr-pop .acr .acr-wrap{max-height:56vh}",
    "#acr-open{margin-left:6px}"
  ].join("\n");
  document.head.appendChild(css);
})();
