"""Unreal 5.9 GUI editor script: removes what's left of the vehicle template's test track (its hilly landscape and
track pieces) from the Bangalore maps, so the flat OpenStreetMap ground and roads are the only surface."""
import unreal
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
KEEP = ('StaticMeshActor', 'Actor', 'BRCityDirector', 'PlayerStart', 'DirectionalLight', 'SkyLight', 'SkyAtmosphere',
        'ExponentialHeightFog', 'VolumetricCloud', 'PostProcessVolume', 'WorldSettings', 'WorldDataLayers', 'WorldPartitionMiniMap',
        'LevelBounds', 'GameplayDebuggerPlayerManager', 'AbstractNavData', 'Brush', 'DefaultPhysicsVolume', 'SphereReflectionCapture')
for m in ['/Game/Bangalore/Maps/Bangalore_City', '/Game/Bangalore/Maps/Bangalore_MGRoad']:
    cur = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    if not (cur and m.split('/')[-1] in cur.get_path_name()):
        les.save_current_level(); les.load_level(m)
    counts = {}
    for a in sub.get_all_level_actors():
        cn = a.get_class().get_name(); counts[cn] = counts.get(cn, 0) + 1
        if cn in KEEP: continue
        if 'Landscape' in cn or 'Spline' in cn or 'Track' in cn or 'Cone' in cn or cn.startswith('BP_'):
            unreal.log('BR removing %s (%s)' % (a.get_actor_label(), cn)); a.destroy_actor()
    unreal.log('BR actor classes in %s: %s' % (m, sorted(counts.items())))
    les.save_current_level()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
unreal.log('BR clean done')
