"""Check the reopened Blender package independently of its source textures."""
import bpy, math
s=bpy.context.scene
arm=bpy.data.objects['Aster']
body=bpy.data.objects['Traveler']
sword=next(o for o in s.objects if o.name.startswith('Sword GripR'))
assert sword.parent==arm and sword.parent_bone=='GripR' and sword.parent_type=='BONE'
assert len(arm.data.bones)==24 and len(body.vertex_groups)==24
assert any(m.type=='ARMATURE' and m.object==arm for m in body.modifiers)
assert len([o for o in s.objects if o.type=='CAMERA'])==3
assert len([o for o in s.objects if o.name.startswith('House ')])==39
assert (s.frame_start,s.frame_end,s.render.fps)==(1,144,30)
assert len([o for o in s.objects if o.parent_type=='BONE'])==13
packed=[im for im in bpy.data.images if im.source=='FILE']
assert len(packed)>=16 and all(im.packed_file and im.packed_file.size>0 for im in packed)
assert not bpy.data.libraries
assert all(v.groups and abs(sum(g.weight for g in v.groups)-1)<.0001 for v in body.data.vertices)
assert {b.name for b in arm.data.bones}=={g.name for g in body.vertex_groups}
assert len(body.data.vertices)>=50000 and body.data.uv_layers.get('Portrait')
assert any('Amber' in im.name for im in packed)
assert all(m.node_tree.nodes.get('Emission') for m in body.data.materials)
s.frame_set(32)
assert arm.pose.bones['Lids'].scale.y<.1
s.frame_set(1)
assert arm.pose.bones['Lids'].scale.y>.95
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
print('PASS',len(s.objects),'objects,',len(packed),'packed images, 24 bones, 144 frames and working sword attachment')
