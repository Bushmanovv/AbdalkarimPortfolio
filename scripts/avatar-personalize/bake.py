"""
Stage 2d — head albedo texture in a cylindrical (θ, z) UV layout.

in:  head_bake.npz (deformed head V, N, yc), stage1b.npz
out: head_albedo.png (sRGB, T×T), bake_weight.png (photo coverage)

Per texel: find the outermost head surface at (θ, z), project it frontally
into the aligned photo, weight by how squarely it faces the camera, and fall
back to a base layer (skin / faded hair / beard colours measured from the
same photo) where the photo cannot see.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

T = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
ZMIN, ZMAX = 10.3, 16.4
D = np.load("head_bake.npz"); V, N, yc = D["V"], D["N"], float(D["yc"])
S = np.load("stage1b.npz")
xs, zs = S["xs"], S["zs"]; DU = xs[1] - xs[0]
alb, msk = S["albedo"], S["mask"]
z_chin, hairline_z = float(S["z_chin"]), float(S["z_hairline"])
nose_z = float(S["nose_z"])
skin, hair_c, beard_c = S["skin_rgb"], S["hair_rgb"], S["beard_rgb"]

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

th = np.arctan2(V[:, 0], -(V[:, 1] - yc)); r = np.hypot(V[:, 0], V[:, 1] - yc)
C = 512
bi = np.clip(((th + np.pi) / (2 * np.pi) * C).astype(int), 0, C - 1)
bj = np.clip(((ZMAX - V[:, 2]) / (ZMAX - ZMIN) * C).astype(int), 0, C - 1)
R = np.full((C, C), -1.0); NY = np.zeros((C, C))
order = np.argsort(r)                      # later (larger r) wins → outermost
R[bj[order], bi[order]] = r[order]; NY[bj[order], bi[order]] = N[order, 1]
holes = R < 0
idx = ndi.distance_transform_edt(holes, return_distances=False, return_indices=True)
R = R[tuple(idx)]; NY = NY[tuple(idx)]
R = ndi.gaussian_filter(R, 0.7); NY = ndi.gaussian_filter(NY, 10.0)   # broad head orientation, not feature slopes
R = ndi.zoom(R, T / C, order=1); NY = ndi.zoom(NY, T / C, order=1)

u = (np.arange(T) + 0.5) / T; v = (np.arange(T) + 0.5) / T
TH = (u * 2 * np.pi - np.pi)[None, :] * np.ones((T, 1))
ZZ = (ZMAX - v * (ZMAX - ZMIN))[:, None] * np.ones((1, T))
X = R * np.sin(TH)
ci = (X - xs[0]) / DU; ri = (zs[0] - ZZ) / DU
photo = np.stack([ndi.map_coordinates(alb[..., k], [ri, ci], order=1) for k in range(3)], -1)
pm = ndi.map_coordinates(ndi.gaussian_filter(msk, 0.03 / DU), [ri, ci], order=1)
# ── base layer
at = np.degrees(np.abs(TH))
z_fade = np.where(at < 90, np.interp(at, [0, 22, 40, 60, 90], [hairline_z, hairline_z - 0.12, 14.75, 14.45, 14.15]),
                  np.interp(at, [90, 135, 180], [14.15, 13.5, 13.25]))
brow_z = float(S["brow_z"])
# above the brows the selfie's side hair is a silhouette edge, not a hairline: keep the central forehead only
upper = smooth(brow_z + 0.15, brow_z + 0.45, ZZ) * smooth(18, 34, at)
w = smooth(0.20, 0.60, -NY) * smooth(z_fade + 0.12, z_fade - 0.04, ZZ) * (1 - upper) * smooth(0.85, 1.0, pm) * smooth(z_chin - 0.30, z_chin - 0.05, ZZ) * (np.abs(TH) < np.pi / 2)

hair_w = smooth(z_fade - 0.05, z_fade + 0.55, ZZ)            # fade: skin → stubble → hair
hair_w = 0.68 * smooth(z_fade - 0.08, z_fade + 0.12, ZZ) + 0.32 * hair_w
# beard on the jaw sides and under the chin, rising to the sideburns at the ears
jaw_top = np.interp(at, [0, 60, 85, 100], [nose_z - 0.35, nose_z - 0.25, 14.3, 14.3])
beard_w = smooth(jaw_top + 0.15, jaw_top - 0.15, ZZ) * smooth(102, 88, at) * smooth(z_chin - 0.55, z_chin - 0.2, ZZ)
beard_w = ndi.gaussian_filter(beard_w.astype(np.float32), 12)
base = skin[None, None, :] * np.ones((T, T, 1))
base = base * (1 - beard_w[..., None]) + beard_c * beard_w[..., None]
base = base * (1 - hair_w[..., None]) + hair_c * hair_w[..., None]

out = photo * w[..., None] + base * (1 - w[..., None])
srgb = np.where(out <= 0.0031308, out * 12.92, 1.055 * np.clip(out, 0, None) ** (1 / 2.4) - 0.055)
Image.fromarray((srgb * 255).clip(0, 255).astype(np.uint8)).save("head_albedo.png")
Image.fromarray((w * 255).astype(np.uint8)).save("bake_weight.png")
print("BAKED", T, "photo-covered texels %.1f%%" % (100 * (w > 0.5).mean()))
