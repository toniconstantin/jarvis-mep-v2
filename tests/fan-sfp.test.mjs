// Fan duty point + SFP: pure core (public/fan/fanCore.js) and the KIT AC20 fixture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadAppPhysics } from "./helpers/app-extract.mjs";
import { sfpClass, hrClass, computeAhuFan, defaultSectionDp, DEFAULTS } from "../public/fan/fanCore.js";

// default AHU chain of the app (J3 / g$ in public/js/11-app-terminals-ahu-fns.js)
const mk = (list, p) => list.map((t) => ({ t, id: p + "_" + t }));
const SUP = mk(["damper", "filter1", "hr", "heater", "cooler", "fan", "silencer", "filter2"], "d");
const ETA = mk(["filterE", "hr", "fanE"], "e");

test("SFP class boundaries (DIN EN 16798-3)", () => {
  const cases = [[0, 1], [499, 1], [500, 2], [749, 2], [750, 3], [1249, 3], [1250, 4], [1999, 4], [2000, 5], [2999, 5], [3000, 6], [4499, 6], [4500, 7], [9000, 7]];
  for (const [v, c] of cases) assert.equal(sfpClass(v), c, "SFP " + v);
  assert.equal(sfpClass(NaN), null);
});

test("heat recovery class from efficiency (EN 13053)", () => {
  assert.equal(hrClass(0.8), "H1");
  assert.equal(hrClass(0.72), "H2");
  assert.equal(hrClass(0.6), "H5");
  assert.equal(hrClass(0.4), "H6");
});

test("P = V·Δp/η, SFP = Δp/η, combined = flow-weighted mean, limit with allowances", () => {
  const r = computeAhuFan({
    type: "SUP+ETA", faceV: 2.25, hr: "rotor", hrEta: 0.75, cfg: {},
    sup: { Q: 7200, crit: { dp: 100 }, sections: SUP, labels: {} },
    eta: { Q: 3600, crit: { dp: 80 }, sections: ETA, labels: {} },
  });
  for (const f of [r.sup, r.eta]) {
    assert.ok(Math.abs(f.dpTotal - (f.extTotal + f.intTotal)) < 1e-9);
    assert.ok(Math.abs(f.P - (f.V * f.dpTotal) / f.eta) < 1e-6);
    assert.ok(Math.abs(f.sfp - f.dpTotal / f.eta) < 1e-6);
  }
  assert.ok(Math.abs(r.sfp - (r.sup.P + r.eta.P) / (r.sup.V + r.eta.V)) < 1e-6);
  assert.equal(r.limit, 2000 + 300, "SFP 4 + HR class H1/H2 allowance");
  assert.equal(r.scope, true);
  // gas + HEPA raise the limit and add Δp on the supply side
  const g = computeAhuFan({ type: "SUP+ETA", faceV: 2.25, hr: "rotor", hrEta: 0.75, cfg: { gas: true, hepa: true },
    sup: { Q: 7200, crit: { dp: 100 }, sections: SUP, labels: {} }, eta: { Q: 3600, crit: { dp: 80 }, sections: ETA, labels: {} } });
  assert.equal(g.limit, 2000 + 300 + 300 + 1000);
  assert.ok(g.sup.intTotal > r.sup.intTotal + 500);
  assert.equal(g.eta.intTotal, r.eta.intTotal);
});

