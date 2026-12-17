/* global Q, G, Us, ce, fe, mt, Be, me, Ne, Ti, tc, Yt, Zn, Oe, yn, Yn, qt, Je, cn, $e */
/**
 * P50 — pinned ducts (I30) in the app. Pure logic: ./core.js.
 *
 * - Pin / unpin a duct piece or its whole run: properties panel ("Pinned"), Jarvis pin_ducts (a preview the
 *   engineer accepts or rejects), window.jarvis-style API window.JarvisPins.
 * - A pinned piece keeps its route, end nodes, size and height: sizing treats it as size-locked (its solved
 *   section is frozen on pinning), the layer rule treats its height as fixed (pinDz), moves / deletes are refused
 *   (Rx), Fix / Reroute refuse its run, Route storey keeps a zone with a pinned duct as it is (refused in the plan),
 *   side by side and the loop guard never move or drop it.
 * - Guard (jmPinGuard, first thing in every Be()): whatever path still touched a pinned piece, it is put back as it
 *   was; the toast says so and an open preview lists it as refused in its proposal plan.
 * - Toni's rules stay visible: PIN-HEIGHT / PIN-STACK / PIN-SBS findings when a pin conflicts with "never stacked,
 *   as high as possible under the slab, ZUL and ABL side by side". The pin is kept; the conflict is reported.
 */
import { snapshot, enforce, nodeFixed, runOf, applyPin, pinRuleFindings, isPinned } from "./core.js?v=1";

const gv = n => { try { return (0, eval)(n); } catch (e) { return undefined; } };
const setGlobal = (n, v) => { globalThis.__jmSet = v; (0, eval)(n + "=__jmSet"); delete globalThis.__jmSet; };
const code = s => ({ SUP: "ZUL", ETA: "ABL", ODA: "AUL", EHA: "FOL" }[s] || "duct");
const toast = m => { try { me(m); } catch (e) { /* no app */ } };

let base = {}, lastCe = null;
const log = window.__jmPinLog || (window.__jmPinLog = []);

function rebase() { const c = gv("ce"); base = snapshot((c && c.storeys) || {}); lastCe = c; }
function report(out) {
  const items = out.map(o => ({ st: o.st, id: o.id, what: o.what }));
  log.push({ at: Date.now(), items, trial: !!window.__rsTrial });
  if (log.length > 200) log.splice(0, log.length - 200);
  const f = gv("fe");
  if (f && typeof f === "object") {
    const k = f._pinKept || (f._pinKept = []);
    for (const it of items) { const ex = k.find(x => x.st === it.st && x.id === it.id); if (ex) ex.what = [...new Set(ex.what.concat(it.what))]; else k.push({ st: it.st, id: it.id, what: it.what.slice() }); }
  }
  console.info("pins: kept " + items.map(i => i.st + "/" + i.id + " (" + i.what.join(", ") + ")").join("; "));
  if (window.__rsTrial) return;
  const one = items[0];
  setTimeout(() => toast(items.length === 1 ? "Pinned duct " + one.id + " kept as it was (" + one.what.join(", ") + " refused) – unpin it to change it" : items.length + " pinned ducts kept as they were – unpin them to change them"), 0);
}

/** First thing in every Be(): a new model (load, undo, redo, reject, reset) is trusted; an edited one is checked. */
window.jmPinGuard = function () {
  const c = gv("ce");
  if (!c || !c.storeys) return;
  if (c !== lastCe) { rebase(); return; }
  const out = enforce(c.storeys, base);
  if (out.length) report(out);
};
window.jmNodeFixed = function (st, nid) { const c = gv("ce"), S = c && c.storeys && c.storeys[st || gv("G")]; return !!S && nodeFixed(S, nid); };
window.jmSegPinned = function (st, id) { const c = gv("ce"), S = c && c.storeys && c.storeys[st || gv("G")]; return !!(S && isPinned(S.segs[id])); };

