// Guards against a merge dropping the 2.5D layering hooks from the minified solver file again:
// Be() must call jmLayers(Us) (ZUL/ABL Z bands), and terminals/risers must use jmCeil()/jmTdz().
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src05 = readFileSync(new URL("../public/js/05-app-network-checks-fns.js", import.meta.url), "utf8");
const src15 = readFileSync(new URL("../public/js/15-app-routing-fns.js", import.meta.url), "utf8");

test("Be() applies the plenum layering after the solve", () => {
  assert.match(src05, /typeof jmLayers=="function"&&jmLayers\(Us\)/);
  assert.match(src15, /function jmLayers\(all\)/);
});

test("terminal drops and 3D ceiling use the layer-aware helpers", () => {
  assert.ok((src05.match(/jmCeil\(\)/g) || []).length >= 3, "jmCeil() used for terminal heights");
  assert.match(src05, /jmTdz\(a\)/);
  assert.match(src05, /Math\.max\(\.02,jz-jc\)/);
});
