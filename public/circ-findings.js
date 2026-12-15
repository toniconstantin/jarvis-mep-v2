/* CIRC-TRANSFER (info): circulation rooms (corridors, stairs lobbies) that get no own terminal, with their transfer-air path.
   They are ventilated by overflow from neighbouring rooms through door grilles / door gaps (see Overflow panel); nothing is silently dropped. */
(function () {
  "use strict";
  if (typeof xI !== "function") return;
  function circList() {
    var out = [], st = G, rooms = ($e[st] && $e[st].data && $e[st].data.rooms) || [], nodes = Object.values(Q().nodes);
    var pack = null; try { pack = window.__kcOverflow ? window.__kcOverflow().byStorey[st] : null; } catch (e) {}
    rooms.forEach(function (r) {
      var circ = false;
      try { circ = (typeof window.__ovfOnly === "function" && window.__ovfOnly(st, r)) || (typeof isCircRoom === "function" && isCircRoom(r) && !window.__isFoyerHall(st, r)); } catch (e) {}
      if (!circ) return;
      try { if (typeof isStairOrLift === "function" && isStairOrLift(r)) return; } catch (e) {}
      if (nodes.some(function (n) { return n.kind === "terminal" && (String(n.roomNo) === String(r.no) || n.roomId === r.id); })) return;
      var doors = ((pack && pack.doors) || []).filter(function (d) { return String(d.path || "").split(/[\u2013-]/).indexOf(String(r.no)) >= 0; });
      var q = 0; try { q = Et(st, r, z()).overflow || 0; } catch (e) {}
      var via = doors.length ? doors.map(function (d) { return d.id + " (" + d.path + ", " + d.flow + " m\u00B3/h, " + d.how + ")"; }).join("; ") : "no transfer door found";
      out.push({ text: r.no + " " + r.name + " \u00B7 " + Math.round(r.area) + " m\u00B2 \u00B7 transfer air " + Math.round(q) + " m\u00B3/h \u00B7 " + via, x: r.c[0], y: r.c[1], noPath: !doors.length });
    });
    return out;
  }
  window.__circFindings = function () {
    var it = circList();
    if (!it.length) return [];
    var np = it.filter(function (i) { return i.noPath; }).length;
    return [{ lvl: np ? "warn" : "info", rule: "CIRC-TRANSFER", step: "system-concept",
      msg: "CIRC-TRANSFER: " + it.length + " circulation room(s) on " + G + " have no own terminal; they are ventilated by transfer air from neighbouring rooms only" + (np ? " (" + np + " without a door path \u2013 not ventilated)" : "") + ". Entrance halls / foyers get their own air instead.",
      items: it }];
  };
  var orig = xI;
  xI = function () { var t = orig.apply(this, arguments); try { t.push.apply(t, window.__circFindings()); } catch (e) { console.warn("circ", e); } return t; };
})();
