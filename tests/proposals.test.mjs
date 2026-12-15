// P42 — unified proposal object (roadmap 2.4, I43): ops, hashes, stale check, store transitions.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { diffOps, applyOps, scopeOf, scopeHash, hashState, stableStringify, createProposal, ProposalStore, summarizeOps } from "../public/proposals/core.js";

const base = () => ({ nextId: 10, storeys: { EG: { segs: { S1: { a: "N1", b: "N2", hMm: 250, w: 0.4, h: 0.25 } }, nodes: { N1: { x: 0 }, N2: { x: 1 } } }, OG: { segs: {}, nodes: {} } }, constraints: { ahus: [{ id: "AHU-1" }], corrections: [] }, risers: { R1: { q: 100 } } });

test("diffOps + applyOps reproduce the proposed state", () => {
  const a = base(), b = base();
  b.storeys.EG.segs.S1.hMm = 200; b.storeys.EG.segs.S2 = { a: "N2", b: "N3" }; delete b.storeys.EG.nodes.N1; b.nextId = 12;
  const ops = diffOps(a, b);
  assert.deepEqual(applyOps(a, ops), b);
  assert.equal(stableStringify(applyOps(a, ops)), stableStringify(b));
  assert.deepEqual(a, base(), "applyOps does not touch its input");
  const s = summarizeOps(ops);
  assert.equal(s.changes, ops.length);
  assert.ok(s.removed >= 1 && s.added >= 2);
});

test("scope: network edits scope to the storey, risers are derived and left out", () => {
  const a = base(), b = base();
  b.storeys.EG.segs.S1.hMm = 200; b.risers.R1.q = 120;
  assert.deepEqual(scopeOf(diffOps(a, b)), ["storeys/EG"]);
});

test("stale check ignores other storeys and solver-written sizes, catches real edits", () => {
  const a = base(), sc = ["storeys/EG"], h0 = scopeHash(a, sc);
  const other = base(); other.storeys.OG.segs.S9 = { a: "X", b: "Y" };
  assert.equal(scopeHash(other, sc), h0, "edit on another storey: not stale");
  const solved = base(); solved.storeys.EG.segs.S1.w = 0.5; solved.storeys.EG.segs.S1.h = 0.2; solved.storeys.EG.segs.S1.dz = 0.1;
  assert.equal(scopeHash(solved, sc), h0, "solver re-sizing: not stale");
  const moved = base(); moved.storeys.EG.nodes.N2.x = 1.3;
  assert.notEqual(scopeHash(moved, sc), h0, "engineer moved a node: stale");
  assert.equal(hashState({ b: 1, a: 2 }), hashState({ a: 2, b: 1 }), "key order does not matter");
});

test("store: pending → accepted applies once; stale blocks accept; reject keeps the note", () => {
  const st = new ProposalStore();
  let model = base();
  const after = base(); after.storeys.EG.segs.S1.hMm = 200;
  const ops = diffOps(model, after), scope = scopeOf(ops);
  const p = st.add(createProposal({ id: "P1", kind: "sizing", summary: "flatter duct", ops, scope, baseHash: scopeHash(model, scope) }));
  assert.equal(p.status, "pending");
  let applied = 0;
  const r = st.accept("P1", scopeHash(model, scope), x => { model = applyOps(model, x.ops); applied++; });
  assert.equal(r.ok, true); assert.equal(applied, 1); assert.equal(model.storeys.EG.segs.S1.hMm, 200);
  assert.equal(st.accept("P1", null, () => applied++).ok, false, "cannot accept twice");

  const q = st.add(createProposal({ id: "P2", kind: "tool", summary: "x", ops, scope, baseHash: scopeHash(base(), scope) }));
  const edited = base(); edited.storeys.EG.nodes.N1.x = 5;
  assert.deepEqual(st.refreshStale(p2 => scopeHash(edited, p2.scope)).map(x => x.id), ["P2"]);
  assert.equal(q.status, "stale");
  const blocked = st.accept("P2", scopeHash(edited, scope), () => applied++);
  assert.equal(blocked.ok, false); assert.equal(blocked.stale, true); assert.equal(applied, 1);
  assert.equal(st.open().length, 1, "stale proposals stay open until replaced");
  q.meta.replacedBy = "P3";
  assert.equal(st.open().length, 0, "a recomputed proposal hides the stale one");

  st.add(createProposal({ id: "P4", kind: "routing", summary: "route" }));
  const rj = st.reject("P4", "keep the corridor free");
  assert.equal(rj.ok, true); assert.equal(st.get("P4").status, "rejected"); assert.equal(st.get("P4").note, "keep the corridor free");
});

test("a hash mismatch at accept time turns a pending proposal stale instead of applying it", () => {
  const st = new ProposalStore();
  st.add(createProposal({ id: "P1", kind: "tool", summary: "x", baseHash: "aaaa0000" }));
  const r = st.accept("P1", "bbbb1111", () => { throw new Error("must not apply"); });
  assert.equal(r.stale, true); assert.equal(st.get("P1").status, "stale");
});

test("app wiring: panel module loaded, Jarvis tools propose and never accept by default", () => {
  const html = readFileSync(new URL("../public/jarvis.html", import.meta.url), "utf8");
  assert.match(html, /proposals\/boot\.js/);
  const tools = readFileSync(new URL("../public/jarvis-tools.js", import.meta.url), "utf8");
  for (const n of ["list_proposals", "accept_proposal", "reject_proposal", "recompute_proposal"]) assert.ok(tools.includes(n + ": {"), n);
  assert.ok(!/accept: bool\("accept the result/.test(tools), "route_storey has no accept switch for the LLM");
  assert.match(tools, /a\._autoAccept !== true/);
});
