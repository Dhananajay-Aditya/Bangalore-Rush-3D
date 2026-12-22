"""Bangalore Rush 3D: people for the streets, modelled in Blender with separate jointed parts so the game can make them
walk and fall: a Body root with Torso, Head, ArmL/ArmR (pivot at the shoulder) and LegL/LegR (pivot at the hip).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/people.py -- [--render]

Three everyday Bangalore looks, about 1.68 m tall, facing -Y in Blender (the glTF exporter turns that into +Z; the game
turns them to their walking direction). Material names the game recolours per person: Skin, Cloth1 (top / saree),
Cloth2 (trousers / border / dupatta), Hair.
  person_shirt   man in a half-sleeve shirt, trousers and sandals
  person_saree   woman in a saree with pallu over the shoulder, hair in a bun
  person_kurta   man in a long kurta, trousers and a cap"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
os.makedirs(OUT, exist_ok=True)

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
MATS = {}
def mat(name, color, rough=0.8):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*srgb(color), 1); b.inputs['Roughness'].default_value = rough
    if name == 'Skin' and 'Subsurface Weight' in b.inputs: b.inputs['Subsurface Weight'].default_value = 0.15
    MATS[name] = m; return m
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
def link(o):
    bpy.context.scene.collection.objects.link(o); return o
def mesh_obj(name, bm, m):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me)); o.data.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return o
def ring_loft(name, rings, m, seg=12, cap=True, sub=1):
    """a smooth body from horizontal elliptical rings: (z, rx, ry, cx, cy)"""
    bm = bmesh.new(); R = []
    for z, rx, ry, cx, cy in rings:
        R.append([bm.verts.new((cx + rx * math.cos(2 * math.pi * i / seg), cy + ry * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(R, R[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if cap: bm.faces.new(list(reversed(R[0]))); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm, m)
    if sub: md = o.modifiers.new('Sub', 'SUBSURF'); md.levels = sub; md.render_levels = sub
    return o
def sphere(name, r, loc, m, scale=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r)
    for v in bm.verts: v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    o = mesh_obj(name, bm, m); o.location = loc; return o
def empty(name, loc, parent=None):
    e = link(bpy.data.objects.new(name, None)); e.location = loc
    if parent: e.parent = parent
    return e
def attach(objs, parent):
    for o in objs:
        w = o.matrix_world.copy(); o.parent = parent; o.matrix_world = w
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        for md in list(o.modifiers):
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name
    return o
def set_origin(o, point):
    """move the object's origin (its pivot) to a world point without moving the mesh"""
    d = Vector(point) - o.location
    o.data.transform(__import__('mathutils').Matrix.Translation(-d)); o.location = Vector(point)

