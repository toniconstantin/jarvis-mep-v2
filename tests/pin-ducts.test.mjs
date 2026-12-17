// P50 — pinned ducts (I30): pin as a whole object (route, end nodes, size, height), guard, run, rules, solver,
// router hooks (zone re-route, side by side, loop guard) and the app wiring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { snapshot, enforce, runOf, applyPin, pinnedInRunFrom, pinRuleFindings, nodeFixed, fixedNodes } from "../public/pins/core.js";
import { dropRunFrom } from "../public/routing/netLoopGuard.js";
import { separateParallel } from "../public/routing/sideBySide.js";

const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const clone = (v) => JSON.parse(JSON.stringify(v));

// riser r → j1 → j2 → tee j3 → j4 → terminal t1 ; tee j3 → t2
function net() {
  return {
    nodes: { r: { kind: "riser", x: 0, y: 0 }, j1: { kind: "joint", x: 2, y: 0 }, j2: { kind: "joint", x: 4, y: 0 }, j3: { kind: "joint", x: 6, y: 0 },
      j4: { kind: "joint", x: 8, y: 0 }, t1: { kind: "terminal", x: 8, y: 2 }, t2: { kind: "terminal", x: 6, y: 2 } },
    segs: { S1: { id: "S1", a: "r", b: "j1" }, S2: { id: "S2", a: "j1", b: "j2" }, S3: { id: "S3", a: "j2", b: "j3" }, S4: { id: "S4", a: "j3", b: "j4" },
      S5: { id: "S5", a: "j4", b: "t1" }, S6: { id: "S6", a: "j3", b: "t2", sizeLock: 1, wMm: 200, hMm: 150 } },
  };
}
const live = { S2: { shape: "rect", w: 0.4, h: 0.25, dz: 0.12 }, S3: { shape: "round", w: 0.25, d: 0.25, dz: 0.1 }, S6: { shape: "rect", w: 0.3, h: 0.2, dz: 0.1 } };

test("pinning freezes the solved size and height; unpinning gives them back (an own size lock stays)", () => {
  const n = net();
  const r = applyPin(n, ["S2", "S3", "S6", "S9"], true, (id) => live[id], { why: "coordinated", at: "2026-12-16" });
  assert.deepEqual(r.changed, ["S2", "S3", "S6"]);
  assert.deepEqual(r.skipped, ["S9"]);
  assert.equal(n.segs.S2.pinned, 1);
  assert.deepEqual([n.segs.S2.shape, n.segs.S2.wMm, n.segs.S2.hMm, n.segs.S2.pinDz, n.segs.S2.pinSize], ["rect", 400, 250, 0.12, 1]);
  assert.deepEqual([n.segs.S3.shape, n.segs.S3.dMm], ["round", 250]);
  assert.deepEqual([n.segs.S6.wMm, n.segs.S6.hMm, n.segs.S6.pinSize], [200, 150, undefined], "own size lock is not overwritten");
  assert.equal(n.segs.S2.pinWhy, "coordinated");
  assert.equal(applyPin(n, ["S2"], true, (id) => live[id]).changed.length, 0, "already pinned");
  applyPin(n, ["S2", "S6"], false);
  assert.equal(n.segs.S2.pinned, undefined);
  for (const k of ["wMm", "hMm", "shape", "pinDz", "pinSize", "pinWhy"]) assert.equal(n.segs.S2[k], undefined, k);
  assert.deepEqual([n.segs.S6.sizeLock, n.segs.S6.wMm, n.segs.S6.hMm], [1, 200, 150]);
});

