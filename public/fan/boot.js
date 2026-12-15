// Fan duty point / SFP: glue between fanCore.js and the app (AHU editor section, findings, Jarvis tool).
import { computeAhuFan, DEFAULTS } from "./fanCore.js?v=1";

const G = window;
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"));
const f0 = (x) => (x == null || !isFinite(x) ? "\u2013" : Math.round(x).toLocaleString("en-US").replace(/,/g, "\u2009"));
const f1 = (x) => (x == null || !isFinite(x) ? "\u2013" : (Math.round(x * 10) / 10).toFixed(1));
const f2 = (x) => (x == null || !isFinite(x) ? "\u2013" : (Math.round(x * 100) / 100).toFixed(2));
let openBreak = false;

function proj() { try { return z(); } catch (e) { return null; } }

/** Critical path and connected-terminal flow per system for one AHU (same walk as sysCritPa, filtered by AHU). */
function networkFor(ahu) {
  const out = { SUP: { Q: 0, QAhu: 0, crit: null }, ETA: { Q: 0, QAhu: 0, crit: null } };
  if (typeof Us === "undefined" || !Us) return out;
  for (const st in Us) {
    const calc = Us[st];
    if (!calc || !calc.systems) continue;
    for (const sy of calc.systems) {
      if (!sy || !out[sy.sys]) continue;
      let riser = null, a = null, viaRiser = false;
      try {
        const bag = ce.storeys && ce.storeys[st];
        const node = bag && bag.nodes && bag.nodes[sy.source];
        if (node && node.kind === "riser") { riser = ce.risers[node.riserId]; viaRiser = true; }
        else if (node && node.ahuId) a = (proj().ahus || []).find((x) => x.id === node.ahuId);
        if (riser && riser.ahuId) a = (proj().ahus || []).find((x) => x.id === riser.ahuId);
        if (!riser && a) for (const rid in ce.risers || {}) { const rr = ce.risers[rid]; if (rr && rr.ahuId === a.id && (!sy.sys || !rr.sys || rr.sys === sy.sys)) { riser = rr; break; } }
      } catch (e) { /* ignore */ }
      if (!a || a.id !== ahu.id) continue;
      const o = out[sy.sys];
      if (viaRiser) o.Q += +sy.Q || 0; else o.QAhu += +sy.Q || 0;
      if (!sy.crit) continue;
      let up = 0;
      try {
        const includes = (() => { try { return pathIncludesMain(st, sy.source); } catch (e) { return false; } })();
        const main = includes ? 0 : (rsTrunkMainPa(a, sy.sys, riser) || 0);
        const rise = riser ? (rsRiserDp(riser, a.storey, st) || 0) : 0;
        up = main + rise;
      } catch (e) { /* ignore */ }
      const dp = (+sy.crit.dp || 0) + up;
      if (!o.crit || dp > o.crit.dp) o.crit = { dp, storey: st, name: sy.name, dpStorey: +sy.crit.dp || 0, up, L: sy.crit.L || 0 };
    }
  }
  return out;
}

function hrOf(ahu) {
  let type = "none", eta = 0;
  try { type = uc(ahu); } catch (e) { /* ignore */ }
  try { eta = YM(ahu).pl.hrEta; } catch (e) { /* ignore */ }
  if (!(eta > 0) && type !== "none") { try { eta = (vd.find((x) => x.id === type) || {}).eta || 0; } catch (e) { /* ignore */ } }
  if (ahu.hrEta != null) eta = +ahu.hrEta;
  return { type, eta };
}

function ruleLimits() {
  const L = {};
  try {
    const p = proj();
    [["sfp4_limit", "sfp4"], ["allowance_hepa", "hepa"], ["allowance_gas", "gas"], ["allowance_hr_h2", "hrH2"]].forEach(([k, n]) => {
      const v = na(p, "SFP-002", k);
      if (typeof v === "number" && isFinite(v)) L[n] = v;
    });
  } catch (e) { /* defaults */ }
  return L;
}

