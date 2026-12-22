"""Render one picture of the Blender-made vehicles, people and Namma Metro train for Bangalore Rush.
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/showcase.py
Writes tools/blender/out/showcase.png."""
import bpy, math, os
from mathutils import Vector
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def imp(name, loc, rz=0.0, colors=None):
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, name + '.glb'))
    objs = bpy.context.selected_objects
    roots = [o for o in objs if o.parent is None]
    for r in roots: r.location = Vector(loc) + r.location; r.rotation_euler = (r.rotation_euler[0], r.rotation_euler[1], r.rotation_euler[2] + rz)
    if colors:
        for o in objs:
            if o.type != 'MESH': continue
            for i, m in enumerate(o.data.materials):
                if m and m.name.split('.')[0] in colors:
                    c = m.copy(); b = c.node_tree.nodes.get('Principled BSDF')
                    h = colors[m.name.split('.')[0]].lstrip('#'); rgb = [int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)]
                    b.inputs['Base Color'].default_value = (*[x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in rgb], 1); o.data.materials[i] = c

# fronts face +Y, toward the camera; the metro line runs back into the distance on the left
face = math.radians(12)
imp('person_shirt', (-4.6, 3.0, 0), face, {'Cloth1': '#3c6e9e'})
imp('person_saree', (-3.6, 3.2, 0), face, {'Cloth1': '#c0392b', 'Cloth2': '#f1c40f'})
imp('person_kurta', (-2.6, 3.0, 0), face)
imp('veh_scooter', (-1.2, 3.0, 0), face, {'Paint': '#a3262a'})
imp('veh_moto', (0.4, 3.0, 0), face, {'Paint': '#1d1d1f'})
imp('auto_rickshaw', (2.4, 3.0, 0), face)
imp('car_hatch', (-4.0, -2.2, 0), face, {'Paint': '#b3392f'})
imp('veh_sedan', (0.2, -2.2, 0), face, {'Paint': '#f2f0e8'})
imp('veh_minitruck', (4.4, -2.0, 0), face, {'Paint': '#e8c84a', 'Paint2': '#1f5fa8'})
imp('veh_bus', (-5.5, -10.5, 0), face, {'Paint': '#2d8a5b', 'Paint2': '#e9edf0'})
imp('veh_lorry', (3.4, -10.5, 0), face, {'Paint': '#2d6fbf', 'Paint2': '#e8742a'})
for y in (-6, -34, -62):
    imp('metro_pier', (-15, y, 0), 0.0)
bpy.ops.mesh.primitive_cube_add(location=(-15, -34, 11.6)); d = bpy.context.active_object; d.scale = (2.1, 40, 0.55)
m = bpy.data.materials.new('Deck'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.5, 0.48, 0.44, 1); d.data.materials.append(m)
imp('metro_cab', (-15, -12, 12.2), 0.0); imp('metro_coach', (-15, -33, 12.2), 0.0); imp('metro_cab', (-15, -54, 12.2), math.pi)

bpy.ops.mesh.primitive_plane_add(size=200); g = bpy.context.active_object
gm = bpy.data.materials.new('Road'); gm.use_nodes = True; b = gm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.09, 0.09, 0.1, 1); b.inputs['Roughness'].default_value = 0.8; g.data.materials.append(gm)
cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (3.0, 17.0, 6.0); cam.data.lens = 26
cam.rotation_euler = (Vector((-3.0, -8.0, 3.2)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 4.2; sun.data.color = (1, 0.9, 0.76); sun.data.angle = math.radians(3)
sun.rotation_euler = (math.radians(55), 0, math.radians(150))
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.52, 0.68, 0.9, 1); bg.inputs[1].default_value = 0.9
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = True
sc.render.resolution_x = 1600; sc.render.resolution_y = 900; sc.view_settings.view_transform = 'AgX'
sc.render.filepath = os.path.join(OUT, 'showcase.png'); bpy.ops.render.render(write_still=True)
print('SHOWCASE', sc.render.filepath)
