/* P42 — Jarvis proposals: one object, one list, one Accept / Reject (roadmap 2.4, I43).
   Glue between the app's existing preview paths and the pure store in core.js:
   - Jarvis tool previews, walkthrough / "Suggest" step previews and variant picks (the live preview "fe")
   - routing ghosts: Route rooms / Route storey / Fix / Reroute (rtState) and Propose risers (prState)
   Every one of them is registered as a Proposal { id, kind, summary, ops, baseHash, status }.
   Accept = the app's own accept path (one Ctrl+Z step). Reject asks for an optional note (Corrections log).
   "Later" parks a live Jarvis preview as ops on its base; a parked or ghost proposal whose base changed
   turns stale: Accept is blocked, Recompute re-runs it on the current model. */
import { ProposalStore, createProposal, diffOps, scopeOf, scopeHash, summarizeOps, hashState } from "./core.js?v=2";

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
      store.settle(id, p.status === "stale" ? "stale" : changed ? "accepted" : "rejected", changed ? null : "closed without accepting");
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
  const sig = store.items.map(p => p.id + p.status + p.summary).join("|");
  if (sig !== lastSig) { lastSig = sig; render(); }
}

// ---- actions --------------------------------------------------------------------------------------
function liveObj(p) {
  if (!p || !p.meta.live) return null;
  if (p.meta.type === "fe") return g("fe");
  if (p.meta.type === "rt") return g("rtState");
  if (p.meta.type === "pr") return g("prState");
  return null;
}
function openParked(p) {
  // a parked proposal becomes the live preview again: ops applied on the current model, Accept / Reject as usual
  if (g("fe")) return { ok: false, error: "Accept or reject the open preview first" };
  const f = Ti();
  f.instr = p.summary; f.calls = (p.meta.calls || []).slice();
  globalThis.__jmpOpen = f;
  (0, eval)("fe=__jmpOpen"); delete globalThis.__jmpOpen;
  (0, eval)("si++");
  try {
    const cur = model();
    for (const o of p.ops) {
      let c = cur; for (let i = 0; i < o.path.length - 1; i++) { const k = o.path[i]; if (c[k] == null || typeof c[k] !== "object") c[k] = {}; c = c[k]; }
      const last = o.path[o.path.length - 1];
      if (o.op === "del") delete c[last]; else c[last] = JSON.parse(JSON.stringify(o.value));
    }
    if (p.meta.nextId != null && typeof cur.nextId === "number") cur.nextId = Math.max(cur.nextId, p.meta.nextId);
  } finally { (0, eval)("si--"); }
  try { f.diff = tc(); } catch (e) {}
  byObj.set(f, p.id); liveFe = f; p.meta.live = true; p.meta.type = "fe";
  try { Be(); } catch (e) {}
  return { ok: true };
}
function accept(id) {
  sync();
  const p = store.get(id);
  if (!p) return { ok: false, error: "no proposal " + id };
  if (p.status === "stale") { render(); return { ok: false, stale: true, error: p.id + " is stale: the model changed after it was proposed. Recompute it." }; }
  if (p.status !== "pending") return { ok: false, error: p.id + " is already " + p.status };
  busy++;
  try {
    const cur = p.meta.live && p.meta.type === "fe" ? null : hashNow(p);
    return store.accept(id, cur, x => {
      if (!x.meta.live) { const r = openParked(x); if (!r.ok) return r; }
      const t = x.meta.type;
      if (t === "fe") { if (!g("fe")) return { ok: false, error: "the preview is gone" }; if (typeof cdAcceptClick === "function") cdAcceptClick(); else Tu(); return g("fe") ? { ok: false, error: "the app refused the accept" } : { ok: true }; }
      if (t === "rt") { const r = g("rtState"); if (!r) return { ok: false, error: "the route preview is gone" }; if (r.kind === "storey") rsAccept("all"); else rtAccept(); return { ok: !g("rtState") }; }
      if (t === "pr") { prAccept(); return { ok: !g("prState") }; }
      return { ok: false, error: "unknown proposal type" };
    });
  } finally { busy--; x_after(); }
}
function x_after() { try { if (liveFe && liveFe !== g("fe")) liveFe = null; } catch (e) {} sync(); }
function reject(id, note) {
  sync();
  const p = store.get(id);
  if (!p) return { ok: false, error: "no proposal " + id };
  busy++;
  try {
    return store.reject(id, note, x => {
      if (x.meta.live) {
        const t = x.meta.type;
        if (t === "fe" && g("fe")) { if (typeof cdFinishReject === "function") cdFinishReject(note || null); else Ds(); }
        else if (t === "rt" && g("rtState")) rtDiscard(note || null, true);
        else if (t === "pr" && g("prState")) prDiscard(note || null, true);
        x.meta.live = false;
      } else {
        try { cdPush({ wt: null, diff: [x.id + " " + x.summary] }, { result: "rejected", reason: note || null, proposal: { id: x.id, kind: x.kind } }); } catch (e) {}
      }
    });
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
function css() {
  if (document.getElementById("jmp-css")) return;
  const s = document.createElement("style"); s.id = "jmp-css";
  s.textContent = "#jmp{position:fixed;right:12px;bottom:44px;z-index:95;width:340px;max-height:58vh;display:flex;flex-direction:column;background:#fff;border:1px solid #d5dbe3;border-radius:10px;box-shadow:0 6px 24px rgba(15,23,42,.14);font:12px/1.35 system-ui,sans-serif;color:#1e293b}" +
    "#jmp .hd{display:flex;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid #eef1f5;cursor:pointer;font-weight:600}#jmp .hd .n{background:#18B6D6;color:#fff;border-radius:9px;padding:0 7px;font-size:11px}#jmp .hd .sp{flex:1}" +
    "#jmp .bd{overflow:auto;padding:6px 8px}#jmp .pc{border:1px solid #e2e8f0;border-radius:8px;padding:7px 8px;margin:6px 0;background:#fbfdff}#jmp .pc.live{border-color:#18B6D6;box-shadow:inset 3px 0 0 #18B6D6}#jmp .pc.stale{border-color:#f59e0b;background:#fffbeb;box-shadow:inset 3px 0 0 #f59e0b}" +
    "#jmp .pc.done{opacity:.72;background:#f8fafc}#jmp .tp{display:flex;gap:6px;align-items:center;margin-bottom:3px}#jmp .kd{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#0a7f99;font-weight:700}#jmp .id{color:#64748b;font-size:11px}" +
    "#jmp .st{margin-left:auto;font-size:10px;border-radius:8px;padding:1px 7px;font-weight:700}#jmp .st.pending{background:#e0f7fb;color:#0a7f99}#jmp .st.stale{background:#fef3c7;color:#92400e}#jmp .st.accepted{background:#dcfce7;color:#166534}#jmp .st.rejected{background:#fee2e2;color:#991b1b}" +
    "#jmp .sm{margin:2px 0 4px}#jmp .mt{color:#64748b;font-size:11px}#jmp .bt{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}#jmp button{font:inherit;padding:4px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer}" +
    "#jmp button.acc{background:#18B6D6;border-color:#18B6D6;color:#fff;font-weight:600}#jmp button.acc[disabled]{background:#e2e8f0;border-color:#e2e8f0;color:#94a3b8;cursor:not-allowed}#jmp button.rc{border-color:#f59e0b;color:#92400e;font-weight:600}" +
    "#jmp .why{display:flex;gap:4px;margin-top:5px}#jmp .why input{flex:1;font:inherit;padding:3px 6px;border:1px solid #cbd5e1;border-radius:6px}#jmp .ft{padding:5px 10px;border-top:1px solid #eef1f5;color:#64748b;font-size:11px;cursor:pointer}";
  document.head.appendChild(s);
}
function card(p) {
  const live = p.meta.live && p.status === "pending";
  const ch = p.ops && p.ops.length ? summarizeOps(cleanOps(p.ops)) : null;
  const meta = [p.source === "jarvis" ? "from Jarvis" : p.source === "check" ? "from the plenum check" : "from Suggest", live ? "shown in the model" : p.status === "pending" ? "parked" : null,
    ch ? ch.changes + " change(s) · " + ch.areas.slice(0, 2).join(", ") : null, p.scope && p.scope.length ? "base " + (p.baseHash || "–") + " · " + p.scope.slice(0, 2).join(", ") : null,
    p.meta.replaces ? "replaces " + p.meta.replaces : null, p.meta.replacedBy ? "→ " + p.meta.replacedBy : null, p.note ? "note: " + p.note : null].filter(Boolean).join(" · ");
  let btn = "";
  if (p.status === "pending") btn = '<button class="acc" data-jmp="acc" data-id="' + p.id + '">Accept</button><button data-jmp="rej" data-id="' + p.id + '">Reject</button>' + (live && p.meta.type === "fe" && p.meta.feKind === "model" ? '<button data-jmp="park" data-id="' + p.id + '" title="Keep it for later and put the model back">Later</button>' : "");
  else if (p.status === "stale") btn = '<button class="acc" disabled title="The model changed after this was proposed">Accept</button><button class="rc" data-jmp="rec" data-id="' + p.id + '">Recompute</button><button data-jmp="rej" data-id="' + p.id + '">Reject</button>';
  const why = askNote === p.id ? '<div class="why"><input id="jmp-why" placeholder="Why? (optional, goes to the Corrections log)"><button data-jmp="rejok" data-id="' + p.id + '">Reject</button></div>' : "";
  return '<div class="pc ' + (live ? "live " : "") + (p.status === "stale" ? "stale" : p.status === "pending" ? "" : "done") + '" data-pid="' + p.id + '"><div class="tp"><span class="kd">' + esc(KIND_LABEL[p.kind] || p.kind) + '</span><span class="id">' + p.id + '</span><span class="st ' + p.status + '">' + p.status + "</span></div>" +
    '<div class="sm">' + esc(p.summary) + "</div>" + (p.status === "stale" ? '<div class="mt" style="color:#92400e">The model changed after this was proposed. Accept is blocked – recompute it on the current model.</div>' : "") +
    '<div class="mt">' + esc(meta) + "</div>" + (btn ? '<div class="bt">' + btn + "</div>" : "") + why + "</div>";
}
function render() {
  if (!document.body) return;
  css();
  let el = document.getElementById("jmp");
  const open = store.open(), done = store.items.filter(p => p.status === "accepted" || p.status === "rejected").slice(-6).reverse();
  if (!open.length && !done.length) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "jmp"; document.body.appendChild(el); el.addEventListener("click", onClick); }
  const keepWhy = document.getElementById("jmp-why"); const whyVal = keepWhy ? keepWhy.value : "";
  el.innerHTML = '<div class="hd" data-jmp="tog"><span>Jarvis proposals</span><span class="n">' + open.length + '</span><span class="sp"></span><span class="mt">' + (collapsed ? "▸" : "▾") + "</span></div>" +
    (collapsed ? "" : '<div class="bd">' + (open.length ? open.slice().reverse().map(card).join("") : '<div class="mt" style="padding:6px 2px">Nothing open. Ask Jarvis or click Suggest.</div>') +
      (showDone ? done.map(card).join("") : "") + "</div>" + (done.length ? '<div class="ft" data-jmp="done">' + (showDone ? "Hide decided" : "Show decided (" + done.length + ")") + "</div>" : ""));
  const w2 = document.getElementById("jmp-why"); if (w2) { w2.value = whyVal; w2.focus(); w2.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const id = askNote; askNote = null; reject(id, w2.value.trim() || null); } e.stopPropagation(); }; }
}
function onClick(e) {
  const b = e.target.closest("[data-jmp]"); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const a = b.dataset.jmp, id = b.dataset.id;
  if (a === "tog") { collapsed = !collapsed; render(); return; }
  if (a === "done") { showDone = !showDone; render(); return; }
  if (a === "acc") { const r = accept(id); if (!r.ok) toast(r.error || "Not accepted"); else toast(id + " accepted · one Ctrl+Z undoes it"); render(); return; }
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
  render();
  return { ok: true, proposal: brief(p), summary: p.id + ": " + p.summary + " – accept or reject it in the Proposals panel" };
}
function autoVoid() {
  if (window.__jmNoAutoVoid || g("fe")) return;
  const all = window.__jmLayer || {};
  for (const st in all) { const r = all[st]; if (r && r.need && !r.need.fits) proposeVoid(st, { source: "check" }); }
}