export function dutyFor(ahu) {
  const net = networkFor(ahu);
  let qs = null;
  try { qs = An && An.t && An.t[ahu.id]; } catch (e) { /* ignore */ }
  const hr = hrOf(ahu);
  const sections = (list) => list.map((s) => ({ ...s, kind: s.kind || (s.t === "humid" ? ahu.humid : undefined) }));
  const lab = (list) => Object.fromEntries(list.map((s) => [s.id, rh(ahu, s).replace(/^Heat recovery \u2013 /, "Heat recovery ")]));
  const sup = sections(Qo(ahu)), eta = sections(Sh(ahu));
  const fromNet = { sup: net.SUP.Q > 0 || net.SUP.QAhu > 0, eta: net.ETA.Q > 0 || net.ETA.QAhu > 0 };
  const qSup = net.SUP.Q > 0 ? net.SUP.Q : net.SUP.QAhu > 0 ? net.SUP.QAhu : (qs && qs.qSup) || 0;
  const qEta = net.ETA.Q > 0 ? net.ETA.Q : net.ETA.QAhu > 0 ? net.ETA.QAhu : (qs && qs.qEta) || 0;
  const r = computeAhuFan({
    type: ahu.type, faceV: ahu.faceV || 2.25, hr: hr.type, hrEta: hr.eta, cfg: ahu.fan || {}, limits: ruleLimits(),
    sup: { Q: qSup, crit: net.SUP.crit, sections: sup, labels: lab(sup) },
    eta: { Q: qEta, crit: net.ETA.crit, sections: eta, labels: lab(eta) },
  });
  r.ahuId = ahu.id; r.name = ahu.name || ahu.id; r.storey = ahu.storey;
  r.networkBased = (r.sup ? !!net.SUP.crit : true) && (r.eta ? !!net.ETA.crit : true);
  r.flowSource = { sup: fromNet.sup ? "network" : "requirements", eta: fromNet.eta ? "network" : "requirements" };
  return r;
}

/* ---------------- AHU editor section ---------------- */
function linesTable(f) {
  if (!f) return "";
  const nm = f.path === "sup" ? "Supply fan (ZUL)" : "Extract fan (ABL)";
  const row = (l, kind) => {
    const edit = !l.computed;
    const attr = kind === "ext" ? 'data-fext="' + f.path + "." + l.key + '"' : 'data-fdp="' + esc(l.key) + '"';
    return "<tr><td>" + esc(l.label) + (l.note ? ' <small class="muted">' + esc(l.note) + "</small>" : "") + "</td><td>" +
      (edit ? '<input ' + attr + ' type="number" step="5" value="' + (l.overridden ? l.pa : "") + '" placeholder="' + f0(l.def) + '" class="' + (l.overridden ? "ov" : "") + '">' : f1(l.pa)) + "</td></tr>";
  };
  return '<div class="fdh">' + nm + '</div><table class="aetab fdt"><tr><th>external Pa</th><th></th></tr>' + f.ext.map((l) => row(l, "ext")).join("") +
    '<tr class="fds"><td>external total</td><td>' + f1(f.extTotal) + '</td></tr><tr><th>AHU internal Pa</th><th></th></tr>' + f.int.map((l) => row(l, "int")).join("") +
    '<tr class="fds"><td>internal total</td><td>' + f1(f.intTotal) + "</td></tr></table>";
}

