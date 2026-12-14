"""
Stage 2b — landmark-driven deformation of the blank head (system python).

in:  head_in.npz (V, N: original head vertices/normals, Blender Z-up, face −Y)
     stage1b.npz (subject's face in model units)
out: head_def.npz (V deformed), deform_report.txt, relief.png (height field)

Placement and size of every feature come from the subject's landmarks and
silhouette. Feature DEPTHS (how far a nose or brow protrudes) cannot be
measured from frontal photos and use adult-male anthropometric averages.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

D = np.load("head_in.npz"); V = D["V"].copy(); Nn = D["N"]
S = np.load("stage1b.npz")
xs, zs = S["xs"], S["zs"]; DU = xs[1] - xs[0]
lm = {k[3:]: S[k] for k in S.files if k.startswith("lm_")}
Z_EYE = float(S["z_eye"]); z_chin_t = float(S["z_chin"]); z_crown_t = float(S["z_crown"])
brow_z = float(S["brow_z"]); nose_z = float(S["nose_z"]); hairline_z = float(S["z_hairline"])
rep = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s); rep.append(s)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ── Head axis and model chin.
mid = np.abs(V[:, 0]) < 0.08
band = (V[:, 2] > 12.5) & (V[:, 2] < 15.5)
yc = float((np.percentile(V[band, 1], 1) + np.percentile(V[band, 1], 99)) / 2)
z_mc = None
for z in np.arange(11.4, 12.6, 0.02):
    sel = mid & (np.abs(V[:, 2] - z) < 0.01)
    if sel.any() and V[sel, 1].min() < -1.7:
        z_mc = z; break
top = float(V[:, 2].max())
log(f"head axis y={yc:.3f}, model chin z={z_mc:.2f}, model crown z={top:.3f}")

# ── 1. Vertical proportions: chin (skin, beard is added later) and crown.
HAIR_TOP = 0.10
skin_chin = z_chin_t + 0.08
skin_crown = z_crown_t - HAIR_TOP
kz = np.clip((skin_crown - Z_EYE) / (top - Z_EYE), 0.88, 1.02)
z = V[:, 2]
zz = np.interp(z, [8.0, 10.9, z_mc, Z_EYE], [8.0, 10.9, skin_chin, Z_EYE])
zz = np.where(z > Z_EYE, Z_EYE + (z - Z_EYE) * kz, zz)
V[:, 2] = zz
log(f"chin {z_mc:.2f} → {skin_chin:.2f} (photo chin incl. beard {z_chin_t:.2f}); cranium scale {kz:.3f} (crown → {Z_EYE + (top - Z_EYE) * kz:.2f} + hair)")

# ── 2. Frontal silhouette: per-height width scale toward the subject's outline.
half_p = S["half"]
zb = np.arange(10.9, 16.2, 0.05)
hm = np.full(len(zb), np.nan)
for i, zv in enumerate(zb):
    s = np.abs(V[:, 2] - zv) < 0.025
    if s.sum() > 20: hm[i] = (V[s, 0].max() - V[s, 0].min()) / 2
hp = np.interp(zb, zs[::-1], np.nan_to_num(half_p[::-1], nan=-1))
hp[hp <= 0] = np.nan
# photo outline above the skin crown includes hair → compare against skin + hair at top
valid = (zb > skin_chin + 0.25) & (zb < z_crown_t - 0.25) & np.isfinite(hp) & np.isfinite(hm)
valid &= ~((zb > 13.1) & (zb < 14.4))          # ears blur both outlines: interpolate across
r = np.ones_like(zb)
r[valid] = np.clip(hp[valid] / hm[valid], 0.85, 1.15)
# hair adds ~HAIR_TOP·0.3 at the sides above the ears; don't fold that into the skull
r[zb > 14.3] = np.clip(r[zb > 14.3] - 0.03, 0.85, 1.15)
r = np.clip(r, 0.88, 1.12)
r_i = np.interp(zb, zb[valid], r[valid]) if valid.any() else np.ones_like(zb)
rs = ndi.gaussian_filter1d(r_i, 4)
w_on = smooth(skin_chin - 0.3, skin_chin + 0.1, zb)
rs = 1 + (rs - 1) * w_on
V[:, 0] *= np.interp(V[:, 2], zb, rs)
for zv in (11.8, 12.4, 13.0, 13.6, 14.0, 14.6, 15.2, 15.6):
    i = np.argmin(np.abs(zb - zv)); log(f"  z {zv:5.2f}: model half-width {hm[i]:.3f}, subject {hp[i]:.3f}, scale {rs[i]:.3f}")

# ── 3. Facial relief height field (model units toward the viewer).
X, Z = np.meshgrid(xs, zs)
H = np.zeros_like(X)
def g(cx, cz, sx, sz, amp):
    return amp * np.exp(-0.5 * (((X - cx) / sx) ** 2 + ((Z - cz) / sz) ** 2))
def tube(pts, sig, amp):
    pts = np.asarray(pts); d = np.full(X.shape, 1e9)
    for a, b in zip(pts[:-1], pts[1:]):
        ab = b - a; L2 = max(ab @ ab, 1e-9)
        t = np.clip(((X - a[0]) * ab[0] + (Z - a[1]) * ab[1]) / L2, 0, 1)
        d = np.minimum(d, np.hypot(X - a[0] - t * ab[0], Z - a[1] - t * ab[1]))
    return amp * np.exp(-0.5 * (d / sig) ** 2)
def fill(pts, blur):
    im = Image.new("L", X.shape[::-1], 0)
    ImageDraw.Draw(im).polygon([((p[0] - xs[0]) / DU, (zs[0] - p[1]) / DU) for p in pts], fill=255)
    return ndi.gaussian_filter(np.asarray(im, np.float32) / 255, blur / DU)

eyes = [lm["leftEye"], lm["rightEye"]]
ec = [e.mean(0) for e in eyes]
inner_x = min(abs(e[:, 0]).min() for e in eyes)
nose = lm["nose"]; crest = lm["noseCrest"]
alar = (nose[:, 0].max() - nose[:, 0].min()) / 2
base = nose[:, 1].min()
nasion = Z_EYE + 0.06
log(f"eyes at x=±{abs(ec[0][0]):.3f}, eye width {np.ptp(eyes[0][:, 0]):.3f}; nose alar half-width {alar:.3f}, base z {base:.2f}")

# nose: dorsum from nasion to tip, alae at the base, sharp drop to subnasale
tip_z = base + 0.13
t = np.clip((Z - tip_z) / (nasion - tip_z), 0, 1)               # 0 tip → 1 nasion
dorsum = 0.05 + 0.15 * (1 - t) ** 1.3                            # nasion 0.05 → tip 0.20
under = 0.20 * smooth(base - 0.07, tip_z + 0.02, Z) ** 0.6       # rounded underside
depth = np.where(Z >= tip_z, dorsum, under) + g(0, tip_z + 0.02, 0.13, 0.09, 0.05)
hw = np.where(Z >= tip_z, 0.22 + (0.15 - 0.22) * smooth(0, 0.5, t), 0.22 + (alar * 0.8 - 0.22) * smooth(tip_z, base, Z))
u = np.clip(X / hw, -1, 1)
H += np.where((Z > base - 0.1) & (Z < nasion + 0.1), depth * (1 - u * u) ** 1.6, 0) * smooth(nasion + 0.12, nasion - 0.02, Z)
for sgn in (-1, 1):
    H += g(sgn * alar * 0.78, base + 0.09, 0.09, 0.08, 0.12)
    H += g(sgn * (alar + 0.06), base + 0.18, 0.07, 0.15, -0.035)  # alar crease
# eyes: socket, closed/narrowed lids, brow ridge above
for e, c in zip(eyes, ec):
    ew = np.ptp(e[:, 0]) / 2
    H += g(c[0], c[1] + 0.03, ew * 1.05, ew * 0.62, -0.13)
    H += tube(e[np.argsort(e[:, 0])], 0.035, 0.035)
for b in (lm["leftBrow"], lm["rightBrow"]):
    bb = b[np.argsort(b[:, 0])]
    H += tube(bb, 0.10, 0.07)
H += g(0, brow_z - 0.02, 0.12, 0.10, 0.03)                       # glabella
# cheekbones (smiling raises them)
for c in ec:
    H += g(c[0] * 1.15, c[1] - 0.48, 0.32, 0.22, 0.06)
# mouth: lips forward, open smile recessed, corners and nasolabial folds in
outer, inner = lm["outerLips"], lm["innerLips"]
H += 0.05 * fill(outer, 0.04)
H -= 0.04 * fill(inner, 0.025)
lc = outer[np.argmin(outer[:, 0])]; rc = outer[np.argmax(outer[:, 0])]
for corner, sgn in ((lc, -1), (rc, 1)):
    H += g(corner[0], corner[1], 0.06, 0.06, -0.05)
    H += tube([[sgn * (alar + 0.05), base + 0.12], [corner[0] + sgn * 0.06, corner[1] - 0.02]], 0.05, -0.035)
lip_low = outer[:, 1].min()
H += g(0, (lip_low + skin_chin) / 2 + 0.02, 0.25, 0.06, -0.03)  # labiomental fold
H += g(0, skin_chin + 0.32, 0.30, 0.22, 0.06)                     # chin
# beard volume where the photo shows beard (≈3–4 mm)
H += 0.065 * ndi.gaussian_filter(S["beard"], 0.04 / DU)
H = ndi.gaussian_filter(H, 0.012 / DU)
Image.fromarray(np.clip(128 + H * 300, 0, 255).astype(np.uint8)).save("relief.png")

# per-vertex: sample height field, apply toward the viewer on front-facing skin
ci = (V[:, 0] - xs[0]) / DU; ri = (zs[0] - V[:, 2]) / DU
h = ndi.map_coordinates(H, [ri, ci], order=1, mode="constant")
front = smooth(0.15, 0.55, -Nn[:, 1]) * (V[:, 1] < yc)
V[:, 1] -= h * front

# ── 4. Hair: short on top, faded on the sides and back, along the normal.
theta = np.degrees(np.arctan2(V[:, 0], -(V[:, 1] - yc)))
at = np.abs(theta)
z_fade = np.where(at < 90, np.interp(at, [0, 22, 40, 60, 90], [hairline_z, hairline_z - 0.12, 14.75, 14.45, 14.15]),
                  np.interp(at, [90, 135, 180], [14.15, 13.5, 13.25]))
thick = HAIR_TOP * smooth(z_fade - 0.02, z_fade + 0.75, V[:, 2])
ears = (np.abs(V[:, 0]) > 1.25) & (V[:, 2] < 14.5) & (V[:, 2] > 13.0)
thick[ears] = 0
V += Nn * thick[:, None]
log(f"hair: top {HAIR_TOP:.2f} units (~{HAIR_TOP * 55:.0f} mm), fade line sides z={14.35}, back z={13.15}")

np.savez("head_def.npz", V=V.astype(np.float32), yc=yc)
open("deform_report.txt", "w").write("\n".join(rep) + "\n")
