import { chromium } from "playwright";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("http://127.0.0.1:8080/jarvis.html", { waitUntil: "domcontentloaded" });
await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
await page.reload({ waitUntil: "domcontentloaded" });
await page.click("#jb-ex");
await page.waitForSelector("#jb-sum-ok", { timeout: 20000 });
await Promise.all([
  page.waitForNavigation({ waitUntil: "domcontentloaded" }),
  page.click("#jb-sum-ok"),
]);
await page.waitForFunction(() => window.z && window.Sv, { timeout: 30000 });
await page.evaluate(() => { const d = document.getElementById("startdlg"); if (d) d.remove(); Zl("2d"); kv(); });
await page.waitForTimeout(400);
async function probe(label, dx, dy) {
  const info = await page.evaluate(({ dx, dy }) => {
    Vt("duct");
    Ba = false;
    Vi = "";
    window.__ductLen = null;
    const x0 = -4, y0 = 1;
    const a = jarvis.toScreen(x0, y0);
    const b = jarvis.toScreen(x0 + dx, y0 + dy);
    return { a, b, x0, y0 };
  }, { dx, dy });
  await page.mouse.click(info.a[0], info.a[1]);
  await page.mouse.move(info.b[0], info.b[1]);
  const got = await page.evaluate(({ dx, dy }) => {
    const last = Jt && Jt.last;
    const end = $y && $y.end;
    const mouse = Nt({ clientX: ks.clientX, clientY: ks.clientY }, Xt());
    const sdx = end && last ? end.x - last.x : null;
    const sdy = end && last ? end.y - last.y : null;
    const mdx = mouse && last ? mouse.x - last.x : null;
    const mdy = mouse && last ? mouse.y - last.y : null;
    const dot = sdx != null && mdx != null ? sdx * mdx + sdy * mdy : null;
    const box = document.getElementById("angbox");
    return {
      last, end, mouse, sdx, sdy, mdx, mdy, dot,
      screenEnd: end ? jarvis.toScreen(end.x, end.y) : null,
      ang: box ? box.innerText.replace(/\s+/g, " ") : "",
      kind: $y && $y.kind, tg: $y && $y.endTg && $y.endTg.type,
      corner: $y && $y.corner || null,
    };
  }, { dx, dy });
  console.log(label, JSON.stringify({ click: info, got }));
}
await probe("right", 6, 0.4);
await probe("left", -6, 0.3);
await probe("up", 0.3, 6);
await probe("down", 0.2, -6);
await page.mouse.move(700, 400);
await page.keyboard.type("4");
const typed = await page.evaluate(() => {
  const last = Jt && Jt.last, end = $y && $y.end;
  const mouse = ks ? Nt(ks, Xt()) : null;
  const sdx = end && last ? +(end.x - last.x).toFixed(3) : null;
  const sdy = end && last ? +(end.y - last.y).toFixed(3) : null;
  const mdx = mouse && last ? +(mouse.x - last.x).toFixed(3) : null;
  const mdy = mouse && last ? +(mouse.y - last.y).toFixed(3) : null;
  return { sdx, sdy, mdx, mdy, dot: sdx != null ? +(sdx * mdx + sdy * mdy).toFixed(2) : null, L: sdx != null ? +Math.hypot(sdx, sdy).toFixed(3) : null, vi: Vi, ang: (document.getElementById("angbox") || {}).innerText };
});
console.log("typed", JSON.stringify(typed));
console.log("errors", errors);
await browser.close();
