"""Unreal 5.9 GUI editor script (-ExecutePythonScript): puts one BRCityDirector (C++, Source/BangaloreRushUE) into the
city and MG Road maps, and gives the metro pier mesh collision from its own shape."""
import json, os, unreal
START = json.load(open(os.path.expanduser('~/Documents/Unreal Projects/BangaloreRushUE/Content/BRData/meta.json')))['start']

EAL = unreal.EditorAssetLibrary
pier = EAL.load_asset('/Game/Bangalore/Props/metro_pier/metro_pier/StaticMeshes/metro_pier')
if pier:
    bs = pier.get_editor_property('body_setup')
    if bs: bs.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
    EAL.save_loaded_asset(pier)
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
cls = unreal.load_class(None, '/Script/BangaloreRushUE.BRCityDirector')
unreal.log('BR director class: %s' % cls)
for m in ['/Game/Bangalore/Maps/Bangalore_City', '/Game/Bangalore/Maps/Bangalore_MGRoad']:
    cur = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    if not (cur and m.split('/')[-1] in cur.get_path_name()):
        les.save_current_level(); les.load_level(m)
    if not any(a.get_class() == cls for a in sub.get_all_level_actors()):
        a = sub.spawn_actor_from_class(cls, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
        a.set_actor_label('BR_CityDirector')
    for a in sub.get_all_level_actors():   # player start on the nearest main road, left lane, facing along it
        cn = a.get_class().get_name()
        if cn == 'PlayerStart' or 'VehicleAdv' in cn:
            unreal.log('BR moving %s (%s) from %s' % (a.get_actor_label(), cn, a.get_actor_location()))
            a.modify()
            a.set_actor_location_and_rotation(unreal.Vector(START[0], START[1], 150 if cn == 'PlayerStart' else 60), unreal.Rotator(0, 0, START[2]), False, False)
    les.save_current_level()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)   # one-file-per-actor maps: save the actor files too
    unreal.log('BR director placed in ' + m)
unreal.log('BR director done')
