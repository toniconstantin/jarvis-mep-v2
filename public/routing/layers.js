/**
 * P33 — 2.5D layering of the ceiling plenum (pure ES module, no DOM).
 *
 * ZUL (SUP) and ABL (ETA) ducts of one storey get separate Z bands in the
 * ceiling void: ZUL low (short drops to the supply diffusers), ABL high, the
 * pair centred in the usable void. Wherever the two systems still cross in
 * plan they are therefore at different heights with a clearance gap. A
 * plenum check reports ducts or crossings that do not fit the void.
 *
 * Heights are offsets (m) from the void centre, the reference the 3D view and
 * the solver already use for a segment's `dz` ("0 = void centre").
 */

export const LAYER_DEFAULTS = {
  gapM: 0.05,        // clear gap between a ZUL and an ABL duct where they cross
  clearTopM: 0.025,   // hangers / slab tolerance under the slab (or beams)
  clearBottomM: 0.025, // ceiling grid above the suspended ceiling
  beamM: 0,          // downstand beams (0 when the model has no beam data)
  lowSys: "SUP"      // the system that runs in the lower band
};

function properCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const e = 1e-9;
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

function ends(nodes, s) {
  const a = nodes[s.a], b = nodes[s.b];
  if (!a || !b || !isFinite(+a.x) || !isFinite(+b.x)) return null;
  return [[+a.x, +a.y], [+b.x, +b.y]];
}

/** ZUL x ABL plan crossings of one storey network: [{ sup, eta, x, y }]. */
export function planCrossings(nodes, segs, sysOf) {
  const sup = [], eta = [];
  for (const id in segs) {
    const p = ends(nodes, segs[id]);
    if (!p) continue;
    const sys = sysOf(id);
    const row = { id, p, x0: Math.min(p[0][0], p[1][0]), x1: Math.max(p[0][0], p[1][0]), y0: Math.min(p[0][1], p[1][1]), y1: Math.max(p[0][1], p[1][1]) };
    if (sys === "SUP") sup.push(row); else if (sys === "ETA") eta.push(row);
  }
  const out = [];
  for (const a of sup) for (const b of eta) {
    if (a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0) continue;
    if (!properCross(a.p[0], a.p[1], b.p[0], b.p[1])) continue;
    const [p, q] = a.p, [r, t] = b.p;
    const den = (q[0] - p[0]) * (t[1] - r[1]) - (q[1] - p[1]) * (t[0] - r[0]);
    const u = ((r[0] - p[0]) * (t[1] - r[1]) - (r[1] - p[1]) * (t[0] - r[0])) / den;
    out.push({ sup: a.id, eta: b.id, x: +(p[0] + (q[0] - p[0]) * u).toFixed(3), y: +(p[1] + (q[1] - p[1]) * u).toFixed(3) });
  }
  return out;
}


/* P42 — ceiling plenum clearance per duct piece (roadmap 2.4, Router 08).
   need = duct outer height + 2 × insulation + hanger allowance (≈ 50 mm),
   available = slab underside − suspended ceiling − downstand beams.
   Insulation: the segment's own setting (Properties → Insulation), else a rough default per system. */
