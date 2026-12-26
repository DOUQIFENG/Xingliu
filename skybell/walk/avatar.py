"""Blender 4.3+ character source. Build in background, coordinates are game XYZ, Y up."""
import bpy, math, os, random
from math import sin,cos,pi,sqrt
from mathutils import Vector
from pathlib import Path
base=Path(__file__).parent/'assets'
assert bpy.app.background
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(41)
def vec(p):return (p[0],-p[2],p[1])
arm=bpy.data.armatures.new("Aster")
obj=bpy.data.objects.new("Aster",arm)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(n,p,parent=None,size=.08):
 b=arm.edit_bones.new(n);b.head=vec(p);b.tail=vec((p[0],p[1]+size,p[2]))
 if parent:b.parent=arm.edit_bones[parent]
bone('Hips',(0,.89,0))
bone('Chest',(0,1,0),'Hips',.31)
bone('Head',(0,1.43,0),'Chest',.28)
bone('Cloth',(0,1.34,-.12),'Chest')
for i in range(4):bone('Ribbon'+str(i),(-.072-.069*i,1.399-.062*i,-.133-.154*i),'Chest' if i==0 else 'Ribbon'+str(i-1))
for s,c in ((1,'L'),(-1,'R')):
 bone('Thigh'+c,(.102*s,.891,0),'Hips',.17)
 bone('Shin'+c,(.112*s,.483,.018),'Thigh'+c,.16)
 bone('Foot'+c,(.112*s,.105,-.018),'Shin'+c)
 bone('Arm'+c,(.202*s,1.305,0),'Chest',.15)
 bone('Fore'+c,(.256*s,1.046,.005),'Arm'+c,.14)
 bone('Grip'+c,(.284*s,.8,.072),'Fore'+c)
bpy.ops.object.mode_set(mode='OBJECT')
colours=dict(skin='ffd0ae',rose='ed9c87',ivory='fff0d6',white='fffdf4',fold='d5bda6',gold='edb14a',light='ffe090',copper='ab6331',blue='202e50',ink='121931',seam='415678',pants='27304a',shoe='653629',sole='2c2127',leather='925437',glove='2c2634',scarf='e9561d',trim='ff983a',hair='112d44',wave='20445d',sky='47788d',black='231c2b',brown='8c4927',iris='ec891f',tip='ffe192',lip='a44f49',pin='60ede4')
V=[];F=[];M=[];W=[]
def v(p,j):
 V.append(vec(p));W.append(j);return len(V)-1
def face(ids,m):
 F.append(ids);M.append(list(colours).index(m))
def rings(j,m,rows,n=14,cap=True):
 # row y, rx, rz, x, z; ordered bottom to top
 prev=None
 for row in rows:
  y,rx,rz,x,z=(list(row)+[0,0])[:5]
  ids=[v((x+rx*sin(a*2*pi/n),y,z+rz*cos(a*2*pi/n)),j) for a in range(n)]
  if prev:
   for k in range(n):face((prev[k-1],prev[k],ids[k],ids[k-1]),m)
  elif cap:face(ids[::-1],m)
  prev=ids
 if cap:face(prev,m)
def oval(j,m,p,r,n=12,h=7):
 x,y,z=p;a,b,c=r
 rings(j,m,[(y+b*sin(t),max(.0001,a*cos(t)),max(.0001,c*cos(t)),x,z) for t in [(i/h-.5)*pi for i in range(h+1)]],n)
def path(j,m,pts,r,n=7,wide=(1,0,0),flat=1):
 pts=[Vector(t) for t in pts];last=None
 for i,p in enumerate(pts):
  d=(pts[min(len(pts)-1,i+1)]-pts[max(0,i-1)]).normalized()
  ax=Vector(wide)
  if abs(d.dot(ax))>.96:ax=Vector((0,1,0))
  b=d.cross(ax).normalized();a=b.cross(d).normalized()
  rad=r[i] if isinstance(r,list) else r
  ring=[v(p+rad*(cos(k*2*pi/n)*a+flat*sin(k*2*pi/n)*b),j) for k in range(n)]
  if last:
   for k in range(n):face((last[k-1],last[k],ring[k],ring[k-1]),m)
  else:face(ring[::-1],m)
  last=ring
 face(last,m)
