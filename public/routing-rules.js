/* Routing rules. Defaults are copied into the project. Nothing is rerouted without Accept. */
(function () {
  if (!window.__BUILDING) return;
  try { localStorage.setItem("jarvis-fresh-route", "1"); } catch (e) { /* keep the network */ }
  window.__noConceptLines = true;
  const DEFAULTS = [
    { id: "I32", name: "Orthogonal", on: true, reason: "Each run follows the nearest walls, even when the building is not right-angled. A penetration stays square to the wall it crosses.", params: { tolDeg: 0 } },
    { id: "straight", name: "Straight between fittings", on: true, reason: "Keep a straight piece between bends.", params: { kDia: 3 } },
    { id: "corridor", name: "Prefer corridors", on: true, reason: "Corridors cost less than rooms.", params: { perM: 1, room: 4, avoid: "meeting,server" } },
    { id: "clear", name: "Clearance", on: true, reason: "Clear of walls.", params: { mm: 100 } },
    { id: "keep", name: "Keep-outs", on: true, reason: "Do not cross keep-outs or pinned objects.", params: {} },
    { id: "bendPen", name: "Bend penalty", on: true, reason: "Cost added for each 90° bend.", params: { m: 1.5 } },
    { id: "bendMax", name: "Bends per branch", on: true, reason: "Soft limit. A route may still break it.", params: { n: 6 } },
    { id: "penPen", name: "Penetration penalty", on: true, reason: "Cost added for each wall crossing.", params: { m: 25 } },
    { id: "layer", name: "Void layer", on: true, reason: "Main lines in one ceiling band. Branches drop from it.", params: { lo: 0.25, hi: 0.55 } },
    { id: "fire", name: "Fire crossings", on: true, reason: "Cross a compartment as little as possible. Flag a damper.", params: {} },
    { id: "vel", name: "Target velocity", on: true, reason: "Main line, Distribution line, Branch and Terminal / Diffuser.", params: { v: 5.5, tol: 0.5 } },
    { id: "trades", name: "Other trades", on: true, reason: "Do not cross reserved zones.", params: {} },
    { id: "shaft", name: "Risers in shafts", on: true, reason: "Each Shaft / Riser stays in its shaft. The run there is the short path aligned to the walls.", params: {} },
    { id: "ratio", name: "Target ratio 4:1", on: true, reason: "Duct section stays within the ratio.", params: { ratio: 4 } },
  ];

  const PARAMS = {
    I32: [{ k: "tolDeg", label: "Tolerance °", step: 1 }],
    straight: [{ k: "kDia", label: "× diameter", step: 0.5 }],
    corridor: [{ k: "perM", label: "Corridor /m", step: 0.5 }, { k: "room", label: "Room /m", step: 0.5 }, { k: "avoid", label: "Avoid", text: true }],
    clear: [{ k: "mm", label: "mm", step: 10 }],
    bendPen: [{ k: "m", label: "m / 90°", step: 0.5 }],
    bendMax: [{ k: "n", label: "Max", step: 1 }],
    penPen: [{ k: "m", label: "m", step: 1 }],
    layer: [{ k: "lo", label: "From m", step: 0.05 }, { k: "hi", label: "To m", step: 0.05 }],
    vel: [{ k: "v", label: "m/s", step: 0.1 }, { k: "tol", label: "±", step: 0.1 }],
    ratio: [{ k: "ratio", label: "Max w:h", step: 0.5 }],
  };

  let draft = null;
  let preview = null;
  let cache = null;
  const wallsOf = new Map();
  const roomsOf = new Map();
  const gridOf = new Map();

  function J() { return window.__jarvisApi || window.jarvis; }
  function concept() { return J().concept; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function defaults() {
    return DEFAULTS.map((r) => ({ id: r.id, name: r.name, on: r.on, reason: r.reason, params: { ...r.params } }));
  }
  function pack() {
    const c = concept();
    if (!c.routingRules || !Array.isArray(c.routingRules.items)) c.routingRules = { v: 1, items: defaults() };
    const base = defaults();
    const byId = new Map(base.map((d) => [d.id, d]));
    c.routingRules.items = c.routingRules.items.filter((r) => r && r.id !== "bends" && !/max\.?\s*bends|bend budget/i.test(r.name || ""));
    const have = new Set(c.routingRules.items.map((r) => r.id));
    for (const d of base) if (!have.has(d.id)) c.routingRules.items.push(clone(d));
    for (const r of c.routingRules.items) {
      const d = byId.get(r.id);
      if (!d) continue;
      r.name = d.name;
      r.reason = d.reason;
      r.params = Object.assign({}, d.params, r.params || {});
    }
    const order = base.map((d) => d.id);
    c.routingRules.items.sort((a, b) => {
      const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    return c.routingRules;
  }
  function saved() { return pack().items; }
  function view() { return draft || saved(); }
  function rule(id, list) { return (list || view()).find((r) => r.id === id); }
  function on(id, list) { const r = rule(id, list); return !r || r.on !== false; }
  function p(id, k, list) { const r = rule(id, list); return r && r.params ? r.params[k] : undefined; }

  function storeyJson(id) {
    const node = document.getElementById("storey-" + id);
    if (!node) return null;
    try { return JSON.parse(node.textContent); } catch { return null; }
  }
  function walls(st) {
    if (wallsOf.has(st)) return wallsOf.get(st);
    const data = storeyJson(st);
    const out = [];
    for (const w of (data && data.walls) || []) {
      if (!w || w.length < 4) continue;
      const len = Math.hypot(w[2] - w[0], w[3] - w[1]);
      if (len < 1.2) continue;
      out.push({ x1: w[0], y1: w[1], x2: w[2], y2: w[3], len, kind: w[4] | 0, ang: Math.atan2(w[3] - w[1], w[2] - w[0]) });
    }
    wallsOf.set(st, out);
    return out;
  }
  function rooms(st) {
    if (roomsOf.has(st)) return roomsOf.get(st);
    const data = storeyJson(st);
    const out = ((data && data.rooms) || []).filter((r) => r.pts && r.pts.length >= 3);
    roomsOf.set(st, out);
    return out;
  }
  function active() { return J().activeSt; }

  function angNorm(a) {
    a = a % Math.PI;
    if (a < 0) a += Math.PI;
    return a;
  }
  function storeyGrid(st) {
    if (gridOf.has(st)) return gridOf.get(st);
    let s = 0, c = 0, len = 0;
    for (const w of walls(st)) {
      const g = angNorm(w.ang) % (Math.PI / 2);
      const t = g * 4;
      s += Math.sin(t) * w.len;
      c += Math.cos(t) * w.len;
      len += w.len;
    }
    let ang = 0;
    if (len > 0) {
      let a = Math.atan2(s, c) / 4;
      if (a < 0) a += Math.PI / 2;
      let deg = a * 180 / Math.PI;
      if (deg < 8 || deg > 82) deg = 0;
      ang = deg * Math.PI / 180;
    }
    gridOf.set(st, ang);
    return ang;
  }
  function distPointSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    if (l2 < 1e-8) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function segHit(a, b, w) {
    const r = segIntersect(a[0], a[1], b[0], b[1], w.x1, w.y1, w.x2, w.y2);
    return r != null;
  }
  function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const rxs = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    if (Math.abs(rxs) < 1e-9) return null;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / rxs;
    const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / rxs;
    if (t > 0.02 && t < 0.98 && u > 0.02 && u < 0.98) return t;
    return null;
  }
  function inside(room, x, y) {
    const pts = room.pts;
    let n = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) n++;
    }
    return n % 2 === 1;
  }
  function avoidRoom(room, list) {
    const name = (room.name || "").toLowerCase();
    if (/flur|corridor|traffic|diele/.test(name)) return false;
    const bits = String(list || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
    return bits.some((a) => {
      if (a === "meeting") return /besprech|meeting|konferenz|conference/.test(name);
      if (a === "server") return /server|rechen|technik|elt/.test(name);
      return name.includes(a);
    });
  }
  function clusterDirs(list) {
    const bins = [];
    const tol = 7 * Math.PI / 180;
    for (const w of list) {
      const ang = angNorm(w.ang);
      let hit = null;
      for (const b of bins) {
        let d = Math.abs(ang - b.ang);
        if (d > Math.PI / 2) d = Math.PI - d;
        if (d <= tol) { hit = b; break; }
      }
      if (!hit) bins.push({ ang, len: w.len });
      else {
        if (w.len > hit.len) hit.ang = ang;
        hit.len += w.len;
      }
    }
    bins.sort((a, b) => b.len - a.len);
    return bins;
  }
  function dirsNear(st, x, y) {
    const near = [];
    const all = walls(st);
    for (const w of all) {
      if (distPointSeg(x, y, w.x1, w.y1, w.x2, w.y2) <= 8) near.push(w);
    }
    const src = near.length ? near : all;
    return clusterDirs(src).slice(0, 4);
  }
  function legAligned(a, b, dirs, tolDeg) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.hypot(dx, dy) < 0.25) return true;
    if (!dirs.length) return true;
    const ang = angNorm(Math.atan2(dy, dx));
    const tol = ((+tolDeg || 0) + 3) * Math.PI / 180;
    return dirs.some((w) => {
      let d = Math.abs(ang - w.ang);
      if (d > Math.PI / 2) d = Math.PI - d;
      return d <= tol;
    });
  }
  function dogleg(a, b, dirs) {
    if (!dirs || dirs.length < 2) return null;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const direct = Math.hypot(dx, dy);
    let best = null;
    const n = Math.min(dirs.length, 4);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const u = [Math.cos(dirs[i].ang), Math.sin(dirs[i].ang)];
        const v = [Math.cos(dirs[j].ang), Math.sin(dirs[j].ang)];
        const det = u[0] * v[1] - u[1] * v[0];
        if (Math.abs(det) < 0.2) continue;
        const s = (dx * v[1] - dy * v[0]) / det;
        const t = (u[0] * dy - u[1] * dx) / det;
        const len = Math.abs(s) + Math.abs(t);
        if (len > direct * 1.85 + 2) continue;
        const score = len + i * 0.05;
        if (!best || score < best.score) best = { score, c: [a[0] + s * u[0], a[1] + s * u[1]] };
      }
    }
    return best;
  }
  function alignChain(pts, st) {
    if (!pts || pts.length < 2) return pts ? pts.map((q) => [q[0], q[1]]) : [];
    const tol = +p("I32", "tolDeg") || 0;
    const out = [[+pts[0][0], +pts[0][1]]];
    for (let i = 1; i < pts.length; i++) {
      const a = out[out.length - 1];
      const b = pts[i];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (Math.hypot(dx, dy) < 0.05) continue;
      const end = [+b[0].toFixed(3), +b[1].toFixed(3)];
      const dirs = dirsNear(st, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      if (legAligned(a, b, dirs, tol)) {
        out.push(end);
        continue;
      }
      const turn = dogleg(a, b, dirs);
      if (!turn) { out.push(end); continue; }
      const c = [+turn.c[0].toFixed(3), +turn.c[1].toFixed(3)];
      if (Math.hypot(c[0] - a[0], c[1] - a[1]) > 0.05 && Math.hypot(c[0] - end[0], c[1] - end[1]) > 0.05) out.push(c);
      if (Math.hypot(end[0] - out[out.length - 1][0], end[1] - out[out.length - 1][1]) > 0.05) out.push(end);
    }
    if (out.length < 2) out.push([+pts[pts.length - 1][0].toFixed(3), +pts[pts.length - 1][1].toFixed(3)]);
    return out;
  }
  function shortAlign(pts, st) {
    const aligned = alignChain(pts, st);
    if (!pts || pts.length < 3) return aligned;
    const span = alignChain([pts[0], pts[pts.length - 1]], st);
    if (pathLen(aligned) > pathLen(span) * 1.25 + 1.5) return span;
    return aligned;
  }
  function pathLen(pts) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return L;
  }
  function pathChanged(a, b) {
    if (!a || !b || a.length !== b.length) return true;
    for (let i = 0; i < a.length; i++) if (Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]) > 0.05) return true;
    return false;
  }
  function canSquare(obj) {
    return pathChanged(obj.pts, alignChain(obj.pts, obj.storey));
  }

  function objects() {
    const c = concept();
    const out = [];
    for (const t of c.trunks || []) {
      if (!t.pts || t.pts.length < 2 || t.status === "ignored") continue;
      if (window.__scopeStorey && t.storey && !window.__scopeStorey(t.storey)) continue;
      out.push({ kind: "trunk", id: t.id, storey: t.storey, pts: t.pts, name: t.name || t.id, shaftId: t.shaftId, level: t.kind === "ahu-shaft" ? "main" : t.branch ? "branch" : "dist" });
    }
    const proj = J().project;
    const calcAll = (window.__rrCalc && window.__rrCalc()) || {};
    const storeys = (proj && proj.storeys) || {};
    for (const st in storeys) {
      if (window.__scopeStorey && !window.__scopeStorey(st)) continue;
      const bag = storeys[st];
      const nodes = bag && bag.nodes;
      const segs = bag && bag.segs;
      const calc = (calcAll[st] && calcAll[st].segs) || {};
      if (!nodes || !segs) continue;
      for (const id in segs) {
        const s = segs[id];
        const a = nodes[s.a], b = nodes[s.b];
        if (!a || !b) continue;
        const info = calc[id] || {};
        const flex = !!s.flex;
        const duty = flex ? "Flexible" : s.duty === "main" ? "Main line" : s.duty === "branch" ? "Branch" : terminalish(nodes, s) ? "Terminal / Diffuser" : "Distribution";
        const level = flex ? "flex" : s.duty === "main" ? "main" : (s.duty === "branch" || terminalish(nodes, s)) ? "branch" : "dist";
        out.push({ kind: "seg", id, storey: st, pts: [[a.x, a.y], [b.x, b.y]], name: duty, calc: info, a: s.a, b: s.b, level: level, flex: flex, duty: s.duty || "", routeId: s.routeId || "", manual: s.origin ? s.origin === "engineer" : !s.routeId });
      }
    }
    return out;
  }
  function terminalish(nodes, seg) {
    const a = nodes[seg.a], b = nodes[seg.b];
    return (a && a.kind === "terminal") || (b && b.kind === "terminal");
  }

  function breaksOf(obj, list) {
    if (obj.flex) return [];
    const bad = [];
    const pts = obj.pts;
    const st = obj.storey;
    if (on("I32", list)) {
      const tol = +p("I32", "tolDeg", list) || 0;
      let diag = 0, penDeg = 0;
      const ws = walls(st);
      for (let i = 1; i < pts.length; i++) {
        const midX = (pts[i - 1][0] + pts[i][0]) / 2, midY = (pts[i - 1][1] + pts[i][1]) / 2;
        const dirs = dirsNear(st, midX, midY);
        if (!legAligned(pts[i - 1], pts[i], dirs, tol)) {
          const ang = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
          let best = 90;
          for (const w of dirs) {
            let d = Math.abs(angNorm(ang) - w.ang);
            if (d > Math.PI / 2) d = Math.PI - d;
            const deg = d * 180 / Math.PI;
            const off = Math.min(deg, Math.abs(90 - deg));
            if (off < best) best = off;
          }
          if (best > diag) diag = best;
        }
        const duct = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
        for (const w of ws) {
          if (!segHit(pts[i - 1], pts[i], w)) continue;
          if (badPenetration(duct, w.ang, tol)) {
            const off = Math.abs(90 - penDelta(duct, w.ang));
            if (off > penDeg) penDeg = off;
          }
        }
      }
      if (diag > 0.5 || penDeg > 0) {
        if (obj.manual) {
          const bits = [];
          if (diag > 0.5) bits.push("diagonal " + Math.round(diag) + "°");
          if (penDeg > 0) bits.push("penetration " + Math.round(penDeg) + "°");
          bad.push("Orthogonal · " + bits.join(", "));
        } else bad.push("Align");
      }
    }
    if (on("straight", list) && pts.length >= 3) {
      const k = +p("straight", "kDia", list) || 3;
      const dia = obj.calc && obj.calc.Dh ? obj.calc.Dh : 0.4;
      for (let i = 1; i < pts.length - 1; i++) {
        const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const bend = !colinear(pts[i - 1], pts[i], pts[i + 1]);
        if (bend && len < k * dia - 0.05) { bad.push("Straight between fittings"); break; }
      }
    }
    if (on("corridor", list)) {
      const avoid = p("corridor", "avoid", list);
      const rs = rooms(st);
      let hit = false;
      for (let i = 1; i < pts.length && !hit; i++) {
        const x = (pts[i - 1][0] + pts[i][0]) / 2, y = (pts[i - 1][1] + pts[i][1]) / 2;
        for (const room of rs) if (avoidRoom(room, avoid) && inside(room, x, y)) { hit = true; break; }
      }
      if (hit) bad.push("Prefer corridors");
    }
    if (on("clear", list)) {
      const mm = +p("clear", "mm", list) || 100;
      const need = mm / 1000;
      let minD = Infinity;
      const ws = walls(st);
      for (let i = 1; i < pts.length; i++) {
        const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) || 1e-6;
        const duct = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
        const n = Math.max(1, Math.ceil(len / 0.4));
        for (let k = 0; k <= n; k++) {
          const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / n;
          const y = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / n;
          for (const w of ws) {
            const wang = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
            let dlt = Math.abs(duct - wang);
            if (dlt > Math.PI) dlt = 2 * Math.PI - dlt;
            if (dlt > Math.PI / 2) dlt = Math.PI - dlt;
            if (dlt > 20 * Math.PI / 180) continue;
            const d = distPointSeg(x, y, w.x1, w.y1, w.x2, w.y2);
            if (d > 0.02 && d < minD) minD = d;
          }
        }
      }
      if (minD < need) bad.push(obj.manual ? `Clearance · ${Math.round(minD * 1000)} mm` : "Clearance");
    }
    if (on("keep", list)) {
      const zones = (concept().rules && concept().rules.keepOut) || [];
      const pins = concept().pins || [];
      let hit = false;
      for (const z of zones) {
        if (z.storey && z.storey !== st) continue;
        const poly = { pts: z.pts || z.outline || [] };
        if (poly.pts.length < 3) continue;
        for (let i = 1; i < pts.length; i++) if (inside(poly, (pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2)) hit = true;
      }
      for (const pin of pins) {
        if (pin.storey && pin.storey !== st) continue;
        if (pin.pinned === false) continue;
        const w = (pin.w || 400) / 2000;
        for (let i = 1; i < pts.length; i++) {
          const x = (pts[i - 1][0] + pts[i][0]) / 2, y = (pts[i - 1][1] + pts[i][1]) / 2;
          if (Math.abs(x - pin.x) <= w && Math.abs(y - pin.y) <= w) hit = true;
        }
      }
      if (hit) bad.push("Keep-outs");
    }
    if (on("layer", list) && obj.calc && obj.calc.z != null && obj.level === "main") {
      const z = +obj.calc.z;
      if (z < +p("layer", "lo", list) || z > +p("layer", "hi", list)) bad.push("Void layer");
    }
    if (on("fire", list)) {
      const ws = walls(st).filter((w) => w.len > 8 && w.kind === 0);
      const damp = (window.__rrDampers && window.__rrDampers()) || [];
      let cross = 0;
      for (let i = 1; i < pts.length; i++) {
        for (const w of ws) {
          if (!segHit(pts[i - 1], pts[i], w)) continue;
          const mx = (pts[i - 1][0] + pts[i][0]) / 2, my = (pts[i - 1][1] + pts[i][1]) / 2;
          const has = damp.some((d) => d.st === st && Math.hypot(d.x - mx, d.y - my) < 0.8);
          if (!has) cross++;
        }
      }
      if (cross > 2) bad.push("Fire crossings");
    }
    if (on("vel", list) && !obj.flex && obj.calc && obj.calc.Q > 50 && obj.calc.v != null) {
      let lim = 6;
      try {
        if (window.__kcVelLimit) lim = +window.__kcVelLimit({ duty: obj.level === "main" ? "main" : obj.level === "branch" || obj.level === "flex" ? "branch" : "dist", flex: obj.flex }) || lim;
      } catch (e) { /* library */ }
      if (+obj.calc.v > lim + 0.05) bad.push("Target velocity");
    }
    if (on("trades", list)) {
      const zones = (concept().rules && concept().rules.keepOut) || [];
      let hit = false;
      for (const z of zones) {
        if (z.storey && z.storey !== st) continue;
        const poly = { pts: z.pts || z.outline || [] };
        if (poly.pts.length < 3) continue;
        for (let i = 1; i < pts.length; i++) {
          if (inside(poly, (pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2)) hit = true;
        }
      }
      if (hit) bad.push("Other trades");
    }
    if (on("shaft", list) && obj.shaftId && obj.kind !== "seg") {
      const shaft = (concept().shafts || []).find((s) => s.id === obj.shaftId);
      if (shaft && shaft.outline && shaft.outline.length >= 3) {
        const poly = { pts: shaft.outline };
        const start = pts[0], end = pts[pts.length - 1];
        const near = (q) => inside(poly, q[0], q[1]) || Math.hypot(q[0] - shaft.x, q[1] - shaft.y) < 1.6;
        let len = 0;
        for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        const manh = Math.abs(end[0] - start[0]) + Math.abs(end[1] - start[1]);
        const detached = !near(start) && !near(end);
        const detour = len > manh * 1.25 + 1.5;
        if (detached || detour) bad.push("Risers in shafts");
      }
    }
    if (on("ratio", list) && obj.calc && obj.calc.w > 0.05 && obj.calc.h > 0.05) {
      const ratio = Math.max(obj.calc.w, obj.calc.h) / Math.min(obj.calc.w, obj.calc.h);
      if (ratio > (+p("ratio", "ratio", list) || 4) + 0.05) bad.push("Target ratio 4:1");
    }
    return bad;
  }
  function colinear(a, b, c) {
    const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let d = Math.abs(a2 - a1) * 180 / Math.PI;
    if (d > 180) d = 360 - d;
    return d < 8 || Math.abs(d - 180) < 8;
  }
  function penDelta(ductAng, wallAng) {
    let d = Math.abs(angNorm(ductAng - wallAng));
    if (d > Math.PI / 2) d = Math.PI - d;
    return d * 180 / Math.PI;
  }
  function badPenetration(ductAng, wallAng, tolDeg) {
    const fromParallel = penDelta(ductAng, wallAng);
    if (fromParallel < 25) return false;
    return (90 - fromParallel) > (8 + (+tolDeg || 0));
  }

  function evaluate(list) {
    const map = new Map();
    for (const obj of objects()) {
      const bad = breaksOf(obj, list);
      if (bad.length) map.set(obj.kind + ":" + obj.id, { obj, bad });
    }
    return map;
  }
  function current() {
    if (cache) return cache;
    cache = evaluate(saved());
    return cache;
  }
  function invalidate() { cache = null; }
  window.__i33 = function () {
    let list;
    try { list = saved(); } catch (e) { list = defaults(); }
    const rule = (id) => list.find((r) => r.id === id);
    const onR = (id) => { const r = rule(id); return !r || r.on !== false; };
    const num = (id, k, d) => {
      const r = rule(id);
      const v = r && r.params ? r.params[k] : d;
      const n = +v;
      return Number.isFinite(n) ? n : d;
    };
    const corr = onR("corridor");
    const room = corr ? num("corridor", "room", 4) : num("corridor", "perM", 1);
    return {
      weights: {
        corridorPerM: corr ? num("corridor", "perM", 1) : 1,
        roomPerM: room,
        otherPerM: room,
        targetPerM: Math.min(1.5, room),
        turn: onR("bendPen") ? num("bendPen", "m", 1.5) : 0,
        penetration: onR("penPen") ? num("penPen", "m", 25) : 0,
      },
      rules: {
        ortho: onR("I32"),
        orthoTol: num("I32", "tolDeg", 0),
        clearOn: onR("clear"),
        clearM: num("clear", "mm", 100) / 1000,
        keepOn: onR("keep"),
        bendOn: onR("bendMax"),
        bendMax: num("bendMax", "n", 6),
        bendName: (rule("bendMax") && rule("bendMax").name) || "Bends per branch",
        corridorOn: corr,
      }
    };
  };
  window.__kcFindingCount = function () {
    let bad = 0, warn = 0, groups = 0;
    try {
      const list = (J() && J().checks) || [];
      for (const c of list) {
        if (!c) continue;
        if (c.lvl === "bad") bad++;
        else if (c.lvl === "warn") warn++;
      }
    } catch (e) { /* checks */ }
    try {
      const names = new Set();
      for (const h of current().values()) for (const n of h.bad) names.add(n);
      groups = names.size;
    } catch (e) { /* rules */ }
    try { if (window.__kcPendingResize && window.__kcPendingResize().length) warn++; } catch (e) { /* size */ }
    return { bad, warn, groups, n: bad + warn + groups };
  };
  // Rule violations grouped by rule name (same source as the groups in __kcFindingCount), for Jarvis tools.
  window.__rrRuleFindings = function () {
    const by = new Map();
    try {
      for (const h of current().values()) {
        const o = h.obj || {};
        for (const n of h.bad) {
          if (!by.has(n)) by.set(n, []);
          by.get(n).push({ kind: o.kind || null, id: o.id != null ? o.id : null, storey: o.st || o.storey || null });
        }
      }
    } catch (e) { /* rules */ }
    return [...by.entries()].map(([rule, objects]) => ({ rule, count: objects.length, objects }));
  };
  window.__rrFindingCount = function () {
    let warn = 0, bad = 0;
    try { warn += current().size; } catch (e) { /* rules */ }
    try {
      const pack = window.__ovfFindings && window.__ovfFindings();
      for (const it of (pack && pack.items) || []) it.level === "err" ? bad++ : warn++;
    } catch (e) { /* overflow */ }
    return { bad, warn };
  };

  function impact(next) {
    const a = evaluate(saved());
    const b = evaluate(next);
    const ids = new Set([...a.keys(), ...b.keys()]);
    let n = 0;
    for (const id of ids) {
      const aa = a.get(id) ? a.get(id).bad.join("|") : "";
      const bb = b.get(id) ? b.get(id).bad.join("|") : "";
      if (aa !== bb) n++;
    }
    return n;
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"]/g, (c) => c === "&" ? "\u0026amp;" : c === "<" ? "\u0026lt;" : c === ">" ? "\u0026gt;" : "\u0026quot;");
  }

  window.__routeRulesHtml = function () {
    try {
    pack();
    const list = view();
    const hits = draft ? evaluate(draft) : current();
    const byRule = {};
    for (const row of hits.values()) for (const name of row.bad) (byRule[name] || (byRule[name] = [])).push(row);
    let bar = "";
    if (draft) {
      const n = impact(draft);
      bar = `<div class="rrpend">${n} run${n === 1 ? "" : "s"} would change <button type="button" data-rr="ok">Accept</button> <button type="button" data-rr="no">Reject</button></div>`;
    }
    const rows = list.map((r) => {
      const n = (byRule[r.name] || []).length;
      const fields = (PARAMS[r.id] || []).map((f) => {
        const val = r.params[f.k];
        return f.text
          ? `<label>${f.label} <input data-rr="p" data-id="${r.id}" data-k="${f.k}" value="${esc(val)}" style="width:120px"></label>`
          : `<label>${f.label} <input data-rr="p" data-id="${r.id}" data-k="${f.k}" type="number" step="${f.step}" value="${val}" style="width:64px"></label>`;
      }).join(" ");
      return `<div class="rrrow"><label class="rrsw"><input type="checkbox" data-rr="on" data-id="${r.id}" ${r.on ? "checked" : ""}> <b>${esc(r.name)}</b></label>
        ${n ? `<button type="button" class="rrn" data-rr="count" data-name="${esc(r.name)}" title="Show">${n}</button>` : `<span class="rrn" title="None">0</span>`}
        <div class="rrwhy">${esc(r.reason)}</div>
        <div class="rrf">${fields} <button type="button" data-rr="reset" data-id="${r.id}">Reset</button></div></div>`;
    }).join("");
    return bar + rows;
    } catch (e) {
      return `<div class="rrwhy">Could not read the routing rules.</div>`;
    }
  };

  function stage(mut) {
    const next = clone(draft || saved());
    mut(next);
    draft = next;
    if (document.body.classList.contains("rbook")) {
      const body = document.querySelector("#rulebook .rbbody");
      if (body && window.__routeRulesHtml) body.innerHTML = window.__routeRulesHtml();
    }
  }
  function commit() {
    if (!draft) return;
    const next = clone(draft);
    const keep = pack().mainsAligned;
    draft = null;
    window.jarvisMutate(() => {
      concept().routingRules = { v: 1, items: next };
      if (keep) concept().routingRules.mainsAligned = keep;
    });
    invalidate();
    refresh();
  }
  function rejectDraft() {
    draft = null;
    const body = document.querySelector("#rulebook .rbbody");
    if (body) body.innerHTML = window.__routeRulesHtml();
  }

  function onClick(ev) {
    const t = ev.target.closest("[data-rr]");
    if (!t) return;
    const id = t.dataset.id;
    const act = t.dataset.rr;
    if (act === "close") {
      if (window.__rrCloseRules) window.__rrCloseRules();
      return;
    }
    if (act === "ok") { commit(); return; }
    if (act === "no") { rejectDraft(); return; }
    if (act === "reset") {
      const d = defaults().find((r) => r.id === id);
      stage((list) => {
        const r = list.find((x) => x.id === id);
        if (r && d) { r.on = d.on; r.params = { ...d.params }; }
      });
      return;
    }
    if (act === "count") {
      const name = t.dataset.name;
      const rows = [...current().values()].filter((r) => r.bad.includes(name));
      if (!rows.length) return;
      const st0 = active();
      const onHere = rows.filter((r) => r.obj.storey === st0);
      const pool = onHere.length ? onHere : rows;
      const st = pool[0].obj.storey;
      if (st && st !== st0) J().setStorey(st);
      const sel = pool.filter((r) => r.obj.storey === st).slice(0, 24).map((r) => ({
        type: r.obj.kind === "trunk" ? "trunk" : r.obj.kind === "node" ? "node" : "seg",
        id: r.obj.id,
      }));
      if (sel.length > 1 && J().setMulti) J().setMulti(sel);
      else J().select(sel[0]);
      return;
    }
    if (act === "pick" || act === "mark") {
      ev.preventDefault();
      const ids = String(t.dataset.ids || t.dataset.id || "").split(",").filter(Boolean);
      const kind = t.dataset.kind || "seg";
      const st = t.dataset.st || "";
      const selType = kind === "trunk" ? "trunk" : kind === "node" ? "node" : "seg";
      const multi = ids.map((id) => ({ type: selType, id }));
      const f = {
        key: t.dataset.key || ("rr:" + st + ":" + (ids[0] || "")),
        storey: st,
        x: +t.dataset.x,
        y: +t.dataset.y,
        sel: multi[0] || null,
        multi: multi.length > 1 ? multi : null,
        rule: t.dataset.rule || "",
        msg: t.dataset.msg || "",
      };
      window.__kcSel = f.key;
      if (window.kcOpenFinding) window.kcOpenFinding(f);
      if (act === "mark" && window.__kcOpenFindings) window.__kcOpenFindings();
      return;
    }
    if (act === "ductfix" || act === "reroute" || act === "fix") {
      const label = act === "fix" ? "Align " : "Re-routing ";
      if (window.__kcToast) window.__kcToast(label + (t.dataset.id || "") + "…");
    }
    if (act === "ductfix") {
      ev.preventDefault();
      if (window.__rrFixDuct) window.__rrFixDuct(t.dataset.st, t.dataset.id);
      return;
    }
    if (act === "reroute") {
      ev.preventDefault();
      if (window.__rrReroute) window.__rrReroute(t.dataset.st, t.dataset.id);
      return;
    }
    if (act === "fix") {
      ev.preventDefault();
      ev.stopPropagation();
      const obj = objects().find((o) => o.kind === t.dataset.kind && o.id === t.dataset.id && (!t.dataset.st || o.storey === t.dataset.st));
      if (obj && obj.storey !== active()) J().setStorey(obj.storey);
      if (obj && J().select) J().select({ type: obj.kind === "trunk" ? "trunk" : "seg", id: obj.id });
      if (obj && canSquare(obj)) openFix(obj.kind, obj.id, obj.storey);
      else openFix(t.dataset.kind, t.dataset.id, t.dataset.st);
      return;
    }
    if (act === "fixok") { applyFix(); return; }
    if (act === "fixno") { preview = null; paintOverlay(); const bar = document.getElementById("rrbar"); if (bar) bar.remove(); }
  }
  function onChange(ev) {
    const t = ev.target.closest("[data-rr]");
    if (!t || !t.dataset.id) return;
    if (t.dataset.rr === "on") {
      stage((list) => { const r = list.find((x) => x.id === t.dataset.id); if (r) r.on = t.checked; });
    } else if (t.dataset.rr === "p") {
      stage((list) => {
        const r = list.find((x) => x.id === t.dataset.id);
        if (!r) return;
        r.params[t.dataset.k] = t.type === "number" ? +t.value : t.value;
      });
    }
  }

  function openFix(kind, id, st) {
    const obj = objects().find((o) => o.kind === kind && o.id === id && (!st || o.storey === st));
    if (!obj) return;
    const pts = alignChain(obj.pts, obj.storey);
    preview = { kind, id, storey: obj.storey, pts, name: "Align" };
    if (obj.storey !== active()) J().setStorey(obj.storey);
    paintOverlay();
    let bar = document.getElementById("rrbar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "rrbar";
      document.body.appendChild(bar);
    }
    bar.innerHTML = `<b>${esc(preview.name)}</b> <span>Corrected preview. Not applied.</span> <button type="button" data-rr="fixok">Accept</button> <button type="button" data-rr="fixno">Reject</button>`;
  }
  function applyFix() {
    const fix = preview;
    if (!fix) return;
    preview = null;
    const bar = document.getElementById("rrbar");
    if (bar) bar.remove();
    if (fix.kind === "trunk" && window.__rrTrunk) window.__rrTrunk(fix.id, fix.pts);
    else if (fix.kind === "seg" && window.__rrSplit && fix.pts.length >= 3) window.__rrSplit(fix.storey, fix.id, fix.pts[1][0], fix.pts[1][1]);
    invalidate();
  }

  function ovfBlock() {
    let pack = null;
    try { pack = window.__ovfFindings && window.__ovfFindings(); } catch (e) { pack = null; }
    const items = pack && pack.items || [];
    if (!items.length) return "";
    const shown = items.slice(0, 8);
    const more = items.length > shown.length ? `<div class="rrfitem"><span>+${items.length - shown.length} more — filter unbalanced in Rooms</span></div>` : "";
    return `<div class="rrfg"><b>Overflow</b> <span>${items.length}</span>${shown.map((it) => `<div class="rrfitem"><span>${esc(it.text)}</span></div>`).join("")}${more}</div>`;
  }
  function manualFixHtml(hits) {
    const rows = hits.filter((h) => h.obj.kind === "seg" && h.obj.manual && h.bad.some((n) => /Orthogonal|Align|Clearance|Keep-outs|Other trades/.test(n)));
    if (!rows.length) return "";
    const shown = rows.slice(0, 8);
    const items = shown.map((r) => {
      const detail = r.bad.filter((n) => /Orthogonal|Align|Clearance|Keep-outs|Other trades/.test(n)).join(", ");
      return `<div class="rrfitem"><span>${esc(r.obj.storey)} ${esc(detail || r.obj.name)}</span> <button type="button" data-rr="ductfix" data-id="${esc(r.obj.id)}" data-st="${esc(r.obj.storey)}">Fix</button></div>`;
    }).join("");
    const more = rows.length > shown.length ? `<div class="rrfitem"><span>+${rows.length - shown.length}</span></div>` : "";
    return `<div class="rrfg"><b>Manual</b> <span>${rows.length}</span>${items}${more}</div>`;
  }
  function rerouteHtml(hits) {
    const clash = new Set((window.__rrClashIds && window.__rrClashIds()) || []);
    const rows = hits.filter((h) => h.obj.kind === "seg" && h.obj.routeId && (clash.has(h.obj.id) || h.bad.some((n) => /Keep-outs|Other trades|Clearance|fixed|void|height/i.test(n))));
    const seen = new Set(rows.map((r) => r.obj.id));
    const extra = [];
    for (const id of clash) if (!seen.has(id)) extra.push(id);
    if (!rows.length && !extra.length) return "";
    const items = rows.slice(0, 6).map((r) => `<div class="rrfitem"><span>${esc(r.obj.storey)} ${esc(r.bad[0] || r.obj.name)}</span> <button type="button" data-rr="reroute" data-id="${esc(r.obj.id)}" data-st="${esc(r.obj.storey)}">Reroute</button></div>`).join("");
    const more = extra.slice(0, 4).map((id) => `<div class="rrfitem"><span>${esc(id)}</span> <button type="button" data-rr="reroute" data-id="${esc(id)}" data-st="${esc(active())}">Reroute</button></div>`).join("");
    return `<div class="rrfg"><b>Clash</b> <span>${rows.length + extra.length}</span>${items}${more}</div>`;
  }
  function groupRuns(rows) {
    const map = new Map();
    for (const r of rows) {
      const o = r.obj;
      if (!o) continue;
      const key = o.routeId ? o.storey + "|route|" + o.routeId : o.storey + "|" + o.kind + "|" + o.id;
      let g = map.get(key);
      if (!g) {
        const pts = o.pts || [];
        const x = pts.length ? (pts[0][0] + pts[pts.length - 1][0]) / 2 : 0;
        const y = pts.length ? (pts[0][1] + pts[pts.length - 1][1]) / 2 : 0;
        g = { key, kind: o.kind, id: o.id, ids: [], storey: o.storey || "", x, y, name: o.name || o.id, msg: (r.bad || []).join(", ") };
        map.set(key, g);
      }
      if (g.ids.indexOf(o.id) < 0) g.ids.push(o.id);
      const extra = (r.bad || []).join(", ");
      if (extra && g.msg.indexOf(extra) < 0) g.msg = g.msg ? g.msg + ", " + extra : extra;
    }
    return [...map.values()];
  }
  function paintFindings() {
    const checks = document.getElementById("checks");
    const box = checks && checks.querySelector(".body");
    if (!box) return;
    let host = document.getElementById("rrfind");
    if (host && host.tagName !== "DETAILS") { host.remove(); host = null; }
    const wasOpen = host ? host.open : false;
    if (!host) {
      host = document.createElement("details");
      host.id = "rrfind";
    }
    host.classList.remove("rrfloat");
    const chk = document.getElementById("kcchk");
    if (host.parentElement !== box) {
      if (chk && chk.parentElement === box) chk.insertAdjacentElement("afterend", host);
      else box.appendChild(host);
    } else if (chk && chk.parentElement === box && host.previousElementSibling !== chk) {
      chk.insertAdjacentElement("afterend", host);
    }
    let hits = [];
    try { hits = [...current().values()]; } catch (e) { hits = []; }
    const groups = new Map();
    for (const h of hits) for (const name of h.bad || []) {
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(h);
    }
    const openRules = {};
    host.querySelectorAll("details[data-rule]").forEach((d) => { openRules[d.dataset.rule] = d.open; });
    const sel = window.__kcSel || "";
    let inner = "";
    for (const [name, rows] of groups) {
      const runs = groupRuns(rows);
      const hit = runs.some((run) => sel === "rr:" + run.key);
      const open = (openRules[name] || hit) ? " open" : "";
      inner += `<details class="rrfg" data-rule="${esc(name)}"${open}><summary><b>${esc(name)}</b> <span>${runs.length}</span></summary>`;
      for (const run of runs) {
        const key = "rr:" + run.key;
        const on = sel === key ? " kcsel" : "";
        inner += `<div class="rrrun${on}" data-rr="pick" data-key="${esc(key)}" data-kind="${esc(run.kind)}" data-id="${esc(run.id)}" data-ids="${esc(run.ids.join(","))}" data-st="${esc(run.storey)}" data-x="${run.x}" data-y="${run.y}" data-rule="${esc(name)}" data-msg="${esc(run.msg)}"><span>${esc(run.storey)} ${esc(run.name)}</span><span>${run.ids.length}</span></div>`;
        if (sel === key) {
          const fixAct = run.kind === "seg" && rows.some((r) => r.obj && r.obj.manual) ? "ductfix" : "fix";
          const fixLabel = (name === "Align" || name === "Clearance") && fixAct !== "ductfix" ? "Reroute" : "Fix";
          inner += `<div class="kcdet"><div class="muted small">${esc(name)} · ${esc(run.msg)}</div><div class="pbtns"><button type="button" data-rr="${fixAct}" data-kind="${esc(run.kind)}" data-id="${esc(run.id)}" data-st="${esc(run.storey)}">${fixLabel}</button></div></div>`;
        }
      }
      inner += `</details>`;
    }
    inner += manualFixHtml(hits) + rerouteHtml(hits) + ovfBlock();
    const nGroups = groups.size;
    host.innerHTML = `<summary class="rrfindh">Routing rules <span>${nGroups}</span></summary>` + (inner || `<div class="muted small">No routing-rule violations.</div>`);
    host.open = wasOpen || String(sel).indexOf("rr:") === 0;
  }

  function paintMarks() {
    let layer = document.getElementById("rrmarks");
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "rrmarks";
      document.body.appendChild(layer);
    }
    const st = active();
    let hits = [];
    try { hits = [...current().values()].filter((h) => h.obj && h.obj.storey === st); } catch (e) { hits = []; }
    const runs = groupRuns(hits);
    layer.innerHTML = runs.slice(0, 40).map((run) => {
      const key = "rr:" + run.key;
      return `<button type="button" class="rrdot" data-rr="mark" data-key="${esc(key)}" data-kind="${esc(run.kind)}" data-id="${esc(run.id)}" data-ids="${esc(run.ids.join(","))}" data-st="${esc(run.storey)}" data-x="${run.x}" data-y="${run.y}" data-rule="${esc(run.msg)}" data-msg="${esc(run.msg)}" data-label="${esc(run.msg)}" title="${esc(run.msg || "Routing")}"></button>`;
    }).join("");
    positionMarks();
    paintOverlay();
  }
  function positionMarks() {
    const nodes = [];
    const layer = document.getElementById("rrmarks");
    if (layer) nodes.push(...layer.children);
    const kc = document.getElementById("kcmarks");
    if (kc) nodes.push(...kc.children);
    for (const dot of nodes) {
      let s;
      try { s = J().toScreen(+dot.dataset.x, +dot.dataset.y); } catch { continue; }
      if (!s) continue;
      dot.style.left = s[0] + "px";
      dot.style.top = s[1] + "px";
    }
  }
  function paintOverlay() {
    let svg = document.getElementById("rrpreview");
    if (!preview) { if (svg) svg.remove(); return; }
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.id = "rrpreview";
      document.body.appendChild(svg);
    }
    const pts = preview.pts.map((q) => {
      try { return J().toScreen(q[0], q[1]); } catch { return null; }
    }).filter(Boolean);
    const d = pts.map((q, i) => (i ? "L" : "M") + q[0] + " " + q[1]).join(" ");
    svg.innerHTML = `<path d="${d}" fill="none" stroke="#c2410c" stroke-width="2.5" stroke-dasharray="7 5"/>`;
  }

  function refresh() {
    if (window.__kcMoving && window.__kcMoving()) return;
    invalidate();
    try { paintFindings(); } catch (e) { /* panel may be closed */ }
    try { paintMarks(); } catch (e) { /* view not ready */ }
    try { if (window.__kcPaintMarks) window.__kcPaintMarks(); } catch (e) { /* checks */ }
  }
  window.__kcOpenFindings = function () {
    if (window.__wheel && window.__wheel.show) window.__wheel.show("checks");
    if (window.__wheel && window.__wheel.front) window.__wheel.front("checks");
    try { if (window.__kcRenderChecks) window.__kcRenderChecks(); } catch (e) { /* list */ }
    try { paintFindings(); } catch (e) { /* list */ }
    const sel = window.__kcSel || "";
    const first = String(sel).indexOf("rr:") === 0
      ? document.querySelector("#rrfind .kcsel, #rrfind")
      : document.querySelector("#kcchk .kcsel, #kcchk .chk.bad, #kcchk .chk.warn, #kcchk .chk, #rrfind .rrrun");
    if (first && first.scrollIntoView) first.scrollIntoView({ block: "nearest" });
  };
  window.__kcScrollSel = function () {
    const el = document.querySelector("#kcchk .kcsel, #rrfind .kcsel, #rrfind details[open]");
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  };
  window.__rrShowFindings = function () {
    if (window.__kcOpenFindings) window.__kcOpenFindings();
  };

  window.__routeAnnotate = function () {
    const St = window.__rrSuggest && window.__rrSuggest();
    if (!St || !St.items) return;
    pack();
    for (const item of St.items) {
      if (!item.pts || item.pts.length < 2) continue;
      const st = item.storey || active();
      if (on("I32")) {
        const pinned = pinToMain(item.pts, st);
        item.pts = alignChain(pinned, st);
      }
      item.breaks = breaksOf({
        kind: "suggest",
        id: item.id,
        storey: st,
        pts: item.pts,
        name: item.name,
        level: item.level,
        shaftId: item.shaftId,
      }, saved());
    }
  };

  function css() {
    const style = document.createElement("style");
    style.textContent = `
#rrmarks{position:fixed;inset:0;pointer-events:none;z-index:5}
.rrdot{position:absolute;width:28px;height:28px;margin:-14px 0 0 -14px;padding:0;border:0;border-radius:50%;background:transparent;pointer-events:auto;cursor:pointer}
.rrdot::before{content:"";position:absolute;left:8px;top:8px;width:12px;height:12px;border-radius:50%;background:#e5484d;box-shadow:0 0 0 2px #fff,0 0 0 3px #e5484d}
.rrdot:hover::before,.rrdot:focus-visible::before{transform:scale(1.35);box-shadow:0 0 0 2px #fff,0 0 0 3px #e5484d,0 0 0 6px rgba(229,72,77,.35)}
.rrdot[data-label]::after{content:attr(data-label);position:absolute;left:18px;top:2px;background:#fff6e5;color:#8a4b00;font:10px/1.2 system-ui;padding:1px 4px;border-radius:4px;white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,.12);pointer-events:none}
#rrpreview{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:6}
#rrbar{position:absolute;left:50%;bottom:108px;transform:translateX(-50%);z-index:15;background:#1b2430;color:#fff;border-radius:10px;padding:8px 10px;display:flex;gap:8px;align-items:center;font-size:12.5px}
#rrbar button{background:#fff;color:#1b2430}
#rrfind.rrfloat{position:absolute;top:12px;right:12px;width:300px;max-height:calc(100% - 140px);overflow:auto;z-index:6;background:rgba(255,255,255,.97);border-radius:12px;box-shadow:0 4px 18px rgba(20,40,70,.16);padding:8px 10px}
body.copen #rrfind.rrfloat{right:424px}
body.jopen #rrfind.rrfloat{right:444px}
body.jopen.copen #rrfind.rrfloat{top:auto;bottom:108px;left:340px;right:12px;width:340px;max-height:240px}
.rrfindh{font-weight:700;font-size:12px;display:flex;justify-content:space-between}
.rrfg{background:#fff6e5;border-radius:8px;padding:4px 8px;margin:4px 0;font-size:12px}
.rrfg b{font-weight:650}
.rrfg span{color:#8a4b00}
.rrfitem{display:flex;justify-content:space-between;gap:6px;align-items:center;margin-top:3px}
.rrpend{background:#fff6e0;border:1px solid #f2d27a;border-radius:8px;padding:6px 8px;margin-bottom:8px;font-size:12.5px}
.rrrow{border-bottom:1px solid #edf0f4;padding:7px 2px}
.rrsw{display:flex;gap:6px;align-items:center;font-size:13px}
.rrwhy{color:#6b7686;font-size:11.5px;margin:2px 0 4px 22px}
.rrf{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-left:22px;font-size:12px}
.rrn{min-width:28px;background:#fff3e0;color:#9a4b00;font-weight:700}
.rrbad{color:#9a4b00}
.rrline{margin:4px 10px 0;font-size:12px;color:#9a4b00}
#rrfind{display:block;margin-top:8px}
#rrfind>summary{cursor:pointer;font-weight:750;font-size:12px}
.rrrun{display:flex;justify-content:space-between;gap:6px;padding:3px 2px;cursor:pointer;font-size:12px;border-radius:6px}
.rrrun.kcsel,.chk.kcsel{outline:1px solid #5b8fc7}
#kcmarks{position:fixed;inset:0;pointer-events:none;z-index:5}
.kcdot{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border:0;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.25);pointer-events:auto;cursor:pointer;padding:0}
.kcdot.bad{background:#e5484d}
.kcdot.warn{background:#d97706}
#kcchk .kch{font-weight:750;font-size:12px;display:flex;justify-content:space-between;margin:0 0 6px}
#kcchk .kcrow{display:block;width:100%;text-align:left;background:transparent;border:0;padding:0;font:inherit;color:inherit;cursor:pointer}
`;
    document.head.appendChild(style);
  }

  function closestOnSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (l2 < 1e-8) return { x: a[0], y: a[1], d: Math.hypot(p[0] - a[0], p[1] - a[1]) };
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    const x = a[0] + t * dx, y = a[1] + t * dy;
    return { x, y, d: Math.hypot(p[0] - x, p[1] - y) };
  }
  function pinToMain(pts, st) {
    const trunks = (concept().trunks || []).filter((t) => t.storey === st && t.pts && t.pts.length > 1 && t.status !== "ignored");
    if (!trunks.length) return pts;
    const p = pts[0];
    let best = null;
    for (const t of trunks) {
      for (let i = 1; i < t.pts.length; i++) {
        const q = closestOnSeg(p, t.pts[i - 1], t.pts[i]);
        if (!best || q.d < best.d) best = q;
      }
    }
    if (!best || best.d > 2 || best.d < 0.04) return pts;
    const out = pts.map((q) => [q[0], q[1]]);
    out[0] = [+best.x.toFixed(3), +best.y.toFixed(3)];
    return out;
  }
  function mainHook(pts, st) {
    if (!pts || pts.length < 2 || !on("I32")) return pts;
    return shortAlign(pts, st);
  }
  window.__rrAlign = function (pts, st) {
    if (!pts || pts.length < 2 || !on("I32")) return pts ? pts.map((q) => [q[0], q[1]]) : [];
    return shortAlign(pts, st);
  };
  let conforming = false;
  let conformPasses = 0;
  let conformSig = "";
  window.__rrConform = function () {
    return false;
    if (conforming || !on("I32")) return false;
    const proj = J().project;
    if (!proj || !proj.storeys) return false;
    let nSeg = 0;
    for (const st in proj.storeys) nSeg += Object.keys((proj.storeys[st] && proj.storeys[st].segs) || {}).length;
    const sig = nSeg + ":" + (proj.nextId || 0);
    if (sig !== conformSig) { conformSig = sig; conformPasses = 0; }
    if (conformPasses >= 3) return false;
    const tol = +p("I32", "tolDeg") || 0;
    const jobs = [];
    for (const st in proj.storeys) {
      const bag = proj.storeys[st];
      if (!bag || !bag.segs || !bag.nodes) continue;
      for (const id in bag.segs) {
        const s = bag.segs[id];
        if (!s || s.flex) continue;
        const a = bag.nodes[s.a], b = bag.nodes[s.b];
        if (!a || !b) continue;
        if (a.kind === "terminal" || b.kind === "terminal") continue;
        if (a.pin || b.pin) continue;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 0.45) continue;
        const dirs = dirsNear(st, (a.x + b.x) / 2, (a.y + b.y) / 2);
        if (legAligned([a.x, a.y], [b.x, b.y], dirs, tol)) continue;
        const turn = dogleg([a.x, a.y], [b.x, b.y], dirs);
        if (!turn) continue;
        const cpt = [turn.c[0], turn.c[1]];
        if (!legAligned([a.x, a.y], cpt, dirs, tol) || !legAligned(cpt, [b.x, b.y], dirs, tol)) continue;
        const minLen = on("straight") ? Math.max(0.45, (+p("straight", "kDia") || 3) * 0.35) : 0.3;
        if (Math.hypot(cpt[0] - a.x, cpt[1] - a.y) < minLen || Math.hypot(cpt[0] - b.x, cpt[1] - b.y) < minLen) continue;
        jobs.push({ st: st, id: id, x: cpt[0], y: cpt[1] });
      }
    }
    if (!jobs.length) return false;
    conformPasses++;
    conforming = true;
    try {
      const p = J().project;
      for (const job of jobs) {
        const bag = p.storeys && p.storeys[job.st];
        const s = bag && bag.segs && bag.segs[job.id];
        if (!s || s.flex) continue;
        const A = s.a, B = s.b;
        p.nextId = (p.nextId || 1) + 1;
        const nid = "N" + p.nextId;
        bag.nodes[nid] = {
          id: nid, kind: "joint",
          x: +job.x.toFixed(3), y: +job.y.toFixed(3),
          sys: s.sys, duty: s.duty || "dist",
        };
        const copy = { sys: s.sys, duty: s.duty || "dist" };
        if (s.w) copy.w = s.w;
        if (s.h) copy.h = s.h;
        if (s.wMm) copy.wMm = s.wMm;
        if (s.hMm) copy.hMm = s.hMm;
        if (s.qFix) copy.qFix = s.qFix;
        if (s.shape && !s.flex) copy.shape = s.shape;
        if (s.dMm && !s.flex) copy.dMm = s.dMm;
        delete bag.segs[job.id];
        p.nextId += 1;
        const s1 = "S" + p.nextId;
        p.nextId += 1;
        const s2 = "S" + p.nextId;
        bag.segs[s1] = Object.assign({ id: s1, a: A, b: nid }, copy);
        bag.segs[s2] = Object.assign({ id: s2, a: nid, b: B }, copy);
      }
    } finally {
      conforming = false;
    }
    return true;
  };
  let doneSig = "";
  let seenStorey = null;
  function trunkSig() {
    const trunks = concept().trunks || [];
    if (!trunks.length) return "";
    return trunks.map((t) => t.id + ":" + (t.status || "")).sort().join("|");
  }
  function stillSkewed() {
    if (!on("I32")) return false;
    const tol = +p("I32", "tolDeg") || 0;
    for (const t of concept().trunks || []) {
      if (!t || t.status === "confirmed" || !t.pts || t.pts.length < 2) continue;
      for (let i = 1; i < t.pts.length; i++) {
        const midX = (t.pts[i - 1][0] + t.pts[i][0]) / 2, midY = (t.pts[i - 1][1] + t.pts[i][1]) / 2;
        if (!legAligned(t.pts[i - 1], t.pts[i], dirsNear(t.storey, midX, midY), tol)) return true;
      }
      if (pathChanged(t.pts, shortAlign(t.pts, t.storey))) return true;
    }
    return false;
  }
  function alignSuggested() {
    const sig = trunkSig();
    if (!sig || sig === doneSig) return;
    const rules = pack();
    if (rules.mainsAligned && !stillSkewed()) { doneSig = sig; return; }
    const jobs = [];
    for (const t of concept().trunks || []) {
      if (!t || t.status === "confirmed" || !t.pts || t.pts.length < 2) continue;
      const tol = +p("I32", "tolDeg") || 0;
      let bad = false;
      for (let i = 1; i < t.pts.length; i++) {
        const midX = (t.pts[i - 1][0] + t.pts[i][0]) / 2, midY = (t.pts[i - 1][1] + t.pts[i][1]) / 2;
        if (!legAligned(t.pts[i - 1], t.pts[i], dirsNear(t.storey, midX, midY), tol)) bad = true;
      }
      const next = shortAlign(t.pts, t.storey);
      if (bad || pathChanged(t.pts, next)) jobs.push([t.id, next]);
    }
    doneSig = sig;
    if (!jobs.length) { rules.mainsAligned = 1; return; }
    if (!window.jarvisMutate) return;
    window.jarvisMutate(() => {
      const c = concept();
      const by = {};
      for (const t of c.trunks || []) by[t.id] = t;
      for (const [id, pts] of jobs) if (by[id] && by[id].status !== "confirmed") by[id].pts = pts;
      c.routingRules = c.routingRules || { v: 1, items: defaults() };
      c.routingRules.mainsAligned = 1;
    });
  }
  let freshDone = false;
  function startFresh() {
    if (freshDone) return;
    try { if (localStorage.getItem("jarvis-fresh-route") === "1") { freshDone = true; return; } } catch (e) { /* private mode */ }
    if (document.getElementById("startdlg")) return;
    const project = J().project;
    const c = concept();
    if (!project || !c) return;
    if (c.realRoutes) { freshDone = true; return; }
    const trunks = c.trunks || [];
    const storeys = project.storeys || {};
    let segs = 0, nodes = 0;
    for (const id in storeys) {
      segs += Object.keys((storeys[id] && storeys[id].segs) || {}).length;
      nodes += Object.keys((storeys[id] && storeys[id].nodes) || {}).length;
    }
    const risers = Object.keys(project.risers || {}).length;
    const suggested = trunks.filter((t) => t && t.status !== "confirmed").length;
    const hasBuilding = (c.ahus || []).length || (c.shafts || []).length || trunks.length;
    if (!hasBuilding && !segs && !nodes && !risers) return;
    freshDone = true;
    try { localStorage.setItem("jarvis-fresh-route", "1"); } catch (e) { /* private mode */ }
    preview = null;
    const bar = document.getElementById("rrbar");
    if (bar) bar.remove();
    const sg = document.getElementById("v10sg");
    if (sg) sg.style.display = "none";
    document.body.classList.remove("sgopen");
  }
  function followStorey() {
    let st;
    try { st = active(); } catch (e) { return; }
    if (!st || st === seenStorey) return;
    seenStorey = st;
    if (window.__rrFrame && on("I32")) {
      const deg = storeyGrid(st) * 180 / Math.PI;
      const cur = window.__rrFrame() * 180 / Math.PI;
      let d = Math.abs(cur - deg) % 90;
      if (d > 45) d = 90 - d;
      if (d > 0.8) window.__rrFrame(deg);
    }
    const sel = document.getElementById("sg-st");
    if (sel && sel.value !== st) sel.value = st;
  }

  const nativeOpen = window.__rrOpenRules;
  window.__rrOpenRules = function () {
    try { if (nativeOpen) nativeOpen(); } catch (e) { /* show the list anyway */ }
    let el = document.getElementById("rulebook");
    if (!el) {
      el = document.createElement("div");
      el.id = "rulebook";
      el.className = "panel";
      document.body.appendChild(el);
    }
    document.body.classList.add("rbook");
    el.classList.remove("w-user-closed");
    el.style.display = "flex";
    el.style.zIndex = "40";
    const body = el.querySelector(".rbbody");
    if (!body || !body.querySelector("[data-rr]")) {
      let html = "<div class=\"rrwhy\">Could not read the routing rules.</div>";
      try { html = window.__routeRulesHtml(); } catch (e) { /* keep the fallback line */ }
      el.innerHTML = `<div class="rbhead"><b>Routing rules</b><span class="sp"></span><button type="button" data-rr="close">✕</button></div><div class="rbbody">${html}</div>`;
    }
  };

  function boot() {
    if (!window.jarvis || !window.jarvis.concept) return;
    css();
    pack();
    if (window.__rrSetMain) window.__rrSetMain(mainHook);
    const prev = window.__afterJarvisRender;
    window.__afterJarvisRender = function () {
      try { prev && prev(); } catch (e) { /* tint */ }
      try { startFresh(); } catch (e) { /* clear */ }
      try { followStorey(); } catch (e) { /* frame */ }
      refresh();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    try { startFresh(); } catch (e) { /* clear */ }
    followStorey();
    refresh();
    (function loop() {
      requestAnimationFrame(loop);
      try { positionMarks(); if (preview) paintOverlay(); } catch (e) { /* view */ }
    })();
  }
  if (document.readyState === "complete" || document.readyState === "interactive") boot();
  else document.addEventListener("DOMContentLoaded", boot);
})();
