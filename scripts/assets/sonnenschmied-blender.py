"""blender -b -P scripts/assets/sonnenschmied-blender.py -- MODEL.glb OUTPUT.blend"""
import bpy
import sys
import math
from pathlib import Path
src, out = map(Path, sys.argv[sys.argv.index('--')+1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src.resolve()))
rigs=[obj for obj in bpy.context.scene.objects if obj.type=='ARMATURE']
assert rigs and all(math.isfinite(v) for o in bpy.context.scene.objects for row in o.matrix_world for v in row)
names={b.name for r in rigs for b in r.data.bones}
assert {'Head','FingersL','ThumbR','DrapeHem'} <= names
face=next(o for o in bpy.context.scene.objects if o.type=='MESH' and o.data.shape_keys and 'Smile_L' in o.data.shape_keys.key_blocks)
keys=face.data.shape_keys.key_blocks
assert all(k in keys for k in ['Blink_L','Blink_R','Smile_L','Smile_R','JawOpen'])
fist = next(obj.data.shape_keys for obj in bpy.context.scene.objects
            if obj.type == 'MESH' and obj.data.shape_keys and 'Fist_R' in obj.data.shape_keys.key_blocks)
assert all(name in fist.animation_data.nla_tracks for name in ('punch','cheer','dance','hit','dash'))
assert all(name in face.data.shape_keys.animation_data.nla_tracks for name in ('present','cheer','dance'))
for mesh in (o for o in bpy.context.scene.objects if o.type=='MESH'):
    for v in mesh.data.vertices:
        assert all(math.isfinite(c) for c in v.co)
        if mesh.find_armature(): assert abs(sum(g.weight for g in v.groups)-1)<1e-4
for action in bpy.data.actions: action.use_fake_user=True
clips={tr.name for o in bpy.context.scene.objects if o.animation_data for tr in o.animation_data.nla_tracks}
assert {'idle','walk','run','jump','punch','present','jumpStart','air','land','cheer','dance','push','hit','dash'} <= clips,clips
bpy.ops.file.pack_all()
bpy.context.scene.unit_settings.system='METRIC'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        from mathutils import Euler
        area.spaces.active.region_3d.view_rotation=Euler((math.radians(85),0,math.radians(7))).to_quaternion()
        area.spaces.active.region_3d.view_distance=3.25
        area.spaces.active.region_3d.view_location=(0,0,.92)
        area.spaces.active.shading.color_type='MATERIAL'
        area.spaces.active.overlay.show_overlays=False
bpy.context.preferences.filepaths.save_version=0
out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out.resolve()),compress=True)
print('Reimport erfolgreich:',len(rigs),'Rig(s),',len(names),'Gelenke, Clips:',sorted(clips))