def strip(j,m,p,q,r=.004):path(j,m,[p,q],r)
def badge(j,x,y,z,k):
 for d in [-1,1]:
  path(j,'gold',[(x,y-k,z),(x+.026*k*d,y,z),(x,y+k,z)],[.001,k*.3,.001],4,flat=.18)
  path(j,'gold',[(x-k*.77,y,z),(x,y,z),(x+k*.77,y,z)],[.001,k*.22,.001],4,(0,1,0),.2)
 oval(j,'pin',(x,y,z),(.14*k,.15*k,.08*k))
H='Hips';T='Chest';N='Head'
rings(H,'pants',[(.833,.162,.094),(.88,.191,.131),(.955,.159,.104),(.99,.153,.104)],20)
rings(T,'ivory',[(.938,.17,.12),(.998,.155,.11),(1.049,.131,.098),(1.103,.141,.106),(1.206,.175,.139,0,.019),(1.259,.191,.139,0,.014),(1.319,.204,.114),(1.356,.126,.093),(1.38,.076,.075)],22)
rings(T,'skin',[(1.343,.068,.068),(1.497,.06,.057)])
for side,c in [(1,'L'),(-1,'R')]:
 s=side;j='Thigh'+c;k='Shin'+c;f='Foot'+c
 x=.112*s
 rings(j,'pants',[(.455,.066,.067,x,.016),(.506,.073,.078,x,.019),(.655,.098,.096,.111*s,.007),(.787,.106,.119,.102*s,-.004),(.86,.102,.112,.097*s),(.907,.088,.094,.094*s)],16)
 path(j,'seam',[(.177*s,.493,.02),(.213*s,.7,0),(.208*s,.838,0)],.004)
 oval(k,'pants',(x,.482,.016),(.068,.077,.071))
 rings(k,'shoe',[(.062,.06,.08,x,-.01),(.132,.067,.073,x,-.018),(.183,.057,.069,x,-.021),(.294,.07,.081,x,-.022),(.372,.082,.09,x,-.008),(.445,.079,.086,x,.004),(.477,.07,.075,x,.012)])
 for y,z,r in [(.145,-.019,.071),(.383,-.007,.087),(.432,.003,.09)]:
  rings(k,'leather',[(y-.017,r,r*1.13,x,z),(y+.017,r+.002,r*1.13,x,z)])
  oval(k,'gold',(x+s*r*.85,y,z+r*.58),(.012,.014,.01))
 rings(f,'sole',[(.009,.076,.14,x,.045),(.036,.081,.153,x,.047),(.045,.079,.15,x,.047)],16)
 rings(f,'shoe',[(.04,.08,.149,x,.046),(.078,.079,.147,x,.045),(.1,.073,.13,x,.037),(.135,.063,.082,x,-.01),(.159,.057,.061,x,-.016)],16)
 rings(f,'leather',[(.038,.081,.154,x,.047),(.051,.081,.154,x,.047)])
 a='Arm'+c;b='Fore'+c;g='Grip'+c
 oval(a,'ivory',(.2*s,1.277,0),(.082,.092,.095))
 rings(a,'ivory',[(1.041,.064,.067,.254*s,0),(1.082,.078,.082,.25*s,0),(1.1,.069,.073,.244*s,0),(1.146,.078,.073,.239*s,0),(1.274,.079,.085,.205*s,0)])
 rings(a,'fold',[(1.045,.075,.077,.255*s,0),(1.062,.082,.081,.254*s,0),(1.094,.08,.079,.249*s,0)])
 rings(a,'ivory',[(1.049,.079,.081,.255*s,0),(1.075,.083,.085,.25*s,0)])
 oval(a,'gold',(.323*s,1.066,.036),(.011,.011,.011))
 oval(b,'skin',(.256*s,1.043,.002),(.053,.054,.054))
 rings(b,'skin',[(.844,.036,.034,.28*s,.056),(.959,.052,.052,.267*s,.025),(1.041,.054,.055,.256*s,.006)])
 rings(b,'glove',[(.794,.044,.043,.284*s,.072),(.901,.05,.049,.275*s,.043)])
 for yy,zz in [(.885,.047),(.81,.07)]:rings(b,'leather',[(yy-.01,.055,.053,.279*s,zz),(yy+.01,.056,.054,.279*s,zz)])
 oval(g,'glove',(.284*s,.767,.081),(.043,.064,.055))
 for t in range(4):oval(g,'skin',(.277*s,.723+.003*t,.053+t*.019),(.029,.022,.011),8,5)
 oval(g,'skin',(.252*s,.765,.114),(.019,.032,.019))
 path(T,'blue',[(.125*s,.97,.074),(.126*s,1.079,.056),(.16*s,1.214,.08),(.163*s,1.31,.062)],[.035,.023,.032,.04],8,(0,0,1),.55)
