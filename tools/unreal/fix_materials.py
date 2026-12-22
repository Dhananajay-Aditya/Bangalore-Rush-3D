"""Unreal 5.9 GUI editor script: lets the imported vehicle, metro and building materials draw on instanced meshes
(traffic, the metro and the city are all instanced; without the usage flag standalone play shows them grey)."""
import unreal
EAL = unreal.EditorAssetLibrary
MEL = unreal.MaterialEditingLibrary
parents = {}
for a in EAL.list_assets('/Game/Bangalore/Props', recursive=True):
    d = EAL.find_asset_data(a)
    if d.asset_class_path.asset_name not in ('MaterialInstanceConstant', 'Material'): continue
    m = EAL.load_asset(a.split('.')[0])
    base = m.get_base_material() if hasattr(m, 'get_base_material') else m
    parents[base.get_path_name()] = base
for p, base in parents.items():
    was = base.get_editor_property('used_with_instanced_static_meshes')
    unreal.log('BR material %s instanced=%s' % (p, was))
    if not was:
        ok = MEL.set_material_usage(base, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES) if hasattr(MEL, 'set_material_usage') else None
        if ok is None: base.set_editor_property('used_with_instanced_static_meshes', True)
        MEL.recompile_material(base)
        unreal.log('BR set instanced usage on %s -> %s (saved %s)' % (p, base.get_editor_property('used_with_instanced_static_meshes'), EAL.save_loaded_asset(base)))
unreal.log('BR materials done')
