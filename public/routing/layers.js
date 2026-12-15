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
 * Assign a Z offset to every ZUL / ABL segment of one storey.
 * net: { nodes, segs }, sysOf(id) -> "SUP" | "ETA" | ..., sizeOf(id) -> { w, h } (m),
 * plenum: plenumOf(...), fixedOf(id) -> manual dz (m) or undefined.
 * Returns { dz, bands, crossings, separated, clashes, findings }.
 */
export function assignLayers(net, sysOf, sizeOf, plenum, opts) {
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
