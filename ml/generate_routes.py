#!/usr/bin/env python3
"""Synthetic routes for the Jarvis ranker.

Builds orthogonal candidates with the same rules the app enforces
(square legs, 100 mm clearance, bend budget, shaft, velocity near 5 m/s)
and writes one labelled example per candidate. Optional --train fits a
small network and exports ONNX for the app.

The interactive engine stays in the browser. This script is the offline
stand-in: same feature maths as public/rank-core.js.
"""
import argparse
import json
import math
import random
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "ml" / "data"
ONNX_PATH = ROOT / "public" / "models" / "route-ranker.onnx"
CHECK_PATH = DATA / "check.json"

FEATURES = [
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
]


def hypot(x, y):
    return math.sqrt(x * x + y * y)


def seg_dist(ax, ay, bx, by, cx, cy, dx, dy):
    ux, uy = bx - ax, by - ay
    vx, vy = dx - cx, dy - cy
    wx, wy = ax - cx, ay - cy
    a = ux * ux + uy * uy
    b = ux * vx + uy * vy
    c = vx * vx + vy * vy
    d = ux * wx + uy * wy
    e = vx * wx + vy * wy
    D = a * c - b * b
    if D < 1e-12:
        sN, sD, tN, tD = 0.0, 1.0, e, c
    else:
        sN = b * e - c * d
        sD = D
        tN = a * e - b * d
        tD = D
        if sN < 0:
            sN = 0.0
            tN, tD = e, c
        elif sN > sD:
            sN = sD
            tN, tD = e + b, c
    if tN < 0:
        tN = 0.0
        if -d < 0:
            sN = 0.0
        elif -d > a:
            sN = sD
        else:
            sN, sD = -d, a
    elif tN > tD:
        tN = tD
        if -d + b < 0:
            sN = 0.0
        elif -d + b > a:
            sN = sD
        else:
            sN, sD = -d + b, a
    sc = 0.0 if abs(sN) < 1e-12 else sN / sD
    tc = 0.0 if abs(tN) < 1e-12 else tN / tD
    px = wx + sc * ux - tc * vx
    py = wy + sc * uy - tc * vy
    return math.sqrt(px * px + py * py)


def inside(x, y, pts):
    c = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def orient(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def on_seg(a, b, c):
    return (min(a[0], c[0]) - 1e-9 <= b[0] <= max(a[0], c[0]) + 1e-9 and
            min(a[1], c[1]) - 1e-9 <= b[1] <= max(a[1], c[1]) + 1e-9)


def seg_hit(a, b, c, d):
    c1, c2 = orient(a, b, c), orient(a, b, d)
    c3, c4 = orient(c, d, a), orient(c, d, b)
    if c1 == 0 and on_seg(a, c, b):
        return True
    if c2 == 0 and on_seg(a, d, b):
        return True
    if c3 == 0 and on_seg(c, a, d):
        return True
    if c4 == 0 and on_seg(c, b, d):
        return True
    return (c1 > 0) != (c2 > 0) and (c3 > 0) != (c4 > 0)


def samples(pts, step=0.5):
    out = [[pts[0][0], pts[0][1]]]
    for i in range(1, len(pts)):
        a, b = pts[i - 1], pts[i]
        L = hypot(b[0] - a[0], b[1] - a[1])
        if L < 1e-9:
            continue
        n = max(1, int(math.floor(L / step)))
        for k in range(1, n + 1):
            t = k / n
            out.append([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    return out


def leg_off_deg(a, b):
    deg = abs(math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))) % 90
    return min(deg, 90 - deg)


def features_of(pts, ctx):
    flow = float(ctx.get("flow") or 0)
    clearance = 0.1 if ctx.get("clearance") is None else float(ctx["clearance"])
    rooms = ctx.get("rooms") or []
    walls = ctx.get("walls") or []
    shaft = ctx.get("shaft")
    length = 0.0
    longest = 0.0
    bends = 0
    ortho_bad = 0
    for i in range(1, len(pts)):
        L = hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        length += L
        if L > longest:
            longest = L
        if L > 1e-6 and leg_off_deg(pts[i - 1], pts[i]) > 1:
            ortho_bad = 1
        if i < len(pts) - 1:
            a1 = math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0])
            a2 = math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])
            turn = abs(a2 - a1) * 180 / math.pi
            if turn > 180:
                turn = 360 - turn
            if turn > 15:
                bends += 1
    clear_n = 0
    for wall in walls:
        hit = False
        for i in range(1, len(pts)):
            if seg_dist(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], wall[0], wall[1], wall[2], wall[3]) < clearance:
                hit = True
                break
        if hit:
            clear_n += 1
    pts_s = samples(pts, 0.5)
    frac = {"corridor": 0, "meeting": 0, "server": 0, "wc": 0}
    sensitive = 0
    for p in pts_s:
        for room in rooms:
            poly = room.get("pts") or []
            if len(poly) < 3:
                continue
            if inside(p[0], p[1], poly):
                kind = room.get("kind")
                if kind in frac:
                    frac[kind] += 1
                if kind in ("meeting", "server"):
                    sensitive = 1
                break
    if not sensitive:
        for room in rooms:
            if room.get("kind") not in ("meeting", "server"):
                continue
            poly = room.get("pts") or []
            found = False
            for i in range(1, len(pts)):
                for k in range(len(poly)):
                    a = poly[k]
                    b = poly[(k + 1) % len(poly)]
                    if seg_hit(pts[i - 1], pts[i], a, b):
                        found = True
                        break
                if found:
                    break
            if found:
                sensitive = 1
                break
    n_s = len(pts_s) or 1
    q = flow / 3600.0
    cap = 0.32
    area = min(cap, max(0.02, q / 5.0))
    vel = q / area if area > 0 else 0.0
    pdyn = 0.5 * 1.2 * vel * vel
    dp = 1.0 * length + bends * 0.3 * pdyn * 8
    uses = 1
    if shaft and len(shaft) >= 2:
        d0 = hypot(pts[0][0] - shaft[0], pts[0][1] - shaft[1])
        d1 = hypot(pts[-1][0] - shaft[0], pts[-1][1] - shaft[1])
        uses = 1 if min(d0, d1) <= 0.75 else 0
    straight = longest / length if length > 1e-9 else 0.0
    rules = ortho_bad
    if bends > 6:
        rules += 1
    if abs(vel - 5) > 0.5:
        rules += 1
    if sensitive:
        rules += 1
    if straight < 0.2 and length > 1:
        rules += 1
    return {
        "total_length_m": length,
        "bend_count": bends,
        "clearance_violation_count": clear_n,
        "rule_violation_count": rules,
        "estimated_max_velocity": vel,
        "estimated_pressure_drop_pa": dp,
        "crosses_sensitive_room": sensitive,
        "uses_assigned_shaft": uses,
        "straight_length_ratio": straight,
        "frac_corridor": frac["corridor"] / n_s,
        "frac_meeting": frac["meeting"] / n_s,
        "frac_server": frac["server"] / n_s,
        "frac_wc": frac["wc"] / n_s,
    }


