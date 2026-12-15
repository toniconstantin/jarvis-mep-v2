// web-ifc model -> plain "IFC extract" (storeys, elements, psets, XY triangles). Pure apart from the
// injected web-ifc API, so it runs in the browser worker and under Node (tests).
// Geometry from web-ifc is in metres and Y-up; we convert back to IFC world axes (X, Y, Z-up).

const KIND_TYPES = {
  space: ["IFCSPACE"],
  wall: ["IFCWALL", "IFCWALLSTANDARDCASE", "IFCWALLELEMENTEDCASE", "IFCCURTAINWALL"],
  column: ["IFCCOLUMN", "IFCCOLUMNSTANDARDCASE"],
  door: ["IFCDOOR", "IFCDOORSTANDARDCASE"],
  slab: ["IFCSLAB", "IFCSLABSTANDARDCASE", "IFCSLABELEMENTEDCASE"],
  covering: ["IFCCOVERING"],
};

const val = (x) => (x && typeof x === "object" && "value" in x ? x.value : x);
const str = (x) => { const v = val(x); return v == null ? "" : String(v); };

function decodeIfcString(s) {
  // web-ifc returns STEP-encoded text for \X2\...\X0\ and \S\ sequences in some versions
  if (!s || s.indexOf("\\") < 0) return s;
  return s
    .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, hex) => { let o = ""; for (let i = 0; i + 3 < hex.length; i += 4) o += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16)); return o; })
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128));
}
const txt = (x) => decodeIfcString(str(x));

function ids(api, model, type) {
  const v = api.GetLineIDsWithType(model, type);
  const out = [];
  for (let i = 0; i < v.size(); i++) out.push(v.get(i));
  return out;
}

function refId(r) { return r && typeof r === "object" ? (r.value != null ? r.value : r.expressID) : r; }

/** Length unit scale (project unit -> metre) from IfcUnitAssignment. */
function lengthScale(api, W, model) {
  const PREFIX = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 0.1, CENTI: 0.01, MILLI: 0.001, MICRO: 1e-6, NANO: 1e-9 };
  let note = "metre";
  try {
    const ua = ids(api, model, W.IFCUNITASSIGNMENT);
    if (!ua.length) return { scale: 1, note: "no unit assignment, metres assumed" };
    const units = api.GetLine(model, ua[0]).Units || [];
    for (const u of units) {
      const line = api.GetLine(model, refId(u));
      if (!line || str(line.UnitType) !== "LENGTHUNIT") continue;
      if (line.type === W.IFCSIUNIT) {
        const p = str(line.Prefix);
        const s = p ? PREFIX[p] || 1 : 1;
        note = (p ? p.toLowerCase() : "") + "metre";
        return { scale: s, note };
      }
      // conversion-based (foot, inch ...)
      const name = str(line.Name).toUpperCase();
      if (/FOOT|FEET/.test(name)) return { scale: 0.3048, note: "foot" };
      if (/INCH/.test(name)) return { scale: 0.0254, note: "inch" };
      try {
        const mwu = api.GetLine(model, refId(line.ConversionFactor));
        const f = Number(val(mwu.ValueComponent));
        if (isFinite(f) && f > 0) return { scale: f, note: name.toLowerCase() || "converted" };
      } catch (e) { /* ignore */ }
    }
  } catch (e) { /* ignore */ }
  return { scale: 1, note };
}

/** element id -> { psetName: { prop: value } } for the given element ids. */
function readPsets(api, W, model, wanted, scale) {
  const out = new Map();
  const rels = ids(api, model, W.IFCRELDEFINESBYPROPERTIES);
  const cache = new Map();
  for (const rid of rels) {
    const rel = api.GetLine(model, rid);
    const objs = (rel.RelatedObjects || []).map(refId).filter((id) => wanted.has(id));
    if (!objs.length) continue;
    const pid = refId(rel.RelatingPropertyDefinition);
    let ps = cache.get(pid);
    if (ps === undefined) {
      ps = null;
      try {
        const def = api.GetLine(model, pid);
        const name = txt(def.Name);
        const props = {};
        const list = def.HasProperties || def.Quantities || [];
        for (const pr of list) {
          const p = api.GetLine(model, refId(pr));
          if (!p) continue;
          const pn = txt(p.Name);
          // quantities are in project units: lengths x scale, areas x scale², volumes x scale³
          let v = p.NominalValue != null ? val(p.NominalValue)
            : p.LengthValue != null ? Number(val(p.LengthValue)) * scale
            : p.AreaValue != null ? Number(val(p.AreaValue)) * scale * scale
            : p.VolumeValue != null ? Number(val(p.VolumeValue)) * scale * scale * scale
            : p.CountValue != null ? val(p.CountValue)
            : p.WeightValue != null ? val(p.WeightValue) : null;
          if (typeof v === "string") v = decodeIfcString(v);
          props[pn] = v;
        }
        ps = { name, props, isQto: !!def.Quantities };
      } catch (e) { ps = null; }
      cache.set(pid, ps);
    }
    if (!ps) continue;
    for (const o of objs) {
      let m = out.get(o);
      if (!m) { m = {}; out.set(o, m); }
      m[ps.name] = Object.assign(m[ps.name] || {}, ps.props);
    }
  }
  return out;
}