export const INSUL_DEFAULT_MM = { SUP: 25, ETA: 0, ODA: 50, EHA: 50 };
export const HANGER_M = 0.05;
export function insulMm(code, sys) {
  if (code != null && code !== "") {
    const c = String(code).toLowerCase();
    if (c === "ei30") return 40;
    if (c === "cond") return 19;
    const n = parseFloat(c);
    if (isFinite(n) && n >= 0) return n;
  }
  return INSUL_DEFAULT_MM[sys] != null ? INSUL_DEFAULT_MM[sys] : 0;
}
/** Per-segment check. Returns { availM, hangerM, fails: [{ id, sys, hM, insMm, needM }], findings }. */
export function plenumClearance(net, sysOf, sizeOf, insOf, plenum, opts) {
  const o = opts || {};
  const hangerM = o.hangerM != null ? +o.hangerM : HANGER_M;
  const segs = (net && net.segs) || {};
  const availM = Math.max(0, (plenum.voidM || 0) - (plenum.beamM || 0));
  const fails = [];
  for (const id in segs) {
    const sys = sysOf(id);
    if (sys !== "SUP" && sys !== "ETA" && sys !== "ODA" && sys !== "EHA") continue;
    const s = sizeOf(id);
    const hM = s && s.h > 0 ? +s.h : 0.2;
    const ins = insulMm(insOf ? insOf(id) : null, sys);
    const needM = hM + 2 * ins / 1000 + hangerM;
    if (needM > availM + 0.0015) fails.push({ id, sys, hM, insMm: ins, needM });
  }
  const mm = v => Math.round(v * 1000);
  const lab = s => s === "SUP" ? "ZUL" : s === "ETA" ? "ABL" : s === "ODA" ? "AUL" : "FOL";
  const findings = [];
  if (fails.length) {
    const worst = fails.reduce((a, b) => (b.needM > a.needM ? b : a));
    findings.push({
      rule: "PLENUM-CLEAR", lvl: "warn",
      msg: fails.length + " duct piece(s) do not fit the ceiling void: duct + insulation + " + mm(hangerM) + " mm hanger needs up to " + mm(worst.needM) + " mm, available " + mm(availM) + " mm (slab underside − ceiling" + (plenum.beamM ? " − beams " + mm(plenum.beamM) + " mm" : ", no beam data") + "). Flatten the duct (max duct height), lower the ceiling or reroute.",
      items: fails.slice(0, 60).map(f => ({ text: lab(f.sys) + " " + mm(f.hM) + " mm + 2×" + f.insMm + " mm insulation + " + mm(hangerM) + " mm hanger = " + mm(f.needM) + " mm > " + mm(availM) + " mm", sel: f.id, seg: f.id }))
    });
  }
  return { availM: +availM.toFixed(3), hangerM, fails, findings };
}

/** Usable plenum from storey levels (m): void = slab underside − suspended ceiling − beams. */
export function plenumOf(levels, opts) {
  const o = { ...LAYER_DEFAULTS, ...(opts || {}) };
  const ceil = levels && isFinite(+levels.UK_ceiling) ? +levels.UK_ceiling : null;
  const slab = levels && isFinite(+levels.UK_slab) ? +levels.UK_slab : null;
  const voidM = ceil != null && slab != null ? Math.max(0, slab - ceil) : (levels && +levels.ceiling_void) || 0.5;
  const beamM = levels && isFinite(+levels.beamDepth) ? +levels.beamDepth : (levels && isFinite(+levels.beam_depth) ? +levels.beam_depth : o.beamM);
  const top = voidM / 2 - beamM - o.clearTopM;   // highest duct top, from the void centre
  const bottom = -voidM / 2 + o.clearBottomM;   // lowest duct bottom
  return { voidM, beamM, top, bottom, usableM: Math.max(0, top - bottom), assumedBeams: !(levels && (isFinite(+levels.beamDepth) || isFinite(+levels.beam_depth))) };
}

/**
 * P43 — top-of-void rule (replaces the P33 ZUL/ABL bands as the default).
 * Every duct hangs as high as possible: top of duct = slab underside − beams − hanger allowance.
 * Parallel ZUL and ABL runs go side by side in plan (sideBySide.js), never one over the other.
 * Only at a real crossing does one duct locally dip under the other ("Etage"): the smaller duct,
 * on a tie ABL. That crossing is the only place where the void needs duct A + duct B + gap + hanger.
 * Void needed on a storey = max(largest duct + 2 × insulation + hanger, worst crossing) + beams,
 * rounded up to 50 mm for the void proposal.
 * opts: { mode: "top" (default) | "bands" (P33), fixedOf, insOf, hangerM, gapM }.
 * Returns { dz, bands, stackM, crossings, separated, clashes, findings, plenum, clear, dips, parallel, need }.
 */
