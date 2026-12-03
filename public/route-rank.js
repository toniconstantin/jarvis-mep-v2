/* Ranks rule-engine route candidates with the offline ONNX model.
   The rule engine still draws the routes. This only reorders a preview.
   Nothing is written into the project until Accept. */
(function () {
  if (!window.__BUILDING) return;
  const KEY = "jarvis-nn-rank";
  const LOG = "jarvis-nn-feedback";
  const core = window.RankCore;
  let model = null;

  function loadModel() {
    if (!core) return null;
    try {
      const xhr = new XMLHttpRequest();
      const url = new URL("models/route-ranker.onnx", document.baseURI).href;
      xhr.open("GET", url, false);
      xhr.overrideMimeType("text/plain; charset=x-user-defined");
      xhr.send(null);
      if (xhr.status && xhr.status !== 200) return null;
      const text = xhr.responseText || "";
      if (text.length < 32) return null;
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 255;
      return core.parseOnnx(bytes);
    } catch (e) {
      return null;
    }
  }

  try { model = loadModel(); } catch (e) { model = null; }

  function rankOn() {
    if (!model) return false;
    try { return localStorage.getItem(KEY) !== "0"; } catch (e) { return true; }
  }

  function setRankOn(on) {
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* private mode */ }
  }

  function storeyData(st) {
    const node = document.getElementById("storey-" + st);
    if (!node) return null;
    try { return JSON.parse(node.textContent); } catch (e) { return null; }
  }

  function kindOf(room) {
    const n = ((room.name || "") + " " + (room.din || "")).toLowerCase();
    if (/flur|corridor|traffic|diele|gang/.test(n)) return "corridor";
    if (/besprech|meeting|konferenz|conference/.test(n)) return "meeting";
    if (/server|rechen|technik|elt/.test(n)) return "server";
    if (/\bwc\b|toilet|sanitär|sanitar/.test(n)) return "wc";
    return "other";
  }

  const ctxCache = new Map();
  function baseContext(st, shaftId) {
    const key = st + "|" + (shaftId || "");
    if (ctxCache.has(key)) return ctxCache.get(key);
    const data = storeyData(st) || { rooms: [], walls: [] };
    const rooms = [];
    for (const room of data.rooms || []) {
      if (!room.pts || room.pts.length < 3) continue;
      const kind = kindOf(room);
      if (kind === "other") continue;
      rooms.push({ kind, pts: room.pts });
    }
    const walls = [];
    for (const w of data.walls || []) {
      if (!w || w.length < 4) continue;
      const len = Math.hypot(w[2] - w[0], w[3] - w[1]);
      if (len < 0.4) continue;
      walls.push([w[0], w[1], w[2], w[3]]);
    }
    let shaft = null;
    let flow = 1800;
    try {
      const c = window.jarvis && window.jarvis.concept;
      const sh = c && (c.shafts || []).find((s) => s.id === shaftId);
      if (sh) shaft = [sh.x, sh.y];
      const zones = (c && c.zones && c.zones[st]) || [];
      let q = 0;
      for (const z of zones) {
        if (shaftId && z.shaftId !== shaftId) continue;
        q += (+z.qSup || 0) + (+z.qEta || 0) + (+z.flow || 0);
      }
      if (q > 50) flow = q;
    } catch (e) { /* concept not ready */ }
    const ctx = { flow, clearance: 0.1, rooms, walls, shaft };
    ctxCache.set(key, ctx);
    return ctx;
  }

  function nearWalls(walls, pts) {
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const p of pts) {
      if (p[0] < minx) minx = p[0];
      if (p[1] < miny) miny = p[1];
      if (p[0] > maxx) maxx = p[0];
      if (p[1] > maxy) maxy = p[1];
    }
    minx -= 0.2; maxx += 0.2; miny -= 0.2; maxy += 0.2;
    const out = [];
    for (const w of walls) {
      const x1 = w[0] < w[2] ? w[0] : w[2];
      const x2 = w[0] < w[2] ? w[2] : w[0];
      const y1 = w[1] < w[3] ? w[1] : w[3];
      const y2 = w[1] < w[3] ? w[3] : w[1];
      if (x2 < minx || x1 > maxx || y2 < miny || y1 > maxy) continue;
      out.push(w);
      if (out.length >= 240) break;
    }
    return out;
  }

  function contextFor(item) {
    const base = baseContext(item.storey, item.shaftId);
    return {
      flow: base.flow,
      clearance: base.clearance,
      rooms: base.rooms,
      walls: nearWalls(base.walls, item.pts),
      shaft: base.shaft,
    };
  }

  function clean(pts) {
    const out = [];
    for (const p of pts) {
      if (!p) continue;
      const q = [+p[0], +p[1]];
      if (!isFinite(q[0]) || !isFinite(q[1])) continue;
      const prev = out[out.length - 1];
      if (prev && Math.hypot(q[0] - prev[0], q[1] - prev[1]) < 0.05) continue;
      out.push(q);
    }
    return out;
  }

  function altPaths(pts) {
    if (!pts || pts.length < 2) return [];
    const a = pts[0], b = pts[pts.length - 1];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const raw = [
      pts,
      [a, [b[0], a[1]], b],
      [a, [a[0], b[1]], b],
      [a, [mx, a[1]], [mx, b[1]], b],
      [a, [a[0], my], [b[0], my], b],
      [a, [a[0] + 2.4, a[1]], [a[0] + 2.4, b[1]], b],
      [a, [a[0] - 2.4, a[1]], [a[0] - 2.4, b[1]], b],
      [a, [a[0], a[1] + 2.4], [b[0], a[1] + 2.4], b],
      [a, [a[0], a[1] - 2.4], [b[0], a[1] - 2.4], b],
    ];
    const out = [];
    const seen = new Set();
    for (const path of raw) {
      const c = clean(path);
      if (c.length < 2) continue;
      const key = c.map((p) => p[0].toFixed(2) + "," + p[1].toFixed(2)).join(";");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
    return out;
  }

  function pathKey(pts) {
    return pts.map((p) => (+p[0]).toFixed(2) + "," + (+p[1]).toFixed(2)).join(";");
  }

  function snapshot(items) {
    return items.map((it) => {
      const copy = Object.assign({}, it);
      copy.pts = (it.pts || []).map((p) => [p[0], p[1]]);
      return copy;
    });
  }

  function groupOf(it) {
    return [it.level || "", it.kind || "", it.storey || "", it.shaftId || "", it.branch ? "b" : "s", it.name || ""].join("|");
  }

  function expand(St) {
    const primaries = [];
    const rest = [];
    St.items.forEach((it, i) => {
      if (it.branch || !it.pts || it.pts.length < 2) rest.push(it);
      else primaries.push([it, i]);
    });
    const next = [];
    for (const [item, ruleIndex] of primaries) {
      const baseName = item.name;
      const paths = altPaths(item.pts);
      paths.forEach((pts, alt) => {
        if (alt === 0) {
          item.pts = pts;
          item._rank = true;
          item._altIndex = 0;
          item._ruleIndex = ruleIndex;
          item._group = groupOf(item);
          item._baseName = baseName;
          next.push(item);
          return;
        }
        const copy = Object.assign({}, item);
        copy.id = item.id + "~" + alt;
        copy.pts = pts;
        copy.on = false;
        copy.edited = false;
        copy.breaks = null;
        copy.name = baseName + " · alt " + alt;
        copy._rank = true;
        copy._altIndex = alt;
        copy._ruleIndex = ruleIndex;
        copy._group = item._group;
        copy._baseName = baseName;
        next.push(copy);
      });
    }
    St.items = next.concat(rest);
  }

  function closestOnPath(pts, p) {
    let best = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      let t = l2 < 1e-8 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      const x = a[0] + t * dx, y = a[1] + t * dy;
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (!best || d < best.d) best = { x, y, d };
    }
    return best;
  }

  function selectTop(St) {
    const ranked = St.items.filter((it) => it._rank);
    const branches = St.items.filter((it) => it.branch);
    const others = St.items.filter((it) => !it._rank && !it.branch);
    if (!ranked.length || !model) throw new Error("nothing to score");
    const vectors = [];
    for (const it of ranked) {
      const feat = core.featuresOf(it.pts, contextFor(it));
      it._feat = feat;
      vectors.push(core.vector(feat));
    }
    const scores = core.scoreRows(model, vectors);
    ranked.forEach((it, i) => {
      it.nnScore = scores[i];
      it.nn = true;
      if (!isFinite(it.nnScore)) throw new Error("bad score");
    });

    const groups = new Map();
    for (const it of ranked) {
      const pk = pathKey(it.pts);
      if (!groups.has(it._group)) groups.set(it._group, []);
      const bucket = groups.get(it._group);
      const dup = bucket.find((v) => pathKey(v.pts) === pk);
      if (dup) {
        if (it.nnScore > dup.nnScore + 1e-6 || (Math.abs(it.nnScore - dup.nnScore) <= 1e-6 && it._altIndex < dup._altIndex)) {
          bucket[bucket.indexOf(dup)] = it;
        }
        continue;
      }
      bucket.push(it);
    }
    const groupList = [];
    for (const [key, vars] of groups) {
      vars.sort((a, b) => (b.nnScore - a.nnScore) || (a._altIndex - b._altIndex) || (a._ruleIndex - b._ruleIndex));
      groupList.push({ key, vars, score: vars[0].nnScore, rule: vars[0]._ruleIndex });
    }
    groupList.sort((a, b) => (b.score - a.score) || (a.rule - b.rule));

    const needed = new Set();
    for (const br of branches) if (br.parentItem) needed.add(br.parentItem);

    const pickedGroups = [];
    for (const g of groupList) {
      if (pickedGroups.length >= 3) break;
      pickedGroups.push(g);
    }
    for (const g of groupList) {
      const original = g.vars.find((v) => v._altIndex === 0) || g.vars[0];
      if (needed.has(original.id) && !pickedGroups.includes(g)) pickedGroups.push(g);
    }
    pickedGroups.sort((a, b) => (b.score - a.score) || (a.rule - b.rule));

    const picked = [];
    for (const g of pickedGroups) picked.push(g.vars[0]);
    if (picked.length < 3) {
      for (const g of pickedGroups) {
        for (let i = 1; i < g.vars.length && picked.length < 3; i++) picked.push(g.vars[i]);
      }
    }
    const winnerOf = new Map();
    for (const g of groupList) winnerOf.set(g.key, g.vars[0]);
    for (const it of picked) it.on = winnerOf.get(it._group) === it;
    picked.sort((a, b) => (b.nnScore - a.nnScore) || (a._ruleIndex - b._ruleIndex) || (a._altIndex - b._altIndex));

    const originalId = new Map();
    for (const g of groupList) {
      const original = g.vars.find((v) => v._altIndex === 0) || g.vars[0];
      const winner = g.vars[0];
      originalId.set(original.id, picked.includes(winner) && winner.on ? winner : null);
    }
    const keptBranches = [];
    for (const br of branches) {
      if (!br.parentItem) {
        keptBranches.push(br);
        continue;
      }
      const winner = originalId.get(br.parentItem);
      if (!winner) continue;
      br.parentItem = winner.id;
      const hit = closestOnPath(winner.pts, br.pts[0]);
      if (hit) br.pts[0] = [+hit.x.toFixed(2), +hit.y.toFixed(2)];
      keptBranches.push(br);
    }
    St.items = picked.concat(keptBranches).concat(others);
    St.nn = true;
    const shown = picked.length;
    const considered = ranked.length;
    St.msg = "Ranked by the route model · showing " + shown + " of " + considered + ". Preview only — nothing is applied until you accept.";
  }

  const origAnnotate = window.__routeAnnotate;
  window.__routeAnnotate = function () {
    const St = window.__rrSuggest && window.__rrSuggest();
    if (!St || !St.items) {
      if (origAnnotate) origAnnotate();
      return;
    }
    if (St._nnDone) return;
    St._nnDone = true;
    if (!rankOn()) {
      St.nn = false;
      if (origAnnotate) origAnnotate();
      return;
    }
    const backup = snapshot(St.items);
    try {
      expand(St);
      if (origAnnotate) origAnnotate();
      selectTop(St);
    } catch (e) {
      St.items = backup;
      St.nn = false;
      St.msg = "";
      if (origAnnotate) origAnnotate();
    }
  };

  function roundFeat(feat) {
    const out = {};
    if (!feat) return out;
    for (const k of core.FEATURES) {
      const v = +feat[k] || 0;
      out[k] = Math.round(v * 1000) / 1000;
    }
    return out;
  }

  function logDecision(decision) {
    const St = window.__rrSuggest && window.__rrSuggest();
    if (!St || !St.nn || !St.items) return;
    const routes = [];
    for (const it of St.items) {
      if (!it.nn) continue;
      let feat = it._feat;
      try { feat = core.featuresOf(it.pts, contextFor(it)); } catch (e) { /* keep last */ }
      routes.push({
        score: it.nnScore == null ? null : Math.round(it.nnScore * 10000) / 10000,
        on: !!it.on,
        taken: decision === "accept" && !!it.on,
        features: roundFeat(feat),
      });
    }
    if (!routes.length) return;
    const row = {
      decision,
      level: St.level || "",
      mode: St.mode || "",
      at: Date.now(),
      routes,
    };
    let log = [];
    try { log = JSON.parse(localStorage.getItem(LOG) || "[]"); } catch (e) { log = []; }
    if (!Array.isArray(log)) log = [];
    log.push(row);
    if (log.length > 400) log = log.slice(log.length - 400);
    try { localStorage.setItem(LOG, JSON.stringify(log)); } catch (e) { /* quota */ }
    window.__nnFeedback = log;
  }

  document.addEventListener("click", (ev) => {
    const el = ev.target && ev.target.closest && ev.target.closest("[data-sg]");
    if (!el) return;
    const act = el.dataset.sg;
    if (act === "ok") logDecision("accept");
    else if (act === "reject") logDecision("reject");
  }, true);

  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (!t || !t.classList || !t.classList.contains("nn-toggle")) return;
    if (!model) {
      t.checked = false;
      return;
    }
    setRankOn(!!t.checked);
    const St = window.__rrSuggest && window.__rrSuggest();
    if (St && St.phase === "review" && window.__rrSuggestRun) {
      window.__rrSuggestRun(St.level, St.mode, St.storey);
    }
  }, true);

  function toggleHtml() {
    const on = rankOn();
    const dis = model ? "" : " disabled";
    const title = model ? "Score the rule engine's routes with the trained model" : "No model file — suggestions stay in rule order";
    return `<label class="sgnn" title="${title}"><input type="checkbox" class="nn-toggle"${on ? " checked" : ""}${dis}> Rank routes with model</label>`;
  }

  const origRules = window.__routeRulesHtml;
  if (origRules) {
    window.__routeRulesHtml = function () {
      return toggleHtml() + origRules();
    };
  }

  let decorating = false;
  function decorate(panel) {
    if (!panel || decorating) return;
    decorating = true;
    try {
      let box = panel.querySelector(".nn-toggle");
      if (!box) {
        const holder = document.createElement("div");
        holder.innerHTML = toggleHtml();
        const anchor = panel.querySelector(".sgnote") || panel.querySelector(".sghead");
        if (anchor) anchor.insertAdjacentElement("afterend", holder.firstChild);
        else panel.insertAdjacentElement("afterbegin", holder.firstChild);
      } else if (document.activeElement !== box) {
        box.checked = rankOn();
        box.disabled = !model;
      }
      const St = window.__rrSuggest && window.__rrSuggest();
      const head = panel.querySelector(".sghead");
      if (head) {
        let chip = head.querySelector(".nnchip");
        if (St && St.nn) {
          if (!chip) {
            chip = document.createElement("span");
            chip.className = "chip nnchip";
            chip.textContent = "NN";
            const sp = head.querySelector(".sp");
            if (sp) head.insertBefore(chip, sp);
            else head.appendChild(chip);
          }
        } else if (chip) chip.remove();
      }
      if (!St || !St.items) return;
      for (const row of panel.querySelectorAll(".sgi")) {
        const input = row.querySelector("[data-sgi]");
        const id = input && input.dataset.sgi;
        const item = id && St.items.find((x) => x.id === id);
        const title = row.querySelector(".sgt b");
        if (!title) continue;
        let badge = title.querySelector(".nnbadge");
        if (item && item.nn) {
          if (!badge) {
            badge = document.createElement("span");
            badge.className = "nnbadge";
            badge.textContent = "NN";
            title.appendChild(badge);
          }
          const small = row.querySelector("small");
          if (small && item.nnScore != null && !small.querySelector(".nnscore")) {
            const s = document.createElement("span");
            s.className = "nnscore";
            s.textContent = " · " + item.nnScore.toFixed(2);
            small.appendChild(s);
          }
        } else if (badge) badge.remove();
      }
    } finally {
      decorating = false;
    }
  }

  function watch() {
    const panel = document.getElementById("v10sg");
    if (!panel) {
      setTimeout(watch, 400);
      return;
    }
    let queued = false;
    const obs = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        decorate(panel);
      });
    });
    obs.observe(panel, { childList: true, subtree: true });
    decorate(panel);
  }
  watch();

  const style = document.createElement("style");
  style.textContent = `
.sgnn{display:flex;align-items:center;gap:6px;font-size:12px;margin:4px 0 8px;color:#1b2430}
.sgnn input{accent-color:#1b2430}
.nnbadge{display:inline-block;margin-left:6px;padding:0 4px;border-radius:4px;background:#1b2430;color:#f3c969;font:700 9px/14px ui-monospace,monospace;letter-spacing:.04em;vertical-align:1px}
.nnchip{background:#1b2430 !important;color:#f3c969 !important}
.nnscore{color:#8a6a1a;font-weight:700}
.sglab .nnbadge{margin-right:4px}
`;
  document.head.appendChild(style);

  window.__nnRankOn = rankOn;
  window.__nnModelLoaded = function () { return !!model; };
})();
