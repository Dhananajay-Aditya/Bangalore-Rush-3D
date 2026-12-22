"""Bangalore Rush 3D: typical Bangalore buildings, modelled in Blender for the roadside.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/buildings.py -- [--render]

Each sits on a 20 x 30 ft (6.1 m wide) plot, the most common site size in Bangalore layouts. Blender axes: the street
front faces -X at x = 0 and the building runs back to +X; y is along the street; z is up (the glTF exporter makes the
front face -X in three.js, matching the game's roadside frame). Material names the game relies on: Wall is repainted
per building, Trim per area; everything else keeps its look.
  bldg_shop   G+2 shop-and-flat block: rolling shutters, signboard band, chajja sunshades, window grills, balcony, parapet,
              staircase head-room and a black Sintex tank on the roof
  bldg_stilt  G+3 apartment on stilts: open parking with pillars and a gate, balconies with MS grill railings, stair core
  bldg_tiled  an old single-storey house with a Mangalore-tiled hip roof and a pillared verandah (Basavanagudi, Malleshwaram)
  bldg_glass  G+4 commercial block: glass front with ACP cladding bands, showroom ground floor"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
os.makedirs(OUT, exist_ok=True)
W = 6.1; FH = 3.2

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)
MATS = {}
def mat(name, color, rough=0.85, metal=0.0, alpha=1.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*srgb(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    MATS[name] = m; return m
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); MATS.clear()
def link(o):
    bpy.context.scene.collection.objects.link(o); return o
def box(name, x0, x1, y0, y1, z0, z1, m, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector(((v.co.x + 0.5) * (x1 - x0) + x0, (v.co.y + 0.5) * (y1 - y0) + y0, (v.co.z + 0.5) * (z1 - z0) + z0))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me)); o.data.materials.append(m)
    if bevel: md = o.modifiers.new('B', 'BEVEL'); md.width = bevel; md.segments = 1
    return o
def cyl(name, x, y, z0, z1, r, m, seg=12):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=z1 - z0)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me)); o.data.materials.append(m)
    o.location = (x, y, (z0 + z1) / 2); [setattr(p, 'use_smooth', True) for p in me.polygons]; return o
def bars(name, x, y0, y1, z0, z1, m, step=0.12, r=0.012):
    """MS grill: vertical bars plus top and bottom rails, in the plane x = const"""
    n = max(2, int((y1 - y0) / step))
    for i in range(n + 1):
        y = y0 + (y1 - y0) * i / n; box(name, x - r, x + r, y - r, y + r, z0, z1, m)
    box(name, x - 0.025, x + 0.025, y0, y1, z1 - 0.04, z1, m); box(name, x - 0.025, x + 0.025, y0, y1, z0, z0 + 0.04, m)
def window(name, y0, y1, z0, z1, grill=True, chajja=True):
    T, G, F, R = mat('Trim', '#efe9dc'), mat('Glass', '#26333d', 0.08, 0.2), mat('Frame', '#e8e4da', 0.6), mat('Grill', '#2b2d31', 0.5, 0.7)
    box(name + 'G', -0.03, 0.0, y0, y1, z0, z1, G)                                          # glass, slightly proud of the wall
    box(name + 'Fl', -0.07, 0.0, y0 - 0.08, y0, z0 - 0.08, z1 + 0.08, F); box(name + 'Fr', -0.07, 0.0, y1, y1 + 0.08, z0 - 0.08, z1 + 0.08, F)
    box(name + 'Fb', -0.09, 0.0, y0 - 0.1, y1 + 0.1, z0 - 0.1, z0, T); box(name + 'Fm', -0.07, 0.0, (y0 + y1) / 2 - 0.03, (y0 + y1) / 2 + 0.03, z0, z1, F)
    if grill: bars(name + 'Gr', -0.1, y0 + 0.05, y1 - 0.05, z0 + 0.03, z1 - 0.03, G if False else mat('Grill', '#2b2d31', 0.5, 0.7), 0.13, 0.01)
    if chajja: box(name + 'Ch', -0.55, 0.0, y0 - 0.3, y1 + 0.3, z1 + 0.18, z1 + 0.28, T)       # concrete sunshade (chajja)
def balcony(name, y0, y1, z, depth=0.9):
    T, R = mat('Trim', '#efe9dc'), mat('Grill', '#2b2d31', 0.5, 0.7)
    box(name + 'S', -depth, 0.0, y0, y1, z - 0.15, z, T)
    bars(name + 'R', -depth + 0.03, y0 + 0.03, y1 - 0.03, z, z + 1.0, R, 0.11)
    for yy in (y0 + 0.03, y1 - 0.03):
        n = 6
        for i in range(n + 1): xx = -depth + 0.03 + (depth - 0.03) * i / n; box(name + 'Rs', xx - 0.01, xx + 0.01, yy - 0.01, yy + 0.01, z, z + 1.0, R)
    box(name + 'Rt', -depth, 0.0, y0, y0 + 0.04, z + 0.96, z + 1.0, R); box(name + 'Rt2', -depth, 0.0, y1 - 0.04, y1, z + 0.96, z + 1.0, R)
def door(name, y0, y1, z0, z1, m):
    box(name, -0.04, 0.0, y0, y1, z0, z1, m)
    box(name + 'F', -0.07, 0.0, y0 - 0.08, y1 + 0.08, z1, z1 + 0.08, mat('Frame', '#e8e4da', 0.6))
def shutter(name, y0, y1, z0, z1):
    S, D = mat('Shutter', '#8c9298', 0.45, 0.75), mat('ShutterDark', '#5d6267', 0.5, 0.7)
    box(name + 'Box', -0.32, 0.0, y0 - 0.06, y1 + 0.06, z1, z1 + 0.32, S, 0.02)          # the roll housing
    z = z0
    while z < z1 - 0.06:
        box(name + 'Sl', -0.06, -0.02, y0, y1, z, z + 0.075, S); box(name + 'Sg', -0.05, -0.02, y0, y1, z + 0.075, z + 0.09, D); z += 0.09
    for yy in (y0 - 0.04, y1 + 0.04): box(name + 'Gu', -0.08, 0.0, yy - 0.04, yy + 0.04, z0, z1, D)
    box(name + 'Lk', -0.1, -0.05, (y0 + y1) / 2 - 0.08, (y0 + y1) / 2 + 0.08, z0 + 0.05, z0 + 0.2, mat('Lock', '#b38b2d', 0.3, 0.9))
def roof_kit(name, D, H, tank=True, stair=True):
    T, C, K = mat('Trim', '#efe9dc'), mat('Concrete', '#a8a49b', 0.95), mat('Tank', '#1c1d1f', 0.55)
    box(name + 'Roof', 0.0, D, -W / 2, W / 2, H - 0.12, H, C)
    for x0, x1, y0, y1 in ((0.0, 0.2, -W / 2, W / 2), (D - 0.2, D, -W / 2, W / 2), (0.0, D, -W / 2, -W / 2 + 0.2), (0.0, D, W / 2 - 0.2, W / 2)):
        box(name + 'Par', x0, x1, y0, y1, H, H + 1.0, mat('Wall', '#d9c9a8'))             # parapet in the wall colour
        box(name + 'ParT', x0 - 0.03, x1 + 0.03, y0 - 0.03, y1 + 0.03, H + 1.0, H + 1.08, T)
    if stair:
        box(name + 'Head', D * 0.55, D - 0.2, -W / 2 + 0.2, -W / 2 + 2.6, H, H + 2.6, mat('Wall', '#d9c9a8'))
        box(name + 'HeadSlab', D * 0.55 - 0.15, D - 0.05, -W / 2 + 0.05, -W / 2 + 2.75, H + 2.6, H + 2.72, T)
        box(name + 'HeadDoor', D * 0.55 - 0.02, D * 0.55, -W / 2 + 0.9, -W / 2 + 1.8, H, H + 2.1, mat('DoorMetal', '#3d4f5e', 0.5, 0.6))
    if tank:
        z = H + (2.72 if stair else 0); cyl(name + 'Tank', D * 0.75, -W / 2 + 1.4, z, z + 1.1, 0.55, K, 20); cyl(name + 'TankLid', D * 0.75, -W / 2 + 1.4, z + 1.1, z + 1.22, 0.22, K, 12)
def finish(name):
    sc = bpy.context.scene
    for o in list(sc.objects): o.select_set(o.type == 'MESH')
    bpy.context.view_layer.objects.active = [o for o in sc.objects if o.type == 'MESH'][0]
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = name
    print('BLDG', name, 'tris', sum(len(p.vertices) - 2 for p in ob.data.polygons), [m.name for m in ob.data.materials])
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True)
def render(name, cam=(-13, -9, 7), tgt=(3, 0, 4)):
    if '--render' not in sys.argv: return
    sc = bpy.context.scene
    c = link(bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))); sc.camera = c; c.location = cam; c.data.lens = 35
    c.rotation_euler = (Vector(tgt) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    s = link(bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))); s.data.energy = 4; s.data.color = (1, 0.92, 0.8); s.rotation_euler = (math.radians(55), 0, math.radians(-120))
    bpy.ops.mesh.primitive_plane_add(size=60); bpy.context.active_object.data.materials.append(mat('Ground', '#77736b', 0.9))
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.68, 0.9, 1)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.device = 'CPU'; sc.render.resolution_x = 720; sc.render.resolution_y = 720
    sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)

# ---------------- G+2 shop-and-flat block ----------------
reset(); D = 10.0; H = 3 * FH + 0.3
Wl, T = mat('Wall', '#d9c9a8'), mat('Trim', '#efe9dc')
box('Body', 0, D, -W / 2, W / 2, 0, H, Wl)
box('Plinth', -0.05, D, -W / 2, W / 2, 0, 0.25, mat('Concrete', '#a8a49b', 0.95))
shutter('ShL', -W / 2 + 0.25, -0.15, 0.25, 2.75); shutter('ShR', 0.15, W / 2 - 0.25, 0.25, 2.75)
box('Fascia', -0.18, 0.0, -W / 2, W / 2, 3.0, 3.75, T)                                     # the signboard band
for f in (1, 2):
    z = f * FH; box('Band%d' % f, -0.1, 0.0, -W / 2, W / 2, z - 0.05, z + 0.12, T)
    window('W%dL' % f, -W / 2 + 0.6, -W / 2 + 2.0, z + 0.9, z + 2.2)
    window('W%dR' % f, W / 2 - 2.0, W / 2 - 0.6, z + 0.9, z + 2.2)
    if f == 1: balcony('Bal', -0.9, 0.9, z + 0.12); door('BalDoor', -0.55, 0.55, z + 0.12, z + 2.25, mat('DoorWood', '#6b4628', 0.6))
    else: window('W2C', -0.6, 0.6, z + 0.9, z + 2.2)
roof_kit('R', D, H)
finish('bldg_shop'); render('bldg_shop')

# ---------------- G+3 apartment on stilts ----------------
reset(); D = 11.0; H = 4 * FH + 0.3
Wl, T, C = mat('Wall', '#d9c9a8'), mat('Trim', '#efe9dc'), mat('Concrete', '#a8a49b', 0.95)
box('Upper', 0, D, -W / 2, W / 2, FH, H, Wl)
box('Back', D * 0.75, D, -W / 2, W / 2, 0, FH, Wl)                                         # recessed ground floor: parking in front
box('Slab', -0.1, D, -W / 2, W / 2, FH - 0.2, FH, T)
box('Floor', 0, D * 0.75, -W / 2, W / 2, 0, 0.12, C)
for y in (-W / 2 + 0.2, 0, W / 2 - 0.2):
    for x in (0.2, D * 0.4): box('Pillar', x - 0.18, x + 0.18, y - 0.18, y + 0.18, 0, FH - 0.2, T)
bars('Gate', -0.02, -W / 2 + 0.4, W / 2 - 1.6, 0.12, 1.6, mat('Grill', '#2b2d31', 0.5, 0.7), 0.1)
box('Stair', -0.25, 0.6, W / 2 - 1.5, W / 2, FH, H + 0.6, T)                                # exposed stair core with vent slits
for f in range(1, 4):
    z = f * FH
    for k in range(4): box('Vent', -0.27, -0.25, W / 2 - 1.2, W / 2 - 0.3, z + 0.6 + k * 0.4, z + 0.75 + k * 0.4, mat('Glass', '#26333d', 0.08, 0.2))
    window('W%d' % f, -W / 2 + 0.6, -W / 2 + 2.2, z + 0.9, z + 2.2)
    balcony('B%d' % f, -W / 2 + 2.5, W / 2 - 1.7, z + 0.05, 1.1)
    door('BD%d' % f, -W / 2 + 2.9, W / 2 - 2.3, z + 0.05, z + 2.2, mat('Glass', '#26333d', 0.08, 0.2))
    box('Band%d' % f, -0.1, 0, -W / 2, W / 2 - 1.5, z - 0.08, z + 0.05, T)
roof_kit('R', D, H)
finish('bldg_stilt'); render('bldg_stilt', (-15, -10, 9), (3, 0, 6))

# ---------------- old Mangalore-tiled house ----------------
reset(); D = 10.0; H = 3.4
Wl, T, Tile = mat('Wall', '#d9c9a8'), mat('Trim', '#efe9dc'), mat('Tile', '#9c4a2a', 0.8)
box('Body', 2.2, D, -W / 2 + 0.3, W / 2 - 0.3, 0, H, Wl)
box('Plinth', 0.0, D, -W / 2 + 0.1, W / 2 - 0.1, 0, 0.45, mat('Concrete', '#a8a49b', 0.95))
box('VerandahWall', 0.0, 0.25, -W / 2 + 0.1, -0.9, 0.45, 1.05, Wl); box('VerandahWall2', 0.0, 0.25, 0.9, W / 2 - 0.1, 0.45, 1.05, Wl)
for y in (-W / 2 + 0.3, -0.9, 0.9, W / 2 - 0.3): cyl('Pillar', 0.15, y, 0.45, H, 0.13, T, 14)
door('Door', -0.55, 0.55, 0.45, 2.6, mat('DoorWood', '#5a3a22', 0.6))
for y in (-2.0, 1.4):
    box('Win', 2.17, 2.2, y, y + 0.6, 1.1, 2.3, mat('Glass', '#26333d', 0.08, 0.2))
    for s, yy in ((0, y - 0.32), (1, y + 0.62)): box('Shut', 2.12, 2.17, yy, yy + 0.3, 1.1, 2.3, mat('Shutters', '#2f6b4a', 0.6))   # green wooden shutters
    bars('WinGr', 2.14, y + 0.03, y + 0.57, 1.12, 2.28, mat('Grill', '#2b2d31', 0.5, 0.7), 0.1, 0.008)
# hip roof with tile courses: each slope is built from overlapping strips so the tiles read from the road
def slope(x0, x1, y0, y1, z0, z1, axis):
    n = 14
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n + 0.02
        if axis == 'x':
            xa, xb = x0 + (x1 - x0) * t0, x0 + (x1 - x0) * t1; za, zb = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1
            bm = bmesh.new(); vs = [bm.verts.new(v) for v in ((xa, y0, za), (xa, y1, za), (xb, y1, zb), (xb, y0, zb))]; bm.faces.new(vs)
        else:
            ya, yb = y0 + (y1 - y0) * t0, y0 + (y1 - y0) * t1; za, zb = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1
            bm = bmesh.new(); vs = [bm.verts.new(v) for v in ((x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb))]; bm.faces.new(vs)
        me = bpy.data.meshes.new('Tl'); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new('Tl', me)); o.data.materials.append(Tile)
        md = o.modifiers.new('S', 'SOLIDIFY'); md.thickness = 0.06
rz = H + 0.05; ridge = H + 2.0
slope(-0.4, D / 2, -W / 2 - 0.4, W / 2 + 0.4, rz - 0.3, ridge, 'x'); slope(D + 0.4, D / 2, W / 2 + 0.4, -W / 2 - 0.4, rz - 0.3, ridge, 'x')
box('Ridge', -0.1, D + 0.1, -0.08, 0.08, ridge - 0.04, ridge + 0.1, Tile)
box('Gable', -0.38, -0.3, -W / 2 - 0.4, W / 2 + 0.4, rz - 0.35, rz - 0.2, mat('Fascia', '#5a3a22', 0.6))
finish('bldg_tiled'); render('bldg_tiled', (-12, -8, 5), (4, 0, 2.5))

# ---------------- G+4 glass commercial ----------------
reset(); D = 12.0; H = 5 * FH + 0.5
Wl, T, G = mat('Wall', '#d9c9a8'), mat('Trim', '#c9ced3', 0.35, 0.6), mat('Glass', '#2c4a5e', 0.06, 0.35)
box('Body', 0.3, D, -W / 2, W / 2, 0, H, Wl)
box('Curtain', 0.0, 0.3, -W / 2 + 0.3, W / 2 - 0.3, FH, H - 0.5, G)
for f in range(1, 6):
    box('Spandrel', -0.06, 0.3, -W / 2 + 0.3, W / 2 - 0.3, f * FH - 0.15, f * FH + 0.15, T)
for y in (-W / 2 + 0.3, -1.0, 1.0, W / 2 - 0.3): box('Mullion', -0.05, 0.3, y - 0.05, y + 0.05, FH, H - 0.5, T)
box('Cladding', -0.1, 0.3, -W / 2, -W / 2 + 0.3, 0, H, T); box('Cladding2', -0.1, 0.3, W / 2 - 0.3, W / 2, 0, H, T)
box('Showroom', 0.15, 0.3, -W / 2 + 0.3, W / 2 - 0.3, 0.2, FH - 0.6, G)
box('SignBand', -0.15, 0.3, -W / 2, W / 2, FH - 0.6, FH - 0.05, T)
box('Crown', -0.12, D, -W / 2, W / 2, H - 0.5, H, T)
roof_kit('R', D, H, tank=True, stair=False)
finish('bldg_glass'); render('bldg_glass', (-16, -10, 10), (3, 0, 8))