test("guard: whatever deleted, moved, resized, lowered or unpinned a pinned duct is put back; other ducts may change", () => {
  const n = net();
  applyPin(n, ["S2"], true, (id) => live[id]);
  const storeys = { EG: n };
  const base = snapshot(storeys);
  assert.deepEqual(Object.keys(base), ["EG|S2"]);
  assert.equal(enforce(storeys, base).length, 0, "nothing changed");
  // an automatic pass: deletes S2 + its joint, moves j2, resizes S3 (free) and S2
  n.segs.S2.wMm = 300; n.nodes.j2.x = 4.4; n.segs.S3.wMm = 999;
  let out = enforce(storeys, base);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].what.sort(), ["moved", "resized"]);
  assert.equal(n.segs.S2.wMm, 400); assert.equal(n.nodes.j2.x, 4);
  assert.equal(n.segs.S3.wMm, 999, "free duct keeps the change");
  delete n.segs.S2; delete n.nodes.j1;
  out = enforce(storeys, base);
  assert.deepEqual(out[0].what, ["deleted", "node deleted"]);
  assert.ok(n.segs.S2 && n.nodes.j1 && n.segs.S2.pinned);
  n.segs.S2.dz = -0.3; delete n.segs.S2.pinned;
  out = enforce(storeys, base);
  assert.ok(out[0].what.includes("lowered") && out[0].what.includes("unpinned"));
  assert.equal(n.segs.S2.dz, undefined); assert.equal(n.segs.S2.pinned, 1);
  n.segs.S4.pinned = 1; // a pin made elsewhere is adopted
  out = enforce(storeys, base);
  assert.deepEqual(out.adopted, ["EG|S4"]);
  assert.ok(nodeFixed(n, "j3") && nodeFixed(n, "j4") && !nodeFixed(n, "t2"));
  assert.deepEqual([...fixedNodes(n)].sort(), ["j1", "j2", "j3", "j4"]);
});

test("run of a duct piece: through plain joints, up to a tee / terminal / riser", () => {
  const n = net();
  assert.deepEqual(runOf(n, "S2"), ["S1", "S2", "S3"]);
  assert.deepEqual(runOf(n, "S5"), ["S4", "S5"]);
  assert.deepEqual(runOf(n, "S6"), ["S6"]);
  assert.deepEqual(runOf(n, "nope"), []);
});

test("zone re-route: pinned ducts of the zone are found; dropRunFrom never drops them", () => {
  const n = net();
  assert.deepEqual(pinnedInRunFrom(n, "r"), []);
  applyPin(n, ["S4"], true, () => null);
  assert.deepEqual(pinnedInRunFrom(n, "r"), ["S4"]);
  const res = dropRunFrom(n.nodes, n.segs, "r");
  assert.deepEqual(Object.keys(n.segs), ["S4"]);
  assert.ok(n.nodes.j3 && n.nodes.j4, "end nodes of the pinned duct stay");
  assert.ok(!n.nodes.j1 && !n.nodes.j2, "free joints go");
  assert.equal(res.segs, 5);
});

test("side by side never moves a pinned ABL run (the free one is moved, a pinned one is reported)", () => {
  const mk = () => ({
    nodes: { a: { kind: "joint", x: 0, y: 0 }, b: { kind: "joint", x: 10, y: 0 }, c: { kind: "joint", x: 0, y: 0.02 }, d: { kind: "joint", x: 10, y: 0.02 } },
    segs: { Z: { a: "a", b: "b" }, E: { a: "c", b: "d" } },
  });
  const sys = (id) => (id === "Z" ? "SUP" : "ETA"), size = () => ({ w: 0.4, h: 0.25 });
  const free = mk();
  const r1 = separateParallel(free.nodes, free.segs, sys, size, {});
  assert.ok(r1.shiftedRuns >= 1 && Math.abs(free.nodes.c.y) > 0.3);
  const pinned = mk(); pinned.segs.E.pinned = 1;
  const before = clone(pinned);
  const r2 = separateParallel(pinned.nodes, pinned.segs, sys, size, {});
  assert.equal(r2.shiftedRuns, 0);
  assert.deepEqual(pinned, before);
  const f = pinRuleFindings(["E"], { parallel: [{ sup: "Z", eta: "E", overlapM: 10, x: 5, y: 0 }], label: (id) => "ABL " + id });
  assert.equal(f[0].rule, "PIN-SBS");
});

test("Toni's rules against pins: PIN-HEIGHT, PIN-STACK, PIN-SBS are reported, nothing when the pin agrees", () => {
  assert.deepEqual(pinRuleFindings(["A"], { dz: { A: 0.1 }, dzFree: { A: 0.11 }, clashes: [], parallel: [] }), []);
  const f = pinRuleFindings(["A", "B"], { dz: { A: 0.0, B: 0.2 }, dzFree: { A: 0.15, B: 0.1 }, clashes: [{ sup: "A", eta: "X" }], parallel: [] });
  assert.deepEqual(f.map((x) => x.rule), ["PIN-HEIGHT", "PIN-STACK"]);
  assert.equal(f[0].items.length, 2);
  assert.match(f[0].items[0].text, /150 mm lower/);
  assert.deepEqual(pinRuleFindings([], { dz: {}, dzFree: {} }), []);
});