test("overrides, reserve, face velocity scaling and failing case", () => {
  const base = { type: "SUP+ETA", hr: "plate", hrEta: 0.6, sup: { Q: 5000, crit: { dp: 60 }, sections: SUP, labels: {} }, eta: { Q: 5000, crit: { dp: 60 }, sections: ETA, labels: {} } };
  const a = computeAhuFan({ ...base, faceV: 2.25, cfg: {} });
  const b = computeAhuFan({ ...base, faceV: 3, cfg: {} });
  assert.ok(b.sup.intTotal > a.sup.intTotal, "higher face velocity, higher internal Δp");
  const f1 = a.sup.int.find((l) => l.key === "sup:d_filter1");
  const o = computeAhuFan({ ...base, faceV: 2.25, cfg: { dp: { "sup:d_filter1": f1.pa + 100 } } });
  assert.ok(Math.abs(o.sup.intTotal - a.sup.intTotal - 100) < 1e-9);
  const r0 = computeAhuFan({ ...base, faceV: 2.25, cfg: { ext: { reservePct: 0 } } });
  assert.ok(r0.sup.extTotal < a.sup.extTotal);
  assert.equal(a.hr.cls, "H5");
  assert.equal(a.limit, 2000, "no HR allowance below H2");
  const bad = computeAhuFan({ ...base, faceV: 2.25, cfg: { eta: { sup: 0.25, eta: 0.25 } } });
  assert.equal(bad.pass, false);
  assert.ok(bad.sfpClass >= 5);
  const only = computeAhuFan({ ...base, type: "SUP", faceV: 2.25, cfg: {} });
  assert.equal(only.eta, null);
  assert.equal(only.scope, false, "GEG scope needs supply + extract");
});

test("defaults are sensible German practice values", () => {
  assert.equal(defaultSectionDp({ t: "filter1" }), 150);
  assert.equal(defaultSectionDp({ t: "filter2", cls: "ePM1 80 %" }), 200);
  assert.equal(defaultSectionDp({ t: "filterE", cls: "ePM10 60 %" }), 100);
  assert.equal(defaultSectionDp({ t: "fan" }), null);
  assert.equal(DEFAULTS.etaFallback, 0.6);
});

// ---------------------------------------------------------------- KIT AC20

const FIXTURE = JSON.parse(readFileSync(path.join(ROOT, "tests/fixtures/KIT-AC20-variant-C.json"), "utf8"));
const P = loadAppPhysics();
const ROOMS = Object.fromEntries(FIXTURE.buildingGeo.storeys.map((s) => [s.id, s.block.rooms || []]));

test("KIT AC20: duty point per fan from the solver's critical path", () => {
  const crit = { SUP: 0, ETA: 0 };
  const flow = { SUP: 0, ETA: 0 };
  for (const st of Object.keys(FIXTURE.storeys)) {
    const net = FIXTURE.storeys[st];
    const r = P.Ml({ settings: FIXTURE.settings, nodes: net.nodes, segs: net.segs }, ROOMS[st] || []);
    for (const sys of r.systems) {
      if (net.nodes[sys.source].kind !== "riser") continue;
      const k = net.nodes[sys.source].sys;
      flow[k] += sys.Q;
      if (sys.crit) crit[k] = Math.max(crit[k], sys.crit.dp);
    }
  }
  assert.ok(Math.abs(flow.SUP - 10106) <= 1 && Math.abs(flow.ETA - 10107) <= 1);
  assert.ok(crit.SUP > 30 && crit.SUP < 120 && crit.ETA > 30 && crit.ETA < 120, JSON.stringify(crit));
  const r = computeAhuFan({
    type: "SUP+ETA", faceV: 2.25, hr: "rotor", hrEta: 0.75, cfg: {},
    sup: { Q: flow.SUP, crit: { dp: crit.SUP }, sections: SUP, labels: {} },
    eta: { Q: flow.ETA, crit: { dp: crit.ETA }, sections: ETA, labels: {} },
  });
  assert.ok(r.sup.sfp > r.eta.sfp, "supply side has filters F7/F9 + coils, extract has less");
  assert.ok(r.sup.sfpClass >= 3 && r.sup.sfpClass <= 4, "supply SFP " + r.sup.sfp);
  assert.ok(r.eta.sfpClass >= 1 && r.eta.sfpClass <= 3, "extract SFP " + r.eta.sfp);
  assert.ok(r.sfp > r.eta.sfp && r.sfp < r.sup.sfp, "flow-weighted mean lies between the two fans");
  assert.equal(r.pass, true, "SFP-002 passes with defaults on KIT (" + Math.round(r.sfp) + " W/(m³/s))");
  assert.ok(r.P > 4000 && r.P < 9000, "total fan power " + r.P + " W");
});
