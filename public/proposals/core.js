/**
 * P42 — unified Jarvis proposal object (roadmap 2.4, I43). Pure ES module, no DOM.
 *
 * Everything Jarvis (or an engineer's "Suggest" click) proposes becomes one Proposal:
 *   { id, kind, summary, ops, baseHash, scope, status, source, createdAt, decidedAt, note, meta }
 *   kind   : "routing" | "auto-design" | "sizing" | "tool" | "variant" | "void"
 *   ops    : JSON ops that turn the base state into the proposed state ([{ op:"set"|"del", path, value }])
 *   baseHash: hash of the model parts the proposal depends on (its scope) when it was made
 *   status : "pending" | "accepted" | "rejected" | "stale"
 * A pending proposal turns stale when its scope changed after it was made; a stale
 * proposal cannot be accepted, only recomputed (which makes a new pending proposal).
 */

export const STATUSES = ["pending", "accepted", "rejected", "stale"];
export const KINDS = ["routing", "auto-design", "sizing", "tool", "variant", "void"];

/** JSON.stringify with sorted keys (hash-stable); keys in ignore are left out at every level. */
export function stableStringify(v, ignore) {
  if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return "[" + v.map(x => stableStringify(x, ignore)).join(",") + "]";
  const keys = Object.keys(v).filter(k => v[k] !== undefined && !(ignore && ignore.has(k))).sort();
  return "{" + keys.map(k => JSON.stringify(k) + ":" + stableStringify(v[k], ignore)).join(",") + "}";
}

/** Values the solver writes back into the model on every recalculation (sizes, duty, layer offset):
    a change there is a consequence, not an engineer's edit, so it does not make a proposal stale. */
export const DERIVED_KEYS = new Set(["w", "h", "dMm", "duty", "dz"]);

/** FNV-1a 32 bit over a string, hex. */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return ("0000000" + h.toString(16)).slice(-8);
}

export function hashState(v, ignore) { return fnv1a(stableStringify(v, ignore)); }

function getPath(obj, path) { let o = obj; for (const k of path) { if (o == null || typeof o !== "object") return undefined; o = o[k]; } return o; }

/**
 * Structural diff: ops that turn before into after. Arrays are replaced whole
 * (they are short in this model: polygons, points, lists), objects are walked.
 */
export function diffOps(before, after, path = [], out = []) {
  if (before === after) return out;
  const bo = before !== null && typeof before === "object" && !Array.isArray(before);
  const ao = after !== null && typeof after === "object" && !Array.isArray(after);
  if (bo && ao) {
    for (const k of Object.keys(before)) if (!(k in after) || after[k] === undefined) { if (before[k] !== undefined) out.push({ op: "del", path: path.concat(k) }); }
    for (const k of Object.keys(after)) {
      if (after[k] === undefined) continue;
      if (!(k in before) || before[k] === undefined) out.push({ op: "set", path: path.concat(k), value: after[k] });
      else diffOps(before[k], after[k], path.concat(k), out);
    }
    return out;
  }
  if (stableStringify(before) !== stableStringify(after)) out.push({ op: "set", path: path.slice(), value: after });
  return out;
}

/** Apply ops to a deep copy of state. */
export function applyOps(state, ops) {
  const root = JSON.parse(JSON.stringify(state));
  for (const o of ops || []) {
    if (!o.path.length) { if (o.op === "set") return JSON.parse(JSON.stringify(o.value)); continue; }
    let cur = root;
    for (let i = 0; i < o.path.length - 1; i++) {
      const k = o.path[i];
      if (cur[k] == null || typeof cur[k] !== "object") { if (o.op === "del") { cur = null; break; } cur[k] = {}; }
      cur = cur[k];
    }
    if (!cur) continue;
    const last = o.path[o.path.length - 1];
    if (o.op === "del") delete cur[last]; else cur[last] = JSON.parse(JSON.stringify(o.value));
  }
  return root;
}

