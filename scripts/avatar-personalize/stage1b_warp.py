"""
Stage 1b — perspective correction by landmark warping.

The sharpest photo (19_23) was shot from below, which shifts features
vertically. Target face shape = mean of the two eye-level frontal photos
(19_39, 19_32), all in model units. The 19_23 albedo and masks are warped
onto that shape with a thin-plate spline through the 76 landmarks (+ crown
and frame anchors). Writes stage1b.npz used by the Blender stage.
"""
import numpy as np, runpy, sys, io, contextlib
REFS = sys.argv[1] if len(sys.argv) > 1 else "../refs"
from PIL import Image
from scipy.interpolate import RBFInterpolator
from scipy import ndimage as ndi

def run(key):
    sys.argv = ["x", REFS, key]
    with contextlib.redirect_stdout(io.StringIO()):
        runpy.run_path("stage1_photo.py")
    return dict(np.load("stage1.npz"))

d39, d32, d23 = run("19_39"), run("19_32"), run("19_23")
keys = ["contour", "leftEye", "rightEye", "leftBrow", "rightBrow", "nose", "noseCrest", "medianLine", "outerLips", "innerLips"]
src = np.vstack([d23["lm_" + k] for k in keys])
tgt = np.vstack([(d39["lm_" + k] + d32["lm_" + k]) / 2 for k in keys])
crown_t = (float(d39["z_crown"]) + float(d32["z_crown"])) / 2
# Anchors: crown, plus points well outside the head that stay put.
hl_t = (float(d39["z_hairline"]) + float(d32["z_hairline"])) / 2
hl_s = float(d23["z_hairline"])
extra_t = [[0, crown_t], [-1.4, crown_t - 0.6], [1.4, crown_t - 0.6], [0, hl_t], [-0.6, hl_t - 0.05], [0.6, hl_t - 0.05]]
extra_s = [[0, float(d23["z_crown"])], [-1.4, float(d23["z_crown"]) - 0.6 * (float(d23["z_crown"]) - 13.95) / (crown_t - 13.95)], [1.4, float(d23["z_crown"]) - 0.6 * (float(d23["z_crown"]) - 13.95) / (crown_t - 13.95)], [0, hl_s], [-0.6, hl_s - 0.05], [0.6, hl_s - 0.05]]
frame = [[x, z] for x in (-2.2, 0, 2.2) for z in (10.4, 17.0)]
T = np.vstack([tgt, extra_t, frame]); S = np.vstack([src, extra_s, frame])
f = RBFInterpolator(T, S - T, kernel="thin_plate_spline", smoothing=0.002)

xs, zs = d23["xs"], d23["zs"]
X, Z = np.meshgrid(xs, zs)
D = f(np.stack([X.ravel(), Z.ravel()], 1)).reshape(X.shape + (2,))
sx, sz = X + D[..., 0], Z + D[..., 1]
DU = xs[1] - xs[0]
ci = (sx - xs[0]) / DU; ri = (zs[0] - sz) / DU
def warp(a):
    if a.ndim == 2: return ndi.map_coordinates(a, [ri, ci], order=1, mode="constant")
    return np.stack([warp(a[..., k]) for k in range(a.shape[-1])], -1)

out = {k: v for k, v in d23.items()}
for k in ["albedo", "mask", "hair", "beard"]: out[k] = warp(d23[k]).astype(np.float32)
for k in keys + ["leftPupil", "rightPupil", "all"]:
    out["lm_" + k] = (d39["lm_" + k] + d32["lm_" + k]) / 2
out["half"] = np.nanmean(np.stack([d39["half"], d32["half"]]), 0)
for k in ["z_crown", "z_chin", "brow_z", "nose_z", "z_hairline"]:
    out[k] = (float(d39[k]) + float(d32[k])) / 2
print({k: round(float(out[k]), 3) for k in ["z_crown", "z_chin", "brow_z", "nose_z", "z_hairline"]})
res = np.abs(f(T[:len(tgt)]) - (S - T)[:len(tgt)]).max()
print("TPS max landmark residual (units)", round(float(res), 4))
np.savez_compressed("stage1b.npz", **out)
lin = out["albedo"]; srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.clip(lin, 0, None) ** (1 / 2.4) - 0.055)
im = (srgb * 255 * out["mask"][..., None]).clip(0, 255).astype(np.uint8)
Image.fromarray(im).save("stage1b_albedo.png")
# overlay target landmarks for a visual check
from PIL import ImageDraw
im2 = Image.fromarray(im); dr = ImageDraw.Draw(im2)
for p in tgt:
    c = (p[0] - xs[0]) / DU; r = (zs[0] - p[1]) / DU
    dr.ellipse([c - 2, r - 2, c + 2, r + 2], fill=(0, 255, 120))
im2.crop((0, int((17 - 16.4) / DU), im2.width, int((17 - 11.0) / DU))).save("stage1b_check.png")