export function assignLayers(net, sysOf, sizeOf, plenum, opts) {
  const o = { ...LAYER_DEFAULTS, ...(opts || {}) };
  if (o.mode === "bands") return assignLayersBands(net, sysOf, sizeOf, plenum, opts);
  const fixedOf = o.fixedOf || (() => undefined);
  const nodes = net.nodes || {}, segs = net.segs || {};
  const hOf = id => { const s = sizeOf(id); return s && s.h > 0 ? +s.h : 0.2; };
  const hangerM = o.hangerM != null ? +o.hangerM : HANGER_M;
  const insOf = o.insOf || (() => null);
  const insM = id => insulMm(insOf(id), sysOf(id)) / 1000;
  const hEff = id => hOf(id) + 2 * insM(id);
  const voidM = plenum.voidM || 0, beamM = plenum.beamM || 0;
  const topZ = voidM / 2 - beamM - hangerM;              // duct top (incl. insulation), from the void centre
  const crossings = planCrossings(nodes, segs, sysOf);
  const dz = {};
  for (const id in segs) {
    const f = fixedOf(id);
    if (f != null && isFinite(+f)) { dz[id] = +f; continue; }
    const s = sysOf(id);
    dz[id] = (s === "SUP" || s === "ETA" || s === "ODA" || s === "EHA") ? +(topZ - hEff(id) / 2).toFixed(4) : 0;
  }
  // local dips at crossings: the smaller duct (tie: ABL) goes under the other
  const dips = [];
  const sepOf = c => (hEff(c.sup) + hEff(c.eta)) / 2 + o.gapM;
  for (let pass = 0; pass < 3; pass++) {
    for (const c of crossings) {
      const sep = sepOf(c);
      if (Math.abs(dz[c.sup] - dz[c.eta]) >= sep - 1e-6) continue;
      let dip = hEff(c.sup) < hEff(c.eta) - 1e-6 ? c.sup : c.eta, keep = dip === c.sup ? c.eta : c.sup;
      if (fixedOf(dip) != null && fixedOf(keep) == null) { const t = dip; dip = keep; keep = t; }
      if (fixedOf(dip) != null) continue;
      dz[dip] = +Math.min(dz[dip], dz[keep] - sep).toFixed(4);
      if (!dips.some(d => d.id === dip)) dips.push({ id: dip, under: keep, x: c.x, y: c.y });
    }
  }
  const clashes = [];
  let separated = 0;
  for (const c of crossings) { if (Math.abs(dz[c.sup] - dz[c.eta]) >= sepOf(c) - 1e-6) separated++; else clashes.push(c); }
  const mm = v => Math.round(v * 1000);
  const findings = [];
  // single ducts (PLENUM-CLEAR)
  // P44: ducts in plant / AHU / technical rooms and shafts do not size the ceiling void (no suspended ceiling there)
  const exOf = o.excludeOf || (() => null);
  const excluded = {};
  for (const id in segs) { const r = exOf(id); if (r) (excluded[r] = excluded[r] || []).push(id); }
  const isEx = id => !!exOf(id);
  const segsIn = {};
  for (const id in segs) if (!isEx(id)) segsIn[id] = segs[id];
  const clear = plenumClearance({ nodes, segs: segsIn }, sysOf, sizeOf, insOf, plenum, { hangerM });
  findings.push(...clear.findings);
  // crossings: duct A + duct B + gap + hanger must fit where one dips under the other
  const bottomZ = -voidM / 2;
  const crossNeed = c => hEff(c.sup) + hEff(c.eta) + o.gapM + hangerM;
  const crossIn = crossings.filter(c => !isEx(c.sup) && !isEx(c.eta));
  const tight = crossIn.filter(c => crossNeed(c) + beamM > voidM + 1e-6);
  if (tight.length) findings.push({
    rule: "PLENUM-CROSS", lvl: "warn",
    msg: tight.length + " ZUL/ABL crossing(s) do not fit: where one duct dips under the other the void needs ≥ " + mm(Math.max(...tight.map(crossNeed)) + beamM) + " mm (duct + duct + " + mm(o.gapM) + " mm gap + " + mm(hangerM) + " mm hanger), available " + mm(voidM) + " mm. Raise the ceiling void, flatten a duct or move the crossing.",
    items: tight.map(c => ({ text: "ZUL " + mm(hOf(c.sup)) + " / ABL " + mm(hOf(c.eta)) + " mm → needs " + mm(crossNeed(c) + beamM) + " mm", x: c.x, y: c.y, sel: c.sup }))
  });
  const parallel = parallelOverlaps(nodes, segs, sysOf, sizeOf, { gapM: 0 }).filter(p => !isEx(p.sup) && !isEx(p.eta));
  const exRooms = Object.keys(excluded);
  if (exRooms.length) findings.push({
    rule: "PLENUM-PLANT", lvl: "info",
    msg: exRooms.reduce((n, r) => n + excluded[r].length, 0) + " duct piece(s) in plant / technical rooms (" + exRooms.join(", ") + ") are not counted for the ceiling void: no suspended ceiling there, lay out the plant room separately.",
    items: exRooms.map(r => ({ text: r + " · " + excluded[r].length + " piece(s)", sel: excluded[r][0] }))
  });
  if (parallel.length) findings.push({
    rule: "PLENUM-PAR", lvl: "warn",
    msg: parallel.length + " place(s) where ZUL and ABL run on the same line in plan (" + (+parallel.reduce((s, p) => s + p.overlapM, 0).toFixed(1)) + " m). Ducts are never stacked: put them side by side (Separate side by side) or reroute.",
    items: parallel.slice(0, 40).map(p => ({ text: "ZUL " + p.sup + " / ABL " + p.eta + " · " + p.overlapM + " m on one line", x: p.x, y: p.y, sel: p.sup }))
  });
  if (clashes.length) findings.push({
    rule: "PLENUM-CLASH", lvl: "bad",
    msg: clashes.length + " ZUL/ABL crossing(s) at the same height (3D clash). Remove the manual elevation offset or reroute.",
    items: clashes.map(c => ({ text: "clash " + c.sup + " × " + c.eta, x: c.x, y: c.y, sel: c.sup }))
  });
  let singleM = 0;
  for (const id in segs) { if (isEx(id)) continue; const s = sysOf(id); if (s === "SUP" || s === "ETA" || s === "ODA" || s === "EHA") singleM = Math.max(singleM, hEff(id) + hangerM); }
  const crossM = crossIn.reduce((m, c) => Math.max(m, crossNeed(c)), 0);
  const voidNeedM = Math.max(singleM, crossM) + beamM;
  const old = assignLayersBands(net, sysOf, sizeOf, plenum, { ...(opts || {}), mode: "bands" });
  const oldNeedM = old.stackM + LAYER_DEFAULTS.clearTopM + LAYER_DEFAULTS.clearBottomM + beamM;
  const need = {
    singleM: +singleM.toFixed(3), crossM: +crossM.toFixed(3), voidNeedM: +voidNeedM.toFixed(3),
    proposeMm: Math.ceil(Math.round(voidNeedM * 1000) / 50) * 50, voidMm: mm(voidM), fits: voidNeedM <= voidM + 1e-6,
    oldStackNeedMm: mm(oldNeedM),
    excluded: exRooms.reduce((n, r) => n + excluded[r].length, 0), excludedRooms: exRooms
  };
  const top = +topZ.toFixed(3);
  return { dz, bands: { SUP: top, ETA: top }, stackM: +crossM.toFixed(3), crossings, separated, clashes, findings, plenum, clear, dips, parallel, need, mode: "top" };
}

