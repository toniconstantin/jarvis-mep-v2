// IFC4 export of the designed ventilation network (pure ES module, no DOM, no web-ifc).
// Input: the plain "export model" built by public/ifc-export.js from the live app (see buildModel there).
// Output: a STEP text (IFC4, ISO 10303-21) with IfcDuctSegment / IfcDuctFitting / IfcAirTerminal / IfcUnitaryEquipment
// (+ IfcFan, IfcAirTerminalBox, IfcDuctSilencer, IfcDamper), ZUL/ABL as IfcDistributionSystem, ports + IfcRelConnectsPorts,
// elements placed on the right IfcBuildingStorey, and flow/velocity property sets. Geometry is simple extrusions.

const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";

/** Deterministic IFC GlobalId (22 chars) from a key string. */
export function guidOf(key) {
  let h = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  const s = String(key);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    for (let k = 0; k < 4; k++) h[k] = Math.imul(h[k] ^ (c + k * 131), 0x01000193 + 2 * k) >>> 0;
    h[0] = (h[0] ^ (h[3] >>> 13)) >>> 0; h[1] = (h[1] + h[0]) >>> 0;
  }
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { h[k] = (Math.imul(h[k] ^ (h[(k + 1) % 4] >>> 15), 0x2c1b3c6d) + h[(k + 3) % 4]) >>> 0; }
  let n = 0n;
  for (let k = 0; k < 4; k++) n = (n << 32n) | BigInt(h[k]);
  let out = B64[Number(n >> 126n) & 3];
  for (let i = 1; i < 22; i++) out += B64[Number((n >> BigInt(126 - 6 * i)) & 63n)];
  return out;
}

const num = (x) => {
  x = +x;
  if (!isFinite(x)) x = 0;
  let s = (Math.round(x * 1e6) / 1e6).toString();
  if (/e/i.test(s)) s = x.toFixed(9).replace(/0+$/, "");
  if (s === "-0") s = "0";
  return /[.]/.test(s) ? s : s + ".";
};
export function stepStr(s) {
  s = String(s == null ? "" : s);
  let out = "", run = "";
  const flush = () => { if (run) { out += "\\X2\\" + run + "\\X0\\"; run = ""; } };
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp >= 32 && cp < 127) { flush(); out += ch === "'" ? "''" : ch === "\\" ? "\\\\" : ch; }
    else if (cp > 0xffff) { flush(); out += "\\X4\\" + cp.toString(16).toUpperCase().padStart(8, "0") + "\\X0\\"; }
    else if (cp >= 127) run += cp.toString(16).toUpperCase().padStart(4, "0");
  }
  flush();
  return "'" + out + "'";
}
const S = stepStr;
const OPT = (s) => (s == null || s === "" ? "$" : S(s));
const list = (a) => "(" + a.join(",") + ")";

export const SYS = {
  SUP: { name: "ZUL", long: "Zuluft (supply air)", type: ".VENTILATION.", rgb: [0.18, 0.49, 0.88] },
  ETA: { name: "ABL", long: "Abluft (extract air)", type: ".EXHAUST.", rgb: [0.95, 0.76, 0.1] },
};
const m3s = (m3h) => (+m3h || 0) / 3600;

/**
 * @param model  see public/ifc-export.js
 * @param opts   { author?:string }
 * @returns { text, stats }
 */
