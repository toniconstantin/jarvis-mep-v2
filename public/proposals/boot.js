/* P42 — Jarvis proposals: one object, one list, one Accept / Reject (roadmap 2.4, I43).
   Glue between the app's existing preview paths and the pure store in core.js:
   - Jarvis tool previews, walkthrough / "Suggest" step previews and variant picks (the live preview "fe")
   - routing ghosts: Route rooms / Route storey / Fix / Reroute (rtState) and Propose risers (prState)
   Every one of them is registered as a Proposal { id, kind, summary, ops, baseHash, status }.
   Accept = the app's own accept path (one Ctrl+Z step). Reject asks for an optional note (Corrections log).
   "Later" parks a live Jarvis preview as ops on its base; a parked or ghost proposal whose base changed
   turns stale: Accept is blocked, Recompute re-runs it on the current model. */
import { ProposalStore, createProposal, diffOps, scopeOf, scopeHash, summarizeOps, hashState, planFromOps, partialOps, confidenceOf, declineInPlan, exportProposals, importProposals, maxSeq } from "./core.js?v=5";
import { pinnedInRunFrom } from "../pins/core.js?v=1";

const store = new ProposalStore();
const byObj = new WeakMap();           // preview object (fe / rtState / prState) -> proposal id
let seq = 0;
const nextId = () => "P" + String(++seq).padStart(3, "0");
const VOLATILE = /^(constraints\/(origins|corrections|decisions|stale|derived)|nextId)(\/|$)/;

const g = name => { try { return (0, eval)(name); } catch (e) { return undefined; } };
const has = name => typeof g(name) === "function";
const toast = t => { try { me(t); } catch (e) {} };
const model = () => g("ce");

function cleanOps(ops) { return ops.filter(o => !VOLATILE.test(o.path.join("/"))); }
function scopeFor(ops, extra) { return scopeOf(cleanOps(ops), extra).filter(s => !VOLATILE.test(s)); }
function hashNow(p) { return scopeHash(model(), p.scope); }

// ---- classification ------------------------------------------------------------------------------
const SIZING = /^(set_duct_props|size_ahu|set_settings)$/;
const DESIGN = /^(place_terminals|create_ahu|create_shaft|create_riser|create_main_line|route_branches|set_room_values|set_room_flow|confirm_step|set_scope)$/;
function feKind(f) {
  if (f.kind === "variant") return "variant";
  if (f.kind === "proposal" || f.wt) return "auto-design";
  const names = (f.calls || []).map(c => c && c.name);
  if (names.some(n => SIZING.test(n))) return "sizing";
  if (names.some(n => /route/.test(n))) return "routing";
  if (names.some(n => DESIGN.test(n))) return "auto-design";
  return "tool";
}
function callText(c) {
  const a = c.args || {}, bits = [];
  for (const k in a) { const v = a[k]; if (v == null || typeof v === "object") continue; bits.push(k.replace(/Mm$/, "") + " " + v + (/Mm$/.test(k) ? " mm" : "")); }
  const n = c.name.replace(/_/g, " ");
  return (n.charAt(0).toUpperCase() + n.slice(1)) + (bits.length ? " (" + bits.slice(0, 4).join(", ") + ")" : "");
}
function selText() {
  try { const v = g("ve"); return v && v.type === "seg" ? " · duct " + v.id + " on " + g("G") : ""; } catch (e) { return ""; }
}
function feSummary(f) {
  const d = Array.isArray(f.diff) ? f.diff.filter(x => x && x !== "no model change") : [];
  const head = f.instr || (f.kind === "variant" ? "Variant " + ((f.vi || 0) + 1) : f.kind === "proposal" ? "Step proposal" + (f.stepKey ? " · " + f.stepKey : "") : f.wt ? "Walkthrough step " + f.wt : "");
  const calls = (f.calls || []).slice(0, 3).map(callText).join(", ");
  return [head || calls || "Jarvis change", d.slice(0, 2).join(" · ")].filter(Boolean).join(" — ").slice(0, 220);
}
function rtSummary(r) {
  const st = g("G");
  if (r.kind === "storey") {
    const jobs = (r.jobs || []).filter(j => j.variants && j.variants.length);
    const m = jobs.reduce((a, j) => { const v = j.variants[j.i || 0]; const x = (v && v.metrics) || {}; a.len += +x.lengthM || 0; a.n++; return a; }, { len: 0, n: 0 });
    return "Route storey " + st + " · " + m.n + " zone run(s) · " + Math.round(m.len) + " m duct";
  }
  const v = r.variants && r.variants[r.i || 0], m = (v && v.metrics) || {};
  const what = r.kind === "fix" ? "Fix duct " + (r.segId || "") : r.kind === "reroute" ? "Reroute run" : "Route rooms (" + ((r.targets || []).length) + ")";
  return what + " · " + (v && v.label ? v.label + " · " : "") + (m.lengthM != null ? m.lengthM + " m" : "") + (m.bends != null ? ", " + m.bends + " bends" : "");
}
function prSummary(p) { const v = p.variants && p.variants[p.i || 0]; return "Propose riser " + (p.sys || "") + (v ? " · " + (v.label || "") + " · " + v.runM + " m" : ""); }

// ---- registration of live previews ---------------------------------------------------------------
let liveFe = null, liveRt = null, livePr = null;
let busy = 0;                    // our own accept/reject/park is running: wrappers do not settle twice
function addLive(obj, fields) {
  const p = store.add(createProposal(Object.assign({ id: nextId() }, fields)));
  p.meta.live = true;
  byObj.set(obj, p.id);
  return p;
}
function syncFe() {
  const f = g("fe");
  if (liveFe && liveFe !== f) {
    const id = byObj.get(liveFe);
    const p = id && store.get(id);
    if (p && p.meta.live && (p.status === "pending" || p.status === "stale")) {
      const same = (() => { try { return mn() === liveFe.before; } catch (e) { return false; } })();
      store.settle(id, same ? "rejected" : "accepted", same ? (liveFe._why || "closed without accepting") : null);
    }
    liveFe = null;
  }
  if (f && !byObj.has(f)) {
    const p0 = addLive(f, { kind: feKind(f), summary: feSummary(f) + selText(), source: (f.calls || []).length ? "jarvis" : "engineer", meta: { type: "fe", feKind: f.kind, calls: (f.calls || []).slice() } });
    p0.meta.sel = selText();
  }
  if (f) {
    liveFe = f;
    const p = store.get(byObj.get(f));
    if (p && p.meta.live) { p.summary = feSummary(f) + (p.meta.sel || ""); p.kind = feKind(f); p.meta.calls = (f.calls || []).slice(); }
  }
}
function syncGhost(name, cur, prevRef, summarize, kindTag) {
  const r = cur;
  let prev = prevRef;
  if (prev && prev !== r) {
    const id = byObj.get(prev), p = id && store.get(id);
    if (p && p.meta.live && (p.status === "pending" || p.status === "stale")) {
      const changed = hashNow(p) !== p.meta.liveHash;
      const dialogDone = p.meta.dialogAccepted && p.meta.dialogAccepted.length && p.status === "pending";
      store.settle(id, dialogDone ? "accepted" : p.status === "stale" ? "stale" : changed ? "accepted" : "rejected", dialogDone && !changed ? "the remaining runs were not accepted" : changed ? null : "closed without accepting");
      if (dialogDone) { if (!changed) finishDialogPartial(p, "not accepted"); p.meta.live = false; }
      if (p.status === "stale") p.meta.live = false;
    }
    prev = null;
  }
  if (r && !byObj.has(r)) {
    const st = g("G");
    const scope = ["storeys/" + st];
    const meta = { type: kindTag, rtKind: r.kind || (kindTag === "pr" ? "riser" : "rooms"), storey: st, sys: r.sys || null };
    if (kindTag === "rt" && r.kind === "storey") meta.recompute = { fn: "rsStart", args: { storey: st, airType: r.sys || undefined } };
    else if (kindTag === "rt" && !r.kind) { try { const pick = g("rtPick"); if (pick) meta.pick = pick; } catch (e) {} }
    else if (kindTag === "pr") meta.recompute = { fn: "prStart", args: { sys: r.sys, ahuId: r.ahuId } };
    const p = addLive(r, { kind: "routing", summary: summarize(r), source: r.fromChat ? "jarvis" : "engineer", scope, meta });
    p.baseHash = hashNow(p); p.meta.liveHash = p.baseHash;
  }
  if (r) {
    const p = store.get(byObj.get(r));
    if (p && kindTag === "rt" && r.kind === "storey") trackDialogAccepts(p, r);
    if (p && p.status === "pending") {
      p.summary = summarize(r);
      if (hashNow(p) !== p.baseHash) store.markStale(p.id);
    }
  }
  return r || null;
}
let lastSig = "";
function sync() {
  try { syncFe(); } catch (e) { console.warn("proposals fe", e); }
  try { liveRt = syncGhost("rtState", g("rtState"), liveRt, rtSummary, "rt"); } catch (e) { console.warn("proposals rt", e); }
  try { livePr = syncGhost("prState", g("prState"), livePr, prSummary, "pr"); } catch (e) { console.warn("proposals pr", e); }
  try { store.refreshStale(hashNow); } catch (e) { console.warn("proposals stale", e); }
  try { autoVoid(); } catch (e) { console.warn("void proposal", e); }
  for (const p of store.open()) refreshPlan(p);
  const sig = store.items.map(p => p.id + p.status + p.summary + (p.confidence ? p.confidence.score : "") + (p.plan ? p.plan.changes.length + "/" + p.plan.refused.length : "")).join("|");
  if (sig !== lastSig) { lastSig = sig; render(); }
}


