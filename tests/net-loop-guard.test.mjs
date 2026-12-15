// P42 — router NET-LOOP: the S1209 case (KIT AC20 EG) and the re-route replacement.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { breakNewLoops, loopSegments, dropRunFrom } from "../public/routing/netLoopGuard.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures/KIT-AC20-variant-C-routed-p41.json", import.meta.url), "utf8"));
const eg = () => JSON.parse(JSON.stringify(fx.storeys.EG));
function reach(nodes, segs, from) {
  const adj = {}; for (const id in segs) { const s = segs[id]; (adj[s.a] = adj[s.a] || []).push(s.b); (adj[s.b] = adj[s.b] || []).push(s.a); }
  const seen = new Set([from]), st = [from];
  while (st.length) { const u = st.pop(); for (const v of adj[u] || []) if (!seen.has(v)) { seen.add(v); st.push(v); } }
  return seen;
}
// The second run Route storey wrote on the routed EG in the p33/p41 repro: a corridor line at y = 0.75
// that ends on ABL terminals N214 (room 101) and N216 (room 102), which the old run already fed
// (old run: … N1207 → N1273 → flex → N214, … N1277 → flex → N216; S1209 was the piece deleted by hand).
function addSecondRun(E) {
  E.nodes.J1794 = { id: "J1794", kind: "joint", x: -18.75, y: 0.75, sys: "ETA" };
  E.nodes.J1796 = { id: "J1796", kind: "joint", x: -16.55, y: 0.75, sys: "ETA" };
  E.nodes.J1798 = { id: "J1798", kind: "joint", x: -13.55, y: 0.75, sys: "ETA" };
  E.segs.S9795 = { id: "S9795", a: "N214", b: "J1794" };
  E.segs.S9797 = { id: "S9797", a: "J1794", b: "J1796" };
  E.segs.S9799 = { id: "S9799", a: "J1796", b: "J1798" };
  E.segs.S9807 = { id: "S9807", a: "N216", b: "J1798" };
  return { newIds: ["S9795", "S9797", "S9799", "S9807"], prunable: new Set(["J1794", "J1796", "J1798"]) };
}

test("p41 EG is loop-free; the S1209-shaped second run closes a loop", () => {
  const E = eg();
  assert.equal(loopSegments(E.nodes, E.segs).length, 0);
  assert.ok(E.nodes.N214 && E.nodes.N216, "terminals of rooms 101 / 102 exist");
  addSecondRun(E);
  assert.ok(loopSegments(E.nodes, E.segs).length >= 1, "NET-LOOP without the guard");
});

test("guard: the closing piece is dropped, the stub pruned, every terminal still fed", () => {
  const E = eg();
  const before = reach(E.nodes, E.segs, "N9");
  const { newIds, prunable } = addSecondRun(E);
  const r = breakNewLoops(E.nodes, E.segs, newIds, { prunable });
  assert.ok(r.loopsBroken >= 1);
  assert.equal(loopSegments(E.nodes, E.segs).length, 0, "no NET-LOOP after the guard");
  for (const id of ["J1794", "J1796", "J1798"]) assert.ok(!E.nodes[id], id + " pruned (dead end)");
  const after = reach(E.nodes, E.segs, "N9");
  for (const n of before) if (E.nodes[n] && E.nodes[n].kind === "terminal") assert.ok(after.has(n), n + " still fed from the ABL riser");
});

test("guard leaves a fresh tree alone", () => {
  const nodes = { R: { kind: "riser" }, A: { kind: "joint" }, B: { kind: "joint" }, T1: { kind: "terminal" }, T2: { kind: "terminal" } };
  const segs = { S1: { a: "R", b: "A" }, S2: { a: "A", b: "B" }, S3: { a: "B", b: "T1" }, S4: { a: "A", b: "T2" } };
  const r = breakNewLoops(nodes, segs, ["S1", "S2", "S3", "S4"], { prunable: new Set(["A", "B"]) });
  assert.equal(r.loopsBroken, 0); assert.equal(Object.keys(segs).length, 4);
});

test("guard: a loop closed in the middle of a new run prunes both dangling halves", () => {
  const nodes = { R: { kind: "riser" }, A: { kind: "joint" }, T: { kind: "terminal" }, P: { kind: "joint" }, Q: { kind: "joint" } };
  const segs = { S1: { a: "R", b: "A" }, S2: { a: "A", b: "T" } };               // old run R-A-T
  segs.S3 = { a: "R", b: "P" }; segs.S4 = { a: "Q", b: "T" }; segs.S5 = { a: "P", b: "Q" }; // new run R-P-Q-T
  const r = breakNewLoops(nodes, segs, ["S3", "S4", "S5"], { prunable: new Set(["P", "Q"]) });
  assert.equal(loopSegments(nodes, segs).length, 0);
  assert.deepEqual(Object.keys(segs).sort(), ["S1", "S2"]);
  assert.ok(!nodes.P && !nodes.Q);
  assert.ok(r.removedSegs.includes("S5"));
});

test("re-route replaces the zone's old run: dropRunFrom clears the ABL run of SH-1 only", () => {
  const E = eg();
  const supBefore = [...reach(E.nodes, E.segs, "N3")].length;
  const etaTerms = [...reach(E.nodes, E.segs, "N9")].filter(n => E.nodes[n] && E.nodes[n].kind === "terminal");
  assert.ok(etaTerms.length > 0);
  const r = dropRunFrom(E.nodes, E.segs, "N9");
  assert.ok(r.segs > 0 && r.nodes > 0);
  assert.equal(reach(E.nodes, E.segs, "N9").size, 1, "nothing hangs off the ABL riser any more");
  assert.ok(E.nodes.N9, "the riser stays");
  for (const t of etaTerms) assert.ok(E.nodes[t], t + " (terminal) stays for the new run");
  assert.equal([...reach(E.nodes, E.segs, "N3")].length, supBefore, "the ZUL run of the same shaft is untouched");
});

test("app wiring: every router write is guarded and replaces the old run first", () => {
  const boot = readFileSync(new URL("../public/routing/boot.js", import.meta.url), "utf8");
  assert.match(boot, /dropOldRun\(job\)/);
  assert.match(boot, /breakNewLoops\(/);
  for (const n of ["rtAccept", "rrFixAccept", "rrReAccept"]) assert.ok(boot.includes('"' + n + '"'), n);
});