/**
 * Scope of a set of ops: the model sub-trees whose change makes the proposal stale.
 * Network edits scope to the storey (storeys/<id>); everything else to its first two keys
 * (constraints/ahus, settings/…). A change on another storey does not stale a routing proposal.
 */
export function scopeOf(ops, extra) {
  const set = new Set(extra || []);
  for (const o of ops || []) {
    const p = o.path;
    if (!p.length) { set.add(""); continue; }
    if (p[0] === "risers") continue;            // risers are re-derived from shafts + network on every solve
    if (p[0] === "storeys" && p.length >= 2) set.add("storeys/" + p[1]);
    else set.add(p.slice(0, Math.min(2, p.length)).join("/"));
  }
  return [...set].sort();
}

export function scopeHash(state, scope) {
  const parts = {};
  for (const s of scope || []) parts[s] = s === "" ? state : getPath(state, s.split("/"));
  return hashState(parts, DERIVED_KEYS);
}

export function summarizeOps(ops) {
  const n = { set: 0, del: 0 }, areas = new Set();
  for (const o of ops || []) { n[o.op] = (n[o.op] || 0) + 1; areas.add(o.path.slice(0, o.path[0] === "storeys" ? 3 : 2).join("/")); }
  return { changes: (ops || []).length, added: n.set, removed: n.del, areas: [...areas].slice(0, 8) };
}

let seq = 0;
export function createProposal(p) {
  const kind = KINDS.includes(p.kind) ? p.kind : "tool";
  return {
    id: p.id || "P" + (++seq).toString().padStart(3, "0"),
    kind,
    summary: String(p.summary || kind),
    ops: p.ops || [],
    scope: p.scope || scopeOf(p.ops || []),
    baseHash: p.baseHash || null,
    status: "pending",
    source: p.source || "jarvis",
    createdAt: p.createdAt || Date.now(),
    decidedAt: null,
    note: null,
    plan: p.plan || null,
    confidence: p.confidence || null,
    meta: p.meta || {}
  };
}

/** Proposal store: one list, pure state transitions. */
export class ProposalStore {
  constructor() { this.items = []; this.listeners = []; }
  on(fn) { this.listeners.push(fn); }
  emit(ev, p) { for (const f of this.listeners) try { f(ev, p); } catch (e) { /* listener errors do not break the store */ } }
  add(p) { const x = p.status ? p : createProposal(p); this.items.push(x); this.emit("add", x); return x; }
  get(id) { return this.items.find(p => p.id === id) || null; }
  list(filter) {
    const f = filter || {};
    return this.items.filter(p => (!f.status || (Array.isArray(f.status) ? f.status.includes(p.status) : p.status === f.status)) && (!f.kind || p.kind === f.kind));
  }
  /** Open = pending, or stale and not yet replaced by a recomputed proposal. */
  open() { return this.items.filter(p => p.status === "pending" || (p.status === "stale" && !(p.meta && p.meta.replacedBy))); }
  /** Re-check every pending proposal against the current state; returns the ones that went stale. */
  refreshStale(hashFor) {
    const went = [];
    for (const p of this.items) {
      if (p.status !== "pending" || !p.baseHash || p.meta.live || p.meta.rebasing) continue;
      if (hashFor(p) !== p.baseHash) { p.status = "stale"; went.push(p); this.emit("stale", p); }
    }
    return went;
  }
  /** Accept: only pending and not stale. apply(p) does the model change (one undo step). */
  accept(id, currentHash, apply) {
    const p = this.get(id);
    if (!p) return { ok: false, error: "no proposal " + id };
    if (p.status === "stale") return { ok: false, stale: true, error: p.id + " is stale – the model changed after it was proposed. Recompute it." };
    if (p.status !== "pending") return { ok: false, error: p.id + " is already " + p.status };
    if (p.baseHash && currentHash != null && currentHash !== p.baseHash && !p.meta.live) {
      p.status = "stale"; this.emit("stale", p);
      return { ok: false, stale: true, error: p.id + " is stale – the model changed after it was proposed. Recompute it." };
    }
    const r = apply ? apply(p) : true;
    if (r === false || (r && r.ok === false)) return { ok: false, error: (r && r.error) || "accept failed" };
    p.status = "accepted"; p.decidedAt = Date.now(); this.emit("accepted", p);
    return { ok: true, proposal: p };
  }
  reject(id, note, discard) {
    const p = this.get(id);
    if (!p) return { ok: false, error: "no proposal " + id };
    if (p.status !== "pending" && p.status !== "stale") return { ok: false, error: p.id + " is already " + p.status };
    if (discard) discard(p);
    p.status = "rejected"; p.note = note || null; p.decidedAt = Date.now(); this.emit("rejected", p);
    return { ok: true, proposal: p };
  }
  /** Close a proposal whose preview was decided elsewhere (old buttons, Esc, Ctrl+Z). */
  settle(id, status, note) {
    const p = this.get(id);
    if (!p || (p.status !== "pending" && p.status !== "stale")) return null;
    p.status = status; p.note = note || p.note; p.decidedAt = Date.now(); p.meta.live = false; this.emit(status, p);
    return p;
  }
  markStale(id) { const p = this.get(id); if (p && p.status === "pending") { p.status = "stale"; this.emit("stale", p); } return p; }
}


