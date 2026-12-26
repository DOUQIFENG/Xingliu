"""Check the reopened Blender package independently of its source textures."""
import bpy, math
s=bpy.context.scene
arm=bpy.data.objects['Aster']
body=bpy.data.objects['Traveler']
sword=next(o for o in s.objects if o.name.startswith('Sword GripR'))
assert sword.parent==arm and sword.parent_bone=='GripR' and sword.parent_type=='BONE'
assert len(arm.data.bones)==20 and len(body.vertex_groups)==20
assert any(m.type=='ARMATURE' and m.object==arm for m in body.modifiers)
assert len([o for o in s.objects if o.type=='CAMERA'])==3
assert len([o for o in s.objects if o.name.startswith('House ')])==39
assert (s.frame_start,s.frame_end,s.render.fps)==(1,144,30)
assert len([o for o in s.objects if o.parent_type=='BONE'])==13
packed=[im for im in bpy.data.images if im.source=='FILE']
assert len(packed)==8 and all(im.packed_file and im.packed_file.size>0 for im in packed)
assert not bpy.data.libraries
d=arm.data.bones['GripR'].length
tip=[];elbows=[];knees=[]
from mathutils import Vector
for i in [1,30,38,48,60,80,94,105,108,120,123,144]:
    s.frame_set(i)
    bpy.context.view_layer.update()
    relative=(arm.matrix_world @ arm.pose.bones['GripR'].matrix).inverted() @ sword.matrix_world
    assert (relative.translation-Vector((0,-.044,0))).length<.0001,relative.translation
    tip.append(sword.matrix_world @ Vector((0,0,1.22)))
    elbows.append(arm.pose.bones['ForeR'].head.copy())
    knees.append(arm.pose.bones['ShinL'].head.copy())
assert max((p-tip[0]).length for p in tip)>1
assert max((p-elbows[0]).length for p in elbows)>.1
assert max((p-knees[0]).length for p in knees)>.1
print('PASS',len(s.objects),'objects,',len(packed),'packed images, 20 bones, 144 frames and working sword attachment')