function sectionHtml(ahu) {
  const d = dutyFor(ahu);
  const cols = [d.sup, d.eta].filter(Boolean);
  const head = cols.map((f) => "<th>" + (f.path === "sup" ? "ZUL" : "ABL") + "</th>").join("") + (cols.length > 1 ? "<th>total</th>" : "");
  const td = (fn, tot) => cols.map((f) => "<td>" + fn(f) + "</td>").join("") + (cols.length > 1 ? "<td>" + (tot == null ? "" : tot) + "</td>" : "");
  const clsTxt = (c) => (c ? "SFP " + c : "\u2013");
  const etaIn = (f) => '<input data-feta="' + f.path + '" type="number" step="0.01" min="0.2" max="0.95" value="' + (f.eta === f.etaDefault ? "" : f2(f.eta)) + '" placeholder="' + f2(f.etaDefault) + '">';
  const pass = d.pass;
  const verdict = d.sfp == null ? '<span class="muted">not calculated yet \u2013 connect and route the network</span>'
    : '<span class="' + (pass ? "fok" : "fbad") + '">' + (pass ? "\u2713 within" : "\u2717 above") + " limit " + f0(d.limit) + " W/(m\u00B3/s)</span>";
  const flowNote = !d.networkBased ? '<div class="aenote">External Δp is incomplete: no routed network for this AHU yet (airflow from the requirements).</div>' : "";
  const allowTxt = ["SFP 4 = " + f0(d.base)].concat(d.allow.hr ? ["+" + f0(d.allow.hr) + " HR " + d.hr.cls] : [], d.allow.gas ? ["+" + f0(d.allow.gas) + " gas filter"] : [], d.allow.hepa ? ["+" + f0(d.allow.hepa) + " HEPA"] : []).join(" ");
  const cfg = ahu.fan || {};
  return '<div class="aesec fanduty" id="fanduty"><b>Fan duty point</b> <small class="muted">Δp ext + int, P = V̇·Δp/η, SFP = P/V̇</small>' +
    '<table class="aetab fdt"><tr><th></th>' + head + "</tr>" +
    "<tr><td>Airflow m³/h</td>" + td((f) => f0(f.Q), "") + "</tr>" +
    "<tr><td>Δp external Pa</td>" + td((f) => f0(f.extTotal)) + "</tr>" +
    "<tr><td>Δp internal Pa</td>" + td((f) => f0(f.intTotal)) + "</tr>" +
    '<tr class="fds"><td>Δp total Pa</td>' + td((f) => f0(f.dpTotal)) + "</tr>" +
    "<tr><td>η system</td>" + td(etaIn) + "</tr>" +
    "<tr><td>Power P kW</td>" + td((f) => f2(f.P / 1000), f2(d.P / 1000)) + "</tr>" +
    '<tr class="fds"><td>SFP W/(m³/s)</td>' + td((f) => f0(f.sfp), f0(d.sfp)) + "</tr>" +
    "<tr><td>SFP class</td>" + td((f) => clsTxt(f.sfpClass), clsTxt(d.sfpClass)) + "</tr></table>" +
    '<div class="aenote">Total = flow-weighted mean of all fans (GEG \u00A7 65 / DIN EN 16798-3) \u00B7 ' + verdict + "<br>Limit: " + esc(allowTxt) + "</div>" + flowNote +
    '<div class="aegrid"><label>HR efficiency %<input data-fhr type="number" step="1" min="0" max="95" value="' + Math.round(d.hr.eta * 100) + '"></label>' +
    '<label>EN 13053 class<input disabled value="' + (d.hr.cls || "no HR") + '"></label>' +
    '<label class="fchk"><span><input type="checkbox" data-fflag="gas" ' + (cfg.gas ? "checked" : "") + '> Gas filter</span></label>' +
    '<label class="fchk"><span><input type="checkbox" data-fflag="hepa" ' + (cfg.hepa ? "checked" : "") + '> HEPA filter</span></label>' +
    '<label>Reserve on external %<input data-freserve type="number" step="1" min="0" max="50" value="' + (cfg.ext && cfg.ext.reservePct != null ? cfg.ext.reservePct : "") + '" placeholder="' + DEFAULTS.ext.reservePct + '"></label></div>' +
    '<details id="fanbreak" ' + (openBreak ? "open" : "") + '><summary>Δp breakdown (editable, empty = default)</summary>' + cols.map(linesTable).join("") +
    '<div class="crow"><button class="mini" data-freset>Reset fan settings</button></div><div class="aenote">Internal Δp: mean of clean and final filter, scaled with face velocity (v/2.25)^1.8. Defaults are typical German manufacturer values, not a product selection.</div></details></div>';
}

function mutate(fn) {
  try { ci((a) => { fn(a); if (a.fan && !Object.keys(a.fan).length) delete a.fan; }); } catch (e) { console.warn(e); }
}
function setPath(o, keys, v) {
  let c = o;
  for (let i = 0; i < keys.length - 1; i++) c = c[keys[i]] || (c[keys[i]] = {});
  const k = keys[keys.length - 1];
  if (v == null) delete c[k]; else c[k] = v;
}
function prune(o) {
  for (const k of Object.keys(o)) { if (o[k] && typeof o[k] === "object") { prune(o[k]); if (!Object.keys(o[k]).length) delete o[k]; } }
}
const val = (el) => (el.value === "" ? null : +el.value);

function bind(root) {
  const q = (s) => root.querySelectorAll(s);
  const edit = (el, keys, v) => el.addEventListener("change", () => mutate((a) => { a.fan = a.fan || {}; setPath(a.fan, keys, v(el)); prune(a.fan); }));
  q("[data-fdp]").forEach((el) => edit(el, ["dp", el.dataset.fdp], val));
  q("[data-fext]").forEach((el) => { const [p, k] = el.dataset.fext.split("."); edit(el, ["ext", p, k], val); });
  q("[data-feta]").forEach((el) => edit(el, ["eta", el.dataset.feta], val));
  q("[data-freserve]").forEach((el) => edit(el, ["ext", "reservePct"], val));
  q("[data-fflag]").forEach((el) => edit(el, [el.dataset.fflag], (e) => (e.checked ? true : null)));
  q("[data-fhr]").forEach((el) => el.addEventListener("change", () => mutate((a) => { if (el.value === "") delete a.hrEta; else a.hrEta = Math.min(0.95, Math.max(0, +el.value / 100)); })));
  q("[data-freset]").forEach((el) => el.addEventListener("click", () => mutate((a) => { delete a.fan; })));
  const det = root.querySelector("#fanbreak");
  if (det) det.addEventListener("toggle", () => { openBreak = det.open; });
}

