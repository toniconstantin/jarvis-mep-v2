// Fan duty point and specific fan power (SFP) for one AHU. Pure ES module, no globals.
// Rough but transparent: every Pa has a label, a default and (where sensible) an override.
// Basis: DIN EN 16798-3 SFP categories, GEG/GModG \u00A7 65 (limit SFP 4, flow-weighted mean of all fans).

export const SFP_BOUNDS = [500, 750, 1250, 2000, 3000, 4500]; // upper bounds of SFP 1..6, SFP 7 above
export function sfpClass(sfp) {
  if (!(sfp >= 0)) return null;
  for (let i = 0; i < SFP_BOUNDS.length; i++) if (sfp < SFP_BOUNDS[i]) return i + 1;
  return 7;
}

export const DEFAULTS = {
  faceVRef: 2.25, // m/s, reference of the catalogue-style Δp values below
  faceVExp: 1.8,
  etaSystem: { "EC fan wall": 0.6, "radial plug fan": 0.6, "belt-driven": 0.5 }, // motor + drive + fan, total
  etaFallback: 0.6,
  ext: { sup: { terminal: 30, openings: 30 }, eta: { terminal: 25, openings: 30 }, reservePct: 10 },
  casing: 50,
  limits: { sfp4: 2000, hepa: 1000, gas: 300, hrH2: 300 },
  gasFilterPa: 150,
  hepaPa: 400,
};

// mean of clean and final Δp at design flow, typical manufacturer data (Pa)
const FILTER_PA = { "ePM10 60 %": 100, "ePM2.5 65 %": 130, "ePM1 50 %": 150, "ePM1 80 %": 200 };
const HR_PA = { rotor: 110, plate: 160, sorption: 130, kvs: 140, heatpipe: 130, none: 0 };

/** EN 13053 dry heat-recovery class from temperature efficiency. */
export function hrClass(eta) {
  const t = [[0.75, "H1"], [0.71, "H2"], [0.67, "H3"], [0.63, "H4"], [0.59, "H5"]];
  for (const [m, c] of t) if (eta >= m) return c;
  return "H6";
}

/** Default Δp (Pa) of one AHU section at reference face velocity; null = not a pressure-loss component. */
export function defaultSectionDp(s, hr) {
  switch (s.t) {
    case "damper": case "damperE": return 20;
    case "filter1": case "filter2": case "filterE": {
      const cls = s.cls || (s.t === "filter1" ? "ePM1 50 %" : s.t === "filter2" ? "ePM1 80 %" : "ePM10 60 %"); // app defaults
      return FILTER_PA[cls] != null ? FILTER_PA[cls] : 150;
    }
    case "hr": return HR_PA[hr] != null ? HR_PA[hr] : 120;
    case "heater": return s.medium === "electric" ? 25 : s.medium === "steam" ? 30 : 12 * (s.rows || 4);
    case "reheater": return s.medium === "electric" ? 20 : s.medium === "steam" ? 25 : 12 * (s.rows || 2);
    case "cooler": return 15 * (s.rows || 6) + 30; // coil + droplet eliminator
    case "humid": return (s.kind || "steam") === "water" ? 80 : 20;
    case "silencer": case "silencerE": return Math.round(25 + Math.max(0, (s.baffle || 200) - 100) * 0.15);
    default: return null; // fan, fanE: the fan itself
  }
}

const num = (x, d) => (x == null || x === "" || !isFinite(+x) ? d : +x);

function fanTypeOf(sections, t) {
  const f = (sections || []).find((s) => s.t === t);
  return (f && f.fan) || "EC fan wall";
}

/**
 * path: "sup" | "eta"
 * in: { Q (m3/h), crit ({dp,...}|null), sections, labels(id->text), faceV, hr, cfg (ahu.fan||{}) , gas, hepa }
 */