test("KIT AC20: the solver keeps a pinned duct's section when the sizing rule changes, free ducts re-size", () => {
  const P = loadAppPhysics();
  const FX = JSON.parse(read("tests/fixtures/KIT-AC20-variant-C-routed-p41.json"));
  const st = "EG", rooms = (FX.buildingGeo.storeys.find((s) => s.id === st).block.rooms) || [];
  const N = clone(FX.storeys[st]);
  const solve = (settings) => P.Ml({ settings, nodes: N.nodes, segs: N.segs }, rooms);
  const U0 = solve(FX.settings);
  const ids = Object.keys(U0.segs).filter((id) => U0.segs[id].shape !== "round" && U0.segs[id].Q > 800 && !N.segs[id].sizeLock && !N.segs[id].flex);
  assert.ok(ids.length > 5);
  const pin = ids[0];
  applyPin(N, [pin], true, (id) => ({ shape: U0.segs[id].shape, w: U0.segs[id].w, h: U0.segs[id].h, dz: U0.segs[id].dz }));
  const slow = { ...FX.settings, vmax: (+FX.settings.vmax || 5) * 0.6 };
  const U1 = solve(slow);
  assert.equal(Math.round(U1.segs[pin].w * 1000), Math.round(U0.segs[pin].w * 1000), "pinned width");
  assert.equal(Math.round(U1.segs[pin].h * 1000), Math.round(U0.segs[pin].h * 1000), "pinned height");
  const grew = ids.slice(1).filter((id) => U1.segs[id].w * U1.segs[id].h > U0.segs[id].w * U0.segs[id].h + 1e-6).length;
  assert.ok(grew > 0, "free ducts re-size for the lower velocity");
});

test("app wiring: guard in Be, pinned = size-locked, refusals, panel, plan marker, Jarvis tools, module loaded", () => {
  const nc = read("public/js/05-app-network-checks-fns.js");
  assert.match(nc, /function Be\(t=\{\}\)\{try\{window\.jmPinGuard&&jmPinGuard\(\)\}/);
  assert.match(nc, /jmPinDeco\(zt,p,a\)/);
  assert.match(nc, /\(ve\.type==="seg"\|\|ve\.type==="node"\)&&Rx\(ve\)/, "delete refuses a pinned duct / fixed node");
  assert.match(nc, /segs\[0\]\.pinned\|\|segs\[1\]\.pinned/, "collinear merge leaves pinned pieces");
  assert.match(read("public/js/02-vendor-fns-2.js"), /U\.sizeLock\|\|U\.locked\|\|U\.pinned\)\?kC/);
  assert.match(read("public/js/12-app-rooms-categories-fns.js"), /function Rx\(t\)\{[^}]*t\.type==="seg"/);
  const rt = read("public/js/15-app-routing-fns.js");
  assert.match(rt, /function rrFixStart[^\n]*if\(seg\.pinned\)/);
  assert.match(rt, /function rrReStart[^\n]*pinned duct\(s\)/);
  assert.match(rt, /s\.pinned&&s\.pinDz!=null\?\+s\.pinDz-sh/);
  assert.match(rt, /jmPinLayers\(st,U,raw,res,sh,plen\)/);
  assert.match(read("public/js/11-app-terminals-ahu-fns.js"), /jmPinProps\(t\)/);
  const rb = read("public/routing/boot.js");
  assert.match(rb, /pinnedRouteInput\(N, rid/, "Route storey gives the router the zone's pinned run (P51)");
  assert.match(rb, /if \(pinRefuse\(job\)\) return null;/, "a zone is refused only when no connection to its pins is possible");
  assert.match(read("public/proposals/boot.js"), /type: "pinned"/);
  const jt = read("public/jarvis-tools.js");
  assert.match(jt, /pin_ducts: \{/); assert.match(jt, /get_pinned: \{/); assert.match(jt, /Pinned ducts \(I30, get_pinned\)/);
  assert.match(read("public/jarvis.html"), /<script type="module" src="pins\/boot\.js\?v=\d+"><\/script>/);
});