// ---- P49: plan (changes / kept / refused), confidence, partial accept, persistence ----------------
const SYSL = { SUP: "ZUL", ETA: "ABL", ODA: "AUL", EHA: "FOL" };
function getP(o, path) { for (const k of path) { if (o == null || typeof o !== "object") return undefined; o = o[k]; } return o; }
function setP(o, path, v) {
  let c = o;
  for (let i = 0; i < path.length - 1; i++) { if (c[path[i]] == null || typeof c[path[i]] !== "object") { if (v === undefined) return; c[path[i]] = {}; } c = c[path[i]]; }
  const last = path[path.length - 1];
  if (v === undefined) delete c[last]; else c[last] = v;
}
const PLAN_ROOTS = ["storeys", "risers", "settings", "constraints"];
function modelOps(base, now) {
  const b = {}, a = {};
  for (const k of PLAN_ROOTS) { b[k] = base[k]; a[k] = now[k]; }
  // risers are re-derived on every solve: only a new or removed riser is part of a proposal
  return cleanOps(diffOps(b, a)).filter(o => o.path[0] !== "risers" || o.path.length === 2);
}
function feBase(f) { if (!f._jmBase || f._jmBaseSrc !== f.before) { f._jmBase = JSON.parse(f.before); f._jmBaseSrc = f.before; } return f._jmBase; }
function planFe(f) {
  if (!f || typeof f.before !== "string") return { changes: [], kept: [], refused: [], none: true };
  const base = feBase(f), ops = modelOps(base, JSON.parse(g("mn")()));
  const plan = planFromOps(base, ops, { scope: scopeFor(ops) });
  // P50: what the preview tried to do to a pinned duct was put back by the pin guard → refused, with the reason
  for (const k of f._pinKept || []) plan.refused.push({ key: "pin/" + k.st + "/" + k.id, label: "pinned duct " + k.id + " (" + k.st + ")", by: "jarvis", type: "pinned", reason: "pinned by the engineer – kept as it is (" + k.what.join(", ") + " refused)" });
  return plan;
}
/** Route storey dialog: "Accept" on one zone card writes that run and removes the job from the same
    preview. Record those runs as accepted on the proposal, keep the proposal open for the rest and
    re-base it on the model it just changed, so it does not turn stale because of its own accept. */
function trackDialogAccepts(p, r) {
  if (!p || !p.meta.live || (p.status !== "pending" && p.status !== "stale")) return;
  const keys = (r.jobs || []).map((j, i) => jobKey(j, i));
  const prev = p.meta.jobKeys;
  p.meta.jobKeys = keys;
  if (!prev || keys.length >= prev.length) return;
  if (p.status === "stale" && !(p.meta.dialogAccepted || []).length) return;
  const gone = prev.filter(k => !keys.includes(k));
  if (!gone.length) return;
  const items = ((p.plan && p.plan.changes) || []).filter(c => gone.includes(c.key));
  p.meta.dialogAccepted = (p.meta.dialogAccepted || []).concat(items.length ? items : gone.map(k => ({ key: k, kind: "add", label: k })));
  p.status = "pending";
  p.baseHash = hashNow(p); p.meta.liveHash = p.baseHash;
  p.meta.planSig = null;
  refreshPlan(p, true);
}
/** Plan of a proposal whose runs were accepted one by one in the route dialog: accepted runs first,
    the rest as proposed; runs left over when the preview closed are "not accepted". */
