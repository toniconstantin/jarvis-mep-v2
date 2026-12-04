/* Concept phase. The user designs; Jarvis only previews. Nothing is applied without Accept. */
(function () {
  if (!window.__BUILDING) return;
  const USES = [
    { id: "office", name: "Offices", color: "#2f7de1", test: (n) => /b[üu]ro|office|archiv/i.test(n) },
    { id: "meeting", name: "Meeting", color: "#7b3fe4", test: (n) => /besprech|meeting|konferenz|conference/i.test(n) },
    { id: "sanitary", name: "Sanitary", color: "#e0a106", test: (n) => /\bwc\b|sanit|dusch|toilet/i.test(n) },
    { id: "kitchen", name: "Kitchen", color: "#e5484d", test: (n) => /k[üu]che|kitchen|tea|pantry/i.test(n) },
    { id: "special", name: "Special", color: "#0e7490", test: (n) => /technik|elt|labor|server|aufzug|\bit\b/i.test(n) },
  ];

  const roomCache = new Map();
  let allCache = null;

  function J() {
    return window.__jarvisApi || window.jarvis;
  }
  function concept() {
    return J().concept;
  }
  function studio() {
    const c = concept();
    if (!c.studio) {
      c.studio = {
        variants: [],
        active: null,
        zones: null,
        pending: null,
        markers: [],
        ranges: {},
        span: { low: 0.8, high: 1.2 },
        intakeMinM: 10,
        maintM: 1,
        insulMm: 40,
      };
    }
    return c.studio;
  }
  function mutate(fn) {
    if (typeof window.jarvisMutate === "function") window.jarvisMutate(fn);
    else fn();
  }

  function storeyIds() {
    return [...document.querySelectorAll("script[id^='storey-']")].map((n) => n.id.slice(7));
  }
  function storeyData(id) {
    if (roomCache.has(id)) return roomCache.get(id);
    const node = document.getElementById("storey-" + id);
    if (!node) return null;
    try {
      const data = JSON.parse(node.textContent);
      roomCache.set(id, data);
      return data;
    } catch {
      return null;
    }
  }
  function allRooms() {
    if (allCache) return allCache;
    const out = [];
    for (const id of storeyIds()) {
      const data = storeyData(id);
      if (!data) continue;
      for (const room of data.rooms || []) out.push({ st: id, ...room });
    }
    allCache = out;
    return out;
  }
  function useOf(name) {
    return USES.find((u) => u.test(name || "")) || null;
  }
  function settings() {
    return (J().project && J().project.settings) || {};
  }
  function rules() {
    return (concept().airQuantities && concept().airQuantities.rules) || {};
  }
  function roomKey(room) {
    return room.st + "|" + (room.no || room.id);
  }
  function ruleSz() {
    const c = concept();
    return (c && c.rules && c.rules.sz) || {};
  }
  function quietRoom(room) {
    const aq = (concept() && concept().airQuantities) || {};
    const key = roomKey(room);
    const spec = aq.roomSpecs && aq.roomSpecs[key];
    if (spec && spec.sys === "none") return true;
    const rules = (concept() && concept().rules) || {};
    const rm = rules.roomMethod && rules.roomMethod[key];
    if (rm && rm.m === "none") return true;
    return false;
  }
  function baseFlow(room) {
    if (quietRoom(room)) return { qSup: 0, qEta: 0 };
    const spec = +rules().officeSpecific;
    if (!(spec > 0)) return { qSup: 0, qEta: 0 };
    const q = (room.area || 0) * spec;
    if (room.needs === "extract") return { qSup: 0, qEta: q };
    if (room.needs === "supply" || room.needs === "both") return { qSup: q, qEta: room.needs === "both" ? q : 0 };
    return { qSup: 0, qEta: 0 };
  }
  function roomBand(room) {
    const own = studio().ranges[roomKey(room)];
    const base = baseFlow(room);
    const q = Math.max(base.qSup, base.qEta);
    const span = studio().span || { low: 0.8, high: 1.2 };
    if (own && (own.min != null || own.max != null) && (own.min !== 0 || own.max !== 0)) {
      const lo = own.min != null && own.min !== "" ? +own.min : q * span.low;
      const hi = own.max != null && own.max !== "" ? +own.max : q * span.high;
      return { q, lo, hi, own: true };
    }
    if (own && (own.pmin != null || own.pmax != null)) {
      const m2p = rules().m2PerPerson || 10;
      const dp = Math.max(1, Math.round((room.area || 0) / m2p));
      const pLo = own.pmin != null && own.pmin !== "" ? +own.pmin : dp;
      const pHi = own.pmax != null && own.pmax !== "" ? +own.pmax : dp;
      return { q, lo: (q * pLo) / dp, hi: (q * pHi) / dp, own: true, persons: [pLo, pHi] };
    }
    return { q, lo: q * (+span.low || 0), hi: q * (+span.high || 1), own: false };
  }

  function psat(t) {
    return 610.94 * Math.exp((17.625 * t) / (t + 243.04));
  }
  function humidityG(t, phi) {
    return (622 * phi * psat(t)) / (101325 - phi * psat(t));
  }
  function enthalpy(t, xG) {
    return 1.006 * t + (xG / 1000) * (2501 + 1.86 * t);
  }
  function loads(qM3h) {
    const V = Math.max(0, qM3h);
    const m = (1.2 * V) / 3600;
    const xW = humidityG(-12, 0.9);
    const tAfter = -12 + 0.75 * (22 - -12);
    const heat = m * (enthalpy(20, xW) - enthalpy(Math.min(tAfter, 20), xW));
    const xS = humidityG(29, 0.45);
    const tHr = 29 - 0.75 * (29 - 26);
    const xCoil = Math.min(xS, humidityG(15, 0.95));
    const cool = m * (enthalpy(tHr, xS) - enthalpy(15, xCoil));
    const xSup = humidityG(20, 0.4);
    const hum = m * Math.max(0, (xSup - xW) / 1000) * 2501;
    return { V, heat, cool, hum };
  }

  function dimsOf(ahu) {
    try {
      return J().v7.ahuDims(ahu.id);
    } catch {
      return null;
    }
  }

  function ahuServes(ahu) {
    const id = ahu.id;
    const zones = studio().zones || [];
    const fromZones = zones.filter((z) => z.ahuId === id).flatMap((z) => z.rooms);
    if (fromZones.length) return fromZones;
    const ra = concept().roomAssignment || {};
    const raE = concept().roomAssignmentEta || {};
    return allRooms().filter((r) => ra[roomKey(r)] === id || raE[roomKey(r)] === id);
  }

  function bandFor(ahu) {
    const d = dimsOf(ahu);
    const engine = d ? Math.max(d.qSup || 0, d.qEta || 0, d.Q || 0) : 0;
    const span = studio().span || { low: 0.8, high: 1.2 };
    const rooms = ahuServes(ahu);
    const only = (concept().ahus || []).length === 1;
    const pool = rooms.length ? rooms : only ? allRooms().filter((r) => roomBand(r).own) : [];
    let lo = engine * (+span.low || 0);
    let hi = engine * (+span.high || 1);
    for (const room of pool) {
      const b = roomBand(room);
      if (!b.own && rooms.length) continue;
      if (!b.own) continue;
      lo += b.lo - b.q * span.low;
      hi += b.hi - b.q * span.high;
    }
    if (engine <= 0 && pool.length) {
      lo = 0;
      hi = 0;
      let q = 0;
      for (const room of pool) {
        const b = roomBand(room);
        lo += b.lo;
        hi += b.hi;
        q += b.q;
      }
      return { q, lo, hi };
    }
    return { q: engine, lo: Math.max(0, lo), hi: Math.max(0, hi) };
  }

  function perStorey(shaft) {
    const loadsMap = J().shaftLoads || {};
    const L = loadsMap[shaft.id] || {};
    const per = L.perStorey || {};
    const vmax = window.__kcVelFor ? (+window.__kcVelFor("main") || 6) : 6;
    const list = shaft.storeys && shaft.storeys.length ? shaft.storeys : Object.keys(per);
    return list.map((st) => {
      const p = per[st] || { qSup: 0, qEta: 0 };
      const q = Math.max(p.qSup || 0, p.qEta || 0);
      const area = shaft.areaM2 || L.areaM2 || 0;
      const vel = area > 0 ? q / 3600 / area : vmax;
      const util = area > 0 ? q / 3600 / vmax / area : null;
      return { st, qSup: p.qSup || 0, qEta: p.qEta || 0, vel, util };
    });
  }

  function spaceRows() {
    const st = studio();
    const c = concept();
    const set = settings();
    const insul = ((+st.insulMm || 40) * 2) / 1000;
    const hanger = 0.05;
    const ahus = (c.ahus || []).map((a) => {
      const d = dimsOf(a);
      const maint = a.maint && a.maint.depthM != null ? +a.maint.depthM : +st.maintM || 1;
      const L = d ? d.L : 0;
      const W = d ? d.W : 0;
      const H = d ? d.H : 0;
      const band = bandFor(a);
      const q = band.q;
      const plant = L * (W + maint);
      return {
        id: a.id,
        name: a.name,
        storey: a.storey,
        x: a.x,
        y: a.y,
        L,
        W,
        H,
        maint,
        plant,
        q,
        band,
        ld: loads(q),
        ldHi: loads(band.hi),
      };
    });
    const loadsMap = J().shaftLoads || {};
    const shafts = (c.shafts || [])
      .filter((s) => s.status !== "ignored")
      .map((s) => {
        const L = loadsMap[s.id] || {};
        const req = L.reqM2 || 0;
        const area = s.areaM2 || L.areaM2 || 0;
        const util = area > 0 ? req / area : req > 0 ? Infinity : 0;
        return { id: s.id, name: s.name, req, area, util, per: perStorey(s) };
      });
    const voids = storeyIds().map((id) => {
      const data = storeyData(id);
      const voidM = data && data.levels ? +data.levels.ceiling_void : null;
      let q = 0;
      for (const room of (data && data.rooms) || []) q += baseFlow({ st: id, ...room }).qSup;
      const vmax = set.vmax || 5;
      const maxW = set.maxW || 2;
      const ductH = set.ductH || 0.25;
      const area = q > 0 ? q / 3600 / vmax : 0;
      const flatH = Math.max(ductH, maxW > 0 ? area / maxW : 0);
      const compactH = Math.max(ductH, Math.sqrt(area));
      const need = flatH + insul + hanger;
      const needCompact = compactH + insul + hanger;
      const tight = voidM != null && q > 0 && need > voidM + 1e-6;
      const flatOnly = voidM != null && q > 0 && !tight && needCompact > voidM + 1e-6;
      return { id, voidM, q, ductH: flatH, need, needCompact, tight, flatOnly };
    });
    const markers = st.markers || [];
    let short = null;
    for (const a of markers.filter((m) => m.role === "ODA")) {
      for (const b of markers.filter((m) => m.role === "EHA")) {
        if (a.storey !== b.storey) continue;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < (+st.intakeMinM || 10) && (!short || dist < short.d)) short = { d: dist, a, b };
      }
    }
    return { ahus, shafts, voids, short, markers };
  }

  function metrics() {
    const sp = spaceRows();
    const c = concept();
    let main = 0;
    for (const t of c.trunks || []) {
      const pts = t.pts || [];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        main += Math.hypot((b[0] ?? b.x) - (a[0] ?? a.x), (b[1] ?? b.y) - (a[1] ?? a.y));
      }
    }
    const plant = sp.ahus.reduce((s, a) => s + a.plant, 0);
    const shaft = sp.shafts.reduce((s, a) => s + (a.req || 0), 0);
    const q = sp.ahus.reduce((s, a) => s + a.q, 0) || sp.voids.reduce((s, v) => s + v.q, 0);
    const V = q / 3600;
    const index = Math.min(main, 180);
    const dp = 900 + index * 2.2 + (sp.ahus.length > 1 ? 120 : 0);
    const fanW = V > 0 ? (V * dp) / 0.7 : 0;
    const sfp = V > 0 ? fanW / V : 0;
    const cost = q * 8 + main * 180 + shaft * 2500 + plant * 450;
    const where =
      sp.ahus.map((a) => `${a.name} @ ${a.storey || "?"} (${n1(a.x)}, ${n1(a.y)})`).join("; ") || "no AHU";
    return { plant, shaft, main, q, sfp, fanKw: fanW / 1000, cost, where };
  }

  function logDecision(text, reason, affected) {
    const c = concept();
    if (!c.decisions) c.decisions = [];
    const n = c.decisions.reduce((m, d) => Math.max(m, parseInt(String(d.id).replace(/\D/g, ""), 10) || 0), 0) + 1;
    c.decisions.push({
      id: "D" + n,
      t: new Date().toISOString(),
      text: String(text).slice(0, 180),
      reason: reason || "",
      source: "user",
      storey: J().activeSt,
      calls: [],
      affected: affected || {},
    });
  }

  function proposeZones() {
    const groups = USES.map((u) => ({ id: u.id, name: u.name, color: u.color, ahuId: "", rooms: [] }));
    for (const room of allRooms()) {
      const use = useOf(room.name);
      if (!use) continue;
      groups.find((g) => g.id === use.id).rooms.push({
        st: room.st,
        no: room.no || room.id,
        name: room.name,
        area: room.area,
        needs: room.needs,
      });
    }
    studio().pending = { groups: groups.filter((g) => g.rooms.length), at: Date.now() };
  }
  function acceptZones() {
    const p = studio().pending;
    if (!p) return;
    mutate(() => {
      studio().zones = JSON.parse(JSON.stringify(p.groups));
      studio().pending = null;
      logDecision(
        "Use zones accepted: " + studio().zones.map((g) => g.name + " (" + g.rooms.length + ")").join(", "),
        "Grouped by room use. Shared AHU until a zone is given its own unit.",
        { kind: "zones" },
      );
    });
    tint();
  }
  function rejectZones() {
    studio().pending = null;
  }

  function meshes() {
    if (typeof window.jarvisRooms === "function") {
      try {
        return window.jarvisRooms() || [];
      } catch {
        return [];
      }
    }
    return window.__jarvisRooms || [];
  }
  function tint() {
    const st = (window.jarvis && window.jarvis.concept && window.jarvis.concept.studio) || null;
    const zones = st && st.zones;
    const list = meshes();
    if (!list.length) return;
    const map = new Map();
    if (zones) {
      for (const g of zones) for (const r of g.rooms) map.set(String(r.no), g.color);
    }
    for (const mesh of list) {
      const room = mesh.userData && mesh.userData.room;
      if (!room || !mesh.material || !mesh.material.color) continue;
      const hit = map.get(String(room.no || room.id));
      if (!mesh.userData._zoneBase && mesh.material.color.getHexString) {
        mesh.userData._zoneBase = "#" + mesh.material.color.getHexString();
      }
      if (hit) {
        mesh.material.color.set(hit);
        mesh.material.opacity = 0.78;
        mesh.material.transparent = true;
        mesh.userData._zoneTint = 1;
      } else if (mesh.userData._zoneTint && mesh.userData._zoneBase) {
        mesh.material.color.set(mesh.userData._zoneBase);
        mesh.material.opacity = 1;
        mesh.material.transparent = false;
        mesh.userData._zoneTint = 0;
      }
    }
  }

  function snapshot(name) {
    let item;
    mutate(() => {
      const c = concept();
      const st = studio();
      item = {
        id: "V" + Date.now().toString(36),
        name: name || (st.variants.length === 0 ? "Variant B" : "Variant " + String.fromCharCode(67 + st.variants.length - 1)),
        date: new Date().toISOString(),
        ahus: JSON.parse(JSON.stringify(c.ahus || [])),
        shafts: JSON.parse(JSON.stringify(c.shafts || [])),
        zones: JSON.parse(JSON.stringify(c.zones || {})),
        trunks: JSON.parse(JSON.stringify(c.trunks || [])),
        roomAssignment: JSON.parse(JSON.stringify(c.roomAssignment || {})),
        roomAssignmentEta: JSON.parse(JSON.stringify(c.roomAssignmentEta || {})),
        useZones: JSON.parse(JSON.stringify(st.zones || null)),
        markers: JSON.parse(JSON.stringify(st.markers || [])),
        ranges: JSON.parse(JSON.stringify(st.ranges || {})),
        metrics: metrics(),
      };
      st.variants.push(item);
      logDecision("Variant saved: " + item.name, "Concept alternative kept for comparison. The working model stays as it is.", {
        kind: "variant",
        id: item.id,
      });
    });
    return item;
  }
  function activate(id) {
    const v = studio().variants.find((x) => x.id === id);
    if (!v) return;
    mutate(() => {
      const c = concept();
      c.ahus = JSON.parse(JSON.stringify(v.ahus));
      c.shafts = JSON.parse(JSON.stringify(v.shafts));
      c.zones = JSON.parse(JSON.stringify(v.zones));
      c.trunks = JSON.parse(JSON.stringify(v.trunks));
      c.roomAssignment = JSON.parse(JSON.stringify(v.roomAssignment));
      c.roomAssignmentEta = JSON.parse(JSON.stringify(v.roomAssignmentEta));
      const st = studio();
      st.zones = v.useZones ? JSON.parse(JSON.stringify(v.useZones)) : null;
      st.markers = JSON.parse(JSON.stringify(v.markers || []));
      st.ranges = JSON.parse(JSON.stringify(v.ranges || {}));
      st.active = id;
      logDecision("Active variant: " + v.name, "Chosen concept. Other variants stay saved.", { kind: "variant", id: v.id });
    });
    tint();
  }

  function money(n) {
    return Math.round(n || 0).toLocaleString("de-DE") + " €";
  }
  function n1(n) {
    if (n == null || !isFinite(n)) return "—";
    return (+n).toLocaleString("de-DE", { maximumFractionDigits: 1 });
  }
  function n2(n) {
    if (n == null || !isFinite(n)) return "—";
    return (+n).toLocaleString("de-DE", { maximumFractionDigits: 2 });
  }
  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"]/g, function (c) {
      if (c === "&") return "\u0026amp;";
      if (c === "<") return "\u0026lt;";
      if (c === ">") return "\u0026gt;";
      return "\u0026quot;";
    });
  }

  let tab = "space";
  function shell() {
    let root = document.getElementById("cstudio");
    if (root) return root;
    const style = document.createElement("style");
    style.textContent = `
#cstudio{position:absolute;top:12px;right:12px;bottom:96px;width:400px;max-height:none;z-index:8;display:none;flex-direction:column;padding:0;overflow:hidden}
#cstudio.on{display:flex;animation:cst-in .22s cubic-bezier(0.22,1,0.36,1)}
body.jopen #cstudio{right:444px}
body.copen #checks{right:424px;width:300px}
body.copen #legend{right:424px}
body.jopen.copen #checks,body.jopen.copen #legend{display:none!important}
@keyframes cst-in{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#cstudio.on{animation:none}}
#cstudio .ch{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #edf0f4}
#cstudio .ch b{font-size:13px;font-weight:700;letter-spacing:-0.01em}
#cstudio .ch .sub{display:block;font-weight:500;color:#6b7686;font-size:11px;margin-top:1px}
#cstudio .ch .sp{flex:1}
#cstudio .tabs{display:flex;gap:2px;padding:6px;background:#f4f6f8;border-bottom:1px solid #edf0f4}
#cstudio .tabs button{flex:1;background:transparent;color:#5b6673;border-radius:7px;font-size:11.5px;font-weight:600;padding:5px 2px}
#cstudio .tabs button.on{background:#fff;color:#1b2430;box-shadow:0 1px 2px rgba(20,40,70,.08)}
#cstudio .cb{overflow:auto;padding:8px 12px 14px;font-size:12px;flex:1}
#cstudio table{width:100%;border-collapse:collapse;font-size:11.5px;font-variant-numeric:tabular-nums}
#cstudio td,#cstudio th{padding:4px 4px;text-align:right;border-bottom:1px solid #f0f2f5;vertical-align:top}
#cstudio td:first-child,#cstudio th:first-child{text-align:left}
#cstudio th{color:#6b7686;font-weight:600;position:sticky;top:0;background:rgba(255,255,255,.96)}
#cstudio .warn{background:#fff3e0;color:#9a4b00;border-radius:7px;padding:6px 8px;margin:6px 0}
#cstudio .bad{background:#fdeced;color:#a3262b;border-radius:7px;padding:6px 8px;margin:6px 0}
#cstudio tr.hot td{background:#fdeced;color:#a3262b}
#cstudio .card{border:1px solid #e3e8ef;border-radius:8px;padding:8px 10px;margin:8px 0}
#cstudio .sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:middle}
#cstudio input,#cstudio select{font:inherit;padding:3px 6px;border:1px solid #cfd6df;border-radius:6px;background:#fff}
#cconcept.on{background:#1b2430;color:#fff}
#creport{position:fixed;inset:0;background:#fff;z-index:40;display:none;overflow:auto;padding:36px 48px;color:#1b2430}
#creport.on{display:block}
#creport h1{margin:0 0 4px;font-size:22px;font-weight:650;letter-spacing:-0.02em}
#creport h2{margin:22px 0 8px;font-size:14px;font-weight:650}
#creport table{border-collapse:collapse;width:100%;font-size:12.5px;font-variant-numeric:tabular-nums}
#creport td,#creport th{border-bottom:1px solid #e3e8ef;padding:4px 8px;text-align:right}
#creport td:first-child,#creport th:first-child{text-align:left}
@media print{
  body *{visibility:hidden}
  #creport,#creport *{visibility:visible}
  #creport{display:block!important;position:absolute;inset:0;overflow:visible}
  .noprint{display:none!important}
}`;
    document.head.appendChild(style);
    root = document.createElement("div");
    root.id = "cstudio";
    root.className = "panel";
    document.body.appendChild(root);
    const report = document.createElement("div");
    report.id = "creport";
    document.body.appendChild(report);
    const top = document.getElementById("top");
    if (top && !document.getElementById("cconcept")) {
      const b = document.createElement("button");
      b.id = "cconcept";
      b.className = "ib wide";
      b.textContent = "Air";
      b.title = "Rough supply and extract. Nothing is applied until Accept.";
      b.onclick = () => {
        root.classList.toggle("on");
        b.classList.toggle("on", root.classList.contains("on"));
        document.body.classList.toggle("copen", root.classList.contains("on"));
        if (root.classList.contains("on")) paint();
      };
      const anchor = document.getElementById("jarvisbtn");
      if (anchor && anchor.nextSibling) top.insertBefore(b, anchor.nextSibling);
      else top.appendChild(b);
    }
    return root;
  }

  function paint() {
    const root = shell();
    const st = studio();
    const sp = spaceRows();
    const cur = metrics();
    const tabs = [
      ["space", "Space"],
      ["variants", "Variants"],
      ["zones", "Zones"],
      ["shafts", "Shafts"],
      ["log", "Decisions"],
    ];
    let body = "";
    if (tab === "space") body = spaceHtml(sp, st);
    else if (tab === "variants") body = variantHtml(cur, st);
    else if (tab === "zones") body = zoneHtml(st);
    else if (tab === "shafts") body = shaftHtml(sp, st);
    else body = decisionHtml();
    root.innerHTML = `<div class="ch"><div><b>Air volumes</b><span class="sub">Rough supply / extract. Nothing is applied until Accept</span></div><span class="sp"></span><button class="mini go" id="cst-report">Report</button><button class="mini" id="cst-x" title="Close">✕</button></div>
      <div class="tabs">${tabs.map(([id, label]) => `<button type="button" class="${tab === id ? "on" : ""}" data-tab="${id}">${label}</button>`).join("")}</div>
      <div class="cb">${body}</div>`;
    root.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => {
      tab = b.dataset.tab;
      paint();
    }));
    root.querySelector("#cst-x").onclick = () => {
      root.classList.remove("on");
      document.body.classList.remove("copen");
      const btn = document.getElementById("cconcept");
      if (btn) btn.classList.remove("on");
    };
    root.querySelector("#cst-report").onclick = openReport;
    bind(root);
    injectAhuLoads(sp);
  }

  function spaceHtml(sp, st) {
    const ahu =
      sp.ahus
        .map((a) => {
          const ld = a.ld;
          return `<div class="card"><b>${escapeHtml(a.name)}</b> <span class="muted">${escapeHtml(a.storey || "")}</span>
        <div>Footprint ${n2(a.L)} × ${n2(a.W)} × ${n2(a.H)} m + maintenance ${n2(a.maint)} m → <b>${n2(a.plant)} m²</b></div>
        <div>Air ${n1(a.q)} m³/h <span class="muted">range ${n1(a.band.lo)}–${n1(a.band.hi)}</span></div>
        <div>Rough load: heat ${n1(ld.heat)} kW · cool ${n1(ld.cool)} kW · humidify ${n1(ld.hum)} kW</div></div>`;
        })
        .join("") || `<div class="muted">No AHU yet. Place one (A). The footprint includes the maintenance strip.</div>`;
    const hard = sp.voids.filter((v) => v.tight);
    const soft = sp.voids.filter((v) => v.flatOnly);
    const voidWarn = hard.length
      ? `<div class="bad">Void too small even with a flat main: ${hard
          .slice(0, 4)
          .map((v) => `${v.id} needs ${n2(v.need)} m, void ${n2(v.voidM)} m`)
          .join("; ")}.</div>`
      : "";
    const voidSoft = soft.length
      ? `<div class="warn">${soft.length} storey void(s) only fit the main if it is flattened to max width: ${soft
          .slice(0, 4)
          .map((v) => `${v.id} compact ${n2(v.needCompact)} m > void ${n2(v.voidM)} m`)
          .join("; ")}.</div>`
      : hard.length
        ? ""
        : `<div class="muted">Ceiling voids fit a flat main (duct + insulation + clearance) on every storey.</div>`;
    const shaftWarn = sp.shafts.filter((s) => s.util > 1);
    const sh = shaftWarn.length
      ? `<div class="bad">${shaftWarn.map((s) => `${escapeHtml(s.name)}: needs ${n2(s.req)} m², has ${n2(s.area)} m²`).join("; ")}</div>`
      : "";
    const noShaft = sp.shafts.length
      ? ""
      : `<div class="warn">No shaft yet — free riser area is not reserved.</div>`;
    return `${ahu}
      <div class="card"><b>Shaft free area</b>${noShaft}${sh}
        ${
          sp.shafts.length
            ? `<table><tr><th>Shaft</th><th>Need m²</th><th>Has m²</th><th>%</th></tr>${sp.shafts
                .map(
                  (s) =>
                    `<tr class="${s.util > 1 ? "hot" : ""}"><td>${escapeHtml(s.name)}</td><td>${n2(s.req)}</td><td>${n2(s.area)}</td><td>${isFinite(s.util) ? Math.round(s.util * 100) : "—"}</td></tr>`,
                )
                .join("")}</table>`
            : ""
        }
      </div>
      <div class="card"><b>Ceiling void</b>${voidWarn}${voidSoft}
        <table><tr><th>Storey</th><th>m³/h</th><th>Flat</th><th>Compact</th><th>Void</th></tr>
        ${sp.voids
          .filter((v) => v.q > 0)
          .map(
            (v) =>
              `<tr class="${v.tight ? "hot" : ""}"><td>${v.id}</td><td>${n1(v.q)}</td><td>${n2(v.need)}</td><td>${n2(v.needCompact)}</td><td>${n2(v.voidM)}</td></tr>`,
          )
          .join("")}</table>
        <div class="muted">Flat = main at max width. Compact = near-square main. Both plus insulation and 50 mm clearance. Rough.</div>
      </div>
      <div class="card"><b>Airflow range</b>
        <div class="muted">Global span, or one room by number. Persons scale that room's flow. The AHU range follows.</div>
        <label>Low <input id="cst-lo" type="number" step="0.05" value="${st.span.low}" style="width:64px"></label>
        <label>High <input id="cst-hi" type="number" step="0.05" value="${st.span.high}" style="width:64px"></label>
        <div style="margin-top:6px">Room <input id="cst-rk" placeholder="04-007" style="width:78px">
          <input id="cst-qmin" type="number" placeholder="m³/h min" style="width:78px">
          <input id="cst-qmax" type="number" placeholder="m³/h max" style="width:78px"></div>
        <div style="margin-top:4px">Persons
          <input id="cst-pmin" type="number" placeholder="min" style="width:64px">
          <input id="cst-pmax" type="number" placeholder="max" style="width:64px">
          <button class="mini" id="cst-setr">Set</button></div>
      </div>
      <label>Maintenance strip m <input id="cst-maint" type="number" step="0.1" value="${st.maintM}" style="width:64px"></label>
      <label style="margin-left:8px">Insulation mm <input id="cst-ins" type="number" step="5" value="${st.insulMm}" style="width:64px"></label>`;
  }

  function variantHtml(cur, st) {
    const rows = [`<tr><td><b>Current</b><div class="muted">${escapeHtml(cur.where)}</div></td><td>${n1(cur.plant)}</td><td>${n2(cur.shaft)}</td><td>${n1(cur.main)}</td><td>${n1(cur.sfp)}</td><td>${n2(cur.fanKw)}</td><td>${money(cur.cost)}</td></tr>`];
    for (const v of st.variants) {
      const m = v.metrics || {};
      const on = st.active === v.id ? " (loaded)" : "";
      rows.push(
        `<tr><td><button class="mini" data-act="${v.id}">${escapeHtml(v.name)}${on}</button><div class="muted">${escapeHtml(m.where || "")}</div></td><td>${n1(m.plant)}</td><td>${n2(m.shaft)}</td><td>${n1(m.main)}</td><td>${n1(m.sfp)}</td><td>${n2(m.fanKw)}</td><td>${money(m.cost)}</td></tr>`,
      );
    }
    return `<p class="muted">Current is variant A. Duplicate stores a copy (B, C, …) and leaves the model editable. Load a copy to make it active; the others stay saved. Ctrl+Z undoes the load. Figures are rough.</p>
      <table><tr><th></th><th>Plant m²</th><th>Shaft m²</th><th>Mains m</th><th>SFP</th><th>Fan kW</th><th>Cost</th></tr>${rows.join("")}</table>
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
        <input id="cst-vname" placeholder="Name, optional" style="flex:1">
        <button class="mini go" id="cst-dup">Duplicate</button>
      </div>`;
  }

  function zoneHtml(st) {
    const pending = st.pending;
    const zones = pending ? pending.groups : st.zones;
    const head = pending
      ? `<div class="warn">Proposal only — rooms are not recoloured until you accept.</div><div style="display:flex;gap:6px"><button class="mini go" id="cst-acc">Accept</button><button class="mini" id="cst-rej">Reject</button></div>`
      : `<button class="mini" id="cst-prop">Propose zoning by use</button>`;
    const list = (zones || [])
      .map((g) => {
        const area = g.rooms.reduce((s, r) => s + (r.area || 0), 0);
        let q = 0;
        for (const r of g.rooms) q += roomBand(r).q;
        const ahu = (concept().ahus || [])
          .map((a) => `<option value="${a.id}" ${g.ahuId === a.id ? "selected" : ""}>${escapeHtml(a.name)}</option>`)
          .join("");
        return `<div class="card"><b><i class="sw" style="background:${g.color}"></i>${escapeHtml(g.name)}</b>
          <div>${g.rooms.length} rooms · ${n1(area)} m² · ${n1(q)} m³/h</div>
          ${pending ? "" : `<label>AHU <select data-zahu="${g.id}"><option value="">shared / later</option>${ahu}</select></label>`}
        </div>`;
      })
      .join("");
    return head + (list || `<div class="muted">No zones yet. Propose a zoning, then Accept. Colours show in plan and 3D.</div>`);
  }

  function shaftHtml(sp, st) {
    const rows = sp.shafts
      .map((s) => {
        if (!s.per.length) return `<tr><td>${escapeHtml(s.name)}</td><td colspan="5" class="muted">no storeys on this shaft</td></tr>`;
        return s.per
          .map((p) => {
            const hot = (p.util != null && p.util > 0.7) || p.vel > ((window.__kcVelFor ? +window.__kcVelFor("main") : 6) || 6) + 0.05;
            return `<tr class="${hot ? "hot" : ""}"><td>${escapeHtml(s.name)}</td><td>${p.st}</td><td>${n1(p.qSup)}</td><td>${n1(p.qEta)}</td><td>${n1(p.vel)}</td><td>${p.util == null ? "—" : Math.round(p.util * 100) + "%"}</td></tr>`;
          })
          .join("");
      })
      .join("");
    const marks = (st.markers || [])
      .map(
        (m) =>
          `<div>${m.role} ${escapeHtml(m.storey)} · ${n1(m.x)}, ${n1(m.y)} <button class="mini" data-delm="${m.id}">✕</button></div>`,
      )
      .join("");
    const flag = sp.short
      ? `<div class="bad">Intake and exhaust ${n1(sp.short.d)} m apart on ${escapeHtml(sp.short.a.storey)} — closer than ${st.intakeMinM} m (short-circuit).</div>`
      : `<div class="muted">No intake/exhaust pair inside the limit.</div>`;
    return `<table><tr><th>Shaft</th><th>Storey</th><th>ZUL</th><th>ABL</th><th>v m/s</th><th>Fill</th></tr>${rows || `<tr><td colspan="6" class="muted">Place a shaft (A, shaft mode) to see risers.</td></tr>`}</table>
      <div class="card"><b>Outdoor air / exhaust</b>${flag}
        <div>Min distance m <input id="cst-dmin" type="number" step="0.5" value="${st.intakeMinM}" style="width:64px"></div>
        <div style="margin-top:4px">${marks}</div>
        <button class="mini" id="cst-oda">Intake at view centre</button>
        <button class="mini" id="cst-eha">Exhaust at view centre</button>
      </div>`;
  }

  function decisionHtml() {
    const rows = [...(concept().decisions || [])].reverse();
    return (
      `<div class="muted" style="margin-bottom:6px">Accepted suggestions land here. Edit the reason in place. The same list is in the concept report.</div>
      <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px">
        <input id="cst-dt" placeholder="Decision, e.g. Shaft 2 serves ZUL-1" style="flex:1;min-width:140px">
        <input id="cst-dr" placeholder="Reason" style="flex:1;min-width:90px">
        <button class="mini" id="cst-dadd">Add</button></div>` +
      (rows
        .map(
          (d) => `<div class="card"><b>${escapeHtml(d.id)}</b> <span class="muted">${new Date(d.t).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
        <div>${escapeHtml(d.text)}</div>
        <div><input data-reason="${escapeHtml(d.id)}" value="${escapeHtml(d.reason || "")}" placeholder="reason" style="width:100%"></div></div>`,
        )
        .join("") || `<div class="muted">No decisions yet.</div>`)
    );
  }

  function bind(root) {
    const st = studio();
    const on = (id, fn) => {
      const n = root.querySelector(id);
      if (n) n.onclick = fn;
    };
    on("#cst-prop", () => {
      proposeZones();
      paint();
    });
    on("#cst-acc", () => {
      acceptZones();
      paint();
    });
    on("#cst-rej", () => {
      rejectZones();
      paint();
    });
    on("#cst-dup", () => {
      const name = root.querySelector("#cst-vname").value.trim();
      snapshot(name);
      paint();
    });
    on("#cst-setr", () => {
      const no = root.querySelector("#cst-rk").value.trim();
      if (!no) return;
      const room = allRooms().find((r) => String(r.no) === no);
      const key = (room ? room.st : J().activeSt) + "|" + no;
      const qmin = root.querySelector("#cst-qmin").value;
      const qmax = root.querySelector("#cst-qmax").value;
      const pmin = root.querySelector("#cst-pmin").value;
      const pmax = root.querySelector("#cst-pmax").value;
      mutate(() => {
        const rec = {};
        if (qmin !== "") rec.min = +qmin;
        if (qmax !== "") rec.max = +qmax;
        if (pmin !== "") rec.pmin = +pmin;
        if (pmax !== "") rec.pmax = +pmax;
        st.ranges[key] = rec;
        logDecision("Airflow range " + no, "Room min/max feeds the AHU range. Rough.", { kind: "room", id: no });
      });
      paint();
    });
    on("#cst-oda", () => placeMarker("ODA"));
    on("#cst-eha", () => placeMarker("EHA"));
    on("#cst-dadd", () => {
      const t = root.querySelector("#cst-dt").value.trim();
      const r = root.querySelector("#cst-dr").value.trim();
      if (!t) return;
      mutate(() => logDecision(t, r));
      paint();
    });
    const num = (sel, key) => {
      const el = root.querySelector(sel);
      if (!el) return;
      el.onchange = () => {
        mutate(() => {
          st[key] = +el.value;
        });
        paint();
      };
    };
    const lo = root.querySelector("#cst-lo");
    const hi = root.querySelector("#cst-hi");
    if (lo)
      lo.onchange = () => {
        mutate(() => {
          st.span.low = +lo.value;
        });
        paint();
      };
    if (hi)
      hi.onchange = () => {
        mutate(() => {
          st.span.high = +hi.value;
        });
        paint();
      };
    num("#cst-maint", "maintM");
    num("#cst-ins", "insulMm");
    const dmin = root.querySelector("#cst-dmin");
    if (dmin)
      dmin.onchange = () => {
        mutate(() => {
          st.intakeMinM = +dmin.value;
        });
        paint();
      };
    root.querySelectorAll("[data-act]").forEach((b) => (b.onclick = () => {
      activate(b.dataset.act);
      paint();
    }));
    root.querySelectorAll("[data-zahu]").forEach((s) => (s.onchange = () => {
      mutate(() => {
        const g = (st.zones || []).find((z) => z.id === s.dataset.zahu);
        if (!g) return;
        g.ahuId = s.value;
        const name = (concept().ahus || []).find((a) => a.id === s.value);
        logDecision(g.name + " → " + (name ? name.name : "shared AHU"), "Zone air-handling choice.", {
          kind: "zone",
          id: g.id,
        });
      });
      paint();
    }));
    root.querySelectorAll("[data-reason]").forEach((inp) => (inp.onchange = () => {
      const d = (concept().decisions || []).find((x) => x.id === inp.dataset.reason);
      if (d) d.reason = inp.value;
    }));
    root.querySelectorAll("[data-delm]").forEach((b) => (b.onclick = () => {
      mutate(() => {
        st.markers = st.markers.filter((m) => m.id !== b.dataset.delm);
      });
      paint();
    }));
  }

  function placeMarker(role) {
    let x = 0;
    let y = 0;
    try {
      const t = J().v8.camTarget();
      x = t[0];
      y = t[1];
    } catch {
      /* view centre unavailable */
    }
    mutate(() => {
      studio().markers.push({ id: role + Date.now().toString(36), role, storey: J().activeSt, x, y });
      logDecision(
        (role === "ODA" ? "Outdoor-air intake" : "Exhaust outlet") + " placed on " + J().activeSt,
        "Concept terminal. Move the view and place the other one to check the short-circuit distance.",
        { kind: role },
      );
    });
    tab = "shafts";
    paint();
  }

  function injectAhuLoads(sp) {
    const ed = document.getElementById("ahued");
    if (!ed || ed.style.display === "none") return;
    let box = document.getElementById("cst-loads");
    if (!box) {
      box = document.createElement("div");
      box.id = "cst-loads";
      box.style.cssText =
        "margin:6px 0;font-size:12px;background:#f0fbfe;border:1px dashed #18b6d6;border-radius:8px;padding:6px 8px";
      ed.insertBefore(box, ed.firstChild);
    }
    const text = sp.ahus
      .map(
        (a) =>
          `${escapeHtml(a.name)}: ${n1(a.band.lo)}–${n1(a.band.hi)} m³/h · heat ${n1(a.ld.heat)} kW · cool ${n1(a.ld.cool)} kW · humidify ${n1(a.ld.hum)} kW (rough)`,
      )
      .join("<br>");
    box.innerHTML = "<b>Rough loads</b> — default h-x, not a duty. " + (text || "Place an AHU.");
  }

  function openReport() {
    const sp = spaceRows();
    const st = studio();
    const cur = metrics();
    const active = st.variants.find((v) => v.id === st.active);
    const zones = st.zones || [];
    const el = document.getElementById("creport");
    el.classList.add("on");
    el.innerHTML = `<div class="noprint" style="margin-bottom:10px"><button onclick="window.print()">Print / PDF</button> <button id="cst-rclone">Close</button></div>
      <h1>Jarvis MEP · Air volumes</h1>
      <p>${escapeHtml((J().project&&J().project.project)||"Project")} · ${new Date().toLocaleString("de-DE",{timeZone:"Europe/Berlin"})} · active variant: <b>${escapeHtml(active ? active.name : "current model (A)")}</b></p>
      <p class="muted">Rough supply and extract. Not a duty calculation.</p>
      <h2>Zones</h2>
      ${
        zones.length
          ? `<table><tr><th>Zone</th><th>Rooms</th><th>m²</th><th>m³/h</th><th>AHU</th></tr>${zones
              .map((g) => {
                const area = g.rooms.reduce((s, r) => s + (r.area || 0), 0);
                const q = g.rooms.reduce((s, r) => s + roomBand(r).q, 0);
                const ahu = (concept().ahus || []).find((a) => a.id === g.ahuId);
                return `<tr><td>${escapeHtml(g.name)}</td><td>${g.rooms.length}</td><td>${n1(area)}</td><td>${n1(q)}</td><td>${escapeHtml(ahu ? ahu.name : g.ahuId || "shared")}</td></tr>`;
              })
              .join("")}</table>`
          : "<p>No accepted use-zones yet.</p>"
      }
      <h2>AHUs and rough loads</h2>
      ${
        sp.ahus.length
          ? `<table><tr><th>AHU</th><th>Where</th><th>m³/h</th><th>Range</th><th>Plant m²</th><th>Heat kW</th><th>Cool kW</th><th>Hum kW</th></tr>${sp.ahus
              .map(
                (a) =>
                  `<tr><td>${escapeHtml(a.name)}</td><td>${escapeHtml(a.storey || "")}</td><td>${n1(a.q)}</td><td>${n1(a.band.lo)}–${n1(a.band.hi)}</td><td>${n2(a.plant)}</td><td>${n1(a.ld.heat)}</td><td>${n1(a.ld.cool)}</td><td>${n1(a.ld.hum)}</td></tr>`,
              )
              .join("")}</table>`
          : "<p>No AHU placed.</p>"
      }
      <h2>Shafts and space</h2>
      <p>Plant ${n1(cur.plant)} m² · shaft section ${n2(cur.shaft)} m² · mains ${n1(cur.main)} m · SFP ${n1(cur.sfp)} W/(m³/s) · fan ${n2(cur.fanKw)} kW · rough cost ${money(cur.cost)}</p>
      ${
        sp.shafts.length
          ? `<table><tr><th>Shaft</th><th>Need m²</th><th>Has m²</th><th>Fill</th></tr>${sp.shafts
              .map(
                (s) =>
                  `<tr><td>${escapeHtml(s.name)}</td><td>${n2(s.req)}</td><td>${n2(s.area)}</td><td>${isFinite(s.util) ? Math.round(s.util * 100) + "%" : "—"}</td></tr>`,
              )
              .join("")}</table>
            <table><tr><th>Shaft</th><th>Storey</th><th>ZUL</th><th>ABL</th><th>v</th><th>Fill</th></tr>${sp.shafts
              .flatMap((s) =>
                s.per.map(
                  (p) =>
                    `<tr><td>${escapeHtml(s.name)}</td><td>${p.st}</td><td>${n1(p.qSup)}</td><td>${n1(p.qEta)}</td><td>${n1(p.vel)}</td><td>${p.util == null ? "—" : Math.round(p.util * 100) + "%"}</td></tr>`,
                ),
              )
              .join("")}</table>`
          : "<p>No shafts.</p>"
      }
      <table><tr><th>Storey</th><th>Void m</th><th>Flat need m</th><th>Compact need m</th></tr>${sp.voids
        .filter((v) => v.voidM != null && v.q > 0)
        .map(
          (v) =>
            `<tr><td>${v.id}${v.tight ? " !" : v.flatOnly ? " ~" : ""}</td><td>${n2(v.voidM)}</td><td>${n2(v.need)}</td><td>${n2(v.needCompact)}</td></tr>`,
        )
        .join("")}</table>
      ${sp.short ? `<p>Short-circuit: intake and exhaust ${n1(sp.short.d)} m apart on ${escapeHtml(sp.short.a.storey)} (limit ${st.intakeMinM} m).</p>` : ""}
      <h2>Variants</h2>
      <table><tr><th></th><th>Plant</th><th>Shaft</th><th>Mains</th><th>SFP</th><th>Cost</th></tr>
        <tr><td>Current${st.active ? "" : " (active)"}</td><td>${n1(cur.plant)}</td><td>${n2(cur.shaft)}</td><td>${n1(cur.main)}</td><td>${n1(cur.sfp)}</td><td>${money(cur.cost)}</td></tr>
        ${st.variants
          .map((v) => {
            const m = v.metrics || {};
            return `<tr><td>${escapeHtml(v.name)}${v.id === st.active ? " (active)" : ""}</td><td>${n1(m.plant)}</td><td>${n2(m.shaft)}</td><td>${n1(m.main)}</td><td>${n1(m.sfp)}</td><td>${money(m.cost)}</td></tr>`;
          })
          .join("")}</table>
      <h2>Decisions</h2>
      ${
        (concept().decisions || []).length
          ? `<ul>${[...concept().decisions]
              .map((d) => `<li><b>${escapeHtml(d.id)}</b> ${escapeHtml(d.text)}${d.reason ? " — " + escapeHtml(d.reason) : ""}</li>`)
              .join("")}</ul>`
          : "<p>None yet.</p>"
      }`;
    el.querySelector("#cst-rclone").onclick = () => el.classList.remove("on");
  }

  window.__afterJarvisRender = function () {
    try {
      const st = window.jarvis && window.jarvis.concept && window.jarvis.concept.studio;
      if (st) tint();
    } catch {
      /* tint is cosmetic */
    }
    try {
      const ed = document.getElementById("ahued");
      if (ed && ed.style.display !== "none" && window.jarvis && window.jarvis.concept) injectAhuLoads(spaceRows());
    } catch {
      /* editor strip is optional */
    }
  };

  function boot() {
    if (!window.jarvis || !window.jarvis.concept) return;
    shell();
    const refreshLoads = () => {
      const ed = document.getElementById("ahued");
      if (!ed || ed.style.display === "none") return;
      try {
        injectAhuLoads(spaceRows());
      } catch {
        /* editor strip is optional */
      }
    };
    document.addEventListener("click", () => setTimeout(refreshLoads, 0), true);
    document.addEventListener("dblclick", () => setTimeout(refreshLoads, 0), true);
    requestAnimationFrame(function () {
      try {
        tint();
      } catch {
        /* rooms may still be building */
      }
    });
  }
  if (document.readyState === "complete" || document.readyState === "interactive") boot();
  else document.addEventListener("DOMContentLoaded", boot);
})();
