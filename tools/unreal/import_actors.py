"""Unreal 5.9 (headless is fine: UnrealEditor-Cmd <project> -run=pythonscript -script=<this file>)
Imports the Blender vehicles, people and metro into /Game/Bangalore/Props/<name>, and reports mesh bounds so the
runtime (BRCityDirector, C++) knows how the person parts are pivoted."""
import os, json, unreal

OUTB = '/Users/jd/Desktop/Bangalore Rush 3D/tools/blender/out'
NAMES = ['auto_rickshaw', 'car_hatch', 'veh_scooter', 'veh_moto', 'veh_sedan', 'veh_bus', 'veh_minitruck', 'veh_lorry',
         'metro_cab', 'metro_coach', 'metro_pier', 'person_shirt', 'person_saree', 'person_kurta']
EAL = unreal.EditorAssetLibrary

def meshes_in(folder):
    if not EAL.does_directory_exist(folder): return []
    return [a.split('.')[0] for a in EAL.list_assets(folder, recursive=True)
            if EAL.find_asset_data(a).asset_class_path.asset_name == 'StaticMesh']

report = {}
for n in NAMES:
    dest = '/Game/Bangalore/Props/' + n
    if not meshes_in(dest):
        t = unreal.AssetImportTask(); t.set_editor_property('filename', os.path.join(OUTB, n + '.glb'))
        t.set_editor_property('destination_path', dest); t.set_editor_property('automated', True)
        t.set_editor_property('replace_existing', True); t.set_editor_property('save', True)
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])
    for p in meshes_in(dest):
        m = EAL.load_asset(p); b = m.get_bounding_box()
        report[p] = [round(v, 2) for v in (b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z)]
        if not n.startswith('person'):   # people stay off Nanite (small, moving); everything else on
            ns = m.get_editor_property('nanite_settings'); ns.set_editor_property('enabled', True); m.set_editor_property('nanite_settings', ns)
            EAL.save_loaded_asset(m)
gm = EAL.load_asset('/Game/VehicleTemplate/Blueprints/BP_VehicleAdvGameMode')
try:
    cdo = unreal.get_default_object(gm.generated_class()); report['_pawn'] = str(cdo.get_editor_property('default_pawn_class'))
except Exception as e:
    report['_pawn'] = 'err %s' % e
json.dump(report, open('/Users/jd/Desktop/Bangalore Rush 3D/tools/unreal/imported_bounds.json', 'w'), indent=1)
unreal.log('BR imported %d meshes' % len(report))