// ---- P49: proposal plan (changes / kept / refused), partial accept, confidence, persistence (I37/I43) ----

const SYS_LABEL = { SUP: "ZUL", ETA: "ABL", ODA: "AUL", EHA: "FOL" };
/** Object a JSON op belongs to: one duct, one node, one riser, one setting, one constraints list. */
export function groupKey(path) {
  const p = path || [];
  if (p[0] === "storeys") return p.slice(0, p.length >= 4 && (p[2] === "segs" || p[2] === "nodes") ? 4 : Math.min(p.length, 3)).join("/");
  if (p[0] === "risers") return p.slice(0, 2).join("/");
  if (p[0] === "settings" && p[1] === "plenumMmBy") return p.slice(0, 3).join("/");
  if (p[0] === "constraints" && p[1] === "airQuantities") return p.slice(0, Math.min(p.length, 4)).join("/");
  return p.slice(0, Math.min(p.length, 2)).join("/");
}
function fmtVal(v) {
  if (v == null) return "–";
  if (typeof v === "number") return String(Math.round(v * 1000) / 1000);
  if (typeof v === "string") return v.length > 24 ? v.slice(0, 22) + "…" : v;
  if (Array.isArray(v)) return v.length + " item(s)";
  return "{…}";
}
/** Plain-words name of the object behind a group key, read from the state it lives in. */
export function groupLabel(key, state) {
  const p = key.split("/");
  if (p[0] === "storeys" && p[2] === "segs") {
    const s = getPath(state, p) || {};
    return p[1] + " duct " + p[3] + (s.sys ? " (" + (SYS_LABEL[s.sys] || s.sys) + ")" : "") + (s.hMm || s.dMm ? " " + (s.dMm ? "Ø" + s.dMm : (s.wMm || "") + "×" + s.hMm) : "");
  }
  if (p[0] === "storeys" && p[2] === "nodes") {
    const n = getPath(state, p) || {};
    const k = n.kind === "terminal" ? "terminal" : n.kind === "riser" ? "riser connection" : n.kind || "node";
    return p[1] + " " + k + " " + p[3] + (n.roomNo ? " (room " + n.roomNo + ")" : n.sys ? " (" + (SYS_LABEL[n.sys] || n.sys) + ")" : "");
  }
  if (p[0] === "storeys") return "storey " + p[1] + (p[2] ? " " + p[2] : "");
  if (p[0] === "risers") return "riser " + p[1];
  if (p[0] === "settings" && p[1] === "plenumMmBy") return "ceiling void " + p[2];
  if (p[0] === "settings") return "setting " + p[1];
  if (p[0] === "constraints") return ({ ahus: "AHUs", shafts: "shafts", trunks: "main lines", zones: "zones", roomAssignment: "room → AHU assignment", roomAssignmentEta: "room → AHU assignment (ABL)", designConstraints: "design constraints", airQuantities: "air quantities" }[p[1]] || p[1]) + (p[2] ? " " + p.slice(2).join(" ") : "");
  return key;
}

