// BUG-020: deleting (or adding) an air terminal must re-spread the room's air quantity for that
// air type over the remaining terminals of the same room, so duct flows / sizes / AHU totals follow.
// Root cause: placed terminals carry an explicit flowOverride (room share at placement time). The solver
// only splits the room demand evenly for terminals WITHOUT an override, so deleting one left the others
// at their old share (room under-supplied) and a new terminal (override null) came on top of the old shares.
// The real functions are extracted from public/js/05-app-network-checks-fns.js and run on the KIT AC20 fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, readRepo, extractFunction, loadAppPhysics } from "./helpers/app-extract.mjs";

const FIXTURE = JSON.parse(
  readFileSync(path.join(ROOT, "tests/fixtures/KIT-AC20-variant-C.json"), "utf8"),
);
const P = loadAppPhysics();
const ROOMS = Object.fromEntries(
  FIXTURE.buildingGeo.storeys.map((s) => [s.id, s.block.rooms || []]),
);
const ST = "1.UG"; // Seminarraum 006: 2 ZUL (894 + 895) and 2 ABL (834 + 835) terminals
const src05 = readRepo("public/js/05-app-network-checks-fns.js");
const NAMES = [
  "kcTermSame", "kcTermGroup", "kcTermSplit", "kcTermCarried", "kcTermRebalance",
  "kcTermNote", "kcTermBefore", "kcTermAfterDelete", "kcTermAfterAdd", "kcTermNoteTake", "gI",
];

/** Fresh app-like context over a deep copy of the fixture network of ST. */
function setup() {
  const net = structuredClone(FIXTURE.storeys[ST]);
  const rooms = ROOMS[ST];
  // room demand = what the fixture terminals were placed for (Σ of their overrides per room + air type)
  const demand = {};
  for (const n of Object.values(net.nodes)) {
    if (n.kind !== "terminal") continue;
    const k = n.roomId + "|" + n.sys;
    demand[k] = (demand[k] || 0) + n.flowOverride;
  }
  const ctx = {
    window: {},
    Math, Object, Set, Map, String, Number, Array, JSON,
    G: ST,
    ce: { storeys: { [ST]: net } },
    Q: () => net,
    Us: {},
    $e: { [ST]: { data: { rooms } } },
    bn: rooms,
    z: () => ({}),
    fh: () => {},
    fn: { SUP: { label: "Supply" }, ETA: { label: "Extract" } },
    Et: (_st, room) => ({ qSup: demand[room.id + "|SUP"] || 0, qEta: demand[room.id + "|ETA"] || 0 }),
  };
  vm.createContext(ctx);
  vm.runInContext(NAMES.map((n) => extractFunction(src05, n)).join("\n"), ctx, { filename: "bug020" });
  const solve = () => {
    const roomQ = (rm, sys) => (sys === "SUP" ? ctx.Et(ST, rm).qSup : ctx.Et(ST, rm).qEta);
    ctx.Us[ST] = P.Ml({ settings: FIXTURE.settings, nodes: net.nodes, segs: net.segs, roomQ }, rooms);
    return ctx.Us[ST];
  };
  solve();
  const room = rooms.find((r) => r.no === "006");
  const term = (sys) =>
    Object.values(net.nodes).filter((n) => n.kind === "terminal" && n.roomId === room.id && n.sys === sys);
  const sumQ = (sys) => term(sys).reduce((a, n) => a + ctx.Us[ST].termFlow[n.id].Q, 0);
  return { ctx, net, rooms, room, solve, term, sumQ, demand };
}

test("fixture precondition: placed terminals carry overrides (the reason the solver alone cannot redistribute)", () => {
  const { term } = setup();
  assert.equal(term("SUP").length, 2);
  assert.ok(term("SUP").every((n) => n.flowOverride > 0));
});

