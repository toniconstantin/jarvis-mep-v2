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


// ---- P49: plan, partial accept, confidence, saved with the project ----
import { planFromOps, partialOps, confidenceOf, exportProposals, importProposals, maxSeq, declineInPlan, groupKey } from "../public/proposals/core.js";

const net = () => ({ storeys: { EG: { segs: { S1: { a: "N1", b: "N2", wMm: 400, hMm: 250, w: 0.4, h: 0.25 }, S2: { a: "N2", b: "N3", hMm: 200, sizeLock: true }, S3: { a: "N3", b: "N4", hMm: 200 } },
  nodes: { N1: { kind: "riser", sys: "SUP", x: 0 }, N2: { kind: "joint", x: 1 }, N3: { kind: "joint", x: 2 }, N4: { kind: "terminal", roomNo: "117", sys: "SUP", x: 3 } } }, OG: { segs: {}, nodes: {} } }, settings: { vmax: 4 }, constraints: {} });

test("plan: one item per changed object, solver re-sizing and untouched objects listed as kept", () => {
  const a = net(), b = net();
  b.storeys.EG.segs.S1.hMm = 200;                                   // engineer-visible edit
  b.storeys.EG.segs.S3.w = 0.3; b.storeys.EG.segs.S3.h = 0.2;       // solver consequence only
  b.storeys.EG.nodes.N5 = { kind: "terminal", roomNo: "118", sys: "SUP", x: 4 };
  b.storeys.EG.segs.S9 = { a: "N3", b: "N5", hMm: 160 };
  const ops = diffOps(a, b), pl = planFromOps(a, ops, { scope: scopeOf(ops) });
  const keys = pl.changes.map(c => c.key).sort();
  assert.deepEqual(keys, ["storeys/EG/nodes/N5", "storeys/EG/segs/S1", "storeys/EG/segs/S9"]);
  const s1 = pl.changes.find(c => c.key.endsWith("S1"));
  assert.equal(s1.kind, "edit"); assert.match(s1.detail, /hMm 250 → 200/); assert.match(s1.label, /EG duct S1/);
  const n5 = pl.changes.find(c => c.key.endsWith("N5"));
  assert.equal(n5.kind, "add"); assert.match(n5.label, /terminal N5 \(room 118\)/);
  assert.ok(pl.kept.some(k => /only re-sized by the solver/.test(k.label)), "S3 re-size is a consequence");
  assert.ok(pl.kept.some(k => /locked/.test(k.label) && /S2/.test(k.detail)), "locked S2 kept");
  assert.ok(pl.kept.some(k => /EG: 2 duct\(s\), 4 node\(s\) unchanged/.test(k.label)), JSON.stringify(pl.kept));
  assert.deepEqual(pl.refused, []);
  assert.equal(groupKey(["storeys", "EG", "segs", "S1", "hMm"]), "storeys/EG/segs/S1");
});

test("partial accept: a declined new node takes its new duct with it, a kept old duct keeps its nodes", () => {
  const a = net(), b = net();
  b.storeys.EG.segs.S1.hMm = 200;
  b.storeys.EG.nodes.N5 = { kind: "terminal", x: 4 }; b.storeys.EG.segs.S9 = { a: "N3", b: "N5" };
  delete b.storeys.EG.segs.S3; delete b.storeys.EG.nodes.N4;
  const ops = diffOps(a, b);
  const r1 = partialOps(a, ops, ["storeys/EG/nodes/N5"]);
  const s1 = applyOps(a, r1.ops);
  assert.ok(r1.declined.includes("storeys/EG/segs/S9"), "new duct to the declined node is declined too");
  assert.equal(s1.storeys.EG.segs.S1.hMm, 200, "the rest is applied");
  assert.equal(s1.storeys.EG.segs.S9, undefined); assert.equal(s1.storeys.EG.nodes.N5, undefined);
  const r2 = partialOps(a, ops, ["storeys/EG/segs/S3"]);               // keep the old duct S3
  const s2 = applyOps(a, r2.ops);
  assert.ok(s2.storeys.EG.segs.S3 && s2.storeys.EG.nodes.N4, "its end node N4 stays as well");
  assert.ok(r2.declined.includes("storeys/EG/nodes/N4"));
  for (const st of [s1, s2]) for (const sg of Object.values(st.storeys.EG.segs)) assert.ok(st.storeys.EG.nodes[sg.a] && st.storeys.EG.nodes[sg.b], "no dangling duct");
});

test("declined items move to refused with the engineer's reason", () => {
  const pl = { changes: [{ key: "job:SUP:Z1", label: "ZUL · SH-1 run" }, { key: "job:ETA:Z1", label: "ABL · SH-1 run" }], kept: [], refused: [{ key: "x", label: "Flur 117", by: "jarvis", type: "failed", reason: "no route" }] };
  declineInPlan(pl, ["job:ETA:Z1"], { "job:ETA:Z1": "ABL goes through the corridor ceiling instead" });
  assert.deepEqual(pl.changes.map(c => c.key), ["job:SUP:Z1"]);
  const r = pl.refused.find(x => x.by === "engineer");
  assert.equal(r.label, "ABL · SH-1 run"); assert.equal(r.reason, "ABL goes through the corridor ceiling instead");
});

