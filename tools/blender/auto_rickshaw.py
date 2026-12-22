"""Bangalore Rush 3D: a realistic auto rickshaw, modelled in Blender and exported to glTF for the game.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/blender/auto_rickshaw.py -- [--render]

Real proportions of a Bangalore three-wheeler (about 2.6 m long, 1.3 m wide, 1.7 m tall), front along +Y (the glTF
exporter turns that into -Z, the game's forward). Material names matter to the game: Body and Canopy are recoloured
per vehicle; HeadLamp and TailLamp are swapped for the game's lamps, which light up at dusk.
Writes tools/blender/out/auto_rickshaw.glb (and auto_rickshaw.png with --render)."""
import bpy, bmesh, math, os, sys
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene

# ---------------- materials ----------------
def mat(name, color, rough=0.5, metal=0.0, coat=0.0, alpha=1.0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if coat and 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.05
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 2.0
    return m
def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
M = {
    'Body': mat('Body', srgb('#f2b705'), 0.28, 0.0, 1.0),
    'Canopy': mat('Canopy', srgb('#1e7b4f'), 0.8),
    'Trim': mat('Trim', srgb('#1a1b1d'), 0.55),
    'Chrome': mat('Chrome', srgb('#d6dadf'), 0.12, 1.0),
    'Rubber': mat('Rubber', srgb('#141414'), 0.92),
    'Rim': mat('Rim', srgb('#9aa0a6'), 0.35, 0.9),
    'Seat': mat('Seat', srgb('#3a2620'), 0.55),
    'Glass': mat('Glass', srgb('#1d2a33'), 0.05, 0.0, 0.0, 0.35),
    'HeadLamp': mat('HeadLamp', srgb('#fff6dc'), 0.1, 0.0, 0.0, 1.0, srgb('#fff1cc')),
    'TailLamp': mat('TailLamp', srgb('#b0140c'), 0.2, 0.0, 0.0, 1.0, srgb('#ff2a14')),
    'Indicator': mat('Indicator', srgb('#f08a18'), 0.2),
    'Plate': mat('Plate', srgb('#f6d63a'), 0.4),
    'PlateText': mat('PlateText', srgb('#111111'), 0.5),
    'Floor': mat('Floor', srgb('#2b2b2d'), 0.85),
    'Meter': mat('Meter', srgb('#20262a'), 0.4),
}

def link(o):
    scn.collection.objects.link(o); return o
def mesh_obj(name, bm, material, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me)); o.data.materials.append(material)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o
def mods(o, bevel=0.0, segs=3, subsurf=0, solid=0.0):
    if solid: md = o.modifiers.new('S', 'SOLIDIFY'); md.thickness = solid
    if bevel: md = o.modifiers.new('B', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'
    if subsurf: md = o.modifiers.new('Sub', 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf
    return o
def box(name, size, loc, material, bevel=0.0, subsurf=0, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    o = mesh_obj(name, bm, material, smooth=bool(subsurf)); o.location = loc; o.rotation_euler = rot
    return mods(o, bevel, 3, subsurf)
def cyl(name, r, depth, loc, material, axis='X', verts=32, r2=None, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    o = mesh_obj(name, bm, material); o.location = loc
    if axis == 'X': o.rotation_euler = (0, math.pi / 2, 0)
    elif axis == 'Y': o.rotation_euler = (math.pi / 2, 0, 0)
    return mods(o, bevel, 2)
def tube(name, pts, r, material):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = link(bpy.data.objects.new(name, cu)); o.data.materials.append(material); return o
def loft(name, sections, material, bevel=0.02, subsurf=2):
    """A closed body from cross-sections: each section is (y, [(x, z), ...]) with the same point count, counter-clockwise."""
    bm = bmesh.new(); rings = []
    for y, pts in sections:
        rings.append([bm.verts.new((x, y, z)) for x, z in pts])
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm, material)
    return mods(o, bevel, 2, subsurf)

W = 1.30; HW = W / 2
# ---------------- body ----------------
# passenger tub: wide, rounded at the back, open above the seat
def tub_sec(y, w, top=0.98, bot=0.36, flare=0.03):
    hw = w / 2
    return (y, [(-hw + 0.04, bot), (hw - 0.04, bot), (hw + flare, bot + 0.18), (hw, top - 0.06), (hw - 0.06, top), (-hw + 0.06, top), (-hw, top - 0.06), (-hw - flare, bot + 0.18)])
# the tub is an open U-shaped shell (seat inside), closed at the back, painted, with a rubber rim on top
def utub(y, w, top=0.98, bot=0.36):
    hw = w / 2
    return (y, [(-hw, top), (-hw - 0.03, bot + 0.2), (-hw + 0.05, bot), (hw - 0.05, bot), (hw + 0.03, bot + 0.2), (hw, top)])
bm = bmesh.new(); secs = [utub(-1.26, W - 0.14, 0.94), utub(-1.2, W - 0.02), utub(-0.7, W), utub(-0.1, W - 0.02), utub(0.02, W - 0.12, 0.9)]
rings = [[bm.verts.new((x, y, z)) for x, z in pts] for y, pts in secs]
for a, b in zip(rings, rings[1:]):
    for i in range(len(a) - 1): bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
bm.faces.new(rings[0]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
tubo = mesh_obj('Tub', bm, M['Body']); mods(tubo, 0, 0, 2, 0.03)
for x in (-1, 1): tube('TubRim' + str(x), [(x * (W / 2 - 0.0), -1.2, 0.985), (x * (W / 2), -0.1, 0.985), (x * (W / 2 - 0.06), 0.02, 0.92)], 0.02, M['Trim'])
tube('TubRimBack', [(-(W / 2 - 0.07), -1.26, 0.95), ((W / 2 - 0.07), -1.26, 0.95)], 0.02, M['Trim'])
box('TubFloor', (W - 0.12, 1.2, 0.04), (0, -0.62, 0.42), M['Floor'], 0.02)
box('Skirt', (W - 0.04, 1.28, 0.12), (0, -0.66, 0.40), M['Trim'], 0.03)
# driver's cabin and the curved front nose
def nose_sec(y, w, top, bot=0.34):
    hw = w / 2
    return (y, [(-hw + 0.05, bot), (hw - 0.05, bot), (hw, bot + 0.12), (hw * 0.96, top - 0.12), (hw * 0.75, top), (-hw * 0.75, top), (-hw * 0.96, top - 0.12), (-hw, bot + 0.12)])
loft('Nose', [nose_sec(0.0, 0.98, 0.62), nose_sec(0.6, 0.94, 0.66), nose_sec(1.02, 0.86, 1.04), nose_sec(1.28, 0.74, 1.1), nose_sec(1.40, 0.5, 0.9, 0.5)], M['Body'], 0.012, 2)
box('CabinFloor', (0.96, 1.25, 0.05), (0, 0.6, 0.38), M['Floor'], 0.02)
# front mudguard over the front wheel
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=0.30, radius2=0.30, depth=0.2)
mg = mesh_obj('Mudguard', bm, M['Body']); mg.location = (0, 1.16, 0.24); mg.rotation_euler = (0, math.pi / 2, 0)
md = mg.modifiers.new('cut', 'BOOLEAN')
cutter = box('cutter', (0.6, 0.9, 0.5), (0, 1.16, 0.06), M['Trim']); md.object = cutter; md.operation = 'DIFFERENCE'
bpy.context.view_layer.objects.active = mg; bpy.ops.object.modifier_apply(modifier='cut'); bpy.data.objects.remove(cutter)
mods(mg, 0, 0, 0, 0.012)
# ---------------- canopy ----------------
# vinyl hood: a half-round roof from the windshield to the back, sides open
bm = bmesh.new(); seg = 20; L0, L1 = -1.24, 1.0; R = HW + 0.04
rows = []
for y in (L0, (L0 + L1) / 2, L1):
    rows.append([bm.verts.new((R * math.cos(math.pi * i / seg), y, 1.36 + 0.36 * math.sin(math.pi * i / seg))) for i in range(seg + 1)])
for a, b in zip(rows, rows[1:]):
    for i in range(seg): bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
roof = mesh_obj('Canopy', bm, M['Canopy']); mods(roof, 0, 0, 1, 0.025)
# back of the hood (closed, with a small window) and its piping
bm = bmesh.new(); vs = [bm.verts.new((R * math.cos(math.pi * i / seg), L0, 1.36 + 0.36 * math.sin(math.pi * i / seg))) for i in range(seg + 1)]
low = [bm.verts.new((R, L0, 0.98)), bm.verts.new((-R, L0, 0.98))]
bm.faces.new([low[1], low[0]] + vs); back = mesh_obj('CanopyBack', bm, M['Canopy'], False); mods(back, 0, 0, 0, 0.02)
box('RearWindow', (0.5, 0.01, 0.16), (0, L0 - 0.015, 1.42), M['Glass'], 0.02)
tube('CanopyFrontEdge', [(R * math.cos(math.pi * i / seg), L1, 1.36 + 0.36 * math.sin(math.pi * i / seg)) for i in range(seg + 1)], 0.018, M['Trim'])
# pillars and grab rails
for x in (-HW + 0.03, HW - 0.03):
    tube('PillarF' + str(x), [(x * 0.9, 0.98, 1.36), (x * 0.86, 0.95, 0.72)], 0.016, M['Trim'])
    tube('PillarR' + str(x), [(x, -1.18, 1.36), (x, -1.18, 0.98)], 0.018, M['Trim'])
    tube('Rail' + str(x), [(x, -1.05, 1.18), (x, -0.25, 1.18), (x * 0.95, 0.05, 0.98)], 0.014, M['Chrome'])
tube('RoofBar', [(-HW + 0.06, 0.05, 1.62), (HW - 0.06, 0.05, 1.62)], 0.016, M['Chrome'])
# windshield with a black frame and a single wiper
ws = box('Windshield', (0.78, 0.012, 0.46), (0, 0.99, 1.2), M['Glass'], 0.0, 0, (math.radians(-12), 0, 0))
for x in (-0.4, 0.4): tube('WsFrame' + str(x), [(x, 0.94, 0.98), (x, 1.04, 1.42)], 0.016, M['Trim'])
tube('WsTop', [(-0.4, 1.04, 1.43), (0.4, 1.04, 1.43)], 0.016, M['Trim'])
tube('Wiper', [(0.05, 1.0, 1.0), (0.28, 1.03, 1.28)], 0.006, M['Trim'])
# ---------------- seats and cockpit ----------------
box('RearSeat', (W - 0.2, 0.48, 0.12), (0, -0.82, 0.86), M['Seat'], 0.05, 1)
box('RearBack', (W - 0.2, 0.1, 0.42), (0, -1.1, 1.14), M['Seat'], 0.05, 1, (math.radians(-10), 0, 0))
box('DriverSeat', (0.42, 0.32, 0.1), (0, 0.28, 0.86), M['Seat'], 0.04, 1)
box('DriverSeatBase', (0.3, 0.26, 0.42), (0, 0.28, 0.6), M['Trim'], 0.03)
tube('Handlebar', [(-0.36, 0.78, 1.02), (-0.2, 0.84, 1.04), (0.2, 0.84, 1.04), (0.36, 0.78, 1.02)], 0.016, M['Chrome'])
for x in (-0.34, 0.34): cyl('Grip' + str(x), 0.022, 0.12, (x, 0.79, 1.02), M['Rubber'], 'X', 12)
tube('Column', [(0, 0.84, 1.04), (0, 1.02, 0.74)], 0.03, M['Trim'])
box('Meter', (0.14, 0.06, 0.1), (0.3, 0.9, 1.1), M['Meter'], 0.01)                          # the fare meter
box('MeterFace', (0.1, 0.005, 0.04), (0.3, 0.87, 1.11), M['TailLamp'], 0.0)
# ---------------- lamps, plate, details ----------------
cyl('HeadLampRing', 0.095, 0.06, (0, 1.40, 0.86), M['Chrome'], 'Y', 32)
cyl('HeadLamp', 0.08, 0.02, (0, 1.43, 0.86), M['HeadLamp'], 'Y', 32)
for x in (-0.3, 0.3):
    box('Indicator' + str(x), (0.06, 0.04, 0.04), (x, 1.25, 0.95), M['Indicator'], 0.012)
    box('TailLamp' + str(x), (0.12, 0.03, 0.08), (x * 1.75, -1.27, 0.70), M['TailLamp'], 0.01)
box('PlateR', (0.34, 0.012, 0.12), (0, -1.272, 0.52), M['Plate'], 0.005)
box('PlateF', (0.26, 0.012, 0.09), (0, 1.39, 0.56), M['Plate'], 0.005)
for nm, (y, sz, z, flip) in {'TextR': (-1.28, 0.06, 0.52, False), 'TextF': (1.398, 0.045, 0.56, True)}.items():
    cu = bpy.data.curves.new(nm, 'FONT'); cu.body = 'KA 05 RUSH'; cu.size = sz; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = 0.001
    t = link(bpy.data.objects.new(nm, cu)); t.data.materials.append(M['PlateText'])
    t.location = (0, y, z); t.rotation_euler = (math.pi / 2, 0, math.pi if flip else 0)
cyl('Exhaust', 0.03, 0.4, (0.42, -1.12, 0.32), M['Chrome'], 'Y', 16)
box('Bumper', (W - 0.1, 0.06, 0.06), (0, -1.3, 0.38), M['Chrome'], 0.02)
# ---------------- wheels ----------------
def wheel(name, x, y, r=0.24, w=0.13):
    t = cyl(name + 'Tyre', r, w, (x, y, r), M['Rubber'], 'X', 40, None, 0.035)
    cyl(name + 'Rim', r * 0.62, w + 0.01, (x, y, r), M['Rim'], 'X', 32, None, 0.01)
    cyl(name + 'Hub', r * 0.2, w + 0.03, (x, y, r), M['Chrome'], 'X', 16)
    for k in range(5):
        a = k * 2 * math.pi / 5; bx = box(name + 'Nut' + str(k), (w + 0.025, 0.018, 0.018), (x, y + math.cos(a) * r * 0.36, r + math.sin(a) * r * 0.36), M['Chrome'])
wheel('FrontWheel', 0, 1.16, 0.22, 0.12)
wheel('RearWheelL', -HW + 0.08, -0.72); wheel('RearWheelR', HW - 0.08, -0.72)
tube('ForkL', [(-0.08, 1.16, 0.22), (-0.07, 1.06, 0.72)], 0.022, M['Chrome']); tube('ForkR', [(0.08, 1.16, 0.22), (0.07, 1.06, 0.72)], 0.022, M['Chrome'])

# ---------------- finish: apply modifiers and curves, join by material-friendly groups, export ----------------
for o in list(scn.objects): o.select_set(True)
bpy.context.view_layer.objects.active = scn.objects[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
auto = bpy.context.view_layer.objects.active; auto.name = 'AutoRickshaw'
me = auto.data
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0002); bpy.ops.object.mode_set(mode='OBJECT')
tris = sum(len(p.vertices) - 2 for p in me.polygons)
print('AUTO tris', tris, 'materials', [m.name for m in me.materials])
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'auto_rickshaw.glb'), export_format='GLB', use_selection=False, export_apply=True, export_yup=True)

if '--render' in sys.argv:
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); link(cam); scn.camera = cam
    cam.location = (3.4, 3.2, 1.9); cam.data.lens = 50
    d = Vector((0, -0.05, 0.85)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); link(sun); sun.data.energy = 4.0; sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(140))
    bpy.ops.mesh.primitive_plane_add(size=30); bpy.context.active_object.data.materials.append(mat('Ground', srgb('#6d6a64'), 0.9))
    w = scn.world or bpy.data.worlds.new('W'); scn.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.78, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    scn.render.engine = 'CYCLES'; scn.cycles.samples = 48; scn.cycles.device = 'CPU'; scn.render.resolution_x = 960; scn.render.resolution_y = 600
    scn.render.filepath = os.path.join(OUT, 'auto_rickshaw.png'); bpy.ops.render.render(write_still=True)
    cam.location = (-2.6, -3.6, 1.7); d = Vector((0, -0.2, 0.8)) - cam.location; cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scn.render.filepath = os.path.join(OUT, 'auto_rickshaw_back.png'); bpy.ops.render.render(write_still=True)
