"""Unreal 5.9 GUI editor script (-ExecutePythonScript): the remaining city content.
1. re-imports the textured road and ground tiles over the old ones (same asset paths, so the placed tiles update) and
   restores Nanite + complex collision on them
2. imports the 50 landmarks (the race game's own models, exported by tools/unreal/lm_export, merged by
   tools/blender/join_landmarks.py) with collision, and the synthesised sounds (loops set to loop)
3. places the landmarks in Bangalore_City where meta.json says (just off their road, facing it) and removes the instanced
   generic buildings standing inside each landmark's footprint, then saves every changed actor file."""
import json, math, os, unreal

WEB = '/Users/jd/Desktop/Bangalore Rush 3D'
OUTB = os.path.join(WEB, 'tools', 'blender', 'out')
META = json.load(open(os.path.expanduser('~/Documents/Unreal Projects/BangaloreRushUE/Content/BRData/meta.json')))
EAL = unreal.EditorAssetLibrary
log = unreal.log

def meshes_in(folder):
    if not EAL.does_directory_exist(folder): return []
    return [a.split('.')[0] for a in EAL.list_assets(folder, recursive=True) if EAL.find_asset_data(a).asset_class_path.asset_name == 'StaticMesh']
def run_import(path, dest, replace=True):
    t = unreal.AssetImportTask(); t.set_editor_property('filename', path); t.set_editor_property('destination_path', dest)
    t.set_editor_property('automated', True); t.set_editor_property('replace_existing', replace); t.set_editor_property('save', True)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])
def prepare(path, nanite):
    m = EAL.load_asset(path)
    try:
        if nanite:
            ns = m.get_editor_property('nanite_settings'); ns.set_editor_property('enabled', True); m.set_editor_property('nanite_settings', ns)
        bs = m.get_editor_property('body_setup')
        if bs: bs.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
    except Exception as e:
        log('BR prepare %s: %s' % (path, e))
    EAL.save_loaded_asset(m); return m

# ---- 1. textured roads ----
STAMP = os.path.join(WEB, 'tools', 'unreal', '.roads_textured')
if not os.path.exists(STAMP):
    run_import(os.path.join(OUTB, 'ue_city_roads.glb'), '/Game/Bangalore/City')
    for p in meshes_in('/Game/Bangalore/City'): prepare(p, True)
    open(STAMP, 'w').write('ok')
log('BR roads re-imported with textures: %d meshes' % len(meshes_in('/Game/Bangalore/City')))

# ---- 2. landmarks and sounds ----
lm = {}
for i in range(50):
    dest = '/Game/Bangalore/Landmarks/lm_%d' % i
    f = os.path.join(OUTB, 'landmarks', 'lm_%d_j.glb' % i)
    if not os.path.exists(f): continue
    if not meshes_in(dest): run_import(f, dest)
    ms = meshes_in(dest)
    if ms: lm[i] = prepare(ms[0], False)   # landmarks keep their glass and signs: no Nanite
log('BR landmarks imported: %d' % len(lm))
for a in os.listdir(os.path.join(OUTB, 'sounds')):
    if not a.endswith('.wav'): continue
    n = a[:-4]; dest = '/Game/Bangalore/Sounds'
    if not EAL.does_asset_exist(dest + '/' + n): run_import(os.path.join(OUTB, 'sounds', a), dest)
    s = EAL.load_asset(dest + '/' + n)
    if s:
        s.set_editor_property('looping', n.endswith('_loop') or n == 'city_ambience'); EAL.save_loaded_asset(s)
log('BR sounds: %s' % EAL.list_assets('/Game/Bangalore/Sounds'))

# ---- 3. place landmarks, clear the generic buildings inside them ----
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
cur = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
if not (cur and 'Bangalore_City' in cur.get_path_name()):
    les.save_current_level(); les.load_level('/Game/Bangalore/Maps/Bangalore_City')
actors = sub.get_all_level_actors()
have = {a.get_actor_label() for a in actors}
tiles = {a.get_actor_label(): a for a in actors if a.get_actor_label().startswith('Tile_')}
removed = placed = 0
for i, X, Y, yaw in META['landmarks']:
    if i not in lm: continue
    info = json.load(open(os.path.join(OUTB, 'landmarks', 'lm_%d.json' % i)))
    lab = 'LM_%d_%s' % (i, info['kind'])
    if lab not in have:
        a = sub.spawn_actor_from_object(lm[i], unreal.Vector(X, Y, 0), unreal.Rotator(0, 0, yaw))
        if a: a.set_actor_label(lab); a.set_folder_path('Bangalore/Landmarks'); placed += 1
    # footprint in the landmark's own frame: three.js x -> Unreal local X, three.js z -> Unreal local Y (metres)
    x0, x1 = info['min'][0] - 3, info['max'][0] + 3; z0, z1 = info['min'][2] - 3, info['max'][2] + 3
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    reach = math.hypot(max(abs(x0), abs(x1)), max(abs(z0), abs(z1))) * 100
    for tx in range(int(math.floor((X - reach) / 100000)), int(math.floor((X + reach) / 100000)) + 1):
        for tyn in range(int(math.floor((-Y - reach) / 100000)), int(math.floor((-Y + reach) / 100000)) + 1):
            t = tiles.get('Tile_' + ('%d_%d' % (tx, tyn)).replace('-', 'm'))
            if not t: continue
            for comp in t.get_components_by_class(unreal.HierarchicalInstancedStaticMeshComponent):
                kill = []
                for k in range(comp.get_instance_count()):
                    r = comp.get_instance_transform(k, True); tr = r[1] if isinstance(r, tuple) else r
                    p = tr.translation; dx, dy = p.x - X, p.y - Y
                    lx, ly = (dx * c + dy * s) / 100, (-dx * s + dy * c) / 100
                    if x0 <= lx <= x1 and z0 <= ly <= z1: kill.append(k)
                if kill:
                    t.modify(); comp.modify(); comp.remove_instances(kill); removed += len(kill)
log('BR landmarks placed %d, generic buildings removed %d' % (placed, removed))
les.save_current_level()
unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
log('BR finish done')