/** Parallel ZUL/ABL pieces on one line in plan: same direction, overlapping ≥ minM, centre distance < (wA + wB)/2 + gap. */
export function parallelOverlaps(nodes, segs, sysOf, sizeOf, opts) {
  const o = { gapM: 0, minM: 0.3, ...(opts || {}) };
  const rows = [];
  for (const id in segs) {
    const p = ends(nodes, segs[id]); if (!p) continue;
    const sys = sysOf(id); if (sys !== "SUP" && sys !== "ETA") continue;
    const hz = Math.abs(p[1][1] - p[0][1]) < 0.02, vt = Math.abs(p[1][0] - p[0][0]) < 0.02;
    if (hz === vt) continue;
    const s = sizeOf(id) || {};
    rows.push({ id, sys, hz, c: hz ? p[0][1] : p[0][0], lo: hz ? Math.min(p[0][0], p[1][0]) : Math.min(p[0][1], p[1][1]), hi: hz ? Math.max(p[0][0], p[1][0]) : Math.max(p[0][1], p[1][1]), w: s.w > 0 ? +s.w : 0.2 });
  }
  const out = [];
  const sup = rows.filter(r => r.sys === "SUP"), eta = rows.filter(r => r.sys === "ETA");
  for (const a of sup) for (const b of eta) {
    if (a.hz !== b.hz) continue;
    const ov = Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo);
    if (ov < o.minM) continue;
    const d = Math.abs(a.c - b.c), need = (a.w + b.w) / 2 + o.gapM;
    if (d >= need - 1e-6) continue;
    const m = (Math.max(a.lo, b.lo) + Math.min(a.hi, b.hi)) / 2;
    out.push({ sup: a.id, eta: b.id, hz: a.hz, overlapM: +ov.toFixed(2), distM: +d.toFixed(3), needM: +need.toFixed(3), x: a.hz ? m : a.c, y: a.hz ? a.c : m });
  }
  return out;
}

