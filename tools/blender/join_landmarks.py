"""Blender (headless): blender -b -P join_landmarks.py
Merges each exported landmark (tools/blender/out/landmarks/lm_<i>.glb, many three.js meshes) into one mesh, keeping the
landmark's own origin (pavement edge), and writes lm_<i>_j.glb for the Unreal import."""
import bpy, glob, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out', 'landmarks')
for f in sorted(glob.glob(os.path.join(D, 'lm_*.glb'))):
    if f.endswith('_j.glb'): continue
    out = f[:-4] + '_j.glb'
    if os.path.exists(out): continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not ms: print('BR empty', f); continue
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = os.path.basename(f)[:-4]
    for x in [x for x in bpy.context.scene.objects if x != o]: bpy.data.objects.remove(x, do_unlink=True)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True)
    print('BR joined', os.path.basename(out), len(ms), 'meshes')