/**
 * Plan of a proposal made of ops on a base state:
 *   changes: one item per object the proposal really changes (declinable)
 *   kept   : objects in the same scope it leaves alone, ducts only re-sized by the solver, locked ducts
 *   refused: what the proposal could not do (filled by the generator) or the engineer declined, with reason
 */
export function planFromOps(base, ops, opts) {
  const o = opts || {};
  const groups = new Map();
  for (const op of ops || []) {
    const k = groupKey(op.path);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(op);
  }
  const changes = [], derivedOnly = [];
  for (const [key, gops] of groups) {
    const before = getPath(base, key.split("/"));
    const whole = gops.find(x => x.path.join("/") === key);
    let kind = "edit", detail = "";
    if (whole && whole.op === "del") { kind = "remove"; detail = "removed"; }
    else if (whole && before === undefined) { kind = "add"; detail = "new"; }
    else {
      const bits = [];
      let real = 0;
      for (const x of gops) {
        const leaf = x.path[x.path.length - 1];
        if (DERIVED_KEYS.has(leaf) || leaf === "wMm") continue;
        real++;
        if (bits.length < 3) bits.push((x.path.length > key.split("/").length ? x.path.slice(key.split("/").length).join(".") : leaf) + " " + fmtVal(getPath(base, x.path)) + " → " + (x.op === "del" ? "–" : fmtVal(x.value)));
      }
      if (!real) { derivedOnly.push(key); continue; }
      detail = bits.join(", ") + (real > bits.length ? " (+" + (real - bits.length) + ")" : "");
    }
    const after = kind === "add" ? whole.value : null;
    changes.push({ key, kind, label: groupLabel(key, kind === "add" ? wrapPath(key, after) : base), detail });
  }
  const kept = [];
  if (derivedOnly.length) kept.push({ key: "~derived", label: derivedOnly.length + " duct(s) only re-sized by the solver", detail: "a consequence of the change, not part of the proposal" });
  const touched = new Set(changes.map(c => c.key));
  for (const sc of o.scope || []) {
    const sp = sc.split("/");
    if (sp[0] !== "storeys" || sp.length !== 2) continue;
    const st = getPath(base, sp) || {};
    const segs = Object.keys(st.segs || {}), nodes = Object.keys(st.nodes || {});
    const lock = segs.filter(id => { const s = st.segs[id]; return s && (s.sizeLock || s.locked || s.pinned) && !touched.has(sc + "/segs/" + id); });
    const segKept = segs.filter(id => !touched.has(sc + "/segs/" + id)).length, nodeKept = nodes.filter(id => !touched.has(sc + "/nodes/" + id)).length;
    if (segKept || nodeKept) kept.push({ key: sc + "/~rest", label: sp[1] + ": " + segKept + " duct(s), " + nodeKept + " node(s) unchanged" });
    if (lock.length) kept.push({ key: sc + "/~locked", label: sp[1] + ": " + lock.length + " locked / pinned duct(s) kept as they are", detail: lock.slice(0, 6).join(", ") });
  }
  return { changes, kept, refused: (o.refused || []).slice() };
}
function wrapPath(key, v) {
  const p = key.split("/"), root = {};
  let c = root;
  for (let i = 0; i < p.length - 1; i++) c = c[p[i]] = {};
  c[p[p.length - 1]] = v;
  return root;
}

/** Group keys of segs whose end node is missing in state (on every storey). */
function danglingSegs(state) {
  const out = [];
  for (const st of Object.keys((state && state.storeys) || {})) {
    const S = state.storeys[st] || {}, nodes = S.nodes || {};
    for (const id of Object.keys(S.segs || {})) { const s = S.segs[id]; if (s && (!nodes[s.a] || !nodes[s.b])) out.push({ st, id, a: s.a, b: s.b }); }
  }
  return out;
}

