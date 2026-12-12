/* Manufacturer component library. Products live in public/library/*.json — nothing is hard-coded here. */
(function () {
  var manifest = null;
  var schema = null;
  var builtins = [];
  var users = [];
  var byId = Object.create(null);
  var originMap = Object.create(null);
  var metaMap = Object.create(null);
  var failed = false;
  var lazyLoaded = Object.create(null);
  var toastOnce = false;

  function toast(msg) {
    try { if (typeof me === "function") me(msg); else console.warn(msg); } catch (e) { console.warn(msg); }
  }

  function failLoad(err) {
    failed = true;
    if (!toastOnce) { toastOnce = true; toast("Library not loaded"); }
    console.warn("library", err);
  }

  function fetchJson(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.json();
    });
  }

  function componentsOf(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data;
    if (Array.isArray(data.components)) return data.components;
    return [];
  }

  function originOf(rec) {
    if (!rec) return "builtin";
    if (rec.id && originMap[rec.id]) return originMap[rec.id];
    return "builtin";
  }

  function rebuild() {
    byId = Object.create(null);
    originMap = Object.create(null);
    metaMap = Object.create(null);
    builtins.forEach(function (c) {
      if (c && c.id && !originMap[c.id]) { byId[c.id] = c; originMap[c.id] = "builtin"; }
    });
    users.forEach(function (rec) {
      if (!rec || !rec.entry || !rec.entry.id) return;
      if (originMap[rec.entry.id] === "builtin") return;
      byId[rec.entry.id] = rec.entry;
      originMap[rec.entry.id] = (rec.meta && rec.meta.origin) || "user";
      metaMap[rec.entry.id] = rec.meta || {};
    });
  }

  function allLoaded() {
    var out = [];
    for (var id in byId) out.push(byId[id]);
    return out;
  }

  function numOrNull(v) {
    if (v == null || v === "") return null;
    var n = +v;
    return isFinite(n) ? n : null;
  }

  function sizeMm(c) {
    if (!c) return null;
    var d = c.dimensions || {};
    if (numOrNull(d.diameter_mm) != null) return +d.diameter_mm;
    var cons = c.connections || [];
    for (var i = 0; i < cons.length; i++) {
      if (numOrNull(cons[i].nominal_size_mm) != null) return +cons[i].nominal_size_mm;
      if (numOrNull(cons[i].diameter_mm) != null) return +cons[i].diameter_mm;
    }
    var ns = String(c.nominal_size || "");
    var m = ns.match(/(?:DN|NW|Ø|ø)\s*(\d+(?:[.,]\d+)?)/i);
    if (m) return +m[1].replace(",", ".");
    if (c.category !== "air_handling_unit" && numOrNull(d.width_mm) != null) return +d.width_mm;
    return null;
  }

  function flowBox(c) {
    var a = (c && c.airflow) || {};
    var min = numOrNull(a.min_m3h), max = numOrNull(a.max_m3h), nom = numOrNull(a.nominal_m3h);
    var h = c && c.air_handling_unit;
    if (h && Array.isArray(h.supply_airflow_m3h) && h.supply_airflow_m3h.length === 2) {
      min = numOrNull(h.supply_airflow_m3h[0]);
      max = numOrNull(h.supply_airflow_m3h[1]);
    }
    var v = c && c.vav_controller;
    if (v && Array.isArray(v.nominal_flow_range_m3h) && v.nominal_flow_range_m3h.length === 2) {
      min = numOrNull(v.nominal_flow_range_m3h[0]);
      max = numOrNull(v.nominal_flow_range_m3h[1]);
    }
    return { min: min, max: max, nominal: nom };
  }

  function hasSound(c) {
    var s = c && c.sound;
    if (!s) return false;
    if (s.points && s.points.length) return true;
    var il = s.insertion_loss_db;
    if (il && typeof il === "object") {
      for (var k in il) if (numOrNull(il[k]) != null) return true;
    }
    return false;
  }

  function textBlob(c) {
    return [c.id, c.manufacturer, c.series, c.model, c.nominal_size, c.description, c.category].join(" ").toLowerCase();
  }

  function query(q) {
    q = q || {};
    var text = String(q.text || "").trim().toLowerCase();
    var flow = numOrNull(q.flow_m3h);
    var smin = numOrNull(q.sizeMin), smax = numOrNull(q.sizeMax);
    var rows = allLoaded().filter(function (c) {
      if (q.category && c.category !== q.category) return false;
      if (q.categories && q.categories.indexOf(c.category) < 0) return false;
      if (q.manufacturer && c.manufacturer !== q.manufacturer) return false;
      if (q.series && c.series !== q.series) return false;
      if (q.userOnly && originOf(c) === "builtin") return false;
      if (q.soundOnly && !hasSound(c)) return false;
      if (text && textBlob(c).indexOf(text) < 0) return false;
      if (flow != null) {
        var fb = flowBox(c);
        if (fb.min == null && fb.max == null && fb.nominal == null) return false;
        if (fb.min != null && flow < fb.min) return false;
        if (fb.max != null && flow > fb.max) return false;
        if (fb.min == null && fb.max == null && fb.nominal != null && Math.abs(flow - fb.nominal) / Math.max(fb.nominal, 1) > 0.25) return false;
      }
      if (smin != null || smax != null) {
        var sz = sizeMm(c);
        if (sz == null) return false;
        if (smin != null && sz < smin) return false;
        if (smax != null && sz > smax) return false;
      }
      return true;
    });
    var sort = q.sort || "name";
    rows.sort(function (a, b) {
      if (sort === "size") return (sizeMm(a) || 1e9) - (sizeMm(b) || 1e9);
      if (sort === "flow") return (flowBox(a).max || 1e9) - (flowBox(b).max || 1e9);
      if (sort === "dp") {
        var da = dpAt(a, flow == null ? (flowBox(a).nominal || flowBox(a).max) : flow);
        var db = dpAt(b, flow == null ? (flowBox(b).nominal || flowBox(b).max) : flow);
        return ((da && da.pa) || 1e9) - ((db && db.pa) || 1e9);
      }
      return String(a.manufacturer + " " + a.series + " " + a.model).localeCompare(String(b.manufacturer + " " + b.series + " " + b.model));
    });
    var total = rows.length;
    var off = q.offset > 0 ? q.offset : 0;
    if (q.limit != null) rows = rows.slice(off, off + q.limit);
    else if (off) rows = rows.slice(off);
    return { rows: rows, total: total };
  }

  function facets() {
    var cat = {}, man = {}, series = {}, size = {};
    allLoaded().forEach(function (c) {
      cat[c.category] = (cat[c.category] || 0) + 1;
      if (c.manufacturer) man[c.manufacturer] = (man[c.manufacturer] || 0) + 1;
      if (c.series) series[c.series] = (series[c.series] || 0) + 1;
      var sz = sizeMm(c);
      if (sz != null) size[sz] = (size[sz] || 0) + 1;
    });
    function keys(o) { return Object.keys(o).sort(); }
    return { category: cat, manufacturer: keys(man), series: keys(series), nominalSize: keys(size).map(Number).sort(function (a, b) { return a - b; }) };
  }

  function dpAt(comp, flow) {
    if (!comp || flow == null || !isFinite(+flow)) return null;
    var pd = comp.pressure_drop;
    var pts = pd && pd.points;
    if (!pts || !pts.length) return null;
    var rows = pts.filter(function (p) { return p && numOrNull(p.flow_m3h) != null && numOrNull(p.dp_pa) != null; });
    if (!rows.length) return null;
    rows.sort(function (a, b) { return a.flow_m3h - b.flow_m3h; });
    var q = +flow, outside = false;
    if (q <= rows[0].flow_m3h) {
      outside = q < rows[0].flow_m3h - 1e-6;
      return { pa: +rows[0].dp_pa, outside: outside, clamped: outside };
    }
    var last = rows[rows.length - 1];
    if (q >= last.flow_m3h) {
      outside = q > last.flow_m3h + 1e-6;
      return { pa: +last.dp_pa, outside: outside, clamped: outside };
    }
    for (var i = 1; i < rows.length; i++) {
      var a = rows[i - 1], b = rows[i];
      if (q <= b.flow_m3h) {
        var t = (q - a.flow_m3h) / Math.max(1e-9, b.flow_m3h - a.flow_m3h);
        return { pa: +a.dp_pa + t * (+b.dp_pa - +a.dp_pa), outside: false, clamped: false };
      }
    }
    return { pa: +last.dp_pa, outside: true, clamped: true };
  }

  function lwaAt(comp, flow) {
    var s = comp && comp.sound;
    if (!s || !s.points) return null;
    var rows = s.points.filter(function (p) { return p && numOrNull(p.flow_m3h) != null && numOrNull(p.lwa_db) != null; });
    if (!rows.length) return null;
    rows.sort(function (a, b) { return a.flow_m3h - b.flow_m3h; });
    if (flow == null) return +rows[0].lwa_db;
    var q = +flow;
    if (q <= rows[0].flow_m3h) return +rows[0].lwa_db;
    var last = rows[rows.length - 1];
    if (q >= last.flow_m3h) return +last.lwa_db;
    for (var i = 1; i < rows.length; i++) {
      if (q <= rows[i].flow_m3h) {
        var a = rows[i - 1], b = rows[i];
        var t = (q - a.flow_m3h) / Math.max(1e-9, b.flow_m3h - a.flow_m3h);
        return +a.lwa_db + t * (+b.lwa_db - +a.lwa_db);
      }
    }
    return +last.lwa_db;
  }

  function insertionBand(comp) {
    var il = comp && comp.sound && comp.sound.insertion_loss_db;
    if (!il) return null;
    var bands = [250, 500, 1000], sum = 0, n = 0;
    bands.forEach(function (hz) {
      var v = numOrNull(il[String(hz)]);
      if (v != null) { sum += v; n++; }
    });
    return n ? sum / n : null;
  }

  function spigotMm(comp) {
    var cons = (comp && comp.connections) || [];
    var best = null;
    cons.forEach(function (k) {
      var d = numOrNull(k.nominal_size_mm);
      if (d == null) d = numOrNull(k.diameter_mm);
      if (d == null) return;
      if (best == null || d < best) best = d;
    });
    return best != null ? best : sizeMm(comp);
  }

  function velocityMs(flowM3h, diaMm) {
    if (flowM3h == null || !(diaMm > 0)) return null;
    var area = Math.PI * Math.pow(diaMm / 1000 / 2, 2);
    return (flowM3h / 3600) / area;
  }

  function velLimit(comp) {
    var fd = comp && comp.fire_damper;
    if (!fd) return null;
    var n = numOrNull(fd.max_velocity_ms);
    return n == null ? 8 : n;
  }

  function footprint(comp) {
    var h = comp && comp.air_handling_unit;
    var fp = h && h.footprint_mm;
    if (fp && numOrNull(fp.length_mm) != null && numOrNull(fp.width_mm) != null) return +fp.length_mm * +fp.width_mm;
    var d = comp.dimensions || {};
    if (numOrNull(d.length_mm) != null && numOrNull(d.width_mm) != null) return +d.length_mm * +d.width_mm;
    return null;
  }

  function suggest(kind, ctx) {
    ctx = ctx || {};
    var flow = numOrNull(ctx.flow_m3h);
    var dia = numOrNull(ctx.duct_mm);
    var limit = numOrNull(ctx.lwa_limit);
    var pool = [];
    if (kind === "terminal" || kind === "air_terminal") {
      pool = query({ category: "air_terminal", limit: 5000 }).rows.filter(function (c) {
        var fb = flowBox(c);
        if (flow != null && fb.min != null && fb.max != null && (flow < fb.min || flow > fb.max)) return false;
        var sp = spigotMm(c);
        if (dia != null && sp != null && sp > dia + 0.5) return false;
        if (limit != null) {
          var lw = lwaAt(c, flow);
          if (lw != null && lw > limit + 0.05) return false;
        }
        return true;
      });
      if (flow != null) {
        pool.sort(function (a, b) {
          var fa = flowBox(a), fbb = flowBox(b);
          function near(f) {
            if (f.min != null && f.max != null && flow >= f.min && flow <= f.max) return 0;
            if (f.nominal != null) return Math.abs(flow - f.nominal);
            return 1e9;
          }
          var dpa = dpAt(a, flow), dpb = dpAt(b, flow);
          return near(fa) - near(fbb) || ((dpa && dpa.pa) || 1e9) - ((dpb && dpb.pa) || 1e9);
        });
      }
    } else if (kind === "damper" || kind === "fire_damper") {
      pool = query({ category: "fire_damper", limit: 5000 }).rows.filter(function (c) {
        var dn = spigotMm(c);
        if (dia != null && dn != null && dn + 0.5 < dia) return false;
        var v = velocityMs(flow, dn || dia);
        var lim = velLimit(c);
        if (v != null && lim != null && v > lim + 1e-6) return false;
        return true;
      });
      pool.sort(function (a, b) { return (spigotMm(a) || 1e9) - (spigotMm(b) || 1e9); });
    } else if (kind === "silencer" || kind === "duct_silencer") {
      pool = query({ category: "duct_silencer", limit: 5000 }).rows.filter(function (c) {
        if (dia == null) return true;
        var dn = spigotMm(c);
        return dn != null && Math.abs(dn - dia) < 1.5;
      });
      pool.sort(function (a, b) { return (insertionBand(b) || -1) - (insertionBand(a) || -1); });
    } else if (kind === "vav" || kind === "vav_controller") {
      pool = query({ category: "vav_controller", limit: 5000 }).rows.filter(function (c) {
        var fb = flowBox(c);
        if (flow != null && fb.min != null && fb.max != null && (flow < fb.min || flow > fb.max)) return false;
        var dn = spigotMm(c);
        if (dia != null && dn != null && dn + 0.5 < dia) return false;
        return true;
      });
      pool.sort(function (a, b) { return (spigotMm(a) || 1e9) - (spigotMm(b) || 1e9); });
    } else if (kind === "ahu" || kind === "air_handling_unit") {
      pool = query({ category: "air_handling_unit", limit: 5000 }).rows.filter(function (c) {
        if (flow == null) return true;
        var fb = flowBox(c);
        if (fb.min == null || fb.max == null) return false;
        return flow >= fb.min && flow <= fb.max;
      });
      pool.sort(function (a, b) { return (footprint(a) || 1e12) - (footprint(b) || 1e12); });
    }
    return pool.slice(0, 3);
  }

  /* ----- schema subset ----- */
  function resolveRef(ref) {
    if (!schema || !ref || ref.indexOf("#/") !== 0) return null;
    var parts = ref.slice(2).split("/");
    var node = schema;
    for (var i = 0; i < parts.length; i++) {
      if (!node) return null;
      node = node[parts[i]];
    }
    return node || null;
  }

  function typeOk(schemaType, val) {
    var types = Array.isArray(schemaType) ? schemaType : [schemaType];
    return types.some(function (t) {
      if (t === "null") return val === null;
      if (t === "string") return typeof val === "string";
      if (t === "number") return typeof val === "number" && isFinite(val);
      if (t === "integer") return typeof val === "number" && isFinite(val) && Math.floor(val) === val;
      if (t === "boolean") return typeof val === "boolean";
      if (t === "array") return Array.isArray(val);
      if (t === "object") return val != null && typeof val === "object" && !Array.isArray(val);
      return true;
    });
  }

  function checkNode(sch, val, path, errors, quiet) {
    if (!sch) return true;
    if (sch.$ref) {
      var target = resolveRef(sch.$ref);
      if (!target) { if (!quiet) errors.push(path + ": unresolved " + sch.$ref); return false; }
      return checkNode(target, val, path, errors, quiet);
    }
    var ok = true;
    function bad(msg) { ok = false; if (!quiet) errors.push((path || "(root)") + ": " + msg); }
    if (sch.allOf) sch.allOf.forEach(function (sub) { if (!checkNode(sub, val, path, errors, quiet)) ok = false; });
    if (sch.anyOf) {
      var any = sch.anyOf.some(function (sub) { return checkNode(sub, val, path, [], true); });
      if (!any) bad("does not match any allowed shape");
    }
    if (sch.if && checkNode(sch.if, val, path, [], true) && sch.then) {
      if (!checkNode(sch.then, val, path, errors, quiet)) ok = false;
    }
    if (val === undefined) {
      if (sch.type && !typeOk(sch.type, null) && !(Array.isArray(sch.type) && sch.type.indexOf("null") >= 0)) {
        /* missing is handled by required */
      }
      return ok;
    }
    if (sch.const !== undefined && val !== sch.const) bad("must be " + JSON.stringify(sch.const));
    if (sch.enum && sch.enum.indexOf(val) < 0) bad("must be one of " + sch.enum.map(function (x) { return JSON.stringify(x); }).join(", "));
    if (sch.type && !typeOk(sch.type, val)) bad("wrong type");
    if (typeof val === "string") {
      if (sch.pattern) { try { if (!new RegExp(sch.pattern).test(val)) bad("does not match " + sch.pattern); } catch (e) {} }
      if (sch.minLength != null && val.length < sch.minLength) bad("shorter than " + sch.minLength);
      if (sch.format === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(val)) bad("date must be YYYY-MM-DD");
    }
    if (typeof val === "number") {
      if (sch.minimum != null && val < sch.minimum) bad("below minimum " + sch.minimum);
      if (sch.exclusiveMinimum != null && val <= sch.exclusiveMinimum) bad("must be greater than " + sch.exclusiveMinimum);
    }
    if (Array.isArray(val)) {
      if (sch.minItems != null && val.length < sch.minItems) bad("needs at least " + sch.minItems + " item(s)");
      if (sch.maxItems != null && val.length > sch.maxItems) bad("has more than " + sch.maxItems + " item(s)");
      if (sch.items) val.forEach(function (item, i) { if (!checkNode(sch.items, item, path + "[" + i + "]", errors, quiet)) ok = false; });
    }
    if (val && typeof val === "object" && !Array.isArray(val)) {
      var props = sch.properties || {};
      (sch.required || []).forEach(function (k) {
        if (val[k] === undefined) bad("missing " + (path ? path + "." : "") + k);
      });
      if (sch.minProperties != null && Object.keys(val).length < sch.minProperties) bad("too few fields");
      Object.keys(val).forEach(function (k) {
        if (props[k]) { if (!checkNode(props[k], val[k], (path ? path + "." : "") + k, errors, quiet)) ok = false; }
        else if (sch.additionalProperties === false) bad("unknown field " + k);
        else if (sch.additionalProperties && typeof sch.additionalProperties === "object") {
          if (!checkNode(sch.additionalProperties, val[k], (path ? path + "." : "") + k, errors, quiet)) ok = false;
        }
      });
    }
    return ok;
  }

  function validate(entry) {
    if (!schema) return ["Schema not loaded"];
    var errors = [];
    var copy = {};
    if (entry && typeof entry === "object") {
      for (var k in entry) if (k.charAt(0) !== "_" && k !== "meta") copy[k] = entry[k];
    }
    checkNode(schema, copy, "", errors, false);
    return errors;
  }

  /* ----- user storage ----- */
  var DB = "jarvis-library";
  var STORE = "user";
  var LS = "jarvis-lib-user-v1";
  var LS_MAP = "jarvis-lib-map-v1";

  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error("no idb")); return; }
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error("idb")); };
    });
  }

  function loadUsers() {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, "readonly");
        var rq = tx.objectStore(STORE).getAll();
        rq.onsuccess = function () { res(rq.result || []); };
        rq.onerror = function () { rej(rq.error); };
      });
    }).catch(function () {
      try {
        var raw = localStorage.getItem(LS);
        return raw ? JSON.parse(raw) : [];
      } catch (e) { return []; }
    });
  }

  function persistUsers(list) {
    try { localStorage.setItem(LS, JSON.stringify(list)); } catch (e) {}
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, "readwrite");
        var st = tx.objectStore(STORE);
        st.clear();
        list.forEach(function (rec) { if (rec && rec.id) st.put(rec); });
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { rej(tx.error); };
      });
    }).catch(function () {});
  }

  function slug(s) {
    return String(s || "product").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "product";
  }

  function nextUserId(base) {
    var n = 1, id = base;
    while (byId[id] || users.some(function (r) { return r.id === id; })) { n++; id = base.replace(/-\d+$/, "") + "-" + n; }
    return id;
  }

  function saveUser(entry, meta) {
    var errors = validate(entry);
    if (errors.length) return Promise.reject(new Error(errors.slice(0, 6).join("; ")));
    var clean = {};
    for (var k in entry) if (k.charAt(0) !== "_" && k !== "meta") clean[k] = entry[k];
    entry = clean;
    if (byId[entry.id] && originOf(byId[entry.id]) === "builtin") return Promise.reject(new Error("Built-in entries are read-only"));
    meta = meta || {};
    meta.origin = meta.origin || "user";
    meta.edited = new Date().toISOString();
    if (!meta.created) meta.created = meta.edited;
    var rec = { id: entry.id, entry: entry, meta: meta };
    var idx = -1;
    users.forEach(function (r, i) { if (r.id === entry.id) idx = i; });
    if (idx >= 0) users[idx] = rec; else users.push(rec);
    rebuild();
    return persistUsers(users).then(function () { return rec; });
  }

  function deleteUser(id) {
    var hit = byId[id];
    if (!hit || originOf(hit) === "builtin") return Promise.reject(new Error("Only user entries can be deleted"));
    users = users.filter(function (r) { return r.id !== id; });
    rebuild();
    return persistUsers(users);
  }

  function mappingPresets() {
    try { return JSON.parse(localStorage.getItem(LS_MAP) || "{}"); } catch (e) { return {}; }
  }
  function saveMappingPreset(manufacturer, map) {
    var all = mappingPresets();
    if (manufacturer) all[manufacturer] = map;
    try { localStorage.setItem(LS_MAP, JSON.stringify(all)); } catch (e) {}
  }

  /* ----- project embed ----- */
  function referencedIds() {
    var ids = {};
    function add(id) { if (id) ids[id] = 1; }
    try {
      var C = typeof z === "function" ? z() : null;
      if (C) {
        (C.ahus || []).forEach(function (a) { add(a.productId); add(a.silencerProductId); });
        var meta = C.damperMeta || {};
        for (var k in meta) { add(meta[k] && meta[k].productId); }
        var mans = C.manualDampers || [];
        mans.forEach(function (m) { add(m.productId); });
      }
      if (typeof ce !== "undefined" && ce.storeys) {
        for (var st in ce.storeys) {
          var nodes = ce.storeys[st].nodes || {};
          for (var nid in nodes) {
            add(nodes[nid].productId);
            add(nodes[nid].vavProductId);
          }
        }
      }
    } catch (e) {}
    return ids;
  }

  function projectBundle() {
    var ref = referencedIds();
    var list = [];
    users.forEach(function (rec) {
      var pin = rec.meta && rec.meta.storeInProject;
      if (pin || ref[rec.id]) list.push({ id: rec.id, entry: rec.entry, meta: rec.meta });
    });
    return { userEntries: list, libVersion: (manifest && manifest.version) || "0.1" };
  }

  function sameEntry(a, b) {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; }
  }

  function absorbProject(lib) {
    lib = lib || (typeof ce !== "undefined" && ce.library);
    if (!lib || !Array.isArray(lib.userEntries)) return;
    var added = 0, conflicts = [];
    lib.userEntries.forEach(function (rec) {
      if (!rec) return;
      var entry = rec.entry || rec;
      var id = rec.id || entry.id;
      if (!id || !entry || !entry.id) return;
      if (byId[id] && originOf(byId[id]) === "builtin") { conflicts.push(id + " (built-in kept)"); return; }
      var existing = users.filter(function (r) { return r.id === id; })[0];
      if (existing) {
        if (!sameEntry(existing.entry, entry)) conflicts.push(id);
        return;
      }
      users.push({ id: id, entry: entry, meta: rec.meta || { origin: "user", created: new Date().toISOString(), fromProject: true } });
      added++;
    });
    if (added) { rebuild(); persistUsers(users); }
    if (conflicts.length) toast("Library conflict, kept existing: " + conflicts.slice(0, 4).join(", "));
  }

  function snapOf(comp) {
    if (!comp) return null;
    var fb = flowBox(comp);
    return {
      model: comp.model || null,
      manufacturer: comp.manufacturer || null,
      series: comp.series || null,
      nominal_size: comp.nominal_size || null,
      size_mm: sizeMm(comp),
      flow_min_m3h: fb.min,
      flow_max_m3h: fb.max,
      at: new Date().toISOString()
    };
  }

  function dash(v) { return v == null || v === "" ? "not published" : String(v); }

  function cardText(comp) {
    if (!comp) return "not in the library";
    var lines = [];
    lines.push(comp.manufacturer + " " + comp.series + " — " + comp.model + " (" + originOf(comp) + ")");
    lines.push("Category: " + comp.category + (comp.nominal_size ? " · " + comp.nominal_size : ""));
    var d = comp.dimensions || {};
    lines.push("Dimensions mm: L " + dash(d.length_mm) + ", W " + dash(d.width_mm) + ", H " + dash(d.height_mm) + ", Ø " + dash(d.diameter_mm));
    lines.push("Weight kg: " + dash(comp.weight_kg));
    var fb = flowBox(comp);
    lines.push("Airflow m³/h: min " + dash(fb.min) + ", max " + dash(fb.max) + ", nominal " + dash(fb.nominal));
    var pd = comp.pressure_drop;
    lines.push("Pressure drop: " + (pd && pd.points && pd.points.length ? pd.points.length + " published points" : "not published"));
    lines.push("Sound: " + (hasSound(comp) ? "published" : "not published"));
    var blk = comp[comp.category] || comp.fire_damper || comp.air_handling_unit || comp.duct_silencer || comp.air_terminal || comp.vav_controller;
    if (comp.fire_damper) lines.push("Fire class: " + dash(comp.fire_damper.classification) + "; max velocity m/s: " + dash(comp.fire_damper.max_velocity_ms));
    if (comp.air_handling_unit) lines.push("Heat recovery: " + dash(comp.air_handling_unit.heat_recovery_type) + "; external pressure Pa: " + dash(comp.air_handling_unit.external_pressure_pa) + "; SFP: " + dash(comp.air_handling_unit.sfp_kw_per_m3s));
    if (comp.duct_silencer) lines.push("Lining mm: " + dash(comp.duct_silencer.lining_thickness_mm));
    (comp.sources || []).forEach(function (s, i) {
      lines.push("Source " + (i + 1) + ": " + (s.title || "untitled") + (s.edition ? " (" + s.edition + ")" : "") + (s.url ? " " + s.url : ""));
    });
    if (!comp.sources || !comp.sources.length) lines.push("Source: not published");
    var gr = comp.duct && comp.duct.generic_reference;
    if (gr && gr.length) lines.push("Literature fallback is separate and is not manufacturer pressure loss.");
    return lines.join("\n");
  }

  function rowBrief(c) {
    var fb = flowBox(c);
    return {
      id: c.id,
      model: c.model,
      manufacturer: c.manufacturer,
      series: c.series,
      nominal_size: c.nominal_size || null,
      size_mm: sizeMm(c),
      flow_min_m3h: fb.min,
      flow_max_m3h: fb.max,
      origin: originOf(c),
      source: (c.sources && c.sources[0] && (c.sources[0].title || c.sources[0].url)) || "not published"
    };
  }

  function toolSearch(t) {
    t = t || {};
    if (failed && !allLoaded().length) return etMsg("Library not loaded");
    var res = query({
      category: t.category || undefined,
      manufacturer: t.manufacturer || undefined,
      series: t.series || undefined,
      text: t.text || "",
      flow_m3h: t.flow_m3h,
      sizeMin: t.size_mm,
      sizeMax: t.size_mm,
      limit: Math.min(8, t.limit > 0 ? t.limit : 8)
    });
    if (!res.rows.length) return etMsg("not in the library");
    var lines = res.rows.map(function (c) {
      var b = rowBrief(c);
      return b.manufacturer + " " + b.model + " [" + b.id + "] " + b.origin + " · " + (b.nominal_size || "size not published") + " · source: " + b.source;
    });
    return etMsg(lines.join("\n"));
  }

  function toolGet(t) {
    var c = byId[t && t.id];
    if (!c) return etMsg("not in the library");
    return etMsg(cardText(c));
  }

  function ctxFor(kind, targetId) {
    var ctx = { targetId: targetId };
    try {
      if ((kind === "terminal" || kind === "air_terminal" || kind === "vav") && typeof Q === "function") {
        var n = Q().nodes[targetId];
        var tf = (typeof mt !== "undefined" && mt.termFlow && mt.termFlow[targetId]) || {};
        ctx.flow_m3h = n && n.flowOverride != null ? n.flowOverride : tf.Q;
        ctx.duct_mm = ductMmForNode(typeof G !== "undefined" ? G : null, targetId);
        ctx.sys = n && n.sys;
      }
      if ((kind === "damper" || kind === "fire_damper") && typeof sn !== "undefined" && sn.dampers) {
        var d = sn.dampers.filter(function (x) { return (typeof el === "function" ? el(x) : x.id) === targetId; })[0];
        if (d) {
          ctx.flow_m3h = d.Q;
          ctx.duct_mm = ductMm(d.st, d.seg);
          ctx.storey = d.st;
        }
      }
      if ((kind === "ahu" || kind === "air_handling_unit" || kind === "silencer") && typeof z === "function") {
        var a = (z().ahus || []).filter(function (x) { return x.id === targetId; })[0];
        if (a) {
          var bag = (typeof An !== "undefined" && An.t && An.t[a.id]) || {};
          ctx.flow_m3h = bag.qSup || null;
          ctx.storey = a.storey;
        }
      }
    } catch (e) {}
    return ctx;
  }

  function toolSuggest(t) {
    var kind = t && t.kind;
    var ctx = ctxFor(kind, t && t.targetId);
    var rows = suggest(kind, ctx);
    if (!rows.length) return etMsg("not in the library");
    return etMsg(rows.map(function (c) { return c.manufacturer + " " + c.model + " [" + c.id + "] · source: " + ((c.sources && c.sources[0] && c.sources[0].title) || "not published"); }).join("\n"));
  }

  function etMsg(summary) {
    var o = { summary: summary, summary_de: summary };
    try { if (typeof et === "function") o = et(summary, summary); } catch (e) {}
    o.summary = summary;
    return o;
  }

  function editModel(fn) {
    if (typeof si !== "undefined" && si) { fn(); return; }
    if (typeof Ne === "function") Ne(fn);
    else fn();
    try { if (typeof Be === "function") Be(); } catch (e) {}
  }

  function assignProduct(target, targetId, productId) {
    var comp = productId ? byId[productId] : null;
    if (productId && !comp) return etMsg("not in the library");
    var snap = comp ? snapOf(comp) : null;
    editModel(function () {
      if (target === "terminal" || target === "vav") {
        var node = Q().nodes[targetId];
        if (!node) return;
        if (target === "vav") {
          if (productId) { node.vavProductId = productId; node.vavProductSnap = snap; }
          else { delete node.vavProductId; delete node.vavProductSnap; }
        } else if (productId) { node.productId = productId; node.productSnap = snap; }
        else { delete node.productId; delete node.productSnap; }
      } else if (target === "damper") {
        var C = z();
        C.damperMeta = C.damperMeta || {};
        var cur = C.damperMeta[targetId] || {};
        if (productId) { cur.productId = productId; cur.productSnap = snap; }
        else { delete cur.productId; delete cur.productSnap; }
        if (Object.keys(cur).length) C.damperMeta[targetId] = cur;
        else delete C.damperMeta[targetId];
      } else if (target === "ahu" || target === "silencer") {
        var a = (z().ahus || []).filter(function (x) { return x.id === targetId; })[0];
        if (!a) return;
        if (target === "silencer") {
          if (productId) { a.silencerProductId = productId; a.silencerProductSnap = snap; }
          else { delete a.silencerProductId; delete a.silencerProductSnap; }
        } else if (productId) { a.productId = productId; a.productSnap = snap; }
        else { delete a.productId; delete a.productSnap; }
      }
    });
    try { if (typeof Be === "function") Be(); } catch (e) {}
    var name = comp ? (comp.manufacturer + " " + comp.model) : "cleared";
    return etMsg((productId ? "Assigned " + name + ". Source: " + ((comp.sources && comp.sources[0] && comp.sources[0].title) || "not published") + "." : "Product cleared.") + " Nothing is published for fields left empty.");
  }

  function ductMm(st, segId) {
    try {
      var bag = ce.storeys[st];
      var seg = bag && bag.segs && bag.segs[segId];
      if (!seg) return null;
      if (seg.dMm) return +seg.dMm;
      if ((seg.shape || "rect") === "round") return Math.round((seg.w || 0) * 1000);
      return null;
    } catch (e) { return null; }
  }

  function ductMmForNode(st, nodeId) {
    try {
      var bag = ce.storeys[st || (typeof G !== "undefined" ? G : "")];
      if (!bag || !bag.segs) return null;
      for (var id in bag.segs) {
        var s = bag.segs[id];
        if (s && (s.a === nodeId || s.b === nodeId)) return ductMm(st || G, id);
      }
    } catch (e) {}
    return null;
  }

  function findings() {
    var flowItems = [], sizeItems = [], velItems = [];
    function miss(snap, where) {
      return { text: "Product missing: " + ((snap && snap.model) || "unknown"), x: where.x, y: where.y, st: where.st, sel: where.sel };
    }
    try {
      if (typeof ce !== "undefined" && ce.storeys) {
        for (var st in ce.storeys) {
          var nodes = ce.storeys[st].nodes || {};
          for (var nid in nodes) {
            var n = nodes[nid];
            if (!n || n.kind !== "terminal" || !n.productId) continue;
            var comp = byId[n.productId];
            var tf = (typeof Us !== "undefined" && Us[st] && Us[st].termFlow && Us[st].termFlow[nid]) || {};
            var flow = n.flowOverride != null ? n.flowOverride : tf.Q;
            var where = { x: n.x, y: n.y, st: st, sel: nid };
            if (!comp) { flowItems.push(miss(n.productSnap, where)); continue; }
            var fb = flowBox(comp);
            if (flow != null && ((fb.min != null && flow < fb.min - 0.5) || (fb.max != null && flow > fb.max + 0.5))) {
              flowItems.push({ text: (comp.manufacturer + " " + comp.model) + " · flow " + Math.round(flow) + " m³/h outside published range", x: n.x, y: n.y, st: st, sel: nid });
            }
            var dia = ductMmForNode(st, nid);
            var sp = spigotMm(comp);
            if (dia != null && sp != null && dia + 0.5 < sp) {
              sizeItems.push({ text: (comp.model) + " · duct Ø " + Math.round(dia) + " mm below spigot " + Math.round(sp) + " mm", x: n.x, y: n.y, st: st, sel: nid });
            }
          }
        }
      }
      var dampers = (typeof sn !== "undefined" && sn.dampers) || [];
      var meta = (typeof z === "function" && z().damperMeta) || {};
      dampers.forEach(function (d) {
        var key = typeof el === "function" ? el(d) : d.id;
        var rec = meta[key] || {};
        var pid = rec.productId || d.productId;
        if (!pid) return;
        var comp = byId[pid];
        var where = { x: d.x, y: d.y, st: d.st, sel: d.seg || null };
        if (!comp) { flowItems.push(miss(rec.productSnap || d.productSnap, where)); return; }
        var dia = ductMm(d.st, d.seg);
        var dn = spigotMm(comp);
        if (dia != null && dn != null && dia + 0.5 < dn) {
          sizeItems.push({ text: comp.model + " · duct Ø " + Math.round(dia) + " mm below DN " + Math.round(dn), x: d.x, y: d.y, st: d.st, sel: d.seg });
        }
        var flow = d.Q;
        var v = velocityMs(flow, dn || dia);
        var lim = velLimit(comp);
        var published = comp.fire_damper && numOrNull(comp.fire_damper.max_velocity_ms) != null;
        if (v != null && lim != null && v > lim + 1e-6) {
          velItems.push({ text: comp.model + " · " + v.toFixed(1) + " m/s above " + (published ? "published limit " : "default limit ") + lim + " m/s", x: d.x, y: d.y, st: d.st, sel: d.seg });
        }
      });
      if (typeof z === "function") {
        (z().ahus || []).forEach(function (a) {
          if (!a || !a.silencerProductId) return;
          var comp = byId[a.silencerProductId];
          if (!comp) {
            sizeItems.push({ text: "Product missing: " + ((a.silencerProductSnap && a.silencerProductSnap.model) || a.silencerProductId), st: a.storey, sel: null });
            return;
          }
          var dn = spigotMm(comp);
          var dia = ahuDuctMm(a);
          if (dia != null && dn != null && dia + 0.5 < dn) {
            sizeItems.push({ text: comp.model + " · AHU duct Ø " + Math.round(dia) + " mm below silencer DN " + Math.round(dn), st: a.storey });
          }
        });
      }
    } catch (e) { console.warn("lib findings", e); }
    var out = [];
    function pack(id, items, msg) {
      if (!items.length) return;
      out.push({ lvl: "warn", rule: id, step: "sizing-checks", msg: id + " · " + items.length + " · " + msg, items: items });
    }
    pack("LIB-FLOW", flowItems, "Design flow is outside the product range, or the product is missing.");
    pack("LIB-SIZE", sizeItems, "Duct Ø is below the damper or silencer DN.");
    pack("LIB-VEL", velItems, "Damper velocity is above its limit.");
    return out;
  }

  function ahuDuctMm(a) {
    try {
      var bag = ce.storeys[a.storey];
      if (!bag) return null;
      var best = null;
      for (var id in bag.nodes || {}) {
        var n = bag.nodes[id];
        if (!n || n.kind !== "source" || n.ahuId !== a.id) continue;
        var d = ductMmForNode(a.storey, id);
        if (d != null && (best == null || d > best)) best = d;
      }
      return best;
    } catch (e) { return null; }
  }

  function applyPathDp(model, net) {
    if (!net || !net.paths || !model) return net;
    net.paths.forEach(function (path) {
      var node = model.nodes && model.nodes[path.terminal];
      if (!node || !node.productId) return;
      var comp = byId[node.productId];
      if (!comp) return;
      var tf = net.termFlow && net.termFlow[path.terminal];
      var flow = node.flowOverride != null ? node.flowOverride : (tf && (tf.Q != null ? tf.Q : tf.def));
      var got = dpAt(comp, flow);
      if (!got) return;
      path.dpProduct = got.pa;
      path.dpProductOutside = !!got.outside;
      path.dp = (path.dpR || 0) + (path.dpZ || 0) + got.pa;
    });
    (net.systems || []).forEach(function (sys) {
      var best = null;
      net.paths.forEach(function (p) {
        if (p.source !== sys.source) return;
        if (!best || p.dp > best.dp) best = p;
      });
      if (best) sys.crit = best;
    });
    return net;
  }

  var lazyPending = Object.create(null);
  function loadLazy(file) {
    if (lazyLoaded[file]) return Promise.resolve(lazyLoaded[file]);
    if (lazyPending[file]) return lazyPending[file];
    lazyPending[file] = fetchJson("library/" + file).then(function (data) {
      var list = componentsOf(data);
      builtins = builtins.concat(list);
      lazyLoaded[file] = list.length;
      delete lazyPending[file];
      rebuild();
      try { window.dispatchEvent(new CustomEvent("jarvis-library-loaded", { detail: { file: file, count: list.length } })); } catch (e) {}
      return list.length;
    }, function (err) { delete lazyPending[file]; throw err; });
    return lazyPending[file];
  }

  function lazyFiles(pred) {
    return ((manifest && manifest.files) || []).filter(function (f) { return f && f.lazy && pred(f); });
  }

  // all lazy files that hold this category (e.g. "fire_damper" -> the rectangular families)
  function loadCategory(cat) {
    return Promise.all(lazyFiles(function (f) { return !cat || (f.groups || []).indexOf(cat) >= 0; }).map(function (f) { return loadLazy(f.file); }));
  }

  function prefetch() {
    var list = lazyFiles(function (f) { return f.prefetch; });
    var i = 0;
    (function next() {
      if (i >= list.length) return;
      var f = list[i++];
      var go = function () { loadLazy(f.file).catch(function (e) { console.warn("library", e); }).then(next); };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 50);
    })();
  }

  function registerTools() {
    if (typeof Xf !== "object" || !Xf || typeof _s !== "object" || !_s || typeof Rt !== "function") return;
    var cat = ot("component category", ["air_terminal", "fire_damper", "vav_controller", "duct_silencer", "air_handling_unit", "duct_segment_round", "duct_segment_rect", "duct_fitting"]);
    Xf.library_search = { mutates: false, description: "Search the manufacturer component library. Returns at most 8 rows: id, model, manufacturer, size, origin, source. Never invent catalogue values. Say not in the library when nothing matches. null fields are not published.", parameters: Rt({ category: cat, manufacturer: ot("manufacturer name"), series: ot("series name"), text: ot("free text"), flow_m3h: dn("design flow m³/h"), size_mm: dn("nominal size mm"), limit: pd("max rows, at most 8") }) };
    Xf.library_get = { mutates: false, description: "Full library card for one product id, including sources. Say not published for null fields. Never invent values.", parameters: Rt({ id: ot("product id") }, ["id"]) };
    Xf.library_suggest = { mutates: false, description: "Top matches for a terminal, fire damper, silencer or AHU already in the model. Name manufacturer and source.", parameters: Rt({ kind: ot("terminal | damper | silencer | ahu | vav", ["terminal", "damper", "silencer", "ahu", "vav", "air_terminal", "fire_damper", "duct_silencer", "air_handling_unit", "vav_controller"]), targetId: ot("terminal node id, damper key, or AHU id") }, ["kind"]) };
    Xf.library_assign = { mutates: true, description: "Assign a library product to a terminal, fire damper, AHU or AHU silencer. One undo step. Reject leaves the model unchanged. Use only an id returned by the library.", parameters: Rt({ target: ot("terminal | damper | ahu | silencer | vav", ["terminal", "damper", "ahu", "silencer", "vav"]), targetId: ot("target id"), productId: ot("library product id, empty to clear") }, ["target", "targetId", "productId"]) };
    _s.library_search = function (t) { return toolSearch(t); };
    _s.library_get = function (t) { return toolGet(t); };
    _s.library_suggest = function (t) { return toolSuggest(t); };
    _s.library_assign = function (t) { return assignProduct(t.target, t.targetId, t.productId); };
  }

  function hookApp() {
    registerTools();
    if (typeof pv === "function" && !pv._lib) {
      var origPv = pv;
      pv = function (t) {
        var model = origPv(t);
        try { absorbProject(model && model.library); } catch (e) {}
        return model;
      };
      pv._lib = 1;
    }
    if (typeof projBlob === "function" && !projBlob._lib) {
      var origBlob = projBlob;
      projBlob = function () {
        var o = origBlob();
        try { o.library = projectBundle(); } catch (e) {}
        return o;
      };
      projBlob._lib = 1;
    }
    if (typeof Ml === "function" && !Ml._lib) {
      var origMl = Ml;
      Ml = function (t, e) {
        var net = origMl(t, e);
        try { applyPathDp(t, net); } catch (err) {}
        return net;
      };
      Ml._lib = 1;
    }
    if (typeof xI === "function" && !xI._lib) {
      var origXI = xI;
      xI = function () {
        var list = [];
        try { list = (origXI() || []).slice(); } catch (e) { list = []; }
        try { findings().forEach(function (f) { list.push(f); }); } catch (e) {}
        return list;
      };
      xI._lib = 1;
    }
    if (typeof K1 === "function" && !K1._lib) {
      var origK = K1;
      K1 = function () {
        var pack = origK.apply(this, arguments);
        try {
          var meta = z().damperMeta || {};
          (pack.dampers || []).forEach(function (d) {
            var rec = meta[el(d)];
            if (!rec) return;
            if (rec.productId) { d.productId = rec.productId; d.productSnap = rec.productSnap || null; }
          });
        } catch (e) {}
        return pack;
      };
      K1._lib = 1;
    }
  }

  var ready = Promise.all([
    fetchJson("library/manifest.json"),
    fetchJson("library/schema.json")
  ]).then(function (pair) {
    manifest = pair[0];
    schema = pair[1];
    var files = (manifest.files || []).filter(function (f) { return !f.lazy; });
    return Promise.all(files.map(function (f) {
      return fetchJson("library/" + f.file).then(function (data) {
        componentsOf(data).forEach(function (c) { builtins.push(c); });
      });
    }));
  }).then(loadUsers).then(function (list) {
    users = Array.isArray(list) ? list.filter(function (r) { return r && r.entry && r.entry.id; }) : [];
    rebuild();
    try { absorbProject(); } catch (e) {}
    try { hookApp(); } catch (e) { console.warn(e); }
    try { if (window.__kcRenderChecks) window.__kcRenderChecks(); } catch (e) {}
    try { prefetch(); } catch (e) {}
    return { ok: true, count: allLoaded().length };
  }).catch(function (err) {
    failLoad(err);
    return { ok: false };
  });

  window.JarvisLib = {
    ready: ready,
    load: function () { return ready; },
    loadLazy: loadLazy,
    loadCategory: loadCategory,
    loadAll: function () { return loadCategory(null); },
    total: function () { return (manifest && manifest.total) || null; },
    query: query,
    get: function (id) { return byId[id] || null; },
    all: allLoaded,
    origin: function (id) { var c = byId[id]; return c ? originOf(c) : null; },
    facets: facets,
    suggest: suggest,
    validate: validate,
    dpAt: dpAt,
    sizeMm: sizeMm,
    flowBox: flowBox,
    hasSound: hasSound,
    spigotMm: spigotMm,
    cardText: cardText,
    snapOf: snapOf,
    saveUser: saveUser,
    deleteUser: deleteUser,
    nextUserId: nextUserId,
    slug: slug,
    users: function () { return users.slice(); },
    projectBundle: projectBundle,
    absorbProject: absorbProject,
    mappingPresets: mappingPresets,
    saveMappingPreset: saveMappingPreset,
    assignProduct: assignProduct,
    findings: findings,
    ctxFor: ctxFor,
    pick: function (category, ctx, onPick) {
      if (window.JarvisLibUI && JarvisLibUI.openPick) JarvisLibUI.openPick(category, ctx, onPick);
    },
    failed: function () { return failed; },
    meta: function (id) { return metaMap[id] || null; },
    manifest: function () { return manifest; }
  };
})();
