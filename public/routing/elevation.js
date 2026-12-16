/**
 * P45 — absolute Z of the duct network (pure ES module, no DOM).
 *
 * Z is NOT a routing axis: the router stays planar and the height follows the P43 top-of-void rule
 * (layers.js → assignLayers → dz). This module only turns that rule into real elevations, in metres
 * from the building's ±0.00 (the same frame as the storey levels OKFF / UK_ceiling / UK_slab, the 3D
 * view and the IFC export):
 *
 *   z (duct axis)   = void centre of the storey (model levels) + dz
 *   UK (Unterkante) = z − h/2      bottom of the duct (sheet metal)
 *   OK (Oberkante)  = z + h/2      top of the duct
 *   UK insulated    = UK − insulation
 *
 * dz stays the stored/editable quantity (offset from the model void centre, as before), so old
 * projects and variants load unchanged; Z is derived on every solve and never saved as an input.
 */

export const Z_VERSION = 1;
const r3 = v => Math.round(v * 1000) / 1000;
const fin = v => v != null && v !== "" && isFinite(+v);

/** Void centre (m, absolute) of a storey from its model levels; null when levels are missing. */
export function voidCentre(levels) {
  if (!levels) return null;
  if (fin(levels.UK_ceiling) && fin(levels.UK_slab)) return Math.round((+levels.UK_ceiling + +levels.UK_slab) / 2 * 1e6) / 1e6;
  if (fin(levels.OKFF) && fin(levels.UK_slab) && fin(levels.ceiling_void)) return Math.round((+levels.UK_slab - +levels.ceiling_void / 2) * 1e6) / 1e6;
  return null;
}

/** dz (offset from the model void centre) → absolute axis elevation, and back. */
export function zFromDz(levels, dz) { const c = voidCentre(levels); return c == null ? null : r3(c + (+dz || 0)); }
export function dzFromZ(levels, z) { const c = voidCentre(levels); return c == null || !fin(z) ? null : r3(+z - c); }

/** Elevations of one duct piece. h = outer height (m); insM = insulation thickness (m). */
export function segElevation(levels, dz, h, insM) {
  const z = zFromDz(levels, dz);
  if (z == null) return null;
  const hh = (+h > 0 ? +h : 0.2) / 2, ins = +insM > 0 ? +insM : 0;
  const okff = fin(levels.OKFF) ? +levels.OKFF : null;
  const uk = r3(z - hh), ok = r3(z + hh);
  return { z, uk, ok, ukIns: r3(uk - ins), okIns: r3(ok + ins), ukRel: okff == null ? null : r3(uk - okff) };
}

/**
 * Elevations of a solved storey network.
 * raw  = { nodes, segs } (the project storey; nodes carry x, y, kind and – for risers – an optional z)
 * solved = { segs: { id: { dz, h, w, sys, insul? } }, adj?: { nodeId: [segId] } }
 * levels = model levels { OKFF, UK_ceiling, UK_slab }
 * insMOf(id) → insulation in m (optional)
 * Returns { segs: { id: { z, uk, ok, ukIns, okIns, ukRel } }, nodes: { id: { z, zMin, zMax, ukMin } }, voidCentre, okff, ukCeiling, ukSlab }.
 * Node z = axis of its largest adjacent duct (the main run); zMin / zMax span all adjacent ducts
 * (a joint where they differ is a local dip, drawn as a vertical piece). Riser nodes keep their own z.
 */
