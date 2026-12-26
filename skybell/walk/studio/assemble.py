"""Rebuild an editable Blender scene from the actual Skybell character and town."""
import bpy, math, json, os, sys
from mathutils import Vector, Matrix, Quaternion
from pathlib import Path
from math import pi, sin, cos
HERE=Path(__file__).resolve().parent
TMP=HERE/'.stage'
if not bpy.app.background:
    raise RuntimeError('Run in a separate background instance.')
dest=HERE/'Skybell-Town.blend'
if dest.exists() and '--rebuild' not in sys.argv:
    raise FileExistsError('Keep the edited scene safe. Move the file first or use -- --rebuild.')
bpy.ops.wm.open_mainfile(filepath=str(HERE.parent/'assets'/'Aster.blend'))
src=json.loads((TMP/'world.json').read_text())
scene=bpy.context.scene
scene.name='Skybell | 晨钟试炼'
scene.unit_settings.system='METRIC'
scene.render.fps=30
scene.frame_start=1
scene.frame_end=len(src['frames'])
scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.max_bounces=4
scene.cycles.transparent_max_bounces=12
scene.cycles.use_denoising=False
scene.cycles.preview_samples=6
scene.render.resolution_percentage=100
scene.render.resolution_x=1600
scene.render.resolution_y=900
scene.view_settings.view_transform='Standard'
scene.view_settings.look='None'
scene.render.image_settings.file_format='PNG'
scene.render.filepath='//frames/skybell-'
scene.world=bpy.data.worlds.new('Day | 天光')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.64,.8,1,1)
bg.inputs[1].default_value=.72
labels={'Hero':'01 · 旅人及佩剑','Wildlife':'02 · 雪狐、晶灵与花草','Roads':'03 · 广场、桥梁与码头','Tower':'04 · 钟楼','Street':'05 · 临街房屋','Workshop':'06 · 工坊','Garden':'07 · 花木','Distant homes':'08 · 街区外围','Lake':'09 · 湖水与远景','Light':'10 · 相机与光照','Weapons':'11 · 备用装备'}
coll={}
for i,(key,name) in enumerate(labels.items()):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    c.color_tag='COLOR_%02d'%(1+i%8)
    coll[key]=c
arm=bpy.data.objects['Aster']
body=bpy.data.objects['Traveler']
for o in [arm,body]:
    for c in list(o.users_collection):c.objects.unlink(o)
    coll['Hero'].objects.link(o)
arm.location=(-1.55,-7.5,.022)
arm.rotation_euler.z=.07
arm.show_in_front=False
# Keep the authored cel shaders from Aster.blend.
def load(file):
    im=bpy.data.images.load(str(TMP/file))
    im.pack()
    im.filepath='//packed/'+file
    return im
images={k:load(v) for k,v in src['images'].items()}
mats={}
def material(name,col):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*col,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*col,1)
    p.inputs['Roughness'].default_value=.73
    p.inputs['Specular IOR Level'].default_value=.22
    return m,p
for name,rec in src['mats'].items():
    tx=str(rec.get('map',''))
    m,p=material(('Tile '+tx+' · ' if tx else 'Pigment · ')+name.split('-')[0],rec['color'])
    mats[name]=m
    if not tx:continue
    tree=m.node_tree
    plug=tree.links.new
    tex=tree.nodes.new('ShaderNodeTexImage');tex.image=images[tx];tex.extension='MIRROR';tex.location=(-730,270)
    blend=tree.nodes.new('ShaderNodeMixRGB');blend.blend_type='MULTIPLY';blend.location=(-400,270)
    blend.inputs[0].default_value=1;blend.inputs[2].default_value=(*rec['color'],1)
    plug(tex.outputs['Color'],blend.inputs[1]);plug(blend.outputs[0],p.inputs['Base Color'])
    if rec['clip'] or rec['opacity']<1:
        test=tree.nodes.new('ShaderNodeMath');test.operation='GREATER_THAN' if rec['clip'] else 'MULTIPLY'
        test.location=(-400,40);test.inputs[1].default_value=rec['clip'] or rec['opacity']
        plug(tex.outputs['Alpha'],test.inputs[0]);plug(test.outputs[0],p.inputs['Alpha'])
    elif images[tx].size[0]>600:
        bump=tree.nodes.new('ShaderNodeBump');bump.location=(-380,-120)
        bump.inputs['Strength'].default_value=.33;bump.inputs['Distance'].default_value=.057
        plug(tex.outputs[0],bump.inputs['Height']);plug(bump.outputs[0],p.inputs['Normal'])

def make(name,cat,vs,fs,mi,uv,sl,origin):
    data=bpy.data.meshes.new(name)
    data.from_pydata(vs,[],fs);data.update()
    for key in sl:data.materials.append(mats[key])
    data.polygons.foreach_set('material_index',mi)
    if uv:
        layer=data.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv',[c for f in fs for i in f for c in uv[i]])
    if origin is None:
        lo=[min(t[i] for t in vs) for i in range(3)]
        hi=[max(t[i] for t in vs) for i in range(3)]
        origin=((lo[0]+hi[0])*.5,(lo[1]+hi[1])*.5,lo[2])
    if any(origin):data.transform(Matrix.Translation(-Vector(origin)))
    obj=bpy.data.objects.new(name,data)
    coll[cat].objects.link(obj)
    obj.location=origin
    return obj