function withDialogAccepted(p, plan) {
  const acc = p.meta.dialogAccepted || [];
  if (!acc.length || !plan) return plan;
  const keys = new Set(acc.map(a => a.key));
  return { changes: acc.map(a => Object.assign({}, a, { detail: (a.detail ? a.detail + " \u00b7 " : "") + "accepted in the route dialog" })).concat((plan.changes || []).filter(c => !keys.has(c.key))),
    kept: plan.kept || [], refused: (plan.refused || []).filter(x => !keys.has(x.key)) };
}
function finishDialogPartial(p, leftReason) {
  const acc = p.meta.dialogAccepted || [];
  if (!acc.length || !p.plan) return;
  const keys = new Set(acc.map(a => a.key));
  const left = (p.plan.changes || []).filter(c => !keys.has(c.key));
  if (left.length) {
    p.plan.changes = (p.plan.changes || []).filter(c => keys.has(c.key));
    p.plan.refused = (p.plan.refused || []).concat(left.map(c => ({ key: c.key, label: c.label, detail: c.detail, by: "engineer", reason: leftReason || p.note || "not accepted" })));
    p.meta.partial = { accepted: p.plan.changes.length, declined: left.length };
  }
}
function jobName(j, idx) { return (SYSL[j.sys] ? SYSL[j.sys] + " · " : "") + ((j.shaft && j.shaft.name) || (j.zone && j.zone.id) || "zone " + (idx + 1)); }
function jobKey(j, idx) { return "job:" + (j.sys || "") + ":" + ((j.zone && j.zone.id) || (j.shaft && j.shaft.id) || idx); }
function unreachOf(v) {
  const list = (v && v.result && v.result.unreachable) || [];
  let n = 0; try { n = has("rsUnreachCount") ? g("rsUnreachCount")(list) : list.length; } catch (e) { n = list.length; }
  return { n, list: list.filter(x => x && x !== "__fix__").slice(0, 6) };
}
function metricText(m, extra) {
  return [m.lengthM != null ? m.lengthM + " m" : null, m.bends != null ? m.bends + " bends" : null, m.dpPa != null ? Math.round(m.dpPa) + " Pa" : null, extra].filter(Boolean).join(" · ");
}
function planRt(r) {
  const st = g("G"), changes = [], kept = [], refused = [];
  let dpNotes = 0;
  if (r.kind === "storey") {
    (r.jobs || []).forEach((j, idx) => {
      const name = jobName(j, idx), key = jobKey(j, idx), v = j.variants && j.variants[j.i || 0];
      // P51: a zone with pinned ducts is re-routed around / onto them; it is refused only when the router found no
      // valid connection to the pinned run (or the router ran without them)
      const pinAll = j.riser && j.riser.nodeId ? pinnedInRunFrom(((model().storeys || {})[st]) || {}, j.riser.nodeId) : [];
      const fx = v && v.result && v.result.fixed;
      const pinFail = j.pinSkip && j.pinSkip.length ? (j.pinWhy || "no valid connection to the pinned run") : (pinAll.length && v && !j.err ? (!fx ? "the router ran without the pinned run" : (fx.fail && fx.fail.length ? fx.fail[0].why : null)) : null);
      const pn = j.pinSkip && j.pinSkip.length ? j.pinSkip : pinAll;
      if (pinFail) { refused.push({ key, label: name, by: "jarvis", type: "pinned", reason: pn.length + " pinned duct(s) in this zone (" + pn.slice(0, 4).join(", ") + (pn.length > 4 ? ", …" : "") + ") – " + pinFail + "; the zone keeps its run as it is" }); return; }
      if (!v || j.err) {
        let why = j.err || "no route";
        try { if (has("rsFailWhy")) why = g("rsFailWhy")(j, j.err || "no route"); } catch (e) { console.warn("proposal plan: route failure text", e); }
        refused.push({ key, label: name, by: "jarvis", type: "failed", reason: String(why) });
        return;
      }
      const m = v.metrics || {};
      if (m.dpNote) dpNotes++;
      changes.push({ key, kind: "add", label: name + " run on " + st, detail: metricText(m, (j.rooms || []).length ? j.rooms.length + " room(s)" : null) + " · replaces the zone's old run" + (pn.length ? " · keeps " + pn.length + " pinned duct(s) and connects to them" : "") });
      if (pn.length) kept.push({ key: key + "/pins", label: name + ": " + pn.length + " pinned duct(s) stay exactly as they are", detail: pn.slice(0, 6).join(", ") + (pn.length > 6 ? ", …" : "") });
      const u = unreachOf(v);
      if (u.n) refused.push({ key: key + "/unreach", label: name, by: "jarvis", type: "unreachable", count: u.n, reason: u.n + " room(s) not reached" + (u.list.length ? ": " + u.list.join(", ") : "") });
    });
    if (r.unzoned && r.unzoned.length) refused.push({ key: "unzoned", label: "rooms without a zone", by: "jarvis", type: "limit", reason: r.unzoned.length + " room(s) need air but belong to no zone: " + r.unzoned.slice(0, 8).join(", ") });
  } else {
    const v = r.variants && r.variants[r.i || 0], m = (v && v.metrics) || {};
    if (m.dpNote) dpNotes++;
    changes.push({ key: "route", kind: "add", label: rtSummary(r).split(" · ")[0], detail: metricText(m, v && v.label) });
    const u = unreachOf(v);
    if (u.n) refused.push({ key: "route/unreach", label: "rooms", by: "jarvis", type: "unreachable", count: u.n, reason: u.n + " room(s) not reached" + (u.list.length ? ": " + u.list.join(", ") : "") });
  }
  try {
    const S = (model().storeys || {})[st] || {}, nSeg = Object.keys(S.segs || {}).length, others = Object.keys(model().storeys || {}).filter(s => s !== st);
    if (nSeg && r.kind === "storey") kept.push({ key: "storeys/" + st + "/~rest", label: st + ": ducts that are not part of these zone runs stay" });
    else if (nSeg) kept.push({ key: "storeys/" + st + "/~rest", label: st + ": the rest of the network stays" });
    if (others.length) kept.push({ key: "~other", label: "other storeys untouched (" + others.join(", ") + ")" });
  } catch (e) { console.warn("proposal plan: kept list", e); }
  return { plan: { changes, kept, refused }, dpNotes };
}
function planPr(r) {
  const v = r.variants && r.variants[r.i || 0];
  return { changes: [{ key: "riser", kind: "add", label: prSummary(r), detail: v && v.runM != null ? v.runM + " m of riser" : "" }], kept: [{ key: "~net", label: "storey networks unchanged until you route them" }], refused: [] };
}
function liveSig(p, o) {
  if (p.meta.type === "fe") return (o.calls || []).length + "|" + (Array.isArray(o.diff) ? o.diff.join(";") : "");
  if (p.meta.type === "rt") return (o.jobs || [o]).map(j => (j.variants ? j.variants.length : 0) + "," + (j.i || 0) + "," + (j.err || "")).join("|");
  return String(o.i || 0) + ((o.variants || []).length);
}
function refreshPlan(p, force) {
  try {
    const o = liveObj(p);
    if (o) {
      const sig = liveSig(p, o);
      if (!force && p.meta.planSig === sig && p.plan) return;
      p.meta.planSig = sig;
      if (p.meta.type === "fe") { p.plan = planFe(o); if (p.plan.none) { delete p.plan.none; p.meta.noPlan = true; } }
      else if (p.meta.type === "rt") { const x = planRt(o); p.plan = withDialogAccepted(p, x.plan); p.meta.dpNotes = x.dpNotes; }
      else if (p.meta.type === "pr") p.plan = planPr(o);
    } else if (!p.plan && (p.status === "pending" || p.status === "stale")) {
      p.plan = p.meta.planHint ? p.meta.planHint : planFromOps(model(), p.ops || [], { scope: p.scope });
    } else if (p.confidence) return;
    p.confidence = confidenceOf(p);
  } catch (e) { console.warn("proposal plan", e); }
}
/** Engineer's decline list → plan keys that exist (unknown keys are ignored). Accepts keys or 1-based item numbers. */
function normDecline(p, list) {
  const ch = (p.plan && p.plan.changes) || [], out = [];
  for (const d of list || []) {
    const k = typeof d === "number" || /^\d+$/.test(String(d)) ? (ch[+d - 1] || {}).key : String(d && d.key || d);
    if (k && ch.some(c => c.key === k) && !out.includes(k)) out.push(k);
  }
  return out;
}
function revertFe(keys) {
  // decline part of the open preview: put the declined objects back to their state before the preview
  const f = g("fe"), base = feBase(f), r = partialOps(base, modelOps(base, JSON.parse(g("mn")())), keys);
  (0, eval)("si++");
  try {
    const cur = model();
    for (const k of r.declined) { const path = k.split("/"), v = getP(base, path); setP(cur, path, v === undefined ? undefined : JSON.parse(JSON.stringify(v))); }
  } finally { (0, eval)("si--"); }
  try { g("Be")(); } catch (e) { console.warn("proposals redraw", e); }
  try { f.diff = g("tc")(); } catch (e) { console.warn("proposals diff", e); }
  return r.declined;
}
function saveSoon() { try { if (has("__saveSoon")) g("__saveSoon")(); } catch (e) { console.warn("proposals save", e); } }
function exportState() {
  try { sync(); for (const p of store.items) if (p.status === "pending" || p.status === "stale") refreshPlan(p); return exportProposals(store.items); }
  catch (e) { console.warn("proposals export", e); return null; }
}
function importState(data, fileModel) {
  try {
    const items = importProposals(data);
    liveFe = liveRt = livePr = null;
    store.items.length = 0;
    for (const p of items) {
      if (!p.confidence) p.confidence = confidenceOf(p);
      // valid when the project was saved: base hash = the saved model (checked before the app loads it)
      if (p.status === "pending" && p.baseHash) { p.meta.rebasing = true; try { p.meta.fileOk = !!fileModel && scopeHash(fileModel, p.scope) === p.baseHash; } catch (e) { p.meta.fileOk = false; } }
      store.items.push(p);
    }
    seq = Math.max(seq, maxSeq(items));
    lastSig = "";
    // Loading normalises the network a little (zero-length pieces, merged joints). A proposal that was valid
    // in the saved file is re-based on the loaded model when everything it edits is still there; else stale.
    setTimeout(() => {
      try {
        const m = model();
        for (const p of store.items) {
          if (p.status !== "pending" || !p.meta.restored) continue;
          const there = (p.ops || []).every(o => o.path[0] !== "storeys" || o.path.length < 5 || getP(m, o.path.slice(0, 4)) !== undefined);
          delete p.meta.rebasing;
          if (p.meta.fileOk && there) p.baseHash = hashNow(p); else store.markStale(p.id);
          delete p.meta.fileOk;
        }
      } catch (e) { console.warn("proposals rebase", e); }
      lastSig = ""; sync();
    }, 2500);
    render();
    return { ok: true, count: items.length };
  } catch (e) { console.warn("proposals import", e); return { ok: false, error: String(e && e.message || e) }; }
}

