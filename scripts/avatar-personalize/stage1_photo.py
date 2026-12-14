"""
Stage 1 — photo → model-frame data (system python: numpy, scipy, PIL).

Puts the primary frontal photo into the model's frontal coordinate frame
(x right, z up, model units) using the subject's own landmarks:
  * roll removed using the eye line;
  * scale anchored on inter-pupil distance = IPD_UNITS (population mean
    63 mm at 1 unit ≈ 55 mm), so every other proportion is the subject's;
  * eye line placed at the model's eye height Z_EYE.

Writes stage1.npz: aligned albedo (lighting-corrected), masks, landmarks in
model units, the silhouette half-width profile, crown and chin heights.
"""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

REFS = sys.argv[1]
PRIMARY = sys.argv[2] if len(sys.argv) > 2 else "19_23"
IPD_UNITS = 1.15
Z_EYE = 13.95
DU = 0.008                      # model units per aligned pixel
X0, X1, Z0, Z1 = -2.2, 2.2, 10.4, 17.0

lms = {}
for line in open("lm.jsonl"):
    d = json.loads(line)
    key = d["file"].split("10_")[-1][:5]
    lms[key] = d["faces"][0]["points"]

def photo(key):
    return np.asarray(Image.open(f"{REFS}/ChatGPT_Image_Dec_14__2026__10_{key}_AM.jpg").convert("RGB"), np.float32) / 255

def frame_for(key):
    P = {k: np.array(v) for k, v in lms[key].items()}
    le, re = P["leftEye"].mean(0), P["rightEye"].mean(0)
    a, b = (le, re) if le[0] < re[0] else (re, le)      # a = image-left eye
    e = (a + b) / 2
    roll = np.arctan2(b[1] - a[1], b[0] - a[0])
    s = np.linalg.norm(b - a) / IPD_UNITS               # px per unit
    return P, e, roll, s

def to_model(pts, e, roll, s):
    c, sn = np.cos(-roll), np.sin(-roll)
    d = pts - e
    x = (c * d[:, 0] - sn * d[:, 1]) / s
    y = (sn * d[:, 0] + c * d[:, 1]) / s
    return np.stack([x, Z_EYE - y], 1)

def sample_aligned(img, e, roll, s):
    """Resample img into the aligned model frame grid (bilinear)."""
    W = int(round((X1 - X0) / DU)); H = int(round((Z1 - Z0) / DU))
    xs = X0 + (np.arange(W) + 0.5) * DU
    zs = Z1 - (np.arange(H) + 0.5) * DU
    X, Z = np.meshgrid(xs, zs)
    u, v = X * s, (Z_EYE - Z) * s                       # de-rolled px offsets
    c, sn = np.cos(roll), np.sin(roll)
    px = e[0] + c * u - sn * v
    py = e[1] + sn * u + c * v
    chans = img if img.ndim == 3 else img[..., None]
    out = np.stack([ndi.map_coordinates(chans[..., k], [py, px], order=1, mode="constant", cval=0)
                    for k in range(chans.shape[-1])], -1)
    inside = (px >= 0) & (px <= img.shape[1] - 1) & (py >= 0) & (py <= img.shape[0] - 1)
    return out if img.ndim == 3 else out[..., 0], inside

def srgb_to_lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lin_to_srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)

P, e, roll, s = frame_for(PRIMARY)
img = photo(PRIMARY)
mask = np.asarray(Image.open(f"mask_{PRIMARY.split('_')[1]}.png").convert("L"), np.float32) / 255
A, inside = sample_aligned(img, e, roll, s)
M, _ = sample_aligned(mask, e, roll, s)
M = M * inside
L = {k: to_model(v, e, roll, s) for k, v in P.items()}
print(f"primary {PRIMARY}: roll {np.degrees(roll):.1f} deg, {s:.1f} px/unit, photo res {1/s:.4f} units/px")

H, W = M.shape
zs = Z1 - (np.arange(H) + 0.5) * DU
xs = X0 + (np.arange(W) + 0.5) * DU

# ── Silhouette half-width per row (symmetric mean of both sides).
half = np.full(H, np.nan)
for i in range(H):
    on = np.where(M[i] > 0.5)[0]
    if len(on) < 4: continue
    # contiguous run through the face centre column
    c0 = np.argmin(np.abs(xs))
    if M[i, c0] <= 0.5: continue
    lab, _ = ndi.label(M[i] > 0.5)
    run = np.where(lab == lab[c0])[0]
    half[i] = (xs[run[-1]] - xs[run[0]]) / 2