/**
 * Accept part of a proposal: drop the ops of the declined objects. Keeps the network whole:
 * a new duct whose new end node was declined is declined too; an old duct the proposal wanted
 * to remove keeps the end nodes it needs. Returns { ops, declined } (declined incl. cascaded keys).
 */
export function partialOps(base, ops, declinedKeys) {
  const declined = new Set(declinedKeys || []);
  const baseNodes = st => (getPath(base, ["storeys", st, "nodes"]) || {});
  for (let guard = 0; guard < 20; guard++) {
    const keep = (ops || []).filter(op => !declined.has(groupKey(op.path)));
    const after = applyOps(base, keep);
    const bad = danglingSegs(after);
    let grew = false;
    for (const d of bad) {
      const segKey = "storeys/" + d.st + "/segs/" + d.id;
      const wasThere = getPath(base, ["storeys", d.st, "segs", d.id]) !== undefined;
      if (!wasThere) { if (!declined.has(segKey)) { declined.add(segKey); grew = true; } continue; }
      for (const n of [d.a, d.b]) {
        const nk = "storeys/" + d.st + "/nodes/" + n;
        if (baseNodes(d.st)[n] && !declined.has(nk)) { declined.add(nk); grew = true; }
      }
    }
    if (!grew) return { ops: keep, declined: [...declined] };
  }
  return { ops: (ops || []).filter(op => !declined.has(groupKey(op.path))), declined: [...declined] };
}

/**
 * Rough confidence of a proposal (0..1 + level + reasons). Deliberately simple: it tells the engineer
 * how much checking the proposal needs, it is not a probability.
 */
export function confidenceOf(p) {
  const reasons = [];
  let s;
  const plan = p.plan || { changes: [], refused: [] };
  const m = p.meta || {};
  switch (p.kind) {
    case "void": s = 0.9; reasons.push("deterministic check: largest duct + insulation + hanger, or the worst crossing"); break;
    case "sizing": s = 0.8; reasons.push("sizing follows the friction / velocity limits of the project rules"); break;
    case "routing": s = 0.85; reasons.push("orthogonal router on the real rooms, shafts and obstacles"); break;
    case "variant": s = 0.7; reasons.push("a design variant: compare it, there is no single right answer"); break;
    case "auto-design": s = 0.65; reasons.push("auto-design from the room data; check flows and positions"); break;
    default: s = 0.6; reasons.push("Jarvis tool calls chosen by the assistant; check the plan");
  }
  const gen = (plan.refused || []).filter(r => r.by !== "engineer");
  const failed = gen.filter(r => r.type === "failed").length, unreach = gen.filter(r => r.type === "unreachable").reduce((a, r) => a + (r.count || 1), 0), other = gen.length - failed - gen.filter(r => r.type === "unreachable").length;
  if (failed) { s -= Math.min(0.4, 0.12 * failed); reasons.push(failed + " part(s) could not be done"); }
  if (unreach) { s -= Math.min(0.25, 0.04 * unreach); reasons.push(unreach + " room(s) not reached"); }
  if (other) { s -= Math.min(0.15, 0.05 * other); reasons.push(other + " other limit(s)"); }
  if (m.dpNotes) { s -= 0.05; reasons.push("pressure drop only estimated on part of the run"); }
  const n = (plan.changes || []).length;
  if (p.kind !== "routing" && p.kind !== "void" && plan.changes && n === 0 && !m.noPlan) { s = Math.min(s, 0.3); reasons.push("no model change found"); }
  if (n > 60 && p.kind !== "routing") { s -= 0.1; reasons.push(n + " objects change at once"); }
  if (typeof m.confidenceHint === "number") { s = (s + m.confidenceHint) / 2; reasons.push("Jarvis' own estimate taken into account"); }
  s = Math.max(0.1, Math.min(0.95, s));
  return { score: Math.round(s * 100) / 100, level: s >= 0.8 ? "high" : s >= 0.55 ? "medium" : "low", reasons };
}

