/* UI declutter: one-row top bar (View ▾ / File ▾ menus), compact tool dock,
   and one right dock that shows a single panel at a time with tabs.
   No engineering behaviour lives here; buttons keep their own handlers. */
(function () {
  if (!window.__BUILDING) return;
  var VIEW = ["#uifind", "corrbtn", "-", "colorbtn", "cleanbtn", "originbtn", "voidbtn", "#uifire", "#uicomp", "-", "v8-filter", "setbtn"];
  var FILE = ["newbtn", "loadbtn", "cpbtn", "csvbtn"];
  var LBL = { colorbtn: "Colour mode", cleanbtn: "Clean 3D", voidbtn: "Ceiling void", "v8-filter": "Box select filter", newbtn: "New project", loadbtn: "Open…", csvbtn: "Export CSV", setbtn: "Duct fittings ζ" };
  var KEYS = { colorbtn: "C", savebtn: "Ctrl+S" };
  var DOCK = [
    { id: "fcenter", label: "Findings", full: true },
    { id: "jarvis", label: "Jarvis", full: true },
    { id: "concept", label: "Step" },
    { id: "cstudio", label: "Air" },
    { id: "checks", label: "Checks" },
    { id: "cdview", label: "Corrections", full: true }
  ];
  var order = [];
  var menus = {};

  function $(id) { return document.getElementById(id); }
  function J() { return window.jarvis || window.__jarvisApi || null; }
  function stop(el) { el.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); }); }

  /* ---------- top bar ---------- */
  function virt(id) {
    var b = $(id.slice(1));
    if (b) return b;
    b = document.createElement("button");
    b.type = "button";
    b.id = id.slice(1);
    if (id === "#uifind") {
      b.className = "uiglyph"; b.setAttribute("data-g", "!"); b.setAttribute("data-lbl", "Findings center");
      b.title = "Findings: filter, focus, fix, ask Jarvis";
      b.onclick = function () { if (window.__fcOpen) window.__fcOpen(); };
    } else if (id === "#uifire") {
      b.className = "uiglyph"; b.setAttribute("data-g", "▦"); b.setAttribute("data-lbl", "Fire layer");
      b.title = "Fire compartments and BSK markers on the plan";
      b.onclick = function () { if (window.__uiFire) window.__uiFire(!window.__uiFire()); paintMenus(); };
    } else if (id === "#uicomp") {
      b.className = "uiglyph"; b.setAttribute("data-g", "◫"); b.setAttribute("data-lbl", "Fire compartments…");
      b.title = "Edit fire compartments (rooms → compartment, rating)";
      b.onclick = function () { if (window.fcOpen) window.fcOpen(); };
    }
    return b;
  }
  function makeMenu(name, title, ids) {
    var top = $("top");
    var btn = $("uim-" + name);
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button"; btn.id = "uim-" + name; btn.className = "uimbtn";
      btn.innerHTML = title + ' <span class="car">▾</span>';
      btn.title = title + " menu";
      btn.onclick = function (ev) { ev.stopPropagation(); toggle(name); };
    }
    var pop = $("uimenu-" + name);
    if (!pop) {
      pop = document.createElement("div");
      pop.id = "uimenu-" + name; pop.className = "uimenu";
      pop.innerHTML = '<div class="uimh">' + title + "</div>";
      stop(pop);
      pop.addEventListener("click", function (ev) {
        if (ev.target.closest("button")) setTimeout(function () { close(); paintMenus(); }, 0);
      });
      document.body.appendChild(pop);
    }
    ids.forEach(function (id, i) {
      if (id === "-") {
        var hid = "uimhr-" + name + "-" + i;
        if (!$(hid)) { var hr = document.createElement("hr"); hr.id = hid; pop.appendChild(hr); }
        return;
      }
      var b = id.charAt(0) === "#" ? virt(id) : $(id);
      if (!b || b.parentNode === pop) return;
      pop.appendChild(b);
    });
    menus[name] = { btn: btn, pop: pop };
    return btn;
  }
  function toggle(name) {
    var m = menus[name];
    if (!m) return;
    var on = !m.pop.classList.contains("show");
    close();
    if (!on) return;
    paintMenus();
    var r = m.btn.getBoundingClientRect();
    m.pop.style.top = Math.round(r.bottom + 6) + "px";
    m.pop.style.left = Math.round(Math.min(r.left, innerWidth - 240)) + "px";
    m.pop.classList.add("show");
    m.btn.classList.add("open");
  }
  function close() {
    for (var k in menus) { menus[k].pop.classList.remove("show"); menus[k].btn.classList.remove("open"); }
  }
  function paintMenus() {
    for (var k in menus) {
      menus[k].pop.querySelectorAll(":scope > button").forEach(function (b) {
        var words = (b.textContent || "").replace(/\s+/g, "");
        if (LBL[b.id] && (words.length <= 1)) b.setAttribute("data-lbl", LBL[b.id]);
        else if (words.length > 1 && b.id.indexOf("ui") !== 0) b.removeAttribute("data-lbl");
        var k2 = KEYS[b.id];
        var kk = b.querySelector(".uik");
        if (k2 && !kk) { kk = document.createElement("span"); kk.className = "uik"; kk.textContent = k2; b.appendChild(kk); }
      });
    }
    var fire = $("uifire");
    if (fire) {
      var on = !!(window.__uiFire && window.__uiFire());
      fire.classList.toggle("on", on);
      var ck = fire.querySelector(".uick");
      if (!ck) { ck = document.createElement("span"); ck.className = "uick"; fire.appendChild(ck); }
      ck.textContent = on ? "ON" : "OFF";
    }
  }
  function sep(after) {
    var top = $("top");
    if (!after || after.parentNode !== top) return;
    var n = after.nextElementSibling;
    if (n && n.classList.contains("uisep")) return;
    var s = document.createElement("span");
    s.className = "uisep";
    top.insertBefore(s, n);
  }
  function arrangeTop() {
    var top = $("top");
    if (!top) return;
    var vb = makeMenu("view", "View", VIEW);
    var fb = makeMenu("file", "File", FILE);
    var rooms = $("roomsbtn"), varb = $("varbtn"), save = $("savebtn"), help = $("helpbtn");
    if (vb.parentNode !== top && rooms && rooms.parentNode === top) top.insertBefore(vb, rooms.nextSibling);
    if (save && save.parentNode === top && fb.parentNode !== top) top.insertBefore(fb, save.nextSibling);
    if (help && help.parentNode === top && fb.parentNode === top && fb.nextSibling !== help) top.insertBefore(help, fb.nextSibling);
    if (varb && varb.parentNode === top && save && varb.nextSibling !== save) top.insertBefore(save, varb.nextSibling);
    sep(vb);
    paintMenus();
  }

  /* ---------- shaft tools grouped into one "Shafts ▾" pill ---------- */
  var SHAFT = ["srect", "spoly", "spick", "smake"];
  function shaftMenu() {
    var tb = $("toolbar");
    if (!tb) return;
    var first = tb.querySelector('[data-a="srect"]');
    var btn = $("uitb-shaft");
    if (!btn) {
      if (!first) return;
      btn = document.createElement("button");
      btn.type = "button"; btn.id = "uitb-shaft"; btn.className = "tool uitb-menu";
      btn.title = "Shaft tools: rectangle, polygon, pick area, make shaft";
      btn.innerHTML = (first.querySelector("svg") ? first.querySelector("svg").outerHTML : "") + '<span>Shafts</span><span class="car">▾</span>';
      btn.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); toggleShaft(); };
      tb.insertBefore(btn, first);
    }
    var pop = $("uitb-shaftmenu");
    if (!pop) {
      pop = document.createElement("div");
      pop.id = "uitb-shaftmenu"; pop.className = "uimenu";
      pop.innerHTML = '<div class="uimh">Shaft tools</div>';
      stop(pop);
      pop.addEventListener("click", function (ev) { if (ev.target.closest("button")) setTimeout(closeShaft, 0); });
      document.body.appendChild(pop);
    }
    SHAFT.forEach(function (a) {
      var all = document.querySelectorAll('#toolbar [data-a="' + a + '"], #uitb-shaftmenu [data-a="' + a + '"]');
      if (!all.length) return;
      var keep = all[all.length - 1];
      for (var k = 0; k < all.length - 1; k++) all[k].remove();
      if (keep.parentNode !== pop) pop.appendChild(keep);
    });
    var on = SHAFT.some(function (a) { var b = pop.querySelector('[data-a="' + a + '"]'); return b && b.classList.contains("active"); });
    btn.classList.toggle("active", on);
  }
  function toggleShaft() {
    var pop = $("uitb-shaftmenu"), btn = $("uitb-shaft");
    if (!pop || !btn) return;
    var on = !pop.classList.contains("show");
    close();
    if (!on) return;
    var r = btn.getBoundingClientRect();
    pop.classList.add("show");
    var w = pop.getBoundingClientRect().width;
    pop.style.left = Math.round(Math.min(r.left, innerWidth - w - 8)) + "px";
    pop.style.top = Math.round(r.top - pop.getBoundingClientRect().height - 6) + "px";
    btn.classList.add("open");
  }
  function closeShaft() {
    var pop = $("uitb-shaftmenu"), btn = $("uitb-shaft");
    if (pop) pop.classList.remove("show");
    if (btn) btn.classList.remove("open");
  }

  /* ---------- tool dock ---------- */
  function fitToolbar() {
    var tb = $("toolbar");
    if (!tb) return;
    tb.classList.remove("uip-tight", "uip-wrap");
    if (tb.scrollWidth > tb.clientWidth + 2) tb.classList.add("uip-tight");
    if (tb.scrollWidth > tb.clientWidth + 2) tb.classList.add("uip-wrap");
  }

  /* ---------- right dock ---------- */
  function isOpen(el) {
    if (!el || el.classList.contains("w-user-closed")) return false;
    var cs = getComputedStyle(el);
    if (cs.display === "none") return false;
    var r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 20;
  }
  function tabs() {
    var t = $("uidock-tabs");
    if (!t) {
      t = document.createElement("div");
      t.id = "uidock-tabs";
      stop(t);
      t.addEventListener("click", function (ev) {
        var b = ev.target.closest("button[data-d]");
        if (!b) return;
        front(b.dataset.d);
      });
      document.body.appendChild(t);
    }
    return t;
  }
  function front(id) {
    var i = order.indexOf(id);
    if (i >= 0) order.splice(i, 1);
    order.push(id);
    layout();
  }
  function measure() {
    var root = document.documentElement.style;
    var top = $("top"), tb = $("toolbar"), hud = $("qhud");
    var t = top ? top.getBoundingClientRect().bottom + 8 : 60;
    var bottom = (hud ? hud.getBoundingClientRect().top : innerHeight) - 8;
    if (tb && isOpen(tb)) {
      var r = tb.getBoundingClientRect();
      if (r.right > innerWidth - 12 - 400) bottom = Math.min(bottom, r.top - 8);
    }
    var w = Math.min(400, Math.max(300, innerWidth - 24));
    root.setProperty("--uip-top", Math.round(t) + "px");
    root.setProperty("--uip-bottom", Math.round(bottom) + "px");
    root.setProperty("--uip-w", w + "px");
  }
  function label(d) {
    if (d.id === "fcenter") {
      var n = window.__kcFindingCount ? window.__kcFindingCount().n : 0;
      return d.label + (n ? " <b>" + n + "</b>" : "");
    }
    return d.label;
  }
  function layout() {
    measure();
    var open = [];
    DOCK.forEach(function (d) {
      var el = $(d.id);
      if (!el) return;
      el.classList.add("uip-dock");
      el.classList.toggle("uip-full", !!d.full);
      if (isOpen(el)) open.push(d);
      else el.classList.remove("uip-behind");
    });
    var ids = open.map(function (d) { return d.id; });
    order = order.filter(function (id) { return ids.indexOf(id) >= 0; });
    ids.forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });
    var cur = order[order.length - 1] || null;
    open.forEach(function (d) { $(d.id).classList.toggle("uip-behind", d.id !== cur); });
    document.body.classList.toggle("uip-tabs", open.length > 1);
    document.documentElement.style.setProperty("--uip-dockw", open.length ? "var(--uip-w)" : "0px");
    var t = tabs();
    var html = open.length > 1 ? DOCK.filter(function (d) { return ids.indexOf(d.id) >= 0; }).map(function (d) {
      return '<button type="button" data-d="' + d.id + '" class="' + (d.id === cur ? "on" : "") + '" title="' + d.label + '">' + label(d) + "</button>";
    }).join("") : "";
    if (t.innerHTML !== html) t.innerHTML = html;
    fitToolbar();
  }
  window.__uiDock = { front: front, layout: layout, order: function () { return order.slice(); } };

  /* ---------- boot ---------- */
  function boot() {
    document.body.classList.add("uip");
    arrangeTop();
    shaftMenu();
    document.addEventListener("pointerdown", function (ev) {
      if (ev.target.closest && ev.target.closest("#uitb-shaftmenu,#uitb-shaft")) return;
      closeShaft();
      if (!ev.target.closest || ev.target.closest(".uimenu,.uimbtn")) return;
      close();
    }, true);
    addEventListener("keydown", function (ev) { if (ev.key === "Escape") { close(); closeShaft(); } });
    addEventListener("resize", function () { close(); layout(); });
    layout();
    setInterval(function () { try { arrangeTop(); shaftMenu(); layout(); } catch (e) { /* keep the view */ } }, 300);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(boot, 0); });
  else setTimeout(boot, 0);
})();
