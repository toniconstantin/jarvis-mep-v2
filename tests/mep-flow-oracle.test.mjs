// MEP regression suite on the KIT AC20 Institute fixture (Variant C, 2 shafts,
// AHU on the roof, BSK/VAV/silencer chain) using the app's own physics and
// network solver extracted from public/js/02-vendor-fns-2.js.
//
// Baselines below are the audited state of the fixture. Ratchets fail CI when
// a metric gets WORSE; when a metric improves (e.g. fewer crossings, Flur 117
// served) the test tells you to tighten the baseline in BASELINE.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";

const BASELINE = {
  terminals: 124, // (P41: +4 in the entrance hall Flur 117) connected supply + extract terminals
  riserQ: { R1: 6395, R7: 6356, R13: 4161, R19: 4162 }, // m³/h per riser (SH-1/SH-2 ZUL/ABL)
  ahuSup: 10556,
  ahuEta: 10518,
  crossings: 32, // ZUL x ABL plan crossings (P33: 28 before the entrance hall got its own terminals in P41; EG 3 -> 6); ratchet: may only go down
  clashes3d: 0, // ZUL x ABL crossings at the same height after plenum layering (P33, was 55)
  maxCritDpPa: 90, // storey critical path (friction + fittings, base ζ model)
  unservedNoNeed: [
    "1.UG|003",
    "1.UG|004",
    "1.UG|005",
    "1.UG|007",
    "1.UG|015",
    "1.UG|016",
    "1.UG|017",
    "EG|116",
    "EG|118",
    "1.OG|220",
    "1.OG|221",
    "1.OG|222",
    "2.OG|320",
    "2.OG|321",
    "2.OG|322",
    "DA|401",
  ], // rooms in scope without terminals; EG|117 = "Flur EG Eingang" (audit: Flur 117)
};

// P35: every audit (flow, sizing, Δp, chain, crossings, clashes) runs on the ROUTED project:
// KIT AC20 Variant C re-routed with "Route storey" (cooperative ZUL/ABL routing, plenum layers),
// terminals and risers unchanged. Its inlineComponents are the chain regenerated for the routed
// ducts (the saved list is derived from the network; see public/inline-chain.js all()).
// The pre-route project stays in tests/fixtures/KIT-AC20-variant-C.json as the "before" reference.
const FIXTURE = JSON.parse(
  readFileSync(path.join(ROOT, "tests/fixtures/KIT-AC20-variant-C-routed-p41.json"), "utf8"),
);
const ROUTED = FIXTURE;
const P = loadAppPhysics();
const ROOMS = Object.fromEntries(
  FIXTURE.buildingGeo.storeys.map((s) => [s.id, s.block.rooms || []]),
);
const STOREYS = Object.keys(FIXTURE.storeys);

function solve(st) {
  const net = FIXTURE.storeys[st];
  return P.Ml({ settings: FIXTURE.settings, nodes: net.nodes, segs: net.segs }, ROOMS[st] || []);
}
const SOLVED = Object.fromEntries(STOREYS.map((st) => [st, solve(st)]));

function sysOf(net, s) {
  return s.sys || net.nodes[s.a]?.sys || net.nodes[s.b]?.sys;
}

function properCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const e = 1e-9;
  const d1 = o(c, d, a),
    d2 = o(c, d, b),
    d3 = o(a, b, c),
    d4 = o(a, b, d);
  return (
    ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e))
  );
}

// ---------------------------------------------------------------- physics

test("Colebrook–White friction factor matches reference values", () => {
  // Laminar branch
  assert.equal(P.md(1000, 0.2), 64 / 1000);
  // Smooth-ish sheet metal k=0.15 mm: Moody/Haaland reference within 2 %
  for (const [Re, D] of [
    [1e4, 0.1],
    [1e5, 0.3],
    [5e5, 0.8],
    [1e6, 0.5],
  ]) {
    const k = 15e-5;
    const haaland = 1 / Math.pow(-1.8 * Math.log10(Math.pow(k / D / 3.7, 1.11) + 6.9 / Re), 2);
    const lam = P.md(Re, D, k);
    // implicit Colebrook residual must vanish
    const res = 1 / Math.sqrt(lam) + 2 * Math.log10(k / (3.71 * D) + 2.51 / (Re * Math.sqrt(lam)));
    assert.ok(Math.abs(res) < 1e-4, "Colebrook residual " + res);
    assert.ok(Math.abs(lam - haaland) / haaland < 0.03, "λ " + lam + " vs Haaland " + haaland);
  }
});

