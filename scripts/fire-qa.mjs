import { chromium } from "playwright";
import { mkdirSync } from "fs";
mkdirSync("/workspace/screenshots", { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (msg) => { if (msg.type() === "error") errors.push("console: " + msg.text()); });
await page.goto("http://127.0.0.1:8080/jarvis.html", { waitUntil: "domcontentloaded", timeout: 30000 });
await page.waitForTimeout(800);
if (await page.$("#jb-ex")) {
  await page.click("#jb-ex");
  await page.waitForSelector("#jb-sum-ok", { timeout: 20000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30000 }),
    page.click("#jb-sum-ok"),
  ]);
  await page.waitForTimeout(1500);
}
await page.waitForFunction(() => window.jarvis && window.__kcFireFindings && window.z, { timeout: 30000 });
await page.evaluate(() => { const d = document.getElementById("startdlg"); if (d) d.remove(); });
const info = await page.evaluate(() => {
  const out = {};
  out.setbtn = !!document.getElementById("setbtn");
  out.settings = !!document.getElementById("settings");
  out.fields = jarvis.v8.fields("room").map((f) => f.k);
  out.shaft = jarvis.v8.fields("shaft").map((f) => f.k);
  out.seg = jarvis.v8.fields("seg").map((f) => f.k);
  out.lim = na(z(), "FIRE-003", "t_max_c");
  out.warm = na(z(), "FIRE-003", "t_warm_air_c");
  out.cyc = na(z(), "FIRE-004", "min_cycles");
  out.clr = na(z(), "HYG-005", "service_clearance_mm");
  out.vel = window.__kcVelFor ? window.__kcVelFor("main") : null;
  out.routeV = z().routeV;
  out.before = __kcFireFindings().map((f) => ({ rule: f.rule, status: f.status, n: (f.items || []).length }));
  const st = ke[0];
  const rec = $e[st];
  if (rec && !rec.data) Nn(rec);
  const rooms = (rec.data.rooms || []).filter((r) => r.pts && r.c && Sn(r.c[0], r.c[1], r.pts) && r.area > 4);
  out.roomN = rooms.length;
  if (rooms.length >= 3) {
    const a = rooms[0], b = rooms[1], same = rooms[2];
    const c = z();
    c.compartments = [{ id: "BA-1", resistanceMin: 90 }, { id: "BA-2", resistanceMin: 30 }];
    c.roomEdits = c.roomEdits || {};
    function put(room, id) {
      const k = ia(st, room);
      c.roomEdits[k] = Object.assign({}, c.roomEdits[k] || {}, { compartmentId: id });
    }
    put(a, "BA-1"); put(b, "BA-2"); put(same, "BA-1");
    const bag = ce.storeys[st];
    bag.nodes.tfireA = { x: a.c[0], y: a.c[1], kind: "joint" };
    bag.nodes.tfireB = { x: b.c[0], y: b.c[1], kind: "joint" };
    bag.nodes.tfireC = { x: a.c[0] + 0.4, y: a.c[1] + 0.2, kind: "joint" };
    bag.segs.tfireS = { a: "tfireA", b: "tfireB" };
    bag.segs.tfireSame = { a: "tfireA", b: "tfireC" };
    if (st !== G) Yt(st);
    Be();
    const crosses = __kcFireCrossings();
    out.crossN = crosses.length;
    out.sameHit = crosses.filter((x) => x.seg === "tfireSame").length;
    out.crossHit = crosses.filter((x) => x.seg === "tfireS").length;
    out.after = __kcFireFindings().map((f) => ({ rule: f.rule, status: f.status, n: (f.items || []).length, sample: (f.items || []).slice(0, 4).map((i) => i.status + " " + i.text) }));
    kcPlaceManual(st, "tfireS", 0.5);
    const man = z().manualDampers[z().manualDampers.length - 1];
    const key = el(man);
    z().damperMeta = z().damperMeta || {};
    z().damperMeta[key] = { trigger_temp_c: out.lim + 20, fire_resistance_min: 30, used_for_operational_control: true, proven_cycles: 10, has_access_opening: false };
    Be();
    out.withDamper = __kcFireFindings().map((f) => ({ rule: f.rule, status: f.status, sample: (f.items || []).filter((i) => (i.text || "").indexOf("tfire") >= 0 || (i.sel === "tfireS")).slice(0, 3).map((i) => i.status + " " + i.text) }));
    z().fireExempt = z().fireExempt || {};
    __kcFireCrossings().filter((x) => x.seg === "tfireS").forEach((x) => { z().fireExempt[x.key] = { on: true, reason: "concept exception", by: "engineer", at: "t" }; });
    delete z().damperMeta[key];
    z().manualDampers = z().manualDampers.filter((m) => m.seg !== "tfireS");
    Be();
    const f1 = __kcFireFindings().filter((f) => f.rule === "FIRE-001")[0];
    out.exempt = { status: f1.status, sample: (f1.items || []).filter((i) => i.sel === "tfireS").map((i) => i.status + " " + i.text) };
    const spec = $i().roomSpecs || ($i().roomSpecs = {});
    spec["legacy"] = { req: "I" };
    out.catIgnoresReq = _d(st, a, z()).own === false;
    out.reqField = jarvis.v8.fields("room").indexOf ? jarvis.v8.fields("room").some((f) => f.k === "req") : null;
  }
  out.oneEach = __kcFireFindings().map((f) => f.rule);
  return out;
});
await page.screenshot({ path: "/workspace/screenshots/fire-check.png" });
console.log(JSON.stringify({ errors, info }, null, 2));
await browser.close();
