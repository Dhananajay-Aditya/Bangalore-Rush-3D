"""Unreal Engine 5.9 editor script: all of Bangalore for BangaloreRushUE, with instancing.
Run in the GUI editor (it exits when done):
  open -a ".../UnrealEditor.app" --args "<project>/BangaloreRushUE.uproject" -ExecutePythonScript="<this file>"
1. imports the Blender buildings and palm once each (/Game/Bangalore/Props/<name>) and the city road tiles
   (tools/blender/out/ue_city_roads.glb -> /Game/Bangalore/City), with Nanite and collision (the car drives on the roads
   and can't drive through buildings); also turns collision on for the MG Road district meshes
2. works out how Blender's axes landed in Unreal from one known road tile, so placements line up exactly
3. builds /Game/Bangalore/Maps/Bangalore_City from the vehicle template's map (sky, sun, fog, game setup kept, track
   removed), places the road tiles, and one actor per 1 km tile holding Hierarchical Instanced Static Mesh components:
   every building and palm in tools/unreal/city_instances.json is an instance of the shared mesh, not a copy
4. puts the player start on MG Road and saves."""
import json, math, os, unreal

WEB = '/Users/jd/Desktop/Bangalore Rush 3D'
OUTB = os.path.join(WEB, 'tools', 'blender', 'out')
PROPS = ['bldg_shop', 'bldg_stilt', 'bldg_tiled', 'bldg_glass', 'palm']
SRC_MAP = '/Game/VehicleTemplate/Maps/Lvl_VehicleBasic'
MAP = '/Game/Bangalore/Maps/Bangalore_City'
EAL = unreal.EditorAssetLibrary
log = unreal.log

def meshes_in(folder):
    if not EAL.does_directory_exist(folder): return []
    return [a.split('.')[0] for a in EAL.list_assets(folder, recursive=True) if EAL.find_asset_data(a).asset_class_path.asset_name == 'StaticMesh']
def import_glb(path, dest):
    if meshes_in(dest): return meshes_in(dest)
    t = unreal.AssetImportTask(); t.set_editor_property('filename', path); t.set_editor_property('destination_path', dest)
    t.set_editor_property('automated', True); t.set_editor_property('replace_existing', True); t.set_editor_property('save', True)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])
    return meshes_in(dest)
def prepare(path, nanite=True):
    """Nanite on, and collision from the mesh itself so the car drives on roads and bumps into buildings"""
    m = EAL.load_asset(path)
    try:
        if nanite:
            ns = m.get_editor_property('nanite_settings'); ns.set_editor_property('enabled', True); m.set_editor_property('nanite_settings', ns)
        bs = m.get_editor_property('body_setup')
        if bs: bs.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
    except Exception as e:
        log('BR prepare %s: %s' % (path, e))
    EAL.save_loaded_asset(m); return m

# ---- 1. assets ----
props = {}
for n in PROPS:
    ms = import_glb(os.path.join(OUTB, n + '.glb'), '/Game/Bangalore/Props/' + n)
    if ms: props[n] = prepare(ms[0], nanite=(n != 'palm'))   # palm fronds are thin cards: keep them off Nanite
log('BR props: %s' % sorted(props))
roads = import_glb(os.path.join(OUTB, 'ue_city_roads.glb'), '/Game/Bangalore/City')
for p in roads: prepare(p)
for p in meshes_in('/Game/Bangalore/District'): prepare(p)   # the MG Road map gets collision too
log('BR road tiles: %d' % len(roads))

# ---- 2. axis mapping, from a ground tile whose Blender bounds we know ----
probe = [p for p in roads if '/City_ground_' in p]
mx = (1, 0, 0, 1)   # UE X = a*bx + b*by, UE Y = c*bx + d*by (in metres, before x100)
for p in probe:
    nm = p.split('/')[-1]; parts = nm.split('_'); tx, ty = int(parts[-2]), int(parts[-1])
    if abs(tx) < 2 or abs(ty) < 2 or abs(tx) == abs(ty): continue
    b = EAL.load_asset(p).get_bounding_box(); c = ((b.min.x + b.max.x) / 200.0, (b.min.y + b.max.y) / 200.0)   # metres
    ex, ey = tx * 1000 + 500, ty * 1000 + 500
    a = b_ = cc = d = 0
    if abs(abs(c[0]) - abs(ex)) < 300: a = 1 if c[0] * ex > 0 else -1
    else: b_ = 1 if c[0] * ey > 0 else -1
    if abs(abs(c[1]) - abs(ey)) < 300: d = 1 if c[1] * ey > 0 else -1
    else: cc = 1 if c[1] * ex > 0 else -1
    mx = (a, b_, cc, d); log('BR axis map from %s: UE centre %s vs Blender %s -> %s' % (nm, c, (ex, ey), mx)); break
