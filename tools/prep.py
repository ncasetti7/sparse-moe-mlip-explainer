"""Collect the numbers shown on the page into data/site.json.

Inputs (data/raw/): acetaminophen.xyz, element_counts_omol4m.json (training atoms per element),
fig2_routing.json (learned-router assignments per layer and atom type), elem_stats.json and
lf_stats.json (held-out errors of each converted expert). Model accuracies and timings are the
values of Table 1 of the paper.
"""

import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent.parent
RAW = HERE / "data" / "raw"

COVALENT = {"H": 0.31, "C": 0.76, "N": 0.71, "O": 0.66}
GROUPS = ["H", "C", "O", "N", "Halogens", "Other p-block", "Transition metals", "Other metals"]
HALOGENS = {9, 17, 35, 53, 85}
P_BLOCK = {2, 5, 10, 14, 15, 16, 18, 32, 33, 34, 36, 51, 52, 54, 86}
TRANSITION = {*range(21, 31), *range(39, 49), *range(57, 81), *range(89, 100)}


def group(z: int) -> int:
    if z in (1, 6, 8, 7):
        return {1: 0, 6: 1, 8: 2, 7: 3}[z]
    if z in HALOGENS:
        return 4
    if z in P_BLOCK:
        return 5
    if z in TRANSITION:
        return 6
    return 7


def molecule() -> dict:
    lines = (RAW / "acetaminophen.xyz").read_text().split("\n")
    n = int(lines[0])
    sym, pos = [], []
    for line in lines[2 : 2 + n]:
        s, *xyz = line.split()
        sym.append(s)
        pos.append([float(v) for v in xyz])
    pos = np.array(pos)
    centered = pos - pos.mean(0)
    _, _, vt = np.linalg.svd(centered)
    xy = centered @ vt[:2].T
    bonds = [
        [i, j]
        for i in range(n)
        for j in range(i + 1, n)
        if np.linalg.norm(pos[i] - pos[j]) < 1.2 * (COVALENT[sym[i]] + COVALENT[sym[j]])
    ]
    return {"symbols": sym, "xy": np.round(xy, 3).tolist(), "xyz": np.round(pos, 3).tolist(), "bonds": bonds}


def element_shares() -> list[float]:
    counts = json.loads((RAW / "element_counts_omol4m.json").read_text())
    totals = np.zeros(8)
    for z, c in counts.items():
        totals[group(int(z))] += c
    return (totals / totals.sum()).round(5).tolist()


def conversion(name: str) -> list[dict]:
    stats = json.loads((RAW / name).read_text())
    keys = {"top": "heldout_topk", "ridge": "heldout_lsq", "distill": "heldout_distill"}
    return [
        {k: [e[v] for e in layer["experts"]] for k, v in keys.items()}
        | {"atoms": [e["n_train"] for e in layer["experts"]]}
        for layer in stats
    ]


def main() -> None:
    routing = json.loads((RAW / "fig2_routing.json").read_text())
    site = {
        "molecule": molecule(),
        "groups": GROUPS,
        "element_shares": element_shares(),
        "routing": {
            "rows": routing["sub_names"],
            "atoms": routing["sub_atoms"],
            "assign": routing["sub_assign"],
        },
        "conversion": {"element": conversion("elem_stats.json"), "learned": conversion("lf_stats.json")},
        "models": [
            {"name": "Dense 143M", "kind": "dense", "total": 143, "active": 143, "us": 2.76, "force": 25.46, "energy": 124.2},
            {"name": "Dense 218M", "kind": "dense", "total": 218, "active": 218, "us": 3.66, "force": 24.27, "energy": 115.7},
            {"name": "Dense 1.28B", "kind": "dense", "total": 1276, "active": 1276, "us": 16.20, "force": 18.94, "energy": 88.2},
            {"name": "MoE, element routing, K = 8", "kind": "element", "total": 1276, "active": 218, "us": 3.78, "force": 19.96, "energy": 98.7},
            {"name": "MoE, learned routing, K = 8", "kind": "learned", "total": 1276, "active": 218, "us": 3.86, "force": 22.52, "energy": 109.4},
            {"name": "MoE, learned routing, K = 16", "kind": "learned", "total": 1276, "active": 143, "us": 3.01, "force": 23.67, "energy": 118.7},
        ],
        # Share of inference time in per-atom (routable) operations (Section S5 of the paper).
        "profile": {"graph": 0.004, "transformer": 0.89},
        # Time per atom (µs) by component, Figure 2B.
        "breakdown": [
            {"name": "Dense 1.28B", "attention": 1.423, "routing": 0.007, "feed_forward": 14.641, "other": 0.381},
            {"name": "Dense 218M", "attention": 1.264, "routing": 0.011, "feed_forward": 2.081, "other": 0.361},
            {"name": "MoE, element routing, K = 8", "attention": 1.348, "routing": 0.007, "feed_forward": 2.099, "other": 0.369},
        ],
    }
    out = HERE / "data" / "site.json"
    out.write_text(json.dumps(site, separators=(",", ":")))
    print(f"wrote {out} ({out.stat().st_size / 1e3:.0f} kB)")


if __name__ == "__main__":
    main()