test("confidence: deterministic checks high, failed / unreached parts lower it, empty tool previews low", () => {
  assert.equal(confidenceOf({ kind: "void", plan: { changes: [{}], refused: [] } }).level, "high");
  const ok = confidenceOf({ kind: "routing", plan: { changes: [{}, {}], refused: [] } });
  const bad = confidenceOf({ kind: "routing", plan: { changes: [{}], refused: [{ by: "jarvis", type: "failed" }, { by: "jarvis", type: "unreachable", count: 3 }] } });
  assert.equal(ok.level, "high"); assert.ok(bad.score < ok.score - 0.2); assert.ok(bad.reasons.some(r => /could not be done/.test(r)) && bad.reasons.some(r => /3 room/.test(r)));
  const declinedOnly = confidenceOf({ kind: "routing", plan: { changes: [{}], refused: [{ by: "engineer", reason: "no" }] } });
  assert.equal(declinedOnly.score, ok.score, "what the engineer declined does not lower Jarvis' confidence");
  assert.equal(confidenceOf({ kind: "tool", plan: { changes: [], kept: [], refused: [] } }).level, "low");
});

test("saved with the project: open ones keep ops, decided ones keep plan + note, open previews come back stale", () => {
  const items = [
    { id: "P001", kind: "sizing", summary: "flatter", status: "rejected", note: "keep 250 mm", ops: [{ op: "set", path: ["a"], value: 1 }], plan: { changes: [{ key: "k", label: "duct" }], kept: [], refused: [] }, confidence: { score: 0.8, level: "high", reasons: [] }, meta: {} },
    { id: "P002", kind: "void", summary: "void", status: "pending", ops: [{ op: "set", path: ["settings", "plenumMmBy", "EG"], value: 400 }], scope: ["settings/plenumMmBy/EG"], baseHash: "abcd1234", meta: { type: "parked", storey: "EG", mm: 400 } },
    { id: "P007", kind: "routing", summary: "Route storey EG", status: "pending", meta: { live: true, type: "rt", recompute: { fn: "rsStart", args: { storey: "EG" } }, planSig: "x" } },
    { id: "P003", kind: "routing", summary: "part", status: "accepted", meta: { partial: { accepted: 1, declined: 1 } }, note: "ABL: corridor", plan: { changes: [], kept: [], refused: [{ by: "engineer", reason: "corridor" }] } }
  ];
  const file = JSON.parse(JSON.stringify(exportProposals(items)));
  assert.equal(file.version, 1);
  const back = importProposals(file);
  const by = Object.fromEntries(back.map(p => [p.id, p]));
  assert.equal(by.P001.status, "rejected"); assert.equal(by.P001.note, "keep 250 mm"); assert.equal(by.P001.ops.length, 0, "decided: no ops in the file");
  assert.equal(by.P001.plan.changes[0].label, "duct"); assert.equal(by.P001.confidence.level, "high");
  assert.equal(by.P002.status, "pending"); assert.equal(by.P002.ops.length, 1); assert.equal(by.P002.baseHash, "abcd1234");
  assert.equal(by.P007.status, "stale", "an open preview is not in the file: recompute"); assert.equal(by.P007.meta.recompute.fn, "rsStart"); assert.equal(by.P007.meta.live, false);
  assert.equal(by.P003.meta.partial.declined, 1); assert.equal(by.P003.plan.refused[0].reason, "corridor");
  assert.ok(back.every(p => p.meta.restored));
  assert.equal(maxSeq(back), 7);
});

test("loading an old project or garbage never throws", () => {
  assert.deepEqual(importProposals(undefined), []);
  assert.deepEqual(importProposals(null), []);
  assert.deepEqual(importProposals({ items: [null, 3, "x", { id: 5 }] }), []);
  const one = importProposals({ items: [{ id: "P9", status: "weird", kind: "nope", ops: [{ op: "x" }, { op: "set", path: ["a"], value: 1 }] }] });
  assert.equal(one[0].status, "stale"); assert.equal(one[0].kind, "tool"); assert.equal(one[0].ops.length, 1);
});

test("app wiring: proposals saved in projectForSave / localStorage blob, read back in the loader; partial accept tool", () => {
  const io = readFileSync(new URL("../public/js/07-app-project-io-fns.js", import.meta.url), "utf8");
  const draw = readFileSync(new URL("../public/js/06-app-editor-draw-fns.js", import.meta.url), "utf8");
  assert.match(io, /function jmProposalsOut\(\)/); assert.match(io, /function jmProposalsIn\(e\)/);
  assert.match(io, /Object\.assign\(o,jmProposalsOut\(\)\);return stampFace\(o\)/, "projBlob (autosave, checkpoints)");
  assert.match(draw, /\.\.\.jmProposalsOut\(\)\}\}/, "projectForSave / file save");
  assert.match(draw, /delete e\.decisionSnapshots;jmProposalsIn\(e\);/, "loader");
  const tools = readFileSync(new URL("../public/jarvis-tools.js", import.meta.url), "utf8");
  assert.match(tools, /decline: \{ type: "array"/);
  const boot = readFileSync(new URL("../public/proposals/boot.js", import.meta.url), "utf8");
  for (const n of ["exportState", "importState", "refreshPlan"]) assert.ok(boot.includes(n + ","), n);
});
