// IFC extract -> "jarvis-building/1" (the same structure scripts/ifc2jarvis.py writes).
// Pure ES module (no DOM, no web-ifc): the mapping follows ifc2jarvis.py rule by rule so an in-app import of
// the KIT AC20 IFC gives the same storeys, rooms and areas as the offline converter.
import {
  footprintOfTris, unionAll, multiUnion, difference, intersection, centroid, interiorPoint, simplifyRing,
  ringArea, polyArea, rnd, rndPt, translateGeom, minRotatedRect, bufferConvex, geomPoints, openRing, isMulti,
} from "./geom2d.js";

export const SCHEMA = "jarvis-building/1";
export const CONVERTER = "web-ifc in-app import (ifcMap.js, mirrors ifc2jarvis.py)";
const SLAB_T = 0.3;

const UMLAUT = [["Buero", "Büro"], ["buero", "büro"], ["Waesche", "Wäsche"], ["Kueche", "Küche"], ["gebaeude", "gebäude"]];
export function fixName(n) {
  let s = String(n || "").trim();
  for (const [a, b] of UMLAUT) s = s.split(a).join(b);
  return s;
}

/** IFC storey name -> app storey id (TG, n.UG, EG, n.OG, DA), as ifc2jarvis.storey_id. */
export function storeyIdFromName(name) {
  const s = String(name || "").toLowerCase();
  if (/dach|roof|\bdg\b/.test(s)) return "DA";
  if (/keller|untergeschoss|basement|\bug\b|\bkg\b/.test(s)) { const m = s.match(/(\d+)/); return (m ? m[1] : "1") + ".UG"; }
  if (/erdgeschoss|ground|\beg\b/.test(s)) return "EG";
  const m = s.match(/(\d+)/);
  if (m) return parseInt(m[1], 10) + ".OG";
  return String(name || "");
}

export function storeyIdOk(id) { return typeof id === "string" && /^(TG|EG|DA|[1-9]\d*\.UG|[1-9]\d?\.OG)$/.test(id); }

/** Elevation-based ids when the names do not map: closest to ±0 = EG, above n.OG, below n.UG. */
export function storeyIdsByElevation(elevs) {
  if (!elevs.length) return [];
  let g = 0;
  elevs.forEach((e, i) => { if (Math.abs(e) < Math.abs(elevs[g])) g = i; });
  return elevs.map((_, i) => (i === g ? "EG" : i > g ? (i - g) + ".OG" : (g - i) + ".UG"));
}

/** Room name -> [DIN 277 class, needs], as ifc2jarvis.din_needs. */
export function dinNeeds(name) {
  const s = String(name || "").toLowerCase();
  if (/treppe|flur|gang|aufzug|empfang|foyer|stair|corridor|lift|elevator/.test(s)) return ["VF9", "none"];
  if (/^wc|toilet|sanit|bath|bad\b|dusche|shower/.test(s)) return ["NUF7", "extract"];
  if (/technik|elt|rlt|heizung|schacht|server|plant|mechanical|electrical|shaft/.test(s)) return ["TF8", "none"];
  if (/labor|werkstatt|workshop/.test(s)) return ["NUF3", "supply"];
  if (/seminar|unterricht|schulung|classroom|training/.test(s)) return ["NUF5", "supply"];
  if (/dachboden|lager|archiv|abstell|storage|store room|attic/.test(s)) return [/dachboden|attic/.test(s) ? "NUF7" : "NUF4", "none"];
  if (/büro|buero|besprech|sekr|aufsicht|bedien|office|meeting/.test(s)) return ["NUF2", "supply"];
  return ["NUF2", "supply"];
}

function pick(psets, names) {
  for (const ps of Object.values(psets || {})) {
    for (const n of names) if (ps && ps[n] != null && ps[n] !== "") return ps[n];
  }
  return null;
}
function bq(psets) {
  // BaseQuantities (IFC2x3/ArchiCAD) or Qto_*BaseQuantities (IFC4)
  const out = {};
  for (const [k, v] of Object.entries(psets || {})) if (/BaseQuantities/i.test(k)) Object.assign(out, v);
  return out;
}

function ringPts(ring, tol) { return simplifyRing(ring, tol).map((p) => rndPt(p)); }
function toCW(pts) { return ringArea(pts) > 0 ? pts.slice().reverse() : pts; }
function polysOf(g) { return !g || !g.length ? [] : isMulti(g) ? g : [g]; }