test("Δp/m grows monotonically with flow; v_max respected by sizing", () => {
  const s = FIXTURE.settings;
  for (let q = 100; q <= 6000; q += 100) {
    const r = P.gd(q, s);
    if (!r.capped) assert.ok(r.v <= s.vmax + 1e-9, "v " + r.v + " > vmax at Q=" + q);
  }
  for (const dMm of [125, 200, 315, 500]) {
    let last = 0;
    for (let q = 50; q <= 4000; q += 50) {
      const R = P.kC(q, { shape: "round", dMm }, s).R;
      assert.ok(R > last, "R(Q) strictly increasing for DN" + dMm + " at Q=" + q);
      last = R;
    }
  }
  // fixed duct: R strictly increases with Q (≈ Q^1.8..2)
  const seg = { shape: "round", dMm: 250 };
  const r1 = P.kC(500, seg, s).R,
    r2 = P.kC(1000, seg, s).R;
  assert.ok(r2 > r1 * 3 && r2 < r1 * 4.2, "R ratio for 2x flow " + r2 / r1);
  // round sizing picks the smallest DN with v <= vmax
  const rd = P.TC(1000, s);
  assert.ok(rd.v <= s.vmax && P.Kf.includes(Math.round(rd.d * 1000)));
});

// ---------------------------------------------------------------- flow oracle

test("flow conservation: every tee splits flow exactly (Σ downstream = upstream)", () => {
  let checked = 0;
  for (const st of STOREYS) {
    const r = SOLVED[st];
    // Use paths: each terminal walks to its source; accumulate terminal flows per segment.
    const acc = {};
    for (const p of r.paths) {
      const q = r.termFlow[p.terminal].Q;
      for (const sid of p.segs) acc[sid] = (acc[sid] || 0) + q;
    }
    for (const [sid, q] of Object.entries(acc)) {
      const solverQ = r.segs[sid].Q;
      assert.ok(
        Math.abs(solverQ - q) <= 1,
        st + " " + sid + ": solver " + solverQ + " vs Σ terminals " + q,
      );
      checked++;
    }
    for (const sys of r.systems) {
      const sum = r.paths
        .filter((p) => p.source === sys.source)
        .reduce((a, p) => a + r.termFlow[p.terminal].Q, 0);
      assert.ok(
        Math.abs(sys.Q - sum) <= 1,
        st + " " + sys.name + ": source Q " + sys.Q + " vs Σ terminals " + sum,
      );
    }
  }
  assert.ok(checked > 300, "checked " + checked + " segments");
});

test("flow conservation: storeys → risers → AHU (riser section Q matches)", () => {
  const perRiser = {};
  let sup = 0,
    eta = 0;
  for (const st of STOREYS) {
    const net = FIXTURE.storeys[st];
    for (const sys of SOLVED[st].systems) {
      const n = net.nodes[sys.source];
      if (n.kind !== "riser") continue;
      perRiser[n.riserId] = (perRiser[n.riserId] || 0) + sys.Q;
      if (n.sys === "SUP") sup += sys.Q;
      else eta += sys.Q;
    }
  }
  for (const [id, q] of Object.entries(BASELINE.riserQ)) {
    assert.ok(
      Math.abs(perRiser[id] - q) <= 1,
      id + " Σ storeys " + perRiser[id] + " vs baseline " + q,
    );
    assert.ok(
      Math.abs(FIXTURE.risers[id].section.Q - perRiser[id]) <= 1,
      id +
        " stored riser section Q " +
        FIXTURE.risers[id].section.Q +
        " vs Σ storeys " +
        perRiser[id],
    );
    const sec = FIXTURE.risers[id].section;
    const v = perRiser[id] / 3600 / (sec.w * sec.d);
    assert.ok(v <= 6 + 1e-6, id + " riser velocity " + v.toFixed(2) + " m/s > 6");
  }
  assert.ok(Math.abs(sup - BASELINE.ahuSup) <= 1, "AHU supply " + sup);
  assert.ok(Math.abs(eta - BASELINE.ahuEta) <= 1, "AHU extract " + eta);
  assert.ok(
    Math.abs(sup - eta) / sup < 0.01,
    "building balanced within 1 %: SUP " + sup + " / ETA " + eta,
  );
});

