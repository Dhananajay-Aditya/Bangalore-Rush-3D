"""All of Bangalore's roads and ground for the Unreal city, in Blender, from js/ow-data.js (OpenStreetMap).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/ue_city_roads.py

Roads at their real widths (asphalt; main roads darker), pavements, edge lines on main roads, and the ground in 100 m
cells coloured by land use (parks green, lakes blue), merged into one mesh per material per 1 km tile, all at the world
origin. Origin: MG Road (12.9756 N, 77.6066 E), the same as tools/unreal/city_data.py. Flyovers are left flat for now.
Writes tools/blender/out/ue_city_roads.glb. Buildings and palms are not here: Unreal places them as instances."""
import bpy, bmesh, json, math, os
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'tools', 'blender', 'out')
LAT, LON = 12.9756, 77.6066
KX, KY = math.cos(math.radians(12.97)) * 111320.0, 110574.0
CX, CY = (LON - 77.6) * KX, (LAT - 12.97) * KY
raw = open(os.path.join(ROOT, 'js', 'ow-data.js')).read()
D = json.loads(raw[raw.index('{'):raw.rindex('}') + 1])
HALFW = [7.5, 7.0, 6.0, 5.0, 4.0, 3.4, 3.0, 2.6, 2.5]
TILE = 1000.0

def mat(name, color, rough=0.85):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    h = color.lstrip('#'); c = [int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)]
    b.inputs['Base Color'].default_value = (*[v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c], 1); b.inputs['Roughness'].default_value = rough
    return m
bpy.ops.wm.read_factory_settings(use_empty=True)

# ---- tileable textures (periodic noise via FFT, so every texture repeats seamlessly) ----
import numpy as np
RNG = np.random.default_rng(7)
def fnoise(n, beta):
    f = np.fft.fftfreq(n); k = np.sqrt(f[:, None] ** 2 + f[None, :] ** 2); k[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(RNG.standard_normal((n, n))) / k ** beta).real
    return (a - a.mean()) / (a.std() + 1e-9)
def save_img(name, rgb):
    n = rgb.shape[0]; im = bpy.data.images.new(name, n, n, alpha=False)
    px = np.ones((n, n, 4), np.float32); px[..., :3] = np.clip(rgb, 0, 1)   # byte image: values are stored as sRGB
    im.pixels.foreach_set(px.ravel()); im.file_format = 'PNG'; im.pack(); return im
def tex_asphalt(base, worn):
    n = 512; t = base + 0.05 * fnoise(n, 1.4) + 0.035 * fnoise(n, 0.4)
    spk = RNG.random((n, n)); t = t + np.where(spk > 0.985, 0.12, 0) - np.where(spk < 0.01, 0.05, 0)   # aggregate
    stain = fnoise(n, 2.2); t = t - np.where(stain > 1.3, 0.05 * (stain - 1.3), 0)                       # oil and water stains
    if worn: t = t + 0.06 * np.clip(fnoise(n, 1.8), 0, None)                                              # patched, dusty
    return np.stack([t, t * 1.0, t * 1.02], -1)