def quat(q):return Quaternion((q[3],q[0],q[1],q[2])).normalized()
gear={d['label']:d for d in src['gear']}
weapon_names={'Sword':'直剑','Shield':'鸢盾','Lance':'长枪','Gauntlet':'拳甲','Bow':'长弓','Flute':'兽笛','Flask':'药瓶','Lyre':'七弦琴','Hammer':'锻锤','Pan':'煎锅','Shears':'剪刀','Rod':'钓竿'}
for key,records in src['objects'].items():
    cat,name=key.split('/')
    vs=[];fs=[];uv=[];mi=[];sl=[]
    for geo,mat,xf in records:
        data=src['geo'][str(geo)]
        if mat not in sl:sl.append(mat)
        prev=len(vs);p=data['p']
        for x,y,z in zip(p[::3],p[1::3],p[2::3]):
            a,b,c=[xf[i]*x+xf[i+4]*y+xf[i+8]*z+xf[i+12] for i in (0,1,2)]
            vs.append((a,b,c) if cat=='Weapons' else (a,-c,b))
        u=data['uv']
        uv.extend(list(zip(u[::2],u[1::2])) if u else [(0,0)]*(len(p)//3))
        indices=data['i'] or list(range(len(p)//3))
        slot=sl.index(mat)
        for a,b,c in zip(indices[::3],indices[1::3],indices[2::3]):
            if a!=b and b!=c and a!=c:
                fs.append((prev+a,prev+b,prev+c));mi.append(slot)
    if cat=='Weapons':
        g=gear[key];kind=name.split()[0]
        ob=make(name+' · '+weapon_names[kind],'Hero' if kind=='Sword' else cat,vs,fs,mi,uv,sl,(0,0,0))
        # Blender bone parents use the tail. The captured grip coordinates use the head.
        ob.parent=arm;ob.parent_type='BONE';ob.parent_bone=g['side'];ob.rotation_mode='QUATERNION'
        ob.location=Vector(g['p'])-Vector((0,arm.data.bones[g['side']].length,0))
        ob.rotation_quaternion=quat(g['q'])
        if kind=='Sword':sword=ob
        else:ob.hide_render=True;ob.hide_set(True)
    else:
        ob=make(name,cat,vs,fs,mi,uv,sl,None)
        if name=='Snow fox':ob.location=(-.025,-7.27,.019);ob.rotation_euler.z=-.32
        if name.startswith(('Snow fox','Crystal')): 
            for f in ob.data.polygons:f.use_smooth=True
# Blender rest axes match game local axes. Bake local transforms, keeping the rig editable.
for f,sample in enumerate(src['frames'],start=1):
    for name,q in zip(src['bones'],sample['q']):
        pb=arm.pose.bones[name];pb.rotation_mode='QUATERNION'
        pb.rotation_quaternion=quat(q)
        pb.keyframe_insert(data_path='rotation_quaternion',frame=f,group=name)
    eyes=arm.pose.bones['Lids']
    eyes.location.z=sample['lidDepth']
    eyes.keyframe_insert(data_path='location',frame=f,group='Lids')
    eyes.scale.y=sample['blink']
    eyes.keyframe_insert(data_path='scale',frame=f,group='Lids')
    hips=arm.pose.bones['Hips']
    hips.location.y=sample['h']-.89
    hips.keyframe_insert(data_path='location',frame=f,group='Hips')
    sword.rotation_quaternion=quat(sample['sword'])
    sword.keyframe_insert(data_path='rotation_quaternion',frame=f)
for ob,title in [(arm,'Aster · Idle Run Slashes'),(sword,'Blade · Grip')]:
    act=ob.animation_data.action;act.name=title
    for curve in act.fcurves:
        for pt in curve.keyframe_points:pt.interpolation='LINEAR'
for f,name in [(1,'待机 | Idle'),(37,'原地跑 | Run'),(94,'收步 | Stop'),(101,'挥剑一 | Slash'),(116,'挥剑二 | Return'),(131,'回正 | Rest')]:
    scene.timeline_markers.new(name,frame=f)
# Lake surface with a procedural wave normal. Background follows game cylindrical UV mapping.
lake,bs=material('Lake · 湖水',(.035,.361,.409))
bs.inputs['Roughness'].default_value=.195;bs.inputs['Metallic'].default_value=.23
nt=lake.node_tree;noise=nt.nodes.new('ShaderNodeTexNoise');noise.location=(-700,0)
noise.inputs['Scale'].default_value=640;noise.inputs['Detail'].default_value=4
bump=nt.nodes.new('ShaderNodeBump');bump.location=(-365,0)
bump.inputs['Strength'].default_value=.25;bump.inputs['Distance'].default_value=.087
nt.links.new(noise.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs[0],bs.inputs['Normal'])
mats['lake']=lake
make('Lake','Lake',[(-150,-150,-.78),(150,-150,-.78),(150,150,-.78),(-150,150,-.78)],[(0,1,2,3)],[0],[],['lake'],(0,0,0))
sky,bs=material('Distant lake · 远山',(.22,.45,.77));mats['sky']=sky
nt=sky.node_tree;tex=nt.nodes.new('ShaderNodeTexImage');tex.location=(-540,0);tex.image=load('lake.jpg');tex.extension='EXTEND'
em=nt.nodes.new('ShaderNodeEmission');em.location=(-130,0);em.inputs[1].default_value=1.22
nt.links.new(tex.outputs['Color'],em.inputs['Color']);nt.links.new(em.outputs[0],nt.nodes.get('Material Output').inputs[0])
nt.nodes.remove(bs)
vs=[];fs=[];uv=[]
for i in range(321):
    a=2*pi*(i/320-.5);u=a/2.22+.68
    if u>1:u=1-(u-1)*.82
    if u<0:u=-u*.72
    for z in (-25,190):
        vs.append((136*sin(a),136*cos(a)-7,z));uv.append((u,.256+z/108))
    if i:fs.append((2*i-2,2*i,2*i+1,2*i-1))
env=make('Panorama · 远景筒','Lake',vs,fs,[0]*len(fs),uv,['sky'],(0,0,0))
env.visible_shadow=False;env.visible_diffuse=False;env.display_type='TEXTURED'
env.data.materials[0].cycles.emission_sampling='NONE'
# Camera views are not bound to timeline markers, so switching is safe in playback.
def camera(name,pos,look,lens):
    data=bpy.data.cameras.new(name);data.lens=lens;data.clip_end=450;data.passepartout_alpha=1
    o=bpy.data.objects.new(name,data);coll['Light'].objects.link(o);o.location=pos
    o.rotation_euler=(Vector(look)-o.location).to_track_quat('-Z','Y').to_euler()
    return o
scene.camera=camera('Camera 01 · 旅人与雪狐',(-.45,-11.62,.91),(-.45,-7.5,1.405),25)
camera('Camera 02 · 俯瞰街区',(28,-46,37),(0,3,1),42)
portrait=camera('Camera 03 · 角色近景',(-1.137,-9.19,1.054),(-1.404,-7.51,1.442),46)
portrait.data.dof.use_dof=True
portrait.data.dof.focus_distance=(portrait.location-Vector((-1.55,-7.588,1.56))).length
portrait.data.dof.aperture_fstop=5.3
portrait.data.dof.aperture_blades=8
def light(name,kind,loc,dst,power,colour,size):
    d=bpy.data.lights.new(name,kind);d.energy=power;d.color=colour
    o=bpy.data.objects.new(name,d);coll['Light'].objects.link(o)
    o.location=loc;o.rotation_euler=(Vector(dst)-o.location).to_track_quat('-Z','Y').to_euler()
    if kind=='SUN':d.angle=size
    else:d.shape='DISK';d.size=size
light('Day sun','SUN',(19,-12,26),(0,0,0),3.15,(1,.895,.74),.125)
light('Soft bounce','AREA',(-4,-10,4),(-1.55,-7.5,1),135,(.76,.88,1),4.7)
light('Amber rim','AREA',(-.4,-5.3,3.4),(-1.55,-7.5,1),177,(1,.74,.43),2.5)
info=bpy.data.texts.new('START · 打开说明')
info.write("""钟湾镇 · 晨钟试炼 / Skybell
空格播放 144 帧，时间轴已有待机、原地跑、停步和挥剑标记。
选中 Aster 后进入姿态模式编辑。LockL、LockR 和 Nape 驱动发束，Lids 控制眨眼。直剑附着 GripR，雪狐与晶灵是静态模型。
11 号集合中的其他装备默认隐藏。若要替换，请关闭直剑并开启目标物件的眼睛及相机图标。
01 旅人，02 晶灵与雪狐，03 广场与桥，04 钟楼，05 临街房屋，06 工坊，07 植物，08 远处建筑。
选择相机并按 Ctrl + 数字键盘 0 切换。F12 渲染，全部纹理已打包。
远山与悬岛是背景筒。水面和光照按 Blender 重新制作。
编辑不自动回写浏览器运行时，重新构建请另存副本。""")
for o in bpy.context.selected_objects:o.select_set(False)
bpy.context.view_layer.objects.active=arm
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active;sp.clip_end=500;sp.clip_start=.03
            sp.region_3d.view_perspective='CAMERA'
            sp.region_3d.view_camera_zoom=13
            sp.overlay.show_overlays=False
            sp.shading.type='SOLID';sp.shading.color_type='MATERIAL'
            sp.shading.show_cavity=True
scene.frame_set(1);bpy.context.view_layer.update()
assert len(arm.data.bones)==len(src['bones'])==24 and len(src['frames'])==144
assert all(i.packed_file for i in bpy.data.images if i.source=='FILE')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True,relative_remap=False)
print('SAVED',dest, len(scene.objects),'objects')