// ---- actions --------------------------------------------------------------------------------------
function liveObj(p) {
  if (!p || !p.meta.live) return null;
  if (p.meta.type === "fe") return g("fe");
  if (p.meta.type === "rt") return g("rtState");
  if (p.meta.type === "pr") return g("prState");
  return null;
}
function openParked(p, declined) {
  // a parked proposal becomes the live preview again: ops applied on the current model, Accept / Reject as usual
  if (g("fe")) return { ok: false, error: "Accept or reject the open preview first" };
  const f = Ti();
  f.instr = p.summary; f.calls = (p.meta.calls || []).slice();
  globalThis.__jmpOpen = f;
  (0, eval)("fe=__jmpOpen"); delete globalThis.__jmpOpen;
  (0, eval)("si++");
  try {
    const cur = model();
    var part = declined && declined.length ? partialOps(JSON.parse(g("mn")()), p.ops, declined) : null;
    for (const o of (part ? part.ops : p.ops)) {
      let c = cur; for (let i = 0; i < o.path.length - 1; i++) { const k = o.path[i]; if (c[k] == null || typeof c[k] !== "object") c[k] = {}; c = c[k]; }
      const last = o.path[o.path.length - 1];
      if (o.op === "del") delete c[last]; else c[last] = JSON.parse(JSON.stringify(o.value));
    }
    if (p.meta.nextId != null && typeof cur.nextId === "number") cur.nextId = Math.max(cur.nextId, p.meta.nextId);
  } finally { (0, eval)("si--"); }
  try { f.diff = tc(); } catch (e) {}
  byObj.set(f, p.id); liveFe = f; p.meta.live = true; p.meta.type = "fe";
  try { Be(); } catch (e) {}
  return { ok: true, declined: part ? part.declined : [] };
}
function accept(id, opts) {
  sync();
  const o = opts || {};
  const p = store.get(id);
  if (!p) return { ok: false, error: "no proposal " + id };
  if (p.status === "stale") { render(); return { ok: false, stale: true, error: p.id + " is stale: the model changed after it was proposed. Recompute it." }; }
  if (p.status !== "pending") return { ok: false, error: p.id + " is already " + p.status };
  if (p.meta.rebasing) return { ok: false, error: p.id + " is being checked against the loaded project, try again in a moment" };
  refreshPlan(p, true);
  const dlgAcc = new Set((p.meta.dialogAccepted || []).map(a => a.key));
  const declined = normDecline(p, o.decline).filter(k => !dlgAcc.has(k));   // runs already accepted in the route dialog stay accepted
  const reasons = Object.assign({}, o.reasons || {}); if (o.reason) reasons["*"] = o.reason;
  const nCh = ((p.plan && p.plan.changes) || []).length;
  if (declined.length && declined.length >= nCh) return reject(id, o.reason || Object.values(reasons).filter(Boolean).join("; ") || null);
  busy++;
  let cascaded = declined;
  try {
    const cur = p.meta.live && p.meta.type === "fe" ? null : hashNow(p);
    const res = store.accept(id, cur, x => {
      let handled = false;
      if (!x.meta.live) { const r = openParked(x, declined); if (!r.ok) return r; if (declined.length) { cascaded = r.declined; handled = true; } }
      const t = x.meta.type;
      if (t === "fe") {
        if (!g("fe")) return { ok: false, error: "the preview is gone" };
        if (declined.length && !handled) cascaded = revertFe(declined);
        if (typeof cdAcceptClick === "function") cdAcceptClick(); else Tu();
        return g("fe") ? { ok: false, error: "the app refused the accept" } : { ok: true };
      }
      if (t === "rt") {
        const r = g("rtState"); if (!r) return { ok: false, error: "the route preview is gone" };
        if (r.kind === "storey") {
          if (declined.length) { const d = new Set(declined); r.jobs = r.jobs.filter((j, i) => !d.has(jobKey(j, i))); }
          rsAccept("all");
        } else rtAccept();
        return { ok: !g("rtState") };
      }
      if (t === "pr") { prAccept(); return { ok: !g("prState") }; }
      return { ok: false, error: "unknown proposal type" };
    });
    if (res.ok && declined.length) {
      declineInPlan(p.plan, cascaded, reasons);
      const ref = p.plan.refused.filter(r => r.by === "engineer");
      p.meta.partial = { accepted: p.plan.changes.length, declined: ref.length };
      p.note = ref.map(r => r.label + (r.reason ? ": " + r.reason : "")).join("; ").slice(0, 400) || null;
      p.confidence = confidenceOf(p);
      try { cdPush({ wt: null, diff: [p.id + " " + p.summary].concat(ref.map(r => "declined " + r.label)) }, { result: "partial", reason: p.note, proposal: { id: p.id, kind: p.kind, accepted: p.plan.changes.map(c => c.label), declined: ref.map(r => ({ item: r.label, reason: r.reason })) } }); } catch (e) { console.warn("proposals corrections", e); }
    }
    if (res.ok) saveSoon();
    return res;
  } finally { busy--; x_after(); }
}
function x_after() { try { if (liveFe && liveFe !== g("fe")) liveFe = null; } catch (e) {} sync(); }
function reject(id, note) {
  sync();
  const p = store.get(id);
  if (!p) return { ok: false, error: "no proposal " + id };
  if (p.status === "pending" || p.status === "stale") refreshPlan(p, true);
  saveSoon();
  busy++;
  try {
    const dlg = p.meta.dialogAccepted && p.meta.dialogAccepted.length;
    const res = store.reject(id, note, x => {
      if (x.meta.live) {
        const t = x.meta.type;
        if (t === "fe" && g("fe")) { if (typeof cdFinishReject === "function") cdFinishReject(note || null); else Ds(); }
        else if (t === "rt" && g("rtState")) rtDiscard(note || null, true);
        else if (t === "pr" && g("prState")) prDiscard(note || null, true);
        x.meta.live = false;
      } else {
        try { cdPush({ wt: null, diff: [x.id + " " + x.summary] }, { result: "rejected", reason: note || null, proposal: { id: x.id, kind: x.kind } }); } catch (e) { console.warn("proposals corrections", e); }
      }
    });
    if (res && res.ok && dlg) { p.status = "accepted"; finishDialogPartial(p, note || "not accepted"); p.note = note || p.note; saveSoon(); }
    return res;
  } finally { busy--; x_after(); }
}
function park(id) {
  // "Later": keep a live Jarvis preview as ops on its base and put the model back
  sync();
  const p = store.get(id), f = g("fe");
  if (!p || p.status !== "pending" || !p.meta.live || p.meta.type !== "fe" || !f) return { ok: false, error: "only an open Jarvis preview can be parked" };
  if (f.kind !== "model") return { ok: false, error: "this kind of preview cannot be parked; accept or reject it" };
  const base = JSON.parse(f.before), now = model();
  const ops = diffOps(base, JSON.parse(JSON.stringify(now)));
  p.ops = ops; p.scope = scopeFor(ops);
  p.meta.nextId = typeof now.nextId === "number" ? now.nextId : null;
  p.meta.live = false; p.meta.type = "parked";
  busy++;
  try { Ds(true); } finally { busy--; }
  liveFe = null;
  try { Be(); } catch (e) {}
  // base = the model as it is now that the preview is taken back (after the solver re-ran on it)
  p.baseHash = hashNow(p);
  sync();
  toast(p.id + " parked · model back to its state before the preview");
  return { ok: true, proposal: brief(p) };
}
function recompute(id) {
  sync();
  const p = store.get(id);
  if (!p) return { ok: false, error: "no proposal " + id };
  if (p.status !== "stale" && p.status !== "pending") return { ok: false, error: p.id + " is " + p.status };
  const rc = p.meta.recompute;
  const calls = p.meta.calls || [];
  busy++;
  try {
    if (p.meta.live) {
      if (p.meta.type === "rt" && g("rtState")) rtDiscard(null, false);
      if (p.meta.type === "pr" && g("prState")) prDiscard(null, false);
    }
    p.meta.live = false;
    if (p.status === "pending") store.markStale(p.id);
    p.meta.recomputed = true;
    if (rc && has(rc.fn)) { g(rc.fn)(Object.assign({}, rc.args)); toast("Recomputing " + p.id + " on the current model…"); waitNew(p); return { ok: true, started: rc.fn }; }
    if (p.meta.pick && has("rtRun")) { globalThis.__jmpPick = p.meta.pick; (0, eval)("rtPick=__jmpPick"); delete globalThis.__jmpPick; rtRun(); waitNew(p); return { ok: true, started: "rtRun" }; }
    if (calls.length) {
      if (g("fe")) return { ok: false, error: "Accept or reject the open preview first" };
      const res = eh(calls.map(c => ({ name: c.name, args: c.args || {} })), "jarvis");
      waitNew(p);
      return { ok: true, started: "jarvis tools", results: Array.isArray(res) ? res.map(r => r && (r.summary || r.error)).slice(0, 4) : null };
    }
    return { ok: false, error: "This proposal cannot be recomputed automatically - reject it and ask Jarvis again." };
  } finally { busy--; setTimeout(sync, 50); }
}
function waitNew(old) {
  // link the fresh proposal to the stale one it replaces
  const t0 = Date.now(), n0 = store.items.length;
  const iv = setInterval(() => {
    sync();
    const fresh = store.items.slice(n0).find(x => x.status === "pending" && x.kind === old.kind);
    if (fresh) { fresh.meta.replaces = old.id; old.meta.replacedBy = fresh.id; clearInterval(iv); render(); }
    else if (Date.now() - t0 > 180000) clearInterval(iv);
  }, 400);
}

