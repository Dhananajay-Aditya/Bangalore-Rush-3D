"""Bangalore Rush 3D: a coconut palm and a hatchback car, modelled in Blender and exported to glTF for the game.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/street_models.py -- [--render]

Writes tools/blender/out/palm.glb and car_hatch.glb (and previews with --render). Front of the car is +Y (the game's
forward after export). The car's Paint material is recoloured per vehicle in the game; Head/Tail lamps become the
game's lamps."""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
os.makedirs(OUT, exist_ok=True)
random.seed(7)

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
def mat(name, color, rough=0.5, metal=0.0, coat=0.0, alpha=1.0, emit=None, vcol=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if coat and 'Coat Weight' in b.inputs: b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.04
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = 2.0
    if vcol:
        a = nt.nodes.new('ShaderNodeVertexColor'); mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0; mix.inputs['A'].default_value = (*color, 1)
        nt.links.new(a.outputs['Color'], mix.inputs['B']); nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    return m
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def link(o):
    bpy.context.scene.collection.objects.link(o); return o
def mesh_obj(name, bm, material, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new(name, me)); o.data.materials.append(material)
    for p in me.polygons: p.use_smooth = smooth
    return o
def mods(o, bevel=0.0, segs=3, subsurf=0, solid=0.0):
    if solid: md = o.modifiers.new('S', 'SOLIDIFY'); md.thickness = solid
    if bevel: md = o.modifiers.new('B', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'
    if subsurf: md = o.modifiers.new('Sub', 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf
    return o
def box(name, size, loc, material, bevel=0.0, subsurf=0, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    o = mesh_obj(name, bm, material, bool(subsurf)); o.location = loc; o.rotation_euler = rot
    return mods(o, bevel, 3, subsurf)
def cyl(name, r, depth, loc, material, axis='X', verts=32, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
    o = mesh_obj(name, bm, material); o.location = loc
    o.rotation_euler = (0, math.pi / 2, 0) if axis == 'X' else (math.pi / 2, 0, 0) if axis == 'Y' else (0, 0, 0)
    return mods(o, bevel, 2)
def finish(name, path):
    sc = bpy.context.scene
    for o in list(sc.objects): o.select_set(o.type in ('MESH', 'CURVE', 'FONT'))
    bpy.context.view_layer.objects.active = [o for o in sc.objects if o.select_get()][0]
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = name
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    print('MODEL', name, 'tris', tris, [m.name for m in ob.data.materials])
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
    return ob
def render(path, cam_loc, target, sky=(0.98, 0.62, 0.45)):
    sc = bpy.context.scene
    cam = link(bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))); sc.camera = cam; cam.location = cam_loc; cam.data.lens = 45
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sun = link(bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))); sun.data.energy = 4.5; sun.data.color = (1.0, 0.86, 0.68)
    sun.rotation_euler = (math.radians(62), math.radians(8), math.radians(120))
    bpy.ops.mesh.primitive_plane_add(size=40); bpy.context.active_object.data.materials.append(mat('Ground', srgb('#6e6a62'), 0.9))
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*sky, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.device = 'CPU'; sc.render.resolution_x = 800; sc.render.resolution_y = 560
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)

# =============== coconut palm ===============
reset()
TRUNK = mat('Trunk', srgb('#8a7a66'), 0.9, vcol=True); FROND = mat('Frond', srgb('#4e8a34'), 0.7, vcol=True); NUT = mat('Coconut', srgb('#6b7a2c'), 0.6)
# trunk: a gently curved tapered tube with ring scars (vertex colour bands)
bm = bmesh.new(); H = 9.0; segs = 36; ring = 10; rings = []
col = bm.loops.layers.color.new('Col')
for i in range(segs + 1):
    t = i / segs; r = 0.24 - 0.09 * t + (0.015 if i % 2 else 0); bend = 0.9 * t * t
    c = Vector((bend, 0, t * H)); rings.append([bm.verts.new(c + Vector((math.cos(a) * r, math.sin(a) * r, 0))) for a in [k * 2 * math.pi / ring for k in range(ring)]])
for i in range(segs):
    a, b = rings[i], rings[i + 1]
    for k in range(ring):
        f = bm.faces.new((a[k], a[(k + 1) % ring], b[(k + 1) % ring], b[k])); shade = 0.78 if i % 2 else 1.0
        for l in f.loops: l[col] = (shade, shade, shade, 1)