/**
 * Assign a Z offset to every ZUL / ABL segment of one storey.
 * net: { nodes, segs }, sysOf(id) -> "SUP" | "ETA" | ..., sizeOf(id) -> { w, h } (m),
 * plenum: plenumOf(...), fixedOf(id) -> manual dz (m) or undefined.
 * Returns { dz, bands, crossings, separated, clashes, findings }.
 */
export function assignLayersBands(net, sysOf, sizeOf, plenum, opts) {
  const o = { ...LAYER_DEFAULTS, ...(opts || {}) };
  const fixedOf = o.fixedOf || (() => undefined);
  const nodes = net.nodes || {}, segs = net.segs || {};
  const hOf = id => { const s = sizeOf(id); return s && s.h > 0 ? +s.h : 0.2; };
  const crossings = planCrossings(nodes, segs, sysOf);
  const low = o.lowSys === "ETA" ? "ETA" : "SUP", high = low === "SUP" ? "ETA" : "SUP";
  // band heights: the tallest duct of each system that takes part in a crossing
  // (all ducts of the system when nothing crosses)
  const hMax = { SUP: 0, ETA: 0 }, hAll = { SUP: 0, ETA: 0 };
  for (const id in segs) { const s = sysOf(id); if (s in hAll) hAll[s] = Math.max(hAll[s], hOf(id)); }
  for (const c of crossings) { hMax.SUP = Math.max(hMax.SUP, hOf(c.sup)); hMax.ETA = Math.max(hMax.ETA, hOf(c.eta)); }
  if (!crossings.length) { hMax.SUP = hAll.SUP; hMax.ETA = hAll.ETA; }
  const hL = hMax[low] || 0.2, hH = hMax[high] || 0.2;
  const stackM = hL + o.gapM + hH;
  const mid = (plenum.top + plenum.bottom) / 2;
  const zLow = mid - stackM / 2 + hL / 2;
  const zHigh = zLow + hL / 2 + o.gapM + hH / 2;
  // round outward to whole mm so the rounded bands keep the full separation
  const band = { [low]: Math.floor(zLow * 1000) / 1000, [high]: Math.ceil(zHigh * 1000) / 1000 };
  const dz = {};
  for (const id in segs) {
    const f = fixedOf(id);
    if (f != null && isFinite(+f)) { dz[id] = +f; continue; }
    const s = sysOf(id);
    dz[id] = s in band ? band[s] : 0;
  }
  // ducts that cross nothing stay in their layer but are pulled inside the void
  // when the layer centre would push them through the slab or the ceiling
  const crossing = new Set();
  for (const c of crossings) { crossing.add(c.sup); crossing.add(c.eta); }
  for (const id in segs) {
    if (crossing.has(id) || (fixedOf(id) != null)) continue;
    const h = hOf(id);
    if (h > plenum.usableM) continue;
    dz[id] = Math.min(Math.max(dz[id], plenum.bottom + h / 2), plenum.top - h / 2);
  }
  // every crossing must be vertically separated by (hA + hB) / 2 + gap
  const clashes = [];
  let separated = 0;
  for (const c of crossings) {
    const need = (hOf(c.sup) + hOf(c.eta)) / 2 + o.gapM - 1e-6;
    let sep = Math.abs(dz[c.sup] - dz[c.eta]);
    if (sep < need) {
      // a manual offset is in the way: move the free one away from it
      const free = fixedOf(c.sup) == null ? c.sup : (fixedOf(c.eta) == null ? c.eta : null);
      if (free) {
        const other = free === c.sup ? c.eta : c.sup;
        const dir = sysOf(free) === low ? -1 : 1;
        dz[free] = +(dz[other] + dir * ((hOf(c.sup) + hOf(c.eta)) / 2 + o.gapM)).toFixed(3);
        sep = Math.abs(dz[c.sup] - dz[c.eta]);
      }
    }
    if (sep >= need) separated++;
    else clashes.push(c);
  }
  const findings = [];
  const mm = v => Math.round(v * 1000);
  const tooTall = [];
  for (const id in segs) {
    const s = sysOf(id);
    if (s !== "SUP" && s !== "ETA") continue;
    const h = hOf(id), z = dz[id];
    if (z + h / 2 > plenum.top + 0.0015 || z - h / 2 < plenum.bottom - 0.0015) tooTall.push({ id, h, z });
  }
  // P42: single-duct clearance incl. insulation + hanger (only when the caller passes insOf)
  const clear = o.insOf ? plenumClearance(net, sysOf, sizeOf, o.insOf, plenum, { hangerM: o.hangerM }) : null;
  const notFit = new Set(clear ? clear.fails.map(f => f.id) : []);
  if (clear) for (let i = tooTall.length - 1; i >= 0; i--) if (notFit.has(tooTall[i].id)) tooTall.splice(i, 1);
  const tight = crossings.filter(c => (hOf(c.sup) + hOf(c.eta) + o.gapM) > plenum.usableM + 1e-6);
  if (tight.length) findings.push({
    rule: "PLENUM-CROSS", lvl: "warn",
    msg: tight.length + " ZUL/ABL crossing(s) cannot pass over each other: needs ≥ " + mm(Math.max(...tight.map(c => hOf(c.sup) + hOf(c.eta))) + o.gapM + o.clearTopM + o.clearBottomM + plenum.beamM) + " mm, available " + mm(plenum.voidM) + " mm ceiling void" + (plenum.assumedBeams ? " (no beam data)" : ", beams " + mm(plenum.beamM) + " mm") + ". Lower the suspended ceiling (Ceiling void in the HUD), flatten the ducts (max duct height) or reroute.",
    items: tight.map(c => ({ text: "ZUL " + mm(hOf(c.sup)) + " / ABL " + mm(hOf(c.eta)) + " mm", x: c.x, y: c.y, sel: c.sup }))
  });
  if (tooTall.length) findings.push({
    rule: "PLENUM-FIT", lvl: "warn",
    msg: tooTall.length + " duct piece(s) do not fit the ceiling void with ZUL and ABL on separate layers: needs ≥ " + mm(Math.max(...tooTall.map(t => crossing.has(t.id) ? stackM : t.h)) + o.clearTopM + o.clearBottomM + plenum.beamM) + " mm, available " + mm(plenum.voidM) + " mm (ZUL layer " + (band.SUP >= 0 ? "+" : "") + mm(band.SUP) + " mm, ABL layer " + (band.ETA >= 0 ? "+" : "") + mm(band.ETA) + " mm from the void centre).",
    items: tooTall.slice(0, 40).map(t => ({ text: (sysOf(t.id) === "SUP" ? "ZUL" : "ABL") + " h " + mm(t.h) + " mm", sel: t.id, seg: t.id }))
  });
  if (clear) findings.push(...clear.findings);
  if (clashes.length) findings.push({
    rule: "PLENUM-CLASH", lvl: "bad",
    msg: clashes.length + " ZUL/ABL crossing(s) at the same height (3D clash). Remove the manual elevation offset or reroute.",
    items: clashes.map(c => ({ text: "clash " + c.sup + " × " + c.eta, x: c.x, y: c.y, sel: c.sup }))
  });
  return { dz, bands: band, stackM: +stackM.toFixed(3), crossings, separated, clashes, findings, plenum, clear };
}

