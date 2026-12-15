// Air density and per-fitting zeta (public/physics/airPhysics.js) + their effect in the network solver.
import test from "node:test";
import assert from "node:assert/strict";
import { loadAppPhysics } from "./helpers/app-extract.mjs";

const P = loadAppPhysics();
const J = P.JarvisPhys;

test("rho: 20 C / 0 m = 1.204, falls with temperature and altitude", () => {
  assert.ok(Math.abs(J.rhoAir(20, 0) - 1.204) < 0.003);
  assert.ok(J.rhoAir(40, 0) < J.rhoAir(20, 0));
  assert.ok(J.rhoAir(20, 1000) < 1.09 && J.rhoAir(20, 1000) > 1.05);
  assert.ok(Math.abs(J.rhoFor({ airTempSup: 15 }, "SUP") - 1.225) < 0.003, "ISA 15 C");
});

test("supply and extract can use different temperatures", () => {
  const st = { airTempSup: 18, airTempEta: 26 };
  assert.ok(J.rhoFor(st, "SUP") > J.rhoFor(st, "ETA"));
  assert.equal(J.rhoFor(st, "ODA"), J.rhoFor(st, "SUP"));
});

test("bend zeta: grows with angle, falls with r/d, flat ducts lose more", () => {
  const z = (a, rd, o) => J.bendZeta(a, Object.assign({ rd, shape: "rect", w: 0.4, h: 0.4 }, o));
  assert.ok(z(45, 0.75) < z(90, 0.75) && z(90, 0.75) < z(180, 0.75));
  assert.ok(z(90, 0.5) > z(90, 1.0) && z(90, 1.0) > z(90, 2.0));
  assert.ok(z(90, 0.75, { w: 1.6, h: 0.25 }) > z(90, 0.75));
  assert.ok(Math.abs(J.bendZeta(90, { rd: 1, shape: "round" }) - 0.22) < 0.01, "ASHRAE-style round 90 deg r/D=1");
});

test("tee zeta: branch about 1, straight small, converging branch lower", () => {
  assert.ok(J.teeZeta("branch", 0.3) > 0.8 && J.teeZeta("branch", 0.3) < 1.2);
  assert.ok(J.teeZeta("straight", 0.9) < 0.1);
  assert.ok(J.teeZeta("straight", 0.2) > J.teeZeta("straight", 0.9));
  assert.ok(J.teeZeta("branch", 0.3, true) < J.teeZeta("branch", 0.3, false));
});

test("transitions only above 20 % area change; expansion costs more than contraction per area ratio", () => {
  const a = { w: 0.4, h: 0.25, shape: "rect", v: 4 }, b = { w: 0.42, h: 0.25, shape: "rect", v: 4 };
  assert.equal(J.transition(a, b, false), null);
  const big = { w: 0.8, h: 0.25, shape: "rect", v: 2 };
  const c = J.transition(a, big, false); // supply: parent big -> child small = contraction
  assert.equal(c.kind, "contraction");
  const e = J.transition(big, a, false); // parent small -> child big = expansion
  assert.equal(e.kind, "expansion");
  assert.ok(e.zeta > c.zeta);
});

test("solver: friction and fitting dp respond to density; fittings listed per path", () => {
  const nodes = { S: { id: "S", kind: "source", x: 0, y: 0, sys: "SUP" }, J: { id: "J", kind: "joint", x: 5, y: 0 }, T: { id: "T", kind: "terminal", x: 5, y: 5, sys: "SUP", roomNo: "1" } };
  const segs = { A: { id: "A", a: "S", b: "J" }, B: { id: "B", a: "J", b: "T" } };
  const base = { vmax: 5, rmax: 2, ductH: 0.25, minW: 0.1, step: 0.05, maxW: 2, k: 0.00015, specFlow: 0 };
  const rooms = [{ id: "R1", no: "1", area: 20 }];
  nodes.T.roomId = "R1"; nodes.T.flowOverride = 1000;
  const run = (st) => P.Ml({ settings: st, nodes, segs }, rooms);
  const n1 = run(base), n2 = run(Object.assign({}, base, { altitudeM: 2000 }));
  const c1 = n1.systems[0].crit, c2 = n2.systems[0].crit;
  assert.ok(c1.fit.length >= 1 && c1.fit[0].type === "bend");
  assert.ok(c2.dp < c1.dp, "thin air at 2000 m lowers dp");
  const legacy = run(Object.assign({}, base, { zetaModel: "const", zetaBend: 0.3 }));
  assert.ok(legacy.systems[0].crit.dpZ > 0);
});
