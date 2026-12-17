// P51 — lowering the project max velocity re-sizes the free ducts (point 4 of the PR #25 review).
// Root cause: sizeSection cached by the duty velocity only; the project vmax (which caps it in sizeLimits) was not in
// the cache key, so after lowering it every free duct got its old cached section back. Plus: sizes the app writes
// itself are marked autoSize and follow a change of the limits (route-phases.js); engineer / pinned / flex stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readRepo, extractFunction } from "./helpers/app-extract.mjs";

function loadSizing() {
  const s13 = readRepo("public/js/13-app-air-calc-fns.js"), s02 = readRepo("public/js/02-vendor-fns-2.js");
  const names = ["sizeHyd", "sizeHydRound", "sizeLimits", "roundMaxOf", "sizeSectionRaw", "sizeSection"];
  const extra = ["sizeRect", "sizeRound", "isBranchOpt"].filter((n) => s13.includes("function " + n + "("));
  const code = "var DN_SERIES=[100,125,160,200,250,315,400,500,630];\n" + extractFunction(s02, "md") + "\n" + names.concat(extra).map((n) => extractFunction(s13, n)).join("\n") + "\n;({sizeSection:sizeSection})";
  const g = { Math, Object, Map, Set, String, Number, Array, JSON, Infinity, NaN, ce: { settings: { vmax: 5, rmax: 2, step: 0.05, maxW: 2, k: 1.5e-4 } } };
  g.window = g;
  const ctx = vm.createContext(g);
  return { ...vm.runInContext(code, ctx), g };
}

test("lowering the project max velocity gives a bigger section (no stale cache)", () => {
  const { sizeSection, g } = loadSizing();
  const opt = { vmax: 4, duty: "dist", _duty: "dist" };
  const a = sizeSection(1817, opt);
  g.ce.settings.vmax = 2.5;
  const b = sizeSection(1817, opt);
  const area = (s) => (s.shape === "round" ? Math.PI * (s.d || s.w) ** 2 / 4 : s.w * s.h);
  assert.ok(area(b) > area(a) + 1e-6, "section grows: " + JSON.stringify([a.w, a.h, b.w, b.h]));
  assert.ok(b.v <= 2.5 + 1e-6, "v " + b.v);
  g.ce.settings.vmax = 5;
  const c = sizeSection(1817, opt);
  assert.equal(area(c).toFixed(4), area(a).toFixed(4), "back to the old size when the limit goes back");
});

test("route-phases: written sizes are autoSize and follow the limits; locked / pinned / flex are left alone", () => {
  const rp = readRepo("public/route-phases.js");
  assert.match(rp, /origin: "jarvis",\s*autoSize: 1,/);
  assert.match(rp, /function isAutoSize\(s\) \{\s*if \(!s \|\| s\.flex \|\| sizeLocked\(s\)\) return false;/);
  assert.match(rp, /function sizeLocked\(s\) \{\s*return !!\(s && \(s\.sizeLock \|\| s\.locked \|\| s\.pinned \|\| s\.manual\)\);/);
  assert.match(rp, /if \(resizeAutoOnLimits\(\)\)/, "settle re-sizes when the limits change");
  assert.match(rp, /limitProj !== p\.storeys\) \{ limitSig = sig;/, "no resize when a project is loaded");
});
