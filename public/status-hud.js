/* Quiet status strip, one icon size, delayed tooltips, label overlap cull.
   The engineer designs. Jarvis only previews. Nothing is applied here. */
(function () {
  if (!window.__BUILDING) return;
  const PHASE = { setup: "Setup", main: "Mains", dist: "Distribution", branch: "Branches" };
  const STEP = { s0: "Scope", s1: "Geometry", rq: "Requirements", b: "Air", s4: "System", d: "AHU", e: "Shafts", f: "Mains", g: "Routing", h: "Checks", s7: "Later" };
  const IC = {
    scope: '<path d="M4 7h16v12H4z"/><path d="M8 7V5h8v2"/>',
    phase: '<path d="M5 6h14M5 12h10M5 18h7"/>',
    step: '<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    storey: '<path d="M4 18h16M4 13h16M4 8h16"/>',
    view: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.2"/>',
    sel: '<path d="M5 4l6 14 2-6 6-2z"/>',
    find: '<circle cx="12" cy="12" r="7"/><path d="M12 8v5M12 16h.01"/>',
    prev: '<path d="M5 8h14v9H5z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
  };
  function svg(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${IC[name]}</svg>`;
  }
  function J() { return window.jarvis || window.__jarvisApi || null; }
  function css() {
    if (document.getElementById("qhud-css")) return;
    const s = document.createElement("style");
    s.id = "qhud-css";
    s.textContent = `
#qhud{position:fixed;left:8px;right:8px;bottom:0;z-index:26;height:32px;display:flex;align-items:stretch;gap:2px;padding:0 4px;background:rgba(255,255,255,.94);border:1px solid #e1e6ec;border-bottom:0;border-radius:10px 10px 0 0;box-shadow:0 -2px 10px rgba(20,40,70,.06);font:11px/1.1 system-ui,sans-serif;color:#1b2430}
#qhud button{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:6px;border:0;background:transparent;color:inherit;padding:0 6px;border-radius:8px;cursor:pointer;font:inherit}
#qhud button svg{width:20px;height:20px;flex:none}
#qhud button span{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:1px}
#qhud button i{font-style:normal;color:#8a94a3;font-size:9px;letter-spacing:.04em;text-transform:uppercase}
#qhud button b{font-weight:700;font-size:12px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#qhud button:hover{background:#f3f6fa}
#qhud button.qbad b{color:#e5484d}
#qhud button.qwarn b{color:#a16207}
#qhud button.qidle{color:#8a94a3}
#qhud button.qidle b{font-weight:600}
#qtip{position:fixed;z-index:80;max-width:280px;background:#1b2430;color:#fff;font:12px/1.3 system-ui,sans-serif;padding:4px 8px;border-radius:6px;pointer-events:none;white-space:nowrap}
#toolbar{position:fixed!important;left:50%!important;right:auto!important;top:auto!important;bottom:40px!important;transform:translateX(-50%)!important;display:flex!important;flex-wrap:wrap!important;align-items:center!important;justify-content:center!important;gap:2px!important;width:max-content!important;max-width:calc(100vw - 180px)!important;height:auto!important;padding:3px 4px!important;z-index:44!important;overflow:visible}
#toolbar .tool{width:auto!important;min-width:0!important;flex-direction:row!important;align-items:center!important;gap:4px!important;padding:4px 8px!important;border-radius:8px!important}
#toolbar .tool svg{display:none!important}
#toolbar .tool span,#toolbar .tool kbd{display:inline!important}
#toolbar .tool span{font-size:12px!important;font-weight:650!important;white-space:nowrap!important}
#toolbar .tool kbd{position:static!important;margin-left:2px!important;font-size:10px!important;padding:0 3px!important}
#toolbar .tool.rec{box-shadow:inset 0 0 0 2px #0d6e86!important;background:#e7f6fb!important;color:#0d6e86!important}
#toolbar .tool.rec.active{background:#0d6e86!important;color:#fff!important}
#toolbar .sep{width:1px;align-self:stretch;margin:3px 3px;background:#e1e6ec;flex:none}
body.jopen #toolbar{left:50%!important;right:auto!important;width:max-content!important;max-width:max(280px,calc(100vw - 900px))!important;transform:translateX(-50%)!important;justify-content:center!important;flex-wrap:wrap!important;overflow:visible!important}
body.jopen #concept,body.jopen #props{left:174px!important;max-height:calc(100vh - 168px)!important}
body.jopen.roomsopen #concept,body.jopen.roomsopen #props,body.roomsopen.propson #props{max-height:calc(100vh - max(44vh, 260px) - 168px)!important}
#dock button.ib svg,#top button.ib svg{width:20px;height:20px}
#jbubble{bottom:46px!important}
#rtbar{bottom:48px!important}
#cdwhy{top:58px!important;left:12px!important;bottom:auto!important;right:auto!important;transform:none!important;z-index:40!important;max-width:min(480px,calc(100vw - 180px))!important}
#rtbar.qflash{outline:2px solid #18B6D6}
body.wheel-on #storeys:not([data-userpos]){bottom:48px}
`;
    document.head.appendChild(s);
  }
  function ensure() {
    css();
    if (document.getElementById("qhud")) return;
    const el = document.createElement("div");
    el.id = "qhud";
    const items = [
      ["scope", "Scope", "Scope of work"],
      ["phase", "Phase", "Phase"],
      ["step", "Step", "Step"],
      ["storey", "Storey", "Storey"],
      ["view", "View", "Plan / 3D · O"],
      ["sel", "Sel", "Selection"],
      ["find", "Findings", "Findings"],
      ["dp", "Δp", "Critical path, AHU to terminal"],
      ["prev", "Preview", "Previews"],
    ];
    el.innerHTML = items.map(([id, cap, tip]) =>
      `<button type="button" data-q="${id}" data-tip="${tip}">${svg(id)}<span><i>${cap}</i><b id="qh-${id}">–</b></span></button>`
    ).join("");
    el.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-q]");
      if (b) go(b.dataset.q);
    });
    document.body.appendChild(el);
  }
  function showPanel(id) {
    if (window.__wheel && window.__wheel.show) {
      window.__wheel.show(id);
      return;
    }
    document.body.classList.remove("hide-" + id);
    const p = document.getElementById(id);
    if (!p) return;
    p.classList.remove("w-user-closed", "collapsed");
  }
  function xyOf(r) {
    if (!r) return null;
    if (r.c && isFinite(+r.c[0]) && isFinite(+r.c[1])) return [+r.c[0], +r.c[1]];
    const p = r.pts || [];
    if (!p.length) return null;
    let x = 0, y = 0;
    for (const q of p) { x += q[0]; y += q[1]; }
    return [x / p.length, y / p.length];
  }
  function frameSel() {
    const j = J();
    if (!j) return;
    const xs = [], ys = [];
    const st = j.activeSt;
    const proj = j.project;
    const nodes = proj.storeys[st] && proj.storeys[st].nodes || {};
    const segs = proj.storeys[st] && proj.storeys[st].segs || {};
    const addN = (id) => { const n = nodes[id]; if (n) { xs.push(+n.x); ys.push(+n.y); } };
    const keys = Array.isArray(j.roomSel) ? j.roomSel : [];
    for (const key of keys) {
      const parts = String(key).split("|");
      if (parts[0] !== st) continue;
      const hit = xyOf(j.room(parts.slice(1).join("|")));
      if (hit) { xs.push(hit[0]); ys.push(hit[1]); }
    }
    const many = j.multiSel || [];
    const one = many.length >= 2 ? many : (j.selected ? [j.selected] : []);
    const bag = proj.constraints || {};
    for (const ve of one) {
      if (!ve) continue;
      if (ve.type === "node") addN(ve.id);
      else if (ve.type === "seg" && segs[ve.id]) { addN(segs[ve.id].a); addN(segs[ve.id].b); }
      else if (ve.type === "shaft") {
        const sh = (bag.shafts || []).find((s) => s.id === ve.id);
        if (sh) { xs.push(+sh.x); ys.push(+sh.y); }
      } else if (ve.type === "ahu") {
        const a = (bag.ahus || []).find((s) => s.id === ve.id);
        if (a) { xs.push(+a.x); ys.push(+a.y); }
      }
    }
    if (!xs.length) return;
    let x = 0, y = 0;
    for (let i = 0; i < xs.length; i++) { x += xs[i]; y += ys[i]; }
    j.focusOn(x / xs.length, y / ys.length);
  }
  function go(id) {
    const j = J();
    if (!j) return;
    if (id === "scope") { if (window.__scopeOpen) window.__scopeOpen(); return; }
    if (id === "phase" || id === "step") {
      j.toggleJarvis(true);
      j.setJarvisTab("phases");
      return;
    }
    if (id === "storey") { showPanel("storeys"); return; }
    if (id === "view") { j.setView(j.view === "3d" ? "2d" : "3d"); return; }
    if (id === "sel") { frameSel(); return; }
    if (id === "find") {
      if (window.__kcOpenFindings) window.__kcOpenFindings();
      else showPanel("checks");
      return;
    }
    if (id === "prev") {
      const n = window.__previewN ? window.__previewN() : 0;
      if (!n) return;
      if (window.__framePreview) window.__framePreview();
    }
  }
  function findings() {
    if (window.__kcFindingCount) {
      const f = window.__kcFindingCount();
      return { bad: f.bad || 0, warn: f.warn || 0, n: f.n != null ? f.n : (f.bad || 0) + (f.warn || 0) };
    }
    const j = J();
    let bad = 0, warn = 0;
    for (const c of (j && j.checks) || []) {
      if (c.lvl === "bad") bad++;
      else if (c.lvl === "warn") warn++;
    }
    return { bad, warn, n: bad + warn };
  }
  function selCount() {
    const j = J();
    if (!j) return 0;
    let n = 0;
    const st = j.activeSt;
    const keys = Array.isArray(j.roomSel) ? j.roomSel : [];
    for (const key of keys) if (String(key).split("|")[0] === st) n++;
    const many = j.multiSel || [];
    if (many.length >= 2) n += many.length;
    else if (j.selected) n += 1;
    return n;
  }
  function paint() {
    ensure();
    const j = J();
    if (!j || !j.concept) return;
    const c = j.concept;
    const phaseId = (window.__routePhase && window.__routePhase.current()) || c.routePhase || "setup";
    const stepId = j.conceptStep || (c.lp2 && c.lp2.wt && c.lp2.wt.cur);
    const set = (id, text, cls) => {
      const b = document.getElementById("qh-" + id);
      const btn = b && b.closest("button");
      if (b) b.textContent = text;
      if (btn) btn.classList.toggle("qbad", cls === "bad"), btn.classList.toggle("qwarn", cls === "warn"), btn.classList.toggle("qidle", cls === "idle");
    };
    set("scope", window.__scopeSummary ? window.__scopeSummary() : "All storeys");
    var phaseText = PHASE[phaseId] || phaseId || "–";
    try {
      if (window.__kcVelFor) {
        var kind = phaseId === "main" ? "main" : phaseId === "branch" ? "branch" : "dist";
        var vv = +window.__kcVelFor(kind);
        if (vv > 0) phaseText += " · " + vv + " m/s";
      }
    } catch (eHud) { /* library */ }
    set("phase", phaseText);
    set("step", STEP[stepId] || stepId || "–");
    set("storey", j.activeSt || "–");
    set("view", j.view === "2d" ? "Plan" : "3D");
    const sn = selCount();
    set("sel", String(sn), sn ? "" : "idle");
    const f = findings();
    set("find", String(f.n), f.bad ? "bad" : f.warn ? "warn" : "idle");
    var dpTxt = "";
    try { dpTxt = window.critPathText ? window.critPathText() : ""; } catch (eDp) { dpTxt = ""; }
    set("dp", dpTxt || "–", dpTxt ? "" : "idle");
    const pn = window.__previewN ? window.__previewN() : (j.preview ? 1 : 0);
    set("prev", String(pn), pn ? "" : "idle");
  }
  function prefer(el) {
    return el.classList.contains("labsel") || (el.classList.contains("rstamp") && !el.classList.contains("mini"));
  }
  function cull() {
    if (!window.__labelsOn) return;
    const els = [...document.querySelectorAll(".srclab,.seglab,.termlab,.bsklab,.bendlab,.rstamp")].filter((el) => el.style.display !== "none");
    els.sort((a, b) => (prefer(b) ? 1 : 0) - (prefer(a) ? 1 : 0));
    const boxes = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const hit = boxes.some((b) => !(r.right < b.left || r.left > b.right || r.bottom < b.top || r.top > b.bottom));
      if (hit && !prefer(el)) el.style.visibility = "hidden";
      else { el.style.visibility = ""; boxes.push(r); }
    }
  }
  let tipEl, tipTimer, tipHost;
  function tipHide() {
    clearTimeout(tipTimer);
    tipTimer = 0;
    tipHost = null;
    if (tipEl) tipEl.remove(), tipEl = null;
  }
  function tipShow(host) {
    const text = host.dataset.tip;
    if (!text) return;
    tipHide();
    tipEl = document.createElement("div");
    tipEl.id = "qtip";
    tipEl.textContent = text;
    document.body.appendChild(tipEl);
    const r = host.getBoundingClientRect();
    let x = r.left, y = r.top - 28;
    if (y < 8) y = r.bottom + 6;
    tipEl.style.left = Math.max(8, Math.min(x, innerWidth - tipEl.offsetWidth - 8)) + "px";
    tipEl.style.top = y + "px";
  }
  document.addEventListener("pointerover", (ev) => {
    const host = ev.target.closest && ev.target.closest("[data-tip], [title]");
    if (!host || host === tipHost) return;
    if (host.title && !host.dataset.tip) { host.dataset.tip = host.title; host.removeAttribute("title"); }
    if (!host.dataset.tip) return;
    tipHide();
    tipHost = host;
    tipTimer = setTimeout(() => { if (tipHost === host) tipShow(host); }, 400);
  }, true);
  document.addEventListener("pointerout", (ev) => {
    const host = ev.target.closest && ev.target.closest("[data-tip], [title]");
    if (host && tipHost === host) tipHide();
  }, true);
  document.addEventListener("pointerdown", tipHide, true);
  const prev = window.__afterJarvisRender;
  window.__afterJarvisRender = function () {
    try { prev && prev(); } catch (e) { /* keep the view */ }
    try { paint(); } catch (e) { /* strip */ }
    try { cull(); } catch (e) { /* labels */ }
  };
  if (!prev || !prev.__phased) { /* route-phases may wrap later; paint still runs on the interval */ }
  setInterval(() => { try { paint(); cull(); } catch (e) { /* strip */ } }, 700);
  function stampTop() {
    var root = document.getElementById("top");
    if (!root) return;
    var view3d = false;
    try { view3d = (window.jarvis && jarvis.view === "3d") || (typeof Ft !== "undefined" && Ft === "3d"); } catch (e) {}
    var fixed = {
      viewbtn: view3d ? "Top view" : "3D",
      roomsbtn: "Rooms",
      colorbtn: "Colour",
      originbtn: "Origin",
      corrbtn: "Corrections",
      voidbtn: "Void",
      newbtn: "New",
      loadbtn: "Open",
      savebtn: "Save",
      cpbtn: "Checkpoint",
      csvbtn: "CSV",
      helpbtn: "Help",
      "v7-bldg": "Building",
      "v8-filter": "Box select",
      cleanbtn: "Clean",
      jarvisbtn: "Jarvis"
    };
    root.querySelectorAll(":scope > button").forEach(function (b) {
      var words = (b.textContent || "").replace(/\s+/g, "");
      if (b.id !== "jarvisbtn" && words.length > 1) {
        b.removeAttribute("data-lbl");
        return;
      }
      var label = fixed[b.id] || "";
      if (label) b.setAttribute("data-lbl", label);
    });
  }
  if (document.body) ensure(); else document.addEventListener("DOMContentLoaded", ensure);
  stampTop();
  setInterval(function () { try { stampTop(); } catch (e) {} }, 800);
})();
