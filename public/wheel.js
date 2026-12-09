/* Space opens a marking wheel at the cursor. Slots stay put; labels follow the step.
   Windows drag, resize and close, and their place and size are remembered. */
(function () {
  if (!window.__BUILDING) return;
  const KEY = "jarvis-windows";
  const STEPS = ["Air", "AHUs", "Shafts", "Mains", "Routing"];
  const WINDOWS = {
    hud: "Project",
    concept: "Step",
    storeys: "Floors",
    checks: "Checks",
    props: "Properties",
    rooms: "Rooms",
    jarvis: "Jarvis",
    legend: "Legend",
    toolbar: "Tools",
    settings: "Settings",
    cstudio: "Concept",
    rulebook: "Rules",
    ahued: "AHU",
    shafted: "Shaft",
    v10sg: "Suggest",
    v10aq: "Air",
    hx: "Loads",
    rrfind: "Findings",
    stepchip: "Step",
    top: "Bar",
  };

  let state = load();
  let seenStep = null;
  let selKey = "";
  let px = 0;
  let py = 0;
  let spaceDown = false;
  let openedAt = 0;
  let moved = false;
  let sticky = false;
  let layer = 1;
  let hotId = "";
  let drag = null;
  let zTop = 24;
  let raf = 0;
  let root = null;

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (raw && raw.v === 1) return { v: 1, pos: raw.pos || {}, closed: raw.closed || {}, pin: raw.pin || {} };
    } catch (e) { /* private mode */ }
    return { v: 1, pos: {}, closed: {}, pin: {} };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }
  function J() { return window.__jarvisApi || window.jarvis || null; }
  function step() {
    try { return J().step || 1; } catch (e) { return 1; }
  }
  function sel() {
    try { return J().selected || null; } catch (e) { return null; }
  }
  function tool() {
    try { return J().tool || ""; } catch (e) { return ""; }
  }
  function typing(t) {
    if (!t || !t.closest) return false;
    if (t.closest("#navwheel")) return false;
    const tag = (t.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    if (t.isContentEditable) return true;
    return false;
  }

  function css() {
    if (document.getElementById("wheel-css")) return;
    const s = document.createElement("style");
    s.id = "wheel-css";
    s.textContent = `
body.wheel-on #hint,body.wheel-on #dock{display:none!important}
body.wheel-on #toolbar{display:flex!important}
body.wheel-on #top{left:12px;top:12px;max-width:calc(100vw - 24px);z-index:37;display:flex!important;flex-wrap:wrap;overflow:visible;row-gap:4px;align-items:center}
body.jopen #top{max-width:calc(100vw - 444px);overflow:visible;flex-wrap:wrap}
body.wheel-on #top>button{display:inline-flex!important;align-items:center;gap:4px;min-width:28px;min-height:28px;height:auto!important;width:auto!important;padding:3px 6px!important;font:700 11px/1.2 system-ui,sans-serif;flex:none}
body.wheel-on #top>button svg{width:16px!important;height:16px!important;display:block!important;flex:none}
body.wheel-on #top>button::after{content:attr(data-lbl);font-size:11px;font-weight:700;white-space:nowrap}
body.wheel-on #storeys:not([data-userpos]){bottom:48px}
body.wheel-on #top .brand{cursor:grab}
.w-user-closed{display:none!important}
.wgrip{display:flex;align-items:center;gap:6px;height:22px;flex:none;cursor:grab;user-select:none;padding:0 2px 0 8px;color:#8a94a3}
.wgrip:active{cursor:grabbing}
.wgrip::before{content:"";width:16px;height:4px;background:radial-gradient(circle,#b7c0cb 1.15px,transparent 1.35px) 0 50%/6px 4px}
.wgrip .wx{margin-left:auto;width:22px;height:22px;padding:0;border:0;border-radius:6px;background:transparent;color:#6b7686;font-size:14px;line-height:1;cursor:pointer;position:relative;z-index:10}
.wgrip .wx:hover{background:#eef1f5;color:#1b2430}
.wresize{position:absolute;z-index:7;touch-action:none}
.wresize.n{left:22px;right:26px;top:0;height:8px;cursor:ns-resize}
.wresize.s{left:12px;right:18px;bottom:0;height:8px;cursor:ns-resize}
.wresize.e{top:22px;bottom:16px;right:0;width:8px;cursor:ew-resize}
.wresize.w{top:22px;bottom:16px;left:0;width:8px;cursor:ew-resize}
.wresize.se{right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize}
.wresize.sw{left:0;bottom:0;width:14px;height:14px;cursor:nesw-resize}
.wresize.ne{right:0;top:0;width:12px;height:12px;cursor:nesw-resize}
.wresize.nw{left:0;top:0;width:12px;height:12px;cursor:nwse-resize}
.wresize.n:hover,.wresize.s:hover,.wresize.e:hover,.wresize.w:hover{background:rgba(91,143,199,.55)}
.wresize.se::after{content:"";position:absolute;right:3px;bottom:3px;width:8px;height:8px;border-right:2px solid #5b8fc7;border-bottom:2px solid #5b8fc7}
.panel[data-wsize]{max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important}
#jarvis[data-wsize],#rooms[data-wsize],#checks[data-wsize],#concept[data-wsize],#ahued[data-wsize],#shafted[data-wsize],#rulebook[data-wsize],#settings[data-wsize],#props[data-wsize],#hx[data-wsize],#v10aq[data-wsize],#v10sg[data-wsize]{flex-direction:column;overflow:hidden}
#jarvis[data-wsize] .jscroll,#jarvis[data-wsize] .jlog,#jarvis[data-wsize] .jphase,#jarvis[data-wsize] .jcons,#jarvis[data-wsize] .jset,#jarvis[data-wsize] .jhelp,#rooms[data-wsize] .rmtab,#shafted[data-wsize] .sebody,#ahued[data-wsize] .aebody,#checks[data-wsize] .body,#concept[data-wsize] .body,#rulebook[data-wsize] .body,#props[data-wsize],#hx[data-wsize] .hxbody,#settings[data-wsize] .body{min-height:0;flex:1;overflow:auto}
#top>.wgrip,#toolbar>.wgrip{display:none}
#stepchip{position:absolute;top:14px;left:50%;transform:translateX(-50%);display:flex;gap:2px;padding:4px;z-index:6;max-width:calc(100% - 24px);cursor:grab}
#stepchip button{display:flex;align-items:baseline;gap:4px;background:transparent;border-radius:8px;padding:5px 8px;font-weight:700;font-size:12px;color:#5b6673}
#stepchip button.on{background:#1b2430;color:#fff}
#stepchip button small{font-weight:600;font-size:11px;color:#8a94a3}
#stepchip button.on small{color:#c9d2dd}
#stepchip button small{display:none}
#stepchip button.on small{display:inline}
#navwheel{position:fixed;z-index:45;pointer-events:auto;user-select:none;filter:drop-shadow(0 18px 40px rgba(20,40,70,.28))}
#navwheel svg{display:block;width:100%;height:100%}
#navwheel .nw-l{position:absolute;transform:translate(-50%,-50%);text-align:center;font-weight:750;letter-spacing:-.01em;color:#1b2430;line-height:1.05;pointer-events:none;width:92px}
#navwheel .nw-l svg{width:20px;height:20px;display:block;margin:0 auto 2px}
#navwheel .nw-l small{display:block;font-weight:600;color:#6b7686;letter-spacing:0;margin-top:1px}
#navwheel .nw-l.on{color:#fff}
#navwheel .nw-l.on small{color:#c5d0dc}
#navwheel .nw-l.dim{color:#9aa6b4}
#navwheel .nw-l.dim small{color:#b0b8c2}
#navwheel .nw-c{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:34%;text-align:center;pointer-events:none;color:#1b2430}
#navwheel .nw-c b{display:block;font-size:22px;line-height:1;letter-spacing:-.03em}
#navwheel .nw-c span{display:block;font-weight:750;font-size:12.5px;margin-top:1px}
#navwheel .nw-c small{display:block;color:#5b8fc7;font-weight:750;font-size:10.5px;margin-top:3px;letter-spacing:.08em;text-transform:uppercase}
@media (prefers-reduced-motion:reduce){#navwheel{animation:none}}
#navwheel{animation:nw-in .12s ease-out}
@keyframes nw-in{from{opacity:0}to{opacity:1}}
`;
    document.head.appendChild(s);
  }

  function geom() {
    const max = Math.min(window.innerWidth, window.innerHeight) - 16;
    const D = Math.max(300, Math.min(560, max));
    const H = D / 2;
    return {
      D, H,
      c: H * 0.16,
      i0: H * 0.215, i1: H * 0.43,
      o0: H * 0.465, o1: H * 0.73,
      x0: H * 0.775, x1: H * 0.975,
    };
  }
  function angOf(dx, dy) {
    let a = Math.atan2(dx, -dy) * 180 / Math.PI;
    if (a < 0) a += 360;
    return a;
  }
  function sector(angle, count, offset) {
    const span = 360 / count;
    let a = (angle - (offset || 0) + 360) % 360;
    a = (a + span / 2) % 360;
    return Math.floor(a / span) % count;
  }
  function polar(cx, cy, r, deg) {
    const t = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  }
  function donut(cx, cy, r0, r1, a0, a1) {
    const large = a1 - a0 > 180 ? 1 : 0;
    const p = (r, a) => polar(cx, cy, r, a);
    const A = p(r1, a0), B = p(r1, a1), C = p(r0, a1), D = p(r0, a0);
    return `M${A[0].toFixed(2)},${A[1].toFixed(2)} A${r1},${r1} 0 ${large} 1 ${B[0].toFixed(2)},${B[1].toFixed(2)} L${C[0].toFixed(2)},${C[1].toFixed(2)} A${r0},${r0} 0 ${large} 0 ${D[0].toFixed(2)},${D[1].toFixed(2)} Z`;
  }

  function useTool(id) {
    const j = J();
    if (j && j.setTool) j.setTool(id);
  }
  function goStep(n) {
    const j = J();
    if (j && j.setStep) j.setStep(n, false);
  }
  function clickSel(q) {
    const el = document.querySelector(q);
    if (el) el.click();
  }
  function showPanel(id, display) {
    const el = document.getElementById(id);
    state.closed[id] = false;
    state.pin[id] = true;
    if (el) {
      el.classList.remove("w-user-closed");
      if (display) el.style.display = display;
      el.style.zIndex = String(++zTop);
    }
    save();
    applyChrome();
  }
  function hidePanel(id) {
    closeWindow(id);
  }
  function isShown(id) {
    if (id === "checks") return showChecks(step());
    if (id === "concept") return showConcept(step());
    if (state.closed[id]) return false;
    const el = document.getElementById(id);
    if (!el || el.classList.contains("w-user-closed")) return false;
    return getComputedStyle(el).display !== "none";
  }
  function front(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.zIndex = String(++zTop);
  }
  function syncBundle() {
    if (typeof window.__uiSync !== "function") return;
    const n = step();
    window.__uiSync({
      checks: showChecks(n),
      concept: showConcept(n),
      storeys: !state.closed.storeys,
    });
  }
  function toggleJarvis() {
    const el = document.getElementById("jarvis");
    const j = J();
    if (!j) return;
    if (el) el.classList.remove("w-user-closed");
    state.closed.jarvis = false;
    j.toggleJarvis();
    save();
  }
  function toggleRooms() {
    const el = document.getElementById("rooms");
    const j = J();
    if (!j) return;
    if (el) el.classList.remove("w-user-closed");
    state.closed.rooms = false;
    j.toggleRooms();
    save();
  }
  function openRules() {
    try { if (window.__rrOpenRules) window.__rrOpenRules(); } catch (e) { /* panel still forced open below */ }
    const el = document.getElementById("rulebook");
    if (!el) return;
    state.closed.rulebook = false;
    el.classList.remove("w-user-closed");
    document.body.classList.add("rbook");
    el.style.display = "flex";
    el.style.zIndex = "40";
    const r = el.getBoundingClientRect();
    const off = r.width < 200 || r.height < 120 || r.right < 80 || r.bottom < 80 || r.left > window.innerWidth - 60 || r.top > window.innerHeight - 40;
    if (off) {
      delete state.pos.rulebook;
      el.style.left = "auto";
      el.style.top = "58px";
      el.style.right = "12px";
      el.style.bottom = "auto";
      el.style.width = "";
      el.style.height = "";
      el.style.transform = "none";
    }
    save();
  }
  function openStudio() {
    const el = document.getElementById("cstudio");
    const b = document.getElementById("cconcept");
    if (el) el.classList.remove("w-user-closed");
    state.closed.cstudio = false;
    if (b && (!el || !el.classList.contains("on"))) b.click();
    else if (b && el && el.classList.contains("on")) b.click();
    save();
  }
  function delAct() {
    const j = J();
    if (!j) return;
    if (sel()) j.deleteSelected();
    else useTool("delete");
  }

  function mainOuter() {
    const n = step();
    const s = sel();
    const tk = tool();
    if (window.__routePhase && window.__routePhase.wheel) {
      const slots = window.__routePhase.wheel(tk, s);
      const props = slots.find((x) => x.id === "props");
      if (props) props.go = () => showPanel("props", "block");
      const del = slots.find((x) => x.id === "delete");
      if (del) del.go = delAct;
      return slots;
    }
    let draw = { label: "Draw", sub: "", on: false, go: null, active: false };
    let place = { label: "Place", sub: "", on: false, go: null, active: false };
    if (n === 2) {
      draw = { label: "Paint", sub: "Rooms", on: true, go: () => useTool("paint"), active: tk === "paint" };
      place = { label: "AHU", sub: "Place", on: true, go: () => useTool("ahu"), active: tk === "ahu" };
    } else if (n === 3) {
      place = { label: "Shaft", sub: "Mark", on: true, go: () => useTool("shaft"), active: tk === "shaft" };
    } else if (n === 4) {
      draw = { label: "Main", sub: "Line", on: true, go: () => useTool("mtrunk"), active: tk === "mtrunk" };
      if (st === "shaft" || st === "trunk") place = { label: "Distribute", sub: "Branch", on: true, go: () => useTool("dtrunk"), active: tk === "dtrunk" };
      else place = { label: "Zones", sub: "Paint", on: true, go: () => useTool("paint"), active: tk === "paint" };
    } else if (n >= 5) {
      draw = { label: "Duct", sub: "Draw", on: true, go: () => useTool("duct"), active: tk === "duct" };
      if (st === "shaft") place = { label: "Riser", sub: "In shaft", on: true, go: () => useTool("riser"), active: tk === "riser" };
      else if (st === "ahu") place = { label: "AHU point", sub: "Connect", on: true, go: () => useTool("source"), active: tk === "source" };
      else place = { label: "Terminal", sub: "Air", on: true, go: () => useTool("terminal"), active: tk === "terminal" };
    }
    const canDel = !!(s || n >= 5);
    return [
      { id: "select", label: "Select", sub: "", on: true, go: () => useTool("select"), active: tk === "select" || tk === "" },
      { id: "draw", label: draw.label, sub: draw.sub, on: draw.on, go: draw.go, active: draw.active },
      { id: "place", label: place.label, sub: place.sub, on: place.on, go: place.go, active: place.active },
      { id: "delete", label: "Delete", sub: s ? "Selection" : "", on: canDel, go: delAct, active: tk === "delete" },
      { id: "props", label: "Properties", sub: "", on: !!s, go: () => showPanel("props", "block"), active: false },
    ];
  }
  function mainInner() {
    const n = step();
    const phased = window.__routePhase;
    const next = n < 5;
    const b = document.getElementById("viewbtn");
    const title = (b && b.title) || "";
    const viewSub = /top/i.test(title) ? "3D" : "Plan";
    return [
      { id: "next", label: phased ? "Advance" : "Next", sub: phased ? "Phase" : (next ? STEPS[n] : ""), on: phased ? phased.current() !== "branch" : next, go: () => (phased ? phased.advance() : goStep(n + 1)), active: false },
      { id: "jarvis", label: "Jarvis", sub: "", on: true, go: toggleJarvis, active: !!(J() && J().jarvisOpen) },
      { id: "checks", label: "Checks", sub: "", on: true, go: () => showPanel("checks", "flex"), active: false },
      { id: "view", label: "View", sub: viewSub, on: true, go: () => clickSel("#viewbtn"), active: false },
    ];
  }
  function moreOuter() {
    const j = J();
    let undo = 0;
    try { undo = j.undoDepth(); } catch (e) { undo = 0; }
    return [
      { id: "undo", label: "Undo", sub: "", on: undo > 0, go: () => j && j.undo(), active: false },
      { id: "rooms", label: "Rooms", sub: "", on: true, go: toggleRooms, active: !!(j && j.roomsOpen) },
      { id: "rules", label: "Rules", sub: "Routing", on: true, go: openRules, active: false },
      { id: "save", label: "Save", sub: "", on: true, go: () => clickSel("#savebtn"), active: false },
      { id: "open", label: "Open", sub: "", on: true, go: () => clickSel("#loadbtn"), active: false },
    ];
  }
  function moreInner() {
    return [
      { id: "fit", label: "Fit", sub: "View", on: true, go: () => J() && J().fitView(), active: false },
      { id: "studio", label: "Air", sub: "Volumes", on: !!document.getElementById("cconcept"), go: openStudio, active: false },
      { id: "legend", label: "Legend", sub: "", on: true, go: () => showPanel("legend", "flex"), active: false },
      { id: "colour", label: "Colour", sub: "", on: true, go: () => clickSel("#colorbtn"), active: false },
    ];
  }
  function moreExtra() {
    const j = J();
    let snap = false;
    try { snap = !!j.snapActive; } catch (e) { snap = false; }
    return [
      { id: "new", label: "New", sub: "", on: true, go: () => clickSel("#newbtn"), active: false },
      { id: "redo", label: "Redo", sub: "", on: true, go: () => j && j.redo(), active: false },
      { id: "help", label: "Help", sub: "", on: true, go: () => clickSel("#helpbtn"), active: false },
      { id: "snap", label: "Snap", sub: snap ? "On" : "Off", on: true, go: () => j && j.setSnap(!j.snapActive), active: snap },
      { id: "void", label: "Void", sub: "", on: true, go: () => clickSel("#voidbtn"), active: false },
      { id: "hud", label: "Project", sub: "Info", on: true, go: () => showPanel("hud", ""), active: false },
      { id: "floors", label: "Floors", sub: "", on: true, go: () => showPanel("storeys", ""), active: false },
      { id: "csv", label: "CSV", sub: "", on: true, go: () => clickSel("#csvbtn"), active: false },
    ];
  }

  function rings() {
    if (layer === 2) return { inner: moreInner(), outer: moreOuter(), extra: moreExtra() };
    return { inner: mainInner(), outer: mainOuter(), extra: [] };
  }

  function hit(clientX, clientY) {
    if (!root) return null;
    const g = geom();
    const rect = root.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const r = Math.hypot(dx, dy);
    const a = angOf(dx, dy);
    const pack = rings();
    if (r > g.x1 + 10 && layer === 2) return null;
    if (r > g.o1 + 10 && layer !== 2) return null;
    if (r <= g.i0) return { id: "center" };
    if (layer === 2 && r >= (g.o1 + g.x0) / 2) return pack.extra[sector(a, 8, 22.5)] || null;
    if (r >= (g.i1 + g.o0) / 2) return pack.outer[sector(a, 6, 0)] || null;
    return pack.inner[sector(a, 4, 0)] || null;
  }

  const SLOT_ICON = {
    select: '<path d="M5 4l6 14 2-6 6-2z"/>',
    draw: '<path d="M4 17l8-8 4 4-8 8H4z"/><path d="M13 8l3-3 4 4"/>',
    place: '<path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z"/><circle cx="12" cy="11" r="1.6"/>',
    suggest: '<path d="M12 3l1.5 4L18 8.5 13.5 10 12 14l-1.5-4L6 8.5 10.5 7z"/>',
    delete: '<path d="M5 7h14M9 7V5h6v2M8 7l1 13h6l1-13"/>',
    props: '<path d="M5 6h14M5 12h14M5 18h10"/>',
    next: '<path d="M6 12h12M14 7l5 5-5 5"/>',
    jarvis: '<circle cx="12" cy="12" r="7"/><path d="M9 12h6"/>',
    checks: '<path d="M6 7h12M6 12h12M6 17h8"/>',
    view: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.2"/>',
    undo: '<path d="M8 8H4v4"/><path d="M4 9a8 8 0 1 1-1 4"/>',
    rooms: '<path d="M4 5h16v14H4zM4 10h16M9 10v9"/>',
    rules: '<path d="M7 4h10v16H7zM9 8h6M9 12h6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2"/>',
    save: '<path d="M5 4h11l3 3v13H5zM8 4v5h7"/>',
    open: '<path d="M4 8h6l2 2h8v9H4z"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    studio: '<path d="M5 18c4-1 6-6 7-14 1 8 3 13 7 14"/>',
    legend: '<path d="M5 7h4v4H5zM5 13h4v4H5zM11 8h8M11 15h8"/>',
    colour: '<circle cx="12" cy="12" r="7"/>',
    new: '<path d="M12 5v14M5 12h14"/>',
    redo: '<path d="M16 8h4v4"/><path d="M20 9a8 8 0 1 0 1 4"/>',
    help: '<circle cx="12" cy="12" r="8"/><path d="M9.5 9a2.5 2.5 0 1 1 3.2 2.4c-.7.3-1.2.9-1.2 1.6V14"/>',
    snap: '<path d="M5 19L19 5M8 5h3M5 8v3M16 19h3M19 16v3"/>',
    void: '<path d="M4 16c4-6 12-6 16 0"/><path d="M4 11c4-6 12-6 16 0"/>',
    hud: '<path d="M4 8h16v8H4zM8 8v8"/>',
    floors: '<path d="M5 18h14M5 13h14M5 8h14"/>',
    csv: '<path d="M6 4h8l4 4v12H6zM14 4v4h4"/>',
  };
  const SLOT_KEY = { select: "V", delete: "Del", view: "O", jarvis: "J", rooms: "K", fit: "F", undo: "Ctrl+Z", redo: "Ctrl+Y", save: "Ctrl+S" };
  function slotIcon(id) {
    const d = SLOT_ICON[id] || SLOT_ICON.props;
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  }
  function slotTip(item) {
    const key = SLOT_KEY[item.id];
    return item.label + (item.sub ? " · " + item.sub : "") + (key ? " · " + key : "");
  }
  function paintWheel() {
    if (!root) return;
    const g = geom();
    const pack = rings();
    const H = g.H;
    const font = Math.max(11, Math.round(13 * g.D / 560));
    const parts = [];
    parts.push(`<circle cx="${H}" cy="${H}" r="${g.o1}" fill="rgba(255,255,255,.94)"/>`);
    if (layer === 2) parts.push(`<circle cx="${H}" cy="${H}" r="${g.x1}" fill="rgba(255,255,255,.94)"/>`);
    function wedge(list, count, offset, r0, r1) {
      const span = 360 / count;
      const gap = Math.min(1.8, span * 0.04);
      list.forEach((item, i) => {
        const mid = offset + i * span;
        const d = donut(H, H, r0, r1, mid - span / 2 + gap, mid + span / 2 - gap);
        const on = hotId === item.id;
        const fill = !item.on ? "#e7ebf0" : on ? "#1b2430" : item.active ? "#e7f6fb" : "#ffffff";
        const stroke = item.active && !on ? "#18b6d6" : "transparent";
        parts.push(`<path data-id="${item.id}" data-tip="${slotTip(item)}" d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);
      });
    }
    wedge(pack.inner, 4, 0, g.i0, g.i1);
    wedge(pack.outer, 6, 0, g.o0, g.o1);
    if (layer === 2) wedge(pack.extra, 8, 22.5, g.x0, g.x1);
    parts.push(`<circle cx="${H}" cy="${H}" r="${g.c}" fill="#fff" stroke="#d5dee8" stroke-width="1"/>`);
    parts.push(`<circle cx="${H}" cy="${H}" r="${g.c - 5}" fill="none" stroke="url(#nwg)" stroke-width="3"/>`);
    const svg = `<svg viewBox="0 0 ${g.D} ${g.D}" width="${g.D}" height="${g.D}">
      <defs><linearGradient id="nwg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f7de1"/><stop offset=".5" stop-color="#18b6d6"/><stop offset="1" stop-color="#2fb36b"/></linearGradient></defs>
      ${parts.join("")}</svg>`;
    const labels = [];
    function lab(list, count, offset, r0, r1) {
      const span = 360 / count;
      const rm = (r0 + r1) / 2;
      list.forEach((item, i) => {
        const mid = offset + i * span;
        const [x, y] = polar(H, H, rm, mid);
        const cls = "nw-l" + (hotId === item.id && item.on ? " on" : "") + (!item.on ? " dim" : "");
        labels.push(`<div class="${cls}" style="left:${x}px;top:${y}px;font-size:${font}px">${slotIcon(item.id)}${item.label}${item.sub ? `<small>${item.sub}</small>` : ""}</div>`);
      });
    }
    lab(pack.inner, 4, 0, g.i0, g.i1);
    lab(pack.outer, 6, 0, g.o0, g.o1);
    if (layer === 2) lab(pack.extra, 8, 22.5, g.x0, g.x1);
    const n = step();
    const hot = hotId && findSlot(hotId);
    let cb, cs, ck;
    if (hot && hotId !== "center") {
      ck = "";
      cb = hot.label;
      cs = hot.on ? (hot.sub || "") : "Not in this step";
    } else if (layer === 2) {
      ck = "";
      cb = "More";
      cs = "Back";
    } else {
      const ph = window.__routePhase;
      if (ph) {
        const names = { setup: "Setup", main: "Mains", dist: "Distribution", branch: "Branches" };
        ck = "";
        cb = names[ph.current()] || "Phase";
        cs = "More";
      } else {
        ck = String(n);
        cb = STEPS[n - 1] || "";
        cs = "More";
      }
    }
    const center = `<div class="nw-c"><b>${ck}</b><span>${cb}</span><small>${cs}</small></div>`;
    root.style.width = g.D + "px";
    root.style.height = g.D + "px";
    root.innerHTML = svg + labels.join("") + center;
  }
  function findSlot(id) {
    const pack = rings();
    return pack.inner.concat(pack.outer, pack.extra).find((s) => s.id === id) || null;
  }
  function placeWheel() {
    if (!root) return;
    const w = root.offsetWidth;
    const h = root.offsetHeight;
    let left = px - w / 2;
    let top = py - h / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
    root.style.left = left + "px";
    root.style.top = top + "px";
  }
  function openWheel(x, y) {
    if (document.getElementById("startdlg")) return;
    px = x; py = y;
    layer = 1;
    hotId = "";
    moved = false;
    sticky = false;
    openedAt = performance.now();
    if (!root) {
      root = document.createElement("div");
      root.id = "navwheel";
      root.setAttribute("role", "menu");
      root.setAttribute("aria-label", "Navigation");
      document.body.appendChild(root);
      root.addEventListener("pointermove", onWheelMove);
      root.addEventListener("pointerup", onWheelUp);
    }
    root.hidden = false;
    paintWheel();
    placeWheel();
  }
  function closeWheel() {
    sticky = false;
    spaceDown = false;
    hotId = "";
    if (root) root.hidden = true;
  }
  function commit(item) {
    if (!item || item.id === "center" || item.on === false || !item.go) return;
    closeWheel();
    try { item.go(); } catch (e) { /* action */ }
  }
  function onWheelMove(e) {
    const item = hit(e.clientX, e.clientY);
    const id = item ? item.id : "";
    if (id !== hotId) {
      hotId = id;
      paintWheel();
    }
  }
  function onWheelUp(e) {
    if (!sticky || spaceDown) return;
    const item = hit(e.clientX, e.clientY);
    if (!item) return;
    if (item.id === "center") {
      layer = layer === 1 ? 2 : 1;
      hotId = "";
      paintWheel();
      return;
    }
    commit(item);
  }

  function onKeyDown(e) {
    if (e.code !== "Space" && e.key !== " ") return;
    if (typing(e.target)) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) { if (e.repeat) e.preventDefault(); return; }
    if (document.getElementById("startdlg")) return;
    e.preventDefault();
    e.stopPropagation();
    if (root && !root.hidden && !spaceDown) {
      closeWheel();
      spaceDown = true;
      return;
    }
    spaceDown = true;
    openWheel(px || window.innerWidth / 2, py || window.innerHeight / 2);
  }
  function onKeyUp(e) {
    if (e.code !== "Space" && e.key !== " ") return;
    if (typing(e.target)) return;
    if (!spaceDown) return;
    e.preventDefault();
    e.stopPropagation();
    if (!spaceDown) return;
    const held = performance.now() - openedAt;
    const item = hotId && findSlot(hotId);
    spaceDown = false;
    if (!root || root.hidden) return;
    if (item && item.on && (moved || held > 220)) commit(item);
    else sticky = true;
  }
  function onMove(e) {
    const dx = e.clientX - px;
    const dy = e.clientY - py;
    px = e.clientX;
    py = e.clientY;
    if (spaceDown && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) moved = true;
    if (root && !root.hidden) onWheelMove(e);
  }
  function onEsc(e) {
    if (e.key !== "Escape") return;
    if (!root || root.hidden) return;
    if (layer === 2) { layer = 1; hotId = ""; paintWheel(); e.preventDefault(); e.stopPropagation(); return; }
    closeWheel();
    e.preventDefault();
    e.stopPropagation();
  }

  function ensureGrip(el, id) {
    if (!el || el.querySelector(":scope > .wgrip")) return;
    const bar = document.createElement("div");
    bar.className = "wgrip";
    bar.dataset.wgrip = id;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wx";
    btn.dataset.wclose = id;
    btn.setAttribute("aria-label", "Close");
    btn.textContent = "\u00d7";
    bar.appendChild(btn);
    el.insertBefore(bar, el.firstChild);
    ensureHandles(el, id);
  }
  const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
  const htmlDesc = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
  function ensureHandles(el, id) {
    if (!el || el.querySelector(":scope > .wresize")) return;
    for (const edge of EDGES) {
      const h = document.createElement("div");
      h.className = "wresize " + edge;
      h.dataset.wresize = id;
      h.dataset.edge = edge;
      h.title = "Drag to resize";
      el.appendChild(h);
    }
  }
  function guardContent(el) {
    if (!el || el.dataset.wguard || !htmlDesc) return;
    el.dataset.wguard = "1";
    Object.defineProperty(el, "innerHTML", {
      configurable: true,
      get() { return htmlDesc.get.call(el); },
      set(v) {
        htmlDesc.set.call(el, v);
        ensureGrip(el, el.id);
        ensureHandles(el, el.id);
      },
    });
  }
  function watch(el) {
    if (!el || el.dataset.wwatched) return;
    el.dataset.wwatched = "1";
    new MutationObserver(() => { ensureGrip(el, el.id); ensureHandles(el, el.id); }).observe(el, { childList: true });
  }
  function armWindows() {
    const ids = new Set(Object.keys(WINDOWS));
    document.querySelectorAll(".panel").forEach((el) => { if (el.id) ids.add(el.id); });
    for (const id of ids) {
      if (id === "stepchip" || id === "stepbar" || id === "toolbar") continue;
      const el = document.getElementById(id);
      if (!el) continue;
      watch(el);
      guardContent(el);
      ensureGrip(el, id);
      ensureHandles(el, id);
    }
    const top = document.getElementById("top");
    if (top) top.dataset.wdrag = "self";
    const chip = document.getElementById("stepchip");
    if (chip) chip.dataset.wdrag = "self";
  }

  function closeWindow(id) {
    const el = document.getElementById(id);
    if (!el) return;
    state.closed[id] = true;
    state.pin[id] = false;
    const j = J();
    if (id === "jarvis" && j && j.jarvisOpen) j.toggleJarvis(false);
    else if (id === "rooms" && j && j.roomsOpen) j.toggleRooms(false);
    else if (id === "settings") el.classList.remove("show");
    else if (id === "cstudio") {
      el.classList.remove("on");
      document.body.classList.remove("copen");
      const b = document.getElementById("cconcept");
      if (b) b.classList.remove("on");
    } else if (id === "ahued") {
      const x = document.getElementById("ae-x");
      if (x) x.click();
    } else if (id === "shafted") {
      const x = document.getElementById("se-x");
      if (x) x.click();
    } else if (id === "v10sg") {
      const x = el.querySelector("[data-sg=close]");
      if (x) x.click();
      el.style.display = "none";
    } else if (id === "rulebook" && window.__rrCloseRules) {
      window.__rrCloseRules();
    }
    el.classList.add("w-user-closed");
    save();
    applyChrome();
  }

  function applyPos(id) {
    if (drag && drag.id === id) return;
    const p = state.pos[id];
    if (!p) return;
    const el = document.getElementById(id);
    if (!el) return;
    el.style.left = p.l + "px";
    el.style.top = p.t + "px";
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.transform = "none";
    if (p.w) { el.style.width = p.w + "px"; el.style.maxWidth = "none"; el.style.minWidth = "0"; }
    if (p.h) { el.style.height = p.h + "px"; el.style.maxHeight = "none"; el.style.minHeight = "0"; }
    if (p.w || p.h) {
      el.dataset.wsize = "1";
      if (el.style.display === "block") el.style.display = "flex";
    }
    el.dataset.userpos = "1";
    clearStoreys(el);
  }
  function clearStoreys(el) {
    if (!el || !el.id) return;
    if (el.id === "storeys" || el.id === "toolbar" || el.id === "top" || el.id === "jarvis" || el.id === "qhud") return;
    var left = el.offsetLeft;
    var top = el.offsetTop;
    var bottom = top + (el.offsetHeight || 0);
    if (left < 168 && bottom > window.innerHeight - 340) {
      el.style.left = "174px";
      el.style.right = "auto";
    }
  }
  function paintChip() {
    const chip = document.getElementById("stepchip");
    if (chip) chip.remove();
    if (window.__routePhasePaint) window.__routePhasePaint();
  }
  function dockEditor(id, on) {
    const el = document.getElementById(id);
    if (!el || !on) return;
    state.closed[id] = false;
    el.classList.remove("w-user-closed");
    el.style.display = "flex";
    el.style.zIndex = "30";
    if (el.dataset.wsize || state.pos[id]) {
      applyPos(id);
      return;
    }
    if (!document.body.classList.contains("jopen")) return;
    el.style.left = "174px";
    el.style.top = "58px";
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.transform = "none";
    el.style.width = "min(980px, max(360px, calc(100vw - 640px)))";
    el.style.maxHeight = "calc(100vh - 80px)";
    el.style.zIndex = "30";
    el.style.display = "flex";
  }
  function showConcept(n) {
    if (state.pin.concept) return !state.closed.concept;
    if (state.closed.concept) return false;
    return n < 5;
  }
  function showChecks(n) {
    if (state.pin.checks) return !state.closed.checks;
    if (state.closed.checks) return false;
    return n >= 5;
  }
  function applyChrome() {
    const n = step();
    if (seenStep == null) seenStep = n;
    else if (n !== seenStep) {
      seenStep = n;
      delete state.closed.concept;
      delete state.closed.checks;
      delete state.pin.concept;
      delete state.pin.checks;
      save();
    }
    const sKey = (() => { const s = sel(); return s && s.id ? s.type + ":" + s.id : ""; })();
    if (sKey && sKey !== selKey) delete state.closed.props;
    selKey = sKey;

    document.body.classList.add("wheel-on");
    document.body.classList.toggle("hide-hud", !(state.pin.hud && !state.closed.hud));
    document.body.classList.toggle("hide-legend", !!state.closed.legend);
    document.body.classList.toggle("hide-hint", true);
    document.body.classList.toggle("hide-storeys", !!state.closed.storeys);
    document.body.classList.toggle("hide-concept", !showConcept(n));
    document.body.classList.toggle("hide-checks", !showChecks(n));

    const jarvisEl = document.getElementById("jarvis");
    if (jarvisEl && document.body.classList.contains("jopen")) jarvisEl.classList.remove("w-user-closed");
    const roomsEl = document.getElementById("rooms");
    if (roomsEl && document.body.classList.contains("roomsopen")) roomsEl.classList.remove("w-user-closed");

    for (const id of Object.keys(WINDOWS)) {
      const el = document.getElementById(id);
      if (!el) continue;
      if (id === "rulebook" && document.body.classList.contains("rbook")) {
        state.closed.rulebook = false;
        el.classList.remove("w-user-closed");
        el.style.display = "flex";
        el.style.zIndex = "40";
        applyPos(id);
        continue;
      }
      if (id === "toolbar") {
        el.classList.remove("w-user-closed");
        continue;
      }
      if (state.closed[id] && id !== "jarvis" && id !== "rooms") el.classList.add("w-user-closed");
      else if (!state.closed[id]) el.classList.remove("w-user-closed");
      applyPos(id);
    }
    const props = document.getElementById("props");
    if (props && state.closed.props) props.classList.add("w-user-closed");
    if (!state.closed.legend) {
      const leg = document.getElementById("legend");
      if (leg) leg.style.display = "flex";
    }
    if (state.pin.checks && !state.closed.checks) {
      const ch = document.getElementById("checks");
      if (ch) ch.style.display = "flex";
    }
    if (showConcept(n)) {
      const c = document.getElementById("concept");
      if (c && c.style.display === "none") c.style.display = "flex";
    }
    dockEditor("ahued", document.body.classList.contains("ahued"));
    dockEditor("shafted", document.body.classList.contains("shafted"));
    paintChip();
    armWindows();
    if (root && !root.hidden) paintWheel();
    syncBundle();
  }
  function schedule() {
    if (drag || raf) return;
    raf = requestAnimationFrame(() => { raf = 0; try { applyChrome(); } catch (e) { /* render */ } });
  }

  function startDrag(el, e) {
    const r = el.getBoundingClientRect();
    drag = { el, id: el.id, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false };
    el.style.zIndex = String(++zTop);
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
  }
  function onDown(e) {
    if (e.button === 0 && window.__kcArrowCommit) window.__kcArrowCommit();
    if (e.button != null && e.button !== 0) return;
    const close = e.target.closest && e.target.closest("[data-wclose]");
    if (close) {
      e.preventDefault();
      e.stopPropagation();
      closeWindow(close.dataset.wclose);
      return;
    }
    const resize = e.target.closest && e.target.closest("[data-wresize]");
    if (resize) {
      const el = document.getElementById(resize.dataset.wresize) || resize.parentElement;
      if (el) startResize(el, resize.dataset.edge || "se", e);
      return;
    }
    const grip = e.target.closest && e.target.closest("[data-wgrip]");
    if (grip) {
      const el = document.getElementById(grip.dataset.wgrip) || grip.parentElement;
      if (el) startDrag(el, e);
      return;
    }
    const self = e.target.closest && e.target.closest("[data-wdrag=self]");
    if (self && !e.target.closest("button, a, input, select, textarea, label")) { startDrag(self, e); return; }
    if (root && !root.hidden && sticky && !(e.target.closest && e.target.closest("#navwheel"))) {
      closeWheel();
      e.preventDefault();
      e.stopPropagation();
    }
  }
  function startResize(el, edge, e) {
    const r = el.getBoundingClientRect();
    drag = { el, id: el.id, mode: "resize", edge, x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height, moved: false };
    el.style.zIndex = String(++zTop);
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.transform = "none";
    el.style.maxWidth = "none";
    el.style.maxHeight = "none";
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
    e.stopPropagation();
  }
  function applyResize(e) {
    const el = drag.el;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
    const edge = drag.edge || "se";
    const minW = 120;
    const minH = 36;
    let l = drag.l;
    let t = drag.t;
    let w = drag.w;
    let h = drag.h;
    if (edge.indexOf("e") >= 0) w = drag.w + dx;
    if (edge.indexOf("s") >= 0) h = drag.h + dy;
    if (edge.indexOf("w") >= 0) { w = drag.w - dx; l = drag.l + dx; }
    if (edge.indexOf("n") >= 0) { h = drag.h - dy; t = drag.t + dy; }
    if (w < minW) { if (edge.indexOf("w") >= 0) l -= minW - w; w = minW; }
    if (h < minH) { if (edge.indexOf("n") >= 0) t -= minH - h; h = minH; }
    w = Math.min(w, window.innerWidth - 8);
    h = Math.min(h, window.innerHeight - 8);
    l = Math.max(-20, Math.min(l, window.innerWidth - 48));
    t = Math.max(0, Math.min(t, window.innerHeight - 32));
    el.style.left = Math.round(l) + "px";
    el.style.top = Math.round(t) + "px";
    el.style.width = Math.round(w) + "px";
    el.style.height = Math.round(h) + "px";
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.transform = "none";
    el.style.maxWidth = "none";
    el.style.maxHeight = "none";
    el.style.minWidth = "0";
    el.style.minHeight = "0";
    el.dataset.wsize = "1";
    if (el.style.display === "block") el.style.display = "flex";
  }
  function onDrag(e) {
    if (!drag) return;
    if (drag.mode === "resize") { applyResize(e); return; }
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
    const el = drag.el;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let left = e.clientX - drag.dx;
    let top = e.clientY - drag.dy;
    left = Math.max(0, Math.min(left, window.innerWidth - 48));
    top = Math.max(0, Math.min(top, window.innerHeight - 32));
    el.style.left = left + "px";
    el.style.top = top + "px";
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.transform = "none";
    el.style.width = w + "px";
    el.style.height = h + "px";
  }
  function onUp() {
    if (!drag) return;
    const el = drag.el;
    if (drag.moved && el.id) {
      if (el.id !== "storeys") clearStoreys(el);
      state.pos[el.id] = { l: el.offsetLeft, t: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      el.dataset.userpos = "1";
      save();
    }
    drag.moved && el.id === "stepchip" && (el.dataset.suppress = "1");
    drag = null;
  }

  function onChipClick(e) {
    const chip = document.getElementById("stepchip");
    if (!chip || !chip.contains(e.target)) return;
    if (chip.dataset.suppress) { delete chip.dataset.suppress; e.preventDefault(); e.stopPropagation(); return; }
    const b = e.target.closest("[data-step]");
    if (!b) return;
    goStep(+b.dataset.step);
  }

  css();
  document.body.classList.add("wheel-on", "hide-hud", "hide-legend", "hide-hint");
  px = window.innerWidth / 2;
  py = window.innerHeight / 2;
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("keydown", onEsc, true);
  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointermove", onDrag, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onUp, true);
  document.addEventListener("click", onChipClick, true);
  window.addEventListener("blur", () => { spaceDown = false; });
  new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(() => { try { armWindows(); } catch (e) { /* render */ } }).observe(document.body, { childList: true });

  function boot() {
    const prev = window.__afterJarvisRender;
    window.__afterJarvisRender = function () {
      try { prev && prev(); } catch (e) { /* previous */ }
      try { applyChrome(); } catch (e) { /* render */ }
    };
    try { applyChrome(); } catch (e) { /* early */ }
  }
  if (document.readyState === "complete" || document.readyState === "interactive") boot();
  else document.addEventListener("DOMContentLoaded", boot);
  try { paintChip(); armWindows(); } catch (e) { /* early */ }
  function armIfPanel(node) {
    if (!node || node.nodeType !== 1 || !node.id || node.id === "stepchip" || node.id === "stepbar") return;
    if (!node.classList || !node.classList.contains("panel")) return;
    watch(node);
    guardContent(node);
    ensureGrip(node, node.id);
    ensureHandles(node, node.id);
    if (state.pos[node.id]) applyPos(node.id);
  }
  const bodyAppend = document.body.appendChild.bind(document.body);
  document.body.appendChild = function (node) {
    const out = bodyAppend(node);
    try { armIfPanel(node); } catch (e) { /* late panel */ }
    return out;
  };

  window.__wheel = {
    open: (x, y) => openWheel(x, y),
    close: closeWheel,
    show: (id) => showPanel(id, id === "checks" || id === "concept" || id === "storeys" || id === "props" ? "flex" : undefined),
    hide: (id) => hidePanel(id),
    isShown: (id) => isShown(id),
    front: (id) => front(id),
    refresh: function () { try { applyChrome(); } catch (e) { /* render */ } },
    hit,
    sector,
    get layer() { return layer; },
    get hot() { return hotId; },
    slots: () => rings(),
  };

  document.addEventListener("click", (ev) => {
    const b = ev.target.closest && ev.target.closest("#dock [data-p]");
    if (!b) return;
    ev.preventDefault();
    ev.stopPropagation();
    const id = b.dataset.p;
    if (isShown(id)) hidePanel(id);
    else showPanel(id, id === "checks" || id === "concept" || id === "storeys" ? "flex" : undefined);
  }, true);

  let kcRight = false;
  function kcEditable(t) {
    return !!(t && t.closest && t.closest("input, textarea, select, [contenteditable]"));
  }
  function kcOnCanvas(t) {
    if (!t) return false;
    if (t.tagName === "CANVAS") return true;
    return !!(t.closest && t.closest("canvas"));
  }
  document.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 2) return;
    kcRight = kcOnCanvas(ev.target);
  }, true);
  document.addEventListener("pointerup", (ev) => {
    if (ev.button === 2) setTimeout(() => { kcRight = false; }, 0);
  }, true);
  document.addEventListener("contextmenu", (ev) => {
    if (kcEditable(ev.target) && !kcRight) return;
    ev.preventDefault();
  }, true);
})();