for y,z in [(1.07,.107),(1.14,.132),(1.21,.162),(1.27,.154)]:oval(T,'gold',(0,y,z),(.008,.009,.006))
rings(H,'leather',[(.927,.181,.127),(.984,.172,.121)],20)
rings(H,'sole',[(.935,.183,.13),(.97,.178,.125)],20)
oval(H,'gold',(0,.952,.131),(.037,.031,.008))
oval(H,'leather',(-.132,.943,-.078),(.072,.071,.054))
oval(H,'gold',(-.132,.941,-.132),(.01,.012,.006))
# Navy shoulder-cloak with embroidered edge and compass
rings(T,'blue',[(1.248,.276,.169,0,-.018),(1.315,.262,.153),(1.355,.195,.113),(1.394,.09,.081)],24)
rings(T,'gold',[(1.246,.276,.17,0,-.018),(1.255,.277,.17,0,-.018)],24)
badge(T,.112,1.284,.146,.036)
def cape(m,v0,v1):
 rows=[]
 for f in [v0,v1]:
  ids=[]
  for i in range(15):
   t=i/7-1
   ids.append(v((.251*t-.044*f,1.326-f*(.315-.117*abs(t)**1.4),-.155-.074*f+.081*t*t+.008*cos(t*11)*f),'Cloth'))
  rows.append(ids)
 for i in range(14):face((rows[0][i],rows[0][i+1],rows[1][i+1],rows[1][i]),m)
cape('blue',0,.967);cape('gold',.967,1);badge('Cloth',-.018,1.157,-.211,.079)
rings(T,'scarf',[(1.318,.128,.12),(1.34,.16,.135),(1.375,.151,.141),(1.411,.122,.112),(1.425,.108,.094)],22)
rings(T,'trim',[(1.367,.151,.142),(1.375,.153,.144)],22)
for q in range(2):
 for i in range(4-q):
  j='Ribbon'+str(i);x=-.072-.069*i;y=1.399-.062*i;z=-.133-.154*i
  p=Vector((x-q*.047,y+q*.022*i,z));d=Vector((-.069,-.062+q*.022,-.154))
  path(j,'scarf',[p-d*.055,p+d*.5,p+d*1.05],[.056-q*.018,.056-q*.018,.055-q*.019],8,(.2,1,0),.16)
  if i==3-q:path(j,'trim',[p+d*.82,p+d*.93],.058-q*.017,8,(.2,1,0),.17)
# Head sculpt: a narrow chin, large warm irises with layered catchlights
rings(N,'skin',[(1.429,.021,.032,0,.083),(1.447,.066,.069,0,.06),(1.486,.108,.107,0,.034),(1.53,.136,.127,0,.017),(1.566,.144,.138,0,.006),(1.614,.147,.141),(1.68,.13,.133),(1.726,.078,.088),(1.736,.02,.023)],32)
for s in (-1,1):
 oval(N,'skin',(.137*s,1.533,.002),(.026,.045,.022))
 oval(N,'gold',(.142*s,1.496,.018),(.008,.013,.008))
 x=.059*s
 oval(N,'white',(x,1.551,.132),(.042,.034,.013),20,10)
 oval(N,'black',(x,1.552,.145),(.025,.034,.005),16,9)
 oval(N,'brown',(x,1.55,.15),(.022,.03,.004))
 oval(N,'iris',(x,1.543,.153),(.02,.022,.003))
 oval(N,'black',(x,1.555,.155),(.012,.021,.002))
 oval(N,'white',(x-.009,1.566,.158),(.007,.007,.002))
 oval(N,'tip',(x+.006,1.532,.158),(.005,.003,.002))
 path(N,'black',[(s*.019,1.562,.145),(s*.038,1.579,.15),(s*.067,1.584,.15),(s*.092,1.574,.141),(s*.111,1.582,.127)],[.001,.004,.006,.006,.0001])
 path(N,'hair',[(.028*s,1.598,.142),(.063*s,1.605,.134),(.099*s,1.602,.114)],[.002,.004,.001])
 path(N,'rose',[(.088*s,1.512,.113),(.099*s,1.513,.105)],.0025)