test("deleting one of two ZUL terminals gives the remaining one the whole room flow; downstream follows", () => {
  const { ctx, net, solve, term, sumQ, room, demand } = setup();
  const [a, b] = term("SUP");
  const total = demand[room.id + "|SUP"];
  const before = ctx.Us[ST];
  const storeyBefore = Object.values(net.nodes).filter((n) => n.kind === "terminal" && n.sys === "SUP")
    .reduce((s, n) => s + before.termFlow[n.id].Q, 0);
  const segQBefore = Object.values(before.segs).reduce((m, s) => Math.max(m, s.Q || 0), 0);
  ctx.gI(b.id); // the one function every delete path (tool, key, menu, panel, Jarvis) ends in
  solve();
  assert.equal(net.nodes[b.id], undefined);
  assert.equal(net.nodes[a.id].flowOverride, total, "remaining terminal carries the room total");
  assert.equal(ctx.Us[ST].termFlow[a.id].Q, total);
  assert.equal(sumQ("SUP"), total);
  // downstream: storey ZUL total and the largest duct flow are unchanged (nothing lost), the lone branch carries it all
  const storeyAfter = Object.values(net.nodes).filter((n) => n.kind === "terminal" && n.sys === "SUP")
    .reduce((s, n) => s + ctx.Us[ST].termFlow[n.id].Q, 0);
  assert.equal(storeyAfter, storeyBefore);
  assert.ok(Object.values(ctx.Us[ST].segs).reduce((m, s) => Math.max(m, s.Q || 0), 0) >= segQBefore - 1);
  // the other air type of the same room is untouched
  assert.deepEqual(term("ETA").map((n) => n.flowOverride).sort(), [834, 835]);
  assert.match(ctx.window.__kcTermNote, /now carries 1789/);
});

test("three ZUL terminals share the room flow evenly (sum exact, max difference 1)", () => {
  const { ctx, net, term, room, demand } = setup();
  const [a] = term("SUP");
  const id = "N9999";
  net.nodes[id] = { ...net.nodes[a.id], id, flowOverride: null }; // new terminal as the placement tools create it
  ctx.kcTermAfterAdd(id, "Terminal added");
  const q = term("SUP").map((n) => n.flowOverride);
  assert.equal(q.length, 3);
  assert.equal(q.reduce((s, v) => s + v, 0), demand[room.id + "|SUP"]);
  assert.ok(Math.max(...q) - Math.min(...q) <= 1, "even split " + q);
});

test("deleting the last terminal of an air type leaves the room unserved (demand stays) and says so", () => {
  const { ctx, net, solve, term, room, demand } = setup();
  const ids = term("ETA").map((n) => n.id);
  ids.forEach((id) => ctx.gI(id));
  solve();
  assert.equal(term("ETA").length, 0);
  assert.equal(ctx.Et(ST, room).qEta, demand[room.id + "|ETA"], "room demand is unchanged");
  assert.equal(ctx.window.__kcTermLast.unserved, true);
  assert.match(ctx.window.__kcTermNote, /No Extract terminal left in 006 .* 1669 m³\/h is unserved/);
  assert.equal(term("SUP").length, 2, "other air type untouched");
  assert.ok(!Object.values(net.nodes).some((n) => n.kind === "terminal" && n.roomId === room.id && n.sys === "ETA"));
});

test("terminals without override already follow the room demand: nothing is rewritten", () => {
  const { ctx, net, term } = setup();
  term("SUP").forEach((n) => (n.flowOverride = null));
  const [a, b] = term("SUP");
  ctx.gI(b.id);
  assert.equal(net.nodes[a.id].flowOverride, null);
});

test("deleting a non-terminal node does not touch terminal flows", () => {
  const { ctx, net, term } = setup();
  const before = JSON.stringify(term("SUP").map((n) => n.flowOverride));
  const joint = Object.values(net.nodes).find((n) => n.kind === "joint");
  ctx.gI(joint.id);
  assert.equal(JSON.stringify(term("SUP").map((n) => n.flowOverride)), before);
});
