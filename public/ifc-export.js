/* IFC export of the designed ventilation network (Phase 2 · item 2, part 2).
   File ▾ → Export IFC…  and the Jarvis tool export_ifc. Builds a plain model from the live app (solved network Us,
   storeys $e, risers, AHU, inline chain) and hands it to ifc/ifcExport.js (pure IFC4 STEP writer).
   Default = the MEP elements alone, in the same coordinates as the architecture IFC (building placement = origin_offset
   of the imported building, storeys at their elevations), so both files can be federated in any IFC viewer. */
(function () {
  "use strict";
  var SYSN = { SUP: "ZUL", ETA: "ABL" };
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"; }); }
  function toast(m) { try { if (typeof me === "function") { me(m); return; } } catch (e) { /* no app */ } try { console.info(m); } catch (e2) { /* ignore */ } }
  function sysOk(s) { return s === "SUP" || s === "ETA" ? s : null; }

  function buildModel(opts) {
    opts = opts || {};
    var E = $e, U = Us;
    var sts = Object.keys(ce.storeys).filter(function (st) { return E[st] && U[st]; });
    sts.sort(function (a, b) { return (+E[a].OKFF) - (+E[b].OKFF); });
    var geo = ce.buildingGeo || window.__BUILDING || {};
    var d0 = (E[sts[0]] && E[sts[0]].data) || {};   // each storey carries origin_offset + source "file#storeyGuid" from the building import
    var off = geo.origin_offset || d0.origin_offset || (window.__BUILDING && window.__BUILDING.origin_offset) || [0, 0];
    var gst = {};
    [(window.__BUILDING || {}).storeys, geo.storeys].forEach(function (l) { (l || []).forEach(function (s) { if (s) gst[s.id] = Object.assign(gst[s.id] || {}, s); }); });
    var pname = (geo.name || (window.__BUILDING && window.__BUILDING.name) || ce.project || "Jarvis MEP");
    var m = {
      projectName: String(pname), buildingName: String(pname), originOffset: [+off[0] || 0, +off[1] || 0],
      guidSeed: String(ce.projectId || pname), timestamp: new Date().toISOString().slice(0, 19),
      sourceIfc: (geo.source && geo.source.file) || "", storeys: [], segments: [], fittings: [], terminals: [], ahus: [], inline: [], ahuOfKey: {},
      app: { segsTotal: 0, segsSkipped: 0, horizLenM: 0, risersLenM: 0, terminals: { SUP: 0, ETA: 0 }, termFlow: { SUP: 0, ETA: 0 }, fittingNodes: { bend: 0, tee: 0, other: 0 }, perStorey: {} }
    };
    sts.forEach(function (st) {
      var g = gst[st] || {};
      var sd = (E[st].data && E[st].data.source) || "";
      m.storeys.push({ id: st, name: g.ifcName || st, elev: +E[st].OKFF || 0, sourceGuid: g.ifcGuid || (sd.indexOf("#") > 0 ? sd.split("#")[1] : ""), sourceName: g.ifcName || "" });
      m.app.perStorey[st] = { segs: 0, terminals: 0, fittings: 0 };
    });
    var zc = function (st) { return (+E[st].UK_ceiling + +E[st].UK_slab) / 2; };
    var ceilAbs = function (st) { try { var lv = jmPlenumLevels(st); if (lv && isFinite(lv.UK_ceiling)) return lv.UK_ceiling; } catch (e) { /* ignore */ } return +E[st].UK_ceiling; };
    var segInfo = {}, used = {}, segZ = {}, segDir = {};

    // 1) horizontal segments (geometry without trim yet)
    sts.forEach(function (st) {
      var raw = ce.storeys[st], C = U[st];
      for (var id in raw.segs) {
        var rs = raw.segs[id], s = C.segs[id];
        if (!s) continue;
        var na = raw.nodes[rs.a], nb = raw.nodes[rs.b];
        if (!na || !nb) continue;
        m.app.segsTotal++;
        var sys = sysOk(s.sys || C.nodeSys[rs.a]);
        var z = isFinite(+s.z) && s.z != null ? +s.z : zc(st) + (+s.dz || 0);   // P45: the stored absolute Z (same rule as the 3D view)
        var inN = na, outN = nb, inId = rs.a, outId = rs.b;
        if (s.up && s.down) {
          var up = s.up, dn = s.down;
          var inIsUp = sys !== "ETA";
          inId = inIsUp ? up : dn; outId = inIsUp ? dn : up; inN = raw.nodes[inId] || na; outN = raw.nodes[outId] || nb;
        }
        var L = Math.hypot(outN.x - inN.x, outN.y - inN.y);
        segZ[st + ":" + id] = z;
        segDir[st + ":" + id] = L > 1e-6 ? [(outN.x - inN.x) / L, (outN.y - inN.y) / L] : [1, 0];
        if (L < 0.02) m.app.segsSkipped++;   // coincident end nodes: kept as a 2 cm stub so the port chain stays connected
        m.app.horizLenM += L;
        var hIns = (+s.zUK - (+s.zUKins || +s.zUK)) || 0;
        segInfo[st + ":" + id] = { elev: { axis: r3(z), uk: r3(z - (+s.h || 0) / 2), ok: r3(z + (+s.h || 0) / 2), ukIns: r3(z - (+s.h || 0) / 2 - hIns), ukRel: r3(z - (+s.h || 0) / 2 - (+E[st].OKFF || 0)) }, st: st, id: id, sys: sys, Q: s.Q, v: s.v, R: s.R, shape: s.shape === "round" ? "round" : "rect", w: +s.w, h: +s.h, z: z, inKey: st + ":" + inId, outKey: st + ":" + outId, inN: inN, outN: outN, L: L };
        used[st + ":" + inId] = 1; used[st + ":" + outId] = 1;
        m.app.perStorey[st].segs++;
      }
    });

    // 2) risers: vertical pieces between storeys
    var pieces = [];
    var SN = (typeof sn !== "undefined" && sn && sn.risers) || {};
    for (var rid in SN) {
      var R = SN[rid], rr = ce.risers[rid];
      if (!rr) continue;
      var per = {};
      (R.per || []).forEach(function (p) { per[p.st] = p; });
      var sys = sysOk(rr.sys), down = rr.ahuAt !== "bottom";
      (R.pieces || []).forEach(function (p) {
        var L = Math.abs(p.z1 - p.z0);
        if (L < 0.02 || !per[p.from] || !per[p.to]) return;
        var supDown = sys === "SUP" ? down : !down;   // SUP flows away from the AHU, ETA towards it
        var up = { st: p.to, z: p.z1, key: p.to + ":" + per[p.to].node }, lo = { st: p.from, z: p.z0, key: p.from + ":" + per[p.from].node };
        var a = supDown ? up : lo, b = supDown ? lo : up;
        used[a.key] = 1; used[b.key] = 1;
        m.app.risersLenM += L;
        pieces.push({ st: p.from, id: rid + ":" + p.from + ">" + p.to, name: (SYSN[sys] || "") + " riser " + (rr.name || rid) + " " + p.from + "→" + p.to, sys: sys, Q: p.Q, v: p.v, R: p.R, shape: p.shape === "round" ? "round" : "rect", w: +p.w, h: +p.h, Lfull: L,
          p1: [p.x0, p.y0, a.z], p2: [p.x1, p.y1, b.z], kIn: a.key, kOut: b.key });
      });
    }

    // 3) fittings at joints (+ riser nodes)
    var fitHalf = {};
    sts.forEach(function (st) {
      var raw = ce.storeys[st], C = U[st];
      for (var nid in raw.nodes) {
        var nd = raw.nodes[nid], key = st + ":" + nid;
        if (nd.kind === "joint") {
          var adj = (C.adj[nid] || []).filter(function (sid) { return segInfo[st + ":" + sid]; });
          var deg = adj.length;
          if (deg < 2) continue;
          var infos = adj.map(function (sid) { return segInfo[st + ":" + sid]; });
          var fit = C.fitting[nid], type = null;
          if (deg >= 3) type = "JUNCTION";
          else if (fit === "bend") type = "BEND";
          else if (Math.abs(infos[0].w - infos[1].w) > 1e-3 || Math.abs(infos[0].h - infos[1].h) > 1e-3) type = "TRANSITION";
          if (!type) continue;
          var side = Math.max.apply(null, infos.map(function (i) { return Math.max(i.w, i.h); }));
          var hh = Math.max.apply(null, infos.map(function (i) { return i.h; }));
          var allRound = infos.every(function (i) { return i.shape === "round"; });
          var q = Math.max.apply(null, infos.map(function (i) { return +i.Q || 0; }));
          m.fittings.push({ key: key, id: nid, name: type + " " + nid, st: st, sys: infos[0].sys, type: type, p: [nd.x, nd.y, infos[0].z], w: side, shape: allRound ? "round" : "rect", height: allRound ? side : hh, Q: q });
          fitHalf[key] = side / 2;
          m.app.perStorey[st].fittings++;
          m.app.fittingNodes[type === "BEND" ? "bend" : type === "JUNCTION" ? "tee" : "other"]++;
        } else if (nd.kind === "riser" && used[key]) {
          var r = ce.risers[nd.riserId], sec = (r && r.section) || { w: 0.4, h: 0.4 };
          var adjR = (C.adj[nid] || []).map(function (sid) { return segInfo[st + ":" + sid]; }).filter(Boolean);
          var zr = nd.z != null ? +nd.z : zc(st);
          var dzMax = adjR.reduce(function (a, i) { return Math.max(a, Math.abs(i.z - zr) + i.h / 2); }, 0);
          var sideR = Math.max(+sec.w || 0.4, +sec.h || 0.4);
          m.fittings.push({ key: key, id: nid, name: "Riser junction " + (r ? r.name : nid) + " @ " + st, st: st, sys: sysOk(nd.sys || (r && r.sys)), type: "JUNCTION", p: [nd.x, nd.y, zr], w: +sec.w || sideR, w2: +sec.h || sideR, shape: "rect", height: Math.max(0.5, 2 * dzMax), Q: adjR.length ? +adjR[0].Q : 0 });
          fitHalf[key] = sideR / 2;
          m.app.perStorey[st].fittings++;
        }
      }
    });

    // 3b) P47: vertical pieces inside a storey (dips, offsets, AHU connections, terminal drops) = stored network pieces.
    //     Each one is a vertical IfcDuctSegment between its elbows (IfcDuctFitting .BEND.), in one port chain with the
    //     horizontal ducts: duct / junction → elbow → vertical segment → elbow → duct (terminal / AHU at the free end).
    var termDrop = {};
    m.links = m.links || [];
    m.app.vertPieces = 0; m.app.vertLenM = 0; m.app.vertElbows = 0;
    var rekey = function (info, from, to) { if (!info) return; if (info.inKey === from) info.inKey = to; else if (info.outKey === from) info.outKey = to; };
    sts.forEach(function (st) {
      var Vv = U[st].vert;
      if (!Vv) return;
      Vv.list.forEach(function (p) {
        var key = st + ":" + p.node, base = st + ":" + p.node + "#" + p.id, sysK = sysOk(p.sys);
        var size = Math.max(0.08, p.shape === "round" ? p.w : Math.max(p.w, p.h)), half = (p.shape === "round" ? p.w : p.h) / 2;
        var info = segInfo[st + ":" + p.seg];
        var elbow = function (k, z, n, xy) {
          m.fittings.push({ key: k, id: p.id + "/" + n, name: "BEND " + p.angle + "° " + p.id + "/" + n, st: st, sys: sysK, type: "BEND", p: [xy ? xy[0] : p.x, xy ? xy[1] : p.y, z], w: p.w, w2: p.shape === "round" ? p.w : p.h, shape: p.shape, height: Math.max(0.08, 2 * half), Q: p.Q, angle: p.angle, zeta: p.zeta, vert: p.id });
          fitHalf[k] = half; m.app.vertElbows++;
        };
        var k0, k1, e0 = false, e1 = false, slope = null;
        if (p.kind === "terminal") {
          termDrop[key] = p;
          k0 = base + ":e0"; elbow(k0, p.z0, 1); e0 = true; rekey(info, key, k0);
          if (p.elbows >= 2) { k1 = base + ":e1"; elbow(k1, p.z1, 2); e1 = true; m.links.push({ a: k1, b: key, sys: sysK }); } else k1 = key;
        } else if (p.kind === "source") {
          k0 = key; k1 = base + ":e1"; elbow(k1, p.z1, 1); e1 = true; rekey(info, key, k1);
        } else {
          // P48: offsets / dips at 15/30/45° are sloped: elbow 1 at the duct height, sloped straight piece along the duct
          // direction (plan run = rise / tan α), elbow 2 at the other height; the horizontal duct after it starts behind elbow 2.
          var run = (p.elbows === 2 && p.angle < 90 && +p.run > 0.01) ? +p.run : 0, ux = +p.dx || 0, uy = +p.dy || 0;
          if (!ux && !uy) run = 0;
          var a0 = fitHalf[key] != null ? fitHalf[key] : 0, C0 = run ? [p.x + ux * a0, p.y + uy * a0] : null, C1 = run ? [C0[0] + ux * run, C0[1] + uy * run] : null;
          k1 = base + ":e1"; elbow(k1, p.z1, 2, C1); e1 = true; rekey(info, key, k1);
          if (fitHalf[key] != null) { k0 = base + ":e0"; elbow(k0, p.z0, 1, C0); m.links.push({ a: key, b: k0, sys: sysK }); }
          else { k0 = key; elbow(k0, p.z0, 1, C0); }
          e0 = true;
          if (run) slope = { C0: C0, C1: C1, run: run };
          if (run) fitHalf[k1] = a0 + run + half;
        }
        var dn = p.z1 < p.z0 ? -1 : 1, cap = Math.max(0, (p.L - 0.02) / 2);
        var t0 = e0 ? Math.min(half, cap) : 0, t1 = e1 ? Math.min(half, cap) : 0;
        m.app.vertLenM += p.L; m.app.vertPieces++;
        var P1 = [p.x, p.y, p.z0 + dn * t0], P2 = [p.x, p.y, p.z1 - dn * t1];
        if (slope) {
          var vx = slope.C1[0] - slope.C0[0], vy = slope.C1[1] - slope.C0[1], vz = p.z1 - p.z0, vl = Math.hypot(vx, vy, vz) || 1;
          var tt = Math.min(half * Math.tan(p.angle * Math.PI / 360) + 0.02, Math.max(0, vl / 2 - 0.01));
          P1 = [slope.C0[0] + vx / vl * tt, slope.C0[1] + vy / vl * tt, p.z0 + vz / vl * tt];
          P2 = [slope.C1[0] - vx / vl * tt, slope.C1[1] - vy / vl * tt, p.z1 - vz / vl * tt];
        }
        m.segments.push({ id: p.id, st: st, name: (SYSN[p.sys] || "duct") + " " + (slope ? "sloped " + p.angle + "° " : "vertical ") + p.kind + " " + p.id, sys: sysK, Q: p.Q, v: p.v, R: p.R, shape: p.shape, w: p.w, h: p.shape === "round" ? p.w : p.h, Lfull: p.L,
          p1: P1, p2: P2, kIn: k0, kOut: k1, vert: { kind: p.kind, elbows: p.elbows, angle: p.angle, zeta: p.zeta, dp: p.dp, zLo: p.zLo, zHi: p.zHi, run: slope ? slope.run : 0 } });
      });
    });

    // 4) emit segments (trimmed at fittings)
    Object.keys(segInfo).forEach(function (k) {
      var s = segInfo[k];
      var L = Math.max(s.L, 0.02), d0 = segDir[k] || [1, 0], ux = d0[0], uy = d0[1];
      var cap = Math.max(0, (L - 0.04) / 2);
      var tIn = Math.min(fitHalf[s.inKey] || 0, cap), tOut = Math.min(fitHalf[s.outKey] || 0, cap);
      var sysName = SYSN[s.sys] || "duct";
      m.segments.push({ id: s.id, st: s.st, name: sysName + " " + (s.shape === "round" ? "Ø" + Math.round(s.w * 1000) : Math.round(s.w * 1000) + "×" + Math.round(s.h * 1000)) + " " + s.id, sys: s.sys, Q: s.Q, v: s.v, R: s.R, shape: s.shape, w: s.w, h: s.h, Lfull: s.L,
        p1: [s.inN.x + ux * tIn, s.inN.y + uy * tIn, s.z], p2: [s.inN.x + ux * (L - tOut), s.inN.y + uy * (L - tOut), s.z], kIn: s.inKey, kOut: s.outKey, elev: s.elev });
    });
    pieces.forEach(function (p) { m.segments.push(p); });

    // 5) terminals
    sts.forEach(function (st) {
      var raw = ce.storeys[st], C = U[st];
      for (var nid in raw.nodes) {
        var nd = raw.nodes[nid];
        if (nd.kind !== "terminal") continue;
        var sys = sysOk(nd.sys), key = st + ":" + nid;
        var ad = (C.adj[nid] || []).map(function (sid) { return segInfo[st + ":" + sid]; }).filter(Boolean)[0];
        var snap = nd.productSnap || {}, tf = C.termFlow[nid], q = tf ? +tf.Q : +nd.flowOverride || 0;
        var swirl = /swirl|drall/i.test(String(nd.diffuser || ""));
        m.terminals.push({ key: key, id: nid, st: st, sys: sys, name: (sys === "ETA" ? "Extract grille " : "Supply diffuser ") + (nd.roomNo || nid), descr: nd.diffuser || "", p: [nd.x, nd.y], zDuct: termDrop[key] ? termDrop[key].z1 + 0.05 : ad ? ad.z : zc(st), zCeil: termDrop[key] ? termDrop[key].z1 : (typeof jmTermZ === "function" ? jmTermZ(st, nid, (function () { try { return jmPlenumLevels(st); } catch (e) { return null; } })()) : ceilAbs(st)),
          neck: ad && ad.shape === "round" ? Math.min(0.315, Math.max(0.1, ad.w)) : 0.2, plate: swirl ? 0.45 : 0.6, round: swirl, Q: q, room: nd.roomNo || "", product: snap.model || nd.productId || "", manufacturer: snap.manufacturer || "" });
        if (sys) { m.app.terminals[sys]++; m.app.termFlow[sys] += q; m.app.perStorey[st].terminals++; }
      }
    });

    // 6) AHUs, sources, fans
    if (opts.ahu !== false) {
      (z().ahus || []).forEach(function (a) {
        if (!E[a.storey]) return;
        var d = null, duty = null;
        try { d = Gn(a); } catch (e) { /* ignore */ }
        try { duty = window.JarvisFan && JarvisFan.dutyFor(a); } catch (e) { /* ignore */ }
        var fans = [];
        if (duty) ["sup", "eta"].forEach(function (k) { var f = duty[k]; if (f && f.Q > 0) fans.push({ sys: k === "sup" ? "SUP" : "ETA", Q: f.Q, dp: f.dpTotal, P: f.P, sfp: f.sfp }); });
        m.ahus.push({ id: a.id, name: a.name || a.id, st: a.storey, p: [a.x, a.y], zFloor: +E[a.storey].OKFF, dims: d ? [d.L, d.W, d.H] : [3, 1.5, 1.3], qSup: d && d.qSup, qEta: d && d.qEta, fans: fans, hrEta: duty && duty.hr && duty.hr.eta });
      });
      sts.forEach(function (st) { var nodes = ce.storeys[st].nodes; for (var id in nodes) if (nodes[id].kind === "source" && nodes[id].ahuId) m.ahuOfKey[st + ":" + id] = nodes[id].ahuId; });
    }

    // 7) inline components + fire dampers
    if (opts.inline !== false) {
      var chain = []; try { chain = window.JarvisChain ? JarvisChain.all() : []; } catch (e) { /* ignore */ }
      chain.forEach(function (c) {
        var k = c.st + ":" + c.seg, si = segInfo[k];
        if (!si) return;
        var dd = segDir[k] || [Math.cos(c.ang || 0), Math.sin(c.ang || 0)];
        m.inline.push({ id: c.id, st: c.st, kind: c.kind, name: (c.label || c.kind) + " " + (c.room || ""), sys: sysOk(c.sys) || si.sys, p: [c.x, c.y, si.z], dir: dd, len: c.lenM || c.len || 0.3, shape: c.shape === "round" ? "round" : "rect", w: c.wM || si.w, h: c.hM || si.h, Q: c.Q, dp: c.dp, product: c.productId, manufacturer: c.manufacturer, model: c.model });
      });
      ((typeof sn !== "undefined" && sn && sn.dampers) || []).forEach(function (dp, i) {
        var k = dp.st + ":" + dp.seg, si = segInfo[k];
        if (!si) return;
        var rr = ce.risers[dp.riser];
        m.inline.push({ id: "bsk:" + dp.riser + ":" + dp.st, st: dp.st, kind: "damper", name: "Fire damper " + (rr ? rr.name : dp.riser) + " @ " + dp.st, sys: sysOk(rr && rr.sys) || si.sys, p: [dp.x, dp.y, si.z], dir: segDir[k], len: 0.25, shape: si.shape, w: si.w, h: si.h, Q: dp.Q });
      });
    }
    m.app.horizLenM = r3(m.app.horizLenM); m.app.risersLenM = r3(m.app.risersLenM);
    return m;
  }

  function fileNameFor(m) { return (String(m.projectName).replace(/ß/g, "ss").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "jarvis") + "-MEP.ifc"; }

  function build(opts) {
    return import("./ifc/ifcExport.js?v=8").then(function (mod) {
      var model = buildModel(opts);
      model.fileName = fileNameFor(model);
      var out = mod.buildIfc(model, {});
      return { text: out.text, stats: out.stats, app: model.app, fileName: model.fileName, originOffset: model.originOffset, sourceIfc: model.sourceIfc, model: opts && opts.keepModel ? model : undefined };
    });
  }
  function download(name, text) {
    var blob = new Blob([text], { type: "application/x-step" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function summary(r) {
    var c = r.stats.classes, S = r.stats.systems;
    return { file: r.fileName, bytes: r.text.length, ductSegments: c.IFCDUCTSEGMENT || 0, ductFittings: c.IFCDUCTFITTING || 0, airTerminals: c.IFCAIRTERMINAL || 0, ahu: c.IFCUNITARYEQUIPMENT || 0, fans: c.IFCFAN || 0,
      inline: { vav: c.IFCAIRTERMINALBOX || 0, silencers: c.IFCDUCTSILENCER || 0, dampers: c.IFCDAMPER || 0 }, ports: r.stats.ports, portConnections: r.stats.connections,
      systems: { ZUL: S.SUP, ABL: S.ETA }, storeys: Object.keys(r.stats.storeys).map(function (k) { return k + ": " + r.stats.storeys[k].elements; }),
      coordinates: "building placement = origin offset (" + r.originOffset.join(", ") + ") m" + (r.sourceIfc ? ", same as " + r.sourceIfc : "") };
  }
  function exportNow(opts) {
    return build(opts).then(function (r) { download(r.fileName, r.text); return summary(r); });
  }

  // ---- dialog ----
  function dialog() {
    if (document.getElementById("ifcx")) return;
    if (!window.ce || !Object.keys(ce.storeys || {}).length) { toast("Nothing to export yet"); return; }
    var m = buildModel({}), nSeg = m.segments.length;
    var ov = document.createElement("div");
    ov.id = "ifcx";
    ov.style.cssText = "position:fixed;inset:0;z-index:100002;background:rgba(15,27,43,.55);display:flex;align-items:center;justify-content:center;font:13px/1.45 ui-sans-serif,system-ui,sans-serif";
    ov.innerHTML = '<div style="width:min(560px,calc(100% - 32px));background:#fff;color:#1c2733;border-radius:14px;padding:16px 18px;box-shadow:0 18px 50px rgba(0,0,0,.3)">'
      + "<h2 style='margin:0 0 4px;font-size:16px'>Export IFC</h2>"
      + "<p style='margin:0 0 8px;color:#5c6b7a'>IFC4 · the designed ventilation network only (MEP elements, no architecture)" + (m.sourceIfc ? ", in the same coordinates as <b>" + esc(m.sourceIfc) + "</b>" : "") + ".</p>"
      + "<table style='border-collapse:collapse;font-size:12px;margin:6px 0'><tr><td style='padding:2px 14px 2px 0'>Duct segments</td><td><b>" + nSeg + "</b> <span style='color:#5c6b7a'>(incl. " + m.segments.filter(function (s) { return /:.*>/.test(s.id); }).length + " riser pieces)</span></td></tr>"
      + "<tr><td>Fittings</td><td><b>" + m.fittings.length + "</b></td></tr><tr><td>Air terminals</td><td><b>" + m.terminals.length + "</b></td></tr>"
      + "<tr><td>AHU / fans</td><td><b>" + m.ahus.length + "</b> / " + m.ahus.reduce(function (n, a) { return n + a.fans.length; }, 0) + "</td></tr>"
      + "<tr><td>Systems</td><td>ZUL, ABL (IfcDistributionSystem)</td></tr><tr><td>Storeys</td><td>" + m.storeys.length + " (IfcBuildingStorey)</td></tr></table>"
      + "<label style='display:flex;gap:6px;align-items:center;margin:6px 0'><input type='checkbox' id='ifcx-inl' checked> VAV, silencers and fire dampers</label>"
      + "<label style='display:flex;gap:6px;align-items:center;margin:6px 0'><input type='checkbox' id='ifcx-ahu' checked> AHU and fans (with duty point)</label>"
      + "<p style='margin:8px 0 0;color:#5c6b7a;font-size:11px'>Simplified geometry (extrusions along the solved network). Flow (m³/s and m³/h), velocity and Δp/m are in the property set Jarvis_Ventilation; duct elevations (axis, bottom UK, top OK, m from ±0.00) in Jarvis_Elevation. Load it next to the architecture IFC to federate.</p>"
      + "<div style='display:flex;gap:8px;margin-top:12px'><button type='button' id='ifcx-c' style='flex:1;padding:8px;border-radius:9px;border:1px solid #d5dbe3;background:#fff;font-weight:600;cursor:pointer'>Cancel</button><button type='button' id='ifcx-go' style='flex:1;padding:8px;border-radius:9px;border:1px solid #2f7de1;background:#2f7de1;color:#fff;font-weight:600;cursor:pointer'>Download .ifc</button></div></div>";
    document.body.appendChild(ov);
    var q = function (id) { return document.getElementById(id); };
    q("ifcx-c").onclick = function () { ov.remove(); };
    q("ifcx-go").onclick = function () {
      q("ifcx-go").disabled = true;
      exportNow({ inline: q("ifcx-inl").checked, ahu: q("ifcx-ahu").checked }).then(function (s) { ov.remove(); toast("IFC exported: " + s.file + " · " + s.ductSegments + " ducts, " + s.ductFittings + " fittings, " + s.airTerminals + " terminals"); },
        function (e) { q("ifcx-go").disabled = false; toast("IFC export failed: " + (e && e.message || e)); });
    };
  }

  window.JarvisIfcExport = { build: build, buildModel: buildModel, exportNow: exportNow, open: dialog, summary: summary };

  function addMenuItem() {
    var pop = document.getElementById("uimenu-file");
    if (!pop) return false;
    if (document.getElementById("uiifcx")) return true;
    var anchor = document.getElementById("uiifc");
    if (!anchor && !pop.children.length) return false;
    var b = document.createElement("button");
    b.type = "button"; b.id = "uiifcx"; b.textContent = "Export IFC…"; b.title = "Export the designed ventilation network as IFC4 (ducts, fittings, terminals, AHU, ZUL/ABL systems)";
    b.onclick = dialog;
    pop.insertBefore(b, anchor ? anchor.nextSibling : pop.children[1] || null);
    return true;
  }
  function boot() { var t = 0; (function again() { if (addMenuItem() || ++t > 60) return; setTimeout(again, 250); })(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
