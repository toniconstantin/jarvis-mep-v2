/* Scope of work. The engineer edits it; out-of-scope objects stay in the model, dimmed.
   Calculations and findings use the in-scope set only. Nothing here deletes geometry. */
(function () {
  if (!window.__BUILDING) return;
  const PHASES = ["LP1", "LP2", "LP3", "LP4", "LP5", "LP6"];
  const PHASE_NAME = {
    LP1: "LP1 Fundamentals",
    LP2: "LP2 Concept",
    LP3: "LP3 Design",
    LP4: "LP4 Approval",
    LP5: "LP5 Execution",
    LP6: "LP6 Preparation",
    LP7: "LP7 Coordination",
  };
  const TRADES = [
    ["ventilation", "Ventilation", true],
    ["heating", "Heating", false],
    ["cooling", "Cooling", false],
    ["sanitary", "Sanitary", false],
    ["electrical", "Electrical", false],
    ["sprinkler", "Sprinkler", false],
  ];

  function J() { return window.jarvis || window.__jarvisApi || null; }
  function concept() { const j = J(); return j && j.concept; }
  function project() { const j = J(); return j && j.project; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function defaults() {
    return { v: 1, whole: true, storeys: [], zones: [], rooms: [], gewerke: ["ventilation"], phases: PHASES.slice() };
  }
  function ensure() {
    const c = concept();
    if (!c) return defaults();
    if (!c.scope || c.scope.v !== 1) c.scope = defaults();
    const s = c.scope;
    if (!Array.isArray(s.storeys)) s.storeys = [];
    if (!Array.isArray(s.zones)) s.zones = [];
    if (!Array.isArray(s.rooms)) s.rooms = [];
    if (!Array.isArray(s.gewerke) || !s.gewerke.length) s.gewerke = ["ventilation"];
    if (s.gewerke.indexOf("ventilation") < 0) s.gewerke.unshift("ventilation");
    if (!Array.isArray(s.phases) || !s.phases.length) s.phases = PHASES.slice();
    s.phases = s.phases.filter((p) => PHASES.indexOf(p) >= 0);
    if (!s.phases.length) s.phases = ["LP2"];
    s.whole = !s.storeys.length && !s.zones.length && !s.rooms.length;
    return s;
  }
  function stamp() {
    const c = concept();
    const p = project();
    if (!c) return;
    if (!c.gewerk) c.gewerk = "ventilation";
    if (p && !p.gewerk) p.gewerk = "ventilation";
    if (!c.systems) c.systems = [{ id: "ventilation", name: "Ventilation", gewerk: "ventilation" }];
    for (const a of c.systems) if (a && !a.gewerk) a.gewerk = "ventilation";
    for (const a of c.ahus || []) if (a && !a.gewerk) a.gewerk = "ventilation";
    for (const a of c.shafts || []) if (a && !a.gewerk) a.gewerk = "ventilation";
    for (const a of c.trunks || []) if (a && !a.gewerk) a.gewerk = "ventilation";
    const zbag = c.zones || {};
    for (const st in zbag) for (const z of zbag[st] || []) if (z && !z.gewerk) z.gewerk = "ventilation";
    const risers = p && p.risers;
    if (risers) for (const id in risers) if (risers[id] && !risers[id].gewerk) risers[id].gewerk = "ventilation";
  }
  function storeys() {
    const j = J();
    if (j && j.STOREY_ORDER && j.STOREY_ORDER.length) return j.STOREY_ORDER.slice();
    if (j && j.visibleStoreys && j.visibleStoreys.length) return j.visibleStoreys.slice();
    const p = project();
    return p && p.storeys ? Object.keys(p.storeys) : [];
  }
  function zonesOf(st) {
    const c = concept();
    const bag = c && c.zones && c.zones[st];
    return Array.isArray(bag) ? bag : [];
  }
  function allZones() {
    const out = [];
    for (const st of storeys()) for (const z of zonesOf(st)) out.push({ st, z });
    return out;
  }
  function keyOf(st, room) { return st + "|" + ((room && (room.no || room.id)) || ""); }
  function storeyOn(st) {
    const s = ensure();
    if (!s || s.whole || !s.storeys.length) return true;
    return s.storeys.indexOf(st) >= 0;
  }
  function zoneOn(st, zone) {
    if (!storeyOn(st)) return false;
    const s = ensure();
    if (!s || s.whole || !s.zones.length) return true;
    if (!zone) return false;
    return s.zones.indexOf(zone.id) >= 0;
  }
  function roomOn(st, room) {
    if (!storeyOn(st)) return false;
    const s = ensure();
    if (!s || s.whole) return true;
    const id = keyOf(st, room);
    if (s.rooms.length) return s.rooms.indexOf(id) >= 0 || s.rooms.indexOf(String(room && room.no)) >= 0 || s.rooms.indexOf(String(room && room.id)) >= 0;
    if (s.zones.length) {
      const no = String(room && (room.no || room.id));
      const hit = zonesOf(st).find((z) => (z.rooms || []).some((r) => String(r) === no));
      return !!(hit && s.zones.indexOf(hit.id) >= 0);
    }
    return true;
  }
  function range(ids, order) {
    if (!ids.length) return "All storeys";
    const idx = ids.map((id) => order.indexOf(id)).filter((n) => n >= 0).sort((a, b) => a - b);
    if (idx.length === order.length) return "All storeys";
    const seq = idx.length && idx.every((n, i) => i === 0 || n === idx[i - 1] + 1);
    if (seq && idx.length > 1) return order[idx[0]] + "–" + order[idx[idx.length - 1]];
    if (ids.length > 3) return ids.slice(0, 2).join(", ") + " +" + (ids.length - 2);
    return ids.join(", ");
  }
  function phaseText(list) {
    const ids = PHASES.filter((p) => list.indexOf(p) >= 0);
    if (!ids.length) return "LP2";
    if (ids.length === PHASES.length) return "LP1–LP6";
    const idx = ids.map((p) => PHASES.indexOf(p));
    const seq = idx.every((n, i) => i === 0 || n === idx[i - 1] + 1);
    if (seq && ids.length > 1) return ids[0] + "–" + ids[ids.length - 1];
    return ids.join(", ");
  }
  function summary(s) {
    s = s || ensure();
    const st = s.whole || !s.storeys.length ? "All storeys" : range(s.storeys, storeys());
    const trade = "ventilation";
    let extra = "";
    if (!s.whole && s.zones.length) extra = " · " + s.zones.length + " zone" + (s.zones.length === 1 ? "" : "s");
    else if (!s.whole && s.rooms.length) extra = " · " + s.rooms.length + " room" + (s.rooms.length === 1 ? "" : "s");
    return st + extra + " · " + trade + " · " + phaseText(s.phases || []);
  }
  function log(c, prev, next) {
    c.corrections = c.corrections || [];
    c.corrections.push({
      id: "C" + Date.now().toString(36),
      at: new Date().toISOString(),
      step: "s0",
      result: "edited",
      proposal: ["Scope " + summary(prev) + " → " + summary(next)],
      reason: null,
      change: { scope: { before: clone(prev), after: clone(next) } },
    });
    if (c.corrections.length > 400) c.corrections.splice(0, c.corrections.length - 400);
  }
  function write(next, undo) {
    const c = concept();
    if (!c) return { error: "no project" };
    const prev = clone(ensure());
    next.whole = !next.storeys.length && !next.zones.length && !next.rooms.length;
    next.gewerke = ["ventilation"];
    const run = () => {
      window.__scopeRev = (window.__scopeRev || 0) + 1;
      c.scope = next;
      c.gewerk = "ventilation";
      const p = project();
      if (p) p.gewerk = "ventilation";
      log(c, prev, next);
    };
    if (undo && window.jarvisMutate) window.jarvisMutate(run);
    else run();
    try { window.__jarvisRedraw && window.__jarvisRedraw(); } catch (e) { /* view */ }
    return { summary: summary(next), posted: true };
  }
  function list(v) {
    if (v == null || v === "") return null;
    if (Array.isArray(v)) return v.map(String);
    return String(v).split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  }
  function apply(opts, undo) {
    opts = opts || {};
    const trade = String(opts.gewerk || opts.trade || "ventilation").toLowerCase();
    if (trade && trade !== "ventilation" && trade !== "lueftung" && trade !== "lüftung" && trade !== "rlt") {
      return { error: "later", summary: trade + " is not available yet. Ventilation stays active." };
    }
    const cur = clone(ensure());
    const next = clone(cur);
    if (opts.storeys != null || opts.storey != null) {
      const raw = String(opts.storeys != null ? opts.storeys : opts.storey).trim().toLowerCase();
      if (!raw || raw === "all" || raw === "whole" || raw === "building") {
        next.storeys = []; next.zones = []; next.rooms = [];
      } else if (raw === "current" || raw === "active") {
        const st = J() && J().activeSt;
        next.storeys = st ? [st] : [];
        next.zones = []; next.rooms = [];
      } else {
        const want = list(opts.storeys != null ? opts.storeys : opts.storey);
        const known = storeys();
        next.storeys = want.filter((id) => known.indexOf(id) >= 0);
        if (!next.storeys.length) return { error: "storey", summary: "No matching storey in the project." };
      }
    }
    if (opts.zones != null) {
      const raw = String(opts.zones).trim().toLowerCase();
      if (!raw || raw === "all") next.zones = [];
      else {
        const want = list(opts.zones);
        const ids = allZones().map((o) => o.z.id);
        next.zones = want.filter((id) => ids.indexOf(id) >= 0);
      }
    }
    if (opts.rooms != null) {
      const raw = String(opts.rooms).trim().toLowerCase();
      if (!raw || raw === "all") next.rooms = [];
      else if (raw === "selection" || raw === "selected") {
        const sel = (J() && J().roomSel) || [];
        next.rooms = sel.map(String);
        if (!next.rooms.length) return { error: "rooms", summary: "No rooms selected." };
        const sts = [];
        for (const k of next.rooms) {
          const st = String(k).split("|")[0];
          if (st && sts.indexOf(st) < 0) sts.push(st);
        }
        if (sts.length) next.storeys = sts;
      } else next.rooms = list(opts.rooms);
    }
    if (opts.phases != null || opts.phase != null) {
      const raw = String(opts.phases != null ? opts.phases : opts.phase);
      if (/^all$/i.test(raw.trim())) next.phases = PHASES.slice();
      else {
        const want = raw.toUpperCase().split(/[^A-Z0-9]+/).filter((x) => /^LP\d$/.test(x));
        if (want.indexOf("LP7") >= 0 && want.length === 1) return { error: "later", summary: "LP7 coordination is not available yet." };
        next.phases = PHASES.filter((p) => want.indexOf(p) >= 0);
        if (!next.phases.length) next.phases = ["LP2"];
      }
    }
    return write(next, !!undo);
  }

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s == null ? "" : String(s);
    return d.innerHTML;
  }
  function css() {
    if (document.getElementById("scope-css")) return;
    const s = document.createElement("style");
    s.id = "scope-css";
    s.textContent = `
#scopeed{position:fixed;left:50%;top:12%;transform:translateX(-50%);width:min(440px,calc(100% - 20px));max-height:min(70vh,560px);overflow:auto;z-index:82;background:#fff;border:1px solid #d5dbe3;border-radius:12px;box-shadow:0 16px 40px rgba(20,40,70,.18);padding:12px 14px;font:12.5px/1.35 system-ui,sans-serif;color:#1b2430}
#scopeed h2{margin:0 0 4px;font-size:14px}
#scopeed .muted{color:#5b6673;font-size:11.5px;margin-bottom:8px}
#scopeed fieldset{border:1px solid #e6ebf1;border-radius:8px;margin:0 0 8px;padding:6px 8px}
#scopeed legend{padding:0 4px;color:#5b6673;font-size:10px;letter-spacing:.04em;text-transform:uppercase}
#scopeed label{display:flex;gap:6px;align-items:center;margin:2px 0}
#scopeed label.off{color:#8a94a3}
#scopeed .row{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}
#scopeed button{font:inherit;cursor:pointer}
#scopeed .later{font-size:10px;color:#8a94a3;margin-left:4px}
.dsteps .dstep{grid-template-columns:108px minmax(0,1fr) auto;align-items:start}
.dsteps .dstep>i{font-style:normal;width:auto;height:auto;min-height:0;border-radius:0;display:block;background:transparent;font-weight:650;font-size:10px;color:#5b6673;line-height:1.25;letter-spacing:0;white-space:normal;overflow:hidden;padding-top:2px}
.dsteps .dstep.ok>i,.dsteps .dstep.warn>i{background:transparent}
.dsteps .dstep.ok>i{color:#16794a}
.dsteps .dstep.warn>i{color:#8a4b00}
`;
    document.head.appendChild(s);
  }
  function close() { const el = document.getElementById("scopeed"); if (el) el.remove(); }
  function open() {
    css();
    const c = concept();
    if (!c) return;
    const s = ensure();
    stamp();
    close();
    const el = document.createElement("div");
    el.id = "scopeed";
    const sts = storeys();
    const stBoxes = sts.map((id) => `<label><input type="checkbox" data-st value="${esc(id)}" ${!s.whole && s.storeys.indexOf(id) >= 0 ? "checked" : ""}> ${esc(id)}</label>`).join("");
    const zn = allZones().map((o) => `<label><input type="checkbox" data-zn value="${esc(o.z.id)}" ${s.zones.indexOf(o.z.id) >= 0 ? "checked" : ""}> ${esc(o.st)} ${esc(o.z.id)}</label>`).join("") || `<div class="muted">No zones yet.</div>`;
    const trades = TRADES.map(([id, name, on]) => on
      ? `<label><input type="checkbox" checked disabled> ${name}</label>`
      : `<label class="off"><input type="checkbox" disabled> ${name}<span class="later">Later</span></label>`).join("");
    const phases = PHASES.map((id) => `<label><input type="checkbox" data-ph value="${id}" ${s.phases.indexOf(id) >= 0 ? "checked" : ""}> ${esc(PHASE_NAME[id])}</label>`).join("")
      + `<label class="off"><input type="checkbox" disabled> ${esc(PHASE_NAME.LP7)}<span class="later">Later</span></label>`;
    const nSel = ((J() && J().roomSel) || []).length;
    el.innerHTML = `<h2>Scope of work</h2><div class="muted">${esc(summary(s))}. Out of scope stays in the model.</div>
      <fieldset><legend>Storeys</legend>
        <div class="row"><button type="button" data-act="all">Whole building</button><button type="button" data-act="cur">Current storey</button><button type="button" data-act="sel" ${nSel ? "" : "disabled"}>Room selection (${nSel})</button></div>
        <div class="row">${stBoxes}</div></fieldset>
      <fieldset><legend>Zones</legend>${zn}</fieldset>
      <fieldset><legend>Gewerk</legend>${trades}</fieldset>
      <fieldset><legend>Phases</legend>${phases}</fieldset>
      <div class="row"><button type="button" data-act="ok">Apply</button><button type="button" data-act="x">Close</button></div>`;
    el.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "x") { close(); return; }
      if (act === "all") {
        el.querySelectorAll("[data-st],[data-zn]").forEach((n) => { n.checked = false; });
        delete el.dataset.rooms;
        return;
      }
      if (act === "cur") {
        const st = J() && J().activeSt;
        el.querySelectorAll("[data-st]").forEach((n) => { n.checked = n.value === st; });
        el.querySelectorAll("[data-zn]").forEach((n) => { n.checked = false; });
        delete el.dataset.rooms;
        return;
      }
      if (act === "sel") {
        const sel = ((J() && J().roomSel) || []).map(String);
        const stsOn = [];
        for (const k of sel) { const st = k.split("|")[0]; if (stsOn.indexOf(st) < 0) stsOn.push(st); }
        el.querySelectorAll("[data-st]").forEach((n) => { n.checked = stsOn.indexOf(n.value) >= 0; });
        el.dataset.rooms = sel.join(",");
        return;
      }
      if (act === "ok") {
        const picked = [...el.querySelectorAll("[data-st]:checked")].map((n) => n.value);
        const zn = [...el.querySelectorAll("[data-zn]:checked")].map((n) => n.value);
        const ph = [...el.querySelectorAll("[data-ph]:checked")].map((n) => n.value);
        const rooms = el.dataset.rooms ? el.dataset.rooms.split(",").filter(Boolean) : [];
        const next = {
          v: 1,
          storeys: picked,
          zones: zn,
          rooms: rooms,
          gewerke: ["ventilation"],
          phases: ph.length ? ph : ["LP2"],
          whole: !picked.length && !zn.length && !rooms.length,
        };
        write(next, true);
        close();
      }
    });
    document.body.appendChild(el);
  }
  function dimRooms() {
    if (!window.jarvisRooms || !window.__scopeRoom) return;
    let list = [];
    try { list = window.jarvisRooms() || []; } catch (e) { return; }
    let restored = false;
    for (const m of list) {
      const room = m.userData && m.userData.room;
      const st = m.userData && m.userData.st;
      if (!room || !st || !m.material || m.material.length) continue;
      m.userData._scopeBase = 1;
      if (!storeyOn(st)) { m.userData._scoped = 0; continue; }
      const cut = !roomOn(st, room);
      if (cut) { m.material.transparent = true; m.material.opacity = 0.25; m.material.depthWrite = false; m.userData._scoped = 1; }
      else if (m.userData._scoped) {
        m.userData._scoped = 0;
        m.material.opacity = 1;
        m.material.transparent = false;
        m.material.depthWrite = true;
        restored = true;
      }
    }
    if (restored && window.__tintRooms) window.__tintRooms();
  }
  function stepWord(s) {
    const c = concept();
    const cur = (J() && J().conceptStep) || "";
    if (!s) return "";
    if (s.k === "s7") return "Later";
    if (!c) return s.k === cur ? "In progress" : "not started";
    const sc = ensure();
    let status = "not started";
    if (s.k === "s0") status = "Complete enough";
    else if (s.k === "s1") status = (project() && project().storeys && Object.keys(project().storeys).length) ? "Complete enough" : "Missing data";
    else if (s.k === "rq") {
      let miss = 0, total = 0;
      try {
        const storeys = typeof Fn === "function" ? Fn() : [];
        for (const st of storeys) {
          if (window.__scopeStorey && !window.__scopeStorey(st.id)) continue;
          for (const room of (st.rooms || [])) {
            if (window.__scopeRoom && !window.__scopeRoom(st.id, room)) continue;
            total++;
            let d = null;
            try { d = dc(st.id, room); } catch (e) { /* category */ }
            const id = d && d.cat && d.cat.id;
            if (!id || id === "unknown") miss++;
          }
        }
      } catch (e) { miss = 1; }
      status = total && !miss
        ? "Complete enough"
        : 'Missing data · <a href="#" data-rqmiss="1" onclick="event.preventDefault();event.stopPropagation();window.__kcReqMiss&&window.__kcReqMiss()">' + miss + " rooms unassigned</a>";
    }
    else if (s.k === "b") status = c.airQuantities && c.airQuantities.status === "confirmed" ? "Complete enough" : "Missing data";
    else if (s.k === "d") status = (c.ahus && c.ahus.length) ? "open" : "not started";
    else if (s.k === "s4") status = (c.shafts && c.shafts.some((sh) => sh && sh.status !== "ignored")) ? "open" : "not started";
    else if (s.k === "g") {
      let routed = !!(c.trunks && c.trunks.length) || !!(c.realRoutes);
      if (!routed && typeof ce !== "undefined" && ce && ce.risers && Object.keys(ce.risers).length) routed = true;
      if (!routed && typeof ce !== "undefined" && ce && ce.storeys) {
        for (const st in ce.storeys) {
          const b = ce.storeys[st];
          if (b && b.segs && Object.keys(b.segs).length) { routed = true; break; }
        }
      }
      status = routed ? "open" : "not started";
    }
    else if (s.k === "h") {
      const detail = sc.phases.indexOf("LP5") >= 0 || sc.phases.indexOf("LP3") >= 0;
      status = detail ? (s.warn ? "Missing data" : "open") : "not started";
    }
    if (s.k === cur && status !== "Complete enough" && s.k !== "s7" && !(s.k === "g" && status === "open")) status = status === "Missing data" ? "Missing data" : "In progress";
    return status;
  }
  function stepNote(k) {
    const sc = concept() && ensure();
    const notes = {
      s0: "Building parts, trade and phases.",
      s1: "Plan geometry is loaded. Draw when you need to.",
      rq: "Category, pollution and ASR. Per room, in scope.",
      b: "Supply and extract for rooms in scope.",
      d: "Place the AHU, its sections and which rooms it serves.",
      s4: "Zones, shafts and risers. Link a shaft to an AHU.",
      g: "Mains and storey routes. Preview, then Accept.",
      h: "Checks on the scoped set. Hard rules still reject.",
      s7: "Later. Not in this version.",
    };
    let t = notes[k] || "";
    if (k === "h" && sc && sc.phases.indexOf("LP5") < 0 && sc.phases.indexOf("LP3") < 0) t = "Detailed sizing is outside this scope. Hard rules still apply.";
    return t;
  }

  window.__scopeStorey = storeyOn;
  window.__scopeRoom = roomOn;
  window.__scopeZone = zoneOn;
  window.__scopeSummary = function () { try { return summary(ensure()); } catch (e) { return "All storeys · ventilation"; } };
  window.__scopePartial = function () { try { return !ensure().whole; } catch (e) { return false; } };
  window.__scopeOpen = open;
  window.__scopeApply = apply;
  window.__stepWord = stepWord;
  window.__stepNote = stepNote;

  const prev = window.__afterJarvisRender;
  window.__afterJarvisRender = function () {
    try { prev && prev(); } catch (e) { /* hud */ }
    try { stamp(); dimRooms(); } catch (e) { /* scope */ }
  };
  if (document.readyState === "complete" || document.readyState === "interactive") setTimeout(bootScope, 400);
  else document.addEventListener("DOMContentLoaded", () => setTimeout(bootScope, 400));
  function bootScope() {
    try { css(); ensure(); stamp(); } catch (e) { /* load */ }
    try {
      const j = J();
      if (!j || !j.STOREY_ORDER || !j.setStorey) return;
      const on = j.STOREY_ORDER.filter((st) => storeyOn(st));
      if (on.length && on.indexOf(j.activeSt) < 0) j.setStorey(on[0]);
    } catch (e) { /* first storey */ }
  }
})();