/** Pin / unpin (inside Ne / cc / a preview). Freezes the solved size + height on pinning. */
function pinSet(st, ids, on, why) {
  const c = gv("ce"), S = c && c.storeys && c.storeys[st];
  if (!S) return { changed: [], skipped: ids || [] };
  const U = (gv("Us") || {})[st] || {};
  const liveOf = id => { const u = U.segs && U.segs[id]; return u ? { shape: u.shape, w: +u.w, h: +u.h, d: +u.d || 0, dz: u.dz } : null; };
  const r = applyPin(S, ids, on, liveOf, { why, at: new Date().toISOString().slice(0, 10) });
  if (lastCe === c) base = snapshot(c.storeys); else rebase();
  return r;
}
function sizeText(st, id) {
  const s = (gv("ce").storeys[st] || {}).segs[id] || {}, u = (((gv("Us") || {})[st] || {}).segs || {})[id] || {};
  if (s.shape === "round" && s.dMm) return "Ø" + s.dMm;
  if (s.wMm && s.hMm) return s.wMm + "×" + s.hMm;
  return u.w ? (u.shape === "round" ? "Ø" + Math.round((u.d || u.w) * 1000) : Math.round(u.w * 1000) + "×" + Math.round(u.h * 1000)) : "?";
}

/* ---------- properties panel (selection type "seg") ---------- */
window.jmPinProps = function (t) {
  if (t !== "seg") return [];
  const raw = id => Q().segs[id] || {};
  return [
    { k: "pinned", label: "Pinned", kind: "sel", opts: [["", "free"], ["1", "pinned (this piece)"], ["run", "pin the whole run"], ["unrun", "free the whole run"]],
      get: id => (raw(id).pinned ? "1" : ""),
      set: (id, v) => {
        const st = G, run = v === "run" || v === "unrun", on = v === "1" || v === "run";
        const ids = run ? runOf(Q(), id) : [id];
        const r = pinSet(st, ids, on, null);
        if (r.changed.length) setTimeout(() => toast((on ? "Pinned " : "Unpinned ") + r.changed.length + " duct piece(s)" + (on ? " – route, size and height stay; routing, sizing and Jarvis will not change them" : "")), 0);
      } },
    { k: "pinWhy", label: "Pin note", kind: "text", get: id => raw(id).pinWhy || "", set: (id, v) => { const s = raw(id); if (!s.pinned) return; if (v) s.pinWhy = String(v).slice(0, 80); else delete s.pinWhy; } }
  ];
};

/* ---------- plan / 3D: discreet violet outline (thin rim around the duct) + small pin marker (called from Mu) ----------
   P51: the old 1.22× transparent halo covered the whole duct like a wide band. Now: a back-face shell 60 mm wider on
   each side (only its rim shows around the duct, the duct itself keeps its system colour), dark violet edges on the
   duct, and a small round pin marker at the middle of longer pieces. */