export const SAVE_VERSION = 1;
/** What goes into the project file: every proposal with plan, confidence, decision and note.
    Ops are kept only for open proposals (to accept them later); a preview that was open on screen
    is saved as stale (the preview itself is not in the file) so it can be recomputed. */
export function exportProposals(items, maxDecided = 200) {
  const open = [], decided = [];
  for (const p of items || []) {
    const x = { id: p.id, kind: p.kind, summary: p.summary, status: p.status, source: p.source, createdAt: p.createdAt, decidedAt: p.decidedAt, note: p.note, baseHash: p.baseHash, scope: p.scope, plan: p.plan || null, confidence: p.confidence || null, meta: {} };
    for (const k of ["storey", "mm", "from", "sys", "rtKind", "recompute", "calls", "replaces", "replacedBy", "partial", "type", "nextId", "dpNotes"]) if (p.meta && p.meta[k] !== undefined) x.meta[k] = p.meta[k];
    if (p.meta && p.meta.live && (p.status === "pending" || p.status === "stale")) { x.status = "stale"; x.meta.type = "saved-preview"; x.note = x.note || "was an open preview when the project was saved – recompute it"; }
    if (x.status === "pending" || x.status === "stale") { if (x.meta.type !== "saved-preview") x.ops = p.ops || []; open.push(x); }
    else decided.push(x);
  }
  return { version: SAVE_VERSION, items: open.concat(decided.slice(-maxDecided)).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)) };
}
/** Read proposals back from a project file. Anything unreadable is skipped, never thrown. */
export function importProposals(data) {
  const out = [];
  const list = data && Array.isArray(data.items) ? data.items : Array.isArray(data) ? data : [];
  for (const r of list) {
    if (!r || typeof r !== "object" || typeof r.id !== "string") continue;
    const status = STATUSES.includes(r.status) ? r.status : "stale";
    out.push({
      id: r.id, kind: KINDS.includes(r.kind) ? r.kind : "tool", summary: String(r.summary || r.kind || "proposal"),
      ops: Array.isArray(r.ops) ? r.ops.filter(o => o && Array.isArray(o.path) && (o.op === "set" || o.op === "del")) : [],
      scope: Array.isArray(r.scope) ? r.scope.filter(s => typeof s === "string") : [],
      baseHash: typeof r.baseHash === "string" ? r.baseHash : null, status, source: r.source || "jarvis",
      createdAt: +r.createdAt || Date.now(), decidedAt: r.decidedAt || null, note: r.note || null,
      plan: r.plan && typeof r.plan === "object" ? { changes: Array.isArray(r.plan.changes) ? r.plan.changes : [], kept: Array.isArray(r.plan.kept) ? r.plan.kept : [], refused: Array.isArray(r.plan.refused) ? r.plan.refused : [] } : null,
      confidence: r.confidence && typeof r.confidence.score === "number" ? r.confidence : null,
      meta: Object.assign({}, r.meta && typeof r.meta === "object" ? r.meta : {}, { live: false, restored: true })
    });
  }
  return out;
}
/** Highest numeric id (P007 → 7), so new proposals continue the numbering. */
export function maxSeq(items) { let m = 0; for (const p of items || []) { const n = parseInt(String(p.id).replace(/^\D+/, ""), 10); if (n > m) m = n; } return m; }


/** Move declined change items into refused (by the engineer, with reason). Returns the plan. */
export function declineInPlan(plan, keys, reasons) {
  if (!plan) return plan;
  const set = new Set(keys || []), why = reasons || {};
  const stay = [], moved = [];
  for (const c of plan.changes || []) (set.has(c.key) ? moved : stay).push(c);
  // cascaded keys that were not change items of their own (e.g. a node kept for an old duct)
  plan.changes = stay;
  plan.refused = (plan.refused || []).concat(moved.map(c => ({ key: c.key, label: c.label, detail: c.detail, by: "engineer", reason: why[c.key] || why["*"] || null })));
  return plan;
}
