"""Unreal Engine (5.9) editor script for BangaloreRushUE: import the Blender-built Bangalore district and make it the
game's map. Run headless:
  "/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor" \\
     "<project>/BangaloreRushUE.uproject" -run=pythonscript -script="<this file>" -unattended -nosplash -nullrhi
Steps: import tools/blender/out/ue_district.glb into /Game/Bangalore/District (Nanite on), copy the vehicle template's
map to /Game/Bangalore/Maps/Bangalore_MGRoad, remove the template's track, place the district, move the player start
onto MG Road, save."""
import os, unreal

GLB = os.environ.get('BR_GLB', '/Users/jd/Desktop/Bangalore Rush 3D/tools/blender/out/ue_district.glb')
DEST = '/Game/Bangalore/District'
SRC_MAP = '/Game/VehicleTemplate/Maps/Lvl_VehicleBasic'
MAP = '/Game/Bangalore/Maps/Bangalore_MGRoad'
EAL, ELL = unreal.EditorAssetLibrary, unreal.EditorLevelLibrary
log = unreal.log

# 1. import the district (static meshes and materials), unless it is already imported
done = [a for a in EAL.list_assets(DEST, recursive=True) if EAL.find_asset_data(a).asset_class_path.asset_name == 'StaticMesh'] if EAL.does_directory_exist(DEST) else []
task = unreal.AssetImportTask()
task.set_editor_property('filename', GLB); task.set_editor_property('destination_path', DEST)
task.set_editor_property('automated', True); task.set_editor_property('replace_existing', True); task.set_editor_property('save', True)
if not done: unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
meshes = [a for a in EAL.list_assets(DEST, recursive=True) if EAL.find_asset_data(a).asset_class_path.asset_name == 'StaticMesh']
log('BR imported %d static meshes' % len(meshes))
for path in ([] if done else meshes):                            # Nanite for the dense building meshes
    m = EAL.load_asset(path)
    try:
        ns = m.get_editor_property('nanite_settings'); ns.set_editor_property('enabled', True); m.set_editor_property('nanite_settings', ns)
    except Exception as e:
        log('BR nanite skipped for %s: %s' % (path, e))
    EAL.save_loaded_asset(m)

# 2. the map: a copy of the template map (keeps its sky, sun, fog and game setup) without the template's track
if not EAL.does_asset_exist(MAP): EAL.duplicate_asset(SRC_MAP, MAP)
EAL.save_asset(MAP, only_if_is_dirty=False)                         # a freshly copied map must be saved before it can be opened
cur = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
if not (cur and 'Bangalore_MGRoad' in cur.get_path_name()):           # the startup map may already be open
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level(MAP)
keep = ('Light', 'Sky', 'Fog', 'PostProcess', 'PlayerStart', 'Atmosphere', 'Cloud', 'WorldSettings', 'Brush', 'GameMode', 'Volume')
removed = 0
sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
have = {a.get_actor_label() for a in sub.get_all_level_actors()}
for a in sub.get_all_level_actors():
    cls = a.get_class().get_name()
    ours = {pth.split('/')[-1].split('.')[0] for pth in meshes}
    if a.get_actor_label() in ours: continue                       # the district itself, from an earlier run
    if cls == 'StaticMeshActor' or ('Track' in a.get_actor_label()) or ('Ramp' in a.get_actor_label()):
        if not any(k in cls for k in keep): a.destroy_actor(); removed += 1
log('BR removed %d template actors' % removed)

# 3. place every district mesh at the origin (the meshes already carry their positions)
placed = 0
for path in meshes:
    if path.split('/')[-1].split('.')[0] in have: continue          # already placed on an earlier run
    m = EAL.load_asset(path)
    act = sub.spawn_actor_from_object(m, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    if not act: continue
    act.set_actor_label(path.split('/')[-1].split('.')[0]); act.set_folder_path('Bangalore'); placed += 1
log('BR placed %d district actors' % placed)
# 4. the player starts on MG Road (district centre), a little above the road
for a in sub.get_all_level_actors():
    if a.get_class().get_name() == 'PlayerStart':
        a.set_actor_location(unreal.Vector(0, 0, 250), False, False); log('BR player start moved to MG Road')
unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
log('BR map saved: ' + MAP)
# look down MG Road in the editor viewport
try: unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).set_level_viewport_camera_info(unreal.Vector(-6000, -9000, 4500), unreal.Rotator(0, -25, 50))
except Exception as e: log('BR camera: %s' % e)