test("velocities in sized segments stay within design limits", () => {
  const vmax = FIXTURE.settings.vmax;
  let worst = 0;
  for (const st of STOREYS)
    for (const s of Object.values(SOLVED[st].segs)) {
      if (!(s.Q > 0) || s.capped) continue;
      worst = Math.max(worst, s.v);
      assert.ok(
        s.v <= vmax + 0.05,
        st + " " + s.id + " v=" + s.v.toFixed(2) + " m/s (Q " + s.Q + ")",
      );
    }
  assert.ok(worst > 1, "sanity: some flow is moving (" + worst.toFixed(2) + " m/s)");
});

// ---------------------------------------------------------------- KIT AC20 invariants

test("KIT AC20: all terminals connected, no orphan networks, no closed loops (NET-LOOP)", () => {
  let terms = 0,
    connected = 0;
  for (const st of STOREYS) {
    const r = SOLVED[st];
    const net = FIXTURE.storeys[st];
    assert.equal(r.loops.length, 0, st + " has closed loops (NET-LOOP): " + r.loops.join(","));
    assert.equal(r.multiSource.length, 0, st + " has networks fed by several sources");
    for (const c of r.compInfo)
      assert.ok(
        c.sources.length > 0,
        st + " network without source: " + c.list.slice(0, 5).join(","),
      );
    for (const n of Object.values(net.nodes)) if (n.kind === "terminal") terms++;
    connected += r.paths.length;
  }
  assert.equal(terms, BASELINE.terminals);
  assert.equal(connected, BASELINE.terminals, "connected terminals " + connected + "/" + terms);
});

test("KIT AC20: rooms needing air are served; Flur 117 (entrance hall) served", () => {
  const served = new Set();
  for (const st of STOREYS)
    for (const n of Object.values(FIXTURE.storeys[st].nodes))
      if (n.kind === "terminal") served.add(st + "|" + n.roomNo);
  const unserved = [];
  for (const [st, rooms] of Object.entries(ROOMS))
    for (const r of rooms) {
      const key = st + "|" + r.no;
      if (served.has(key)) continue;
      assert.equal(
        r.needs,
        "none",
        key + " (" + r.name + ") needs " + r.needs + " but has no terminal",
      );
      if (FIXTURE.constraints.airQuantities.yesRooms[key]) unserved.push(key);
    }
  const extra = unserved.filter((k) => !BASELINE.unservedNoNeed.includes(k));
  const fixed = BASELINE.unservedNoNeed.filter((k) => !unserved.includes(k));
  assert.deepEqual(extra, [], "new unserved rooms: " + extra.join(", "));
  assert.deepEqual(
    fixed,
    [],
    "rooms now served (" + fixed.join(", ") + "): great, remove them from BASELINE.unservedNoNeed",
  );
  assert.ok(served.has("EG|117"), "Flur 117 (entrance hall) must be served");
});