def tex_paving():
    n = 512; t = 0.62 + 0.03 * fnoise(n, 1.2); y, x = np.mgrid[0:n, 0:n]
    cell = 128; jx, jy = (x % cell) < 3, (y % cell) < 3                                                    # 4 x 4 slabs, joints
    slab = (x // cell) * 7 + (y // cell) * 13; t = t + ((slab * 37) % 9 - 4) * 0.012
    t = np.where(jx | jy, 0.38, t) - 0.06 * np.clip(fnoise(n, 2.0) - 1, 0, None)
    return np.stack([t * 1.04, t, t * 0.93], -1)
def tex_soil():
    n = 512; t = fnoise(n, 1.6) * 0.06 + fnoise(n, 0.6) * 0.03
    return np.stack([0.52 + t, 0.38 + t * 0.9, 0.27 + t * 0.8], -1)                                       # red laterite dust
def tex_grass():
    n = 512; t = fnoise(n, 1.3) * 0.07 + fnoise(n, 0.3) * 0.05; dry = np.clip(fnoise(n, 2.0), 0, None) * 0.08
    return np.stack([0.24 + t + dry, 0.40 + t * 1.1 + dry * 0.6, 0.14 + t * 0.5], -1)
TEX = {'major': (tex_asphalt(0.23, False), 4.0), 'minor': (tex_asphalt(0.29, True), 4.0), 'pave': (tex_paving(), 2.0),
       'ground': (tex_soil(), 6.0), 'park': (tex_grass(), 4.0)}
def textured(m, key):
    if key not in TEX: return m
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = save_img('T_' + key, TEX[key][0]); nt.links.new(tn.outputs['Color'], b.inputs['Base Color']); return m
MATS = {'major': mat('Asphalt', '#3a3c40', 0.9), 'minor': mat('AsphaltWorn', '#4a4a4a', 0.92), 'pave': mat('Pavement', '#a8a296', 0.9), 'mark': mat('Marking', '#e9e6dc', 0.7),
        'ground': mat('Ground', '#7d765f', 1.0), 'park': mat('Park', '#4f7a34', 1.0), 'water': mat('Water', '#2f5560', 0.1)}
for _k, _m in MATS.items(): textured(_m, _k)
tiles = {}
def bm_for(x, y, key):
    t = tiles.setdefault((int(math.floor(x / TILE)), int(math.floor(y / TILE))), {}); return t.setdefault(key, bmesh.new())
def quad(bm, pts):
    bm.faces.new([bm.verts.new(p) for p in pts])
def miters(pts):
    out = []
    for i in range(len(pts)):
        a = pts[max(0, i - 1)]; b = pts[i]; c = pts[min(len(pts) - 1, i + 1)]
        d1 = Vector((b[0] - a[0], b[1] - a[1])); d2 = Vector((c[0] - b[0], c[1] - b[1]))
        if d1.length < 1e-6: d1 = d2
        if d2.length < 1e-6: d2 = d1
        if d1.length < 1e-6: out.append((0.0, 1.0)); continue
        d1.normalize(); d2.normalize(); t = d1 + d2; t = t.normalized() if t.length > 1e-6 else d2
        n = Vector((-t.y, t.x)); s = 1 / max(0.5, abs(n.dot(Vector((-d2.y, d2.x))))); out.append((n.x * s, n.y * s))
    return out
nseg = 0
for r in D['roads']:
    c = r[0]; x = y = 0; pts = []
    for k in range(4, len(r), 2):
        x += r[k]; y += r[k + 1]; pts.append((x - CX, y - CY))
    one = bool(r[3] & 1); hw = max(HALFW[c], r[2] * 1.65 if r[2] else 0)
    if one and not r[2]: hw = max(2.8, HALFW[c] * 0.62)
    if r[3] & 4: hw = min(hw, 4.2)
    om = miters(pts); z0 = 0.05 + 0.003 * (9 - c)
    for i in range(len(pts) - 1):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]; (oax, oay), (obx, oby) = om[i], om[i + 1]
        mx, my = (ax + bx) / 2, (ay + by) / 2
        def strip(key, l, rr, z):
            quad(bm_for(mx, my, key), [(ax + oax * rr, ay + oay * rr, z), (bx + obx * rr, by + oby * rr, z), (bx + obx * l, by + oby * l, z), (ax + oax * l, ay + oay * l, z)])
        strip('major' if c <= 4 else 'minor', hw, -hw, z0)
        if 1 <= c <= 6: strip('pave', hw + 2.4, hw, 0.15); strip('pave', -hw, -hw - 2.4, 0.15)
        if c <= 3:
            for e in (hw - 0.4, -hw + 0.55): strip('mark', e, e - 0.15, z0 + 0.03)
        nseg += 1
print('CITYROADS segments', nseg, 'tiles', len(tiles))
# ground: 100 m cells over every tile that has roads, coloured by land use
G = D['grid']; ZR = []
for row in G['rows']:
    out = []; i = 0
    while i < len(row):
        ch = row[i]; i += 1; n = ''
        while i < len(row) and row[i].isdigit(): n += row[i]; i += 1
        out.append(ch * (int(n) if n else 1))
    ZR.append(''.join(out))
def zone(x, y):
    cc = int((x + CX - G['x0']) // G['cell']); rr = int((y + CY - G['y0']) // G['cell'])
    return ZR[rr][cc] if 0 <= rr < len(ZR) and 0 <= cc < len(ZR[rr]) else '.'
for (tx, ty) in list(tiles.keys()):
    for i in range(10):
        for j in range(10):
            x0, y0 = tx * TILE + i * 100, ty * TILE + j * 100; z = zone(x0 + 50, y0 + 50)
            quad(bm_for(x0 + 50, y0 + 50, 'water' if z == 'W' else 'park' if z == 'G' else 'ground'), [(x0, y0, 0), (x0 + 100, y0, 0), (x0 + 100, y0 + 100, 0), (x0, y0 + 100, 0)])
for (tx, ty), d in tiles.items():
    for k, bm in d.items():
        if k in TEX:   # world-planar UVs, shifted per face by whole tiles so the numbers stay small (Unreal keeps UVs at half precision)
            S = TEX[k][1]; uv = bm.loops.layers.uv.new('UVMap')
            for f in bm.faces:
                c = f.calc_center_median(); ox, oy = math.floor(c.x / S), math.floor(c.y / S)
                for lp in f.loops: lp[uv].uv = (lp.vert.co.x / S - ox, lp.vert.co.y / S - oy)
        me = bpy.data.meshes.new('City_%s_%d_%d' % (k, tx, ty)); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(MATS[k])
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'ue_city_roads.glb'), export_format='GLB', use_selection=False, export_apply=True, export_yup=True, export_normals=True)
print('CITYROADS exported', os.path.getsize(os.path.join(OUT, 'ue_city_roads.glb')) // (1 << 20), 'MB', len(bpy.context.scene.objects), 'meshes')
