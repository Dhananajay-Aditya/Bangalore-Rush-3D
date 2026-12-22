"""Build a real Bangalore district for the Unreal version of Bangalore Rush, in Blender, from the same OpenStreetMap data
as the web game (js/ow-data.js), and export it as glTF for Unreal.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/ue_district.py -- [lat lon size_m]

Default: 1200 m square around MG Road (Anil Kumble Circle). Roads at their real widths (asphalt), pavements, the ground,
and the Blender-made Bangalore buildings (tools/blender/out/bldg_*.glb) along every street, chosen by land use, plus
coconut palms on the main roads. Everything is merged into one mesh per material per 200 m tile, so Unreal gets a few
dozen actors instead of thousands. Blender X = east, Y = north, Z = up (metres); the glTF exporter and Unreal's importer
convert to Unreal's axes and centimetres. Writes tools/blender/out/ue_district.glb."""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'tools', 'blender', 'out')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
LAT, LON, SIZE = (float(argv[0]), float(argv[1]), float(argv[2])) if len(argv) >= 3 else (12.9756, 77.6066, 1200.0)
KX, KY = math.cos(math.radians(12.97)) * 111320.0, 110574.0
CX, CY = (LON - 77.6) * KX, (LAT - 12.97) * KY
HALF = SIZE / 2
random.seed(11)

raw = open(os.path.join(ROOT, 'js', 'ow-data.js')).read()
D = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
HALFW = [7.5, 7.0, 6.0, 5.0, 4.0, 3.4, 3.0, 2.6, 2.5]

# ---------------- roads in the area ----------------
ways = []
for r in D['roads']:
    c = r[0]; x = y = 0; pts = []
    for k in range(4, len(r), 2):
        x += r[k]; y += r[k + 1]; pts.append((x - CX, y - CY))
    if not any(abs(px) < HALF + 40 and abs(py) < HALF + 40 for px, py in pts): continue
    one = bool(r[3] & 1); half = max(HALFW[c], r[2] * 1.65 if r[2] else 0)
    if one and not r[2]: half = max(2.8, HALFW[c] * 0.62)
    if r[3] & 4: half = min(half, 4.2)
    ways.append({'c': c, 'half': half, 'pts': pts, 'bridge': bool(r[3] & 2), 'name': D['names'][r[1]] if r[1] >= 0 else ''})
print('DISTRICT ways', len(ways))

def zone_at(x, y):
    G = D['grid']; gx, gy = x + CX, y + CY
    c = int((gx - G['x0']) // G['cell']); rr = int((gy - G['y0']) // G['cell'])
    if not (0 <= rr < G['h'] and 0 <= c < G['w']): return '.'
    row = G['rows'][rr]; i = 0; col = 0
    while i < len(row):
        ch = row[i]; i += 1; n = ''
        while i < len(row) and row[i].isdigit(): n += row[i]; i += 1
        col += int(n) if n else 1
        if col > c: return ch
    return '.'

# spatial hash of road segments for "is this spot on a road?"
CELL = 25.0; SEG = {}
for wi, w in enumerate(ways):
    for i in range(len(w['pts']) - 1):
        (ax, ay), (bx, by) = w['pts'][i], w['pts'][i + 1]
        for gx in range(int(math.floor((min(ax, bx) - 12) / CELL)), int(math.floor((max(ax, bx) + 12) / CELL)) + 1):
            for gy in range(int(math.floor((min(ay, by) - 12) / CELL)), int(math.floor((max(ay, by) + 12) / CELL)) + 1):
                SEG.setdefault((gx, gy), []).append((wi, i))
def on_road(x, y, pad):
    for wi, i in SEG.get((int(math.floor(x / CELL)), int(math.floor(y / CELL))), []):
        w = ways[wi]; (ax, ay), (bx, by) = w['pts'][i], w['pts'][i + 1]; dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy or 1
        t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / L2)); qx, qy = ax + dx * t - x, ay + dy * t - y
        if qx * qx + qy * qy < (w['half'] + pad) ** 2: return True
    return False

