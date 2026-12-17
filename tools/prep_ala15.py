"""Frames of the Ac-Ala15-LysH+ simulations of the element-routed model for the melting figure.

Inputs (data/raw/): ala15.xyz (atom types), ala15/ala15_elem_T*/frames_000.npy (one frame per ps of
the first replica at each temperature) with its summary.json, and fig5_ala15_*.json / fig3_ala15_ceil.json (mean number of
helical H-bonds per temperature for each model, and the O/H indices of the helical H-bond pairs).
Each kept frame is aligned to the first 300 K frame on the backbone and projected onto the plane of
the helix axis. Trajectories that fail (the first time any heavy-atom covalent bond or polar X-H bond
exceeds its tolerance, as recorded in summary.json) are cut 5 ps before the failure. Helical H-bonds are detected per frame with the criteria of the paper (H...O below
2.5 Å and N-H...O above 120°, between the C=O of residue i and the N-H of residue i+4 or i+3).
"""

import json
from collections import deque
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent.parent
RAW = HERE / "data" / "raw"
TEMPS = [300, 400, 500, 600, 700, 800, 900]
FROM_PS, EVERY_PS = 100, 8
COV = {"H": 0.31, "C": 0.76, "N": 0.71, "O": 0.66}


def bonds_of(sym, pos):
    n = len(sym)
    d = np.linalg.norm(pos[:, None] - pos[None], axis=-1)
    lim = np.array([[1.2 * (COV[a] + COV[b]) for b in sym] for a in sym])
    return [(i, j) for i in range(n) for j in range(i + 1, n) if d[i, j] < lim[i, j]]


def backbone(sym, bonds):
    """Shortest heavy-atom path from the acetyl methyl carbon to the C-terminal carboxyl carbon."""
    nbr = {i: [] for i in range(len(sym))}
    for i, j in bonds:
        nbr[i].append(j)
        nbr[j].append(i)
    heavy = [i for i, s in enumerate(sym) if s != "H"]
    carboxyl = next(i for i in heavy if sym[i] == "C" and sum(sym[j] == "O" for j in nbr[i]) == 2)
    # Acetyl methyl: the carbon with three hydrogens bonded to a carbonyl carbon, nearest the N terminus.
    start = next(i for i in heavy if sym[i] == "C" and sum(sym[j] == "H" for j in nbr[i]) == 3
                 and any(sym[j] == "C" and any(sym[k] == "O" for k in nbr[j]) for j in nbr[i]))
    prev = {start: None}
    q = deque([start])
    while q:
        u = q.popleft()
        for v in nbr[u]:
            if sym[v] != "H" and v not in prev:
                prev[v] = u
                q.append(v)
    path, u = [], carboxyl
    while u is not None:
        path.append(u)
        u = prev[u]
    return path[::-1], nbr


def kabsch(p, q):
    """Rotation and translation that best map p onto q."""
    pc, qc = p.mean(0), q.mean(0)
    u, _, vt = np.linalg.svd((p - pc).T @ (q - qc))
    d = np.sign(np.linalg.det(u @ vt))
    r = u @ np.diag([1, 1, d]) @ vt
    return r, pc, qc


def main() -> None:
    lines = (RAW / "ala15.xyz").read_text().split("\n")
    n = int(lines[0])
    sym = [line.split()[0] for line in lines[2 : 2 + n]]
    elem = json.loads((RAW / "fig5_ala15_elem.json").read_text())
    snap = elem["snapshots"]["300"]
    pairs = [p for p in snap["pairs_alpha"] + snap["pairs_310"] if p is not None]

    fail_ps = {}
    for T in TEMPS:
        rep = json.loads((RAW / "ala15" / f"ala15_elem_T{T}" / "summary.json").read_text())["replicas"][0]
        times = [v for v in rep["class_exceed_ps"].values() if v is not None]
        fail_ps[T] = min(times) if times else None
    frames = {T: np.load(RAW / "ala15" / f"ala15_elem_T{T}" / "frames_000.npy").astype(np.float64) for T in TEMPS}
    ref = frames[300][FROM_PS - 1]
    bonds = bonds_of(sym, ref)
    bb, nbr = backbone(sym, bonds)
    n_of_h = {h: next(j for j in nbr[h] if sym[j] == "N") for _, h in pairs}

    # Projection: helix axis along x, tilted so the coil reads in perspective.
    c = ref[bb] - ref[bb].mean(0)
    _, _, vt = np.linalg.svd(c, full_matrices=False)
    th = np.deg2rad(35)
    tilt = np.array([[1, 0, 0], [0, np.cos(th), -np.sin(th)], [0, np.sin(th), np.cos(th)]])
    proj = tilt @ vt

    out_frames = {}
    for T, fr in frames.items():
        kept = []
        end = len(fr) if fail_ps[T] is None else int(fail_ps[T]) - 5
        for t in range(FROM_PS - 1, end, EVERY_PS):
            x = fr[t]
            r, pc, qc = kabsch(x[bb], ref[bb])
            y = (x - pc) @ r + qc - ref[bb].mean(0)
            xy = y @ proj.T
            formed = []
            for o, h in pairs:
                nn = n_of_h[h]
                dho = np.linalg.norm(x[h] - x[o])
                v1, v2 = x[nn] - x[h], x[o] - x[h]
                ang = np.degrees(np.arccos(np.dot(v1, v2) / np.linalg.norm(v1) / np.linalg.norm(v2)))
                if dho < 2.5 and ang > 120:
                    formed.append([o, h])
            # One H-bond per carbonyl acceptor, as counted in the paper.
            seen, uniq = set(), []
            for o, h in formed:
                if o not in seen:
                    seen.add(o)
                    uniq.append([o, h])
            kept.append({"xy": np.round(xy[:, :2], 2).tolist(), "z": np.round(xy[:, 2], 1).tolist(), "hb": uniq})
        out_frames[str(T)] = kept

    curves = {}
    for name, f in (("Dense 218M", "fig5_ala15_floor.json"), ("Dense 1.28B", "fig3_ala15_ceil.json"),
                    ("MoE, element routing", "fig5_ala15_elem.json"), ("eSEN-sm", "fig5_ala15_esen.json")):
        d = json.loads((RAW / f).read_text())
        curves[name] = [round(d["temps"][str(T)]["n_either"], 3) for T in TEMPS]

    out = {"symbols": sym, "bonds": bonds, "backbone": bb, "temps": TEMPS, "every_ps": EVERY_PS,
           "from_ps": FROM_PS, "frames": out_frames, "curves": curves}
    path = HERE / "data" / "ala15.json"
    path.write_text(json.dumps(out, separators=(",", ":")))
    counts = {T: round(float(np.mean([len(f["hb"]) for f in v])), 2) for T, v in out_frames.items()}
    print(f"wrote {path} ({path.stat().st_size / 1e6:.2f} MB); mean H-bonds per frame {counts}")


if __name__ == "__main__":
    main()
