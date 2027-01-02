# Pull every scene picture toward one shared colour tone, so the set reads as one series.
# Works in CIE Lab (D65): matches each picture's lightness mean/spread and its colour cast (a/b mean)
# part of the way to the average of all pictures. Usage:
#   python3 tone-unify.py OUT_DIR A-noted.png B-noted.png ...   -> OUT_DIR/A.webp (1500x1000), ...
import sys, os
import numpy as np
from PIL import Image
STRENGTH = 0.6
M = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]])
WHITE = np.array([0.95047, 1.0, 1.08883])
def to_lab(rgb):
    c = rgb / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    xyz = c @ M.T / WHITE
    f = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def to_rgb(lab):
    fy = (lab[..., 0] + 16) / 116; fx = fy + lab[..., 1] / 500; fz = fy - lab[..., 2] / 200
    f = np.stack([fx, fy, fz], -1)
    xyz = np.where(f ** 3 > 216 / 24389, f ** 3, (116 * f - 16) / (24389 / 27)) * WHITE
    c = xyz @ np.linalg.inv(M).T
    c = np.where(c <= 0.0031308, 12.92 * c, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
    return np.clip(c * 255 + 0.5, 0, 255).astype(np.uint8)
out_dir, *paths = sys.argv[1:]
labs = [to_lab(np.asarray(Image.open(p).convert("RGB")).astype(np.float64)) for p in paths]
stats = np.array([[a[..., 0].mean(), a[..., 0].std(), a[..., 1].mean(), a[..., 2].mean()] for a in labs])
tL, tS, ta, tb = stats.mean(axis=0)
for p, a, (L, S, am, bm) in zip(paths, labs, stats):
    b = a.copy()
    b[..., 0] = a[..., 0] + STRENGTH * (((a[..., 0] - L) * (tS / S) + tL) - a[..., 0])
    b[..., 1] = a[..., 1] + STRENGTH * (ta - am)
    b[..., 2] = a[..., 2] + STRENGTH * (tb - bm)
    name = os.path.basename(p).replace("-noted.png", "")
    Image.fromarray(to_rgb(b)).resize((1500, 1000), Image.LANCZOS).save(os.path.join(out_dir, name + ".webp"), "WEBP", quality=82, method=6)
    print(f"{name}: L {L:.1f}±{S:.1f} a {am:.1f} b {bm:.1f} -> L {tL:.1f}±{tS:.1f} a {ta:.1f} b {tb:.1f}")
