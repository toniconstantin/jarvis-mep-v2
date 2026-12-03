/* Shared route features and a tiny ONNX scorer for the route ranker.
   The graph is MatMul / Add / Relu / Sigmoid. Raw features go in. Score is 0–1. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RankCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const FEATURES = [
    "total_length_m",
    "bend_count",
    "clearance_violation_count",
    "rule_violation_count",
    "estimated_max_velocity",
    "estimated_pressure_drop_pa",
    "crosses_sensitive_room",
    "uses_assigned_shaft",
    "straight_length_ratio",
    "frac_corridor",
    "frac_meeting",
    "frac_server",
    "frac_wc",
  ];

  function hypot(x, y) { return Math.sqrt(x * x + y * y); }

  function segDist(ax, ay, bx, by, cx, cy, dx, dy) {
    const ux = bx - ax, uy = by - ay, vx = dx - cx, vy = dy - cy, wx = ax - cx, wy = ay - cy;
    const a = ux * ux + uy * uy, b = ux * vx + uy * vy, c = vx * vx + vy * vy;
    const d = ux * wx + uy * wy, e = vx * wx + vy * wy;
    const D = a * c - b * b;
    let sN, sD = D, tN, tD = D;
    if (D < 1e-12) { sN = 0; sD = 1; tN = e; tD = c; }
    else {
      sN = b * e - c * d;
      tN = a * e - b * d;
      if (sN < 0) { sN = 0; tN = e; tD = c; }
      else if (sN > sD) { sN = sD; tN = e + b; tD = c; }
    }
    if (tN < 0) {
      tN = 0;
      if (-d < 0) sN = 0;
      else if (-d > a) sN = sD;
      else { sN = -d; sD = a; }
    } else if (tN > tD) {
      tN = tD;
      if (-d + b < 0) sN = 0;
      else if (-d + b > a) sN = sD;
      else { sN = -d + b; sD = a; }
    }
    const sc = Math.abs(sN) < 1e-12 ? 0 : sN / sD;
    const tc = Math.abs(tN) < 1e-12 ? 0 : tN / tD;
    const px = wx + sc * ux - tc * vx, py = wy + sc * uy - tc * vy;
    return Math.sqrt(px * px + py * py);
  }

  function inside(x, y, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  function orient(a, b, c) {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  }
  function onSeg(a, b, c) {
    return Math.min(a[0], c[0]) - 1e-9 <= b[0] && b[0] <= Math.max(a[0], c[0]) + 1e-9 &&
      Math.min(a[1], c[1]) - 1e-9 <= b[1] && b[1] <= Math.max(a[1], c[1]) + 1e-9;
  }
  function segHit(a, b, c, d) {
    const c1 = orient(a, b, c), c2 = orient(a, b, d), c3 = orient(c, d, a), c4 = orient(c, d, b);
    if (c1 === 0 && onSeg(a, c, b)) return true;
    if (c2 === 0 && onSeg(a, d, b)) return true;
    if (c3 === 0 && onSeg(c, a, d)) return true;
    if (c4 === 0 && onSeg(c, b, d)) return true;
    return (c1 > 0) !== (c2 > 0) && (c3 > 0) !== (c4 > 0);
  }

  function samples(pts, step) {
    const out = [[pts[0][0], pts[0][1]]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const L = hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-9) continue;
      const n = Math.max(1, Math.floor(L / step));
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }

  function legOffDeg(a, b, walls) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const all = walls || [];
    const near = [];
    for (let i = 0; i < all.length; i++) {
      const w = all[i];
      if (segDist(a[0], a[1], b[0], b[1], w[0], w[1], w[2], w[3]) <= 8) near.push(w);
    }
    let list = near;
    if (!list.length && all.length) {
      list = all.slice().sort((p, q) => hypot(q[2] - q[0], q[3] - q[1]) - hypot(p[2] - p[0], p[3] - p[1])).slice(0, 16);
    }
    if (!list.length) return 0;
    let best = 90;
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      let d = Math.abs(ang - Math.atan2(w[3] - w[1], w[2] - w[0])) * 180 / Math.PI;
      d = d % 180;
      if (d > 90) d = 180 - d;
      if (d < best) best = d;
    }
    return best;
  }

  function featuresOf(pts, ctx) {
    const flow = +ctx.flow || 0;
    const clearance = ctx.clearance == null ? 0.1 : +ctx.clearance;
    const rooms = ctx.rooms || [];
    const walls = ctx.walls || [];
    const shaft = ctx.shaft || null;
    let length = 0, longest = 0, bends = 0, orthoBad = 0;
    for (let i = 1; i < pts.length; i++) {
      const L = hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      length += L;
      if (L > longest) longest = L;
      if (L > 1e-6 && legOffDeg(pts[i - 1], pts[i], walls) > 8) orthoBad = 1;
      if (i < pts.length - 1) {
        const a1 = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
        const a2 = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
        let turn = Math.abs(a2 - a1) * 180 / Math.PI;
        if (turn > 180) turn = 360 - turn;
        if (turn > 15) bends += 1;
      }
    }
    let clearN = 0;
    for (let w = 0; w < walls.length; w++) {
      const wall = walls[w];
      let hit = false;
      for (let i = 1; i < pts.length; i++) {
        if (segDist(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], wall[0], wall[1], wall[2], wall[3]) < clearance) {
          hit = true;
          break;
        }
      }
      if (hit) clearN += 1;
    }
    const ptsS = samples(pts, 0.5);
    const frac = { corridor: 0, meeting: 0, server: 0, wc: 0 };
    let sensitive = 0;
    for (let s = 0; s < ptsS.length; s++) {
      const p = ptsS[s];
      for (let r = 0; r < rooms.length; r++) {
        const room = rooms[r];
        if (!room.pts || room.pts.length < 3) continue;
        if (inside(p[0], p[1], room.pts)) {
          if (frac[room.kind] != null) frac[room.kind] += 1;
          if (room.kind === "meeting" || room.kind === "server") sensitive = 1;
          break;
        }
      }
    }
    if (!sensitive) {
      for (let r = 0; r < rooms.length && !sensitive; r++) {
        const room = rooms[r];
        if (room.kind !== "meeting" && room.kind !== "server") continue;
        const poly = room.pts || [];
        for (let i = 1; i < pts.length && !sensitive; i++) {
          for (let k = 0; k < poly.length; k++) {
            const a = poly[k], b = poly[(k + 1) % poly.length];
            if (segHit(pts[i - 1], pts[i], a, b)) { sensitive = 1; break; }
          }
        }
      }
    }
    const nS = ptsS.length || 1;
    const q = flow / 3600;
    const cap = 0.32;
    const area = Math.min(cap, Math.max(0.02, q / 5));
    const vel = area > 0 ? q / area : 0;
    const pdyn = 0.5 * 1.2 * vel * vel;
    const dp = 1.0 * length + bends * 0.3 * pdyn * 8;
    let uses = 1;
    if (shaft && shaft.length >= 2) {
      const d0 = hypot(pts[0][0] - shaft[0], pts[0][1] - shaft[1]);
      const d1 = hypot(pts[pts.length - 1][0] - shaft[0], pts[pts.length - 1][1] - shaft[1]);
      uses = Math.min(d0, d1) <= 0.75 ? 1 : 0;
    }
    const straight = length > 1e-9 ? longest / length : 0;
    let rules = orthoBad;
    if (Math.abs(vel - 5) > 0.5) rules += 1;
    if (sensitive) rules += 1;
    if (straight < 0.2 && length > 1) rules += 1;
    const f = {
      total_length_m: length,
      bend_count: bends,
      clearance_violation_count: clearN,
      rule_violation_count: rules,
      estimated_max_velocity: vel,
      estimated_pressure_drop_pa: dp,
      crosses_sensitive_room: sensitive,
      uses_assigned_shaft: uses,
      straight_length_ratio: straight,
      frac_corridor: frac.corridor / nS,
      frac_meeting: frac.meeting / nS,
      frac_server: frac.server / nS,
      frac_wc: frac.wc / nS,
    };
    return f;
  }

  function vector(f) {
    return FEATURES.map((k) => +f[k] || 0);
  }

  function readVarint(buf, i) {
    let x = 0, s = 0;
    while (i < buf.length) {
      const b = buf[i++];
      x += (b & 127) * 2 ** s;
      if ((b & 128) === 0) return [x, i];
      s += 7;
      if (s > 35) break;
    }
    return [x, i];
  }

  function walk(buf) {
    const fields = [];
    let i = 0;
    while (i < buf.length) {
      let key;
      [key, i] = readVarint(buf, i);
      const field = key >>> 3, wire = key & 7;
      if (wire === 0) {
        let v;
        [v, i] = readVarint(buf, i);
        fields.push({ field, wire, v });
      } else if (wire === 1) {
        i += 8;
      } else if (wire === 5) {
        i += 4;
      } else if (wire === 2) {
        let len;
        [len, i] = readVarint(buf, i);
        fields.push({ field, wire, data: buf.subarray(i, i + len) });
        i += len;
      } else {
        throw new Error("bad onnx wire");
      }
    }
    return fields;
  }

  function utf8(data) {
    let s = "";
    for (let i = 0; i < data.length; i++) s += String.fromCharCode(data[i]);
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  }

  function tensor(buf) {
    const fields = walk(buf);
    const dims = [];
    let name = "", raw = null, dataType = 1;
    for (const f of fields) {
      if (f.field === 1 && f.wire === 0) dims.push(f.v);
      else if (f.field === 1 && f.wire === 2) {
        for (let i = 0; i + 8 <= f.data.length; i += 8) {
          let v = 0;
          for (let k = 0; k < 8; k++) v += f.data[i + k] * 2 ** (8 * k);
          dims.push(v);
        }
      } else if (f.field === 2 && f.wire === 0) dataType = f.v;
      else if (f.field === 8 && f.data) name = utf8(f.data);
      else if (f.field === 9 && f.data) raw = f.data;
      else if (f.field === 4 && f.data && !raw) {
        const n = f.data.length / 4;
        raw = f.data;
        dataType = 1;
        const arr = new Float32Array(n);
        for (let i = 0; i < n; i++) arr[i] = new DataView(f.data.buffer, f.data.byteOffset + i * 4, 4).getFloat32(0, true);
        return { name, dims, data: arr };
      }
    }
    if (!raw || dataType !== 1) throw new Error("onnx tensor " + name);
    const n = raw.length / 4;
    const arr = new Float32Array(n);
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    for (let i = 0; i < n; i++) arr[i] = view.getFloat32(i * 4, true);
    return { name, dims, data: arr };
  }

  function parseOnnx(buffer) {
    const buf = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const model = walk(buf);
    const graphField = model.find((f) => f.field === 7 && f.data);
    if (!graphField) throw new Error("onnx graph missing");
    const graph = walk(graphField.data);
    const inits = [];
    const nodes = [];
    for (const f of graph) {
      if (f.field === 5 && f.data) inits.push(tensor(f.data));
      else if (f.field === 1 && f.data) {
        const nf = walk(f.data);
        const node = { op: "", inputs: [], outputs: [] };
        for (const p of nf) {
          if (p.field === 1 && p.data) node.inputs.push(utf8(p.data));
          else if (p.field === 2 && p.data) node.outputs.push(utf8(p.data));
          else if (p.field === 4 && p.data) node.op = utf8(p.data);
        }
        if (node.op) nodes.push(node);
      }
    }
    if (!nodes.length || !inits.length) throw new Error("onnx empty");
    return { inits, nodes };
  }

  function matmul(A, B) {
    const m = A.dims[0], k = A.dims[1], n = B.dims[1];
    const out = new Float32Array(m * n);
    for (let i = 0; i < m; i++) {
      for (let t = 0; t < k; t++) {
        const a = A.data[i * k + t];
        if (a === 0) continue;
        for (let j = 0; j < n; j++) out[i * n + j] += a * B.data[t * n + j];
      }
    }
    return { dims: [m, n], data: out };
  }

  function add(A, B) {
    const data = new Float32Array(A.data.length);
    const n = B.dims.length === 1 ? B.dims[0] : B.data.length;
    for (let i = 0; i < data.length; i++) data[i] = A.data[i] + B.data[i % n];
    return { dims: A.dims.slice(), data };
  }

  function relu(A) {
    const data = new Float32Array(A.data.length);
    for (let i = 0; i < data.length; i++) data[i] = A.data[i] > 0 ? A.data[i] : 0;
    return { dims: A.dims.slice(), data };
  }

  function sigmoid(A) {
    const data = new Float32Array(A.data.length);
    for (let i = 0; i < data.length; i++) data[i] = 1 / (1 + Math.exp(-A.data[i]));
    return { dims: A.dims.slice(), data };
  }

  function scoreRows(model, rows) {
    const mem = {};
    for (const t of model.inits) mem[t.name] = { dims: t.dims.slice(), data: t.data };
    const m = rows.length, d = rows[0].length;
    const input = new Float32Array(m * d);
    for (let i = 0; i < m; i++) for (let j = 0; j < d; j++) input[i * d + j] = rows[i][j];
    mem.features = { dims: [m, d], data: input };
    let last = null;
    for (const node of model.nodes) {
      const a = mem[node.inputs[0]], b = node.inputs[1] ? mem[node.inputs[1]] : null;
      let out;
      if (node.op === "MatMul") out = matmul(a, b);
      else if (node.op === "Add") out = add(a, b);
      else if (node.op === "Relu") out = relu(a);
      else if (node.op === "Sigmoid") out = sigmoid(a);
      else throw new Error("onnx op " + node.op);
      mem[node.outputs[0]] = out;
      last = out;
    }
    const scores = [];
    for (let i = 0; i < m; i++) scores.push(last.data[i]);
    return scores;
  }

  return { FEATURES, featuresOf, vector, parseOnnx, scoreRows };
});