def person(kind):
    reset()
    SK, H = mat('Skin', '#9a6a48', 0.55), mat('Hair', '#14110f', 0.7)
    C1 = mat('Cloth1', {'shirt': '#3c6e9e', 'saree': '#c0392b', 'kurta': '#e9e2d0'}[kind], 0.85)
    C2 = mat('Cloth2', {'shirt': '#2c2f36', 'saree': '#f1c40f', 'kurta': '#5a5e66'}[kind], 0.85)
    SH = mat('Shoe', '#2a211c', 0.6)
    hipZ, shZ = 0.92, 1.38
    root = empty('Body', (0, 0, 0))
    # ---- legs (pivot at the hip): thigh, knee, calf, foot ----
    for s, nm in ((1, 'LegL'), (-1, 'LegR')):
        x = s * 0.095
        parts = [ring_loft('thigh', [(hipZ, 0.085, 0.09, x, 0), (0.7, 0.07, 0.075, x, 0.005), (0.5, 0.055, 0.06, x, 0.01), (0.1, 0.045, 0.05, x, 0.0), (0.06, 0.045, 0.05, x, 0.0)],
                           C2 if kind != 'saree' else SK, 10)]
        parts.append(sphere('foot', 0.06, (x, -0.06, 0.04), SH, (0.85, 1.9, 0.55)))
        leg = join(parts, nm); set_origin(leg, (x, 0, hipZ)); leg.parent = root
    # ---- torso: pelvis to shoulders, a little chest and back shape ----
    tor = [ring_loft('torso', [(hipZ - 0.06, 0.16, 0.11, 0, 0), (hipZ + 0.08, 0.15, 0.1, 0, 0), (1.12, 0.14, 0.095, 0, -0.005), (1.26, 0.17, 0.11, 0, -0.01), (shZ, 0.19, 0.1, 0, 0), (shZ + 0.04, 0.12, 0.08, 0, 0)], C1, 14)]
    tor.append(ring_loft('neck', [(shZ + 0.02, 0.045, 0.045, 0, 0.005), (shZ + 0.11, 0.042, 0.042, 0, 0.01)], SK, 10))
    if kind == 'shirt':
        tor.append(ring_loft('collar', [(shZ + 0.02, 0.07, 0.06, 0, 0), (shZ + 0.06, 0.062, 0.055, 0, 0.005)], C1, 10, False))
        for k in range(4): tor.append(sphere('btn', 0.007, (0, -0.1, 1.0 + k * 0.1), mat('Button', '#e9e9e4', 0.4)))
    if kind == 'kurta':                                   # long kurta skirt over the trousers
        tor.append(ring_loft('kurtaSkirt', [(hipZ + 0.02, 0.165, 0.115, 0, 0), (0.65, 0.2, 0.15, 0, 0), (0.5, 0.215, 0.16, 0, 0)], C1, 14, False))
    if kind == 'saree':                                   # pleated saree skirt to the ankles, border at the hem, pallu across
        tor.append(ring_loft('sareeSkirt', [(hipZ + 0.04, 0.165, 0.12, 0, 0), (0.6, 0.2, 0.16, 0, 0), (0.12, 0.25, 0.2, 0, 0), (0.06, 0.25, 0.2, 0, 0)], C1, 16, False))
        tor.append(ring_loft('border', [(0.1, 0.252, 0.202, 0, 0), (0.04, 0.252, 0.202, 0, 0)], C2, 16, False, 0))
        bm = bmesh.new(); pts = [(0.17, -0.11, shZ + 0.02), (0.19, 0.08, shZ + 0.02), (-0.1, 0.12, 1.0), (-0.16, -0.12, 0.98)]
        vs = [bm.verts.new(p) for p in pts]; bm.faces.new(vs); pallu = mesh_obj('pallu', bm, C2); md = pallu.modifiers.new('S', 'SOLIDIFY'); md.thickness = 0.012; tor.append(pallu)
    torso = join(tor, 'Torso'); set_origin(torso, (0, 0, hipZ)); torso.parent = root
    # ---- head: skull, jaw, nose, ears, eyes, hair (and a bun or a cap) ----
    hz = shZ + 0.2
    hd = [sphere('skull', 0.1, (0, 0.005, hz), SK, (0.86, 0.98, 1.08)), sphere('jaw', 0.075, (0, -0.02, hz - 0.06), SK, (0.95, 0.95, 0.8)),
          sphere('nose', 0.018, (0, -0.095, hz - 0.01), SK, (0.8, 1.0, 1.3))]
    for s in (1, -1):
        hd.append(sphere('ear', 0.022, (s * 0.088, 0.01, hz), SK, (0.5, 0.9, 1.2)))
        hd.append(sphere('eye', 0.011, (s * 0.034, -0.088, hz + 0.018), mat('Eye', '#1a1210', 0.2)))
        hd.append(sphere('brow', 0.016, (s * 0.034, -0.089, hz + 0.042), H, (1.4, 0.4, 0.35)))
    hd.append(sphere('hair', 0.104, (0, 0.012, hz + 0.022), H, (0.9, 1.0, 0.95)))
    if kind == 'saree': hd.append(sphere('bun', 0.05, (0, 0.1, hz - 0.03), H))
    if kind == 'kurta': hd.append(ring_loft('cap', [(hz + 0.05, 0.098, 0.11, 0, 0.01), (hz + 0.12, 0.096, 0.108, 0, 0.01)], mat('Cap', '#f4f1ea', 0.8), 14))
    if kind == 'shirt': hd.append(sphere('moustache', 0.03, (0, -0.093, hz - 0.035), H, (1.3, 0.4, 0.35)))
    head = join(hd, 'Head'); set_origin(head, (0, 0, shZ + 0.1)); head.parent = torso; head.location = Vector((0, 0, shZ + 0.1)) - torso.location   # local to the torso
    # ---- arms (pivot at the shoulder): sleeve, forearm, hand ----
    for s, nm in ((1, 'ArmL'), (-1, 'ArmR')):
        x = s * 0.2
        sleeveEnd = {'shirt': 1.16, 'kurta': 0.98, 'saree': 1.22}[kind]
        ap = [ring_loft('upper', [(shZ - 0.01, 0.055, 0.055, x, 0), (sleeveEnd, 0.048, 0.048, x + s * 0.01, 0)], C1 if kind != 'saree' else mat('Blouse', '#8e2a8a', 0.8), 10)]
        ap.append(ring_loft('fore', [(sleeveEnd + 0.01, 0.04, 0.04, x + s * 0.01, 0), (0.86, 0.032, 0.035, x + s * 0.015, -0.01)], SK, 10))
        ap.append(sphere('hand', 0.04, (x + s * 0.015, -0.01, 0.8), SK, (0.7, 0.9, 1.3)))
        arm = join(ap, nm); set_origin(arm, (x, 0, shZ - 0.03)); arm.parent = torso; arm.location = Vector((x, 0, shZ - 0.03)) - torso.location
    print('PERSON', kind, sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == 'MESH' for p in o.data.polygons), 'tris')
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'person_' + kind + '.glb'), export_format='GLB', use_selection=False, export_apply=True, export_yup=True)
    if '--render' in sys.argv:
        sc = bpy.context.scene
        c = link(bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))); sc.camera = c; c.location = (1.6, -3.4, 1.3); c.data.lens = 60
        c.rotation_euler = (Vector((0, 0, 0.9)) - c.location).to_track_quat('-Z', 'Y').to_euler()
        su = link(bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))); su.data.energy = 4; su.rotation_euler = (math.radians(50), 0, math.radians(30))
        w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.6, 0.7, 0.85, 1)
        sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.render.resolution_x = 300; sc.render.resolution_y = 420
        sc.render.filepath = os.path.join(OUT, 'person_' + kind + '.png'); bpy.ops.render.render(write_still=True)

for k in ('shirt', 'saree', 'kurta'): person(k)
