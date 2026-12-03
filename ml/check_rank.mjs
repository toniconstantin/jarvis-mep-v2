/* Compare the browser feature maths and ONNX scorer with the Python export. */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
require(join(here, "../public/rank-core.js"));
const core = globalThis.RankCore;
const check = JSON.parse(readFileSync(join(here, "data/check.json"), "utf8"));
const onnx = readFileSync(join(here, "../public/models/route-ranker.onnx"));
const model = core.parseOnnx(onnx);

let bad = 0;
const rows = [];
for (const c of check.cases) {
  const feat = core.featuresOf(c.pts, c.ctx);
  for (const k of check.features_order) {
    const d = Math.abs((feat[k] || 0) - c.features[k]);
    if (d > 1e-6) {
      bad++;
      console.error("feature", k, feat[k], c.features[k]);
    }
  }
  rows.push(core.vector(feat));
}
const scores = core.scoreRows(model, rows);
check.cases.forEach((c, i) => {
  const d = Math.abs(scores[i] - c.score);
  if (d > 1e-4) {
    bad++;
    console.error("score", scores[i], c.score);
  }
});
if (!model.nodes.length) bad++;
if (bad) {
  console.error("failed", bad);
  process.exit(1);
}
console.log("ok", check.cases.length, "scores", scores.map((s) => s.toFixed(4)).join(" "));