crown_rows = np.where(M[:, np.argmin(np.abs(xs))] > 0.5)[0]
z_crown = zs[crown_rows.min()] if len(crown_rows) else np.nan
chin = L["contour"][np.argmin(L["contour"][:, 1])]
z_chin = chin[1]
print(f"crown z {z_crown:.2f} (hair top), chin z {z_chin:.2f}, eye z {Z_EYE}")

# ── Lighting correction → approximate albedo.
lin = srgb_to_lin(A)
lum = lin @ np.array([0.2126, 0.7152, 0.0722])
w = (M > 0.5).astype(np.float32)
# skin reference: cheeks under the eyes
cheek = (np.abs(np.abs(xs)[None, :] - 0.75) < 0.2) & (np.abs(zs[:, None] - (Z_EYE - 0.75)) < 0.2) & (w > 0)
# shading is estimated from skin-toned pixels only, so dark hair/beard keep their albedo
lum_skin = np.median(lum[cheek])
ws = w * (lum > 0.45 * lum_skin) * (lum < 2.5 * lum_skin)
sig = 0.45 / DU                                          # ~2.5 cm shading scale
num = ndi.gaussian_filter(lum * ws, sig); den = ndi.gaussian_filter(ws, sig) + 1e-6
shade = np.where(den > 0.05, num / np.maximum(den, 1e-6), lum_skin)
ref = np.median(shade[cheek])
gain = np.clip((ref / np.maximum(shade, 1e-4)) ** 0.75, 0.55, 1.9)
alb = np.clip(lin * gain[..., None], 0, 1)
# white balance on the cheeks (removes car-interior colour cast)
skin_rgb = np.median(alb[cheek], axis=0)
target = np.array([0.42, 0.29, 0.22])                    # neutral light-olive skin, linear
target *= skin_rgb.mean() / target.mean()
alb = np.clip(alb * (target / skin_rgb), 0, 1)
print("skin rgb (linear)", np.round(skin_rgb, 3), "→", np.round(target, 3))

# ── Hair / beard masks from darkness relative to skin.
alum = alb @ np.array([0.2126, 0.7152, 0.0722])
skin_l = np.median(alum[cheek])
dark = ndi.gaussian_filter(((alum < skin_l * 0.55) & (w > 0)).astype(np.float32), 0.06 / DU)
nose_z = L["nose"][:, 1].min()
brow_z = np.concatenate([L["leftBrow"], L["rightBrow"]])[:, 1].mean()
Zg = zs[:, None] * np.ones_like(xs)[None, :]
beard = dark * (Zg < nose_z + 0.05) * (Zg > z_chin - 0.6)
hair = dark * (Zg > brow_z + 0.25)
# hairline at the forehead centre: lowest hair row above the brows near x=0
col = np.abs(xs) < 0.3
hl_rows = [i for i in range(H) if zs[i] > brow_z + 0.25 and hair[i, col].mean() > 0.5]
z_hairline = zs[max(hl_rows)] if hl_rows else brow_z + 1.2
print(f"brow z {brow_z:.2f}, nose base z {nose_z:.2f}, hairline z {z_hairline:.2f}")

def dark_rgb(sel, q=30):
    px = alb[sel]; l = px @ np.array([0.2126, 0.7152, 0.0722])
    return px[l <= np.percentile(l, q)].mean(0)
hair_rgb = dark_rgb(hair > 0.7) if (hair > 0.7).any() else np.array([0.03, 0.025, 0.02])
chin_zone = (Zg < z_chin + 0.45) & (Zg > z_chin + 0.05) & (np.abs(xs)[None, :] < 0.35)
beard_rgb = dark_rgb((beard > 0.6) & chin_zone, 50) if ((beard > 0.6) & chin_zone).any() else hair_rgb
print("hair rgb", np.round(hair_rgb, 3), "beard rgb", np.round(beard_rgb, 3))

np.savez_compressed(
    "stage1.npz", albedo=alb.astype(np.float32), mask=M.astype(np.float32), hair=hair, beard=beard,
    xs=xs, zs=zs, half=half, z_crown=z_crown, z_chin=z_chin, z_eye=Z_EYE, brow_z=brow_z,
    nose_z=nose_z, z_hairline=z_hairline, skin_rgb=target, hair_rgb=hair_rgb, beard_rgb=beard_rgb,
    **{"lm_" + k: v for k, v in L.items()},
)
Image.fromarray((lin_to_srgb(alb) * 255 * M[..., None]).clip(0, 255).astype(np.uint8)).save("stage1_albedo.png")
Image.fromarray((A * 255 * M[..., None]).clip(0, 255).astype(np.uint8)).save("stage1_aligned.png")