export function buildIfc(model, opts = {}) {
  const lines = [];
  let n = 0;
  const add = (s) => { lines.push("#" + (++n) + "=" + s + ";"); return "#" + n; };
  const stats = { classes: {}, systems: { SUP: { segments: 0, fittings: 0, terminals: 0, lengthM: 0, terminalFlowM3h: 0 }, ETA: { segments: 0, fittings: 0, terminals: 0, lengthM: 0, terminalFlowM3h: 0 } }, storeys: {}, ports: 0, connections: 0, skipped: [] };
  const cnt = (c) => { stats.classes[c] = (stats.classes[c] || 0) + 1; };
  const gid = (k) => S(guidOf(model.guidSeed + "|" + k));

  // ---- geometry helpers ----
  const pt = (x, y, z) => add("IFCCARTESIANPOINT((" + num(x) + "," + num(y) + "," + num(z) + "))");
  const dirCache = {};
  const dir = (x, y, z) => { const L = Math.hypot(x, y, z) || 1; const k = [x / L, y / L, z / L].map((v) => num(v)).join(","); return dirCache[k] || (dirCache[k] = add("IFCDIRECTION((" + k + "))")); };
  const axis3 = (loc, axis, ref) => add("IFCAXIS2PLACEMENT3D(" + loc + (axis ? "," + axis + "," + ref : ",$,$") + ")");
  const place = (rel, loc, axis, ref) => add("IFCLOCALPLACEMENT(" + (rel || "$") + "," + axis3(loc, axis, ref) + ")");

  const origin = pt(0, 0, 0);
  const dZ = dir(0, 0, 1), dX = dir(1, 0, 0);
  const wcs = axis3(origin);
  const ctx = add("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05," + wcs + ",$)");
  const body = add("IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*," + ctx + ",$,.MODEL_VIEW.,$)".replace(".MODEL_VIEW.", ".MODELVIEW."));
  const units = add("IFCUNITASSIGNMENT(" + list([
    add("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)"), add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)"),
    add("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)"), add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)"),
  ]) + ")");
  const owner = "$";

  const styleOf = {};
  const style = (key, rgb) => {
    if (styleOf[key]) return styleOf[key];
    const col = add("IFCCOLOURRGB($," + rgb.map(num).join(",") + ")");
    const r = add("IFCSURFACESTYLERENDERING(" + col + ",0.,$,$,$,$,$,$,.NOTDEFINED.)");
    return (styleOf[key] = add("IFCSURFACESTYLE(" + S(key) + ",.BOTH.,(" + r + "))"));
  };
  const GREY = [0.62, 0.66, 0.72], LIGHT = [0.9, 0.92, 0.95], AHUC = [0.45, 0.5, 0.58];

  let p2d = null;
  const origin2d = () => p2d || (p2d = add("IFCAXIS2PLACEMENT2D(" + add("IFCCARTESIANPOINT((0.,0.))") + ",$)"));
  const rect = (x, y) => add("IFCRECTANGLEPROFILEDEF(.AREA.,$," + origin2d() + "," + num(x) + "," + num(y) + ")");
  const circ = (d) => add("IFCCIRCLEPROFILEDEF(.AREA.,$," + origin2d() + "," + num(d / 2) + ")");
  /** extrusion along local +Z, optional start offset along local Z */
  const solid = (profile, depth, z0 = 0, styleRef) => {
    const s = add("IFCEXTRUDEDAREASOLID(" + profile + "," + axis3(z0 ? pt(0, 0, z0) : origin) + "," + dZ + "," + num(depth) + ")");
    if (styleRef) add("IFCSTYLEDITEM(" + s + ",(" + styleRef + "),$)");
    return s;
  };
  const shapeOf = (items) => add("IFCPRODUCTDEFINITIONSHAPE($,$,(" + add("IFCSHAPEREPRESENTATION(" + body + ",'Body','SweptSolid'," + list(items) + ")") + "))");
  const prof = (shape, w, h, horizontal) => (shape === "round" ? circ(w) : horizontal ? rect(h, w) : rect(w, h));

  // ---- spatial structure ----
  const project = add("IFCPROJECT(" + gid("project") + "," + owner + "," + S(model.projectName || "Jarvis MEP") + ",$,$,$,$,(" + ctx + ")," + units + ")");
  const sitePl = place(null, pt(0, 0, 0));
  const site = add("IFCSITE(" + gid("site") + "," + owner + ",'Site',$,$," + sitePl + ",$,$,.ELEMENT.,$,$,$,$,$)");
  const off = model.originOffset || [0, 0];
  const bldPl = place(sitePl, pt(off[0], off[1], 0));
  const building = add("IFCBUILDING(" + gid("building") + "," + owner + "," + S(model.buildingName || model.projectName || "Building") + ",$,$," + bldPl + ",$,$,.ELEMENT.,$,$,$)");
  add("IFCRELAGGREGATES(" + gid("agg-project") + "," + owner + ",$,$," + project + ",(" + site + "))");
  add("IFCRELAGGREGATES(" + gid("agg-site") + "," + owner + ",$,$," + site + ",(" + building + "))");
  const storeyRef = {}, storeyPl = {}, storeyEl = {};
  const members = {};  // storey -> element refs
  for (const st of model.storeys) {
    const pl = place(bldPl, pt(0, 0, st.elev));
    storeyPl[st.id] = pl; storeyEl[st.id] = st.elev; members[st.id] = [];
    storeyRef[st.id] = add("IFCBUILDINGSTOREY(" + gid("storey:" + st.id) + "," + owner + "," + S(st.name || st.id) + "," + OPT(st.longName) + ",$," + pl + ",$,$,.ELEMENT.," + num(st.elev) + ")");
    stats.storeys[st.id] = { ref: storeyRef[st.id], elements: 0, elev: st.elev };
    cnt("IFCBUILDINGSTOREY");
    if (st.sourceGuid) addPset(storeyRef[st.id], "Jarvis_Storey", [prop("SourceGlobalId", "IFCIDENTIFIER", S(st.sourceGuid)), prop("SourceStoreyName", "IFCLABEL", S(st.sourceName || ""))], "storey:" + st.id);
  }
  add("IFCRELAGGREGATES(" + gid("agg-building") + "," + owner + ",$,$," + building + "," + list(model.storeys.map((s) => storeyRef[s.id])) + ")");

  // ---- systems ----
  const sysRef = {}, sysMembers = {};
  for (const k of ["SUP", "ETA"]) {
    sysRef[k] = add("IFCDISTRIBUTIONSYSTEM(" + gid("system:" + k) + "," + owner + "," + S(SYS[k].name) + "," + S(SYS[k].long) + ",$,$," + SYS[k].type + ")");
    sysMembers[k] = [];
    cnt("IFCDISTRIBUTIONSYSTEM");
  }

  // ---- psets ----
  function prop(name, type, val) { return add("IFCPROPERTYSINGLEVALUE(" + S(name) + ",$," + type + "(" + val + "),$)"); }
  const P = {
    real: (name, v) => prop(name, "IFCREAL", num(v)),
    label: (name, v) => prop(name, "IFCLABEL", S(v)),
    len: (name, v) => prop(name, "IFCPOSITIVELENGTHMEASURE", num(Math.max(0, v))),
    flow: (name, m3h) => prop(name, "IFCVOLUMETRICFLOWRATEMEASURE", num(m3s(m3h))),
    vel: (name, v) => prop(name, "IFCLINEARVELOCITYMEASURE", num(v)),
    pres: (name, v) => prop(name, "IFCPRESSUREMEASURE", num(v)),
    lenS: (name, v) => prop(name, "IFCLENGTHMEASURE", num(v)),
    power: (name, v) => prop(name, "IFCPOWERMEASURE", num(v)),
  };
  function addPset(target, name, props, key) {
    const ps = add("IFCPROPERTYSET(" + gid("pset:" + key + ":" + name) + "," + owner + "," + S(name) + ",$," + list(props) + ")");
    add("IFCRELDEFINESBYPROPERTIES(" + gid("rel:" + key + ":" + name) + "," + owner + ",$,$,(" + target + ")," + ps + ")");
  }

  // ---- element creation ----
  const portsOf = {};  // key -> [{ref, elem}]
  const nextPort = {};
  function mkPort(elemRef, label, flowDir, sysKey, keyForGuid) {
    const p = add("IFCDISTRIBUTIONPORT(" + gid("port:" + keyForGuid) + "," + owner + "," + S(label) + ",$,$,$,$,$," + flowDir + ",.DUCT.," + (sysKey ? SYS[sysKey].type : "$") + ")");
    stats.ports++; cnt("IFCDISTRIBUTIONPORT");
    return p;
  }
  function nest(elemRef, ports, key) { if (ports.length) add("IFCRELNESTS(" + gid("nest:" + key) + "," + owner + ",$,$," + elemRef + "," + list(ports) + ")"); }
  function connect(a, b, key) { add("IFCRELCONNECTSPORTS(" + gid("conn:" + key) + "," + owner + ",$,$," + a + "," + b + ",$)"); stats.connections++; cnt("IFCRELCONNECTSPORTS"); }
  function product(cls, key, name, descr, pl, rep, predefined, stId, sysKey, tag) {
    const e = add(cls + "(" + gid(key) + "," + owner + "," + S(name) + "," + OPT(descr) + ",$," + pl + "," + rep + "," + OPT(tag) + "," + predefined + ")");
    cnt(cls);
    members[stId].push(e);
    if (sysKey) sysMembers[sysKey].push(e);
    return e;
  }
  const relZ = (stId, z) => z - storeyEl[stId];
  const elemFlowProps = (o) => {
    const ps = [];
    if (o.sys) ps.push(P.label("System", SYS[o.sys].name));
    if (o.Q != null) { ps.push(P.flow("FlowRate", o.Q)); ps.push(P.real("FlowRate_m3h", o.Q)); }
    if (o.v != null) ps.push(P.vel("Velocity", o.v));
    if (o.R != null) ps.push(P.real("PressureLossPerLength_PaPerM", o.R));
    if (o.shape) ps.push(P.label("Shape", o.shape === "round" ? "round" : "rectangular"));
    if (o.shape === "round" && o.w) ps.push(P.len("Diameter", o.w));
    else if (o.w) { ps.push(P.len("Width", o.w)); ps.push(P.len("Height", o.h)); }
    if (o.dp != null) ps.push(P.pres("PressureDrop", o.dp));
    if (o.lenFull != null) ps.push(P.len("LengthNodeToNode", o.lenFull));
    ps.push(P.label("SourceId", o.id || ""));
    for (const [k, v] of Object.entries(o.extra || {})) if (v != null && v !== "") ps.push(P.label(k, v));
    return ps;
  };

  const keyIn = {};   // node key -> {kind:'fitting'|'terminal'|'ahu', ports:{segKey->port}}
  const fitRef = {}, termRef = {}, ahuPorts = {};

  // fittings
  for (const f of model.fittings) {
    const st = f.st, round = f.shape === "round";
    const h = f.height;
    const items = [solid(round ? circ(f.w) : rect(f.w, f.w2 || f.w), h, 0, style("sys-" + (f.sys || "x"), f.sys ? SYS[f.sys].rgb : GREY))];
    const e = product("IFCDUCTFITTING", "fit:" + f.key, f.name, null, place(storeyPl[st], pt(f.p[0], f.p[1], relZ(st, f.p[2] - h / 2)), dZ, dX), shapeOf(items), "." + f.type + ".", st, f.sys, f.id);
    addPset(e, "Jarvis_Ventilation", elemFlowProps({ sys: f.sys, Q: f.Q, shape: f.shape, w: f.w, h: f.w2 || f.w, id: f.id, extra: { FittingType: f.type, BendAngle: f.angle != null ? String(f.angle) : "", Zeta: f.zeta != null ? String(f.zeta) : "", VerticalPiece: f.vert || "" } }), "fit:" + f.key);
    if (f.vert) stats.verticalElbows = (stats.verticalElbows || 0) + 1;
    fitRef[f.key] = { ref: e, ports: [], sys: f.sys };
    stats.systems[f.sys] && stats.systems[f.sys].fittings++;
  }
  // terminals
  for (const t of model.terminals) {
    const st = t.st, drop = Math.max(0.05, t.zDuct - t.zCeil);
    const sty = style("terminal", LIGHT);
    const items = [solid(circ(t.neck), drop, 0, sty), solid(t.round ? circ(t.plate) : rect(t.plate, t.plate), 0.03, -0.03, sty)];
    const e = product("IFCAIRTERMINAL", "term:" + t.key, t.name, t.descr, place(storeyPl[st], pt(t.p[0], t.p[1], relZ(st, t.zCeil)), dZ, dX), shapeOf(items), t.sys === "ETA" ? ".GRILLE." : ".DIFFUSER.", st, t.sys, t.id);
    addPset(e, "Jarvis_Ventilation", elemFlowProps({ sys: t.sys, Q: t.Q, id: t.id, extra: { Room: t.room, Product: t.product, Manufacturer: t.manufacturer } }), "term:" + t.key);
    termRef[t.key] = { ref: e, ports: [], sys: t.sys };
    if (stats.systems[t.sys]) { stats.systems[t.sys].terminals++; stats.systems[t.sys].terminalFlowM3h += +t.Q || 0; }
  }
  // AHU + fans
  for (const a of model.ahus) {
    const st = a.st, [L, W, H] = a.dims;
    const e = product("IFCUNITARYEQUIPMENT", "ahu:" + a.id, a.name, "Air handling unit (box model)", place(storeyPl[st], pt(a.p[0], a.p[1], relZ(st, a.zFloor)), dZ, dX), shapeOf([solid(rect(L, W), H, 0, style("ahu", AHUC))]), ".AIRHANDLER.", st, null, a.id);
    sysMembers.SUP.push(e); sysMembers.ETA.push(e);
    addPset(e, "Jarvis_Ventilation", [P.label("SourceId", a.id), P.flow("SupplyFlowRate", a.qSup || 0), P.flow("ExtractFlowRate", a.qEta || 0), P.real("SupplyFlowRate_m3h", a.qSup || 0), P.real("ExtractFlowRate_m3h", a.qEta || 0), ...(a.hrEta != null ? [P.real("HeatRecoveryEfficiency", a.hrEta)] : [])], "ahu:" + a.id);
    ahuPorts[a.id] = { ref: e, ports: [] };
    for (const fan of a.fans || []) {
      const fe = product("IFCFAN", "fan:" + a.id + ":" + fan.sys, a.name + " " + SYS[fan.sys].name + " fan", null, place(storeyPl[st], pt(a.p[0] + (fan.sys === "SUP" ? L * 0.25 : -L * 0.25), a.p[1], relZ(st, a.zFloor + 0.1)), dZ, dX), shapeOf([solid(circ(Math.min(W, H) * 0.7), 0.4, 0, style("fan", AHUC))]), ".NOTDEFINED.", st, fan.sys, a.id + ":" + fan.sys);
      addPset(fe, "Jarvis_Ventilation", [P.label("System", SYS[fan.sys].name), P.flow("FlowRate", fan.Q || 0), P.real("FlowRate_m3h", fan.Q || 0), P.pres("TotalPressureRise", fan.dp || 0), P.power("ElectricalPower", fan.P || 0), P.real("SFP_Ws_per_m3", fan.sfp || 0), P.label("SourceId", a.id)], "fan:" + a.id + ":" + fan.sys);
    }
  }
  // inline components (VAV, silencers, fire dampers): sit on their duct, no port connection
  for (const c of model.inline) {
    const st = c.st;
    const cls = c.kind === "vav" ? "IFCAIRTERMINALBOX" : c.kind === "silencer" ? "IFCDUCTSILENCER" : "IFCDAMPER";
    const pdt = c.kind === "vav" ? ".VARIABLEFLOWPRESSUREINDEPENDANT." : c.kind === "silencer" ? ".NOTDEFINED." : ".FIREDAMPER.";
    const len = Math.max(0.1, c.len || 0.3);
    const d = c.dir;
    const pl = place(storeyPl[st], pt(c.p[0] - d[0] * len / 2, c.p[1] - d[1] * len / 2, relZ(st, c.p[2])), dir(d[0], d[1], 0), dZ);
    const e = product(cls, "inl:" + c.id, c.name, null, pl, shapeOf([solid(prof(c.shape, c.w, c.h, true), len, 0, style("inline", GREY))]), pdt, st, c.sys, c.id);
    addPset(e, "Jarvis_Ventilation", elemFlowProps({ sys: c.sys, Q: c.Q, dp: c.dp, id: c.id, shape: c.shape, w: c.w, h: c.h, extra: { Product: c.product, Manufacturer: c.manufacturer, Model: c.model } }), "inl:" + c.id);
  }

  // segments
  const segPorts = [];
  for (const s of model.segments) {
    const st = s.st;
    const dx = s.p2[0] - s.p1[0], dy = s.p2[1] - s.p1[1], dz = s.p2[2] - s.p1[2];
    const L = Math.hypot(dx, dy, dz);
    if (L < 0.005) { stats.skipped.push(s.id); continue; }
    const vertical = Math.hypot(dx, dy) < 1e-6;
    const d = dir(dx, dy, dz);
    const pl = place(storeyPl[st], pt(s.p1[0], s.p1[1], relZ(st, s.p1[2])), d, vertical ? dX : dZ);
    const rep = shapeOf([solid(prof(s.shape, s.w, s.h, !vertical), L, 0, style("sys-" + (s.sys || "x"), s.sys ? SYS[s.sys].rgb : GREY))]);
    const e = product("IFCDUCTSEGMENT", "seg:" + s.id, s.name, null, pl, rep, ".RIGIDSEGMENT.", st, s.sys, s.id);
    addPset(e, "Jarvis_Ventilation", elemFlowProps({ sys: s.sys, Q: s.Q, v: s.v, R: s.R, shape: s.shape, w: s.w, h: s.h, id: s.id, lenFull: s.Lfull, extra: { Vertical: vertical ? "yes" : "" } }), "seg:" + s.id);
    // P45: absolute elevations (m from the building ±0.00, the IfcBuilding placement frame) for coordination
    if (s.vert) addPset(e, "Jarvis_Vertical", [P.label("Kind", s.vert.kind), P.real("Elbows", s.vert.elbows), ...(s.vert.angle != null ? [P.real("ElbowAngle", s.vert.angle), P.real("ElbowZeta", s.vert.zeta)] : []), ...(s.vert.run ? [P.lenS("SlopeRun", Math.round(s.vert.run * 1000) / 1000)] : []), P.pres("PressureDrop", s.vert.dp), P.lenS("BottomElevation", s.vert.zLo), P.lenS("TopElevation", s.vert.zHi), P.label("Reference", "building +-0.00")], "seg:" + s.id);
    if (s.elev && !vertical) addPset(e, "Jarvis_Elevation", [P.lenS("AxisElevation", s.elev.axis), P.lenS("BottomElevation", s.elev.uk), P.lenS("TopElevation", s.elev.ok), P.lenS("BottomElevationInsulated", s.elev.ukIns), P.lenS("BottomElevationAboveFloor", s.elev.ukRel), P.label("Reference", "building +-0.00")], "seg:" + s.id);
    const q = add("IFCQUANTITYLENGTH('Length',$,$," + num(L) + ",$)");
    const q2 = add("IFCQUANTITYAREA('CrossSectionArea',$,$," + num(s.shape === "round" ? Math.PI * s.w * s.w / 4 : s.w * s.h) + ",$)");
    const qs = add("IFCELEMENTQUANTITY(" + gid("qto:" + s.id) + "," + owner + ",'Qto_DuctSegmentBaseQuantities',$,$,(" + q + "," + q2 + "))");
    add("IFCRELDEFINESBYPROPERTIES(" + gid("relq:" + s.id) + "," + owner + ",$,$,(" + e + ")," + qs + ")");
    const pIn = mkPort(e, "In", ".SINK.", s.sys, "seg:" + s.id + ":in");
    const pOut = mkPort(e, "Out", ".SOURCE.", s.sys, "seg:" + s.id + ":out");
    nest(e, [pIn, pOut], "seg:" + s.id);
    segPorts.push({ s, pIn, pOut });
    if (stats.systems[s.sys]) { stats.systems[s.sys].segments++; stats.systems[s.sys].lengthM += L; }
  }

  // connections via node keys: s.kIn is the node at p1 (inlet), s.kOut at p2
  const endMap = {};   // key -> [{port, dirKind, segId}]
  for (const sp of segPorts) {
    (endMap[sp.s.kIn] = endMap[sp.s.kIn] || []).push({ port: sp.pIn, seg: sp.s.id, role: "in", sys: sp.s.sys });
    (endMap[sp.s.kOut] = endMap[sp.s.kOut] || []).push({ port: sp.pOut, seg: sp.s.id, role: "out", sys: sp.s.sys });
  }
  const ownerPorts = new Map();   // element ref -> { key, ports } (one IfcRelNests per element)
  const ownerOf = (key) => fitRef[key] || termRef[key] || (model.ahuOfKey[key] && ahuPorts[model.ahuOfKey[key]]) || null;
  const portOn = (o, label, flow, sys, gkey, key) => {
    const p = mkPort(o.ref, label, flow, sys, gkey);
    const e = ownerPorts.get(o.ref) || { key, ports: [] };
    e.ports.push(p); ownerPorts.set(o.ref, e);
    return p;
  };
  for (const key of Object.keys(endMap)) {
    const ends = endMap[key];
    const owner_ = ownerOf(key);
    if (owner_) {
      for (const e of ends) {
        // element port facing the duct end: duct "out" feeds the element's inlet (SINK); duct "in" is fed by the element's outlet (SOURCE)
        const p = portOn(owner_, "To " + e.seg, e.role === "out" ? ".SINK." : ".SOURCE.", e.sys, "node:" + key + ":" + e.seg, key);
        connect(e.port, p, key + ":" + e.seg);
      }
    } else if (ends.length === 2) {
      const a = ends.find((x) => x.role === "out") || ends[0], b = ends.find((x) => x !== a);
      connect(a.port, b.port, key);
    }
  }
  // P47: direct element-to-element connections (junction → elbow of a vertical piece, elbow → wall terminal)
  for (const l of model.links || []) {
    const oa = ownerOf(l.a), ob = ownerOf(l.b);
    if (!oa || !ob) { stats.skipped.push("link " + l.a + "→" + l.b); continue; }
    const pa = portOn(oa, "To " + l.b, ".SOURCE.", l.sys, "link:" + l.a + ">" + l.b + ":a", l.a);
    const pb = portOn(ob, "To " + l.a, ".SINK.", l.sys, "link:" + l.a + ">" + l.b + ":b", l.b);
    connect(pa, pb, "link:" + l.a + ">" + l.b);
    stats.links = (stats.links || 0) + 1;
  }
  for (const [ref, e] of ownerPorts) nest(ref, e.ports, "node:" + e.key);

  // containment, systems
  for (const st of model.storeys) {
    const m = members[st.id];
    stats.storeys[st.id].elements = m.length;
    if (m.length) add("IFCRELCONTAINEDINSPATIALSTRUCTURE(" + gid("contain:" + st.id) + "," + owner + ",$,$," + list(m) + "," + storeyRef[st.id] + ")");
  }
  for (const k of ["SUP", "ETA"]) {
    if (sysMembers[k].length) add("IFCRELASSIGNSTOGROUP(" + gid("grp:" + k) + "," + owner + ",$,$," + list(sysMembers[k]) + ",$," + sysRef[k] + ")");
    add("IFCRELSERVICESBUILDINGS(" + gid("serv:" + k) + "," + owner + ",$,$," + sysRef[k] + ",(" + building + "))");
  }

  const header = [
    "ISO-10303-21;", "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [CoordinationView]','Jarvis MEP ventilation network'),'2;1');",
    "FILE_NAME(" + S(model.fileName || "jarvis-mep.ifc") + "," + S(model.timestamp || "") + ",(" + S(opts.author || "Jarvis MEP") + "),(''),'Jarvis MEP','Jarvis MEP IFC export','');",
    "FILE_SCHEMA(('IFC4'));", "ENDSEC;", "DATA;",
  ];
  const text = header.join("\n") + "\n" + lines.join("\n") + "\nENDSEC;\nEND-ISO-10303-21;\n";
  stats.entities = n;
  stats.systems.SUP.lengthM = Math.round(stats.systems.SUP.lengthM * 1000) / 1000;
  stats.systems.ETA.lengthM = Math.round(stats.systems.ETA.lengthM * 1000) / 1000;
  return { text, stats };
}
