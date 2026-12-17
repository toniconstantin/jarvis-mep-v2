/* Four routing phases. The user designs; Jarvis only previews.
   Accepted routes are real ducts. Nothing is applied without Accept. */
(function () {
  if (!window.__BUILDING) return;
  try { localStorage.setItem("jarvis-fresh-route", "1"); } catch (e) { /* do not wipe real ducts */ }
  window.__noConceptLines = true;
  const PHASES = [
    { id: "setup", n: "1", name: "System setup", hint: "Place each AHU and assign every Shaft / Riser. The AHU air volume is filled from the rooms assigned to that AHU." },
    { id: "main", n: "2", name: "Main lines", hint: "Real Main line from each AHU to its Shaft / Riser. The whole run follows the project rules." },
    { id: "dist", n: "3", name: "Floor distribution", hint: "Real Distribution line on the floor, from the riser toward the rooms. It follows the same project rules." },
    { id: "branch", n: "4", name: "Branches & terminals", hint: "Branch into the room and place a Terminal / Diffuser. The branch follows the project rules. The last 1 m is a flexible round duct, max. DN315." },
  ];
  const ORDER = PHASES.map((p) => p.id);
  const NEXT = { setup: "main", main: "dist", dist: "branch", branch: null };
  const VICINITY = 10;

  const roomCache = new Map();

  function J() { return window.__jarvisApi || window.jarvis || null; }
  function concept() {
    const j = J();
    return j && j.concept ? j.concept : null;
  }
  function project() {
    const j = J();
    return j && j.project ? j.project : null;
  }
  function phaseById(id) { return PHASES.find((p) => p.id === id) || PHASES[0]; }
  function current() {
    const c = concept();
    const id = c && ORDER.includes(c.routePhase) ? c.routePhase : "setup";
    return id;
  }
  function velocity() {
    if (window.__kcVelFor) {
      try { const v = +window.__kcVelFor("dist"); if (v > 0) return v; } catch (e) { /* library */ }
    }
    return 4;
  }
  function allows() { return true; }
  function setPhase(id) {
    if (!ORDER.includes(id)) return;
    if (id === current()) return;
    writePhase(id);
  }
  function writePhase(id) {
    const c = concept();
    if (!c) return;
    const apply = () => { c.routePhase = id; };
    if (window.jarvisMutate) window.jarvisMutate(apply);
    else apply();
    paint();
    const j = J();
    if (j && j.setTool) j.setTool("select");
  }
  function advance() {
    const n = NEXT[current()];
    if (n) writePhase(n);
  }

  function airOf(shaft, c) {
    if (shaft.airType) return shaft.airType;
    const ahu = (c.ahus || []).find((a) => a.id === shaft.ahuId);
    return (ahu && ahu.type) || "";
  }
  function systemsOf(shaft, c) {
    const air = (airOf(shaft, c) || "").toUpperCase().replace(/\s+/g, "");
    if (!air) return [];
    if (air === "SUP+ETA" || air === "BOTH" || (air.indexOf("SUP") >= 0 && air.indexOf("ETA") >= 0)) return ["SUP", "ETA"];
    if (air === "ETA" || air.indexOf("EXTRACT") >= 0 || air.indexOf("ABL") >= 0) return ["ETA"];
    if (air === "SUP" || air.indexOf("SUPPLY") >= 0 || air.indexOf("ZUL") >= 0) return ["SUP"];
    if (air === "ODA" || air === "AUL") return ["ODA"];
    if (air === "EHA" || air === "FOL") return ["EHA"];
    return [];
  }
  function sysOf(shaft, c) {
    const list = systemsOf(shaft, c);
    return list[0] || "";
  }
  function usedShafts(c) {
    return (c.shafts || []).filter((s) => s && s.status !== "ignored");
  }
  function storeysOf(c) {
    const j = J();
    if (j && j.STOREY_ORDER && j.STOREY_ORDER.length) return j.STOREY_ORDER.slice();
    const fromDom = [];
    document.querySelectorAll("script[id^='storey-']").forEach((n) => fromDom.push(n.id.slice(7)));
    if (fromDom.length) return fromDom;
    const set = [];
    for (const s of (c && c.shafts) || []) for (const st of s.storeys || []) if (set.indexOf(st) < 0) set.push(st);
    return set;
  }
  function rooms(st) {
    if (roomCache.has(st)) return roomCache.get(st);
    const node = document.getElementById("storey-" + st);
    let list = [];
    try { list = (node && JSON.parse(node.textContent).rooms) || []; } catch (e) { list = []; }
    roomCache.set(st, list);
    return list;
  }
  function needsAir(room) {
    const name = (room.name || "").toLowerCase();
    if (/flur|corridor|treppe|stair|schacht|aufzug|lift|balkon/.test(name)) return false;
    return (room.area || 0) >= 8;
  }
  function inside(x, y, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi) c = !c;
    }
    return c;
  }
  function roomAt(st, x, y) {
    for (const r of rooms(st)) {
      if (r.pts && r.pts.length >= 3 && inside(x, y, r.pts)) return r;
    }
    return null;
  }
  function bag(st) {
    const p = project();
    if (!p) return null;
    p.storeys = p.storeys || {};
    if (!p.storeys[st]) p.storeys[st] = { nodes: {}, segs: {} };
    const b = p.storeys[st];
    b.nodes = b.nodes || {};
    b.segs = b.segs || {};
    return b;
  }
  function nodes(st) {
    const b = bag(st);
    return b ? b.nodes : {};
  }
  function segs(st) {
    const b = bag(st);
    return b ? b.segs : {};
  }
  function adjOf(st) {
    const a = {};
    const N = nodes(st), S = segs(st);
    for (const id in N) a[id] = [];
    for (const id in S) {
      const s = S[id];
      if (!a[s.a] || !a[s.b]) continue;
      a[s.a].push(s.b);
      a[s.b].push(s.a);
    }
    return a;
  }
  function connected(st, startId, goal) {
    const a = adjOf(st);
    const seen = new Set([startId]);
    const q = [startId];
    while (q.length) {
      const n = q.pop();
      if (goal(nodes(st)[n], n)) return true;
      for (const m of a[n] || []) if (!seen.has(m)) { seen.add(m); q.push(m); }
    }
    return false;
  }
  function riserNode(st, shaftId, sys) {
    const p = project();
    const risers = (p && p.risers) || {};
    let rid = null;
    for (const id in risers) {
      const r = risers[id];
      if (r.shaftId === shaftId && (!sys || r.sys === sys)) rid = id;
    }
    if (!rid) return null;
    const N = nodes(st);
    for (const id in N) if (N[id] && N[id].kind === "riser" && N[id].riserId === rid) return N[id];
    return null;
  }
  function mainConnected(shaft, c) {
    const ahu = (c.ahus || []).find((a) => a.id === shaft.ahuId);
    if (!ahu) return false;
    const st = ahu.storey;
    const systems = systemsOf(shaft, c);
    if (!systems.length) return false;
    return systems.every((sys) => {
      const riser = riserNode(st, shaft.id, sys);
      if (!riser) return false;
      return connected(st, riser.id, (n) => n && n.kind === "source" && n.sys === sys && (!n.ahuId || n.ahuId === ahu.id));
    });
  }
  function distToNetwork(st, startId, x, y) {
    const S = segs(st), N = nodes(st);
    if (!N[startId]) return Infinity;
    const seen = new Set([startId]);
    const q = [startId];
    let best = Infinity;
    while (q.length) {
      const id = q.pop();
      for (const sid in S) {
        const s = S[sid];
        if (s.a !== id && s.b !== id) continue;
        const a = N[s.a], b = N[s.b];
        const duty = s.duty || "dist";
        if (duty === "main") continue;
        if (a && b) {
          const dx = b.x - a.x, dy = b.y - a.y;
          const L2 = dx * dx + dy * dy || 1e-9;
          let t = ((x - a.x) * dx + (y - a.y) * dy) / L2;
          t = Math.max(0, Math.min(1, t));
          const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
          const reach = Math.max(Math.hypot(a.x - N[startId].x, a.y - N[startId].y), Math.hypot(b.x - N[startId].x, b.y - N[startId].y));
          if (reach > 1.2 && d < best) best = d;
        }
        const o = s.a === id ? s.b : s.a;
        if (!seen.has(o)) { seen.add(o); q.push(o); }
      }
    }
    return best;
  }
  function distReached(st, shaft, c) {
    const sys = sysOf(shaft, c);
    const riser = riserNode(st, shaft.id, sys) || riserNode(st, shaft.id, null);
    if (!riser) return false;
    const needy = rooms(st).filter(needsAir);
    if (!needy.length) return true;
    return needy.some((r) => r.c && distToNetwork(st, riser.id, r.c[0], r.c[1]) <= VICINITY);
  }
  function roomServed(st, room) {
    const N = nodes(st);
    for (const id in N) {
      const n = N[id];
      if (n.kind !== "terminal") continue;
      if (n.roomNo !== room.no && n.roomId !== room.id && n.roomId !== room.no) continue;
      if (connected(st, id, (m) => m && (m.kind === "riser" || m.kind === "source"))) return true;
    }
    return false;
  }

  function gaps(id) {
    const sig = gapSig();
    if (gapCache.sig === sig && Object.prototype.hasOwnProperty.call(gapCache.map, id)) return gapCache.map[id];
    if (gapCache.sig !== sig) gapCache = { sig: sig, map: {} };
    const miss = gapsRaw(id);
    gapCache.map[id] = miss;
    return miss;
  }
  function gapSig() {
    const c = concept();
    const p = project();
    if (!c || !p) return "0";
    let n = 0;
    const st = p.storeys || {};
    for (const id in st) {
      const b = st[id];
      if (!b) continue;
      n += Object.keys(b.nodes || {}).length + Object.keys(b.segs || {}).length;
    }
    const shafts = (c.shafts || []).map((s) => s.id + ":" + (s.ahuId || "") + ":" + (s.airType || "") + ":" + (s.status || "")).join(",");
    const ahus = (c.ahus || []).map((a) => a.id + ":" + (a.qSup || 0) + ":" + (a.qEta || 0) + ":" + (a.type || "") + ":" + (a.x || 0)).join(",");
    return [c.routePhase || "", (typeof window.__kcVelFor === "function" ? window.__kcVelFor("main") : ""), c.realRoutes || 0, p.nextId || 0, n, shafts, ahus].join("|");
  }
  let gapCache = { sig: "", map: {} };
  function gapsRaw(id) {
    const c = concept();
    if (!c) return ["Project is not ready."];
    if (id === "setup") {
      const miss = [];
      const shafts = usedShafts(c);
      if (!(c.ahus || []).length) miss.push("Place an AHU. Its air volume is filled from the rooms assigned to it.");
      if (!shafts.length) miss.push("Place or confirm a Shaft / Riser.");
      for (const s of shafts) {
        if (!s.ahuId || !airOf(s, c)) miss.push("Shaft / Riser " + s.id + " is not assigned to an AHU and an air type.");
      }
      return miss;
    }
    if (id === "main") {
      const miss = [];
      const shafts = usedShafts(c).filter((s) => s.ahuId);
      if (!(c.ahus || []).length || !shafts.length) miss.push("System setup is still open: place an AHU and assign each Shaft / Riser.");
      for (const s of shafts) {
        if (!mainConnected(s, c)) miss.push("Shaft / Riser " + s.id + " has no continuous Main line from its AHU.");
      }
      return miss;
    }
    if (id === "dist") {
      const miss = [];
      const shafts = usedShafts(c).filter((s) => s.ahuId);
      if (!shafts.length) miss.push("System setup is still open.");
      else if (gapsRaw("main").length) miss.push("Main lines are not finished yet.");
      for (const s of shafts) {
        for (const st of s.storeys || []) {
          const needy = rooms(st).filter(needsAir);
          if (!needy.length) continue;
          if (!distReached(st, s, c)) miss.push(st + " · Shaft / Riser " + s.id + " has no Distribution line near the rooms.");
        }
      }
      return miss.slice(0, 14);
    }
    if (id === "branch") {
      const miss = [];
      const shafts = usedShafts(c).filter((s) => s.ahuId);
      if (!shafts.length) return ["System setup is still open."];
      if (gapsRaw("dist").length) miss.push("Floor distribution is not finished yet.");
      const seen = new Set();
      for (const s of shafts) {
        for (const st of s.storeys || []) {
          for (const r of rooms(st)) {
            if (!needsAir(r) || seen.has(st + r.no)) continue;
            seen.add(st + r.no);
            if (!roomServed(st, r)) miss.push(st + " · " + (r.no || r.name) + " has no connected Terminal / Diffuser.");
          }
        }
      }
      return miss.slice(0, 14);
    }
    return [];
  }

  function takeId(prefix) {
    const p = project();
    p.nextId = (p.nextId || 1) + 1;
    return prefix + p.nextId;
  }
  function ensureRiser(shaft, sys, extra) {
    const p = project();
    p.risers = p.risers || {};
    let id = null;
    for (const rid in p.risers) {
      const r = p.risers[rid];
      if (r.shaftId === shaft.id && r.sys === sys) { id = rid; break; }
    }
    const storeys = (shaft.storeys || []).slice();
    if (extra && storeys.indexOf(extra) < 0) storeys.push(extra);
    const label = (shaft.name || shaft.id).split(" (")[0];
    if (!id) {
      id = takeId("R");
      p.risers[id] = {
        id: id,
        name: label + (sys === "ETA" ? " ABL" : " ZUL"),
        sys: sys,
        x: +shaft.x,
        y: +shaft.y,
        storeys: storeys,
        ahuAt: "bottom",
        shaftId: shaft.id,
      };
    } else {
      const r = p.risers[id];
      r.storeys = r.storeys || [];
      for (const st of storeys) if (r.storeys.indexOf(st) < 0) r.storeys.push(st);
    }
    const r = p.risers[id];
    for (const st of r.storeys) {
      if (riserNode(st, shaft.id, sys)) continue;
      const b = bag(st);
      const nid = takeId("N");
      b.nodes[nid] = {
        id: nid, kind: "riser", riserId: id, sys: sys,
        x: +shaft.x, y: +shaft.y, st: st,
        name: label + " @ " + st,
      };
    }
    return id;
  }
  function ensureSource(ahu, st, sys) {
    const b = bag(st);
    let xy = null;
    try { if (window.__ahuConnXY) xy = window.__ahuConnXY(ahu.id, sys); } catch (e) { xy = null; }
    const x = xy && isFinite(+xy.x) ? +xy.x : +ahu.x;
    const y = xy && isFinite(+xy.y) ? +xy.y : +ahu.y;
    const tag = { ODA: "AUL", SUP: "ZUL", ETA: "ABL", EHA: "FOL" }[sys] || sys;
    for (const id in b.nodes) {
      const n = b.nodes[id];
      if (n.kind === "source" && n.ahuId === ahu.id && n.sys === sys) {
        n.x = x;
        n.y = y;
        n.conn = sys;
        return id;
      }
    }
    const id = takeId("N");
    b.nodes[id] = {
      id: id, kind: "source", sys: sys, ahuId: ahu.id, conn: sys,
      x: x, y: y,
      name: ((ahu.name || "AHU").split(" ").slice(0, 3).join(" ")) + " " + tag,
    };
    return id;
  }
  function addJoint(st, x, y, sys, duty) {
    const b = bag(st);
    const id = takeId("N");
    b.nodes[id] = { id: id, kind: "joint", x: +(+x).toFixed(3), y: +(+y).toFixed(3), sys: sys, duty: duty };
    return id;
  }
  function addSeg(st, a, b, sys, duty, q) {
    if (!a || !b || a === b) return null;
    const S = segs(st);
    for (const id in S) {
      const s = S[id];
      if ((s.a === a && s.b === b) || (s.a === b && s.b === a)) return id;
    }
    const id = takeId("S");
    const side = section(q || 1500, duty);
    S[id] = {
      id: id, a: a, b: b, sys: sys, duty: duty,
      w: side.w, h: side.h,
      shape: side.shape || "rect",
      origin: "jarvis",
      autoSize: 1,
    };
    if (side.shape === "round") S[id].dMm = Math.round((side.d || side.w) * 1000);
    else {
      S[id].wMm = Math.round(side.w * 1000);
      S[id].hMm = Math.round(side.h * 1000);
    }
    return id;
  }
  function rewire(st, fromId, toId) {
    if (!fromId || !toId || fromId === toId) return toId;
    const S = segs(st);
    for (const id in S) {
      const s = S[id];
      if (s.a === fromId) s.a = toId;
      if (s.b === fromId) s.b = toId;
      if (s.a === s.b) delete S[id];
    }
    let used = false;
    for (const id in S) if (S[id].a === fromId || S[id].b === fromId) used = true;
    const N = nodes(st);
    if (!used && N[fromId] && N[fromId].kind === "joint") delete N[fromId];
    return toId;
  }
  function snapToNetwork(st, x, y, maxD) {
    const N = nodes(st);
    let bestN = null;
    for (const id in N) {
      const n = N[id];
      if (!n || !isFinite(+n.x) || !isFinite(+n.y)) continue;
      const d = Math.hypot(n.x - x, n.y - y);
      if (d <= maxD && (!bestN || d < bestN.d)) bestN = { id: id, d: d };
    }
    if (bestN && bestN.d <= 0.6) return bestN.id;
    const S = segs(st);
    let bestS = null;
    for (const id in S) {
      const s = S[id];
      const a = N[s.a], b = N[s.b];
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const L2 = dx * dx + dy * dy;
      if (L2 < 1e-4) continue;
      let t = ((x - a.x) * dx + (y - a.y) * dy) / L2;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + dx * t, py = a.y + dy * t;
      const d = Math.hypot(x - px, y - py);
      if (d <= maxD && (!bestS || d < bestS.d)) bestS = { id: id, d: d, t: t, px: px, py: py, s: s };
    }
    if (bestN && (!bestS || bestN.d <= bestS.d)) return bestN.id;
    if (!bestS) return null;
    if (bestS.t <= 0.05) return bestS.s.a;
    if (bestS.t >= 0.95) return bestS.s.b;
    const nid = addJoint(st, bestS.px, bestS.py, bestS.s.sys, bestS.s.duty || "dist");
    const seg = bestS.s;
    delete S[bestS.id];
    const left = addSeg(st, seg.a, nid, seg.sys, seg.duty || "dist", seg.qFix || 0);
    const right = addSeg(st, nid, seg.b, seg.sys, seg.duty || "dist", seg.qFix || 0);
    if (left && S[left] && seg.wMm) Object.assign(S[left], { w: seg.w, h: seg.h, wMm: seg.wMm, hMm: seg.hMm, duty: seg.duty });
    if (right && S[right] && seg.wMm) Object.assign(S[right], { w: seg.w, h: seg.h, wMm: seg.wMm, hMm: seg.hMm, duty: seg.duty });
    return nid;
  }
  function sizedPreview(q, duty) {
    const kind = duty === "main" ? "main" : (duty === "branch" || duty === "terminal" || duty === "flex" ? duty : "dist");
    const opt = { duty: kind, _duty: kind };
    if (kind === "branch" || kind === "terminal" || kind === "flex") opt.branch = true;
    if (window.__kcVelFor) {
      try { const n = +window.__kcVelFor(kind); if (n > 0) opt.vmax = n; } catch (e) { /* library */ }
    }
    try {
      const st = typeof G !== "undefined" ? G : null;
      if (st && window.archCap) { const cap = archCap(st); if (cap > 0) opt.archH = cap; }
    } catch (e) { /* no cap */ }
    let s = null;
    try { if (window.sizeAware) s = sizeAware(Math.max(+q || 0, 0), opt); } catch (e) { s = null; }
    if (!s) return { w: 0.1, h: 0.1, shape: "round" };
    return { w: s.w, h: s.h, shape: s.shape, d: s.d || s.w };
  }
  function section(q, duty) {
    return sizedPreview(q, duty);
  }
  function syncV() { /* velocity lives in the Library */ }
  function cleanPts(pts) {
    const out = [];
    for (const p of pts || []) {
      if (!p) continue;
      const q = [+p[0], +p[1]];
      if (!out.length || Math.hypot(q[0] - out[out.length - 1][0], q[1] - out[out.length - 1][1]) > 0.08) out.push(q);
    }
    return out;
  }
  function flowGuess(c, shaft) {
    const ahu = (c.ahus || []).find((a) => a.id === (shaft && shaft.ahuId));
    const q = ahu && (+ahu.qSup || +ahu.qEta);
    if (q > 50) return q;
    return 2500;
  }
  function fmtQ(n) {
    return Math.round(+n || 0).toLocaleString("de-DE");
  }
  function roomFlow(st, room) {
    const j = J();
    const id = room.no || room.id;
    try {
      if (j && j.roomFlowsOf) return j.roomFlowsOf(st, id);
      if (j && j.reqOf) return j.reqOf(st, id);
    } catch (e) { /* no flow yet */ }
    return null;
  }
  function ahuVolumes(c) {
    const vol = {};
    for (const a of c.ahus || []) vol[a.id] = { qSup: 0, qEta: 0, n: 0 };
    for (const st of storeysOf(c)) {
      for (const r of rooms(st)) {
        const key = st + "|" + (r.no || r.id);
        const sup = (c.roomAssignment && c.roomAssignment[key]) || "";
        const etaMap = c.roomAssignmentEta;
        const eta = etaMap && Object.prototype.hasOwnProperty.call(etaMap, key) ? (etaMap[key] || "") : sup;
        const flow = roomFlow(st, r);
        if (!flow) continue;
        const qSup = +flow.qSup || 0;
        const qEta = +flow.qEta || 0;
        if (qSup > 0 && vol[sup]) { vol[sup].qSup += qSup; vol[sup].n++; }
        if (qEta > 0 && vol[eta]) {
          vol[eta].qEta += qEta;
          if (eta !== sup || !(qSup > 0)) vol[eta].n++;
        }
      }
    }
    return vol;
  }
  function syncAhuVolumes() {
    const c = concept();
    if (!c || !(c.ahus || []).length) return null;
    const vol = ahuVolumes(c);
    for (const a of c.ahus) {
      const v = vol[a.id] || { qSup: 0, qEta: 0, n: 0 };
      const qs = Math.round(v.qSup);
      const qe = Math.round(v.qEta);
      if (a.qSup !== qs) a.qSup = qs;
      if (a.qEta !== qe) a.qEta = qe;
      a.qAuto = 1;
    }
    return vol;
  }
  function ahuHint() {
    const c = concept();
    if (!c || !(c.ahus || []).length) return "";
    const vol = syncAhuVolumes() || {};
    const bits = (c.ahus || []).slice(0, 3).map((a) => {
      const v = vol[a.id] || {};
      const name = (a.name || a.id).split(" ").slice(0, 2).join(" ");
      return name + " ↑" + fmtQ(v.qSup) + " ↓" + fmtQ(v.qEta);
    });
    return " " + bits.join(" · ") + " m³/h.";
  }
  const FLEX_M = 1;
  const FLEX_DN = [100, 125, 160, 200, 250, 315, 355, 400];
  // P26: a flex connection is never smaller than the terminal's spigot
  function spigotDn(term) {
    try {
      const L = window.JarvisLib, c = term && term.productId && L && L.get(term.productId);
      const sp = c && L.spigotMm(c);
      if (!(sp > 0)) return 0;
      for (const s of FLEX_DN) if (s + 2 >= sp) return s;
      return FLEX_DN[FLEX_DN.length - 1];
    } catch (e) { return 0; }
  }
  function flexDn(q) {
    const v = Math.max(2, velocity());
    const area = Math.max(40, +q || 0) / 3600 / v;
    const need = Math.sqrt(4 * area / Math.PI) * 1000;
    let pick = 315;
    for (const s of FLEX_DN) if (s + 1e-6 >= need) { pick = s; break; }
    return Math.min(315, pick);
  }
  function peelEnd(pts, metres) {
    const body = pts.map((q) => [q[0], q[1]]);
    if (body.length < 2) return null;
    const end = body[body.length - 1];
    let remain = metres;
    while (body.length >= 2 && remain > 1e-6) {
      const a = body[body.length - 2];
      const b = body[body.length - 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len <= remain + 1e-6) {
        remain -= len;
        body.pop();
        continue;
      }
      const t = (len - remain) / len;
      body[body.length - 1] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      remain = 0;
    }
    if (body.length < 2) return null;
    return { body: body, end: end };
  }
  function ruledPts(pts, st, branch) {
    const path = cleanPts(pts);
    if (path.length < 2) return path;
    const align = window.__rrAlign;
    if (branch) {
      const peeled = peelEnd(path, FLEX_M);
      if (!peeled) return path;
      const body = align ? align(peeled.body, st) : peeled.body;
      const last = body[body.length - 1];
      if (Math.hypot(last[0] - peeled.end[0], last[1] - peeled.end[1]) < 0.05) return body;
      return body.concat([[peeled.end[0], peeled.end[1]]]);
    }
    return align ? align(path, st) : path;
  }
  function segLen(b, s) {
    const a = b.nodes[s.a], n = b.nodes[s.b];
    if (!a || !n) return 0;
    return Math.hypot(n.x - a.x, n.y - a.y);
  }
  function linksOf(b, nodeId, except) {
    const out = [];
    for (const id in b.segs) {
      const s = b.segs[id];
      if (!s || id === except) continue;
      if (s.a === nodeId || s.b === nodeId) out.push(s);
    }
    return out;
  }
  function knownFlow(st, seg, term) {
    let q = 0;
    try {
      const calc = window.__rrCalc && window.__rrCalc();
      const row = calc && calc[st] && calc[st].segs && calc[st].segs[seg.id];
      if (row && row.Q > 20) q = row.Q;
    } catch (e) { /* no calc yet */ }
    if (!(q > 20) && term && term.flowOverride > 20) q = term.flowOverride;
    if (!(q > 20) && seg && seg.qFix > 20) q = seg.qFix;
    return q > 20 ? q : 0;
  }
  function markFlex(seg, dn) {
    let changed = false;
    if (seg.shape !== "round" || seg.dMm !== dn || !seg.flex || seg.duty !== "branch") {
      seg.shape = "round";
      seg.flex = 1;
      seg.duty = "branch";
      seg.dMm = dn;
      delete seg.wMm;
      delete seg.hMm;
      delete seg.w;
      delete seg.h;
      changed = true;
    }
    return changed;
  }
  let flexStores = null;
  // P26: a closed loop (two parallel joins between the same branch and trunk)
  // is broken at its shortest joint-to-joint link; stubs left behind go too.
  function applyLoops() {
    const p = project();
    if (!p || !p.storeys) return false;
    let changed = false;
    for (const st in p.storeys) {
      if (flexStores && !flexStores.has(st)) continue;
      const b = p.storeys[st];
      if (!b || !b.nodes || !b.segs) continue;
      const par = {};
      const find = (k) => { if (!(k in par)) par[k] = k; while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; };
      const list = Object.values(b.segs).filter(s => s && b.nodes[s.a] && b.nodes[s.b]).sort((x, y) => segLen(b, y) - segLen(b, x));
      const cut = [];
      for (const s of list) {
        const ra = find(s.a), rb = find(s.b);
        if (ra !== rb) { par[rb] = ra; continue; }
        if (b.nodes[s.a].kind === "joint" && b.nodes[s.b].kind === "joint") cut.push(s);
      }
      for (const s of cut) {
        delete b.segs[s.id];
        changed = true;
        let stack = [s.a, s.b];
        while (stack.length) {
          const id = stack.pop(), nd = b.nodes[id];
          if (!nd || nd.kind !== "joint") continue;
          const l = linksOf(b, id);
          if (l.length === 0) { delete b.nodes[id]; continue; }
          if (l.length === 1) { delete b.segs[l[0].id]; delete b.nodes[id]; stack.push(l[0].a === id ? l[0].b : l[0].a); }
        }
      }
    }
    return changed;
  }
  let geoSnap = null;
  let pendingResize = [];
  function flexReady(b, tid, chain, dn) {
    const head = chain[0];
    if (!head || (head.a !== tid && head.b !== tid)) return false;
    if (!head.flex || head.shape !== "round" || head.dMm !== dn || head.duty !== "branch") return false;
    const len = segLen(b, head);
    if (len > FLEX_M + 0.05) return false;
    if (chain.length > 1 && len < FLEX_M - 0.15) return false;
    return true;
  }
  function applyFlex() {
    const p = project();
    if (!p || !p.storeys) return false;
    let changed = false;
    for (const st in p.storeys) {
      if (flexStores && !flexStores.has(st)) continue;
      const b = p.storeys[st];
      if (!b || !b.nodes || !b.segs) continue;
      const terms = [];
      for (const id in b.nodes) if (b.nodes[id] && b.nodes[id].kind === "terminal") terms.push(id);
      for (const tid of terms) {
        const term = b.nodes[tid];
        if (!term) continue;
        const first = linksOf(b, tid)[0];
        if (!first) continue;
        const chain = [];
        let cur = tid;
        let guard = 0;
        while (guard++ < 8) {
          const opts = linksOf(b, cur).filter((s) => !chain.includes(s));
          if (opts.length !== 1) break;
          const s = opts[0];
          const other = s.a === cur ? s.b : s.a;
          const node = b.nodes[other];
          if (!node) break;
          chain.push(s);
          const len = chain.reduce((n, seg) => n + segLen(b, seg), 0);
          cur = other;
          if (len >= FLEX_M - 0.02) break;
          if (node.kind === "source" || node.kind === "riser" || node.kind === "terminal") break;
          if (linksOf(b, other).length > 2) break;
        }
        if (!chain.length) continue;
        const q = knownFlow(st, chain[0], term) || knownFlow(st, chain[chain.length - 1], term);
        const dn = Math.max(flexDn(q || 80), spigotDn(term));
        if (flexReady(b, tid, chain, dn)) continue;
        const total = chain.reduce((n, seg) => n + segLen(b, seg), 0);
        if (chain.length === 1 && total <= FLEX_M + 0.05) {
          if (markFlex(chain[0], dn)) changed = true;
          continue;
        }
        const head = chain[0];
        const headLen = segLen(b, head);
        const otherId = head.a === tid ? head.b : head.a;
        const other = b.nodes[otherId];
        if (!other || headLen < 0.05) continue;
        if (head.flex && headLen <= FLEX_M + 0.05 && headLen >= FLEX_M - 0.08 && head.shape === "round" && head.dMm === dn) continue;
        if (headLen < FLEX_M - 0.05 && chain.length >= 2) {
          const nxt = chain[1];
          const farId = nxt.a === otherId ? nxt.b : nxt.a;
          const far = b.nodes[farId];
          if (!far) continue;
          const nlen = segLen(b, nxt);
          if (nlen < 0.05) continue;
          const take = Math.min(FLEX_M - headLen, nlen);
          const ux = (far.x - other.x) / nlen;
          const uy = (far.y - other.y) / nlen;
          const px = +(other.x + ux * take).toFixed(3);
          const py = +(other.y + uy * take).toFixed(3);
          const sys = head.sys || nxt.sys || term.sys;
          delete b.segs[head.id];
          if (nlen - take < 0.08) {
            delete b.segs[nxt.id];
            if (other.kind === "joint" && !linksOf(b, otherId).length) delete b.nodes[otherId];
            const fid = takeId("S");
            b.segs[fid] = {
              id: fid, a: tid, b: farId, sys: sys, duty: "branch",
              shape: "round", flex: 1, dMm: dn,
            };
          } else {
            const nid = takeId("N");
            b.nodes[nid] = { id: nid, kind: "joint", x: px, y: py, sys: sys, duty: "branch" };
            if (nxt.a === otherId) nxt.a = nid;
            else nxt.b = nid;
            nxt.duty = nxt.duty || "branch";
            if (other.kind === "joint" && !linksOf(b, otherId).length) delete b.nodes[otherId];
            const fid = takeId("S");
            b.segs[fid] = {
              id: fid, a: tid, b: nid, sys: sys, duty: "branch",
              shape: "round", flex: 1, dMm: dn,
            };
          }
          changed = true;
          continue;
        }
        if (headLen <= FLEX_M + 0.05) {
          if (markFlex(head, dn)) changed = true;
          continue;
        }
        const ux = (other.x - term.x) / headLen;
        const uy = (other.y - term.y) / headLen;
        const px = +(term.x + ux * FLEX_M).toFixed(3);
        const py = +(term.y + uy * FLEX_M).toFixed(3);
        const nid = takeId("N");
        b.nodes[nid] = {
          id: nid, kind: "joint", x: px, y: py,
          sys: head.sys || term.sys, duty: "branch",
        };
        head.a = otherId;
        head.b = nid;
        if (head.flex) {
          delete head.flex;
          delete head.dMm;
          delete head.shape;
        }
        head.duty = head.duty || "branch";
        const fid = takeId("S");
        b.segs[fid] = {
          id: fid, a: nid, b: tid,
          sys: head.sys || term.sys, duty: "branch",
          shape: "round", flex: 1, dMm: dn,
        };
        changed = true;
      }
    }
    return changed;
  }
  function ruleOn(id) {
    const c = concept();
    const items = c && c.routingRules && c.routingRules.items;
    if (!items || !items.length) return true;
    const r = items.find((x) => x.id === id);
    return !r || r.on !== false;
  }
  function ruleNum(id, k, dflt) {
    const c = concept();
    const items = c && c.routingRules && c.routingRules.items;
    const r = items && items.find((x) => x.id === id);
    if (r && r.on === false) return null;
    if (r && r.params && r.params[k] != null && r.params[k] !== "") return +r.params[k];
    return dflt;
  }
  function snapSection(m) {
    const steps = [0.1, 0.125, 0.16, 0.2, 0.25, 0.315, 0.4, 0.5, 0.63, 0.8, 1, 1.25, 1.6, 2];
    for (const s of steps) if (s >= m - 1e-6) return s;
    return steps[steps.length - 1];
  }
  function sectionFor(q, duty) {
    return sizedPreview(q, duty);
  }
  function sizeLocked(s) {
    return !!(s && (s.sizeLock || s.locked || s.pinned || s.manual));
  }
  function hasSize(s) {
    return !!(s && (s.wMm || s.hMm || s.dMm || s.w || s.h));
  }
  function wantSize(st, s) {
    if (!s || s.flex) return null;
    const q = knownFlow(st, s, null);
    if (!(q > 20)) return null;
    const side = sectionFor(q, s.duty || s.level || "dist");
    const round = side.shape === "round";
    return round
      ? { w: side.w, h: side.h, dMm: Math.round((side.d || side.w) * 1000), shape: "round" }
      : { w: side.w, h: side.h, wMm: Math.round(side.w * 1000), hMm: Math.round(side.h * 1000), shape: "rect" };
  }
  function sourceDist(b) {
    const adj = {};
    for (const id in b.segs) {
      const s = b.segs[id];
      if (!s) continue;
      (adj[s.a] || (adj[s.a] = [])).push(s.b);
      (adj[s.b] || (adj[s.b] = [])).push(s.a);
    }
    const dist = {};
    const q = [];
    for (const id in b.nodes) {
      const n = b.nodes[id];
      if (n && (n.kind === "source" || n.kind === "riser")) { dist[id] = 0; q.push(id); }
    }
    for (let i = 0; i < q.length; i++) {
      const u = q[i];
      for (const v of adj[u] || []) if (dist[v] == null) { dist[v] = dist[u] + 1; q.push(v); }
    }
    return dist;
  }
  function walkUp(b, seg, dist, into) {
    let cur = seg;
    const seen = new Set([seg.id]);
    let guard = 0;
    while (cur && guard++ < 60) {
      const da = dist[cur.a], db = dist[cur.b];
      if (da == null && db == null) break;
      const nodeId = (db == null || (da != null && da <= db)) ? cur.a : cur.b;
      const node = b.nodes[nodeId];
      if (!node || node.kind === "source" || node.kind === "riser") break;
      let nxt = null;
      for (const id in b.segs) {
        if (seen.has(id)) continue;
        const o = b.segs[id];
        if (!o || (o.a !== nodeId && o.b !== nodeId)) continue;
        const other = o.a === nodeId ? o.b : o.a;
        if (dist[other] != null && dist[nodeId] != null && dist[other] < dist[nodeId]) { nxt = o; break; }
      }
      if (!nxt) break;
      seen.add(nxt.id);
      into.add(nxt.id);
      cur = nxt;
    }
  }
  function applyRuleSize(stores, dirtyIds) {
    if (!ruleOn("vel") && !ruleOn("ratio")) return false;
    const p = project();
    if (!p || !p.storeys) return false;
    if (!stores || !stores.size) return false;
    pendingResize = pendingResize.filter((j) => !stores.has(j.st));
    let changed = false;
    for (const st of stores) {
      const b = p.storeys[st];
      if (!b || !b.segs || !b.nodes) continue;
      const direct = new Set();
      for (const key of dirtyIds || []) {
        const parts = String(key).split("|");
        if (parts[0] === st && b.segs[parts[1]]) direct.add(parts[1]);
      }
      if (!direct.size) continue;
      const upstream = new Set();
      const dist = sourceDist(b);
      for (const id of direct) if (b.segs[id]) walkUp(b, b.segs[id], dist, upstream);
      for (const id of direct) upstream.delete(id);
      const write = (s, side) => {
        if (!side) return false;
        if (side.shape === "round") {
          if (s.shape === "round" && s.dMm === side.dMm) return false;
          s.shape = "round";
          s.w = side.w;
          s.h = side.h;
          s.dMm = side.dMm;
          delete s.wMm;
          delete s.hMm;
          s.autoSize = 1;
          return true;
        }
        if (s.shape !== "round" && s.wMm === side.wMm && s.hMm === side.hMm) return false;
        delete s.dMm;
        s.shape = "rect";
        s.w = side.w;
        s.h = side.h;
        s.wMm = side.wMm;
        s.hMm = side.hMm;
        s.duty = s.duty || "dist";
        s.autoSize = 1;
        return true;
      };
      const consider = (id, mode) => {
        const s = b.segs[id];
        if (!s || s.flex) return;
        const a = b.nodes[s.a], bn = b.nodes[s.b];
        if (!a || !bn || a.kind === "terminal" || bn.kind === "terminal") return;
        const side = wantSize(st, s);
        if (!side) return;
        if (sizeLocked(s)) return;
        if (mode === "edit" || !hasSize(s)) {
          if (write(s, side)) changed = true;
          return;
        }
        if (s.wMm !== side.wMm || s.hMm !== side.hMm) pendingResize.push({ st, id, w: side.w, h: side.h, wMm: side.wMm, hMm: side.hMm });
      };
      for (const id of direct) consider(id, "edit");
      for (const id of upstream) consider(id, "up");
    }
    return changed;
  }
  window.__kcPendingResize = function () { return pendingResize.map((j) => ({ st: j.st, id: j.id, w: j.w, h: j.h, wMm: j.wMm, hMm: j.hMm })); };
  window.__kcApplyResize = function () {
    const jobs = pendingResize.slice();
    if (!jobs.length) return 0;
    const apply = () => {
      const p = project();
      if (!p) return;
      for (const job of jobs) {
        const b = p.storeys && p.storeys[job.st];
        const s = b && b.segs && b.segs[job.id];
        if (!s || sizeLocked(s)) continue;
        s.w = job.w;
        s.h = job.h;
        s.wMm = job.wMm;
        s.hMm = job.hMm;
        s.duty = s.duty || "dist";
        s.autoSize = 1;
      }
    };
    if (window.__kcCommit) window.__kcCommit(apply);
    else if (window.jarvisMutate) window.jarvisMutate(apply);
    else apply();
    pendingResize = [];
    return jobs.length;
  };
  window.__kcPreviewResize = function () {
    const jobs = pendingResize.slice();
    if (!jobs.length) {
      if (window.__kcToast) window.__kcToast("Nothing to resize");
      return;
    }
    let bar = document.getElementById("rrbar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "rrbar";
      document.body.appendChild(bar);
    }
    const n = jobs.length;
    bar.innerHTML = `<b>Resize ${n} upstream segment${n === 1 ? "" : "s"}</b> <span>Not applied.</span> <button type="button" id="kc-size-ok">Accept</button> <button type="button" id="kc-size-no">Reject</button>`;
    const ok = document.getElementById("kc-size-ok");
    const no = document.getElementById("kc-size-no");
    if (ok) ok.onclick = () => { bar.remove(); window.__kcApplyResize(); if (window.__kcToast) window.__kcToast("Resized " + n + " upstream segment" + (n === 1 ? "" : "s")); };
    if (no) no.onclick = () => bar.remove();
  };
  function lay(st, pts, sys, duty, q, startId) {
    const path = cleanPts(pts);
    if (path.length < 2 && !startId) return null;
    let prev = startId || null;
    const N = nodes(st);
    if (prev && N[prev] && path.length && Math.hypot(N[prev].x - path[0][0], N[prev].y - path[0][1]) > 0.45) {
      const id = addJoint(st, path[0][0], path[0][1], sys, duty);
      addSeg(st, prev, id, sys, duty, q);
      prev = id;
    }
    const from = prev && path.length && Math.hypot(N[prev].x - path[0][0], N[prev].y - path[0][1]) <= 0.45 ? 1 : 0;
    for (let i = from; i < path.length; i++) {
      let id = null;
      if (i === path.length - 1 && duty === "terminal") id = null;
      if (!id) id = addJoint(st, path[i][0], path[i][1], sys, duty);
      if (prev) addSeg(st, prev, id, sys, duty, q);
      prev = id;
    }
    return prev;
  }

  function materializeTrunk(t) {
    const c = concept();
    const p = project();
    if (!c || !p || !t || !t.pts || t.pts.length < 2) return;
    const shaft = (c.shafts || []).find((s) => s.id === t.shaftId) || null;
    const ahu = (c.ahus || []).find((a) => a.id === (t.ahuId || (shaft && shaft.ahuId))) || (c.ahus || [])[0] || null;
    const sys = t.sys || (shaft ? sysOf(shaft, c) : "");
    if (!sys) return;
    const q = flowGuess(c, shaft);
    const st = t.storey || (ahu && ahu.storey);
    if (!st) return;
    if (shaft) ensureRiser(shaft, sys, st);
    const duty = t.branch ? "branch" : (t.kind === "ahu-shaft" ? "main" : "dist");
    let qRun = duty === "branch" ? Math.max(80, q / 8) : q;
    let start = null;
    let room = null;
    if (duty === "main" && ahu) start = ensureSource(ahu, st, sys);
    else if (duty === "dist" && shaft) {
      const r = riserNode(st, shaft.id, sys) || riserNode(st, shaft.id, null);
      if (r) start = r.id;
    } else if (duty === "branch") {
      const first = t.pts[0];
      start = snapToNetwork(st, first[0], first[1], 2.5);
      const last = t.pts[t.pts.length - 1];
      room = roomAt(st, last[0], last[1]);
      const spec = c.airQuantities && c.airQuantities.rules && +c.airQuantities.rules.officeSpecific;
      qRun = room && spec > 0 ? Math.max(40, Math.round((room.area || 10) * spec)) : qRun;
    }
    if (duty === "main" && shaft && mainConnected(shaft, c)) return;
    if (p.storeys && p.storeys[st] && p.storeys[st].segs) {
      const have = p.storeys[st].segs;
      for (const sid in have) if (have[sid] && have[sid].routeId === t.id) return;
    }
    if (duty === "branch" && room) {
      const N0 = nodes(st);
      for (const id in N0) {
        const n = N0[id];
        if (!n || n.kind !== "terminal" || (n.sys && sys && n.sys !== sys)) continue;
        const got = [n.roomId, n.roomNo].some((v) => v != null && (String(v) === String(room.id) || String(v) === String(room.no)));
        if (got) return;
      }
    }
    const path = ruledPts(t.pts, st, duty === "branch");
    let end = lay(st, path, sys, duty, qRun, start);
    if ((duty === "main" || duty === "dist") && shaft && end) {
      const r = riserNode(st, shaft.id, sys) || riserNode(st, shaft.id, null);
      if (r && r.id !== end && start !== r.id) {
        const n = nodes(st)[end];
        if (n && Math.hypot(n.x - r.x, n.y - r.y) <= 0.6) end = rewire(st, end, r.id);
        else addSeg(st, end, r.id, sys, duty, qRun);
      } else if (r && duty === "main" && r.id !== end) {
        const n = nodes(st)[end];
        if (n && Math.hypot(n.x - r.x, n.y - r.y) <= 0.6) end = rewire(st, end, r.id);
        else addSeg(st, end, r.id, sys, "main", qRun);
      }
    }
    if (duty === "branch" && end && end !== start) {
      const N = nodes(st);
      const node = N[end];
      if (node && node.kind !== "riser" && node.kind !== "source") {
        node.kind = "terminal";
        node.duty = "terminal";
        node.sys = sys;
        node.roomNo = room ? room.no : "";
        node.roomId = room ? (room.id || room.no) : "";
        node.area = room ? room.area : 0;
        node.flowOverride = qRun;
        node.name = "Terminal / Diffuser " + (room && room.no ? room.no : "");
      }
    }
  }

  function commit(c, ids) {
    const list = (c.trunks || []).filter((t) => !ids || ids.indexOf(t.id) >= 0);
    const ranked = list.slice().sort((a, b) => (a.branch ? 1 : 0) - (b.branch ? 1 : 0));
    for (const t of ranked) {
      try { materializeTrunk(t); } catch (e) { /* keep going */ }
    }
    const drop = new Set(list.map((t) => t.id));
    c.trunks = (c.trunks || []).filter((t) => !drop.has(t.id));
    c.rconn = {};
    c.realRoutes = 1;
    gapCache = { sig: "", map: {} };
  }

  function redraw() {
    if (window.__jarvisRedraw) {
      try { window.__jarvisRedraw(); } catch (e) { /* view */ }
    }
  }
  let migrating = false;
  function segCount() {
    const p = project();
    if (!p) return 0;
    let n = 0;
    for (const id in p.storeys || {}) n += Object.keys((p.storeys[id] && p.storeys[id].segs) || {}).length;
    return n;
  }
  function migrate() {
    if (window.__kcMoving && window.__kcMoving()) return;
    if (migrating) return;
    const c = concept();
    const p = project();
    if (!c || !p) return;
    if (c.realRoutes || migrate._done) {
      migrate._done = true;
      return;
    }
    if (segCount() >= 25) {
      c.realRoutes = 1;
      migrate._done = true;
      return;
    }
    const trunks = (c.trunks || []).filter((t) => t && t.pts && t.pts.length > 1 && t.status !== "ignored");
    const hasConn = c.rconn && Object.keys(c.rconn).length;
    if (!trunks.length && !hasConn) {
      c.realRoutes = 1;
      migrate._done = true;
      return;
    }
    migrating = true;
    migrate._done = true;
    try {
      try { syncAhuVolumes(); } catch (e) { /* volumes stay until the next pass */ }
      if (!c.routePhase) c.routePhase = "setup";
      c.routed = c.routed || {};
      const pending = trunks.filter((t) => !c.routed[t.id]);
      if (pending.length) {
        const ranked = pending.slice().sort((a, b) => {
          const ra = a.kind === "ahu-shaft" ? 0 : a.branch ? 2 : 1;
          const rb = b.kind === "ahu-shaft" ? 0 : b.branch ? 2 : 1;
          return ra - rb;
        });
        let n = 0;
        for (const t of ranked) {
          try { materializeTrunk(t); c.routed[t.id] = 1; n++; } catch (e) { /* skip one */ }
        }
        if (n && window.__kcToast) window.__kcToast(n + " main line" + (n === 1 ? "" : "s") + " converted to ducts");
      }
      c.trunks = (c.trunks || []).filter((t) => t && !c.routed[t.id]);
      c.rconn = {};
      c.realRoutes = 1;
      gapCache = { sig: "", map: {} };
      try { redraw(); } catch (e) { /* view */ }
      paint();
    } finally {
      migrating = false;
    }
  }

  function already(it) {
    const c = concept();
    if (!c || !it) return false;
    const shaft = (c.shafts || []).find((s) => s.id === it.shaftId);
    if (it.branch) {
      const m = /([0-9]{2}-[0-9A-Za-z.]+)/.exec(it.name || "");
      const no = m ? m[1] : "";
      if (!no) return false;
      const N = nodes(it.storey);
      for (const id in N) if (N[id].kind === "terminal" && (N[id].roomNo === no || String(N[id].name || "").indexOf(no) >= 0)) return true;
      return false;
    }
    if (it.kind === "ahu-shaft" || it.level === "main") return shaft ? mainConnected(shaft, c) : false;
    if (!shaft || !it.storey) return false;
    return distReached(it.storey, shaft, c);
  }

  function labelOf(it) {
    if (!it) return "";
    if (it.branch) return "Branch";
    if (it.kind === "ahu-shaft" || it.level === "main") return "Main line";
    return "Distribution";
  }

  function gateSuggestions() {
    const St = window.__rrSuggest && window.__rrSuggest();
    if (!St || !St.items) return;
    const level = St.level === "dist" ? "dist" : "main";
    if (level === "main" && !allows("main")) {
      St.items = [];
      St.msg = "Main lines are not available in this phase.";
      return;
    }
    if (level === "dist" && !allows("dist") && !allows("branch")) {
      St.items = [];
      St.msg = "Distribution is not available until Main lines are the current or next phase.";
      return;
    }
    let items = St.items.slice();
    if (!allows("branch")) items = items.filter((it) => !it.branch);
    if (current() === "branch") items = items.filter((it) => it.branch);
    if (current() === "main" && level === "dist") items = items.filter((it) => !it.branch);
    items = items.filter((it) => !already(it));
    for (const it of items) {
      const lab = labelOf(it);
      it.routeLabel = lab;
      const bare = String(it.name || "")
        .replace(/^(Main line|Distribution line|Distribution|Branch|Terminal \/ Diffuser|Terminal)\s*[·:\-]?\s*/i, "")
        .replace(/^(Distribution|Branch to)\s+/i, "")
        .trim();
      it.name = lab + " · " + (bare || it.shaftId || "");
    }
    St.items = items;
    if (!items.length) {
      St.msg = level === "main"
        ? "Every assigned Shaft / Riser already has a Main line."
        : "Nothing new to suggest on this floor. Distribution and Branches already in place are left as they are.";
    }
  }

  function decorate(panel) {
    if (!panel) return;
    panel.querySelectorAll(".chip").forEach((el) => {
      const t = el.textContent.trim();
      if (t === "Main lines") el.textContent = "Main line";
    });
    const St = window.__rrSuggest && window.__rrSuggest();
    if (!St || !St.items) return;
    panel.querySelectorAll(".sgi").forEach((row) => {
      const id = row.querySelector("[data-sgi]");
      const it = id && St.items.find((x) => x.id === id.dataset.sgi);
      if (!it || row.querySelector(".rlabel")) return;
      const b = document.createElement("b");
      b.className = "rlabel";
      b.textContent = it.routeLabel || labelOf(it);
      const host = row.querySelector(".sgt b") || row.querySelector(".sgt");
      if (host) host.appendChild(b);
      if (it.branch) {
        const t = document.createElement("b");
        t.className = "rlabel term";
        t.textContent = "Terminal";
        host && host.appendChild(t);
      }
    });
    panel.querySelectorAll("input[name=sgl]").forEach((inp) => {
      const lab = inp.closest("label");
      inp.disabled = false;
      if (lab) lab.style.opacity = "";
    });
  }

  function phaseSlot() {
    const stray = document.getElementById("stepchip");
    if (stray) stray.remove();
    const jarvis = document.getElementById("jarvis");
    if (!jarvis) return null;
    const tab = jarvis.querySelector('.jtab.on[data-tab="phases"]');
    const steps = jarvis.querySelector(".dsteps");
    if (!tab || !steps || !steps.parentNode) {
      const old = document.getElementById("phasehost");
      if (old) old.remove();
      return null;
    }
    let host = document.getElementById("phasehost");
    if (!host || host.parentNode !== steps.parentNode) {
      if (host) host.remove();
      host = document.createElement("div");
      host.id = "phasehost";
      host.className = "rphase";
      steps.parentNode.insertBefore(host, steps);
    }
    return host;
  }
  function volSig() {
    const c = concept();
    if (!c) return "";
    return (c.ahus || []).map((a) => a.id + ":" + (a.qSup || 0) + ":" + (a.qEta || 0)).join(",");
  }
  function paint() {
    const stray = document.getElementById("stepchip");
    if (stray) stray.remove();
    const host = document.getElementById("phasehost");
    if (host) host.remove();
  }

  function esc(s) {
    return String(s).replace(/&/g, "\u0026amp;").replace(/</g, "\u0026lt;").replace(/>/g, "\u0026gt;");
  }
  function openGate(fromId, toId) {
    const miss = gaps(fromId);
    let host = document.getElementById("phasegate");
    if (!host) {
      host = document.createElement("div");
      host.id = "phasegate";
      document.body.appendChild(host);
    }
    const from = phaseById(fromId), to = phaseById(toId);
    host.hidden = false;
    host.innerHTML = `<div class="pgcard" role="dialog" aria-labelledby="pgt">
      <h2 id="pgt">${from.name} is not finished</h2>
      <p>These are still missing. You can stay and fix them, or continue to ${to.name} anyway. Nothing is drawn until you Accept a suggestion.</p>
      <ul>${miss.map((m) => "<li>" + esc(m) + "</li>").join("")}</ul>
      <div class="pgact"><button type="button" data-pg="stay">Stay</button><button type="button" data-pg="go" data-to="${toId}">Continue anyway</button></div>
    </div>`;
  }

  function openAssign() {
    const c = concept();
    if (!c) return;
    let host = document.getElementById("phaseassign");
    if (!host) {
      host = document.createElement("div");
      host.id = "phaseassign";
      document.body.appendChild(host);
    }
    const ahus = c.ahus || [];
    const rows = usedShafts(c).map((s) => {
      const opts = ahus.map((a) => `<option value="${a.id}" ${s.ahuId === a.id ? "selected" : ""}>${(a.name || a.id).split(" ").slice(0, 4).join(" ")}</option>`).join("");
      const air = airOf(s, c);
      return `<div class="asrow"><b>${s.id}</b><span>${(s.name || "").split(" (")[0]}</span>
        <select data-ahu="${s.id}"><option value="">AHU…</option>${opts}</select>
        <select data-air="${s.id}">
          <option value="" ${air ? "" : "selected"}>Air type…</option>
          <option value="SUP" ${air === "SUP" ? "selected" : ""}>Supply</option>
          <option value="ETA" ${air === "ETA" ? "selected" : ""}>Extract</option>
          <option value="SUP+ETA" ${air === "SUP+ETA" ? "selected" : ""}>Supply + extract</option>
        </select></div>`;
    }).join("");
    const vol = syncAhuVolumes() || {};
    const ahuVol = ahus.map((a) => {
      const v = vol[a.id] || { qSup: a.qSup || 0, qEta: a.qEta || 0, n: 0 };
      return `<div class="asrow"><b>AHU</b><span>${esc((a.name || a.id).split(" ").slice(0, 4).join(" "))}</span>
        <span>Supply ${fmtQ(v.qSup)} · Extract ${fmtQ(v.qEta)} m³/h · ${v.n || 0} rooms</span></div>`;
    }).join("");
    host.hidden = false;
    host.innerHTML = `<div class="pgcard" role="dialog" aria-labelledby="ast">
      <h2 id="ast">System setup</h2>
      <p>AHU air volume is the supply and extract of every room assigned to that AHU. It updates when the assignment or the room air quantities change. Each Shaft / Riser used for routing needs an AHU and an air type.</p>
      ${ahuVol || "<p>No AHU yet. Place one, then assign rooms and risers.</p>"}
      ${rows || "<p>No Shaft / Riser yet.</p>"}
      <div class="pgact"><button type="button" data-as="close">Close</button></div>
    </div>`;
  }

  function onAssignChange(t) {
    const c = concept();
    if (!c || !t) return;
    const apply = () => {
      if (t.dataset.ahu) {
        const s = (c.shafts || []).find((x) => x.id === t.dataset.ahu);
        if (s) s.ahuId = t.value || null;
      } else if (t.dataset.air) {
        const s = (c.shafts || []).find((x) => x.id === t.dataset.air);
        if (s) s.airType = t.value || "";
      } else if (t.dataset.qsup) {
        const a = (c.ahus || []).find((x) => x.id === t.dataset.qsup);
        if (a) a.qSup = +t.value || 0;
      } else if (t.dataset.qeta) {
        const a = (c.ahus || []).find((x) => x.id === t.dataset.qeta);
        if (a) a.qEta = +t.value || 0;
      }
    };
    if (window.jarvisMutate) window.jarvisMutate(apply);
    else apply();
    const chip = document.getElementById("phasehost");
    if (chip) delete chip.dataset.sig;
    paint();
  }

  function wheel(tk) {
    const phase = current();
    const draw = phase === "setup"
      ? { label: "Shaft", sub: "Riser", on: true, go: () => J().setTool("shaft"), active: tk === "shaft" }
      : phase === "branch"
        ? { label: "Branch", sub: "Duct", on: true, go: () => J().setTool("duct"), active: tk === "duct" }
        : phase === "dist"
          ? { label: "Distribution", sub: "Duct", on: true, go: () => J().setTool("duct"), active: tk === "duct" }
          : { label: "Main line", sub: "Duct", on: allows("main"), go: () => J().setTool("duct"), active: tk === "duct" };
    let place;
    if (phase === "setup") place = { label: "AHU", sub: "Place", on: true, go: () => J().setTool("ahu"), active: tk === "ahu" };
    else if (phase === "main") place = { label: "Distribution", sub: "Next", on: allows("dist"), go: () => J().setTool("duct"), active: tk === "duct" };
    else if (phase === "dist") place = { label: "Branch", sub: "Next", on: allows("branch"), go: () => J().setTool("duct"), active: tk === "duct" };
    else place = { label: "Terminal", sub: "Diffuser", on: true, go: () => J().setTool("terminal"), active: tk === "terminal" };
    return [
      { id: "select", label: "Select", sub: "", on: true, go: () => J().setTool("select"), active: tk === "select" || tk === "" },
      { id: "draw", label: draw.label, sub: draw.sub, on: draw.on, go: draw.go, active: draw.active },
      { id: "place", label: place.label, sub: place.sub, on: place.on, go: place.go, active: place.active },
      { id: "delete", label: "Delete", sub: "", on: true, go: () => J().deleteSelected(), active: tk === "delete" },
      { id: "props", label: "Properties", sub: "", on: true, go: () => {}, active: false },
    ];
  }

  function css() {
    if (document.getElementById("rphase-css")) return;
    const s = document.createElement("style");
    s.id = "rphase-css";
    s.textContent = `
#stepchip{display:none!important}
#phasehost.rphase{position:relative;margin:0 10px 8px;display:flex;flex-direction:column;gap:4px;padding:6px 8px;background:#f4f7fb;border-radius:10px;max-width:none}
#phasehost.rphase .rphases{display:flex;flex-wrap:wrap;gap:4px}
#phasehost.rphase [data-phase]{display:flex;align-items:center;gap:6px;background:transparent;border:0;border-radius:8px;padding:4px 8px;font-weight:700;font-size:12px;color:#243040;cursor:pointer}
#phasehost.rphase [data-phase] i{font-style:normal;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;background:#e3e9f1;font-size:10px}
#phasehost.rphase [data-phase].done i{background:#2fb36b;color:#fff}
#phasehost.rphase [data-phase].on{background:#1b2430;color:#fff}
#phasehost.rphase [data-phase].on i{background:#3a4555;color:#fff}
#phasehost.rphase .rhint{margin:0;font-size:11.5px;color:#3d4a5c;line-height:1.35}
#phasehost.rphase .avols{display:flex;flex-direction:column;gap:2px;font-size:11.5px;color:#243040}
#phasehost.rphase .avols span{color:#6b7686}
#phasehost.rphase .ract{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#phasehost.rphase .ract label{font-size:11.5px;color:#3d4a5c;display:flex;gap:4px;align-items:center}
#phasehost.rphase .ract input{width:64px;padding:3px 6px;border:1px solid #cfd6df;border-radius:7px}
#phasehost.rphase .ract button{font-size:12px}
.rlabel{display:inline-block;margin-left:6px;background:#1b2430;color:#f3c969;border-radius:6px;padding:0 5px;font-size:9.5px;letter-spacing:.03em;vertical-align:1px}
.rlabel.term{background:#0f6b4c;color:#e7fff4}
#phasegate,#phaseassign{position:fixed;inset:0;z-index:40;background:rgba(12,16,22,.45);display:flex;align-items:center;justify-content:center;padding:16px}
#phasegate[hidden],#phaseassign[hidden]{display:none}
.pgcard{width:min(460px,100%);background:#fff;color:#1b2430;border-radius:14px;padding:14px 16px;box-shadow:0 16px 50px rgba(0,0,0,.28)}
.pgcard h2{margin:0 0 6px;font-size:16px}
.pgcard p{margin:0 0 8px;font-size:13px;color:#3d4a5c}
.pgcard ul{margin:0 0 10px;padding-left:18px;max-height:240px;overflow:auto;font-size:13px}
.pgact{display:flex;gap:8px;justify-content:flex-end}
.pgact button{padding:7px 12px}
.asrow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0;font-size:12.5px}
.asrow b{width:52px}
.asrow span{flex:1;min-width:80px;color:#3d4a5c}
.asrow select,.asrow input{padding:4px 6px;border:1px solid #cfd6df;border-radius:7px}
.phbar,.phsw{display:none!important}
[data-ph="concept"]{display:none!important}
`;
    document.head.appendChild(s);
  }

  css();

  const prevAnn = window.__routeAnnotate;
  window.__routeAnnotate = function () {
    if (prevAnn) prevAnn();
    try { gateSuggestions(); } catch (e) { /* suggestions still show */ }
  };

  window.__kcRouteOutdoor = function (ahuId, paths, opts) {
    opts = opts || {};
    const c = concept();
    const ahu = (c && c.ahus || []).find((a) => a.id === ahuId);
    if (!ahu) return { ok: false };
    const st = opts.storey || ahu.storey;
    const apply = () => {
      ["ODA", "EHA"].forEach((sys) => {
        const pts = paths && paths[sys];
        if (!pts || pts.length < 2) return;
        const src = ensureSource(ahu, st, sys);
        const N = nodes(st);
        if (N[src]) { N[src].conn = sys; N[src].outdoor = 1; }
        let prev = src;
        const q = sys === "ODA" ? (+ahu.qSup || +ahu.qEta || 0) : (+ahu.qEta || +ahu.qSup || 0);
        for (let i = 1; i < pts.length; i++) {
          const last = i === pts.length - 1;
          let id;
          if (last) {
            id = takeId("N");
            N[id] = {
              id: id, kind: "terminal", sys: sys, x: +pts[i][0], y: +pts[i][1],
              role: sys === "ODA" ? "intake" : "exhaust", onFacade: 1, outdoor: 1,
              name: sys === "ODA" ? "Intake" : "Exhaust",
            };
          } else id = addJoint(st, pts[i][0], pts[i][1], sys, "main");
          const sid = addSeg(st, prev, id, sys, "main", q);
          const seg = sid && segs(st)[sid];
          if (seg) { seg.outdoor = 1; seg.qFix = q; seg.origin = "jarvis"; }
          prev = id;
        }
      });
    };
    if (window.__kcCommit) window.__kcCommit(apply);
    else if (window.jarvisMutate) window.jarvisMutate(apply);
    else apply();
    return { ok: true };
  };

  window.__routePhaseCommit = commit;
  window.__routePhase = {
    current: current,
    set: setPhase,
    advance: advance,
    allows: allows,
    gaps: gaps,
    wheel: wheel,
    velocity: velocity,
  };
  window.__routePhasePaint = paint;

  document.addEventListener("click", (ev) => {
    const t = ev.target.closest && ev.target.closest("button, [data-phase]");
    if (!t) return;
    if (t.dataset.tab === "phases" || t.dataset.tab === "chat") setTimeout(paint, 0);
    if (t.dataset.rsub) {
      ev.preventDefault();
      setPhase(t.dataset.rsub, true);
      if (window.__jarvisGoPhase) window.__jarvisGoPhase("g");
      return;
    }
    if (t.dataset.phase) {
      ev.preventDefault();
      setPhase(t.dataset.phase, false);
      return;
    }
    if (t.dataset.adv != null) { ev.preventDefault(); advance(); return; }
    if (t.dataset.assign != null) { ev.preventDefault(); openAssign(); return; }
    if (t.dataset.pg === "stay") { document.getElementById("phasegate").hidden = true; return; }
    if (t.dataset.pg === "go") {
      document.getElementById("phasegate").hidden = true;
      writePhase(t.dataset.to);
      return;
    }
    if (t.dataset.as === "close") { document.getElementById("phaseassign").hidden = true; }
  });
  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (!t) return;
    if (t.id === "route-v") return;
    if (t.dataset && (t.dataset.ahu || t.dataset.air || t.dataset.qsup || t.dataset.qeta)) onAssignChange(t);
  });

  const panelObs = new MutationObserver(() => {
    const panel = document.getElementById("v10sg");
    if (panel && panel.style.display !== "none") decorate(panel);
  });
  function watchPanel() {
    const panel = document.getElementById("v10sg");
    if (!panel) { setTimeout(watchPanel, 600); return; }
    panelObs.observe(panel, { childList: true, subtree: true });
    decorate(panel);
  }
  watchPanel();

  function watchJarvis() {
    const jarvis = document.getElementById("jarvis");
    if (!jarvis) { setTimeout(watchJarvis, 400); return; }
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        try { paint(); } catch (e) { /* phases */ }
      });
    }).observe(jarvis, { childList: true });
  }
  watchJarvis();

  let settleN = 0;
  function takeSnap() {
    const p = project();
    const snap = {};
    if (!p || !p.storeys) return snap;
    for (const st in p.storeys) {
      const b = p.storeys[st];
      if (!b) continue;
      const segs = {};
      const nodes = b.nodes || {};
      for (const id in b.segs || {}) {
        const s = b.segs[id];
        if (!s) continue;
        const a = nodes[s.a], bn = nodes[s.b];
        segs[id] = a && bn ? [s.a, s.b, +a.x, +a.y, +bn.x, +bn.y, s.flex ? 1 : 0].join(",") : "";
      }
      snap[st] = segs;
    }
    return snap;
  }
  function editedSinceSnap() {
    const next = takeSnap();
    if (!geoSnap) {
      geoSnap = next;
      return { stores: new Set(), segs: new Set(), next };
    }
    const stores = new Set();
    const segs = new Set();
    const sts = new Set([...Object.keys(geoSnap), ...Object.keys(next)]);
    for (const st of sts) {
      const a = geoSnap[st] || {};
      const b = next[st] || {};
      const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
      for (const id of ids) if (a[id] !== b[id]) { stores.add(st); segs.add(st + "|" + id); }
    }
    return { stores, segs, next };
  }
  /* P51 — sizes the app wrote itself (autoSize, or any stored size that is not size-locked, pinned, manual or flex)
     follow the velocity limit: when the project max velocity / pressure gradient or a library velocity changes,
     they are sized again. Engineer sizes (sizeLock), pinned and flex ducts stay. Rough, like the rest. */
  let limitSig = null;
  function limitsNow() {
    const pr = project(), st = (pr && pr.settings) || {};
    let vel = "";
    try { if (window.__kcVelFor) vel = ["main", "dist", "branch"].map((k) => window.__kcVelFor(k)).join(","); } catch { vel = ""; }
    return [st.vmax, st.rmax, st.maxW, vel].join("|");
  }
  function isAutoSize(s) {
    if (!s || s.flex || sizeLocked(s)) return false;
    return !!(s.autoSize || s.wMm || s.hMm || s.dMm);
  }
  let limitProj = null;
  function resizeAutoOnLimits() {
    const sig = limitsNow();
    const p = project();
    if (!p || !p.storeys) return false;
    // a loaded / new project starts from its own limits (no resize on load)
    if (limitSig === null || limitProj !== p.storeys) { limitSig = sig; limitProj = p.storeys; return false; }
    if (sig === limitSig) return false;
    limitSig = sig;
    let n = 0;
    for (const st in p.storeys) {
      const b = p.storeys[st];
      if (!b || !b.segs || !b.nodes) continue;
      for (const id in b.segs) {
        const s = b.segs[id];
        if (!isAutoSize(s)) continue;
        const a = b.nodes[s.a], bn = b.nodes[s.b];
        if (!a || !bn || a.kind === "terminal" || bn.kind === "terminal") continue;
        const side = wantSize(st, s);
        if (!side) continue;
        if (side.shape === "round") { if (s.shape === "round" && s.dMm === side.dMm) continue; s.shape = "round"; s.dMm = side.dMm; delete s.wMm; delete s.hMm; }
        else { if (s.shape !== "round" && s.wMm === side.wMm && s.hMm === side.hMm) continue; s.shape = "rect"; s.wMm = side.wMm; s.hMm = side.hMm; delete s.dMm; }
        s.w = side.w; s.h = side.h; s.autoSize = 1; n++;
      }
    }
    (window.__jmAutoResizeLog || (window.__jmAutoResizeLog = [])).push({ at: Date.now(), sig, resized: n });
    return n > 0;
  }
  window.__jmResizeAutoOnLimits = resizeAutoOnLimits;
  window.__jmIsAutoSize = isAutoSize;
  function settle() {
    if (window.__skipSettle) { geoSnap = takeSnap(); settleN = 0; return; }
    try { if (resizeAutoOnLimits()) { geoSnap = takeSnap(); redraw(); return; } } catch (e) { console.warn("auto sizes", e); }
    if (window.__kcMoving && window.__kcMoving()) return;
    if (settleN > 3) { settleN = 0; return; }
    const diff = editedSinceSnap();
    if (!diff.stores.size) { settleN = 0; return; }
    flexStores = diff.stores;
    let changed = false;
    try { syncAhuVolumes(); } catch (e) { /* volumes */ }
    try { if (applyLoops()) changed = true; } catch (e) { /* loops */ }
    try { if (applyFlex()) changed = true; } catch (e) { /* flex on the next pass */ }
    try { if (window.__rrConform && window.__rrConform()) changed = true; } catch (e) { /* rules */ }
    try { if (applyRuleSize(diff.stores, diff.segs)) changed = true; } catch (e) { /* section */ }
    flexStores = null;
    geoSnap = takeSnap();
    if (!changed) { settleN = 0; return; }
    settleN++;
    redraw();
  }

  // Run the same post-edit passes settle() runs after an Accept, synchronously,
  // so Route storey can price a card on exactly the network Accept produces.
  // The caller snapshots and restores the model; geoSnap is put back here.
  window.__routeSettleSync = function (recalc) {
    const saved = geoSnap;
    let passes = 0;
    try {
      for (; passes < 4; passes++) {
        const diff = editedSinceSnap();
        if (!diff.stores.size) break;
        flexStores = diff.stores;
        let changed = false;
        try { if (applyLoops()) changed = true; } catch (e) { /* loops */ }
        try { if (applyFlex()) changed = true; } catch (e) { /* flex */ }
        try { if (window.__rrConform && window.__rrConform()) changed = true; } catch (e) { /* rules */ }
        try { if (applyRuleSize(diff.stores, diff.segs)) changed = true; } catch (e) { /* section */ }
        flexStores = null;
        geoSnap = takeSnap();
        if (recalc) recalc();
        if (!changed) break;
      }
    } finally {
      flexStores = null;
      geoSnap = saved;
    }
    return passes;
  };

  function armUndoSkip() {
    if (typeof Ds === "function" && !Ds.__noSettle) {
      const orig = Ds;
      const wrapped = function () {
        window.__skipSettle = 1;
        try { return orig.apply(this, arguments); }
        finally { queueMicrotask(function () { window.__skipSettle = 0; }); }
      };
      wrapped.__noSettle = 1;
      Ds = wrapped;
    }
    if (typeof Vd === "function" && !Vd.__noSettle) {
      const orig = Vd;
      const wrapped = function () {
        window.__skipSettle = 1;
        try { return orig.apply(this, arguments); }
        finally { queueMicrotask(function () { window.__skipSettle = 0; }); }
      };
      wrapped.__noSettle = 1;
      Vd = wrapped;
    }
  }
  function boot() {
    if (!J() || !concept()) { setTimeout(boot, 400); return; }
    armUndoSkip();
    const prev = window.__afterJarvisRender;
    if (!prev || !prev.__phased) {
      const wrapped = function () {
        try { prev && prev(); } catch (e) { /* rules */ }
        try { migrate(); } catch (e) { /* keep the loaded model */ }
        try { settle(); } catch (e) { /* flex and rules */ }
        try { paint(); } catch (e) { /* phases */ }
      };
      wrapped.__phased = true;
      window.__afterJarvisRender = wrapped;
    }
    try { migrate(); } catch (e) { /* leave the loaded model */ }
    try { settle(); } catch (e) { /* flex and rules */ }
    paint();
  }
  boot();
  setInterval(() => { try { paint(); } catch (e) { /* chip */ } }, 1200);
})();