// ---- wrappers: old buttons, Esc and Ctrl+Z settle the same proposals; stale blocks every accept path ----
function wrapAccept(name, type) {
  if (!has(name)) return;
  const o = g(name);
  if (o.__jmp) return;
  const w = function () {
    const obj = type === "rt" ? g("rtState") : g("prState");
    const id = obj && byObj.get(obj), p = id && store.get(id);
    if (p && p.status === "stale") { toast(p.id + " is stale: the model changed after the route was proposed. Recompute it (Proposals panel)."); render(); return; }
    const r = o.apply(this, arguments);
    setTimeout(sync, 0);
    return r;
  };
  w.__jmp = true;
  globalThis.__jmpW = w; (0, eval)(name + "=__jmpW"); delete globalThis.__jmpW;
}
function wrapFe() {
  if (has("Ds") && !g("Ds").__jmp) {
    const o = g("Ds");
    const w = function (silent) {
      const f = g("fe"), id = f && byObj.get(f), p = id && store.get(id);
      const r = o.apply(this, arguments);
      if (p && !busy && p.meta.live && p.status === "pending") store.settle(p.id, "rejected", silent ? "replaced by a newer preview" : (f._why || null));
      if (f === liveFe) liveFe = null;
      setTimeout(sync, 0);
      return r;
    };
    w.__jmp = true; globalThis.__jmpW = w; (0, eval)("Ds=__jmpW"); delete globalThis.__jmpW;
  }
  if (has("Tu") && !g("Tu").__jmp) {
    const o = g("Tu");
    const w = function () {
      const f = g("fe"), id = f && byObj.get(f), p = id && store.get(id);
      const r = o.apply(this, arguments);
      if (r && p && p.meta.live && p.status === "pending" && !busy) store.settle(p.id, "accepted", null);
      if (r && f === liveFe) liveFe = null;
      setTimeout(sync, 0);
      return r;
    };
    w.__jmp = true; globalThis.__jmpW = w; (0, eval)("Tu=__jmpW"); delete globalThis.__jmpW;
  }
  if (has("Be") && !g("Be").__jmp) {
    const o = g("Be");
    let t = null;
    const w = function () { const r = o.apply(this, arguments); if (!t) t = setTimeout(() => { t = null; sync(); }, 120); return r; };
    w.__jmp = true; globalThis.__jmpW = w; (0, eval)("Be=__jmpW"); delete globalThis.__jmpW;
  }
}

