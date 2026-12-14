"""
Blender driver: faceless test body + subject's photos → personalised GLB.

blender -b --python personalize.py -- <faceless.glb> <out.glb> [--head-tris N --body-tris N --tex N]
Runs deform.py and bake.py with the system python (scipy) as subprocesses.
"""
import argparse, math, os, shutil, subprocess, sys
import bpy, bmesh, mathutils
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1:]
ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--head-tris", type=int, default=90_000)
ap.add_argument("--body-tris", type=int, default=110_000)
ap.add_argument("--tex", type=int, default=2048)
ap.add_argument("--blend", default="")
a = ap.parse_args(argv)
WORK = os.path.dirname(os.path.abspath(__file__))
os.chdir(WORK)
PY = os.environ.get("AVATAR_PYTHON") or shutil.which("python3") or "python3"
ZMIN, ZMAX = 10.3, 16.4

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a.src)
sc = bpy.context.scene

# ── Clean: bake transforms, drop empties and the hidden anatomical skull.
meshes = [o for o in sc.objects if o.type == "MESH"]
for o in meshes:
    if o.parent:
        m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m
bpy.ops.object.select_all(action="DESELECT")
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(sc.objects):
    if o.type == "EMPTY": bpy.data.objects.remove(o, do_unlink=True)
for n in ("Object_29", "Object_30", "Object_31"):
    bpy.data.objects.remove(bpy.data.objects[n], do_unlink=True)

# ── Join the four chunks of the head skin and weld them.
parts = [bpy.data.objects[n] for n in ("Object_24", "Object_25", "Object_26", "Object_27")]
bpy.ops.object.select_all(action="DESELECT")
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
head = bpy.context.view_layer.objects.active; head.name = "Head"
bm = bmesh.new(); bm.from_mesh(head.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bm.to_mesh(head.data); bm.free()
me = head.data
me.update()

def get_vn(me):
    n = len(me.vertices)
    V = np.empty(n * 3, np.float32); me.vertices.foreach_get("co", V)
    N = np.empty(n * 3, np.float32); me.vertices.foreach_get("normal", N)
    return V.reshape(-1, 3), N.reshape(-1, 3)

V, N = get_vn(me)
np.savez("head_in.npz", V=V, N=N)
print("HEAD verts", len(V))
subprocess.run([PY, "-I", "deform.py"], check=True)
Vd = np.load("head_def.npz")["V"]; yc = float(np.load("head_def.npz")["yc"])
me.vertices.foreach_set("co", Vd.ravel()); me.update()
V, N = get_vn(me)
np.savez("head_bake.npz", V=V, N=N, yc=yc)
subprocess.run([PY, "-I", "bake.py", str(a.tex)], check=True)

# ── UVs: cylindrical (θ about the head axis, z up); fix the back seam.
uv = me.uv_layers.new(name="UVMap")
loops_v = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", loops_v)
P = V[loops_v]
U = (np.arctan2(P[:, 0], -(P[:, 1] - yc)) + np.pi) / (2 * np.pi)
W = (P[:, 2] - ZMIN) / (ZMAX - ZMIN)
starts = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_start", starts)
counts = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get("loop_total", counts)
poly_of_loop = np.repeat(np.arange(len(starts)), counts)
umax = np.maximum.reduceat(U, starts); umin = np.minimum.reduceat(U, starts)
wrap = (umax - umin > 0.5)[poly_of_loop] & (U < 0.5)
U = U + wrap
uv.data.foreach_set("uv", np.stack([U, W], 1).ravel().astype(np.float32))
for attr in list(me.color_attributes): me.color_attributes.remove(attr)

img = bpy.data.images.load(os.path.join(WORK, "head_albedo.png")); img.pack()
mat = bpy.data.materials.new("HeadSkin")
nt = mat.node_tree
bsdf = nt.nodes["Principled BSDF"]
tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img
nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.72
bsdf.inputs["Metallic"].default_value = 0.0
me.materials.clear(); me.materials.append(mat)

# ── Decimate: the head keeps a larger share than the clothes.
def tris(o):
    o.data.calc_loop_triangles(); return len(o.data.loop_triangles)
def decimate(o, ratio):
    if ratio >= 1: return
    m = o.modifiers.new("dec", "DECIMATE"); m.ratio = ratio
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)
decimate(head, a.head_tris / tris(head))
body = [o for o in sc.objects if o.type == "MESH" and o is not head]
by_mat = {}
for o in body: by_mat.setdefault(o.data.materials[0].name if o.data.materials else "", []).append(o)
for objs in by_mat.values():
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    bm = bmesh.new(); bm.from_mesh(j.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(j.data); bm.free()
body = [o for o in sc.objects if o.type == "MESH" and o is not head]
bt = sum(tris(o) for o in body)
for o in body: decimate(o, a.body_tris / bt)

# ── Orient and ground like scripts/prepare-avatar.py.
meshes = [o for o in sc.objects if o.type == "MESH"]
pts = np.vstack([get_vn(o.data)[0] for o in meshes])
lo, hi = pts.min(0), pts.max(0)
shift = mathutils.Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))
for o in meshes: o.data.transform(shift); o.data.update()
if a.blend: bpy.ops.wm.save_as_mainfile(filepath=a.blend)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=a.dst, export_format="GLB", export_yup=True, export_apply=True,
    export_cameras=False, export_lights=False, export_animations=False,
    export_draco_mesh_compression_enable=False, export_image_format="JPEG",
    export_image_quality=90,
)
print("PERSONALIZED_READY", f"head_tris={tris(head)}", f"body_tris={sum(tris(o) for o in body)}",
      f"height={hi[2] - lo[2]:.3f}", f"shift={tuple(round(float(s), 3) for s in shift.translation)}")