const PIN_RIM_M = 0.06;
window.jmPinDeco = function (group, mesh, id) {
  const g = mesh.geometry;
  try { if (!g.boundingBox) g.computeBoundingBox(); } catch { /* no box */ }
  const bb = g.boundingBox, sc = mesh.scale;
  const dims = bb ? [(bb.max.x - bb.min.x) * Math.abs(sc.x), (bb.max.y - bb.min.y) * Math.abs(sc.y), (bb.max.z - bb.min.z) * Math.abs(sc.z)] : [1, 0.3, 0.3];
  const longAx = dims.indexOf(Math.max.apply(null, dims));
  const f = dims.map((d, i) => (i === longAx ? (d + PIN_RIM_M) / Math.max(d, 1e-3) : (d + 2 * PIN_RIM_M) / Math.max(d, 1e-3)));
  const rimMat = new cn({ color: 0x7c3aed, transparent: true, opacity: 0.9, depthWrite: false });
  rimMat.side = 1; // BackSide: only the rim around the duct is visible
  const rim = new Je(g, rimMat);
  rim.position.copy(mesh.position); rim.rotation.copy(mesh.rotation); rim.scale.set(sc.x * f[0], sc.y * f[1], sc.z * f[2]);
  rim.renderOrder = 5; rim.raycast = () => {}; rim.userData = { kind: "pinRim", id }; group.add(rim);
  const e = new yn(new Yn(g), new qt({ color: 0x5b21b6 }));
  e.position.copy(mesh.position); e.rotation.copy(mesh.rotation); e.scale.copy(sc).multiplyScalar(1.01);
  e.renderOrder = 8; e.raycast = () => {}; group.add(e);
  const s = Q().segs[id], a = s && Q().nodes[s.a], b = s && Q().nodes[s.b];
  if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 0.9) return;
  const lb = Zn('<span class="jmpin" title="Pinned duct ' + id + ' (I30)"></span>');
  lb.position.copy(mesh.position); lb.position.y += 0.3; lb.element.classList.add("jmpinw"); group.add(lb);
};
if (!document.getElementById("jmpin-css")) {
  const s = document.createElement("style"); s.id = "jmpin-css";
  s.textContent = ".lbl.jmpinw{background:none;border:0;box-shadow:none;padding:0;z-index:20;margin-top:-24px}.jmpin{position:relative;display:block;width:15px;height:15px;background:#7c3aed;border:2px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 1px 2px rgba(0,0,0,.35);pointer-events:none}.jmpin:after{content:'';position:absolute;left:4px;top:4px;width:5px;height:5px;border-radius:50%;background:#fff}";
  document.head.appendChild(s);
}

/* ---------- layer rule: pins vs. Toni's rules (called from jmLayers after the dz assignment) ---------- */
window.jmPinLayers = function (st, U, raw, res, sh, plen) {
  const pinned = Object.keys(raw.segs || {}).filter(id => isPinned(raw.segs[id]));
  res.pinned = pinned;
  if (!pinned.length) return;
  const JR = window.JarvisRoute;
  const auto = pinned.filter(id => !raw.segs[id].dz);
  let dzFree = null;
  if (JR && JR.assignLayers && auto.some(id => raw.segs[id].pinDz != null)) {
    const free = JR.assignLayers({ nodes: raw.nodes, segs: raw.segs }, id => U.segs[id] && U.segs[id].sys, id => U.segs[id], plen, {
      fixedOf: id => { const s = raw.segs[id]; return s && s.dz ? +s.dz - sh : undefined; },
      insOf: id => { const s = raw.segs[id]; return s && s.insul; },
      hangerM: (ce.settings && +ce.settings.hangerMm > 0 ? +ce.settings.hangerMm / 1000 : 0.05),
      excludeOf: window.jmPlantOf ? window.jmPlantOf(st, raw) : null });
    dzFree = free.dz;
  }
  const lab = id => code(U.segs[id] && U.segs[id].sys) + " " + id;
  const ff = pinRuleFindings(auto, { dz: res.dz, dzFree, clashes: res.clashes, parallel: res.parallel, label: lab });
  if (ff.length) res.findings.push(...ff);
};