# ---------------- materials ----------------
def mat(name, color, rough=0.85, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    h = color.lstrip('#'); c = [int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)]
    b.inputs['Base Color'].default_value = (*[v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c], 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m

bpy.ops.wm.read_factory_settings(use_empty=True)
M_ASPH, M_MINOR, M_PAVE, M_GROUND, M_PARK, M_MARK = mat('Asphalt', '#3a3c40', 0.9), mat('AsphaltWorn', '#4a4a4a', 0.92), mat('Pavement', '#a8a296', 0.9), mat('Ground', '#7d765f', 1.0), mat('Park', '#4f7a34', 1.0), mat('Marking', '#e9e6dc', 0.7)

# ---------------- road, pavement and marking strips per tile ----------------
TILE = 200.0
tiles = {}
def tile_bm(tx, ty, key):
    t = tiles.setdefault((tx, ty), {})
    return t.setdefault(key, bmesh.new())
def strip(bm, a, b, oa, ob, l, r, z):
    (ax, ay), (bx, by) = a, b
    vs = [bm.verts.new((ax + oa[0] * r, ay + oa[1] * r, z)), bm.verts.new((bx + ob[0] * r, by + ob[1] * r, z)),
          bm.verts.new((bx + ob[0] * l, by + ob[1] * l, z)), bm.verts.new((ax + oa[0] * l, ay + oa[1] * l, z))]
    bm.faces.new(vs)
def miters(pts):
    out = []
    for i in range(len(pts)):
        a = pts[max(0, i - 1)]; b = pts[i]; c = pts[min(len(pts) - 1, i + 1)]
        d1 = Vector((b[0] - a[0], b[1] - a[1])); d2 = Vector((c[0] - b[0], c[1] - b[1]))
        if d1.length < 1e-6: d1 = d2
        if d2.length < 1e-6: d2 = d1
        d1.normalize(); d2.normalize(); t = (d1 + d2); t = t.normalized() if t.length > 1e-6 else d2
        n = Vector((-t.y, t.x)); s = 1 / max(0.5, abs(n.dot(Vector((-d2.y, d2.x)))))
        out.append((n.x * s, n.y * s))
    return out
for w in ways:
    if w['bridge']: continue
    pts = w['pts']; om = miters(pts); hw = w['half']; prio = 0.003 * (9 - w['c'])
    for i in range(len(pts) - 1):
        mx, my = (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2
        if abs(mx) > HALF or abs(my) > HALF: continue
        tx, ty = int(math.floor(mx / TILE)), int(math.floor(my / TILE))
        strip(tile_bm(tx, ty, 'road_major' if w['c'] <= 4 else 'road_minor'), pts[i], pts[i + 1], om[i], om[i + 1], hw, -hw, 0.05 + prio)
        if 1 <= w['c'] <= 6:
            strip(tile_bm(tx, ty, 'pave'), pts[i], pts[i + 1], om[i], om[i + 1], hw + 2.4, hw, 0.15)
            strip(tile_bm(tx, ty, 'pave'), pts[i], pts[i + 1], om[i], om[i + 1], -hw, -hw - 2.4, 0.15)
        if w['c'] <= 3:
            for e in (hw - 0.4, -hw + 0.55): strip(tile_bm(tx, ty, 'mark'), pts[i], pts[i + 1], om[i], om[i + 1], e, e - 0.15, 0.08 + prio)
# ground: one quad per 25 m cell, coloured by land use (parks green)
for gx in range(int(-HALF // 25), int(HALF // 25)):
    for gy in range(int(-HALF // 25), int(HALF // 25)):
        x0, y0 = gx * 25.0, gy * 25.0; z = zone_at(x0 + 12.5, y0 + 12.5)
        bm = tile_bm(int(math.floor((x0 + 12.5) / TILE)), int(math.floor((y0 + 12.5) / TILE)), 'park' if z in 'GW' else 'ground')
        vs = [bm.verts.new((x0, y0, 0)), bm.verts.new((x0 + 25, y0, 0)), bm.verts.new((x0 + 25, y0 + 25, 0)), bm.verts.new((x0, y0 + 25, 0))]; bm.faces.new(vs)
MATKEY = {'road_major': M_ASPH, 'road_minor': M_MINOR, 'pave': M_PAVE, 'mark': M_MARK, 'ground': M_GROUND, 'park': M_PARK}
for (tx, ty), d in tiles.items():
    for k, bm in d.items():
        me = bpy.data.meshes.new('%s_%d_%d' % (k, tx, ty)); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(MATKEY[k])

# ---------------- buildings along the streets ----------------
def load_glb(name):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, name + '.glb'))
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in objs: o.hide_set(True); o.hide_render = True
    return objs
PROTO = {n: load_glb(n) for n in ('bldg_shop', 'bldg_stilt', 'bldg_tiled', 'bldg_glass', 'palm')}
DEPTH = {'bldg_shop': 10.0, 'bldg_stilt': 11.0, 'bldg_tiled': 10.0, 'bldg_glass': 12.0}
WALLS = ['#d9c9a8', '#c8b08a', '#e8d9b5', '#cfe0d2', '#f0c9b0', '#bfd8e8', '#f2e6a0', '#e6b8b8', '#d5d0e6', '#f4eee0']
occ = set(); placed = []
def free(cx, cy, tx, ty, hx, hy):
    ox, oy = -ty, tx
    for a in (-hx, 0, hx):
        for b in (-hy, 0, hy):
            px, py = cx + tx * a + ox * b, cy + ty * a + oy * b
            if abs(px) > HALF or abs(py) > HALF or on_road(px, py, 2.2) or zone_at(px, py) in 'GW': return False
            if (int(px // 3), int(py // 3)) in occ: return False
    return True
for w in ways:
    if w['c'] in (0, 8) or w['bridge']: continue
    pts = w['pts']
    for i in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]; L = math.hypot(bx - ax, by - ay)
        if L < 14: continue
        tx, ty = (bx - ax) / L, (by - ay) / L
        for side in (-1, 1):
            ox, oy = -ty * side, tx * side; s = 3.0 + random.random() * 3
            while s < L - 7:
                cx0, cy0 = ax + tx * s, ay + ty * s; z = zone_at(cx0 + ox * (w['half'] + 9), cy0 + oy * (w['half'] + 9))
                r = random.random()
                name = ('bldg_shop' if r < 0.7 else 'bldg_glass') if z == 'C' else ('bldg_stilt' if r < 0.55 else 'bldg_tiled' if r < 0.75 else 'bldg_shop') if z in 'R.' else 'bldg_glass' if z == 'S' else None
                if w['c'] <= 3 and name == 'bldg_tiled': name = 'bldg_shop'
                if not name: s += 8; continue
                fw = 6.1 * (0.95 + random.random() * 0.15); dp = DEPTH[name]; setb = w['half'] + 2.6 + (0.2 if name in ('bldg_shop', 'bldg_glass') else 1.5)
                fx, fy = cx0 + tx * fw / 2 + ox * setb, cy0 + ty * fw / 2 + oy * setb
                if free(fx + ox * dp / 2, fy + oy * dp / 2, tx, ty, fw / 2, dp / 2):
                    placed.append((name, fx, fy, math.atan2(oy, ox), fw / 6.1))
                    for a in range(-int(fw / 2) - 1, int(fw / 2) + 2, 2):
                        for b in range(0, int(dp) + 2, 2): occ.add((int((fx + tx * a + ox * b) // 3), int((fy + ty * a + oy * b) // 3)))
                s += fw + 0.3
        if w['c'] <= 3:                                         # palms on the main roads
            for k in range(int(L // 22)):
                side = 1 if k % 2 else -1; s = 8 + k * 22; px, py = ax + tx * s - ty * side * (w['half'] + 1.2), ay + ty * s + tx * side * (w['half'] + 1.2)
                if abs(px) < HALF and abs(py) < HALF and not on_road(px, py, 0.6): placed.append(('palm', px, py, random.random() * 6.28, 0.8 + random.random() * 0.4))
print('DISTRICT buildings+palms', len(placed))

# instantiate, recolour walls, then merge everything per tile per material (few actors for Unreal)
wallmats = {}
inst = []
for name, x, y, rot, sc in placed:
    for p in PROTO[name]:
        o = p.copy(); o.data = p.data; bpy.context.scene.collection.objects.link(o); o.hide_set(False); o.hide_render = False
        o.parent = None; o.matrix_world = p.matrix_world.copy()
        # the building's front faces its local -X (Blender), the road is along -X from the plot: rotate so +X points away from the road
        o.location = Vector((x, y, 0)) + (Vector(p.matrix_world.translation)); o.rotation_euler = (o.rotation_euler[0], o.rotation_euler[1], o.rotation_euler[2] + rot)
        o.scale = (o.scale[0], o.scale[1] * (sc if name != 'palm' else 1), o.scale[2]) if name != 'palm' else (sc, sc, sc)
        if name != 'palm':
            col = random.choice(WALLS)
            for k, m in enumerate(o.data.materials):
                pass
            o['wall'] = col
        inst.append((o, x, y))
bpy.ops.object.select_all(action='DESELECT')
for p in sum(PROTO.values(), []): bpy.data.objects.remove(p, do_unlink=True)
# wall colours: give each colour its own copy of the Wall material (shared across buildings of that colour)
for o, x, y in inst:
    col = o.get('wall')
    if not col: continue
    o.data = o.data.copy()
    for k, m in enumerate(o.data.materials):
        if m and m.name.startswith('Wall'):
            key = 'Wall_' + col.lstrip('#')
            o.data.materials[k] = wallmats.get(key) or wallmats.setdefault(key, mat(key, col, 0.92))
groups = {}
for o, x, y in inst: groups.setdefault((int(math.floor(x / TILE)), int(math.floor(y / TILE))), []).append(o)
for key, objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.join(); bpy.context.view_layer.objects.active.name = 'Buildings_%d_%d' % key
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)   # every mesh at the world origin, so Unreal places them all at 0,0,0
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'ue_district.glb'), export_format='GLB', use_selection=False, export_apply=True, export_yup=True)
print('DISTRICT exported', os.path.getsize(os.path.join(OUT, 'ue_district.glb')) // 1024, 'KB', len(bpy.context.scene.objects), 'objects')

if '--preview' in sys.argv:                                     # fast check render (Workbench) looking along MG Road
    sc = bpy.context.scene; cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (-120, -260, 160); cam.data.lens = 28; cam.data.clip_end = 5000
    cam.rotation_euler = (Vector((60, 120, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.show_shadows = True
    sc.render.resolution_x = 1200; sc.render.resolution_y = 700; sc.render.filepath = os.path.join(OUT, 'ue_district_preview.png'); bpy.ops.render.render(write_still=True)
    print('DISTRICT preview')