export function storeyElevations(raw, solved, levels, insMOf) {
  const out = { segs: {}, nodes: {}, voidCentre: voidCentre(levels), okff: fin(levels && levels.OKFF) ? +levels.OKFF : null,
    ukCeiling: fin(levels && levels.UK_ceiling) ? +levels.UK_ceiling : null, ukSlab: fin(levels && levels.UK_slab) ? +levels.UK_slab : null };
  if (out.voidCentre == null || !raw || !solved) return out;
  const S = solved.segs || {};
  const adj = {};
  for (const id in raw.segs || {}) {
    const s = S[id], rs = raw.segs[id];
    if (!s || !rs) continue;
    const e = segElevation(levels, s.dz, s.h, insMOf ? insMOf(id) : 0);
    if (!e) continue;
    out.segs[id] = e;
    (adj[rs.a] = adj[rs.a] || []).push(id); (adj[rs.b] = adj[rs.b] || []).push(id);
  }
  for (const nid in raw.nodes || {}) {
    const nd = raw.nodes[nid], ids = adj[nid] || [];
    if (!ids.length && !(nd && fin(nd.z))) continue;
    let main = null, zMin = Infinity, zMax = -Infinity, ukMin = Infinity;
    for (const id of ids) {
      const e = out.segs[id], s = S[id];
      zMin = Math.min(zMin, e.z); zMax = Math.max(zMax, e.z); ukMin = Math.min(ukMin, e.uk);
      const area = (+s.w || 0) * (+s.h || 0);
      if (!main || area > main.area + 1e-9) main = { id, area };
    }
    const own = nd && nd.kind === "riser" && fin(nd.z) ? r3(+nd.z) : null;
    const z = own != null ? own : main ? out.segs[main.id].z : null;
    if (z == null) continue;
    out.nodes[nid] = { z, zMin: ids.length ? zMin : z, zMax: ids.length ? zMax : z, ukMin: ids.length ? ukMin : null, own: own != null };
  }
  return out;
}

/** "+2,95 m" / "−0,40 m" / "±0,00 m" (German/Romanian decimal comma, 2 decimals = cm). */
export function fmtLevel(z, unit) {
  if (!fin(z)) return "—";
  const v = Math.round(+z * 100) / 100;
  const s = Math.abs(v).toFixed(2).replace(".", ",");
  return (v === 0 ? "±" : v > 0 ? "+" : "−") + s + (unit === false ? "" : " m");
}

/**
 * Checks on the real elevations: a duct piece whose bottom (incl. insulation) hangs below the suspended
 * ceiling, or whose top (incl. insulation) runs into the slab, is reported as ELEV-VOID. Pieces already
 * explained by PLENUM-CLEAR / PLENUM-CROSS (skip set) and plant-room pieces (excluded) are left out so
 * the same problem is not reported twice. levels.UK_ceiling may be the effective (overridden) ceiling.
 */
export function elevationFindings(elev, levels, opts) {
  const o = opts || {};
  const skip = o.skip || new Set(), isEx = o.excludeOf || (() => null), lab = o.label || (id => id);
  const ceil = fin(levels && levels.UK_ceiling) ? +levels.UK_ceiling : null, slab = fin(levels && levels.UK_slab) ? +levels.UK_slab : null;
  if (ceil == null || slab == null) return [];
  const tol = 0.002, items = [];
  for (const id in elev.segs) {
    if (skip.has(id) || isEx(id)) continue;
    const e = elev.segs[id];
    if (e.ukIns < ceil - tol) items.push({ id, text: lab(id) + ": UK " + fmtLevel(e.ukIns) + " below the suspended ceiling " + fmtLevel(ceil), sel: id, seg: id });
    else if (e.okIns > slab + tol) items.push({ id, text: lab(id) + ": OK " + fmtLevel(e.okIns) + " above the slab underside " + fmtLevel(slab), sel: id, seg: id });
  }
  if (!items.length) return [];
  return [{ rule: "ELEV-VOID", lvl: "warn", msg: items.length + " duct piece(s) leave the ceiling void at their real elevation (suspended ceiling " + fmtLevel(ceil) + ", slab underside " + fmtLevel(slab) + "). Check the manual elevation offset or the ceiling void.", items: items.slice(0, 60) }];
}

/** Compact per-storey summary for the UI / Jarvis: range of UK, typical UK under the slab, dips. */
export function elevationSummary(elev) {
  const vals = Object.values(elev.segs || {});
  if (!vals.length) return null;
  const uk = vals.map(e => e.uk), ok = vals.map(e => e.ok), okI = vals.map(e => e.okIns);
  const okMax = Math.max(...ok), okIMax = Math.max(...okI);
  return { pieces: vals.length, ukMin: r3(Math.min(...uk)), ukMax: r3(Math.max(...uk)), okMax: r3(okMax),
    dipped: vals.filter(e => e.okIns < okIMax - 0.03).length, voidCentre: elev.voidCentre, okff: elev.okff, ukCeiling: elev.ukCeiling, ukSlab: elev.ukSlab };
}