trunk = mesh_obj('Trunk', bm, TRUNK)
top = Vector((0.9, 0, H))
# fronds: an arched rachis (stem) with many thin drooping leaflets on both sides, like a real coconut palm
for k in range(16):
    yaw = k * 2 * math.pi / 16 + random.uniform(-0.12, 0.12); up = random.uniform(0.25, 0.7) if k % 2 else random.uniform(-0.05, 0.3); L = random.uniform(3.8, 4.8)
    bm = bmesh.new(); col = bm.loops.layers.color.new('Col')
    def P(t):
        x = t * L; return Vector((x, 0, math.sin(up) * x - 0.6 * x * x / L))
    for i in range(18):                                   # rachis as a thin strip
        a0, a1 = P(i / 18), P((i + 1) / 18); w0 = 0.05 * (1 - i / 18) + 0.01
        f = bm.faces.new((bm.verts.new(a0 + Vector((0, -w0, 0))), bm.verts.new(a1 + Vector((0, -w0, 0))), bm.verts.new(a1 + Vector((0, w0, 0))), bm.verts.new(a0 + Vector((0, w0, 0)))))
        for l in f.loops: l[col] = (0.55, 0.5, 0.25, 1)
    for i in range(34):
        t = 0.08 + 0.9 * i / 34; base = P(t); ll = 0.95 * math.sin(math.pi * min(1, t * 1.05)) + 0.15; g = 0.7 + 0.3 * random.random() - 0.2 * t
        for side in (-1, 1):
            d = Vector((0.35 * ll, side * ll, -0.55 * ll)); tip = base + d; wv = Vector((0.05, 0, 0))
            f = bm.faces.new((bm.verts.new(base - wv), bm.verts.new(base + wv), bm.verts.new(tip + wv * 0.3), bm.verts.new(tip - wv * 0.3)))
            for l in f.loops: l[col] = (g * 0.85, g, g * 0.6, 1)
    fr = mesh_obj('Frond%d' % k, bm, FROND)
    fr.rotation_euler = (0, 0, yaw); fr.location = top
for k in range(6):
    a = k * 2 * math.pi / 6; bpy.ops.mesh.primitive_uv_sphere_add(radius=0.14, segments=10, ring_count=8, location=top + Vector((math.cos(a) * 0.22, math.sin(a) * 0.22, -0.35)))
    bpy.context.active_object.data.materials.append(NUT)
palm = finish('Palm', os.path.join(OUT, 'palm.glb'))
if '--render' in sys.argv: render(os.path.join(OUT, 'palm.png'), (-10, 12, 5), (0.5, 0, 6))

# =============== hatchback car (a generic small Indian hatch, no brand) ===============
reset()
P = mat('Paint', srgb('#c9d0d8'), 0.25, 0.3, 1.0); GL = mat('Glass', srgb('#1a242c'), 0.05, 0.0, 0.0, 0.45); TR = mat('Trim', srgb('#18191b'), 0.6)
CH = mat('Chrome', srgb('#d4d8dd'), 0.15, 1.0); RU = mat('Rubber', srgb('#121212'), 0.92); RIM = mat('Rim', srgb('#a3a8ae'), 0.3, 0.9)
HL = mat('HeadLamp', srgb('#fff6dc'), 0.1, 0, 0, 1, srgb('#fff1cc')); TL = mat('TailLamp', srgb('#a3120a'), 0.2, 0, 0, 1, srgb('#ff2a14')); PL = mat('Plate', srgb('#f4f4f0'), 0.4)
L, Wd = 3.75, 1.66
def sec(y, w, zb, zt, roof=None):
    hw = w / 2
    pts = [(-hw + 0.08, zb), (hw - 0.08, zb), (hw, zb + 0.18), (hw * 0.98, zt - 0.06), (hw * 0.9, zt)]
    if roof: pts += [(hw * 0.72, roof - 0.04), (hw * 0.62, roof), (-hw * 0.62, roof), (-hw * 0.72, roof - 0.04)]
    else: pts += [(hw * 0.7, zt + 0.02), (hw * 0.4, zt + 0.03), (-hw * 0.4, zt + 0.03), (-hw * 0.7, zt + 0.02)]
    pts += [(-hw * 0.9, zt), (-hw * 0.98, zt - 0.06), (-hw, zb + 0.18)]
    return (y, pts)