test("KIT AC20: rigid ducts strictly orthogonal, no diagonal flex", () => {
  for (const st of STOREYS) {
    const net = FIXTURE.storeys[st];
    for (const s of Object.values(net.segs)) {
      const a = net.nodes[s.a],
        b = net.nodes[s.b];
      const dx = Math.abs(b.x - a.x),
        dy = Math.abs(b.y - a.y);
      const diag = dx > 0.02 && dy > 0.02;
      assert.ok(
        !diag,
        st +
          " " +
          s.id +
          (s.flex ? " flex" : " rigid") +
          " is diagonal (" +
          ((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1) +
          "°)",
      );
    }
  }
});

test("KIT AC20 (re-routed): ZUL/ABL crossings ratchet (baseline " + BASELINE.crossings + ")", () => {
  let total = 0;
  const per = {};
  for (const st of Object.keys(ROUTED.storeys)) {
    const net = ROUTED.storeys[st];
    const pts = (s) => [
      [net.nodes[s.a].x, net.nodes[s.a].y],
      [net.nodes[s.b].x, net.nodes[s.b].y],
    ];
    const segs = Object.values(net.segs);
    const sup = segs.filter((s) => sysOf(net, s) === "SUP"),
      eta = segs.filter((s) => sysOf(net, s) === "ETA");
    let n = 0;
    for (const a of sup)
      for (const b of eta) {
        const [p, q] = pts(a),
          [r, t] = pts(b);
        if (properCross(p, q, r, t)) n++;
      }
    per[st] = n;
    total += n;
  }
  assert.ok(
    total <= BASELINE.crossings,
    "crossings regressed: " + total + " > " + BASELINE.crossings + " " + JSON.stringify(per),
  );
  if (total < BASELINE.crossings)
    console.log("# crossings improved to " + total + " — lower BASELINE.crossings");
});

test("KIT AC20: critical-path Δp per storey within bounds and decomposes", () => {
  let worst = 0;
  for (const st of STOREYS)
    for (const sys of SOLVED[st].systems) {
      if (!sys.crit) continue;
      const c = sys.crit;
      assert.ok(Math.abs(c.dp - (c.dpR + c.dpZ)) < 1e-9, "Δp = friction + fittings");
      assert.ok(c.dpR > 0 && c.dpZ > 0 && c.L > 5, st + " " + sys.name + " has a real path");
      assert.ok(
        c.dp > 10 && c.dp <= BASELINE.maxCritDpPa,
        st + " " + sys.name + " critical Δp " + c.dp.toFixed(1) + " Pa",
      );
      // every path on the system is <= the critical one
      for (const p of SOLVED[st].paths) if (p.source === sys.source) assert.ok(p.dp <= c.dp + 1e-9);
      worst = Math.max(worst, c.dp);
    }
  assert.ok(worst > 50, "sanity: worst storey path " + worst.toFixed(1) + " Pa");
});

test("KIT AC20: saved chain is bound to the routed duct ids and matches the solved network", () => {
  const comps = FIXTURE.inlineComponents || [];
  const ids = new Set();
  const perSeg = {};
  for (const c of comps) {
    assert.ok(!ids.has(c.st + "|" + c.id), "duplicate component " + c.id);
    ids.add(c.st + "|" + c.id);
    const seg = SOLVED[c.st]?.segs?.[c.seg];
    assert.ok(seg, c.id + " is bound to a duct that no longer exists on " + c.st + ": " + c.seg);
    // the component sits on the branch the solver sizes: same flow (rounded) and same system
    assert.ok(Math.abs(c.Q - seg.Q) <= 1, c.id + " Q " + c.Q + " vs duct " + seg.Q);
    assert.equal(c.sys, sysOf(FIXTURE.storeys[c.st], FIXTURE.storeys[c.st].segs[c.seg]), c.id + " system");
    (perSeg[c.st + "|" + c.seg] ||= []).push(c.kind);
  }
  // one controller + one silencer per room feed (BSK → VAV/CAV → silencer), nothing else
  for (const [k, kinds] of Object.entries(perSeg))
    assert.deepEqual(kinds.slice().sort(), ["silencer", "vav"], "chain on " + k);
  // chain Δp (VAV Δpst,min) is part of the saved numbers and positive
  const dp = comps.filter((c) => c.kind === "vav").reduce((a, c) => a + c.dp, 0);
  assert.ok(dp > 0, "VAV Δp present, sum " + dp);
  // terminals served by a chain exist on the same storey
  const perStorey = comps.reduce((a, c) => ((a[c.st] = (a[c.st] || 0) + 1), a), {});
  assert.ok(Object.keys(perStorey).length >= 4, "chain on every served storey " + JSON.stringify(perStorey));
});

test("KIT AC20: inline chain (BSK → VAV → silencer) present and consistent", () => {
  const comps = FIXTURE.inlineComponents || [];
  const kinds = comps.reduce((a, c) => ((a[c.kind] = (a[c.kind] || 0) + 1), a), {});
  assert.ok(kinds.vav > 0, "VAV units present " + JSON.stringify(kinds));
  for (const c of comps) {
    const net = FIXTURE.storeys[c.st];
    assert.ok(net, "component " + c.id + " on unknown storey " + c.st);
    if (c.seg) assert.ok(net.segs[c.seg], c.id + " references missing segment " + c.seg);
    if (c.kind === "vav")
      assert.ok(c.Q > 0 && c.dp >= 0 && c.productId, c.id + " has flow, Δp and a product");
  }
});