// ---- panel ----------------------------------------------------------------------------------------
const KIND_LABEL = { void: "Ceiling void", routing: "Routing", "auto-design": "Auto-design", sizing: "Sizing", tool: "Jarvis tool", variant: "Variant" };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let collapsed = false, showDone = false, askNote = null;
const openPlan = new Set();           // proposal ids whose plan is unfolded
const declSel = new Map();            // proposal id -> Map(change key -> reason) the engineer unticked
const PLAN_MAX = 14;
function css() {
  if (document.getElementById("jmp-css")) return;
  const s = document.createElement("style"); s.id = "jmp-css";
  s.textContent = "#jmp{position:fixed;right:12px;bottom:44px;z-index:95;width:380px;max-height:64vh;display:flex;flex-direction:column;background:#fff;border:1px solid #d5dbe3;border-radius:10px;box-shadow:0 6px 24px rgba(15,23,42,.14);font:12px/1.35 system-ui,sans-serif;color:#1e293b}" +
    "#jmp .hd{display:flex;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid #eef1f5;cursor:pointer;font-weight:600}#jmp .hd .n{background:#18B6D6;color:#fff;border-radius:9px;padding:0 7px;font-size:11px}#jmp .hd .sp{flex:1}" +
    "#jmp .bd{overflow:auto;padding:6px 8px}#jmp .pc{border:1px solid #e2e8f0;border-radius:8px;padding:7px 8px;margin:6px 0;background:#fbfdff}#jmp .pc.live{border-color:#18B6D6;box-shadow:inset 3px 0 0 #18B6D6}#jmp .pc.stale{border-color:#f59e0b;background:#fffbeb;box-shadow:inset 3px 0 0 #f59e0b}" +
    "#jmp .pc.done{opacity:.8;background:#f8fafc}#jmp .tp{display:flex;gap:6px;align-items:center;margin-bottom:3px}#jmp .kd{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#0a7f99;font-weight:700}#jmp .id{color:#64748b;font-size:11px}" +
    "#jmp .st{margin-left:auto;font-size:10px;border-radius:8px;padding:1px 7px;font-weight:700}#jmp .st.pending{background:#e0f7fb;color:#0a7f99}#jmp .st.stale{background:#fef3c7;color:#92400e}#jmp .st.accepted{background:#dcfce7;color:#166534}#jmp .st.rejected{background:#fee2e2;color:#991b1b}#jmp .st.partial{background:#fef9c3;color:#854d0e}" +
    "#jmp .cf{font-size:10px;border-radius:8px;padding:1px 6px;font-weight:700;border:1px solid}#jmp .cf.high{color:#166534;border-color:#86efac}#jmp .cf.medium{color:#854d0e;border-color:#fde68a}#jmp .cf.low{color:#991b1b;border-color:#fca5a5}" +
    "#jmp .sm{margin:2px 0 4px}#jmp .mt{color:#64748b;font-size:11px}#jmp .bt{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}#jmp button{font:inherit;padding:4px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer}" +
    "#jmp button.acc{background:#18B6D6;border-color:#18B6D6;color:#fff;font-weight:600}#jmp button.acc[disabled]{background:#e2e8f0;border-color:#e2e8f0;color:#94a3b8;cursor:not-allowed}#jmp button.rc{border-color:#f59e0b;color:#92400e;font-weight:600}" +
    "#jmp .why{display:flex;gap:4px;margin-top:5px}#jmp .why input{flex:1;font:inherit;padding:3px 6px;border:1px solid #cbd5e1;border-radius:6px}#jmp .ft{padding:5px 10px;border-top:1px solid #eef1f5;color:#64748b;font-size:11px;cursor:pointer}" +
    "#jmp .plh{margin-top:4px;font-size:11px;color:#0a7f99;cursor:pointer;font-weight:600}#jmp .pl{margin-top:4px;border-top:1px dashed #e2e8f0;padding-top:4px}#jmp .pl h4{margin:5px 0 2px;font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#475569}" +
    "#jmp .it{display:flex;gap:5px;align-items:flex-start;padding:1px 0}#jmp .it .mk{width:14px;flex:0 0 14px;text-align:center;font-weight:700}#jmp .it.ch .mk{color:#0a7f99}#jmp .it.kp .mk{color:#64748b}#jmp .it.rf .mk{color:#b91c1c}#jmp .it.off .lb{text-decoration:line-through;color:#94a3b8}" +
    "#jmp .it input[type=checkbox]{margin:1px 0 0;flex:0 0 auto}#jmp .it .tx{flex:1;min-width:0}#jmp .it .dt{color:#64748b;font-size:11px}#jmp .it .rs{color:#991b1b;font-size:11px}#jmp input.rsn{width:100%;box-sizing:border-box;margin:2px 0 3px;font:inherit;font-size:11px;padding:2px 5px;border:1px solid #fca5a5;border-radius:5px}#jmp .cfr{font-size:11px;color:#64748b;margin-top:2px}";
  document.head.appendChild(s);
}
function itemRow(cls, mark, it, extra) {
  return '<div class="it ' + cls + '"><span class="mk">' + mark + '</span><div class="tx"><span class="lb">' + esc(it.label) + "</span>" + (it.detail ? ' <span class="dt">' + esc(it.detail) + "</span>" : "") +
    (it.reason || it.by ? '<div class="rs">' + (it.by === "engineer" ? "declined by you" : it.by === "jarvis" ? "Jarvis could not" : "") + (it.reason ? ": " + esc(it.reason) : "") + "</div>" : "") + (extra || "") + "</div></div>";
}
function planHtml(p) {
  const pl = p.plan; if (!pl) return "";
  const pending = p.status === "pending", sel = declSel.get(p.id) || new Map(), canPick = pending && pl.changes.length >= 2;
  const head = p.status === "rejected" ? "Was proposed – rejected, nothing applied" : p.status === "accepted" ? (p.meta.partial ? "Applied" : "Applied") : p.status === "stale" ? "Would change (on the old model)" : "What changes";
  let h = '<div class="pl"><h4>' + head + " (" + pl.changes.length + ")</h4>";
  if (p.status === "rejected" && p.note) h = '<div class="pl"><div class="it rf"><span class="mk">✕</span><div class="tx"><span class="lb">Rejected by you</span><div class="rs">' + esc(p.note) + "</div></div></div><h4>" + head + " (" + pl.changes.length + ")</h4>";
  pl.changes.slice(0, PLAN_MAX).forEach(c => {
    if (!canPick) { h += itemRow("ch", c.kind === "remove" ? "−" : c.kind === "add" ? "+" : "~", c); return; }
    const off = sel.has(c.key);
    h += '<div class="it ch' + (off ? " off" : "") + '"><input type="checkbox" data-jmp="chk" data-id="' + p.id + '" data-key="' + esc(c.key) + '"' + (off ? "" : " checked") + ' title="untick to leave this part out"><div class="tx"><span class="lb">' + esc(c.label) + "</span>" + (c.detail ? ' <span class="dt">' + esc(c.detail) + "</span>" : "") +
      (off ? '<input class="rsn" data-id="' + p.id + '" data-key="' + esc(c.key) + '" placeholder="Why not? (optional, goes to the Corrections log)" value="' + esc(sel.get(c.key) || "") + '">' : "") + "</div></div>";
  });
  if (pl.changes.length > PLAN_MAX) h += '<div class="mt">+ ' + (pl.changes.length - PLAN_MAX) + " more (accepted with the rest)</div>";
  if (!pl.changes.length) h += '<div class="mt">nothing</div>';
  h += "<h4>What stays (" + pl.kept.length + ")</h4>" + (pl.kept.length ? pl.kept.slice(0, 6).map(k => itemRow("kp", "=", k)).join("") : '<div class="mt">–</div>');
  h += "<h4>Refused (" + pl.refused.length + ")</h4>" + (pl.refused.length ? pl.refused.slice(0, 10).map(r => itemRow("rf", "✕", r)).join("") : '<div class="mt">nothing refused</div>');
  if (p.confidence) h += '<div class="cfr">Confidence ' + Math.round(p.confidence.score * 100) + "%: " + esc(p.confidence.reasons.join("; ")) + "</div>";
  return h + "</div>";
}
function card(p) {
  const live = p.meta.live && p.status === "pending";
  const pl = p.plan, sel = declSel.get(p.id);
  const nOff = sel ? [...sel.keys()].filter(k => pl && pl.changes.some(c => c.key === k)).length : 0;
  const meta = [p.source === "jarvis" ? "from Jarvis" : p.source === "check" ? "from the plenum check" : "from Suggest", live ? "shown in the model" : p.status === "pending" ? "parked" : null,
    p.meta.restored ? "saved with the project" : null, p.meta.replaces ? "replaces " + p.meta.replaces : null, p.meta.replacedBy ? "→ " + p.meta.replacedBy : null,
    p.note ? (p.meta.partial ? "declined: " : "note: ") + p.note : null].filter(Boolean).join(" · ");
  let btn = "";
  if (p.status === "pending") btn = '<button class="acc" data-jmp="acc" data-id="' + p.id + '">' + (nOff ? "Accept " + (pl.changes.length - nOff) + " of " + pl.changes.length : "Accept") + '</button><button data-jmp="rej" data-id="' + p.id + '">Reject</button>' + (live && p.meta.type === "fe" && p.meta.feKind === "model" ? '<button data-jmp="park" data-id="' + p.id + '" title="Keep it for later and put the model back">Later</button>' : "");
  else if (p.status === "stale") btn = '<button class="acc" disabled title="The model changed after this was proposed">Accept</button><button class="rc" data-jmp="rec" data-id="' + p.id + '">Recompute</button><button data-jmp="rej" data-id="' + p.id + '">Reject</button>';
  const why = askNote === p.id ? '<div class="why"><input id="jmp-why" placeholder="Why? (optional, goes to the Corrections log)"><button data-jmp="rejok" data-id="' + p.id + '">Reject</button></div>' : "";
  const cf = p.confidence ? '<span class="cf ' + p.confidence.level + '" title="' + esc(p.confidence.reasons.join("; ")) + '">' + p.confidence.level + " " + Math.round(p.confidence.score * 100) + "%</span>" : "";
  const stTxt = p.status === "accepted" && p.meta.partial ? "partly accepted" : p.status;
  const plh = pl ? '<div class="plh" data-jmp="plan" data-id="' + p.id + '">' + (openPlan.has(p.id) ? "▾ " : "▸ ") + "Plan: " + pl.changes.length + " change(s) · " + pl.kept.length + " kept · " + pl.refused.length + " refused" + (nOff ? " · " + nOff + " unticked" : "") + "</div>" : "";
  return '<div class="pc ' + (live ? "live " : "") + (p.status === "stale" ? "stale" : p.status === "pending" ? "" : "done") + '" data-pid="' + p.id + '"><div class="tp"><span class="kd">' + esc(KIND_LABEL[p.kind] || p.kind) + '</span><span class="id">' + p.id + "</span>" + cf + '<span class="st ' + (p.meta.partial ? "partial" : p.status) + '">' + stTxt + "</span></div>" +
    '<div class="sm">' + esc(p.summary) + "</div>" + (p.status === "stale" ? '<div class="mt" style="color:#92400e">The model changed after this was proposed. Accept is blocked – recompute it on the current model.</div>' : "") +
    '<div class="mt">' + esc(meta) + "</div>" + plh + (openPlan.has(p.id) ? planHtml(p) : "") + (btn ? '<div class="bt">' + btn + "</div>" : "") + why + "</div>";
}
function render() {
  if (!document.body) return;
  css();
  let el = document.getElementById("jmp");
  const open = store.open(), done = store.items.filter(p => p.status === "accepted" || p.status === "rejected").slice(-10).reverse();
  if (!open.length && !done.length) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("div"); el.id = "jmp"; document.body.appendChild(el);
    el.addEventListener("click", onClick);
    el.addEventListener("input", e => { const t = e.target; if (t && t.classList && t.classList.contains("rsn")) { const m = declSel.get(t.dataset.id); if (m) m.set(t.dataset.key, t.value); } });
    el.addEventListener("keydown", e => { if (e.target && e.target.tagName === "INPUT") e.stopPropagation(); });
  }
  const keepWhy = document.getElementById("jmp-why"); const whyVal = keepWhy ? keepWhy.value : "";
  const fa = document.activeElement, focusKey = fa && fa.classList && fa.classList.contains("rsn") ? fa.dataset.id + "|" + fa.dataset.key : null;
  const scroll = el.querySelector(".bd") ? el.querySelector(".bd").scrollTop : 0;
  el.innerHTML = '<div class="hd" data-jmp="tog"><span>Jarvis proposals</span><span class="n">' + open.length + '</span><span class="sp"></span><span class="mt">' + (collapsed ? "▸" : "▾") + "</span></div>" +
    (collapsed ? "" : '<div class="bd">' + (open.length ? open.slice().reverse().map(card).join("") : '<div class="mt" style="padding:6px 2px">Nothing open. Ask Jarvis or click Suggest.</div>') +
      (showDone ? done.map(card).join("") : "") + "</div>" + (done.length ? '<div class="ft" data-jmp="done">' + (showDone ? "Hide decided" : "Show decided (" + done.length + ")") + "</div>" : ""));
  const bd = el.querySelector(".bd"); if (bd) bd.scrollTop = scroll;
  if (focusKey) { const inp = [...el.querySelectorAll("input.rsn")].find(i => i.dataset.id + "|" + i.dataset.key === focusKey); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  const w2 = document.getElementById("jmp-why"); if (w2) { w2.value = whyVal; w2.focus(); w2.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const id = askNote; askNote = null; reject(id, w2.value.trim() || null); } e.stopPropagation(); }; }
}
function onClick(e) {
  const b = e.target.closest("[data-jmp]"); if (!b) return;
  if (b.dataset.jmp !== "chk") e.preventDefault();
  e.stopPropagation();
  const a = b.dataset.jmp, id = b.dataset.id;
  if (a === "tog") { collapsed = !collapsed; render(); return; }
  if (a === "done") { showDone = !showDone; render(); return; }
  if (a === "plan") { if (openPlan.has(id)) openPlan.delete(id); else openPlan.add(id); render(); return; }
  if (a === "chk") {
    const m = declSel.get(id) || new Map(); declSel.set(id, m);
    if (b.checked) m.delete(b.dataset.key); else m.set(b.dataset.key, "");
    render();
    if (!b.checked) { const inp = [...document.querySelectorAll("#jmp input.rsn")].find(i => i.dataset.id === id && i.dataset.key === b.dataset.key); if (inp) inp.focus(); }
    return;
  }
  if (a === "acc") {
    const m = declSel.get(id), decline = m ? [...m.keys()] : [], reasons = m ? Object.fromEntries([...m.entries()].filter(x => x[1])) : {};
    const r = accept(id, decline.length ? { decline, reasons } : undefined);
    if (!r.ok) toast(r.error || "Not accepted");
    else { declSel.delete(id); toast(id + (decline.length && r.proposal && r.proposal.status === "accepted" ? " partly accepted" : r.proposal && r.proposal.status === "rejected" ? " rejected" : " accepted") + " · one Ctrl+Z undoes it"); }
    render(); return;
  }
  if (a === "rej") { askNote = id; render(); return; }
  if (a === "rejok") { const v = (document.getElementById("jmp-why") || {}).value; askNote = null; const r = reject(id, (v || "").trim() || null); if (!r.ok) toast(r.error); render(); return; }
  if (a === "park") { const r = park(id); if (!r.ok) toast(r.error); render(); return; }
  if (a === "rec") { const r = recompute(id); if (!r.ok) toast(r.error); render(); return; }
}