S = [sec(-L / 2, Wd - 0.2, 0.32, 0.9, 1.22), sec(-L / 2 + 0.15, Wd - 0.04, 0.26, 0.98, 1.42), sec(-0.6, Wd, 0.24, 1.0, 1.5), sec(0.25, Wd, 0.24, 0.98, 1.48),
     sec(0.75, Wd, 0.24, 0.95), sec(1.4, Wd - 0.06, 0.26, 0.85), sec(L / 2 - 0.08, Wd - 0.2, 0.3, 0.74), sec(L / 2, Wd - 0.36, 0.36, 0.66)]
bm = bmesh.new(); rings = [[bm.verts.new((x, y, z)) for x, z in pts] for y, pts in S]; n = len(rings[0])
for a, b in zip(rings, rings[1:]):
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
body = mesh_obj('Body', bm, P); mods(body, 0.0, 0, 2)
# glass: windscreen, rear glass and side windows as slightly inset dark panels
def glass_panel(name, pts):
    bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]; bm.faces.new(vs); o = mesh_obj(name, bm, GL, False); mods(o, 0, 0, 0, 0.01); return o
glass_panel('Windscreen', [(-0.62, 0.78, 1.0), (0.62, 0.78, 1.0), (0.52, 0.28, 1.46), (-0.52, 0.28, 1.46)])
glass_panel('RearGlass', [(0.5, -1.72, 1.36), (-0.5, -1.72, 1.36), (-0.56, -1.8, 1.0), (0.56, -1.8, 1.0)])
for s in (-1, 1):
    x = s * 0.79
    glass_panel('Side%d' % s, [(x, 0.7, 1.0), (x * 0.9, 0.22, 1.42), (x * 0.9, -1.45, 1.38), (x, -1.62, 1.0)] if s > 0 else [(x, -1.62, 1.0), (x * 0.9, -1.45, 1.38), (x * 0.9, 0.22, 1.42), (x, 0.7, 1.0)])
    box('Pillar%d' % s, (0.03, 0.06, 0.42), (x * 0.95, -0.55, 1.2), TR, 0.01)
    box('Mirror%d' % s, (0.16, 0.08, 0.1), (s * 0.92, 0.66, 1.04), P, 0.03)
    box('Handle%d' % s, (0.02, 0.14, 0.03), (s * 0.835, -0.25, 0.92), CH, 0.008)
    box('Sill%d' % s, (0.04, 2.3, 0.08), (s * 0.82, -0.2, 0.3), TR, 0.02)
box('BumperF', (Wd - 0.18, 0.16, 0.22), (0, L / 2 - 0.02, 0.4), TR, 0.05, 1)
box('BumperR', (Wd - 0.12, 0.16, 0.24), (0, -L / 2 + 0.02, 0.42), TR, 0.05, 1)
box('Grille', (0.8, 0.03, 0.12), (0, L / 2 + 0.02, 0.6), TR, 0.02)
for s in (-1, 1):
    box('HeadLamp%d' % s, (0.34, 0.06, 0.13), (s * 0.55, L / 2 - 0.12, 0.72), HL, 0.03)
    box('TailLamp%d' % s, (0.14, 0.05, 0.26), (s * 0.7, -L / 2 + 0.1, 0.92), TL, 0.02)
box('PlateF', (0.36, 0.01, 0.1), (0, L / 2 + 0.07, 0.4), PL, 0.004); box('PlateR', (0.36, 0.01, 0.1), (0, -L / 2 - 0.07, 0.5), PL, 0.004)
def wheel(x, y, r=0.29, w=0.18):
    cyl('Tyre', r, w, (x, y, r), RU, 'X', 40, 0.04); cyl('Rim', r * 0.63, w + 0.01, (x, y, r), RIM, 'X', 32, 0.01)
    for k in range(5):
        a = k * 2 * math.pi / 5; box('Spoke', (w + 0.012, 0.03, r * 0.5), (x, y + math.cos(a) * r * 0.25, r + math.sin(a) * r * 0.25), RIM, 0, 0, (a, 0, 0))
for x in (-0.7, 0.7):
    for y in (1.18, -1.22): wheel(x, y)
car = finish('CarHatch', os.path.join(OUT, 'car_hatch.glb'))
if '--render' in sys.argv: render(os.path.join(OUT, 'car_hatch.png'), (4.6, 4.4, 2.2), (0, 0, 0.7))
