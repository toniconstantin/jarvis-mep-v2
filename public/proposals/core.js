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
      if (p.status !== "pending" || !p.baseHash || p.meta.live) continue;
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