function inject() {
  const t = document.getElementById("ahued");
  if (!t || t.style.display === "none") return;
  let ahu = null;
  try { ahu = proj().ahus.find((a) => a.id === pi); } catch (e) { /* ignore */ }
  if (!ahu) return;
  const prev = t.querySelector("#fanduty"); if (prev) prev.remove();
  const col = t.querySelector(".aecol"); if (!col) return;
  const unit = col.querySelector(".aesec");
  const wrap = document.createElement("div");
  try { wrap.innerHTML = sectionHtml(ahu); } catch (e) { console.warn("fan duty", e); return; }
  const sec = wrap.firstElementChild;
  if (unit) unit.after(sec); else col.prepend(sec);
  bind(sec);
  const d = dutyFor(ahu), h = t.querySelector(".aeh"), x = t.querySelector("#ae-x");
  const old = h && h.querySelector(".fanbadge"); if (old) old.remove();
  if (h && x && d.sfp != null) {
    const b = document.createElement("span");
    b.className = "aebadge fanbadge " + (d.pass ? "ok" : "");
    b.title = "Flow-weighted SFP \u2013 click for the fan duty point";
    b.textContent = "SFP " + d.sfpClass + " \u00B7 " + f0(d.sfp);
    b.style.cursor = "pointer";
    b.onclick = () => { const s = t.querySelector("#fanduty"); if (s) s.scrollIntoView({ block: "start" }); };
    x.before(b);
  }
}

/* ---------------- findings ---------------- */
function findings() {
  const out = [];
  const p = proj();
  if (!p || !p.ahus) return out;
  let off1 = false, off2 = false;
  try { off1 = $x(p.rules || {}, "SFP-001"); off2 = $x(p.rules || {}, "SFP-002") || (HS(p.rules || {}, "SFP-002") || []).some((n) => VS(n) === "approved"); } catch (e) { /* ignore */ }
  for (const ahu of p.ahus) {
    if (!ahu || ahu.status === "ignored") continue;
    let d; try { d = dutyFor(ahu); } catch (e) { continue; }
    const items = [{ text: d.name + " \u2013 AHU editor", x: ahu.x, y: ahu.y, st: ahu.storey, open: ahu.id }];
    if (d.scope && !off1) out.push({ lvl: "info", rule: "SFP-001", step: "ahu", st: ahu.storey, msg: "SFP-001 \u00B7 " + d.name + " is in scope of GModG \u00A7\u00A7 65\u201368 (supply + extract, " + f0(d.sup.Q) + " m\u00B3/h \u2265 4 000): SFP limit, flow control, humidity control and heat recovery proofs required.", items });
    if (d.sfp == null || !d.networkBased || off2) continue;
    const per = [d.sup, d.eta].filter(Boolean).map((f) => (f.path === "sup" ? "ZUL " : "ABL ") + f0(f.sfp) + " (SFP " + f.sfpClass + ", " + f0(f.dpTotal) + " Pa, " + f2(f.P / 1000) + " kW)").join(" \u00B7 ");
    out.push({
      lvl: d.pass ? "ok" : "bad", rule: "SFP-002", step: "ahu", st: ahu.storey, items,
      msg: "SFP-002 \u00B7 " + d.name + ": flow-weighted SFP " + f0(d.sfp) + " W/(m\u00B3/s) = SFP " + d.sfpClass + (d.pass ? " \u2264 " : " > ") + "limit " + f0(d.limit) + " (SFP 4 + allowances). " + per + ".",
    });
  }
  return out;
}

