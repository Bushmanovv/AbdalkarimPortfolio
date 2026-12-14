"""
Prepare a personal 3D scan for the hero ASCII avatar.

Runs inside Blender (no network, no extra packages):

    blender -b --python scripts/prepare-avatar.py -- \
        path/to/scan.(glb|gltf|obj|fbx|ply) public/models/abdalkarim.glb \
        [--tris 180000] [--tex 2048] [--yaw 0]

What it does to the scan:
  * drops cameras, lights and empty helpers the capture app left behind;
  * applies every transform and joins nothing — materials stay intact;
  * decimates to roughly --tris triangles in total (faces keep their share);
  * puts the feet on the ground and the body's vertical axis on the origin;
  * turns the body by --yaw degrees so it faces glTF +Z (the camera);
  * downsizes textures to at most --tex pixels on the long side;
  * exports a single uncompressed GLB with embedded textures, +Y up.

It never alters facial geometry beyond uniform decimation. Review the result in
Blender (or any glTF viewer) for likeness BEFORE wiring it into the site.
"""

import argparse
import math
import sys

import bpy
import mathutils

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
parser = argparse.ArgumentParser(prog="prepare-avatar")
parser.add_argument("src")
parser.add_argument("dst")
parser.add_argument("--tris", type=int, default=180_000)
parser.add_argument("--tex", type=int, default=2048)
parser.add_argument("--yaw", type=float, default=0.0, help="degrees, about the vertical axis")
args = parser.parse_args(argv)

bpy.ops.wm.read_factory_settings(use_empty=True)

ext = args.src.lower().rsplit(".", 1)[-1]
if ext in ("glb", "gltf"):
    bpy.ops.import_scene.gltf(filepath=args.src)
elif ext == "obj":
    bpy.ops.wm.obj_import(filepath=args.src)
elif ext == "fbx":
    bpy.ops.import_scene.fbx(filepath=args.src)
elif ext == "ply":
    bpy.ops.wm.ply_import(filepath=args.src)
else:
    sys.exit(f"Unsupported input: {args.src}")

scene = bpy.context.scene

# 1. Strip everything that is not geometry.
for obj in list(scene.objects):
    if obj.type in ("CAMERA", "LIGHT"):
        bpy.data.objects.remove(obj, do_unlink=True)

meshes = [o for o in scene.objects if o.type == "MESH"]
if not meshes:
    sys.exit("No mesh found in the input.")

# 2. Bake transforms into the vertices so the export has a clean hierarchy.
bpy.ops.object.select_all(action="DESELECT")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
for o in meshes:
    if o.parent:
        mat = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mat
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for obj in list(scene.objects):
    if obj.type == "EMPTY":
        bpy.data.objects.remove(obj, do_unlink=True)

# 3. Decimate proportionally.
for o in meshes:
    o.data.calc_loop_triangles()
total = sum(len(o.data.loop_triangles) for o in meshes)
ratio = min(1.0, args.tris / max(total, 1))
if ratio < 1.0:
    for o in meshes:
        mod = o.modifiers.new("decimate", "DECIMATE")
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)

# 4. Orient and ground. Blender is Z-up; glTF +Z (forward) is Blender -Y.
rot = mathutils.Matrix.Rotation(math.radians(args.yaw), 4, "Z")
for o in meshes:
    o.data.transform(rot)
pts = [v.co for o in meshes for v in o.data.vertices]
lo = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
shift = mathutils.Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
for o in meshes:
    o.data.transform(shift)
    o.data.update()

# 5. Textures: cap the long side, keep aspect.
for img in bpy.data.images:
    w, h = img.size[:]
    if max(w, h) > args.tex > 0:
        k = args.tex / max(w, h)
        img.scale(max(1, round(w * k)), max(1, round(h * k)))

# 6. Export.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=args.dst,
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_cameras=False,
    export_lights=False,
    export_animations=False,
    export_draco_mesh_compression_enable=False,
    export_image_format="AUTO",
)

for o in meshes:
    o.data.calc_loop_triangles()
print(
    "AVATAR_READY",
    f"tris={sum(len(o.data.loop_triangles) for o in meshes)}",
    f"height={hi.z - lo.z:.3f}",
    f"images={[(i.name, tuple(i.size)) for i in bpy.data.images]}",
)