function calcPath(path, inp) {
  const cfg = inp.cfg || {};
  const Q = num(inp.Q, 0);
  const scale = Math.pow(Math.max(0.5, num(inp.faceV, DEFAULTS.faceVRef)) / DEFAULTS.faceVRef, DEFAULTS.faceVExp);
  const over = cfg.dp || {};
  const int = [];
  const add = (key, label, def, scaled) => {
    const d = +(def * (scaled ? scale : 1)).toFixed(0);
    const o = over[key];
    const has = o != null && o !== "" && isFinite(+o);
    int.push({ key, label, def: d, pa: has ? +o : d, overridden: has });
  };
  for (const s of inp.sections || []) {
    const d = defaultSectionDp(s, inp.hr);
    if (d == null || d === 0) continue;
    add(path + ":" + s.id, (inp.labels && inp.labels[s.id]) || s.t, d, true);
  }
  if (path === "sup" && inp.gas) add("sup:gas", "Gas filter (activated carbon)", DEFAULTS.gasFilterPa, true);
  if (path === "sup" && inp.hepa) add("sup:hepa", "HEPA filter", DEFAULTS.hepaPa, true);
  add(path + ":casing", "Casing, transitions, fan inlet", DEFAULTS.casing, false);
  const intTotal = int.reduce((a, l) => a + l.pa, 0);

  const eo = (cfg.ext && cfg.ext[path]) || {};
  const ed = DEFAULTS.ext[path];
  const critDp = inp.crit && inp.crit.dp > 0 ? inp.crit.dp : 0;
  const ext = [
    { key: "network", label: "Duct network, critical path (solver)", pa: +critDp.toFixed(1), computed: true, note: inp.crit ? (inp.crit.storey || "") : "no routed network yet" },
    { key: "terminal", label: path === "sup" ? "Supply terminal (diffuser)" : "Extract terminal (valve/grille)", def: ed.terminal, pa: num(eo.terminal, ed.terminal), overridden: eo.terminal != null && eo.terminal !== "" },
    { key: "openings", label: path === "sup" ? "Outdoor-air intake (louvre, duct)" : "Exhaust outlet (hood, duct)", def: ed.openings, pa: num(eo.openings, ed.openings), overridden: eo.openings != null && eo.openings !== "" },
  ];
  const sub = ext.reduce((a, l) => a + l.pa, 0);
  const reservePct = num(cfg.ext && cfg.ext.reservePct, DEFAULTS.ext.reservePct);
  const reservePa = +(sub * reservePct / 100).toFixed(1);
  ext.push({ key: "reserve", label: "Reserve " + reservePct + " % on external", pa: reservePa, computed: true });
  const extTotal = sub + reservePa;

  const dpTotal = extTotal + intTotal;
  const fanT = fanTypeOf(inp.sections, path === "sup" ? "fan" : "fanE");
  const etaDef = DEFAULTS.etaSystem[fanT] != null ? DEFAULTS.etaSystem[fanT] : DEFAULTS.etaFallback;
  const eta = Math.min(0.95, Math.max(0.2, num(cfg.eta && cfg.eta[path], etaDef)));
  const V = Q / 3600; // m3/s
  const P = V > 0 ? (V * dpTotal) / eta : 0; // W
  const sfp = V > 0 ? P / V : dpTotal / eta; // = dp/eta
  return { path, Q, V, ext, extTotal, int, intTotal, dpTotal, eta, etaDefault: etaDef, fanType: fanT, P, sfp, sfpClass: sfpClass(sfp), hasFlow: V > 0 };
}

/**
 * Whole AHU. inp: { type, faceV, hr, hrEta, sup:{Q,crit,sections,labels}, eta:{...}, cfg, limits? }
 */
export function computeAhuFan(inp) {
  const cfg = inp.cfg || {};
  const type = inp.type || "SUP+ETA";
  const hrT = inp.hr || "none";
  const hrEta = hrT === "none" ? 0 : num(inp.hrEta, 0);
  const base = { faceV: inp.faceV, hr: hrT, cfg, gas: !!cfg.gas, hepa: !!cfg.hepa };
  const sup = type !== "ETA" && inp.sup ? calcPath("sup", { ...base, ...inp.sup }) : null;
  const eta = type !== "SUP" && inp.eta ? calcPath("eta", { ...base, ...inp.eta }) : null;
  const fans = [sup, eta].filter((f) => f && f.hasFlow);
  const P = fans.reduce((a, f) => a + f.P, 0);
  const V = fans.reduce((a, f) => a + f.V, 0);
  const sfp = V > 0 ? P / V : null; // flow-weighted mean (GEG \u00A7 65 Nr. 2)
  const L = { ...DEFAULTS.limits, ...(inp.limits || {}) };
  const cls = hrT === "none" ? null : hrClass(hrEta);
  const allow = { hepa: cfg.hepa ? L.hepa : 0, gas: cfg.gas ? L.gas : 0, hr: cls === "H1" || cls === "H2" ? L.hrH2 : 0 };
  const limit = L.sfp4 + allow.hepa + allow.gas + allow.hr;
  return {
    sup, eta, P, V, sfp, sfpClass: sfp == null ? null : sfpClass(sfp),
    hr: { type: hrT, eta: hrEta, cls },
    limit, allow, base: L.sfp4,
    pass: sfp == null ? null : sfp <= limit,
    perFanPass: fans.map((f) => ({ path: f.path, sfp: f.sfp, pass: f.sfp <= limit })),
    scope: type === "SUP+ETA" && sup && sup.Q >= 4000, // GEG \u00A7 65: supply+extract, >= 4000 m3/h
  };
}
