import bpy, sys, math, mathutils
argv = sys.argv[sys.argv.index('--')+1:]
src, prefix = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc=bpy.context.scene
sc.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x=520; sc.render.resolution_y=640
sc.render.film_transparent=False
w=bpy.data.worlds.new('w'); sc.world=w
bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(0.05,0.05,0.05,1); bg.inputs[1].default_value=1.0
meshes=[o for o in sc.objects if o.type=='MESH']
pts=[o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
top=max(p.z for p in pts)
pivot=bpy.data.objects.new('pivot',None); sc.collection.objects.link(pivot)
for o in sc.objects:
    if o.type=='MESH' and o.parent is None: o.parent=pivot
cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'
for name,e,r in (('key',(math.radians(55),0,math.radians(-30)),3.0),('fill',(math.radians(70),0,math.radians(40)),1.0)):
    l=bpy.data.objects.new(name,bpy.data.lights.new(name,'SUN')); l.data.energy=r; l.rotation_euler=e; sc.collection.objects.link(l)
# head close-up
headz=top-0.33*(top/32)*6.5  # approx head centre
mode=argv[2] if len(argv)>2 else 'head'
for ang in (0,45,90,180,270):
    pivot.rotation_euler=(0,0,math.radians(ang))
    if mode=='head':
        cam.data.ortho_scale=top*0.2; cam.location=(0,-40,top-top*0.085); cam.rotation_euler=(math.pi/2,0,0)
    else:
        cam.data.ortho_scale=top*1.08; cam.location=(0,-60,top/2); cam.rotation_euler=(math.pi/2,0,0)
    sc.render.filepath=f"{prefix}_{mode}_{ang:03d}.png"; bpy.ops.render.render(write_still=True)