/* ---------------- Jarvis tool + checklist ---------------- */
export function report() {
  const p = proj(); const r = (x) => Math.round(x * 10) / 10;
  const ahus = ((p && p.ahus) || []).filter((a) => a.status !== "ignored").map((a) => {
    const d = dutyFor(a);
    const fan = (f) => f && { airflowM3h: Math.round(f.Q), dpExternalPa: r(f.extTotal), dpInternalPa: r(f.intTotal), dpTotalPa: r(f.dpTotal), etaSystem: f.eta, powerKw: Math.round(f.P) / 1000, sfpWPerM3s: Math.round(f.sfp), sfpClass: f.sfpClass,
      externalBreakdownPa: Object.fromEntries(f.ext.map((l) => [l.label, r(l.pa)])), internalBreakdownPa: Object.fromEntries(f.int.map((l) => [l.label, r(l.pa)])) };
    return { id: a.id, name: a.name, storey: a.storey, supply: fan(d.sup), extract: fan(d.eta),
      combined: d.sfp == null ? null : { powerKw: Math.round(d.P) / 1000, sfpWPerM3s: Math.round(d.sfp), sfpClass: d.sfpClass, limitWPerM3s: d.limit, pass: d.pass, rule: "SFP-002 (GEG \u00A7 65, flow-weighted mean)" },
      heatRecovery: { type: d.hr.type, efficiency: d.hr.eta, class: d.hr.cls }, gModGScope: d.scope, externalComplete: d.networkBased };
  });
  return { ahus, note: "External Δp = critical path from the network solver (AHU → worst terminal incl. riser, inline chain) + terminal + openings + reserve; internal Δp from editable AHU component defaults. P = V̇·Δp/η. SFP classes per DIN EN 16798-3.",
    summary: ahus.length ? ahus.map((a) => a.name + ": " + (a.combined ? "SFP " + a.combined.sfpClass + " (" + a.combined.sfpWPerM3s + " W/(m\u00B3/s), " + (a.combined.pass ? "within" : "above") + " limit)" : "not calculated")).join("; ") : "No AHU" };
}
function proofState() {
  const p = proj(); const a = p && (p.ahus || []).filter((x) => x.status !== "ignored");
  if (!a || !a.length) return { ok: false, text: "no AHU" };
  const ds = a.map(dutyFor).filter((d) => d.sfp != null && d.networkBased);
  if (!ds.length) return { ok: false, text: "not calculated yet \u2013 route the network" };
  const bad = ds.filter((d) => !d.pass).length;
  return { ok: bad === 0, text: ds.map((d) => d.name + " SFP " + d.sfpClass + " (" + f0(d.sfp) + ")").join(", ") + (bad ? " \u2013 above limit" : "") };
}
G.JarvisFan = { dutyFor, report, computeAhuFan, proofOk: () => proofState().ok, proofText: () => proofState().text };

/* ---------------- install ---------------- */
const css = document.createElement("style");
css.textContent = "#fanduty .fdt{margin-top:4px}#fanduty .fdt td:not(:first-child),#fanduty .fdt th:not(:first-child){text-align:right}#fanduty .fdt input{width:62px;text-align:right}#fanduty .fdt input.ov{background:#fff7d6;border-color:#e0b93a}#fanduty tr.fds td{font-weight:700;border-top:1px solid #e3e8ef}#fanduty .fok{color:#16794a;font-weight:700}#fanduty .fbad{color:#c8312f;font-weight:700}#fanduty .fdh{font-weight:700;margin-top:6px;font-size:11.5px}#fanduty summary{cursor:pointer;font-size:11.5px;margin-top:6px}#fanduty .fchk span{display:flex;align-items:center;gap:4px;margin-top:12px}";
document.head.appendChild(css);

let tries = 0;
const iv = setInterval(() => {
  if (typeof xI === "function" && typeof Wa === "function" && typeof z === "function" && typeof ci === "function" && typeof An !== "undefined") {
    clearInterval(iv);
    if (!xI._fan) { const ox = xI; G.xI = function () { let l = []; try { l = (ox() || []).slice(); } catch (e) { /* ignore */ } try { findings().forEach((f) => l.push(f)); } catch (e) { console.warn("fan findings", e); } return l; }; G.xI._fan = 1; }
    if (!Wa._fan) { const ow = Wa; G.Wa = function () { const r = ow.apply(this, arguments); try { inject(); } catch (e) { console.warn("fan section", e); } return r; }; G.Wa._fan = 1; }
    if (!Be._fan) { const ob = Be; G.Be = function () { const r = ob.apply(this, arguments); try { const t = document.getElementById("ahued"); if (t && t.style.display !== "none" && !t.contains(document.activeElement)) inject(); } catch (e) { /* ignore */ } return r; }; G.Be._fan = 1; }
    try { Be(); } catch (e) { /* ignore */ }
  } else if (++tries > 200) clearInterval(iv);
}, 100);