def to_ue(x, y): return (mx[0] * x + mx[1] * y) * 100.0, (mx[2] * x + mx[3] * y) * 100.0
def yaw_of(theta):
    dx, dy = to_ue(math.cos(theta), math.sin(theta)); ax, ay = to_ue(1, 0)
    return math.degrees(math.atan2(dy, dx) - math.atan2(ay, ax))
width_axis_is_y = abs(to_ue(0, 1)[1]) > abs(to_ue(0, 1)[0])   # which UE local axis Blender's local Y (the plot width) became

# ---- 3. the map ----
if not EAL.does_asset_exist(MAP): EAL.duplicate_asset(SRC_MAP, MAP)
EAL.save_asset(MAP, only_if_is_dirty=False)
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
cur = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
if not (cur and 'Bangalore_City' in cur.get_path_name()):
    les.save_current_level(); les.load_level(MAP)
sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
have = {a.get_actor_label() for a in sub.get_all_level_actors()}
for a in sub.get_all_level_actors():
    if a.get_class().get_name() == 'StaticMeshActor' and not a.get_actor_label().startswith('City_'): a.destroy_actor()
for p in roads:
    lab = p.split('/')[-1]
    if lab in have: continue
    act = sub.spawn_actor_from_object(EAL.load_asset(p), unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    if act: act.set_actor_label(lab); act.set_folder_path('Bangalore/Roads')

# ---- 4. instanced buildings and palms, one actor per 1 km tile ----
data = json.load(open(os.path.join(WEB, 'tools', 'unreal', 'city_instances.json')))
sds = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
SDL = unreal.SubobjectDataBlueprintFunctionLibrary
def add_hism(actor, mesh):
    root = sds.k2_gather_subobject_data_for_instance(actor)[0]
    h, fail = sds.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.HierarchicalInstancedStaticMeshComponent))
    comp = SDL.get_object(SDL.get_data(h))
    comp.set_static_mesh(mesh); return comp
total = 0; made = 0
errs = 0
def build_tile(key, groups):
    global total
    lab = 'Tile_' + key.replace(',', '_').replace('-', 'm')
    if lab in have: return False
    act = sub.spawn_actor_from_class(unreal.Actor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    if not act: return False
    act.set_actor_label(lab); act.set_folder_path('Bangalore/Buildings')
    root = sds.k2_gather_subobject_data_for_instance(act)[0]
    h, fail = sds.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.SceneComponent))   # a root so the instance components have a parent
    for name, items in groups.items():
        mesh = props.get(name)
        if not mesh or not items: continue
        comp = add_hism(act, mesh); xs = []
        for x, y, th, sc in items:
            ux, uy = to_ue(x, y)
            s = unreal.Vector(sc, sc, sc) if name == 'palm' else (unreal.Vector(1, sc, 1) if width_axis_is_y else unreal.Vector(sc, 1, 1))
            xs.append(unreal.Transform(unreal.Vector(ux, uy, 0), unreal.Rotator(0, 0, yaw_of(th)), s))
        comp.add_instances(xs, False, True)
        total += len(xs)
    return True
import traceback
for key, groups in data['tiles'].items():
    try:
        if build_tile(key, groups): made += 1
    except Exception:
        errs += 1; log('BR tile %s failed: %s' % (key, traceback.format_exc()))
        if errs > 5: log('BR too many tile errors, stopping'); break
    if made % 50 == 0 and made: log('BR tiles %d, instances %d' % (made, total))
log('BR placed %d tiles with %d instances' % (made, total))
for a in sub.get_all_level_actors():
    if a.get_class().get_name() == 'PlayerStart': a.set_actor_location(unreal.Vector(0, 0, 250), False, False)
unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
log('BR city map saved: ' + MAP)