oval(N,'skin',(0,1.514,.144),(.009,.009,.009))
path(N,'lip',[(-.022,1.483,.138),(-.007,1.479,.14),(.009,1.479,.14),(.023,1.484,.138)],[.001,.002,.002,.001])
# Sculpted layered bob. Short front bangs leave both eyes visible.
oval(N,'hair',(0,1.609,-.043),(.172,.165,.153),24,16)
oval(N,'hair',(0,1.527,-.081),(.164,.144,.118),20,12)
for i in range(22):
 t=.77+(2*pi-1.54)*i/21
 def pt(radius,y,offset=0):return (sin(t+offset)*radius,y,cos(t+offset)*radius-.021)
 h=1.375+random.uniform(-.045,.065)
 ar=[pt(.036,1.767),pt(.14,1.705,.03),pt(.181,1.6),pt(.182,1.505,-.07),pt(.176,h+.045,-.115),pt(.21,h,-.2)]
 path(N,'hair' if i%3==0 else 'wave',ar,[.029,.05,.048,.041,.029,.0003],9,(cos(t),0,-sin(t)),.42)
 if i%2: path(N,'sky',[pt(.17,1.682),pt(.189,1.649),pt(.201,1.61)],[.001,.008,.001],6,(cos(t),0,-sin(t)),.3)
for i in range(9):
 t=(i-4)/4
 x=t*.145;h=1.606-.026*abs(t)+.01*sin(8*t)
 if abs(i-4)==4:h=1.478
 if i==4:h=1.55
 path(N,'wave' if i%2 else 'hair',[(.024,1.765,.009),(x*.75+.016,1.715,.12-abs(x)*.16),(x,1.659,.16-abs(x)*.21),(x,1.621,.164-abs(x)**2*2.1),(x-.013,h,.175-abs(x)**2*2.5)],[.02,.047,.041,.027,.0003],9,(1,0,0),.4)
path(N,'hair',[(0,1.748,0),(.033,1.8,-.02),(.08,1.814,-.039),(.097,1.791,-.051)],[.008,.006,.004,.0003])
path(N,'gold',[(.154,1.653,.106),(.146,1.626,.119),(.13,1.62,.138),(.119,1.637,.146),(.119,1.649,.144)],[.002,.009,.01,.007,.001])
mesh=bpy.data.meshes.new('Traveler')
mesh.from_pydata(V,[],F);mesh.validate();mesh.update()
body=bpy.data.objects.new('Traveler',mesh);bpy.context.collection.objects.link(body)
for name,c in colours.items():
 mat=bpy.data.materials.new(name);mat.use_nodes=True
 p=mat.node_tree.nodes.get('Principled BSDF')
 mat.diffuse_color=tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
 p.inputs['Base Color'].default_value=mat.diffuse_color;p.inputs['Roughness'].default_value=.72
 mesh.materials.append(mat)
assert len(mesh.polygons)==len(M)
for poly,m in zip(mesh.polygons,M):poly.material_index=m;poly.use_smooth=len(poly.vertices)<=4
for b in arm.bones:
 vg=body.vertex_groups.new(name=b.name);indices=[i for i,k in enumerate(W) if k==b.name];assert len(indices)>0
 vg.add(indices,1.0,'REPLACE')
body.parent=obj
mod=body.modifiers.new('Rig','ARMATURE');mod.object=obj
obj.show_in_front=True;arm.display_type='STICK'
bpy.context.scene.render.fps=60
bpy.context.preferences.filepaths.save_version=0
print(len(V),'vertices',len(arm.bones),'bones')
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Aster.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(base/'Aster.glb'),export_format='GLB',export_yup=True,export_animations=False,export_skins=True)