def quality(f):
    pen = (
        0.02 * f["total_length_m"]
        + 0.08 * f["bend_count"]
        + 0.15 * f["clearance_violation_count"]
        + 0.12 * f["rule_violation_count"]
        + 0.10 * max(0.0, f["estimated_max_velocity"] - 5.0)
        + 0.004 * f["estimated_pressure_drop_pa"]
        + 0.25 * f["crosses_sensitive_room"]
        + 0.20 * (1.0 - f["uses_assigned_shaft"])
        + 0.12 * (1.0 - f["straight_length_ratio"])
        + 0.08 * f["frac_meeting"]
        + 0.08 * f["frac_server"]
    )
    return 1.0 / (1.0 + pen)


def rect(x0, y0, x1, y1):
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


def walls_of(poly):
    out = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        out.append([a[0], a[1], b[0], b[1]])
    return out


def clean(pts):
    out = []
    for p in pts:
        q = [round(p[0], 3), round(p[1], 3)]
        if not out or hypot(q[0] - out[-1][0], q[1] - out[-1][1]) > 0.05:
            out.append(q)
    return out


def candidates(shaft, goal, W, H, corridor):
    sx, sy = shaft
    gx, gy = goal
    cy0, cy1 = corridor
    midy = (cy0 + cy1) / 2
    routes = [
        [[sx, sy], [gx, sy], [gx, gy]],
        [[sx, sy], [sx, gy], [gx, gy]],
        [[sx, sy], [sx, midy], [gx, midy], [gx, gy]],
        [[sx, sy], [gx, sy], [gx, midy], [gx, gy]],
        [[sx, sy], [sx + 2.2, sy], [sx + 2.2, gy], [gx, gy]],
        [[sx, sy], [sx, sy - 1.8], [gx, sy - 1.8], [gx, gy]],
        [[sx, sy], [0.4, sy], [0.4, gy], [gx, gy]],
        [[sx, sy], [W - 0.4, sy], [W - 0.4, gy], [gx, gy]],
        [[sx, sy], [sx, 0.3], [gx, 0.3], [gx, gy]],
        [[sx, sy], [sx, H - 0.3], [gx, H - 0.3], [gx, gy]],
        [[sx + 3.5, sy], [gx, sy], [gx, gy]],
        [[sx, sy], [sx + 1.2, sy], [sx + 1.2, sy + 2.4], [gx, sy + 2.4], [gx, gy], [gx + 0.01, gy]],
        [[sx, sy], [sx, sy + 0.05], [gx, sy + 0.05], [gx, gy]],
    ]
    # A deliberate zigzag, still orthogonal.
    routes.append([[sx, sy], [sx + 4, sy], [sx + 4, sy + 3], [sx + 8, sy + 3], [sx + 8, gy], [gx, gy]])
    uniq = []
    seen = set()
    for pts in routes:
        c = clean(pts)
        if len(c) < 2:
            continue
        key = tuple((p[0], p[1]) for p in c)
        if key in seen:
            continue
        seen.add(key)
        uniq.append(c)
    return uniq[:16]