function segEdges(g, kind) {
  const out = [];
  for (const poly of polysOf(g)) {
    for (const ring of poly) {
      const c = simplifyRing(ring, 0.01);
      for (let i = 0; i < c.length; i++) {
        const a = c[i], b = c[(i + 1) % c.length];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.02) out.push([rnd(a[0]), rnd(a[1]), rnd(b[0]), rnd(b[1]), kind]);
      }
    }
  }
  return out;
}

function fmtSigned(v) { return (v >= 0 ? "+" : "") + v.toFixed(2); }
function median(a) { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; }

/**
 * @param {any} ex  output of extractIfc()
 * @param {{ceiling?:number,name?:string,sourceUrl?:string,licence?:string,sha256?:string,fallbackZones?:boolean}} [opts]
 * @returns {{building:any|null, report:{findings:{sev:string,code:string,text:string}[], stats:any, noSpaces:boolean}}}
 */
export function mapIfcToBuilding(ex, opts = {}) {
  const ceiling = opts.ceiling != null ? opts.ceiling : 2.4;
  const findings = [];
  const F = (sev, code, text) => findings.push({ sev, code, text });
  if (ex.unit && ex.unit.scale !== 1) F("info", "IFC-UNITS", "Length unit is " + ex.unit.note + "; converted to metres.");

  const storeys = ex.storeys.slice().sort((a, b) => a.elevation - b.elevation);
  const allSpaces = [];
  for (const s of storeys) for (const e of s.elements) if (e.kind === "space") allSpaces.push(e);
  const noSpaces = allSpaces.length === 0;

  // pre-shift near the origin before any clipping (georeferenced files have huge coordinates)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const bboxSrc = noSpaces ? storeys.flatMap((s) => s.elements) : allSpaces;
  for (const e of bboxSrc) {
    const t = e.tris; if (!t) continue;
    for (let i = 0; i < t.length; i += 2) { const x = t[i], y = t[i + 1]; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  if (!isFinite(minX)) {
    F("error", "IFC-NO-GEOMETRY", "The IFC has no readable geometry for spaces, walls or slabs.");
    return { building: null, report: { findings, stats: {}, noSpaces } };
  }
  const pre = [Math.round((minX + maxX) / 2), Math.round((minY + maxY) / 2)];
  const fpCache = new Map();
  const fp = (e) => {
    if (fpCache.has(e.id)) return fpCache.get(e.id);
    let g = null;
    if (e.tris) {
      const t = new Float64Array(e.tris.length);
      for (let i = 0; i < t.length; i += 2) { t[i] = e.tris[i] - pre[0]; t[i + 1] = e.tris[i + 1] - pre[1]; }
      g = footprintOfTris(t);
    }
    fpCache.set(e.id, g);
    return g;
  };
  // origin: centroid of the union of all space footprints, rounded to 0.1 m (ifc2jarvis origin_offset)
  const originSrc = noSpaces ? bboxSrc.filter((e) => e.kind === "slab" || e.kind === "wall") : allSpaces;
  const u0 = multiUnion(originSrc.map(fp).filter(Boolean));
  const c0 = u0.length ? centroid(u0) : [0, 0];
  const ox = rnd(pre[0] + c0[0], 1), oy = rnd(pre[1] + c0[1], 1);
  const dx = pre[0] - ox, dy = pre[1] - oy;
  const sh = (g) => (g ? translateGeom(g, dx, dy) : null);

  // storey ids
  const elev = storeys.map((s) => s.elevation);
  const pitchLast = elev.length > 1 ? elev[elev.length - 1] - elev[elev.length - 2] : 3.0;
  let sids = storeys.map((s) => storeyIdFromName(s.name));
  const used = storeys.map((s) => s.elements.some((e) => e.kind === "space") || (opts.fallbackZones && s.elements.some((e) => e.kind === "slab" || e.kind === "wall")));
  const chosen = sids.filter((_, i) => used[i]);
  if (chosen.some((id) => !storeyIdOk(id)) || new Set(chosen).size !== chosen.length) {
    const byElev = storeyIdsByElevation(elev);
    F("warn", "IFC-STOREY-ID", "Storey names (" + storeys.map((s) => s.name || "?").join(", ") + ") do not map to TG/UG/EG/OG/DA; ids were assigned by elevation (" + byElev.join(", ") + ").");
    sids = byElev;
  }

  const result = [];
  const okffSeen = new Set();
  let wallsTotal = 0, doorsTotal = 0, roomsTotal = 0, areaTotal = 0, tinyDropped = 0, noGeom = 0;
  const skipped = [];
  for (let i = 0; i < storeys.length; i++) {
    const s = storeys[i];
    const sid = sids[i];
    const o = elev[i];
    const pitch = i + 1 < storeys.length ? elev[i + 1] - o : pitchLast;
    const els = s.elements;
    const spaces = els.filter((e) => e.kind === "space");
    const walls = els.filter((e) => e.kind === "wall");
    const cols = els.filter((e) => e.kind === "column");
    const doors = els.filter((e) => e.kind === "door");
    const slabs = els.filter((e) => e.kind === "slab" && e.predefinedType === "FLOOR");
    const ceilings = els.filter((e) => e.kind === "covering" && e.predefinedType === "CEILING" && e.zmin != null);
    const zones = !spaces.length && opts.fallbackZones;
    if (!spaces.length && !zones) { skipped.push(s.name || sid); continue; }
    if (zones && !walls.length && !els.some((e) => e.kind === "slab")) { skipped.push(s.name || sid); continue; }
    const okKey = rnd(o, 3);
    if (okffSeen.has(okKey)) { F("warn", "IFC-STOREY-DUP", "Storey '" + s.name + "' has the same elevation as another storey and was skipped."); continue; }
    okffSeen.add(okKey);

    const spH = [];
    const rooms = [];
    const spacePolys = [];
    const sorted = spaces.slice().sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const sp of sorted) {
      const g = sh(fp(sp));
      if (!g || !g.length) { noGeom++; continue; }
      const parts = g.slice().sort((a, b) => polyArea(b) - polyArea(a));
      const p = parts[0];
      const pts = toCW(ringPts(p[0], 0.01));
      if (pts.length < 3) { noGeom++; continue; }
      const raumname = pick(sp.psets, ["Raumname"]);
      const name = fixName(raumname || sp.longName || sp.name);
      const no = String(pick(sp.psets, ["Raumnummer"]) || sp.name || "").trim();
      const [din, needs] = dinNeeds(name);
      const q = bq(sp.psets);
      if (q.Height) spH.push(Number(q.Height));
      else if (sp.zmax != null && sp.zmax > sp.zmin) spH.push(rnd(sp.zmax - sp.zmin, 3));
      const area = rnd(Math.abs(ringArea(pts)), 2);
      if (!(area > 0.5)) { tinyDropped++; continue; }
      const c = interiorPoint(pts);
      const cat = pick(sp.psets, ["Raumkategorie", "Category", "OccupancyType"]);
      rooms.push({
        id: "R" + rooms.length, no, name, din, area, needs, c: rndPt(c), pts,
        _ifc: { guid: sp.guid, netArea: q.NetFloorArea != null ? q.NetFloorArea : null, grossArea: q.GrossFloorArea != null ? q.GrossFloorArea : null, category: cat != null ? cat : null },
      });
      spacePolys.push(p);
    }
    // doors -> openings cut out of the wall lines
    const doorFps = doors.map((d) => ({ d, g: sh(fp(d)) })).filter((x) => x.g && x.g.length);
    const doorU = doorFps.length ? unionAll(doorFps.map((x) => bufferConvex(geomPoints(x.g), 0.03, 2)).filter(Boolean)) : null;
    const thick = [], thin = [];
    for (const w of walls) {
      const g = sh(fp(w));
      if (!g) continue;
      const q = bq(w.psets);
      let width = Number(q.Width) || 0;
      if (!width) {
        // no BaseQuantities: estimate the thickness from the footprint (2·A / perimeter)
        let per = 0; for (const poly of g) { const r = openRing(poly[0]); for (let k = 0; k < r.length; k++) { const a = r[k], b = r[(k + 1) % r.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); } }
        width = per ? (2 * g.reduce((sum, poly) => sum + polyArea(poly), 0)) / per : 0.2;
      }
      (width >= 0.25 ? thick : thin).push(...g);
    }
    const wallGeo = [];
    for (const [kind, lst] of [[0, thick], [1, thin]]) {
      if (!lst.length) continue;
      let u = unionAll(lst);
      if (doorU && doorU.length) u = difference(u, doorU);
      wallGeo.push([kind, u]);
    }
    let wsegs = [];
    for (const [kind, u] of wallGeo) wsegs = wsegs.concat(segEdges(u, kind));
    for (const c of cols) { const g = sh(fp(c)); if (g) wsegs = wsegs.concat(segEdges(g, 2)); }
    // outline: union of floor slabs; fallback spaces + walls
    const sl = slabs.map((e) => sh(fp(e))).filter(Boolean);
    let base = sl.length ? multiUnion(sl) : multiUnion([...spacePolys, ...wallGeo.map((x) => x[1])]);
    if (!sl.length && !zones) F("info", "IFC-NO-SLAB", "Storey " + sid + ": no floor slab (IfcSlab FLOOR); the outline is built from rooms and walls.");
    if (zones && !base.length) base = multiUnion(els.filter((e) => e.kind === "slab").map((e) => sh(fp(e))).filter(Boolean));
    base = multiUnion([base, ...spacePolys]);
    const outline = [];
    for (const p of base.slice().sort((a, b) => polyArea(b) - polyArea(a))) {
      outline.push({ outer: toCW(ringPts(p[0], 0.02)), holes: p.slice(1).filter((r) => Math.abs(ringArea(r)) > 1.0).map((r) => ringPts(r, 0.02)) });
    }
    if (zones) {
      // no IfcSpace: one zone per outline part so the storey can still be designed (assumed, flagged)
      for (const p of base.slice().sort((a, b) => polyArea(b) - polyArea(a))) {
        const pts = toCW(ringPts(p[0], 0.02));
        const area = rnd(Math.abs(ringArea(pts)), 2);
        if (area < 5) continue;
        const k = rooms.length + 1;
        rooms.push({ id: "R" + rooms.length, no: sid + "-Z" + k, name: "Zone " + k + " (no IfcSpace)", din: "NUF2", area, needs: "supply", c: rndPt(interiorPoint(pts)), pts, _ifc: { guid: null, assumed: true } });
      }
    }
    const roomH = spH.length ? Math.max(...spH) : pitch - SLAB_T;
    const ukSlab = rnd(o + pitch - SLAB_T, 3);
    let ceilFromIfc = null;
    if (ceilings.length) {
      const hs = ceilings.map((c) => c.zmin - o).filter((h) => h > 1.8 && h < pitch);
      if (hs.length) ceilFromIfc = median(hs);
    }
    let ukCeil = rnd(o + (ceilFromIfc != null ? ceilFromIfc : Math.min(ceiling, roomH)), 3);
    let fixed = false;
    if (!(o < ukCeil && ukCeil < ukSlab)) { ukCeil = rnd(o + (ukSlab - o) * 0.85, 3); fixed = true; }
    const note = ceilFromIfc != null
      ? "IFC storey '" + s.name + "' elevation " + fmtSigned(o) + " m; slab " + SLAB_T + " m, room height " + roomH + " m from IFC; suspended ceiling at +" + ceilFromIfc.toFixed(2) + " m from IfcCovering CEILING"
      : "IFC storey '" + s.name + "' elevation " + fmtSigned(o) + " m; slab " + SLAB_T + " m, room height " + roomH + " m from IFC; suspended ceiling at +" + ceiling.toFixed(2) + " m is an ASSUMPTION (the IFC has no ceiling)";
    const levels = { OKFF: rnd(o, 3), UK_ceiling: ukCeil, UK_slab: ukSlab, ceiling_void: rnd(ukSlab - ukCeil, 3), slab_thickness: SLAB_T, note };
    if (fixed) F("warn", "IFC-STOREY-HEIGHT", "Storey " + sid + ": the storey height is too small for a " + ceiling.toFixed(2) + " m ceiling; ceiling set to 85 % of the clear height.");

    // door records
    const doorRecs = [];
    const roomPolys = rooms.map((r) => ({ r, p: [[...r.pts, r.pts[0]]] }));
    for (const { d, g } of doorFps) {
      const pts = geomPoints(g);
      const cs = minRotatedRect(pts);
      if (cs.length < 4) continue;
      const e1 = Math.hypot(cs[1][0] - cs[0][0], cs[1][1] - cs[0][1]);
      const e2 = Math.hypot(cs[2][0] - cs[1][0], cs[2][1] - cs[1][1]);
      let width = Number(d.overallWidth) || Math.max(e1, e2);
      if (width > 20) width = width / 1000;
      const [a, b] = e1 >= e2 ? [cs[1], cs[0]] : [cs[2], cs[1]];
      let ang = (Math.atan2(a[1] - b[1], a[0] - b[0]) * 180) / Math.PI;
      ang = ((ang % 180) + 180) % 180;
      const probe = bufferConvex(pts, 0.45, 4);
      const hits = [];
      for (const { r, p } of roomPolys) {
        let ar = 0;
        try { const it = intersection(p, probe); ar = it.reduce((sum, poly) => sum + polyArea(poly), 0); } catch (e) { ar = 0; }
        if (ar > 0.02) hits.push([ar, r.no]);
      }
      hits.sort((x, y) => y[0] - x[0] || (y[1] > x[1] ? 1 : -1));
      const rn = hits.slice(0, 2).map((h) => h[1]);
      const c = centroid(g);
      doorRecs.push({ id: "D" + (doorRecs.length + 1), guid: d.guid, name: d.name || "", x: rnd(c[0]), y: rnd(c[1]), w: rnd(width), ang: rnd(ang, 1), rooms: rn, ext: rn.length < 2 });
    }
    const block = {
      project: opts.name || "", storey: sid, source: (ex.fileName || "model.ifc") + "#" + s.guid, units: "m",
      origin_offset: [ox, oy], levels, wallKinds: ["concrete", "light", "column"],
      walls: wsegs, rooms, outline, doors: doorRecs, shafts: [],
    };
    const table = { id: sid, OKFF: rnd(o, 3), UK_slab: ukSlab, UK_ceiling: ukCeil, assumed: ceilFromIfc != null ? [] : ["UK_ceiling"], note };
    result.push({ id: sid, ifcName: s.name, ifcGuid: s.guid, table, block });
    wallsTotal += wsegs.length; doorsTotal += doorRecs.length; roomsTotal += rooms.length; areaTotal += rooms.reduce((x, r) => x + r.area, 0);
  }

  if (noSpaces && !opts.fallbackZones) F("error", "IFC-NO-SPACE", "The IFC has no IfcSpace (rooms). Jarvis needs rooms for air quantities. Ask the architect for an export with spaces (ArchiCAD: zones; Revit: rooms → IfcSpace), or import one zone per storey from the floor slabs/walls as a stopgap.");
  if (skipped.length && !noSpaces) F("warn", "IFC-STOREY-SKIPPED", "Storeys without IfcSpace were skipped: " + skipped.join(", ") + ".");
  if (noSpaces && opts.fallbackZones) F("warn", "IFC-ZONES", "No IfcSpace: one zone per storey outline was created. Areas, names and uses are assumptions.");
  if (tinyDropped) F("warn", "IFC-ROOM-TINY", tinyDropped + " space(s) ≤ 0.5 m² were dropped.");
  if (noGeom) F("warn", "IFC-SPACE-NO-GEOM", noGeom + " space(s) without geometry were skipped.");
  if (result.length && result.every((r) => r.table.assumed.length)) F("info", "IFC-CEILING-ASSUMED", "No suspended ceiling (IfcCovering CEILING) in the IFC; the ceiling is assumed at +" + ceiling.toFixed(2) + " m above floor on every storey. Adjust it with Ceiling void.");
  if (result.length && !doorsTotal) F("warn", "IFC-NO-DOORS", "No doors found; overflow will use assumed room adjacency.");
  const sum = result.reduce((n, r) => n + r.block.walls.length, 0);
  if (result.length && !sum) F("warn", "IFC-NO-WALLS", "No walls found; the plan shows rooms only.");

  // authoring-tool placeholders ("Project Number", "Building", "Default") are not names: fall back to the file name
  const real = (n) => (n && !/^(project (name|number)|building( name)?|default|unnamed|untitled|gebäude|projekt(name|nummer)?)$/i.test(String(n).trim()) ? n : "");
  const name = opts.name || fixName(real(ex.buildingName) || real(ex.projectName) || (ex.fileName || "Building").replace(/\.ifc$/i, ""));
  for (const r of result) r.block.project = name;
  const building = result.length ? {
    schema: SCHEMA, name,
    source: { file: ex.fileName || "", url: opts.sourceUrl || "", licence: opts.licence || "", sha256: opts.sha256 || "", ifcSchema: ex.schema || "" },
    converter: CONVERTER, origin_offset: [ox, oy], storeys: result,
  } : null;
  if (!building && !findings.some((f) => f.sev === "error")) F("error", "IFC-EMPTY", "Nothing to import: no storey with rooms.");
  return {
    building,
    report: {
      findings, noSpaces,
      stats: { storeys: result.length, rooms: roomsTotal, walls: wallsTotal, doors: doorsTotal, area: rnd(areaTotal, 1), ifcStoreys: storeys.length, spaces: allSpaces.length, skipped },
    },
  };
}
