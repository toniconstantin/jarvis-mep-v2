/* Project open, step keys, and local checkpoints.
   The engineer designs. A loaded file is migrated, never merged into another project. */
(function () {
  if (!window.__BUILDING) {
    try { window.jarvis = undefined; } catch (e) { /* named element */ }
    return;
  }
  var APP_VERSION = "1.1";
  var SCHEMA = "jarvis-mep-project/2";
  var STEPS = [
    { key: "project-scope", guide: "s0", num: 0, name: "Project & scope" },
    { key: "import", guide: "s1", num: 0, name: "Import / geometry" },
    { key: "requirements", guide: "rq", num: 1, name: "Requirements" },
    { key: "air-quantities", guide: "b", num: 1, name: "Air quantities" },
    { key: "ahu", guide: "d", num: 2, name: "AHU" },
    { key: "system-concept", guide: "s4", num: 3, name: "System concept" },
    { key: "routing", guide: "g", num: 5, name: "Routing" },
    { key: "sizing-checks", guide: "h", num: 5, name: "Sizing & checks" },
    { key: "coordination", guide: "s7", num: 5, name: "Coordination" },
  ];
  var GUIDE = {
    s0: "project-scope", s1: "import", rq: "requirements",
    a: "air-quantities", b: "air-quantities", c: "ahu", d: "ahu",
    e: "system-concept", s4: "system-concept", f: "system-concept",
    g: "routing", h: "sizing-checks", s7: "coordination",
  };
  /* Toolbar numbers used by v1.0 and by this app's step field. */
  var V10 = { 1: "air-quantities", 2: "ahu", 3: "system-concept", 4: "system-concept", 5: "routing" };
  /* Design-step index after AHU became its own step (0–8). */
  var P05C = { 0: "project-scope", 1: "import", 2: "requirements", 3: "air-quantities", 4: "ahu", 5: "system-concept", 6: "routing", 7: "sizing-checks", 8: "coordination" };
  /* Design-step index before that split (0–7). */
  var P05B = { 0: "project-scope", 1: "import", 2: "requirements", 3: "air-quantities", 4: "system-concept", 5: "routing", 6: "sizing-checks", 7: "coordination" };

  function stepByKey(k) { return STEPS.filter(function (s) { return s.key === k; })[0] || null; }
  function stepName(k) { var s = stepByKey(k); return s ? s.name : (k || ""); }
  function guideToKey(g) { return GUIDE[g] || null; }
  function keyFromNum(n) {
    n = +n;
    if (n === 0) return "project-scope";
    if (n >= 1 && n <= 5) return V10[n] || null;
    if (n >= 6 && n <= 8) return P05C[n] || null;
    return null;
  }
  function resolveStep(v) {
    if (v == null || v === "") return null;
    var s = String(v).trim();
    if (stepByKey(s)) return s;
    if (GUIDE[s]) return GUIDE[s];
    if (/^\d+$/.test(s)) return keyFromNum(+s);
    var low = s.toLowerCase();
    var hit = STEPS.filter(function (x) { return x.name.toLowerCase() === low; })[0];
    return hit ? hit.key : null;
  }
  function berlin(iso) {
    if (!iso) return "time unknown";
    try {
      return new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (e) { return String(iso); }
  }
  function fileBase(name, storey) {
    var n = String(name || "project").replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "");
    if (!n) n = "project";
    return n;
  }
  function scopeDefault() {
    return { v: 1, whole: true, storeys: [], zones: [], rooms: [], gewerke: ["ventilation"], phases: ["LP1", "LP2", "LP3", "LP4", "LP5", "LP6"] };
  }
  function cleanConcept(c) {
    if (!c) return;
    if (Array.isArray(c.shafts)) {
      c.shafts = c.shafts.filter(function (s) {
        if (!s) return false;
        var src = String(s.source || "");
        if (s.status === "ignored" && src.indexOf("DWG room stamp") === 0) return false;
        return true;
      });
    }
    delete c.derived;
    delete c.fireCrossings;
    if (!Array.isArray(c.compartments)) c.compartments = [];
    if (!c.damperMeta || typeof c.damperMeta !== "object" || Array.isArray(c.damperMeta)) c.damperMeta = {};
    if (!Array.isArray(c.manualDampers)) c.manualDampers = [];
    if (!c.fireExempt || typeof c.fireExempt !== "object" || Array.isArray(c.fireExempt)) c.fireExempt = {};
    if (!c.fireDev || typeof c.fireDev !== "object" || Array.isArray(c.fireDev)) c.fireDev = {};
    if (c.airQuantities) delete c.airQuantities.rooms;
    delete c.findings;
    delete c.savedFindings;
    delete c.openFindings;
    if (!c.gewerk) c.gewerk = "ventilation";
    if (!c.scope || c.scope.v !== 1) c.scope = scopeDefault();
    aliasRules(c, null);
  }
  function aliasRules(c, settings) {
    if (!c) return;
    c.rules = c.rules || {};
    c.rules.sz = c.rules.sz || {};
    var sz = c.rules.sz;
    var st = settings || {};
    if (sz.vMax == null && st.vmax != null) sz.vMax = +st.vmax;
    if (sz.rMax == null && st.rmax != null) sz.rMax = +st.rmax;
    if (sz.ductH == null && st.ductH != null) sz.ductH = +st.ductH;
    if (sz.maxW == null && st.maxW != null) sz.maxW = +st.maxW;
    if (sz.zetaBend == null && st.zetaBend != null) sz.zetaBend = +st.zetaBend;
    if (sz.zetaTee == null && st.zetaTee != null) sz.zetaTee = +st.zetaTee;
    if (sz.wallClear == null && st.wallClear != null) sz.wallClear = +st.wallClear;
    c.airQuantities = c.airQuantities || {};
    c.airQuantities.rules = c.airQuantities.rules || {};
    // BUG-019: no legacy area rate any more; air quantities come only from room-category rules.
    if (c.airQuantities.rules.officeSpecific != null && Math.abs(+c.airQuantities.rules.officeSpecific - 3.3) < 0.005) c.airQuantities.rules.officeSpecific = null;
    if (st && st.specFlow != null && Math.abs(+st.specFlow - 3.3) < 0.005) delete st.specFlow;
    if (!c._velLib) {
      c._velLib = 1;
      c.rules.lib = c.rules.lib || {};
      var oldMain = sz.vMax != null ? +sz.vMax : (c.routeV > 1 ? +c.routeV : (st.vmax > 0 ? +st.vmax : null));
      if (oldMain != null && Math.abs(oldMain - 6) > 0.05 && c.rules.lib["VEL-001.v_max_ms"] == null) c.rules.lib["VEL-001.v_max_ms"] = oldMain;
      var oldDist = sz.vStorey != null ? +sz.vStorey : null;
      if (oldDist != null && Math.abs(oldDist - 4) > 0.05 && c.rules.lib["VEL-002.v_max_ms"] == null) c.rules.lib["VEL-002.v_max_ms"] = oldDist;
    }
    delete sz.vMax;
    delete sz.vStorey;
    delete c.routeV;
    if (sz.rMax != null) st.rmax = +sz.rMax;
    if (sz.ductH != null) st.ductH = +sz.ductH;
    if (sz.maxW != null) st.maxW = +sz.maxW;
    if (sz.zetaBend != null) st.zetaBend = +sz.zetaBend;
    if (sz.zetaTee != null) st.zetaTee = +sz.zetaTee;
    if (sz.wallClear != null) st.wallClear = +sz.wallClear;
    if (c.airQuantities.rules.officeSpecific != null) st.specFlow = +c.airQuantities.rules.officeSpecific;
    var specs = c.airQuantities.roomSpecs;
    if (specs) for (var rk in specs) if (specs[rk]) delete specs[rk].req;
  }
  function looksP05c(c, n) {
    if (n === 8) return true;
    var lp = c.lp2 || {};
    if (lp.hx || lp.ahuDone) return true;
    var st = lp.wt && lp.wt.st;
    return !!(st && (st.d || st.s4 || st.s7));
  }
  function pickKey(c, version) {
    c = c || {};
    if (c.stepKey && stepByKey(c.stepKey)) return { key: c.stepKey, num: c.step, via: "key" };
    var guide = c.lp2 && c.lp2.wt && c.lp2.wt.cur;
    var gkey = GUIDE[guide];
    var n = (c.step == null || c.step === "") ? null : +c.step;
    if (gkey && guide && guide !== "b" && guide !== "a") return { key: gkey, num: n, via: "guide" };
    if (n == null || isNaN(n)) return { key: gkey || "project-scope", num: n, via: "default" };
    if (n === 0) return { key: "project-scope", num: 0, via: "number" };
    if (n >= 6 && n <= 8) {
      var map = looksP05c(c, n) ? P05C : P05B;
      return { key: map[n] || "routing", num: n, via: looksP05c(c, n) ? "p05c" : "p05b" };
    }
    /* 1–5 is the v1.0 toolbar (and this app's step field), including version jarvis-vent-0.3. */
    if (version && String(version).indexOf("jarvis-vent") !== 0 && n >= 1 && n <= 5 && P05C[n]) {
      return { key: P05C[n], num: n, via: "p05c" };
    }
    return { key: V10[n] || "project-scope", num: n, via: "v1.0" };
  }
  function migrate(raw) {
    var p = JSON.parse(JSON.stringify(raw || {}));
    var c = p.constraints || (p.constraints = {});
    var version = p.version || "";
    var schema = c.schema || p.schema || "";
    var hadKey = !!(c.stepKey && stepByKey(c.stepKey));
    var modern = p.appVersion && (schema === SCHEMA || p.schema === SCHEMA) && hadKey;
    var from = null;
    var migrated = false;
    if (!modern) {
      if (version === "jarvis-vent-0.3" || schema === "jarvis-vent-constraints/1" || String(version).indexOf("jarvis-vent") === 0 || !p.appVersion) {
        from = "v1.0";
        migrated = true;
      }
    }
    var picked = pickKey(c, version);
    if (!hadKey) {
      c.stepKey = picked.key;
      migrated = true;
      if (!from) from = "v1.0";
    }
    var info = stepByKey(c.stepKey);
    var n = (c.step == null || c.step === "") ? null : +c.step;
    if (info) {
      if (c.stepKey === "system-concept" && (n === 3 || n === 4)) { /* keep the tool step: shafts or main lines */ }
      else if (n == null || isNaN(n) || keyFromNum(n) !== c.stepKey) c.step = info.num;
    }
    if (c.step == null || c.step === "") c.step = 0;
    cleanConcept(c);
    aliasRules(c, p.settings || {});
    p.appVersion = APP_VERSION;
    p.schema = SCHEMA;
    c.schema = SCHEMA;
    if (!p.gewerk) p.gewerk = "ventilation";
    if (!p.library || typeof p.library !== "object" || Array.isArray(p.library)) p.library = { userEntries: [], libVersion: "0.1" };
    if (!Array.isArray(p.library.userEntries)) p.library.userEntries = [];
    if (!p.library.libVersion) p.library.libVersion = "0.1";
    return { project: p, migrated: migrated && !modern, from: migrated && !modern ? (from || "v1.0") : null, stepKey: c.stepKey, num: c.step };
  }
  function userEdits(c) {
    var edits = 0;
    var be = c.bldgEdits || {};
    var walls = be.walls || {};
    var splitIds = {};
    for (var wst in walls) {
      var bag = walls[wst] || {};
      var add = bag.add || [];
      for (var i = 0; i < add.length; i++) {
        edits++;
        var a = add[i];
        var splits = (a && a.splits) || [];
        for (var s = 0; s < splits.length; s++) {
          var sp = splits[s] || {};
          var ids = sp.neu || [];
          for (var k = 0; k < ids.length; k++) splitIds[(sp.st || wst) + "#" + ids[k]] = 1;
        }
      }
      edits += (bag.del || []).length;
    }
    if (be.doors) edits += (be.doors.add || []).length + (be.doors.del || []).length;
    var geo = c.roomGeo || {};
    for (var gst in geo) {
      var gadd = (geo[gst] && geo[gst].add) || [];
      for (var j = 0; j < gadd.length; j++) {
        var ga = gadd[j];
        if (!ga || !ga.from || ga.from.length < 2) continue;
        if (splitIds[gst + "#" + ga.id]) continue;
        edits++;
      }
    }
    return edits;
  }
  function counts(p) {
    p = p || {};
    var c = p.constraints || {};
    var ducts = 0;
    var st = p.storeys || {};
    for (var k in st) ducts += Object.keys((st[k] && st[k].segs) || {}).length;
    var assigned = Object.keys(c.roomAssignment || {}).length;
    var rooms = p.storeyRooms != null ? p.storeyRooms : (p.buildingRooms || assigned);
    return {
      rooms: rooms,
      storey: p.activeStorey || "",
      ducts: ducts,
      ahus: (c.ahus || []).length,
      shafts: (c.shafts || []).filter(function (s) { return s && s.status !== "ignored"; }).length,
      edits: userEdits(c),
      comps: (c.compartments || []).length,
    };
  }
  function describe(p) {
    var c = (p && p.constraints) || {};
    var picked = pickKey(c, p && p.version);
    return { name: (p && p.project) || "Project", stepKey: picked.key, stepName: stepName(picked.key), counts: counts(p) };
  }

  var DB = "jarvis-mep";
  var STORE = "checkpoints";
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error("no IndexedDB")); return; }
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error("IndexedDB")); };
    });
  }
  function txDone(tx) {
    return new Promise(function (res, rej) {
      tx.oncomplete = function () { res(); };
      tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error || new Error("aborted")); };
    });
  }
  function cpList() {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var out = [];
        var tx = db.transaction(STORE, "readonly");
        var rq = tx.objectStore(STORE).openCursor();
        rq.onsuccess = function () {
          var cur = rq.result;
          if (cur) { out.push(cur.value); cur.continue(); }
        };
        tx.oncomplete = function () {
          out.sort(function (a, b) { return String(b.t || "").localeCompare(String(a.t || "")); });
          res(out);
        };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  function cpGet(id) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var rq = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
        rq.onsuccess = function () { res(rq.result || null); };
        rq.onerror = function () { rej(rq.error); };
      });
    });
  }
  function cpPut(rec) {
    return idb().then(function (db) {
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(rec);
      return txDone(tx).then(function () { return rec; });
    });
  }
  function cpDelete(id) {
    return idb().then(function (db) {
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      return txDone(tx);
    });
  }
  function cpRename(id, name) {
    return cpGet(id).then(function (rec) {
      if (!rec) return null;
      rec.name = name || rec.name;
      return cpPut(rec);
    });
  }

  try { document.title = "Jarvis MEP · " + APP_VERSION; } catch (e) { /* headless */ }
  try {
    var brand = document.querySelector("#top .brand small");
    if (brand) brand.textContent = APP_VERSION;
  } catch (e2) { /* headless */ }
  var css = document.createElement("style");
  css.textContent = "#startdlg .card{width:min(640px,calc(100vw - 28px))}#startdlg .cps{margin-top:8px}#startdlg .cprow,#cpbox .cprow{display:flex;gap:6px;align-items:center;padding:6px 0;border-top:1px solid #e6ebf1;font-size:12.5px}#startdlg .cprow b,#cpbox .cprow b{flex:1;font-weight:600}#startdlg .cprow button,#cpbox button.mini{font:inherit;font-size:12px;padding:3px 8px;border-radius:8px;border:1px solid #d5dbe3;background:#fff;cursor:pointer}#cpbox{position:fixed;left:50%;top:12%;transform:translateX(-50%);width:min(480px,calc(100% - 24px));z-index:94;background:#fff;border-radius:14px;box-shadow:0 16px 50px rgba(20,40,70,.28);padding:12px 14px;max-height:76vh;overflow:auto}";
  document.head.appendChild(css);

  window.__proj = {
    version: APP_VERSION,
    schema: SCHEMA,
    steps: STEPS,
    stepByKey: stepByKey,
    stepName: stepName,
    guideToKey: guideToKey,
    keyFromNum: keyFromNum,
    resolveStep: resolveStep,
    berlin: berlin,
    fileBase: fileBase,
    cleanConcept: cleanConcept,
    pickKey: pickKey,
    migrate: migrate,
    counts: counts,
    describe: describe,
    list: cpList,
    get: cpGet,
    put: cpPut,
    remove: cpDelete,
    rename: cpRename,
  };
})();
