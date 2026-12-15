// Loads pure calculation functions straight out of the shipped app bundle
// (public/js/*.js) so the tests exercise the real code the browser runs,
// not a re-implementation. The bundle is minified and order-dependent, so we
// extract named top-level functions by brace matching and evaluate them in an
// isolated vm context with the few globals they expect.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export function readRepo(rel) {
  return readFileSync(path.join(ROOT, rel), "utf8");
}

/** Extract "function NAME(...){...}" from minified source (string/regex aware enough for these fns). */
export function extractFunction(src, name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("function " + name + " not found in bundle");
  let i = src.indexOf("{", src.indexOf(")", start));
  let depth = 0;
  let quote = null;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "\x60") {
      quote = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error("unbalanced braces while extracting " + name);
}

let cached = null;

/**
 * Returns the app's duct physics + network solver:
 *  md  - Colebrook–White friction factor λ(Re, Dh, k)
 *  gd  - rectangular duct sizing (width from v_max, R in Pa/m)
 *  TC  - round duct sizing on the DN series
 *  kC  - sizing honouring a segment's locked shape/size
 *  Ml  - storey network solve (flows, sizes, fittings, critical paths, loops)
 */
export function loadAppPhysics() {
  if (cached) return cached;
  const fns = readRepo("public/js/02-vendor-fns-2.js");
  const vendor3 = readRepo("public/js/19-vendor-init-3.js");
  const kf = vendor3.match(/Kf=(\[[0-9e.,]+\])/);
  if (!kf) throw new Error("DN series Kf not found in 19-vendor-init-3.js");
  const names = ["md", "gd", "TC", "kC", "Ml"];
  const code =
    "var wl=function(t,s){return window.JarvisPhys.dyn(t,window.JarvisPhys.rhoFor(null,s))};var Kf=" +
    kf[1] +
    ";\n" +
    names.map((n) => extractFunction(fns, n)).join("\n") +
    "\n;({" +
    names.map((n) => n + ":" + n).join(",") +
    ",wl:wl,Kf:Kf})";
  const g = {
    window: null,
    Math,
    Object,
    Set,
    Map,
    String,
    Number,
    Array,
    JSON,
    Infinity,
    NaN,
  };
  g.window = g;
  const ctx = vm.createContext(g);
  vm.runInContext(readRepo("public/physics/airPhysics.js"), ctx, { filename: "airPhysics.js" });
  cached = vm.runInContext(code, ctx, { filename: "app-physics(extracted)" });
  cached.JarvisPhys = g.JarvisPhys;
  return cached;
}
