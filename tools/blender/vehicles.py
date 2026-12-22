"""Bangalore Rush 3D: Bangalore's everyday vehicles and Namma Metro, modelled in Blender for the game.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/vehicles.py -- [--render]

Generic designs (no brands or logos) at real sizes. Front of every vehicle is +Y (the game's forward after export).
Material names the game uses: Paint (recoloured per vehicle), Paint2 (second colour), HeadLamp / TailLamp (swapped for
the game's lamps, which glow at dusk). Writes tools/blender/out/<name>.glb and, with --render, <name>.png previews:
  veh_scooter  gearless scooter          veh_moto    100-125 cc commuter motorcycle
  veh_sedan    compact sedan cab (taxi)  veh_bus     BMTC 12 m city bus
  veh_minitruck  small four-wheel goods carrier   veh_lorry  painted Indian lorry ("HORN OK PLEASE")
  metro_coach  Namma Metro coach (purple line)    metro_cab  driving coach with the sloped nose
  metro_pier   viaduct pier: one round column and a wide pier cap"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
os.makedirs(OUT, exist_ok=True)

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
MATS = {}
def mat(name, color, rough=0.5, metal=0.0, coat=0.0, alpha=1.0, emit=None):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*srgb(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat and 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.05
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*srgb(emit), 1); b.inputs['Emission Strength'].default_value = 2.0
    MATS[name] = m; return m
def std_mats():
    return dict(P=mat('Paint', '#c9d0d8', 0.25, 0.3, 1.0), P2=mat('Paint2', '#1f5fa8', 0.3, 0.2, 0.8), GL=mat('Glass', '#1a242c', 0.05, 0, 0, 0.5),
                TR=mat('Trim', '#18191b', 0.6), CH=mat('Chrome', '#d4d8dd', 0.15, 1.0), RU=mat('Rubber', '#121212', 0.92), RIM=mat('Rim', '#a3a8ae', 0.3, 0.9),
                HL=mat('HeadLamp', '#fff6dc', 0.1, 0, 0, 1, '#fff1cc'), TL=mat('TailLamp', '#a3120a', 0.2, 0, 0, 1, '#ff2a14'),
                PL=mat('Plate', '#f4f4f0', 0.4), SE=mat('Seat', '#1d1b1a', 0.6), EN=mat('Engine', '#4a4d52', 0.45, 0.7))
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
def link(o):
    bpy.context.scene.collection.objects.link(o); return o
def mesh_obj(name, bm, m, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me)); o.data.materials.append(m)
    for p in me.polygons: p.use_smooth = smooth
    return o
def mods(o, bevel=0.0, segs=2, subsurf=0, solid=0.0):
    if solid: md = o.modifiers.new('S', 'SOLIDIFY'); md.thickness = solid
    if bevel: md = o.modifiers.new('B', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'
    if subsurf: md = o.modifiers.new('Sub', 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf
    return o
def box(name, size, loc, m, bevel=0.0, subsurf=0, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    o = mesh_obj(name, bm, m, bool(subsurf)); o.location = loc; o.rotation_euler = rot
    return mods(o, bevel, 2, subsurf)
def cyl(name, r, depth, loc, m, axis='X', verts=24, bevel=0.0, r2=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    o = mesh_obj(name, bm, m); o.location = loc
    o.rotation_euler = (0, math.pi / 2, 0) if axis == 'X' else (math.pi / 2, 0, 0) if axis == 'Y' else (0, 0, 0)
    return mods(o, bevel)
def tube(name, pts, r, m):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 3; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    o = link(bpy.data.objects.new(name, cu)); o.data.materials.append(m); return o
def loft(name, sections, m, subsurf=2, caps=True):
    bm = bmesh.new(); rings = [[bm.verts.new((x, y, z)) for x, z in pts] for y, pts in sections]; n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if caps: bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mods(mesh_obj(name, bm, m), 0, 0, subsurf)
def text(name, s, size, loc, rot, m):
    cu = bpy.data.curves.new(name, 'FONT'); cu.body = s; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = 0.002
    o = link(bpy.data.objects.new(name, cu)); o.data.materials.append(m); o.location = loc; o.rotation_euler = rot; return o
def wheel(name, x, y, r, w, M, spokes=5, hub=True):
    cyl(name + 'T', r, w, (x, y, r), M['RU'], 'X', 32, min(0.04, r * 0.15)); cyl(name + 'R', r * 0.62, w + 0.01, (x, y, r), M['RIM'], 'X', 24, 0.01)
    for k in range(spokes):
        a = k * 2 * math.pi / spokes; box(name + 'S', (w + 0.012, 0.03 * r / 0.3, r * 0.5), (x, y + math.cos(a) * r * 0.25, r + math.sin(a) * r * 0.25), M['RIM'], 0, 0, (a, 0, 0))
    if hub: cyl(name + 'H', r * 0.16, w + 0.03, (x, y, r), M['CH'], 'X', 12)
def finish(name):
    sc = bpy.context.scene
    for o in list(sc.objects): o.select_set(o.type in ('MESH', 'CURVE', 'FONT'))
    bpy.context.view_layer.objects.active = [o for o in sc.objects if o.select_get()][0]
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = name
    print('MODEL', name, 'tris', sum(len(p.vertices) - 2 for p in ob.data.polygons), [m.name for m in ob.data.materials])
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
def render(name, cam, tgt, lens=45):
    if '--render' not in sys.argv: return
    sc = bpy.context.scene
    c = link(bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))); sc.camera = c; c.location = cam; c.data.lens = lens
    c.rotation_euler = (Vector(tgt) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    s = link(bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))); s.data.energy = 4; s.data.color = (1, 0.93, 0.82); s.rotation_euler = (math.radians(50), 0, math.radians(-140))
    bpy.ops.mesh.primitive_plane_add(size=120); bpy.context.active_object.data.materials.append(mat('Ground', '#77736b', 0.9))
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.9, 1)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'; sc.render.resolution_x = 640; sc.render.resolution_y = 420
    sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)

# =================== scooter (gearless, 1.83 m) ===================
reset(); M = std_mats()
loft('Body', [(-0.78, [(-0.12, 0.42), (0.12, 0.42), (0.16, 0.62), (0.13, 0.82), (-0.13, 0.82), (-0.16, 0.62)]),
              (-0.45, [(-0.17, 0.36), (0.17, 0.36), (0.2, 0.6), (0.16, 0.84), (-0.16, 0.84), (-0.2, 0.6)]),
              (-0.12, [(-0.17, 0.34), (0.17, 0.34), (0.19, 0.55), (0.15, 0.8), (-0.15, 0.8), (-0.19, 0.55)]),
              (0.02, [(-0.12, 0.3), (0.12, 0.3), (0.13, 0.38), (0.12, 0.44), (-0.12, 0.44), (-0.13, 0.38)])], M['P'])
box('Floor', (0.3, 0.46, 0.05), (0, 0.24, 0.3), M['TR'], 0.02)
loft('Apron', [(0.48, [(-0.2, 0.3), (0.2, 0.3), (0.22, 0.6), (0.17, 0.95), (-0.17, 0.95), (-0.22, 0.6)]),
               (0.6, [(-0.16, 0.36), (0.16, 0.36), (0.18, 0.6), (0.12, 1.02), (-0.12, 1.02), (-0.18, 0.6)])], M['P'])
box('Seat', (0.3, 0.62, 0.1), (0, -0.36, 0.88), M['SE'], 0.04, 1)
tube('Grab', [(-0.15, -0.68, 0.86), (-0.12, -0.82, 0.88), (0.12, -0.82, 0.88), (0.15, -0.68, 0.86)], 0.014, M['CH'])
tube('Stem', [(0, 0.62, 0.9), (0, 0.66, 1.05)], 0.03, M['TR'])
box('Cowl', (0.42, 0.18, 0.14), (0, 0.66, 1.07), M['P'], 0.05, 1)
tube('Bar', [(-0.33, 0.6, 1.07), (0.33, 0.6, 1.07)], 0.014, M['TR'])
for x in (-0.33, 0.33): cyl('Grip', 0.022, 0.11, (x * 1.05, 0.6, 1.07), M['RU'], 'X', 10)
for x in (-0.18, 0.18): tube('Mir', [(x, 0.62, 1.1), (x * 1.3, 0.6, 1.3)], 0.006, M['TR']); box('MirG', (0.09, 0.02, 0.05), (x * 1.3, 0.6, 1.32), M['CH'], 0.01)
box('HeadLamp', (0.2, 0.04, 0.08), (0, 0.76, 1.06), M['HL'], 0.02)
box('Fender', (0.16, 0.36, 0.06), (0, 0.66, 0.44), M['P'], 0.03)
tube('Fork', [(0, 0.66, 0.22), (0, 0.64, 0.6)], 0.025, M['CH'])
box('TailLamp', (0.16, 0.03, 0.06), (0, -0.84, 0.7), M['TL'], 0.01)
cyl('Exhaust', 0.04, 0.42, (0.15, -0.5, 0.26), M['CH'], 'Y', 14)
box('PlateR', (0.18, 0.01, 0.1), (0, -0.84, 0.55), M['PL'], 0.004)
wheel('F', 0, 0.66, 0.22, 0.09, M); wheel('R', 0, -0.52, 0.22, 0.1, M)
finish('veh_scooter'); render('veh_scooter', (2.4, 2.0, 1.4), (0, 0, 0.6))

# =================== commuter motorcycle (2.0 m) ===================
reset(); M = std_mats()
loft('Tank', [(0.02, [(-0.12, 0.8), (0.12, 0.8), (0.16, 0.92), (0.1, 1.02), (-0.1, 1.02), (-0.16, 0.92)]),
              (0.32, [(-0.13, 0.82), (0.13, 0.82), (0.17, 0.95), (0.11, 1.06), (-0.11, 1.06), (-0.17, 0.95)]),
              (0.46, [(-0.08, 0.88), (0.08, 0.88), (0.1, 0.96), (0.07, 1.02), (-0.07, 1.02), (-0.1, 0.96)])], M['P'])
box('Seat', (0.26, 0.6, 0.09), (0, -0.32, 0.9), M['SE'], 0.04, 1)
box('SidePanel', (0.3, 0.32, 0.18), (0, -0.2, 0.72), M['P'], 0.04, 1)
box('Engine', (0.26, 0.36, 0.3), (0, 0.18, 0.42), M['EN'], 0.03)
for k in range(5): box('Fin', (0.3, 0.02, 0.24), (0, 0.32 - k * 0.04, 0.5), M['EN'])
tube('Frame', [(0, 0.55, 0.95), (0, 0.3, 0.7), (0, -0.1, 0.55), (0, -0.55, 0.8)], 0.025, M['TR'])
tube('Exhaust', [(0.12, 0.25, 0.3), (0.16, -0.1, 0.32), (0.18, -0.6, 0.42)], 0.035, M['CH'])
tube('ChainGuard', [(-0.12, 0.1, 0.38), (-0.12, -0.55, 0.36)], 0.03, M['TR'])
for x in (-0.12, 0.12): tube('Shock', [(x, -0.55, 0.36), (x, -0.42, 0.82)], 0.022, M['CH'])
for x in (-0.07, 0.07): tube('Fork', [(x, 0.74, 0.31), (x, 0.58, 0.98)], 0.022, M['CH'])
box('FrontFender', (0.12, 0.42, 0.05), (0, 0.74, 0.62), M['P'], 0.02)
box('RearFender', (0.14, 0.4, 0.05), (0, -0.62, 0.66), M['TR'], 0.02)
cyl('HeadLamp', 0.085, 0.1, (0, 0.66, 1.02), M['HL'], 'Y', 20); cyl('HLring', 0.095, 0.08, (0, 0.62, 1.02), M['CH'], 'Y', 20)
tube('Bar', [(-0.34, 0.5, 1.08), (-0.15, 0.55, 1.12), (0.15, 0.55, 1.12), (0.34, 0.5, 1.08)], 0.013, M['CH'])
for x in (-0.33, 0.33): cyl('Grip', 0.02, 0.1, (x, 0.5, 1.08), M['RU'], 'X', 10)
box('TailLamp', (0.12, 0.04, 0.06), (0, -0.66, 0.9), M['TL'], 0.01); box('PlateR', (0.18, 0.01, 0.1), (0, -0.78, 0.74), M['PL'], 0.004)
wheel('F', 0, 0.74, 0.31, 0.08, M, 6); wheel('R', 0, -0.6, 0.31, 0.1, M, 6)
finish('veh_moto'); render('veh_moto', (2.6, 2.2, 1.5), (0, 0, 0.6))

# =================== compact sedan cab (4.0 m) ===================
reset(); M = std_mats(); MATS['Plate'] = None; M['PL'] = mat('PlateY', '#f2cf2a', 0.4)      # commercial (taxi) plates are yellow
L, Wd = 4.0, 1.7
def sec(y, w, zb, zt, roof=None):
    hw = w / 2; pts = [(-hw + 0.08, zb), (hw - 0.08, zb), (hw, zb + 0.18), (hw * 0.98, zt - 0.06), (hw * 0.9, zt)]
    pts += [(hw * 0.72, roof - 0.04), (hw * 0.62, roof), (-hw * 0.62, roof), (-hw * 0.72, roof - 0.04)] if roof else [(hw * 0.7, zt + 0.02), (hw * 0.4, zt + 0.03), (-hw * 0.4, zt + 0.03), (-hw * 0.7, zt + 0.02)]
    return (y, pts + [(-hw * 0.9, zt), (-hw * 0.98, zt - 0.06), (-hw, zb + 0.18)])
loft('Body', [sec(-2.0, Wd - 0.22, 0.34, 0.86), sec(-1.85, Wd - 0.06, 0.28, 0.94), sec(-1.35, Wd, 0.26, 0.96), sec(-0.95, Wd, 0.25, 0.96, 1.4), sec(0.25, Wd, 0.25, 0.96, 1.46),
              sec(0.7, Wd, 0.25, 0.94), sec(1.45, Wd - 0.06, 0.27, 0.84), sec(1.92, Wd - 0.22, 0.3, 0.72), sec(2.0, Wd - 0.36, 0.36, 0.64)], M['P'])
def glass(name, pts):
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]; bm.faces.new(vs); mods(mesh_obj(name, bm, M['GL'], False), 0, 0, 0, 0.01)
glass('Windscreen', [(-0.62, 0.72, 0.98), (0.62, 0.72, 0.98), (0.52, 0.24, 1.43), (-0.52, 0.24, 1.43)])
glass('RearGlass', [(0.52, -0.9, 1.39), (-0.52, -0.9, 1.39), (-0.62, -1.33, 0.98), (0.62, -1.33, 0.98)])
for s in (-1, 1):
    x = s * 0.8
    glass('Side', [(x, 0.68, 0.98), (x * 0.9, 0.2, 1.4), (x * 0.9, -0.88, 1.36), (x, -1.28, 0.98)] if s > 0 else [(x, -1.28, 0.98), (x * 0.9, -0.88, 1.36), (x * 0.9, 0.2, 1.4), (x, 0.68, 0.98)])
    box('Bpillar', (0.03, 0.07, 0.4), (x * 0.95, -0.3, 1.18), M['TR'], 0.01)
    box('Mirror', (0.16, 0.08, 0.1), (s * 0.94, 0.64, 1.02), M['P'], 0.03)
    for y in (0.0, -0.75): box('Handle', (0.02, 0.14, 0.03), (s * 0.855, y, 0.9), M['CH'], 0.008)
box('BumperF', (Wd - 0.16, 0.16, 0.22), (0, 1.98, 0.4), M['TR'], 0.05, 1); box('BumperR', (Wd - 0.1, 0.16, 0.24), (0, -1.98, 0.42), M['TR'], 0.05, 1)
box('Grille', (0.8, 0.03, 0.14), (0, 2.03, 0.58), M['TR'], 0.02); box('GrilleBar', (0.82, 0.035, 0.02), (0, 2.035, 0.6), M['CH'], 0.005)
for s in (-1, 1):
    box('HeadLamp', (0.36, 0.06, 0.13), (s * 0.56, 1.88, 0.7), M['HL'], 0.03); box('TailLamp', (0.3, 0.05, 0.14), (s * 0.6, -1.96, 0.8), M['TL'], 0.02)
box('PlateF', (0.4, 0.01, 0.11), (0, 2.08, 0.4), M['PL'], 0.004); box('PlateR', (0.4, 0.01, 0.11), (0, -2.08, 0.5), M['PL'], 0.004)
box('TaxiSign', (0.5, 0.18, 0.1), (0, -0.4, 1.5), mat('Sign', '#f2cf2a', 0.4), 0.02)
for x in (-0.71, 0.71):
    for y in (1.25, -1.28): wheel('W', x, y, 0.29, 0.18, M)
finish('veh_sedan'); render('veh_sedan', (4.8, 4.6, 2.4), (0, 0, 0.7))

# =================== BMTC city bus (11.5 m) ===================
reset(); M = std_mats(); M['P2'] = mat('Paint2', '#e9edf0', 0.3, 0.1, 0.8)
L, W, H = 11.5, 2.55, 3.1
box('Lower', (W, L, 1.05), (0, 0, 0.98), M['P'], 0.08)
box('Band', (W + 0.02, L - 0.1, 0.12), (0, 0, 1.56), M['P2'], 0.02)
box('Windows', (W - 0.04, L - 0.4, 1.05), (0, -0.1, 2.15), M['GL'], 0.02)
for k in range(9): box('Post', (W + 0.01, 0.12, 1.05), (0, -L / 2 + 0.7 + k * 1.28, 2.15), M['P2'])
box('Roof', (W, L, 0.38), (0, 0, 2.87), M['P2'], 0.12, 1)
box('RoofHatch', (0.8, 0.9, 0.12), (0, 1.5, 3.1), M['P2'], 0.03); box('AC', (1.6, 2.6, 0.22), (0, -2.5, 3.14), M['P2'], 0.06)
box('Windscreen', (W - 0.1, 0.06, 1.35), (0, L / 2 + 0.01, 1.98), M['GL'], 0.02)
box('DestBoard', (1.8, 0.05, 0.28), (0, L / 2 + 0.03, 2.82), mat('LED', '#2a1a08', 0.3, 0, 0, 1, '#ff9a1a'), 0.01)
box('BumperF', (W, 0.2, 0.32), (0, L / 2 + 0.05, 0.52), M['TR'], 0.05); box('BumperR', (W, 0.2, 0.32), (0, -L / 2 - 0.05, 0.52), M['TR'], 0.05)
for s in (-1, 1):
    box('HeadLamp', (0.36, 0.06, 0.14), (s * 0.9, L / 2 + 0.04, 0.82), M['HL'], 0.02); box('TailLamp', (0.12, 0.06, 0.45), (s * 1.18, -L / 2 - 0.02, 1.1), M['TL'], 0.02)
    tube('MirArm', [(s * 1.27, L / 2 - 0.2, 2.6), (s * 1.6, L / 2 + 0.25, 2.55), (s * 1.6, L / 2 + 0.25, 2.2)], 0.02, M['TR']); box('Mirror', (0.08, 0.2, 0.42), (s * 1.6, L / 2 + 0.25, 2.0), M['TR'], 0.03)
for y in (L / 2 - 1.6, -0.6):                                                               # two doors on the kerb (left) side, with steps
    box('Door', (0.05, 1.1, 2.1), (-W / 2 - 0.01, y, 1.4), M['GL'], 0.02); box('DoorFrame', (0.06, 1.2, 0.06), (-W / 2 - 0.02, y, 2.47), M['TR'])
    box('Step', (0.3, 1.1, 0.06), (-W / 2 + 0.1, y, 0.45), M['TR'])
box('PlateF', (0.5, 0.01, 0.14), (0, L / 2 + 0.16, 0.5), mat('PlateY', '#f2cf2a', 0.4), 0.004); box('PlateR', (0.5, 0.01, 0.14), (0, -L / 2 - 0.16, 0.6), mat('PlateY', '#f2cf2a', 0.4), 0.004)
text('RouteNo', '500D', 0.2, (0, L / 2 + 0.06, 2.82), (math.pi / 2, 0, math.pi), mat('LEDText', '#ffb43a', 0.3, 0, 0, 1, '#ffb43a'))
for x in (-1.0, 1.0):
    wheel('WF', x, L / 2 - 2.3, 0.5, 0.3, M, 8); wheel('WR', x, -L / 2 + 2.6, 0.5, 0.3, M, 8)
finish('veh_bus'); render('veh_bus', (9, 11, 4), (0, 0, 1.5), 35)

# =================== mini goods truck (3.8 m) ===================
reset(); M = std_mats()
L, W = 3.8, 1.5
loft('Cab', [(0.6, [(-0.72, 0.5), (0.72, 0.5), (0.74, 1.0), (0.66, 1.75), (-0.66, 1.75), (-0.74, 1.0)]),
             (1.5, [(-0.72, 0.5), (0.72, 0.5), (0.74, 0.95), (0.6, 1.62), (-0.6, 1.62), (-0.74, 0.95)]),
             (1.78, [(-0.66, 0.55), (0.66, 0.55), (0.68, 0.85), (0.5, 1.1), (-0.5, 1.1), (-0.68, 0.85)])], M['P'], 1)
box('Windscreen', (1.1, 0.05, 0.5), (0, 1.56, 1.32), M['GL'], 0.02, 0, (math.radians(18), 0, 0))
for s in (-1, 1): box('SideWin', (0.03, 0.6, 0.42), (s * 0.74, 1.05, 1.36), M['GL'], 0.01); box('Mirror', (0.06, 0.12, 0.2), (s * 0.86, 1.4, 1.3), M['TR'], 0.02)
box('Chassis', (1.2, 3.6, 0.16), (0, -0.1, 0.42), M['TR'])
box('Bed', (W, 2.3, 0.1), (0, -0.85, 0.62), mat('Wood', '#8a5f3a', 0.85))
for s in (-1, 1): box('Side', (0.05, 2.3, 0.42), (s * W / 2, -0.85, 0.88), M['P2'], 0.01)
box('Tailgate', (W, 0.05, 0.42), (0, -2.0, 0.88), M['P2'], 0.01); box('Headboard', (W, 0.06, 0.9), (0, 0.3, 1.1), M['P2'], 0.01)
for k in range(5): box('Rail', (0.03, 0.03, 0.4), (-W / 2, -1.9 + k * 0.5, 1.3), M['TR'])
box('Bumper', (1.3, 0.14, 0.16), (0, 1.84, 0.52), M['TR'], 0.03)
for s in (-1, 1): box('HeadLamp', (0.22, 0.05, 0.12), (s * 0.5, 1.8, 0.82), M['HL'], 0.02); box('TailLamp', (0.12, 0.04, 0.18), (s * 0.66, -2.03, 0.72), M['TL'], 0.01)
box('PlateF', (0.36, 0.01, 0.1), (0, 1.92, 0.52), mat('PlateY', '#f2cf2a', 0.4), 0.004)
for x in (-0.62, 0.62): wheel('WF', x, 1.15, 0.3, 0.16, M); wheel('WR', x, -1.25, 0.3, 0.18, M)
finish('veh_minitruck'); render('veh_minitruck', (4.5, 4.5, 2.6), (0, 0, 0.8))

# =================== painted lorry (7.6 m) ===================
reset(); M = std_mats(); M['P'] = MATS['Paint']; M['P2'] = mat('Paint2', '#d8742a', 0.4, 0.1, 0.6)
L, W = 7.6, 2.4
box('CabLow', (W, 1.7, 1.2), (0, 2.85, 1.25), M['P'], 0.08)
loft('CabTop', [(2.0, [(-1.18, 1.8), (1.18, 1.8), (1.18, 2.7), (-1.18, 2.7)]), (3.55, [(-1.18, 1.8), (1.18, 1.8), (1.1, 2.62), (-1.1, 2.62)]), (3.7, [(-1.1, 1.8), (1.1, 1.8), (1.0, 2.45), (-1.0, 2.45)])], M['P'], 1)
box('Windscreen', (2.0, 0.05, 0.62), (0, 3.62, 2.2), M['GL'], 0.02, 0, (math.radians(-6), 0, 0))
box('Visor', (2.4, 0.4, 0.06), (0, 3.62, 2.66), M['P2'], 0.02)
box('Grille', (1.6, 0.04, 0.6), (0, 3.71, 1.2), M['CH'], 0.02)
for k in range(5): box('GrilleBar', (1.6, 0.05, 0.04), (0, 3.73, 0.98 + k * 0.11), M['TR'])
box('Bumper', (W + 0.1, 0.2, 0.3), (0, 3.78, 0.6), M['P2'], 0.04)
for s in (-1, 1):
    box('HeadLamp', (0.3, 0.06, 0.2), (s * 0.95, 3.74, 1.0), M['HL'], 0.03); box('SideWin', (0.03, 0.8, 0.6), (s * 1.2, 2.9, 2.15), M['GL'], 0.01)
    tube('MirArm', [(s * 1.2, 3.3, 2.3), (s * 1.5, 3.45, 2.3)], 0.02, M['TR']); box('Mirror', (0.06, 0.18, 0.4), (s * 1.52, 3.45, 2.15), M['TR'], 0.02)
box('Chassis', (1.1, 7.2, 0.25), (0, 0, 0.62), M['TR'])
box('BodyFloor', (W, 5.0, 0.12), (0, -1.15, 1.1), mat('Wood', '#8a5f3a', 0.85))
for s in (-1, 1):
    box('BodySide', (0.08, 5.0, 1.5), (s * W / 2, -1.15, 1.9), mat('Wood', '#8a5f3a', 0.85), 0.01)
    box('BodyBand', (0.1, 5.0, 0.22), (s * W / 2, -1.15, 2.55), M['P2'], 0.01)
    for k in range(6): box('Plank', (0.1, 0.06, 1.5), (s * W / 2, -3.55 + k * 0.96, 1.9), mat('WoodDark', '#5e3e22', 0.85))
box('BodyFront', (W, 0.1, 2.1), (0, 1.35, 2.15), M['P2'], 0.02)
box('Tailgate', (W, 0.1, 1.5), (0, -3.65, 1.9), mat('Wood', '#8a5f3a', 0.85), 0.01)
text('HornOk', 'HORN OK PLEASE', 0.2, (0, -3.71, 2.3), (math.pi / 2, 0, 0), mat('PaintText', '#f4e04d', 0.5))
for s in (-1, 1): box('TailLamp', (0.14, 0.05, 0.2), (s * 1.0, -3.72, 0.95), M['TL'], 0.01)
box('PlateR', (0.5, 0.01, 0.14), (0, -3.72, 0.7), mat('PlateY', '#f2cf2a', 0.4), 0.004)
for x in (-1.0, 1.0): wheel('WF', x, 2.7, 0.5, 0.3, M, 8); wheel('WR', x, -2.2, 0.5, 0.32, M, 8)
for x in (-0.68, 0.68): wheel('WRi', x, -2.2, 0.5, 0.28, M, 8, False)
finish('veh_lorry'); render('veh_lorry', (7, 8.5, 3.5), (0, 0, 1.5), 35)

# =================== Namma Metro coach and driving coach (purple line) ===================
def metro_coach(name, cab):
    reset(); M = std_mats()
    SS = mat('Steel', '#d5d9de', 0.3, 0.75); PU = mat('Purple', '#6b2d7a', 0.45, 0.2, 0.5); DK = mat('Skirt', '#33363c', 0.6)
    L, W, H = 20.8, 2.88, 3.8; y1 = L / 2
    def rs(y, w=W, top=3.75):
        hw = w / 2; return (y, [(-hw + 0.1, 0.95), (hw - 0.1, 0.95), (hw, 1.3), (hw, 3.1), (hw * 0.86, 3.55), (hw * 0.55, top), (-hw * 0.55, top), (-hw * 0.86, 3.55), (-hw, 3.1), (-hw, 1.3)])
    secs = [rs(-L / 2), rs(L / 2 - 2.2 if cab else L / 2)]
    if cab: secs += [rs(L / 2 - 1.0, W - 0.1, 3.6), rs(L / 2 - 0.1, W - 0.5, 3.2), rs(L / 2 + 0.25, W - 1.0, 2.6)]
    loft('Shell', secs, SS, 1)
    for s in (-1, 1):
        box('Stripe', (0.04, (L - 2.5) if cab else L - 0.4, 0.42), (s * W / 2, -1.0 if cab else 0, 1.5), PU)
        box('WinBand', (0.04, (L - 3.4) if cab else L - 1.2, 0.95), (s * W / 2, -1.2 if cab else 0, 2.45), M['GL'])
        for k in range(4):
            yd = -L / 2 + 2.6 + k * 4.6 + (0 if not cab else -0.4)
            box('Door', (0.05, 1.4, 1.95), (s * (W / 2 + 0.005), yd, 2.0), SS, 0.01); box('DoorWin', (0.06, 1.2, 0.8), (s * (W / 2 + 0.01), yd, 2.45), M['GL'])
            box('DoorLine', (0.065, 0.02, 1.95), (s * (W / 2 + 0.012), yd, 2.0), DK)
    box('Skirt', (W - 0.3, L - 0.6, 0.55), (0, 0, 0.7), DK)
    for y in (-L / 2 + 3.2, L / 2 - 3.2):
        box('Bogie', (W - 0.5, 2.6, 0.4), (0, y, 0.42), DK, 0.04)
        for yy in (y - 0.9, y + 0.9):
            for x in (-0.72, 0.72): cyl('Wheel', 0.43, 0.12, (x, yy, 0.43), M['RIM'], 'X', 20)
    box('Roofgear', (1.2, 3.0, 0.18), (0, -L / 4, 3.82), DK, 0.04)
    if cab:
        box('Windscreen', (W - 0.9, 0.06, 1.05), (0, L / 2 + 0.12, 2.45), M['GL'], 0.03, 0, (math.radians(-12), 0, 0))
        box('NosePurple', (W - 0.95, 0.08, 0.5), (0, L / 2 + 0.26, 1.45), PU, 0.04)
        for s in (-1, 1): box('HeadLamp', (0.3, 0.06, 0.12), (s * 0.62, L / 2 + 0.22, 1.2), M['HL'], 0.02)
        box('Coupler', (0.4, 0.5, 0.3), (0, L / 2 + 0.3, 0.9), DK)
    finish(name)
metro_coach('metro_cab', True); render('metro_cab', (14, 18, 6), (0, 4, 2), 35)
metro_coach('metro_coach', False)

# =================== viaduct pier (column and wide pier cap) ===================
reset(); C = mat('Concrete', '#bdb7ab', 0.9)
cyl('Column', 1.0, 9.6, (0, 0, 4.8), C, 'Z', 32)
loft('Cap', [(-1.6, [(-1.2, 9.2), (1.2, 9.2), (3.4, 10.2), (3.4, 10.9), (-3.4, 10.9), (-3.4, 10.2)]), (1.6, [(-1.2, 9.2), (1.2, 9.2), (3.4, 10.2), (3.4, 10.9), (-3.4, 10.9), (-3.4, 10.2)])], C, 0)
for x in (-1.8, 1.8): box('Bearing', (0.6, 0.6, 0.15), (x, 0, 10.98), mat('Bearing', '#3a3d42', 0.6))
finish('metro_pier'); render('metro_pier', (12, -10, 6), (0, 0, 6), 35)
