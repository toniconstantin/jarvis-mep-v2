#!/usr/bin/env python3
"""Score one route feature vector with the exported ONNX model."""
from pathlib import Path

import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / "public" / "models" / "route-ranker.onnx"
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

# A short orthogonal run on the shaft, clear of sensitive rooms.
EXAMPLE = {
    "total_length_m": 14.2,
    "bend_count": 1,
    "clearance_violation_count": 0,
    "rule_violation_count": 0,
    "estimated_max_velocity": 5.0,
    "estimated_pressure_drop_pa": 16.4,
    "crosses_sensitive_room": 0,
    "uses_assigned_shaft": 1,
    "straight_length_ratio": 0.62,
    "frac_corridor": 0.7,
    "frac_meeting": 0,
    "frac_server": 0,
    "frac_wc": 0,
}


def main():
    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    vec = np.array([[EXAMPLE[k] for k in FEATURES]], dtype=np.float32)
    score = float(sess.run(None, {"features": vec})[0][0][0])
    print(f"score {score:.4f}")


if __name__ == "__main__":
    main()