/* ---------- Jarvis ---------- */
function idList(v) { return (Array.isArray(v) ? v : String(v == null ? "" : v).split(/[\s,;]+/)).map(x => String(x).trim()).filter(Boolean); }
window.__jmPinDucts = function (a) {
  a = a || {};
  const st0 = a.storey || gv("G");
  const L = gv("$e") || {};
  if (!L[st0]) return { error: "unknown storey " + st0 };
  if (st0 !== gv("G")) { try { Yt(st0); } catch (e) { /* ignore */ } }
  const st = gv("G");
  if (gv("fe")) { toast("Accept or reject the open preview first"); return { error: "open preview", summary: "Accept or reject the open preview first" }; }
  const S = Q();
  let ids = idList(a.segs != null ? a.segs : a.seg);
  if (!ids.length) return { error: "give seg (one duct piece id) or segs (list)" };
  const missing = ids.filter(id => !S.segs[id]);
  if (missing.length) return { error: "no duct " + missing.join(", ") + " on " + st };
  const run = /^(1|yes|true|run|da|ja)$/i.test(String(a.run || ""));
  if (run) { const all = new Set(); ids.forEach(id => runOf(S, id).forEach(k => all.add(k))); ids = [...all]; }
  const on = !/^(no|false|0|off|unpin|free|nu|nein)$/i.test(String(a.pinned == null ? "yes" : a.pinned));
  const f = Ti();
  f.instr = (on ? "Pin " : "Unpin ") + ids.length + " duct piece(s) on " + st + (a.reason ? " (" + a.reason + ")" : "");
  f.calls = [{ name: "pin_ducts", args: a }];
  setGlobal("fe", f);
  (0, eval)("si++");
  let r;
  try { r = pinSet(st, ids, on, a.reason || null); } finally { (0, eval)("si--"); }
  try { f.diff = tc(); } catch (e) { /* ignore */ }
  try { Be(); } catch (e) { /* ignore */ }
  const desc = r.changed.slice(0, 8).map(id => code(((gv("Us") || {})[st] || { segs: {} }).segs[id] && Us[st].segs[id].sys) + " " + id + " " + sizeText(st, id)).join(", ");
  if (!r.changed.length) {
    try { const D = gv("Ds"); if (typeof D === "function") D(true); } catch (e) { /* ignore */ }
    return { ok: false, storey: st, skipped: r.skipped, summary: "Nothing to " + (on ? "pin" : "unpin") + ": " + r.skipped.join(", ") + (on ? " already pinned" : " not pinned") };
  }
  return { ok: true, storey: st, pinned: on ? r.changed : [], unpinned: on ? [] : r.changed, skipped: r.skipped,
    summary: "Preview: " + (on ? "pin " : "unpin ") + r.changed.length + " duct piece(s) on " + st + (desc ? " – " + desc + (r.changed.length > 8 ? ", …" : "") : "") + (on ? ". Route, size and height stay fixed; routing, sizing, proposals and Jarvis will not change them." : ". They follow routing and sizing again.") + " Accept or reject." };
};
window.jmPinReport = function (st) {
  const c = gv("ce"), out = {};
  const sts = st ? [st] : Object.keys((c && c.storeys) || {});
  for (const k of sts) {
    const S = c.storeys[k]; if (!S) continue;
    const ids = Object.keys(S.segs || {}).filter(id => isPinned(S.segs[id]));
    if (!ids.length) continue;
    const U = (gv("Us") || {})[k] || { segs: {} }, lay = (window.__jmLayer || {})[k] || {};
    out[k] = { count: ids.length,
      ducts: ids.slice(0, 40).map(id => { const s = S.segs[id], u = U.segs[id] || {}, A = S.nodes[s.a], B = S.nodes[s.b]; return { id, sys: code(u.sys), size: sizeText(k, id), length_m: A && B ? Math.round(Math.hypot(B.x - A.x, B.y - A.y) * 100) / 100 : null, q: u.Q != null ? Math.round(u.Q) : null, v: u.v != null ? Math.round(u.v * 100) / 100 : null, uk: u.zUK != null ? u.zUK : null, note: s.pinWhy || "" }; }),
      conflicts: (lay.findings || []).filter(f => /^PIN-/.test(f.rule)).map(f => ({ rule: f.rule, msg: f.msg, items: (f.items || []).slice(0, 8).map(i => i.text) })) };
  }
  return { storeys: out, recentlyKept: log.slice(-5) };
};
window.JarvisPins = { pin: (st, ids, on, why) => { let r; Ne(() => { r = pinSet(st || gv("G"), ids, on !== false, why || null); }); return r; }, runOf: id => runOf(Q(), id), report: window.jmPinReport, log, rebase };