/** Projected XY triangles (IFC world axes, metres) + z range of one element. */
function elementTris(api, model, id) {
  let fm;
  try { fm = api.GetFlatMesh(model, id); } catch (e) { return null; }
  const tris = [];
  let zmin = Infinity, zmax = -Infinity;
  const geoms = fm.geometries;
  for (let g = 0; g < geoms.size(); g++) {
    const pg = geoms.get(g);
    const m = pg.flatTransformation;
    let geo;
    try { geo = api.GetGeometry(model, pg.geometryExpressID); } catch (e) { continue; }
    const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize());
    const ix = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
    const n = v.length / 6;
    const X = new Float64Array(n), Y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const x = v[i * 6], y = v[i * 6 + 1], z = v[i * 6 + 2];
      const wx = m[0] * x + m[4] * y + m[8] * z + m[12];
      const wy = m[1] * x + m[5] * y + m[9] * z + m[13];
      const wz = m[2] * x + m[6] * y + m[10] * z + m[14];
      // web-ifc world is Y-up: IFC (X, Y, Z) = (wx, -wz, wy)
      X[i] = wx; Y[i] = -wz;
      if (wy < zmin) zmin = wy;
      if (wy > zmax) zmax = wy;
    }
    for (let t = 0; t + 2 < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2];
      tris.push(X[a], Y[a], X[b], Y[b], X[c], Y[c]);
    }
    if (geo.delete) try { geo.delete(); } catch (e) { /* ignore */ }
  }
  if (fm.delete) try { fm.delete(); } catch (e) { /* ignore */ }
  if (!tris.length) return null;
  return { tris, zmin, zmax };
}

/**
 * @param {any} api   initialised web-ifc IfcAPI
 * @param {any} W     the web-ifc module namespace (type constants)
 * @param {number} model  model id from OpenModel
 * @param {{fileName?:string, onProgress?:(p:{phase:string,done?:number,total?:number})=>void}} [opts]
 */
export function extractIfc(api, W, model, opts = {}) {
  const prog = opts.onProgress || (() => {});
  prog({ phase: "Reading structure" });
  const unit = lengthScale(api, W, model);
  const typeOf = new Map(); // expressID -> kind
  for (const kind of Object.keys(KIND_TYPES)) {
    for (const tn of KIND_TYPES[kind]) {
      if (W[tn] == null) continue;
      for (const id of ids(api, model, W[tn])) typeOf.set(id, kind);
    }
  }
  // spatial tree: parent -> children (aggregates + containment)
  const kids = new Map();
  const add = (p, c) => { let l = kids.get(p); if (!l) { l = []; kids.set(p, l); } l.push(c); };
  for (const rid of ids(api, model, W.IFCRELAGGREGATES)) {
    const r = api.GetLine(model, rid);
    const p = refId(r.RelatingObject);
    for (const c of r.RelatedObjects || []) add(p, refId(c));
  }
  for (const rid of ids(api, model, W.IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
    const r = api.GetLine(model, rid);
    const p = refId(r.RelatingStructure);
    for (const c of r.RelatedElements || []) add(p, refId(c));
  }
  const storeyIds = ids(api, model, W.IFCBUILDINGSTOREY);
  const storeys = storeyIds.map((sid) => {
    const s = api.GetLine(model, sid);
    const members = [];
    const seen = new Set([sid]);
    // depth-first in relationship order (same order as ifcopenshell get_decomposition)
    const stack = [...(kids.get(sid) || [])].reverse();
    while (stack.length) {
      const id = stack.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      if (typeOf.has(id)) members.push(id);
      const k = kids.get(id);
      if (k) for (let i = k.length - 1; i >= 0; i--) stack.push(k[i]);
    }
    return { id: sid, guid: str(s.GlobalId), name: txt(s.Name), longName: txt(s.LongName), elevation: Number(val(s.Elevation) || 0) * unit.scale, members };
  });
  const wanted = new Set();
  for (const s of storeys) for (const id of s.members) { const k = typeOf.get(id); if (k === "space" || k === "wall" || k === "slab") wanted.add(id); }
  prog({ phase: "Reading properties" });
  const psets = readPsets(api, W, model, wanted, unit.scale);

  const total = storeys.reduce((n, s) => n + s.members.length, 0);
  let done = 0;
  let lastTick = 0;
  const out = [];
  for (const s of storeys) {
    const elements = [];
    for (const id of s.members) {
      const kind = typeOf.get(id);
      const line = api.GetLine(model, id);
      const geo = elementTris(api, model, id);
      done++;
      if (done - lastTick >= 25 || done === total) { lastTick = done; prog({ phase: "Geometry", done, total }); }
      const el = {
        id, kind, ifcType: line.constructor && line.constructor.name ? line.constructor.name : "",
        guid: str(line.GlobalId), name: txt(line.Name), longName: txt(line.LongName),
        predefinedType: str(line.PredefinedType),
        overallWidth: line.OverallWidth != null ? Number(val(line.OverallWidth)) * unit.scale : null,
        psets: psets.get(id) || {},
        tris: geo ? geo.tris : null, zmin: geo ? geo.zmin : null, zmax: geo ? geo.zmax : null,
      };
      elements.push(el);
    }
    out.push({ guid: s.guid, name: s.name, longName: s.longName, elevation: s.elevation, elements });
  }
  const one = (t) => { const l = ids(api, model, t); return l.length ? api.GetLine(model, l[0]) : null; };
  const b = one(W.IFCBUILDING), p = one(W.IFCPROJECT);
  let schema = "";
  try { schema = api.GetModelSchema(model); } catch (e) { schema = ""; }
  return {
    schema,
    fileName: opts.fileName || "",
    buildingName: b ? txt(b.Name) || txt(b.LongName) : "",
    projectName: p ? txt(p.Name) || txt(p.LongName) : "",
    unit,
    counts: { spaces: [...typeOf.values()].filter((k) => k === "space").length, storeys: storeys.length },
    storeys: out,
  };
}
