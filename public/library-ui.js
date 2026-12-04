/* Component browser inside the Library tab, plus pick / add / import. */
(function () {
  var TABS = [
    ["air_terminal", "Air outlets"],
    ["fire_damper", "Fire dampers"],
    ["vav_controller", "VAV"],
    ["duct_silencer", "Silencers"],
    ["air_handling_unit", "AHU"],
    ["duct", "Ductwork"]
  ];
  var DUCT = [["duct_segment_round", "Round"], ["duct_segment_rect", "Rectangular"], ["duct_fitting", "Fittings"]];
  var PAGE = 100;
  var S = { tab: "air_terminal", duct: "duct_segment_round", text: "", manufacturer: "", series: "", sizeMin: "", sizeMax: "", flow: "", soundOnly: false, userOnly: false, sort: "name", page: 0, selected: null };
  var pickCb = null;
  var pickCat = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return c === "&" ? "\x26amp;" : c === "<" ? "\x26lt;" : c === ">" ? "\x26gt;" : c === '"' ? "\x26quot;" : "\x26#39;";
    });
  }
  function dash(v) { return v == null || v === "" ? "–" : esc(v); }
  function toast(msg) { try { if (typeof me === "function") me(msg); } catch (e) {} }

  function catNow() { return S.tab === "duct" ? S.duct : S.tab; }

  function ensureLazy() {
    if (S.tab === "duct" && S.duct === "duct_fitting") {
      var man = window.JarvisLib && JarvisLib.manifest && JarvisLib.manifest();
      var file = "fittings-lindab-safe.json";
      if (man && man.files) {
        var hit = man.files.filter(function (f) { return f.lazy && (f.groups || []).indexOf("duct_fitting") >= 0; })[0];
        if (hit) file = hit.file;
      }
      return JarvisLib.loadLazy(file);
    }
    return Promise.resolve();
  }

  function qnow() {
    return {
      category: catNow(),
      manufacturer: S.manufacturer || undefined,
      series: S.series || undefined,
      text: S.text,
      flow_m3h: S.flow === "" ? undefined : +S.flow,
      sizeMin: S.sizeMin === "" ? undefined : +S.sizeMin,
      sizeMax: S.sizeMax === "" ? undefined : +S.sizeMax,
      soundOnly: S.soundOnly,
      userOnly: S.userOnly,
      sort: S.sort,
      offset: S.page * PAGE,
      limit: PAGE
    };
  }

  function originChip(c) {
    var o = JarvisLib.origin(c.id) || "builtin";
    var label = o === "builtin" ? "built-in" : o === "manufacturer-import" ? "imported" : "user";
    return '<span class="libchip ' + esc(o) + '">' + label + "</span>";
  }

  function chartDp(c) {
    var pts = c.pressure_drop && c.pressure_drop.points;
    if (!pts || !pts.length) return "<p class=\"libgap\">Δp not published</p>";
    var groups = {};
    pts.forEach(function (p) {
      if (p == null || p.dp_pa == null || p.flow_m3h == null) return;
      var k = p.condition || "Δp";
      (groups[k] || (groups[k] = [])).push(p);
    });
    var keys = Object.keys(groups);
    if (!keys.length) return "<p class=\"libgap\">Δp not published</p>";
    var all = [];
    keys.forEach(function (k) { all = all.concat(groups[k]); });
    var xmin = Math.min.apply(null, all.map(function (p) { return +p.flow_m3h; }));
    var xmax = Math.max.apply(null, all.map(function (p) { return +p.flow_m3h; }));
    var ymin = 0;
    var ymax = Math.max.apply(null, all.map(function (p) { return +p.dp_pa; })) || 1;
    if (xmax <= xmin) xmax = xmin + 1;
    function X(v) { return 28 + (v - xmin) / (xmax - xmin) * 240; }
    function Y(v) { return 100 - (v - ymin) / (ymax - ymin) * 84; }
    var colors = ["#1d4e89", "#b45309", "#2f7d4f", "#7b3fe4"];
    var paths = keys.map(function (k, i) {
      var rows = groups[k].slice().sort(function (a, b) { return a.flow_m3h - b.flow_m3h; });
      var d = rows.map(function (p, j) { return (j ? "L" : "M") + X(p.flow_m3h).toFixed(1) + " " + Y(p.dp_pa).toFixed(1); }).join(" ");
      return '<path d="' + d + '" fill="none" stroke="' + colors[i % colors.length] + '" stroke-width="1.6"/>';
    }).join("");
    var legend = keys.map(function (k, i) { return '<span style="color:' + colors[i % colors.length] + '">' + esc(k) + "</span>"; }).join(" · ");
    return '<svg class="libsvg" viewBox="0 0 280 120">' + paths + '<text x="28" y="116" font-size="9" fill="#5c6b7a">' + Math.round(xmin) + "–" + Math.round(xmax) + " m³/h</text></svg><div class=\"libgap\">" + legend + "</div>";
  }

  function chartSound(c) {
    var s = c.sound;
    if (!s) return "<p class=\"libgap\">Sound not published</p>";
    var il = s.insertion_loss_db;
    var bands = ["63", "125", "250", "500", "1000", "2000", "4000", "8000"];
    if (il && bands.some(function (b) { return il[b] != null; })) {
      var vals = bands.map(function (b) { return il[b] == null ? 0 : +il[b]; });
      var max = Math.max.apply(null, vals.concat([1]));
      var bars = bands.map(function (b, i) {
        var h = il[b] == null ? 0 : (vals[i] / max) * 70;
        var x = 16 + i * 32;
        return '<rect x="' + x + '" y="' + (90 - h) + '" width="18" height="' + h + '" fill="#1d4e89"/>' +
          '<text x="' + x + '" y="106" font-size="8" fill="#5c6b7a">' + b + "</text>";
      }).join("");
      return '<svg class="libsvg" viewBox="0 0 280 120">' + bars + "</svg>";
    }
    if (s.points && s.points.length) {
      return "<p>Sound points: " + s.points.map(function (p) {
        return (p.flow_m3h == null ? "–" : p.flow_m3h) + " m³/h → " + (p.lwa_db == null ? "–" : p.lwa_db) + " dB(A)";
      }).join("; ") + "</p>";
    }
    return "<p class=\"libgap\">Sound not published</p>";
  }

  function facts(c) {
    var rows = [];
    function add(k, v) { rows.push("<span>" + esc(k) + "</span><b>" + (v == null || v === "" ? "–" : esc(v)) + "</b>"); }
    var d = c.dimensions || {};
    add("Length mm", d.length_mm);
    add("Width mm", d.width_mm);
    add("Height mm", d.height_mm);
    add("Diameter mm", d.diameter_mm);
    add("Weight kg", c.weight_kg == null && c.weight_kg_range ? c.weight_kg_range.join("–") : c.weight_kg);
    var fb = JarvisLib.flowBox(c);
    add("Flow min m³/h", fb.min);
    add("Flow max m³/h", fb.max);
    add("Flow nominal m³/h", fb.nominal);
    var at = c.air_terminal;
    if (at) { add("Terminal", at.terminal_type); add("Face", at.face_shape); add("Throw m", at.throw_m); }
    var fd = c.fire_damper;
    if (fd) {
      add("Fire class", fd.classification); add("DoP", fd.dop_reference);
      add("Release °C", Array.isArray(fd.release_temperature_c) && !fd.release_temperature_c.length ? null : fd.release_temperature_c);
      add("Max velocity m/s", fd.max_velocity_ms);
    }
    var ahu = c.air_handling_unit;
    if (ahu) {
      add("Supply m³/h", Array.isArray(ahu.supply_airflow_m3h) ? ahu.supply_airflow_m3h.join("–") : null);
      add("External pressure Pa", Array.isArray(ahu.external_pressure_pa) ? ahu.external_pressure_pa.join("–") : ahu.external_pressure_pa);
      add("SFP kW/(m³/s)", ahu.sfp_kw_per_m3s);
      add("Heat recovery", ahu.heat_recovery_type);
    }
    var sil = c.duct_silencer;
    if (sil) add("Lining mm", sil.lining_thickness_mm);
    var vav = c.vav_controller;
    if (vav) add("Control", vav.control_component);
    var duct = c.duct;
    if (duct) { add("System", duct.system); add("Airtightness", duct.airtightness_class); add("ζ", duct.zeta); }
    return '<div class="libfacts">' + rows.join("") + "</div>";
  }

  function literature(c) {
    var gr = c.duct && c.duct.generic_reference;
    if (!gr || !gr.length) return "";
    var primary = gr.filter(function (g) { return g && (g.source_quality === "primary" || /vdi/i.test(JSON.stringify(g.reference || g))); });
    var show = primary.length ? primary : gr.slice(0, 1);
    return '<div class="liblit"><h4>Literature fallback</h4><p class="libgap">Not manufacturer pressure loss. Not used to fill empty product fields.</p>' +
      show.map(function (g) {
        var r = g.reference || g;
        return "<p><b>" + esc(g.source_quality || g.label || "reference") + "</b> · " + esc(r.title || r.publisher || "") +
          (r.edition ? " · " + esc(r.edition) : "") +
          (r.table_or_figure ? "<br>" + esc(r.table_or_figure) : "") + "</p>";
      }).join("") + "</div>";
  }

  function detail(c) {
    if (!c) return '<p class="libgap">Select a product.</p>';
    var o = JarvisLib.origin(c.id);
    var cons = (c.connections || []).map(function (k) {
      var size = k.diameter_mm != null ? "Ø " + k.diameter_mm : (k.width_mm != null ? k.width_mm + "×" + (k.height_mm == null ? "–" : k.height_mm) : "–");
      return "<li>" + esc(k.role || "–") + " · " + esc(k.shape || "–") + " · " + esc(size) + " mm" + (k.type ? " · " + esc(k.type) : "") + "</li>";
    }).join("");
    var src = (c.sources || []).map(function (s) {
      var t = esc(s.title || s.url || "source");
      var link = s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + t + "</a>" : t;
      return "<li>" + link + (s.edition ? " · " + esc(s.edition) : "") + (s.publisher ? " · " + esc(s.publisher) : "") + "</li>";
    }).join("");
    var gaps = (c.data_gaps || []).map(function (g) { return "<li class=\"libgap\">" + esc(g) + "</li>"; }).join("");
    var user = o !== "builtin";
    var pin = JarvisLib.meta(c.id) && JarvisLib.meta(c.id).storeInProject;
    var acts = '<div class="libactions"><button class="libbtn" data-libact="use" data-id="' + esc(c.id) + '">Use in project…</button>' +
      '<button class="libbtn" data-libact="dup" data-id="' + esc(c.id) + '">Duplicate to my library</button>';
    if (user) {
      acts += '<button class="libbtn" data-libact="edit" data-id="' + esc(c.id) + '">Edit</button>' +
        '<button class="libbtn" data-libact="del" data-id="' + esc(c.id) + '">Delete</button>' +
        '<label><input type="checkbox" data-libact="pin" data-id="' + esc(c.id) + '"' + (pin ? " checked" : "") + "> Store in project</label>";
    }
    acts += "</div>";
    return "<h3>" + esc(c.manufacturer) + " " + esc(c.series) + originChip(c) + "</h3><p>" + esc(c.model) + (c.nominal_size ? " · " + esc(c.nominal_size) : "") + "</p>" +
      (c.description ? "<p>" + esc(c.description) + "</p>" : "") + acts + facts(c) +
      "<h4>Δp–flow</h4>" + chartDp(c) + "<h4>Sound</h4>" + chartSound(c) +
      "<h4>Connections</h4>" + (cons ? "<ul>" + cons + "</ul>" : "<p class=\"libgap\">–</p>") +
      "<h4>Sources</h4>" + (src ? '<ul class="libsrc">' + src + "</ul>" : "<p class=\"libgap\">–</p>") +
      (gaps ? "<h4>Data gaps</h4><ul>" + gaps + "</ul>" : "") + literature(c);
  }

  function listHtml(res) {
    if (!res.rows.length) return '<p class="libgap" style="padding:8px">Nothing matches. Not in the library.</p>';
    return res.rows.map(function (c) {
      var fb = JarvisLib.flowBox(c);
      var flow = fb.max != null ? fb.max + " m³/h" : "–";
      var sz = JarvisLib.sizeMm(c);
      var o = JarvisLib.origin(c.id);
      var chip = o === "builtin" ? "built-in" : o === "manufacturer-import" ? "imported" : "user";
      return '<div class="librow' + (S.selected === c.id ? " on" : "") + '" data-libact="open" data-id="' + esc(c.id) + '"><b>' + esc(c.manufacturer) + " " + esc(c.model) + '</b><small>' + chip + '</small><small>' + (sz == null ? "–" : sz + " mm") + " · " + flow + "</small><small></small></div>";
    }).join("");
  }

  function barHtml() {
    var pool = JarvisLib.all().filter(function (c) { return c.category === catNow(); });
    var manSeen = {}, serSeen = {};
    pool.forEach(function (c) {
      if (c.manufacturer) manSeen[c.manufacturer] = 1;
      if (!S.manufacturer || c.manufacturer === S.manufacturer) { if (c.series) serSeen[c.series] = 1; }
    });
    var mans = Object.keys(manSeen).sort().map(function (m) { return '<option' + (S.manufacturer === m ? " selected" : "") + ">" + esc(m) + "</option>"; }).join("");
    var series = Object.keys(serSeen).sort().map(function (s) { return '<option' + (S.series === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("");
    return '<div class="libbar">' +
      '<select data-libf="manufacturer"><option value="">Manufacturer</option>' + mans + "</select>" +
      '<select data-libf="series"><option value="">Series</option>' + series + "</select>" +
      '<input data-libf="sizeMin" type="number" placeholder="Ø min mm" value="' + esc(S.sizeMin) + '">' +
      '<input data-libf="sizeMax" type="number" placeholder="Ø max mm" value="' + esc(S.sizeMax) + '">' +
      '<input data-libf="flow" type="number" placeholder="Flow m³/h" value="' + esc(S.flow) + '">' +
      '<input data-libf="text" placeholder="Search" value="' + esc(S.text) + '">' +
      '<label><input data-libf="soundOnly" type="checkbox"' + (S.soundOnly ? " checked" : "") + "> only with sound data</label>" +
      '<label><input data-libf="userOnly" type="checkbox"' + (S.userOnly ? " checked" : "") + "> only user products</label>" +
      '<select data-libf="sort"><option value="name">Name</option><option value="size"' + (S.sort === "size" ? " selected" : "") + '>Size</option><option value="flow"' + (S.sort === "flow" ? " selected" : "") + '>Flow</option><option value="dp"' + (S.sort === "dp" ? " selected" : "") + ">Δp</option></select>" +
      "</div>";
  }

  function myButtons() {
    return '<div class="libactions"><button class="libbtn" data-libact="add">Add product…</button><button class="libbtn" data-libact="import">Import datasheet…</button><button class="libbtn" data-libact="export">Export my library</button><button class="libbtn" data-libact="importlib">Import library file</button></div>';
  }

  function suggestHtml(ctx) {
    if (!pickCat) return "";
    var kind = pickCat;
    var rows = JarvisLib.suggest(kind, ctx || {});
    if (!rows.length) return '<p class="libgap">Suggested (rough): not in the library for this context.</p>';
    return '<div class="libsuggest"><span>Suggested (rough)</span>' + rows.map(function (c) {
      return '<button class="libbtn" data-libact="open" data-id="' + esc(c.id) + '">' + esc(c.manufacturer) + " " + esc(c.model) + "</button>";
    }).join("") + "</div>";
  }

  function draw(root, ctx) {
    if (!root) return;
    if (!window.JarvisLib) { root.innerHTML = '<p class="libgap">Library not loaded</p>'; return; }
    JarvisLib.ready.then(function (st) {
      if (!st || !st.ok) { root.innerHTML = '<p class="libgap">Library not loaded</p>'; return; }
      ensureLazy().then(function () {
        var res = JarvisLib.query(qnow());
        var pages = Math.max(1, Math.ceil(res.total / PAGE));
        if (S.page >= pages) S.page = pages - 1;
        if (S.selected && !JarvisLib.get(S.selected)) S.selected = null;
        if (!S.selected && res.rows[0]) S.selected = res.rows[0].id;
        var sub = S.tab === "duct" ? '<div class="libsub">' + DUCT.map(function (d) {
          return '<button data-libact="duct" data-id="' + d[0] + '" class="' + (S.duct === d[0] ? "on" : "") + '">' + d[1] + "</button>";
        }).join("") + "</div>" : "";
        root.innerHTML = '<div class="libapp"><div class="libtabs">' + TABS.map(function (t) {
          return '<button data-libact="tab" data-id="' + t[0] + '" class="' + (S.tab === t[0] ? "on" : "") + '">' + t[1] + "</button>";
        }).join("") + "</div>" + sub + suggestHtml(ctx) + barHtml() + myButtons() +
          '<div class="libsplit"><div><div class="liblist">' + listHtml(res) + '</div><div class="libpage"><button class="libbtn" data-libact="page" data-id="-1">Prev</button><span>' +
          (S.page + 1) + " / " + pages + " · " + res.total + '</span><button class="libbtn" data-libact="page" data-id="1">Next</button></div></div><div class="libdetail">' +
          detail(JarvisLib.get(S.selected)) + "</div></div></div>";
      }).catch(function () { root.innerHTML = '<p class="libgap">Library not loaded</p>'; });
    });
  }

  var hostEl = null;
  var hostCtx = null;
  function mount(el, ctx) { hostEl = el; hostCtx = ctx || null; draw(el, hostCtx); }
  function redraw() { if (hostEl) draw(hostEl, hostCtx); }

  function sheet(title, body) {
    closeSheet();
    var m = document.createElement("div");
    m.id = "libmodal";
    m.innerHTML = '<div class="libsheet"><div class="libactions"><b>' + esc(title) + '</b><span style="flex:1"></span><button class="libbtn" data-libact="close">Close</button></div>' + body + "</div>";
    document.body.appendChild(m);
    return m;
  }
  function closeSheet() { var m = document.getElementById("libmodal"); if (m) m.remove(); pickCb = null; pickCat = null; }

  function openPick(category, ctx, onPick) {
    pickCb = onPick;
    pickCat = category;
    var tab = category === "duct_segment_round" || category === "duct_segment_rect" || category === "duct_fitting" ? "duct" : category;
    S.tab = tab || S.tab;
    if (S.tab === "duct") S.duct = category;
    S.page = 0;
    if (ctx && ctx.flow_m3h) S.flow = String(Math.round(ctx.flow_m3h));
    if (ctx && ctx.duct_mm) { S.sizeMin = ""; S.sizeMax = String(Math.round(ctx.duct_mm)); }
    var m = sheet("Select a product", '<div id="libpick"></div>');
    mount(m.querySelector("#libpick"), ctx || {});
  }

  function currentTargets(cat) {
    if (typeof Fd !== "function") return null;
    var fd = Fd();
    if (cat === "air_terminal" && fd.term && fd.term.length) return { kind: "terminal", ids: fd.term.slice() };
    if (cat === "vav_controller" && fd.term && fd.term.length) return { kind: "vav", ids: fd.term.filter(function (id) { var n = Q().nodes[id]; return n && n.sys === "SUP"; }) };
    if (cat === "air_handling_unit" && fd.ahu && fd.ahu.length) return { kind: "ahu", ids: fd.ahu.slice() };
    if (cat === "duct_silencer" && fd.ahu && fd.ahu.length) return { kind: "silencer", ids: fd.ahu.slice() };
    if (cat === "fire_damper" && typeof ve !== "undefined" && ve && ve.type === "damper") return { kind: "damper", ids: [ve.id] };
    return null;
  }

  function assignAll(kind, ids, productId) {
    if (!ids || !ids.length) return;
    function run() {
      var prev = typeof si !== "undefined" ? si : 0;
      if (typeof si !== "undefined") si = 1;
      try { ids.forEach(function (id) { JarvisLib.assignProduct(kind, id, productId); }); }
      finally { if (typeof si !== "undefined") si = prev; }
    }
    if (typeof si !== "undefined" && si) { run(); return; }
    if (typeof Ne === "function") Ne(run);
    else run();
    try { if (typeof XM === "function") XM(); } catch (e) {}
    try { if (typeof gy === "function") gy(); } catch (e) {}
  }

  function labelOf(id, snap) {
    if (!id) return "– none";
    var c = JarvisLib.get(id);
    if (!c) return "Product missing: " + ((snap && snap.model) || id);
    return c.manufacturer + " " + c.model;
  }

  function propRow(kind, label, ids, key) {
    var vals = ids.map(function (id) {
      if (kind === "damper") {
        var meta = (z().damperMeta || {})[id] || {};
        return { id: meta.productId || "", snap: meta.productSnap };
      }
      if (kind === "ahu" || kind === "silencer") {
        var a = (z().ahus || []).filter(function (x) { return x.id === id; })[0] || {};
        return kind === "silencer" ? { id: a.silencerProductId || "", snap: a.silencerProductSnap } : { id: a.productId || "", snap: a.productSnap };
      }
      var n = Q().nodes[id] || {};
      return key === "vav" ? { id: n.vavProductId || "", snap: n.vavProductSnap } : { id: n.productId || "", snap: n.productSnap };
    });
    var mixed = vals.some(function (v) { return v.id !== vals[0].id; });
    var text = mixed ? "—" : labelOf(vals[0].id, vals[0].snap);
    return '<div class="libfacts" data-librow="' + kind + '"><span>' + esc(label) + '</span><b>' + esc(text) + '</b></div><div class="libactions" data-librow="' + kind + '"><button class="libbtn" data-libact="propick" data-kind="' + kind + '" data-ids="' + esc(ids.join(",")) + '">Select…</button><button class="libbtn" data-libact="proclear" data-kind="' + kind + '" data-ids="' + esc(ids.join(",")) + '">Clear</button></div>';
  }

  function paintProps() {
    var host = document.getElementById("props");
    if (!host || host.querySelector("[data-librow]")) return;
    if (typeof Fd !== "function" || typeof z !== "function") return;
    var fd = Fd();
    var html = "";
    if (fd.term && fd.term.length && host.style.display !== "none") {
      html += propRow("terminal", "Product", fd.term, "product");
      var sup = fd.term.filter(function (id) { var n = Q().nodes[id]; return n && n.sys === "SUP"; });
      if (sup.length) html += propRow("vav", "VAV", sup, "vav");
    }
    if (fd.ahu && fd.ahu.length) {
      html += propRow("ahu", "Product", fd.ahu, "product");
      html += propRow("silencer", "Silencer", fd.ahu, "silencer");
    }
    if (html) host.insertAdjacentHTML("beforeend", html);
  }

  function paintDamper(t) {
    if (!t || t.querySelector("[data-librow]") || typeof ve === "undefined" || !ve || ve.type !== "damper") return;
    t.insertAdjacentHTML("beforeend", propRow("damper", "Product", [ve.id], "product"));
  }

  /* ----- add / edit form ----- */
  var IFC = {
    air_terminal: ["IfcAirTerminal", "DIFFUSER"],
    fire_damper: ["IfcDamper", "FIREDAMPER"],
    air_handling_unit: ["IfcUnitaryEquipment", "AIRHANDLER"],
    vav_controller: ["IfcAirTerminalBox", "VARIABLEFLOWPRESSUREINDEPENDANT"],
    duct_silencer: ["IfcDuctSilencer", "ROUND"]
  };
  function blankEntry(cat) {
    var ifc = IFC[cat] || ["IfcAirTerminal", "DIFFUSER"];
    return {
      category: cat, ifc_entity: ifc[0], ifc_predefined_type: ifc[1],
      manufacturer: "", series: "", model: "", nominal_size: null,
      dimensions: { length_mm: null, width_mm: null, height_mm: null, diameter_mm: null },
      weight_kg: null,
      airflow: { min_m3h: null, max_m3h: null, nominal_m3h: null },
      pressure_drop: null, sound: null, connections: [], sources: []
    };
  }
  function numInput(v) { return v == null ? "" : v; }
  function readNum(el) { if (!el || el.value === "") return null; var n = +String(el.value).replace(",", "."); return isFinite(n) ? n : null; }

  function formHtml(entry) {
    entry = entry || blankEntry("air_terminal");
    var cat = entry.category;
    var d = entry.dimensions || {};
    var a = entry.airflow || {};
    var src = (entry.sources && entry.sources[0]) || { url: "", title: "", edition: "", accessed: new Date().toISOString().slice(0, 10) };
    var pts = (entry.pressure_drop && entry.pressure_drop.points) || [];
    var snd = (entry.sound && entry.sound.points) || [];
    function ptRows(list, kind) {
      var rows = list.length ? list : [{}];
      return rows.map(function (p) {
        return "<tr><td><input data-pt=\"" + kind + "\" data-k=\"flow\" value=\"" + numInput(p.flow_m3h) + "\"></td><td><input data-pt=\"" + kind + "\" data-k=\"val\" value=\"" + numInput(kind === "dp" ? p.dp_pa : p.lwa_db) + "\"></td><td><input data-pt=\"" + kind + "\" data-k=\"cond\" value=\"" + esc(p.condition || "") + "\"></td></tr>";
      }).join("");
    }
    var extra = "";
    if (cat === "fire_damper") {
      var fd = entry.fire_damper || {};
      extra = '<label>Fire class <input data-f="class" value="' + esc(fd.classification || "") + '"></label><label>DoP <input data-f="dop" value="' + esc(fd.dop_reference || "") + '"></label><label>Release °C <input data-f="rel" value="' + esc(Array.isArray(fd.release_temperature_c) ? fd.release_temperature_c.join(",") : (fd.release_temperature_c || "")) + '"></label>';
    } else if (cat === "air_handling_unit") {
      var h = entry.air_handling_unit || {};
      var sup = h.supply_airflow_m3h || [];
      extra = '<label>Supply min <input data-f="smin" value="' + numInput(sup[0]) + '"></label><label>Supply max <input data-f="smax" value="' + numInput(sup[1]) + '"></label><label>External pressure Pa <input data-f="ep" value="' + numInput(h.external_pressure_pa) + '"></label><label>SFP <input data-f="sfp" value="' + numInput(h.sfp_kw_per_m3s) + '"></label><label>Heat recovery <select data-f="hr"><option value="">not set</option>' + ["rotary", "plate_crossflow", "plate_counterflow", "run_around_coil", "heat_pump", "none", "configurable"].map(function (x) { return '<option' + (h.heat_recovery_type === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>";
    } else if (cat === "duct_silencer") {
      var sil = entry.duct_silencer || {};
      var il = (entry.sound && entry.sound.insertion_loss_db) || {};
      extra = '<label>Lining mm <input data-f="lin" value="' + numInput(sil.lining_thickness_mm) + '"></label><label>Type <select data-f="stype">' + ["round", "rectangular_splitter", "flexible"].map(function (x) { return '<option' + ((sil.silencer_type || "round") === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>" +
        "<p>Insertion loss dB</p>" + ["63", "125", "250", "500", "1000", "2000", "4000", "8000"].map(function (b) { return '<label>' + b + ' Hz <input data-oct="' + b + '" value="' + numInput(il[b]) + '"></label>'; }).join("");
    } else if (cat === "vav_controller") {
      var v = entry.vav_controller || {};
      var rg = v.nominal_flow_range_m3h || [];
      extra = '<label>VAV min <input data-f="vmin" value="' + numInput(rg[0]) + '"></label><label>VAV max <input data-f="vmax" value="' + numInput(rg[1]) + '"></label>';
    } else {
      var at = entry.air_terminal || {};
      extra = '<label>Terminal type <select data-f="tt">' + ["swirl_diffuser", "ceiling_diffuser", "linear_slot_diffuser", "grille", "valve", "nozzle"].map(function (x) { return '<option' + ((at.terminal_type || "ceiling_diffuser") === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + '</select></label><label>Face <select data-f="face">' + ["square", "round", "rectangular"].map(function (x) { return '<option' + ((at.face_shape || "round") === x ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>";
    }
    return '<form class="libform" id="libform"><label>Type <select data-f="cat">' + Object.keys(IFC).map(function (k) { return '<option value="' + k + '"' + (k === cat ? " selected" : "") + ">" + k + "</option>"; }).join("") + '</select></label>' +
      '<label>Manufacturer <input data-f="man" required value="' + esc(entry.manufacturer || "") + '"></label>' +
      '<label>Series <input data-f="series" required value="' + esc(entry.series || "") + '"></label>' +
      '<label>Model <input data-f="model" required value="' + esc(entry.model || "") + '"></label>' +
      '<label>Nominal size <input data-f="nom" value="' + esc(entry.nominal_size || "") + '"></label>' +
      '<label>Source URL <input data-f="url" required placeholder="https://…" value="' + esc(src.url && /^https?:/i.test(src.url) ? src.url : "") + '"></label>' +
      '<label>Document title <input data-f="title" required value="' + esc(src.title || "") + '"></label>' +
      '<label>Edition / date <input data-f="ed" value="' + esc(src.edition || "") + '"></label>' +
      '<label>Length mm <input data-f="L" value="' + numInput(d.length_mm) + '"></label>' +
      '<label>Width mm <input data-f="W" value="' + numInput(d.width_mm) + '"></label>' +
      '<label>Height mm <input data-f="H" value="' + numInput(d.height_mm) + '"></label>' +
      '<label>Diameter mm <input data-f="D" value="' + numInput(d.diameter_mm) + '"></label>' +
      '<label>Weight kg <input data-f="kg" value="' + numInput(entry.weight_kg) + '"></label>' +
      '<label>Flow min <input data-f="qmin" value="' + numInput(a.min_m3h) + '"></label>' +
      '<label>Flow max <input data-f="qmax" value="' + numInput(a.max_m3h) + '"></label>' +
      extra +
      '<p>Δp points (flow m³/h, Δp Pa, condition)</p><table class="libpts"><tr><th>Flow</th><th>Δp</th><th>Condition</th></tr>' + ptRows(pts, "dp") + '</table><button type="button" class="libbtn" data-libact="addpt" data-id="dp">Add Δp row</button>' +
      '<p>Sound points (flow, LwA dB)</p><table class="libpts"><tr><th>Flow</th><th>LwA</th><th>Condition</th></tr>' + ptRows(snd, "snd") + '</table><button type="button" class="libbtn" data-libact="addpt" data-id="snd">Add sound row</button>' +
      '<p class="liberr" id="libformerr"></p><div class="libactions"><button type="button" class="libbtn" data-libact="saveform" data-id="' + esc(entry.id || "") + '">Save</button></div></form>';
  }

  function pointsFrom(root, kind) {
    var rows = [];
    var trs = root.querySelectorAll('input[data-pt="' + kind + '"][data-k="flow"]');
    trs.forEach(function (flowEl) {
      var tr = flowEl.closest("tr");
      var flow = readNum(flowEl);
      var val = readNum(tr.querySelector('[data-k="val"]'));
      var cond = tr.querySelector('[data-k="cond"]').value.trim();
      if (flow == null) return;
      var p = { flow_m3h: flow };
      if (kind === "dp" && val != null) p.dp_pa = val;
      if (kind === "snd" && val != null) p.lwa_db = val;
      if (cond) p.condition = cond;
      rows.push(p);
    });
    return rows;
  }

  function entryFromForm(root, existingId) {
    var g = function (k) { return root.querySelector('[data-f="' + k + '"]'); };
    var cat = g("cat").value;
    var ifc = IFC[cat];
    var src = { title: (g("title").value.trim() || g("man").value.trim() || "User product"), url: g("url").value.trim(), edition: g("ed").value.trim() || null, accessed: new Date().toISOString().slice(0, 10), official: false };
    var entry = {
      id: existingId || JarvisLib.nextUserId("user-" + JarvisLib.slug(g("man").value + "-" + g("series").value) + "-1"),
      category: cat,
      ifc_entity: ifc[0],
      ifc_predefined_type: cat === "duct_silencer" ? ((g("stype") && g("stype").value === "rectangular_splitter") ? "RECTANGULAR" : (g("stype") && g("stype").value === "flexible" ? "FLEXIBLE" : "ROUND")) : ifc[1],
      manufacturer: g("man").value.trim(),
      series: g("series").value.trim(),
      model: g("model").value.trim(),
      nominal_size: g("nom").value.trim() || null,
      dimensions: { length_mm: readNum(g("L")), width_mm: readNum(g("W")), height_mm: readNum(g("H")), diameter_mm: readNum(g("D")) },
      weight_kg: readNum(g("kg")),
      airflow: { min_m3h: readNum(g("qmin")), max_m3h: readNum(g("qmax")), nominal_m3h: null },
      connections: [],
      sources: [src]
    };
    var dp = pointsFrom(root, "dp");
    entry.pressure_drop = dp.length ? { points: dp } : null;
    var snd = pointsFrom(root, "snd");
    var oct = {};
    var anyOct = false;
    root.querySelectorAll("[data-oct]").forEach(function (el) { var n = readNum(el); oct[el.dataset.oct] = n; if (n != null) anyOct = true; });
    if (snd.length || anyOct) entry.sound = {};
    if (snd.length) entry.sound.points = snd;
    if (anyOct) entry.sound.insertion_loss_db = oct;
    if (!entry.sound) entry.sound = null;
    var dia = entry.dimensions.diameter_mm;
    if (dia != null) entry.connections.push({ role: cat === "air_terminal" ? "supply" : "duct_side_a", shape: "round", nominal_size_mm: dia, diameter_mm: dia });
    else if (entry.dimensions.width_mm != null) entry.connections.push({ role: "supply", shape: "rectangular", width_mm: entry.dimensions.width_mm, height_mm: entry.dimensions.height_mm });
    if (cat === "air_terminal") entry.air_terminal = { terminal_type: g("tt").value, face_shape: g("face").value };
    if (cat === "fire_damper") {
      var rel = g("rel").value.trim();
      entry.fire_damper = { classification: g("class").value.trim() || null, dop_reference: g("dop").value.trim() || null, release_temperature_c: rel ? rel.split(",").map(function (x) { return +x; }).filter(function (n) { return isFinite(n); }) : [] };
    }
    if (cat === "air_handling_unit") {
      var smin = readNum(g("smin")), smax = readNum(g("smax"));
      entry.air_handling_unit = {
        external_pressure_pa: readNum(g("ep")),
        sfp_kw_per_m3s: readNum(g("sfp")),
        heat_recovery_type: g("hr").value || null
      };
      if (smin != null && smax != null) entry.air_handling_unit.supply_airflow_m3h = [smin, smax];
    }
    if (cat === "duct_silencer") entry.duct_silencer = { silencer_type: g("stype").value, lining_thickness_mm: readNum(g("lin")) };
    if (cat === "vav_controller") var vmin = readNum(g("vmin")), vmax = readNum(g("vmax"));
      entry.vav_controller = {};
      if (vmin != null && vmax != null) entry.vav_controller.nominal_flow_range_m3h = [vmin, vmax];
    return entry;
  }

  function openForm(entry) {
    sheet(entry && entry.id ? "Edit product" : "Add product", formHtml(entry));
  }

  /* ----- CSV / JSON import ----- */
  var W = null;
  var GUESS = [
    [/nennweite|\bdn\b|ø|diameter|nominal size/i, "nominal_mm"],
    [/volumenstrom|airflow|volume flow|luftmenge|flow/i, "flow_m3h"],
    [/gewicht|weight|masse/i, "weight_kg"],
    [/schall|lwa|sound power|db\(a\)/i, "lwa_db"],
    [/druckverlust|pressure|\bdp\b|delta/i, "dp_pa"],
    [/länge|\blaenge\b|\blength\b/i, "length_mm"],
    [/breite|width/i, "width_mm"],
    [/höhe|hoehe|height/i, "height_mm"],
    [/modell|model|bezeichnung|order code/i, "model"],
    [/serie|series/i, "series"],
    [/hersteller|manufacturer/i, "manufacturer"]
  ];
  var FIELDS = ["", "model", "series", "manufacturer", "nominal_mm", "length_mm", "width_mm", "height_mm", "flow_m3h", "dp_pa", "lwa_db", "weight_kg"];
  function guessField(h) {
    for (var i = 0; i < GUESS.length; i++) if (GUESS[i][0].test(h)) return GUESS[i][1];
    return "";
  }
  function detectDelim(line) {
    var sc = (line.match(/;/g) || []).length, cc = (line.match(/,/g) || []).length, tc = (line.match(/\t/g) || []).length;
    if (tc >= sc && tc >= cc && tc) return "\t";
    if (sc >= cc && sc) return ";";
    return ",";
  }
  function parseCsv(text) {
    text = String(text || "").replace(/^\uFEFF/, "");
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (!lines.length) return { headers: [], rows: [] };
    var d = detectDelim(lines[0]);
    function split(line) {
      var out = [], cur = "", q = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (q) {
          if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
          else if (ch === '"') q = false;
          else cur += ch;
        } else if (ch === '"') q = true;
        else if (ch === d) { out.push(cur.trim()); cur = ""; }
        else cur += ch;
      }
      out.push(cur.trim());
      return out;
    }
    return { headers: split(lines[0]), rows: lines.slice(1).map(split) };
  }
  function convert(raw, unit) {
    if (raw == null || raw === "") return null;
    var s = String(raw).trim();
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else if (s.indexOf(",") >= 0 && s.indexOf(".") < 0) s = s.replace(",", ".");
    var n = +s;
    if (!isFinite(n)) return null;
    if (unit === "cm") n *= 10;
    if (unit === "m") n *= 1000;
    if (unit === "l/s") n *= 3.6;
    if (unit === "g") n /= 1000;
    if (unit === "kPa") n *= 1000;
    return n;
  }
  function unitsFor(field) {
    if (/_mm$|nominal/.test(field)) return ["mm", "cm", "m"];
    if (field === "flow_m3h") return ["m³/h", "l/s"];
    if (field === "weight_kg") return ["kg", "g"];
    if (field === "dp_pa") return ["Pa", "kPa"];
    return [];
  }

  function wizardFile(text, name) {
    var trimmed = text.trim();
    if (trimmed.charAt(0) === "{" || trimmed.charAt(0) === "[") {
      try {
        var data = JSON.parse(trimmed);
        var comps = Array.isArray(data) ? data : data.components;
        if (Array.isArray(comps)) { previewJson(comps); return; }
      } catch (e) {}
    }
    var csv = parseCsv(text);
    var preset = {};
    W = { step: 2, name: name, headers: csv.headers, rows: csv.rows, map: csv.headers.map(guessField), units: csv.headers.map(function () { return ""; }), type: "air_terminal", manufacturer: "", series: "", source: name || "Imported datasheet", edition: "" };
    sheet("Import datasheet", wizardHtml());
  }
  function wizardHtml() {
    if (!W) return "";
    if (W.step === 2) {
      return '<form class="libform" id="libwiz"><label>Type <select data-w="type">' + Object.keys(IFC).map(function (k) { return '<option' + (W.type === k ? " selected" : "") + " value=\"" + k + "\">" + k + "</option>"; }).join("") + '</select></label><label>Manufacturer <input data-w="man" value="' + esc(W.manufacturer) + '"></label><label>Series <input data-w="series" value="' + esc(W.series) + '"></label><label>Source URL <input data-w="source" placeholder="https://…" value="' + esc(W.source) + '"></label><label>Edition <input data-w="edition" value="' + esc(W.edition) + '"></label><div class="libactions"><button type="button" class="libbtn" data-libact="wiz3">Map columns</button></div></form>';
    }
    if (W.step === 3) {
      var head = W.headers.map(function (h, i) {
        var units = unitsFor(W.map[i] || "");
        return "<tr><td>" + esc(h) + "</td><td><select data-map=\"" + i + "\">" + FIELDS.map(function (f) { return '<option value="' + f + '"' + (W.map[i] === f ? " selected" : "") + ">" + (f || "— skip") + "</option>"; }).join("") + "</select></td><td>" + (units.length ? '<select data-unit="' + i + '">' + units.map(function (u) { return "<option" + ((W.units[i] || units[0]) === u ? " selected" : "") + ">" + u + "</option>"; }).join("") + "</select>" : "") + "</td></tr>";
      }).join("");
      return "<table class=\"libpts\"><tr><th>Column</th><th>Field</th><th>Unit</th></tr>" + head + '</table><div class="libactions"><button class="libbtn" data-libact="wiz4">Preview</button></div>';
    }
    return "";
  }
  function readWiz2() {
    var root = document.getElementById("libwiz");
    if (!root) return;
    W.type = root.querySelector('[data-w="type"]').value;
    W.manufacturer = root.querySelector('[data-w="man"]').value.trim();
    W.series = root.querySelector('[data-w="series"]').value.trim();
    W.source = root.querySelector('[data-w="source"]').value.trim();
    W.edition = root.querySelector('[data-w="edition"]').value.trim();
  }
  function rowsToEntries() {
    var out = [], errors = [];
    var taken = {};
    function alloc(base) {
      var id = JarvisLib.nextUserId(base);
      var n = 1, root = id.replace(/-\d+$/, "");
      while (taken[id]) { n++; id = root + "-" + n; }
      taken[id] = 1;
      return id;
    }
    W.rows.forEach(function (row, ri) {
      var obj = { model: "", series: W.series, manufacturer: W.manufacturer };
      var nums = {};
      W.headers.forEach(function (h, i) {
        var f = W.map[i];
        if (!f) return;
        var cell = row[i] == null ? "" : row[i];
        if (f === "model" || f === "series" || f === "manufacturer") obj[f] = cell || obj[f];
        else nums[f] = convert(cell, W.units[i] || unitsFor(f)[0]);
      });
      var err = [];
      if (!obj.manufacturer) err.push("manufacturer");
      if (!obj.series) err.push("series");
      if (!obj.model) err.push("model");
      if (!/^https?:\/\//i.test(W.source || "")) err.push("source URL");
      if (err.length) { errors.push({ row: ri + 2, msg: "Missing " + err.join(", ") }); return; }
      var ifc = IFC[W.type];
      var entry = {
        id: alloc("user-" + JarvisLib.slug(obj.manufacturer + "-" + obj.model) + "-1"),
        category: W.type, ifc_entity: ifc[0], ifc_predefined_type: ifc[1],
        manufacturer: obj.manufacturer, series: obj.series, model: obj.model,
        nominal_size: nums.nominal_mm != null ? String(nums.nominal_mm) : null,
        dimensions: { length_mm: nums.length_mm != null ? nums.length_mm : null, width_mm: nums.width_mm != null ? nums.width_mm : null, height_mm: nums.height_mm != null ? nums.height_mm : null, diameter_mm: nums.nominal_mm != null ? nums.nominal_mm : null },
        weight_kg: nums.weight_kg != null ? nums.weight_kg : null,
        airflow: { min_m3h: null, max_m3h: nums.flow_m3h != null ? nums.flow_m3h : null, nominal_m3h: nums.flow_m3h != null ? nums.flow_m3h : null },
        pressure_drop: nums.dp_pa != null && nums.flow_m3h != null ? { points: [{ flow_m3h: nums.flow_m3h, dp_pa: nums.dp_pa }] } : null,
        sound: nums.lwa_db != null && nums.flow_m3h != null ? { points: [{ flow_m3h: nums.flow_m3h, lwa_db: nums.lwa_db }] } : null,
        connections: nums.nominal_mm != null ? [{ role: "duct_side_a", shape: "round", nominal_size_mm: nums.nominal_mm, diameter_mm: nums.nominal_mm }] : [],
        sources: [{ title: (W.source || "Imported datasheet").slice(0, 180), url: W.source, edition: W.edition || null, accessed: new Date().toISOString().slice(0, 10), official: false }]
      };
      if (W.type === "air_terminal") entry.air_terminal = { terminal_type: "ceiling_diffuser" };
      if (W.type === "fire_damper") entry.fire_damper = {};
      if (W.type === "air_handling_unit") entry.air_handling_unit = { supply_airflow_m3h: [null, nums.flow_m3h != null ? nums.flow_m3h : null] };
      if (W.type === "duct_silencer") entry.duct_silencer = { silencer_type: "round" };
      if (W.type === "vav_controller") entry.vav_controller = {};
      var v = JarvisLib.validate(entry);
      if (v.length) errors.push({ row: ri + 2, msg: v.slice(0, 3).join("; ") });
      else out.push(entry);
    });
    return { ok: out, errors: errors };
  }
  function previewBuilt(pack) {
    W.preview = pack;
    var rows = pack.errors.slice(0, 12).map(function (e) { return "<li class=\"liberr\">Row " + e.row + ": " + esc(e.msg) + "</li>"; }).join("");
    sheet("Import preview", "<p>" + pack.ok.length + " valid · " + pack.errors.length + " skipped</p>" + (rows ? "<ul>" + rows + "</ul>" : "") + '<div class="libactions"><button class="libbtn" data-libact="wizdo">Import valid rows</button></div>');
  }
  function previewJson(comps) {
    var ok = [], errors = [];
    comps.forEach(function (c, i) {
      var e = JarvisLib.validate(c);
      if (e.length) errors.push({ row: i + 1, msg: e.slice(0, 3).join("; ") });
      else ok.push(c);
    });
    W = { preview: { ok: ok, errors: errors }, json: true };
    previewBuilt(W.preview);
  }

  function exportLib() {
    var recs = JarvisLib.users();
    var blob = { components: recs.map(function (r) { return r.entry; }), meta: { exported: new Date().toISOString(), records: recs.map(function (r) { return { id: r.id, meta: r.meta }; }) } };
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(blob, null, 2)], { type: "application/json" }));
    a.download = "jarvis-user-library.json";
    a.click();
  }

  function importLibFile(text) {
    var data = JSON.parse(text);
    var comps = data.components || [];
    var metaBy = {};
    ((data.meta && data.meta.records) || []).forEach(function (r) { if (r && r.id) metaBy[r.id] = r.meta; });
    var conflicts = [];
    var fresh = [];
    comps.forEach(function (c) {
      if (!c || !c.id) return;
      var err = JarvisLib.validate(c);
      if (err.length) { conflicts.push(c.id + " invalid"); return; }
      var cur = JarvisLib.get(c.id);
      if (cur) conflicts.push(c.id);
      else fresh.push(c);
    });
    W = { lib: { comps: comps, metaBy: metaBy, fresh: fresh, conflicts: conflicts }, mode: "skip" };
    sheet("Import library file", "<p>" + fresh.length + " new. Conflicts: " + (conflicts.length ? esc(conflicts.slice(0, 8).join(", ")) : "none") + "</p>" +
      '<div class="libactions"><button class="libbtn" data-libact="libmode" data-id="skip">Skip conflicts</button><button class="libbtn" data-libact="libmode" data-id="replace">Replace</button><button class="libbtn" data-libact="libmode" data-id="both">Keep both</button></div>');
  }
  function runLibImport(mode) {
    var pack = W.lib;
    var jobs = [];
    pack.comps.forEach(function (c) {
      if (JarvisLib.validate(c).length) return;
      var cur = JarvisLib.get(c.id);
      var meta = Object.assign({ origin: "manufacturer-import", created: new Date().toISOString() }, pack.metaBy[c.id] || {});
      meta.origin = meta.origin || "manufacturer-import";
      if (!cur) { jobs.push(JarvisLib.saveUser(c, meta)); return; }
      if (JarvisLib.origin(c.id) === "builtin") return;
      if (mode === "skip") return;
      if (mode === "replace") { jobs.push(JarvisLib.saveUser(c, meta)); return; }
      var copy = JSON.parse(JSON.stringify(c));
      copy.id = JarvisLib.nextUserId(c.id + "-2");
      jobs.push(JarvisLib.saveUser(copy, meta));
    });
    Promise.all(jobs).then(function () { toast("Library file imported"); closeSheet(); redraw(); }).catch(function (e) { toast(e.message || "Import failed"); });
  }

  function onAct(btn) {
    var act = btn.dataset.libact;
    var id = btn.dataset.id;
    if (act === "tab") { S.tab = id; S.page = 0; S.selected = null; redraw(); return; }
    if (act === "duct") { S.duct = id; S.page = 0; S.selected = null; redraw(); return; }
    if (act === "page") { S.page = Math.max(0, S.page + (+id)); redraw(); return; }
    if (act === "open") { S.selected = id; redraw(); return; }
    if (act === "close") { closeSheet(); return; }
    if (act === "use") {
      var comp = JarvisLib.get(id);
      if (!comp) return;
      if (pickCb) { var cb = pickCb; closeSheet(); cb(comp); return; }
      var tgt = currentTargets(comp.category);
      if (!tgt || !tgt.ids.length) { toast("Select a terminal, fire damper or AHU first"); return; }
      assignAll(tgt.kind, tgt.ids, comp.id);
      toast("Assigned " + comp.manufacturer + " " + comp.model);
      return;
    }
    if (act === "dup") {
      var src = JarvisLib.get(id);
      if (!src) return;
      var copy = JSON.parse(JSON.stringify(src));
      delete copy._origin; delete copy._meta; delete copy._file;
      copy.id = JarvisLib.nextUserId("user-" + JarvisLib.slug(src.manufacturer + "-" + src.series) + "-1");
      JarvisLib.saveUser(copy, { origin: "user", created: new Date().toISOString() }).then(function () { toast("Copied to my library"); S.userOnly = true; S.selected = copy.id; redraw(); }).catch(function (e) { toast(e.message); });
      return;
    }
    if (act === "edit") { openForm(JSON.parse(JSON.stringify(JarvisLib.get(id)))); return; }
    if (act === "del") {
      var used = false;
      try {
        var blob = JarvisLib.projectBundle();
        used = (blob.userEntries || []).some(function (r) { return r.id === id; });
      } catch (e) {}
      if (used && !confirm("This product is used in the project. Delete it? The model will show Product missing.")) return;
      if (!used && !confirm("Delete this product from my library?")) return;
      JarvisLib.deleteUser(id).then(function () { toast("Deleted"); if (S.selected === id) S.selected = null; redraw(); });
      return;
    }
    if (act === "add") { openForm(blankEntry(S.tab === "duct" ? "air_terminal" : S.tab)); return; }
    if (act === "addpt") {
      var table = btn.previousElementSibling;
      if (!table || !table.querySelector) table = btn.parentNode.querySelectorAll("table.libpts")[id === "snd" ? 1 : 0];
      var tb = document.getElementById("libform");
      var tables = tb.querySelectorAll("table.libpts");
      var t = tables[id === "snd" ? 1 : 0];
      t.insertAdjacentHTML("beforeend", '<tr><td><input data-pt="' + (id === "snd" ? "snd" : "dp") + '" data-k="flow"></td><td><input data-pt="' + (id === "snd" ? "snd" : "dp") + '" data-k="val"></td><td><input data-pt="' + (id === "snd" ? "snd" : "dp") + '" data-k="cond"></td></tr>');
      return;
    }
    if (act === "saveform") {
      var form = document.getElementById("libform");
      var entry = entryFromForm(form, id || "");
      var errs = JarvisLib.validate(entry);
      var box = document.getElementById("libformerr");
      if (errs.length) { box.textContent = errs.slice(0, 8).join(" · "); return; }
      var meta = { origin: "user" };
      var prevMeta = id ? JarvisLib.meta(id) : null;
      if (prevMeta) meta = Object.assign({}, prevMeta, { origin: prevMeta.origin || "user" });
      JarvisLib.saveUser(entry, meta).then(function () { toast("Saved " + entry.model); closeSheet(); S.selected = entry.id; S.userOnly = false; redraw(); }).catch(function (e) { box.textContent = e.message; });
      return;
    }
    if (act === "import") {
      var inp = document.createElement("input");
      inp.type = "file"; inp.accept = ".csv,.json,text/csv,application/json";
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        f.text().then(function (t) { wizardFile(t, f.name); });
      };
      inp.click();
      return;
    }
    if (act === "wiz3") { readWiz2(); W.step = 3; sheet("Map columns", wizardHtml()); return; }
    if (act === "wiz4") {
      document.querySelectorAll("[data-map]").forEach(function (el) { W.map[+el.dataset.map] = el.value; });
      document.querySelectorAll("[data-unit]").forEach(function (el) { W.units[+el.dataset.unit] = el.value; });
      if (W.manufacturer) JarvisLib.saveMappingPreset(W.manufacturer, { map: W.map, units: W.units, headers: W.headers });
      previewBuilt(rowsToEntries());
      return;
    }
    if (act === "wizdo") {
      var pack = W && W.preview;
      if (!pack) return;
      var origin = W.json ? "user" : "manufacturer-import";
      Promise.all(pack.ok.map(function (c) {
        if (JarvisLib.get(c.id) && JarvisLib.origin(c.id) !== "builtin") c.id = JarvisLib.nextUserId(c.id + "-2");
        return JarvisLib.saveUser(c, { origin: origin, created: new Date().toISOString(), mapping: W.json ? null : { headers: W.headers, map: W.map } });
      })).then(function () { toast("Imported " + pack.ok.length); closeSheet(); redraw(); }).catch(function (e) { toast(e.message); });
      return;
    }
    if (act === "export") { exportLib(); return; }
    if (act === "importlib") {
      var inp2 = document.createElement("input");
      inp2.type = "file"; inp2.accept = ".json,application/json";
      inp2.onchange = function () {
        var f = inp2.files && inp2.files[0]; if (!f) return;
        f.text().then(importLibFile).catch(function () { toast("Could not read that file"); });
      };
      inp2.click();
      return;
    }
    if (act === "libmode") { runLibImport(id); return; }
    if (act === "propick") {
      var kind = btn.dataset.kind;
      var ids = (btn.dataset.ids || "").split(",").filter(Boolean);
      var cat = { terminal: "air_terminal", vav: "vav_controller", damper: "fire_damper", ahu: "air_handling_unit", silencer: "duct_silencer" }[kind];
      var ctx = JarvisLib.ctxFor(kind, ids[0]);
      openPick(cat, ctx, function (prod) { assignAll(kind, ids, prod.id); toast(prod.manufacturer + " " + prod.model); });
      return;
    }
    if (act === "proclear") {
      assignAll(btn.dataset.kind, (btn.dataset.ids || "").split(",").filter(Boolean), "");
      return;
    }
  }

  document.addEventListener("click", function (ev) {
    var pane = ev.target.closest && ev.target.closest("[data-libpane]");
    if (pane) {
      ev.preventDefault(); ev.stopPropagation();
      window.__libPane = pane.dataset.libpane;
      try { document.body.classList.toggle("libcomp", window.__libPane === "components"); } catch (e) {}
      if (typeof kn === "function") kn();
      return;
    }
    var b = ev.target.closest && ev.target.closest("[data-libact]");
    if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    try { onAct(b); } catch (e) { console.warn(e); toast("Library action failed"); }
  }, true);

  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (!t) return;
    if (t.dataset && t.dataset.libf) {
      var k = t.dataset.libf;
      S[k] = t.type === "checkbox" ? t.checked : t.value;
      S.page = 0;
      redraw();
      return;
    }
    if (t.dataset && t.dataset.libact === "pin") {
      var recs = JarvisLib.users();
      var rec = recs.filter(function (r) { return r.id === t.dataset.id; })[0];
      if (!rec) return;
      rec.meta = rec.meta || {};
      rec.meta.storeInProject = t.checked;
      JarvisLib.saveUser(rec.entry, rec.meta);
    }
    if (t.dataset && t.dataset.f === "cat") {
      var form = document.getElementById("libform");
      if (!form) return;
      var fresh = blankEntry(t.value);
      var man = form.querySelector('[data-f="man"]');
      var series = form.querySelector('[data-f="series"]');
      var model = form.querySelector('[data-f="model"]');
      if (man) fresh.manufacturer = man.value;
      if (series) fresh.series = series.value;
      if (model) fresh.model = model.value;
      openForm(fresh);
    }
  }, true);

  document.addEventListener("keydown", function (ev) {
    if ((ev.key === "Escape" || ev.key === "Esc") && document.getElementById("libmodal")) {
      ev.preventDefault(); ev.stopPropagation();
      closeSheet();
    }
  }, true);

  function injectLibraryTab() {
    if (typeof Po === "undefined" || Po !== "lib") return;
    var head = document.querySelector("#rulebook .rbhead");
    if (head && !head.querySelector(".libswitch")) {
      var sw = document.createElement("span");
      sw.className = "libswitch";
      var mode = window.__libPane || "rules";
      sw.innerHTML = '<button type="button" data-libpane="rules" class="' + (mode !== "components" ? "on" : "") + '">Rules</button><button type="button" data-libpane="components" class="' + (mode === "components" ? "on" : "") + '">Components</button>';
      head.appendChild(sw);
    }
    document.body.classList.toggle("libcomp", window.__libPane === "components");
    if (window.__libPane === "components") {
      var body = document.querySelector("#rulebook .rbbody");
      if (body) { body.innerHTML = ""; mount(body, null); }
    }
  }

  function hook() {
    if (typeof kn === "function" && !kn._lib) {
      var orig = kn;
      kn = function () { var r = orig.apply(this, arguments); try { injectLibraryTab(); } catch (e) {} return r; };
      kn._lib = 1;
    }
    if (typeof XM === "function" && !XM._lib) {
      var ox = XM;
      XM = function () { var r = ox.apply(this, arguments); try { paintProps(); } catch (e) {} return r; };
      XM._lib = 1;
    }
    if (typeof eL === "function" && !eL._lib) {
      var oe = eL;
      eL = function (t) { var r = oe.apply(this, arguments); try { if (r) paintDamper(t); } catch (e) {} return r; };
      eL._lib = 1;
    }
  }

  window.JarvisLibUI = { mount: mount, openPick: openPick, redraw: redraw };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hook);
  else hook();
})();