def make_situation(rng, sid):
    W = rng.uniform(28, 52)
    H = rng.uniform(16, 28)
    cw = rng.uniform(2.2, 3.4)
    cy0 = rng.uniform(H * 0.35, H * 0.55)
    cy1 = min(H - 2, cy0 + cw)
    n = rng.randint(4, 7)
    rooms = []
    walls = []
    gap = W / n
    for i in range(n):
        x0, x1 = i * gap + 0.15, (i + 1) * gap - 0.15
        above = rect(x0, cy1 + 0.15, x1, H - 0.15)
        below = rect(x0, 0.15, x1, cy0 - 0.15)
        kind_a = rng.choice(["office", "office", "meeting", "server", "wc", "office"])
        kind_b = rng.choice(["office", "meeting", "wc", "office", "office"])
        rooms.append({"kind": "corridor", "pts": rect(0, cy0, W, cy1)})
        rooms.append({"kind": kind_a if kind_a != "office" else "other", "pts": above})
        rooms.append({"kind": kind_b if kind_b != "office" else "other", "pts": below})
        walls.extend(walls_of(above))
        walls.extend(walls_of(below))
    # One corridor polygon is enough for fractions. Drop duplicate corridor copies.
    corridor = {"kind": "corridor", "pts": rect(0, cy0, W, cy1)}
    rooms = [r for r in rooms if r["kind"] != "corridor"]
    rooms.insert(0, corridor)
    shaft = [rng.uniform(2, W - 2), (cy0 + cy1) / 2]
    targets = [r for r in rooms if r["kind"] != "corridor"]
    goal_room = rng.choice(targets)
    poly = goal_room["pts"]
    goal = [(poly[0][0] + poly[2][0]) / 2, (poly[0][1] + poly[2][1]) / 2]
    flow = rng.uniform(350, 7200)
    ctx = {"flow": flow, "shaft": shaft, "clearance": 0.1, "rooms": rooms, "walls": walls}
    rows = []
    for pts in candidates(shaft, goal, W, H, (cy0, cy1)):
        feat = features_of(pts, ctx)
        rows.append({
            "situation_id": f"s{sid:05d}",
            "features": {k: feat[k] for k in FEATURES},
            "quality_score": quality(feat),
            "_pts": pts,
            "_ctx": ctx,
        })
    return rows