/** 3D clashes of a layered network: crossings whose ducts overlap vertically. */
export function clashes3d(net, sysOf, sizeOf, dzOf, gapM = 0) {
  const out = [];
  for (const c of planCrossings(net.nodes || {}, net.segs || {}, sysOf)) {
    const ha = (sizeOf(c.sup) || {}).h || 0.2, hb = (sizeOf(c.eta) || {}).h || 0.2;
    if (Math.abs((dzOf(c.sup) || 0) - (dzOf(c.eta) || 0)) < (ha + hb) / 2 + gapM - 1e-6) out.push(c);
  }
  return out;
}

// ---- P44: plant rooms do not size the ceiling void ----------------------------------------------------
export const PLANT_NAME_RE = /techni|lüftungszentrale|luftungszentrale|zentrale|plant|hlk|rlt|ahu|lüftung|schacht|shaft|heizraum|maschinen/i;
function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
/** Plant / AHU / technical rooms of a storey: DIN 277 TF (technical area), a plant-like name, an explicit
 *  room.plant flag, or the room the AHU (source node) stands in. Returns [{ room, why }]. */
export function plantRoomsOf(rooms, sourcePts) {
  const out = [];
  for (const r of rooms || []) {
    if (!r || !(r.pts || []).length) continue;
    let why = null;
    if (r.plant === true) why = "marked as plant room";
    else if (/^TF/i.test(String(r.din || ""))) why = "DIN 277 " + r.din;
    else if (PLANT_NAME_RE.test(String(r.name || "") + " " + String(r.type || ""))) why = "name";
    else if ((sourcePts || []).some(p => inPoly(p[0], p[1], r.pts))) why = "AHU room";
    if (r.plant === false) why = null;
    if (why) out.push({ room: r, why });
  }
  return out;
}
/** excludeOf for assignLayers: a duct piece whose midpoint lies in a plant room → that room's label. */
export function plantExcludeOf(net, rooms, sourcePts) {
  const plants = plantRoomsOf(rooms, sourcePts);
  if (!plants.length) return () => null;
  const memo = {};
  return id => {
    if (id in memo) return memo[id];
    const s = net.segs[id], a = s && net.nodes[s.a], b = s && net.nodes[s.b];
    let hit = null;
    if (a && b) { const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; const p = plants.find(q => inPoly(x, y, q.room.pts)); if (p) hit = (p.room.no ? p.room.no + " " : "") + (p.room.name || p.room.id); }
    return (memo[id] = hit);
  };
}