// ---- P43: ceiling void proposal ----------------------------------------------------------------------
/* When the ducts of a storey physically cannot fit (top-of-void rule: largest duct + insulation + hanger,
   or the worst crossing where one duct dips under the other), propose the minimum void, rounded up to 50 mm.
   Accept writes settings.plenumMmBy[storey] (one undo step); Reject keeps the current void. */
export function voidOps(storey, mm) { return [{ op: "set", path: ["settings", "plenumMmBy", storey], value: mm }]; }
function proposeVoid(st, opts) {
  st = st || g("G");
  const r = window.__jmLayer && window.__jmLayer[st];
  if (!r || !r.need) return { ok: false, error: "no layering result for " + st };
  const cur = r.need.voidMm, mm = r.need.proposeMm;
  if (r.need.fits || mm <= cur) return { ok: false, fits: true, summary: "Ceiling void " + st + " " + cur + " mm fits (needs " + Math.round(r.need.voidNeedM * 1000) + " mm)" };
  const same = store.items.find(p => p.kind === "void" && (p.meta || {}).storey === st && (p.meta || {}).mm === mm && (p.status === "pending" || (p.status === "rejected" && !(opts && opts.force))));
  if (same) return { ok: same.status === "pending", proposal: brief(same), summary: same.status === "pending" ? same.id + " already open: " + same.summary : same.id + " was rejected: the void stays " + cur + " mm" };
  for (const p of store.items) if (p.kind === "void" && (p.meta || {}).storey === st && p.status === "pending") store.settle(p.id, "stale", "superseded");
  const ops = voidOps(st, mm), scope = ["settings/plenumMmBy/" + st];
  const why = r.need.crossM >= r.need.singleM ? "worst crossing needs " + Math.round(r.need.crossM * 1000) + " mm" : "largest duct + insulation + hanger needs " + Math.round(r.need.singleM * 1000) + " mm";
  const p = store.add(createProposal({ id: nextId(), kind: "void", summary: "Raise ceiling void " + st + " " + cur + " → " + mm + " mm (" + why + ")", ops, scope, source: opts && opts.source || "jarvis", meta: { type: "parked", storey: st, mm, from: cur } }));
  p.baseHash = hashNow(p);
  p.plan = { changes: [{ key: "settings/plenumMmBy/" + st, kind: "edit", label: "ceiling void " + st, detail: cur + " → " + mm + " mm (" + why + ")" }],
    kept: [{ key: "~ducts", label: st + ": ducts, sizes and routes unchanged" }, { key: "~other", label: "other storeys keep their void" }], refused: [] };
  p.confidence = confidenceOf(p);
  render();
  return { ok: true, proposal: brief(p), summary: p.id + ": " + p.summary + " – accept or reject it in the Proposals panel" };
}
function autoVoid() {
  if (window.__jmNoAutoVoid || g("fe")) return;
  const all = window.__jmLayer || {};
  for (const st in all) { const r = all[st]; if (r && r.need && !r.need.fits) proposeVoid(st, { source: "check" }); }
}

