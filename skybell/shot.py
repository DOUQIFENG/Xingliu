"""Generate an editable Blender camera reference. Run from a separate background instance.
blender --background --factory-startup --python-exit-code 1 --python shot.py
"""
from pathlib import Path
from math import pi
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "Skybell-Reference.blend"
if not bpy.app.background:
    raise RuntimeError("Use the background command above in a new process.")
if OUT.exists():
    raise FileExistsError(f"Move the previous build first: {OUT}")
bpy.ops.wm.read_factory_settings(use_empty=True)
W, H = 1672, 941
# Values are look-development assumptions, not camera metadata or measured geography.
F = W * 35 / 36
HORIZON = 398
D = F * 1.72 / (840 - 36)
EYE = (840 - HORIZON) * D / F
X = (W / 2 - 381) * D / F

def at(u, v, depth=D):
    """Back-project art coordinates at a chosen forward distance in metres."""
    return Vector((X+(u-W/2)*depth/F, depth-D, EYE+(HORIZON-v)*depth/F))

def add(coll, name, data=None, loc=(0,0,0)):
    ob=bpy.data.objects.new(name, data)
    coll.objects.link(ob)
    ob.location=loc
    return ob

pose=bpy.data.collections.new("01 · Pose guides")
place=bpy.data.collections.new("02 · World guides")
assets=bpy.data.collections.new("03 · Shared models (empty)")
def guide(coll,name,points,edges):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([at(*p) for p in points],edges,[])
    mesh.update()
    ob=add(coll,name,mesh)
    ob.hide_render=True
    ob.display_type='WIRE'
    ob.show_in_front=True
    ob.color=(1,0.62,0.16,1)
    return ob

def line(coll,name,*points):
    guide(coll,name,points,[(i,i+1) for i in range(len(points)-1)])

def mark(coll,name,point):
    ob=add(coll,name,None,at(*point))
    ob.empty_display_type='CIRCLE'
    ob.rotation_euler.x=pi/2
    ob.empty_display_size=0.012*(point[2] if len(point)==3 else D)
    ob.hide_render=True
    ob['source_xy']=[point[0],point[1]]
    return ob

guide(pose,'Gesture · reference only',[
    (396,41),(400,102),(388,165),(378,222),(387,349),(391,393),
    (329,233,D+.09),(318,326,D+.12),(294,409,D+.11),(292,453,D+.1),
    (449,202,D-.08),(480,322,D-.1),(508,405,D-.1),(514,458,D-.1),
    (359,398,D+.02),(319,602,D+.11),(278,791,D+.18),(286,820,EYE*F/(820-HORIZON)),
    (429,395,D-.04),(418,610,D-.08),(393,817,D-.09),(409,849,EYE*F/(849-HORIZON))],
    [(i,i+1) for i in range(5)]+[(3,6),(3,10),(5,14),(5,18)]+
    [(i,i+1) for start in (6,10,14,18) for i in range(start,start+3)])
line(pose,'Scabbard',(443,347,D-.11),(427,387,D-.12),(333,616,D-.16))
line(pose,'Guard',(403,377,D-.12),(426,388,D-.12),(454,390,D-.12))
line(pose,'Scarf · upper',(405,169),(253,232),(78,199),(37,210))
line(pose,'Scarf · lower',(360,185),(232,279),(77,290),(38,341))
mark(pose,'Gaze',(418,109))
mark(pose,'Root',(381,840))
mark(pose,'Pommel',(443,347,D-.11))
line(place,'Bell tower',(1394,482,180),(1398,273,180),(1445,131,180),(1490,271,180),(1499,482,180))
mark(place,'Clock',(1436,389,180))
line(place,'Bridge',(1092,471,215),(1231,450,216),(1394,449,196))
line(place,'Floating island',(840,118,1400),(1105,53,1400),(1399,131,1400),(1199,264,1400),(840,118,1400))
line(place,'Arch',(1173,65,1400),(1174,42,1400),(1189,26,1400),(1211,25,1400),(1227,43,1400),(1227,71,1400))
mark(place,'Arch crown',(1199,26,1400))
line(place,'Parapet',(536,515,7),(770,600,5.7),(1167,668,3.5),(1672,738,2.7))