def write_jsonl(rows, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        for row in rows:
            pub = {k: row[k] for k in ("situation_id", "features", "quality_score")}
            f.write(json.dumps(pub) + "\n")


def train_and_export(rows):
    import onnx
    from onnx import TensorProto, helper, numpy_helper

    X = np.array([[r["features"][k] for k in FEATURES] for r in rows], dtype=np.float64)
    y = np.array([r["quality_score"] for r in rows], dtype=np.float64).reshape(-1, 1)
    rng = np.random.default_rng(1)
    idx = rng.permutation(len(X))
    cut = int(len(X) * 0.9)
    tr, va = idx[:cut], idx[cut:]
    mean = X[tr].mean(axis=0)
    std = X[tr].std(axis=0)
    std[std < 1e-6] = 1.0
    def norm(M):
        return (M - mean) / std
    d, h1, h2 = X.shape[1], 48, 24
    W1 = rng.normal(0, 0.15, (d, h1))
    b1 = np.zeros(h1)
    W2 = rng.normal(0, 0.15, (h1, h2))
    b2 = np.zeros(h2)
    W3 = rng.normal(0, 0.15, (h2, 1))
    b3 = np.zeros(1)
    lr0 = 0.08
    for epoch in range(160):
        lr = lr0
        if epoch >= 80:
            lr *= 0.5
        if epoch >= 120:
            lr *= 0.5
        order = rng.permutation(tr)
        for start in range(0, len(order), 128):
            batch = order[start:start + 128]
            xb = norm(X[batch])
            yb = y[batch]
            z1 = xb @ W1 + b1
            a1 = np.maximum(z1, 0)
            z2 = a1 @ W2 + b2
            a2 = np.maximum(z2, 0)
            z3 = np.clip(a2 @ W3 + b3, -20, 20)
            pred = 1 / (1 + np.exp(-z3))
            m = len(batch)
            dz3 = (pred - yb) * pred * (1 - pred) / m
            dW3 = a2.T @ dz3
            db3 = dz3.sum(axis=0)
            da2 = dz3 @ W3.T
            dz2 = da2 * (z2 > 0)
            dW2 = a1.T @ dz2
            db2 = dz2.sum(axis=0)
            da1 = dz2 @ W2.T
            dz1 = da1 * (z1 > 0)
            dW1 = xb.T @ dz1
            db1 = dz1.sum(axis=0)
            W3 -= lr * dW3
            b3 -= lr * db3
            W2 -= lr * dW2
            b2 -= lr * db2
            W1 -= lr * dW1
            b1 -= lr * db1
        if epoch in (0, 40, 80, 120, 159):
            xv = norm(X[va])
            zv = np.clip(np.maximum(np.maximum(xv @ W1 + b1, 0) @ W2 + b2, 0) @ W3 + b3, -20, 20)
            pv = 1 / (1 + np.exp(-zv))
            mae = float(np.mean(np.abs(pv - y[va])))
            print(f"epoch {epoch} val mae {mae:.4f}")
    scale = 1.0 / std
    W1b = W1 * scale[:, None]
    b1b = b1 - (mean * scale) @ W1
    def t(name, arr):
        return numpy_helper.from_array(np.ascontiguousarray(arr.astype(np.float32)), name)
    nodes = [
        helper.make_node("MatMul", ["features", "W1"], ["m1"]),
        helper.make_node("Add", ["m1", "b1"], ["z1"]),
        helper.make_node("Relu", ["z1"], ["h1"]),
        helper.make_node("MatMul", ["h1", "W2"], ["m2"]),
        helper.make_node("Add", ["m2", "b2"], ["z2"]),
        helper.make_node("Relu", ["z2"], ["h2"]),
        helper.make_node("MatMul", ["h2", "W3"], ["m3"]),
        helper.make_node("Add", ["m3", "b3"], ["z3"]),
        helper.make_node("Sigmoid", ["z3"], ["score"]),
    ]
    graph = helper.make_graph(
        nodes,
        "route_rank",
        [helper.make_tensor_value_info("features", TensorProto.FLOAT, [None, d])],
        [helper.make_tensor_value_info("score", TensorProto.FLOAT, [None, 1])],
        [
            t("W1", W1b), t("b1", b1b),
            t("W2", W2), t("b2", b2),
            t("W3", W3), t("b3", b3),
        ],
    )
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 13)])
    model.ir_version = 8
    ONNX_PATH.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, ONNX_PATH)
    onnx.checker.check_model(model)
    return str(ONNX_PATH)


def write_check(rows, n=8):
    import onnxruntime as ort
    sess = ort.InferenceSession(str(ONNX_PATH), providers=["CPUExecutionProvider"])
    pick = rows[:n]
    cases = []
    for row in pick:
        vec = np.array([[row["features"][k] for k in FEATURES]], dtype=np.float32)
        score = float(sess.run(None, {"features": vec})[0][0][0])
        ctx = row["_ctx"]
        cases.append({
            "pts": row["_pts"],
            "ctx": {
                "flow": ctx["flow"],
                "shaft": ctx["shaft"],
                "clearance": ctx["clearance"],
                "rooms": ctx["rooms"],
                "walls": ctx["walls"],
            },
            "features": row["features"],
            "score": score,
        })
    CHECK_PATH.write_text(json.dumps({"features_order": FEATURES, "cases": cases}), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", action="store_true", help="fit the network and write the ONNX file")
    ap.add_argument("--count", type=int, default=10000, help="minimum labelled examples")
    args = ap.parse_args()
    rng = random.Random(7)
    rows = []
    sid = 0
    while len(rows) < args.count:
        sid += 1
        made = make_situation(rng, sid)
        if len(made) < 5:
            continue
        rows.extend(made)
    rows = rows[: max(args.count, len(rows))]
    # Keep at least --count, do not trim below it. Cap a little above so the file stays bounded.
    if len(rows) > args.count + 20:
        rows = rows[: args.count]
    out = DATA / "routes.jsonl"
    write_jsonl(rows, out)
    print(f"wrote {len(rows)} examples to {out}")
    if args.train:
        path = train_and_export(rows)
        write_check(rows)
        print(f"model {path}")


if __name__ == "__main__":
    main()