// ---- API (Jarvis tools, tests) ----------------------------------------------------------------------
function planBrief(pl, full) {
  if (!pl) return null;
  const lim = full ? 60 : 4, it = x => ({ key: x.key, item: x.label, detail: x.detail || undefined, reason: x.reason || undefined, by: x.by || undefined });
  return { changes: pl.changes.length, kept: pl.kept.length, refused: pl.refused.length, changeItems: pl.changes.slice(0, lim).map(it), keptItems: full ? pl.kept.slice(0, 20).map(it) : undefined, refusedItems: pl.refused.slice(0, full ? 40 : 4).map(it) };
}
function brief(p, full) {
  const ch = p.ops && p.ops.length ? summarizeOps(cleanOps(p.ops)) : null;
  return { id: p.id, kind: p.kind, status: p.status, partial: p.meta.partial || null, summary: p.summary, source: p.source, live: !!p.meta.live, restored: !!p.meta.restored, baseHash: p.baseHash, scope: p.scope, changes: ch ? ch.changes : null, note: p.note, replaces: p.meta.replaces || null, replacedBy: p.meta.replacedBy || null,
    confidence: p.confidence ? { level: p.confidence.level, score: p.confidence.score, why: p.confidence.reasons } : null, plan: planBrief(p.plan, full) };
}
function list(a) {
  sync(); a = a || {};
  if (a.id) { const p = store.get(String(a.id)); if (!p) return { error: "no proposal " + a.id }; refreshPlan(p); const b = brief(p, true); return { count: 1, proposals: [b], summary: p.id + " " + p.status + ": " + p.summary + (b.plan ? " · " + b.plan.changes + " change(s), " + b.plan.kept + " kept, " + b.plan.refused + " refused" : "") + (b.confidence ? " · confidence " + b.confidence.level : "") }; }
  const st = a.status && a.status !== "all" && a.status !== "open" ? a.status : null;
  const items = (a.status === "all" ? store.items : st ? store.list({ status: st }) : store.open()).map(p => brief(p));
  return { count: items.length, proposals: items, summary: items.length ? items.map(p => p.id + " " + p.kind + " " + p.status + (p.confidence ? " (" + p.confidence.level + ")" : "") + ": " + p.summary + (p.note ? " [" + p.note + "]" : "")).join("; ") : "No open proposals" };
}

window.JarvisProposals = { proposeVoid, voidNeed: st => { const r = window.__jmLayer && window.__jmLayer[st || g("G")]; return r ? r.need : null; }, store, sync, list, accept, reject, park, recompute, brief, hashNow, render, exportState, importState, refreshPlan, get items() { return store.items.map(p => brief(p)); } };
if (window.__jmProposalsIn !== undefined) { const d = window.__jmProposalsIn, f = window.__jmProposalsFile; delete window.__jmProposalsIn; delete window.__jmProposalsFile; importState(d, f); }

function install() {
  if (!has("Tu") || !has("Ds") || !has("Be") || !has("mn")) return false;
  wrapFe();
  ["rtAccept", "rsAccept", "rrFixAccept", "rrReAccept"].forEach(n => wrapAccept(n, "rt"));
  wrapAccept("prAccept", "pr");
  for (const n of ["rtDiscard", "prDiscard"]) {
    if (!has(n) || g(n).__jmp) continue;
    const o = g(n), type = n === "rtDiscard" ? "rt" : "pr";
    const w = function (reason) {
      const obj = type === "rt" ? g("rtState") : g("prState"), id = obj && byObj.get(obj), p = id && store.get(id);
      const r = o.apply(this, arguments);
      if (p && !busy && p.meta.live && (p.status === "pending" || p.status === "stale")) {
        const dlg = p.meta.dialogAccepted && p.meta.dialogAccepted.length && p.status === "pending";
        store.settle(p.id, dlg ? "accepted" : "rejected", reason || (dlg ? "the remaining runs were not accepted" : null));
        if (dlg) { finishDialogPartial(p, reason || "not accepted"); p.meta.live = false; }
      }
      setTimeout(sync, 0);
      return r;
    };
    w.__jmp = true; globalThis.__jmpW = w; (0, eval)(n + "=__jmpW"); delete globalThis.__jmpW;
  }
  setInterval(sync, 700);
  return true;
}
(function start() { if (install()) return; let n = 0; const iv = setInterval(() => { if (install() || ++n > 80) clearInterval(iv); }, 500); })();