def lamp(coll,name,kind,xyz,color,strength,target):
    data=bpy.data.lights.new(name,kind)
    data.energy=strength
    data.color=color
    if kind=='SUN':data.angle=0.105
    else:data.shadow_soft_size=.38
    ob=add(coll,name,data,xyz)
    ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()

for i,(name,filename) in enumerate([('A · Day','A-day.png'),('B · Dusk','B-dusk.png')]):
    scene=bpy.context.scene if not i else bpy.data.scenes.new(name)
    scene.name=name
    scene.unit_settings.system='METRIC'
    scene.render.resolution_x=W
    scene.render.resolution_y=H
    scene.render.resolution_percentage=100
    scene.view_settings.view_transform='Standard'
    world=bpy.data.worlds.new(name)
    world.use_nodes=True
    bg=world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value=(.56,.75,1,1) if not i else (.12,.25,.63,1)
    bg.inputs[1].default_value=.65 if not i else .35
    scene.world=world
    for coll in [pose,place,assets]:scene.collection.children.link(coll)
    for coll in [pose,place]:scene.view_layers[0].layer_collection.children[coll.name].hide_viewport=True
    env=bpy.data.collections.new(name+' · Camera + light')
    scene.collection.children.link(env)
    data=bpy.data.cameras.new(name)
    data.sensor_fit='HORIZONTAL'
    data.lens=35
    data.sensor_width=36
    data.shift_y=(HORIZON-H/2)/W
    data.clip_end=4000
    cam=add(env,name,data,(X,-D,EYE))
    cam.rotation_euler.x=pi/2
    scene.camera=cam
    data.show_background_images=True
    data.passepartout_alpha=1
    plate=data.background_images.new()
    img=bpy.data.images.load(str(ROOT/'art'/filename))
    assert tuple(img.size)==(W,H)
    img.pack()
    img.filepath='//art/'+filename
    plate.image=img
    plate.alpha=1
    plate.display_depth='BACK'
    plate.frame_method='FIT'
    if i:
        lamp(env,'Blue sky','SUN',(2,3,4),(.31,.53,1),1.2,(0,0,0))
        lamp(env,'Amber lantern','POINT',(-1.25,-.55,1.8),(1,.36,.09),82,(0,0,1))
    else:
        lamp(env,'Morning sun','SUN',(4,5,6),(1,.88,.70),3.6,(0,0,0))
    scene.view_layers[0].update()
    for obj in list(pose.objects)+list(place.objects):
        if 'source_xy' in obj:
            x,y=obj['source_xy']
            uv=world_to_camera_view(scene,cam,obj.matrix_world.translation)
            assert abs(x-uv.x*W)<.01 and abs(y-(1-uv.y)*H)<.01,(name,obj.name,uv)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active
            sp.clip_end=4000
            sp.overlay.show_floor=False
            sp.overlay.show_axis_x=False
            sp.overlay.show_axis_y=False
            sp.overlay.show_cursor=False
            sp.overlay.show_extras=True
            sp.region_3d.view_perspective='CAMERA'
            sp.region_3d.view_camera_zoom=12
            sp.shading.wireframe_color_type='OBJECT'
            sp.shading.type='WIREFRAME'
info=bpy.data.texts.new('READ ME')
info.write("""SKYBELL | Composition reference only
Switch between A and B in the Scene selector. Numpad 0 returns to the camera.
Enable the eyes for 01 / 02 to see matching pose and location guides.
03 is the shared collection for new models. The lights are a starting point.
The painted plates are camera backgrounds only. There are no finished meshes,
animation rigs or renderable character/environment assets in this file.""")
bpy.ops.wm.save_as_mainfile(filepath=str(OUT),compress=True,relative_remap=False)