// ---- API (Jarvis tools, tests) ----------------------------------------------------------------------
function brief(p) {
  const ch = p.ops && p.ops.length ? summarizeOps(cleanOps(p.ops)) : null;
  return { id: p.id, kind: p.kind, status: p.status, summary: p.summary, source: p.source, live: !!p.meta.live, baseHash: p.baseHash, scope: p.scope, changes: ch ? ch.changes : null, note: p.note, replaces: p.meta.replaces || null, replacedBy: p.meta.replacedBy || null };
}
function list(a) { sync(); a = a || {}; const st = a.status && a.status !== "all" ? a.status : null; const items = (st ? store.list({ status: st }) : store.open()).map(brief); return { count: items.length, proposals: items, summary: items.length ? items.map(p => p.id + " " + p.kind + " " + p.status + ": " + p.summary).join("; ") : "No open proposals" }; }

window.JarvisProposals = { proposeVoid, voidNeed: st => { const r = window.__jmLayer && window.__jmLayer[st || g("G")]; return r ? r.need : null; }, store, sync, list, accept, reject, park, recompute, brief, hashNow, render, get items() { return store.items.map(brief); } };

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
      if (p && !busy && p.meta.live && (p.status === "pending" || p.status === "stale")) store.settle(p.id, "rejected", reason || null);
      setTimeout(sync, 0);
      return r;
    };
    w.__jmp = true; globalThis.__jmpW = w; (0, eval)(n + "=__jmpW"); delete globalThis.__jmpW;
  }
  setInterval(sync, 700);
  return true;
}
(function start() { if (install()) return; let n = 0; const iv = setInterval(() => { if (install() || ++n > 80) clearInterval(iv); }, 500); })();
