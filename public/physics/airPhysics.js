/* Air density + per-fitting local loss coefficients (ζ) for the duct network solver.
   Plain classic script (window.JarvisPhys) so the minified solver in public/js/02-vendor-fns-2.js and the
   node tests can use the same code.  ROUGH engineering values: tables are simplified from the ASHRAE Duct
   Fitting Database / VDI 3803 handbook style data (smooth radius elbows, 90° round/rect tees, gradual
   transitions); good to roughly ±30 %, which is plenty for a design-stage Δp.  Not a manufacturer catalogue.

   Density:  ρ = p / (R·T) with p from altitude (ISA barometric formula), dry air.  Project settings
   (ce.settings): airTempSup (20 °C), airTempEta (20 °C), airTempOda (= airTempSup), altitudeM (0 m).
   ZUL/AUL use the supply temperature, ABL/FOL the extract temperature, so the two systems can differ.

   ζ model: ce.settings.zetaModel = "table" (default) or "const" (legacy: ζ bend/tee/transition constants). */
(function (root) {
  "use strict";
  var R_AIR = 287.058; // J/(kg K), dry air
  var DEF = { airTempSup: 20, airTempEta: 20, altitudeM: 0, bendRd: 0.75, zetaModel: "table" };

  function num(v, d) { v = +v; return isFinite(v) ? v : d; }
  function lerp(tab, x) {
    if (x <= tab[0][0]) return tab[0][1];
    for (var i = 1; i < tab.length; i++) {
      if (x <= tab[i][0]) { var a = tab[i - 1], b = tab[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
    }
    return tab[tab.length - 1][1];
  }

  /* ---------- density ---------- */
  function pressureAt(altM) { var h = Math.max(-500, Math.min(5000, num(altM, 0))); return 101325 * Math.pow(1 - 2.25577e-5 * h, 5.25588); }
  function rhoAir(tC, altM) { return pressureAt(altM) / (R_AIR * (num(tC, 20) + 273.15)); }
  function tempFor(st, sys) {
    st = st || {};
    var ts = num(st.airTempSup, DEF.airTempSup);
    if (sys === "ETA" || sys === "EHA") return num(st.airTempEta, DEF.airTempEta);
    if (sys === "ODA") return st.airTempOda != null ? num(st.airTempOda, ts) : ts;
    return ts;
  }
  function rhoFor(st, sys) { st = st || {}; return rhoAir(tempFor(st, sys), num(st.altitudeM, DEF.altitudeM)); }
  function dyn(v, rho) { return (rho > 0 ? rho : 1.2) * v * v / 2; }

  /* ---------- tables ---------- */
  // 90° elbow ζ by r/d (round) or r/W (rect). Smooth radius; r/d = 0 is a mitre without vanes.
  var BEND90_ROUND = [[0, 1.2], [0.5, 0.71], [0.75, 0.33], [1.0, 0.22], [1.5, 0.15], [2.0, 0.13]];
  var BEND90_RECT = [[0, 1.25], [0.5, 0.62], [0.75, 0.35], [1.0, 0.25], [1.5, 0.18], [2.0, 0.15]];
  // angle factor Kθ (ζ(θ) = Kθ · ζ90)
  var BEND_ANGLE = [[0, 0], [20, 0.31], [30, 0.45], [45, 0.6], [60, 0.78], [75, 0.9], [90, 1.0], [110, 1.13], [130, 1.2], [150, 1.28], [180, 1.4]];
  // flat rectangular duct (H/W small) loses more in a plan bend: factor by H/W
  var BEND_ASPECT = [[0.125, 1.5], [0.25, 1.3], [0.5, 1.1], [1.0, 1.0]];
  // diverging tee, 90° branch, ζ referred to the BRANCH velocity, by Qbranch/Qcommon
  var TEE_BRANCH = [[0, 1.2], [0.1, 1.05], [0.2, 0.95], [0.3, 0.88], [0.4, 0.85], [0.5, 0.85], [0.6, 0.9], [0.8, 1.0], [1.0, 1.15]];
  // diverging tee, straight run, ζ referred to the STRAIGHT velocity, by Qstraight/Qcommon
  var TEE_STRAIGHT = [[0, 0.5], [0.2, 0.35], [0.4, 0.22], [0.6, 0.12], [0.8, 0.06], [1.0, 0.03]];
  var CONVERGING_BRANCH_FACTOR = 0.8; // extract side: branch joins the main run (rough)
  var CONTRACTION = [[0.1, 0.22], [0.2, 0.18], [0.4, 0.13], [0.6, 0.08], [0.8, 0.04], [1.0, 0]]; // by A_small/A_big, ref small-section velocity
  var SHAPE_CHANGE_MIN = 0.05; // rect <-> round adapter even at equal area

  function bend90(rd, shape) { return lerp(shape === "round" ? BEND90_ROUND : BEND90_RECT, Math.max(0, num(rd, DEF.bendRd))); }
  function bendZeta(angleDeg, o) {
    o = o || {};
    var ang = Math.max(0, Math.min(180, num(angleDeg, 90)));
    var z = bend90(o.rd, o.shape) * lerp(BEND_ANGLE, ang);
    if (o.shape !== "round" && o.w > 0 && o.h > 0) z *= lerp(BEND_ASPECT, Math.min(1, o.h / o.w));
    return z;
  }
  function teeZeta(kind, ratio, converging) {
    var r = Math.max(0, Math.min(1, num(ratio, 0.5)));
    if (kind === "straight") return lerp(TEE_STRAIGHT, r);
    var z = lerp(TEE_BRANCH, r);
    return converging ? z * CONVERGING_BRANCH_FACTOR : z;
  }
  function area(s) { return s ? (s.shape === "round" ? Math.PI * Math.pow(s.d || s.w || 0, 2) / 4 : (s.w || 0) * (s.h || 0)) : 0; }
  /* Transition between the child (path side) and parent section. Returns {zeta, ref:"child"|"parent"} or null.
     supply side: air flows parent -> child; extract side: child -> parent. ζ is referred to the velocity of
     the smaller section for a contraction and of the (smaller) upstream section for an expansion. */
  function transition(child, parent, converging) {
    var a1 = area(child), a2 = area(parent);
    if (!(a1 > 0) || !(a2 > 0)) return null;
    var big = Math.max(a1, a2), small = Math.min(a1, a2), ar = small / big;
    var shapeChange = !!(child.shape && parent.shape && child.shape !== parent.shape);
    if (big / small <= 1.2 && !shapeChange) return null;
    var up = converging ? child : parent, upA = converging ? a1 : a2, downA = converging ? a2 : a1;
    var contraction = downA < upA, z, refSeg;
    if (contraction) { z = lerp(CONTRACTION, ar); refSeg = converging ? parent : child; }
    else { z = 0.5 * Math.pow(1 - ar, 2); refSeg = up; }
    if (shapeChange) z = Math.max(z, SHAPE_CHANGE_MIN);
    return { zeta: z, ref: refSeg === child ? "child" : "parent", kind: contraction ? "contraction" : "expansion" };
  }

  /* Fittings at the node above one path segment.
     o: { st (settings), sys, node: "bend"|"tee"|"straight"|undefined, angle (deflection °), straight (tee: bool),
          child, parent  (sized segments: {Q,v,w,h,shape,d}) } -> [{type, zeta, v, dp, label}] */
  function fittingsAt(o) {
    var st = o.st || {}, out = [], child = o.child, parent = o.parent;
    var rho = rhoFor(st, o.sys), converging = o.sys === "ETA" || o.sys === "EHA";
    var v = child ? child.v || 0 : 0;
    var rd = st.bendRd != null ? num(st.bendRd, DEF.bendRd) : DEF.bendRd;
    if (o.node === "bend") {
      var zb = bendZeta(o.angle, { rd: rd, shape: child && child.shape, w: child && child.w, h: child && child.h });
      out.push({ type: "bend", zeta: zb, v: v, dp: zb * dyn(v, rho), label: "bend " + Math.round(o.angle) + "°" });
    } else if (o.node === "tee") {
      var qc = parent && parent.Q > 0 ? parent.Q : 0, qq = child ? child.Q || 0 : 0;
      var ratio = qc > 0 ? Math.min(1, qq / qc) : 0.5;
      var kind = o.straight ? "straight" : "branch";
      var zt = teeZeta(kind, ratio, converging);
      out.push({ type: "tee-" + kind, zeta: zt, v: v, dp: zt * dyn(v, rho), label: "tee " + kind + " q/Q=" + ratio.toFixed(2), ratio: ratio });
    }
    var tr = child && parent ? transition(child, parent, converging) : null;
    if (tr) {
      var vr = tr.ref === "child" ? v : (parent.v || 0);
      out.push({ type: "transition", zeta: tr.zeta, v: vr, dp: tr.zeta * dyn(vr, rho), label: "transition (" + tr.kind + ")" });
    }
    return out;
  }
  function useTable(st) { return !st || st.zetaModel !== "const"; }

  function summarize(items) {
    var s = { n: 0, dp: 0, byType: {} };
    (items || []).forEach(function (it) {
      s.n++; s.dp += it.dp;
      var t = s.byType[it.type] || (s.byType[it.type] = { n: 0, sumZeta: 0, dp: 0 });
      t.n++; t.sumZeta += it.zeta; t.dp += it.dp;
    });
    return s;
  }

  var API = {
    DEFAULTS: DEF, rhoAir: rhoAir, rhoFor: rhoFor, pressureAt: pressureAt, tempFor: tempFor, dyn: dyn,
    bendZeta: bendZeta, teeZeta: teeZeta, transition: transition, fittingsAt: fittingsAt, useTable: useTable, summarize: summarize,
    tables: { BEND90_ROUND: BEND90_ROUND, BEND90_RECT: BEND90_RECT, BEND_ANGLE: BEND_ANGLE, TEE_BRANCH: TEE_BRANCH, TEE_STRAIGHT: TEE_STRAIGHT, CONTRACTION: CONTRACTION },
    source: "simplified ASHRAE Duct Fitting Database / VDI 3803 style tables (rough, ±30 %)"
  };
  root.JarvisPhys = API;
})(typeof window !== "undefined" ? window : globalThis);
