"""Build Aster, the Skybell traveler. Coordinates here are Y up, +Z forward."""
import bpy,math,random
from math import pi,sin,cos,sqrt,exp
from mathutils import Vector
from pathlib import Path
assert bpy.app.background
base=Path(__file__).parent/'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(385)
TAU=2*pi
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
H,T,N,C,E='Hips','Chest','Head','Cloth','Lids'
bone(H,(0,.89,0));bone(T,(0,1,0),H,.31);bone(N,(0,1.432,0),T,.27)
bone(C,(0,1.34,-.12),T);bone(E,(0,1.537,.115),N,.032)
for s,c in [(1,'L'),(-1,'R')]:
 bone('Lock'+c,(.113*s,1.587,.0355),N)
 bone('Thigh'+c,(.087*s,.89,0),H,.18)
 bone('Shin'+c,(.091*s,.487,.01),'Thigh'+c,.16)
 bone('Foot'+c,(.091*s,.094,-.018),'Shin'+c)
 bone('Arm'+c,(.169*s,1.31,0),T,.15)
 bone('Fore'+c,(.212*s,1.05,-.003),'Arm'+c,.14)
 bone('Grip'+c,(.239*s,.797,.049),'Fore'+c)
bone('Nape',(0,1.564,-.103),N)
for i in range(4):bone('Ribbon'+str(i),(-.068-.059*i,1.39-.051*i,-.129-.179*i),T if i==0 else 'Ribbon'+str(i-1))
bpy.ops.object.mode_set(mode='OBJECT')
# Distinct dye / metal and ink materials keep the artwork editable in the DCC.
palette=dict(skin='ffdbbf',shadow='ed9a84',blush='f9b699',lip='9d4840',sclera='fffaf2',liner='351f29',umber='7a3721',honey='dc7620',sunlit='ffcc49',spark='fffef8',hair='0b1d31',ocean='10344d',wave='164962',tuft='2b6179',glint='5f97a4',ink='101929',blue='1a3153',seam='38567c',deep='131c31',leg='222a40',ivory='ffedd4',fold='cfad96',porcelain='fff8e9',scarf='d54818',silk='ff762e',rust='9f2b14',gold='ecac51',light='ffdf84',bronze='a96129',jewel='46d9ce',hide='582d24',saddle='87442a',edge='bd6935',sole='291d24',glove='322536')
keys=list(palette);V=[];F=[];M=[];weights=[];flat=[]
def v(p,j):
 V.append(vec(p));weights.append(j if isinstance(j,dict) else {j:1});return len(V)-1
def face(ids,m,smooth=True):
 F.append(tuple(ids));M.append(keys.index(m));flat.append(not smooth)
def mix(a,b,x):
 if x<=0:return a
 if x>=1:return b
 return {a:1-x,b:x}
def addrow(pr,cur,m,close=True,rev=False):
 if pr:
  for j in range(0 if close else 1,len(cur)):
   q=[pr[j-1],pr[j],cur[j],cur[j-1]]
   face(q[::-1] if rev else q,m)
def spline(rows,k=3):
 rows=[tuple(a) for a in rows];out=[]
 for i in range(len(rows)-1):
  a,b,c,d=rows[max(i-1,0)],rows[i],rows[i+1],rows[min(i+2,len(rows)-1)]
  for h in range(k):
   t=h/k
   out.append(tuple(.5*(2*y+(-x+z)*t+(2*x-5*y+4*z-w)*t*t+(-x+3*y-3*z+w)*t**3) for x,y,z,w in zip(a,b,c,d)))
 return out+[rows[-1]]
def interp(rows,y):
 y=min(rows[-1][0],max(rows[0][0],y))
 for a,b in zip(rows,rows[1:]):
  if y<=b[0]:
   f=(y-a[0])/(b[0]-a[0]);return tuple(x+(z-x)*f for x,z in zip(a[1:],b[1:]))
 return rows[-1][1:]
def shell(j,m,rows,n=20,rounds=1,func=None,cap=True):
 prev=None; rr=[tuple((list(q)+[0,0])[:5]) for q in rows]
 for y,rx,rz,x,z in (spline(rr,rounds) if rounds>1 else rr):
  ids=[]
  for i in range(n):
   a=i*TAU/n;p=(x+max(rx,.00005)*sin(a),y,z+max(rz,.00005)*cos(a))
   if func:p=func(*p,a)
   ids.append(v(p,j(y) if callable(j) else j))
  if not prev and cap:face(ids[::-1],m,False)
  addrow(prev,ids,m);prev=ids
 if cap:face(prev,m,False)
def gem(j,m,p,r,n=10,h=5):
 x,y,z=p;rx,ry,rz=r
 shell(j,m,[(y+ry*sin(t),rx*cos(t),rz*cos(t),x,z) for t in [(i/h-.5)*pi for i in range(h+1)]],n)
def strand(j,m,rows,n=7,width=(1,0,0),thin=1,k=1):
 # smoothly transported cross section without flips
 prev=None;ax=Vector(width);rr=spline(rows,k) if k>1 else rows
 for i,row in enumerate(rr):
  d=(Vector(rr[min(i+1,len(rr)-1)][:3])-Vector(rr[max(0,i-1)][:3])).normalized()
  if abs(d.dot(ax.normalized()))>.97:ax=d.orthogonal()
  b=d.cross(ax).normalized();ax=b.cross(d).normalized()
  r=max(.00012,row[3]);p=Vector(row[:3]);h=j(i/(len(rr)-1)) if callable(j) else j
  cur=[v(p+r*(cos(l*TAU/n)*ax+thin*sin(l*TAU/n)*b),h) for l in range(n)]
  if not prev:face(cur[::-1],m,False)
  addrow(prev,cur,m);prev=cur
 face(prev,m,False)
def cord(j,m,path,r=.002,n=5,k=1):
 strand(j,m,[(*p,r) for p in path],n,k=k)
def polygon(j,m,pts):
 face([v(p,j) for p in pts],m,False)
def circ(j,m,p,r,w=.002,n=32):
 x,y,z=p;cord(j,m,[(x+r*cos(i*TAU/n),y+r*sin(i*TAU/n),z) for i in range(n+1)],w)
def compass(j,x,y,z,r,side=1):
 circ(j,'gold',(x,y,z),r*.59,r*.039,28)
 for i in range(8):
  a=i*pi/4;rx=sin(a);ry=cos(a);length=r*(1 if i%2==0 else .59)
  for t in (-1,1):
   z1=z+side*.001
   polygon(j,'light' if t>0 else 'gold',[(x,y,z1+side*.006),(x+length*rx,y+length*ry,z1),(x+length*(.19*rx+.18*t*ry),y+length*(.19*ry-.18*t*rx),z1)])
 gem(j,'jewel',(x,y,z+side*.007),(.16*r,.16*r,.005))
# Sculpted forehead, cheek, chin and nose bridge. Surface coordinates are shared by the eyelids.
profile=spline([(1.432,.006,.015,.080),(1.439,.028,.037,.066),(1.452,.054,.061,.051),(1.472,.083,.087,.036),(1.496,.104,.106,.021),(1.525,.116,.117,.010),(1.557,.122,.126,.001),(1.59,.125,.132,-.005),(1.629,.122,.128,-.009),(1.668,.099,.108,-.014),(1.698,.054,.068,-.016),(1.71,.006,.012,-.014)],3)
def nose(x,y):return .0152*exp(-(x/.011)**2-((y-1.509)/.011)**2)+.0042*exp(-(x/.013)**2-((y-1.528)/.027)**2)
def zface(x,y):
 rx,rz,z=interp(profile,y);return z+rz*sqrt(max(0,1-(x/rx)**2))+nose(x,y)
shell(N,'skin',[(y,rx,rz,0,z) for y,rx,rz,z in profile],72,func=lambda x,y,z,a:(x,y,z+(nose(x,y) if cos(a)>0 else 0)))
def line(j,m,ps,depth,k=3):
 points=spline(ps,k)
 strand(j,m,[(x,y,zface(x,y)+depth,max(.00008,r)) for x,y,r in points],6,width=(0,1,0),thin=.53)
def ellipse(j,m,x,y,rx,ry,z,turn=0,n=20):
 center=v((x,y,zface(x,y)+z),j);ids=[]
 for i in range(n):
  a=i*TAU/n
  u=x+cos(a)*rx*cos(turn)-sin(a)*ry*sin(turn);w=y+sin(a)*ry*cos(turn)+cos(a)*rx*sin(turn)
  ids.append(v((u,w,zface(u,w)+z),j))
 for i in range(n):face([center,ids[i-1],ids[i]],m)
for s in [-1,1]:
 # An ink line beneath the sclera becomes visible as the lids retract.
 line(N,'liner',[(s*x,y,d) for x,y,d in [(.024,1.545,.0002),(.047,1.541,.00119),(.063,1.541,.00156),(.079,1.545,.00162),(.085,1.548,.00023)]],.00065)
 gem(N,'skin',(.119*s,1.529,-.003),(.017,.028,.017),12,7)
 gem(N,'gold',(.126*s,1.503,.004),(.008,.009,.007))
 gem(N,'jewel',(.126*s,1.485,.004),(.004,.012,.004),6,5)
 # A curved almond shape and amber iris with an intentionally shaded upper rim.
 sh=[(.019,1.544,1.544),(.027,1.555,1.535),(.041,1.563,1.528),(.059,1.566,1.527),(.074,1.565,1.532),(.086,1.559,1.543),(.09,1.555,1.555)]
 def eyelid(x):
  return interp(sh,x)
 def eye_fill(m,left,right,z,border=None,n=32):
  prev=None
  for k in range(n+1):
   x=left+(right-left)*k/n
   hi,lo=eyelid(x)
   if border:
    u,w=border(x);hi=min(hi,u);lo=max(lo,w)
   if hi<lo:prev=None;continue
   ids=[v((s*x,y,zface(s*x,y)+z),E) for y in (lo,hi)]
   addrow(prev,ids,m,False,s==1);prev=ids
 eye_fill('sclera',.019,.09,.0011)
 for j,(m,rx,ry,u) in enumerate([('liner',.0194,.0232,1.5495),('umber',.0174,.0211,1.549),('honey',.0166,.017,1.544),('sunlit',.0134,.01,1.538)]):
  def section(x):
   h=ry*max(0,1-((x-.053)/rx)**2)**.5
   return (u+h,u-h)
  eye_fill(m,.053-rx,.053+rx,.00165+.00043*j,section,28)
 ellipse(E,'liner',s*.053,1.549,.0098,.0147,.0036)
 ellipse(E,'umber',s*.053,1.542,.0069,.008,.004)
 ellipse(E,'liner',s*.053,1.548,.0065,.0105,.0043)
 ellipse(E,'spark',.053*s-.0083,1.557,.0054,.0057,.0052)
 ellipse(E,'spark',.053*s+.0097,1.536,.00265,.0024,.0054)
 ellipse(E,'spark',.053*s-.013,1.547,.0012,.0014,.005)
 for a in [.24,.9,2.1,2.57]:
  ellipse(E,'light',s*(.053+.014*cos(a)),1.545-.014*sin(a),.00084,.00195,.005,-s*a)
 line(E,'liner',[(s*x,y,w) for (x,y,w) in [(.018,1.545,.00015),(.033,1.56,.0014),(.055,1.566,.00285),(.072,1.566,.00335),(.087,1.561,.0032),(.098,1.566,.00014)]],.0042)
 line(E,'liner',[(.090*s,1.561,.003),(.087*s,1.546,.0016),(.076*s,1.534,.0003)],.0031)
 line(E,'umber',[(.082*s,1.538,.001),(.069*s,1.53,.00061),(.058*s,1.527,.00027)],.0032)
 for a in range(3):
  x=.077+.005*a
  line(E,'liner',[(x*s,1.563-a*.001,.0016),((x+.007)*s,1.571-.001*a,.00013)],.0051)
 line(N,'shadow',[(s*.024,1.562,.0001),(s*.046,1.573,.00074),(s*.081,1.575,.0003)],.001)
 line(N,'ocean',[(s*.026,1.583,.0007),(s*.046,1.59,.00215),(s*.067,1.593,.0022),(s*.087,1.587,.00013)],.002)
 for i in range(4):
  line(N,'blush',[(s*(.064+i*.006),1.513,.00028),(s*(.067+i*.006),1.519,.00085),(s*(.07+i*.006),1.522,.00019)],.0012)
line(N,'lip',[(-.0185,1.483,.00045),(-.006,1.4798,.00099),(.008,1.48,.00087),(.0225,1.486,.00026)],.0018)
ellipse(N,'blush',.003,1.4744,.0056,.00085,.00135)
line(N,'shadow',[(-.003,1.508,.0002),(.0013,1.504,.0009),(.004,1.505,.00021)],.0015)
ellipse(N,'sclera',-.0015,1.512,.0014,.001,.002)
# Wind-swept locks. Each uses a curved ridge and a thin inked edge.
def tuft(j,m,ctl,width,accent=False,edge=True):
 pts=spline(ctl,4);rows=[];out=[];sides=[];w=Vector(width)
 for i,p in enumerate(pts):
  c=Vector(p[:3]);r=max(.0002,p[3])
  d=(Vector(pts[min(len(pts)-1,i+1)][:3])-Vector(pts[max(i-1,0)][:3])).normalized()
  u=(w-d*d.dot(w)).normalized();normal=d.cross(u).normalized()
  if normal.dot(c-Vector((0,1.584,-.021)))<0:normal=-normal
  h=j(i/(len(pts)-1)) if callable(j) else j
  ring=[]
  for a,k in [(-1,-.04),(-.74,.20),(-.27,.35),(.44,.28),(.88,.12),(1,-.04),(.1,-.35)]:
   ring.append(v(c+u*r*a+normal*r*k,h))
  addrow(rows[-1] if rows else None,ring,m);rows.append(ring)
  sides.append(c+u*r*.97+normal*.0007)
  out.append((c+normal*(r*.355+.00054)-u*r*.22,r,h))
 if edge:
  points=[(*x,max(.00014,.00069*sin(pi*i/(len(sides)-1)))) for i,x in enumerate(sides)]
  strand(j,'hair',points,n=4)
 if accent:
  k=min(range(len(pts)),key=lambda i:abs(pts[i][1]-1.644))
  k=max(2,min(len(pts)-3,k))
  strand(out[k][2],'tuft',[(*out[i][0],out[i][1]*a) for i,a in zip(range(k-2,k+3),[.001,.104,.157,.042,.001])],5,width,.15)
  if len(pts)>8:
   strand(out[k][2],'glint',[(*(out[i][0]+Vector((0,.00068,.00067))),out[i][1]*a) for i,a in zip(range(k-1,k+2),[.002,.047,.002])],4,width,.13)
gem(N,'hair',(0,1.596,-.052),(.139,.139,.116),32,16)
gem(N,'hair',(0,1.538,-.074),(.123,.124,.095),24,15)
# Back and side hair are separately skinned to follow the head.
for i in range(28):
 a=.85+(TAU-1.70)*i/27;sn=sin(a);cs=cos(a)
 arc=random.uniform(.02,.13)
 curl=random.uniform(-.11,.18);h=random.uniform(1.366,1.454)
 if cs>.1:h+=.023
 def lock(r,y,n,w,x=0):return (r*sin(a+n)+x,y,r*cos(a+n)-.022,w)
 boneN='Nape' if cs<-.46 else 'Lock'+('L' if sn>0 else 'R')
 def wt(f):return mix(N,boneN,min(1,max(0,(f-.37)*2.1)))
 tuft(wt,['ocean','wave','ocean','hair','ocean'][i%5],[
  lock(.012,1.729,.28,.009),lock(.092,1.702,arc,.037),lock(.143,1.639,0,.038),
  lock(.153,1.56,-.03,.038),lock(.145,1.486,.02,.032,-.012),lock(.156,h+.03,curl,.017,-.029),lock(.168,h,curl+.075,.0003,-.045)],(cs,0,-sn),i%3!=0,True)
# Curved, asymmetric parting, with individual tapered strands above the eyelashes.
for idx,(a,b,c,d,y,r) in enumerate([
 (.028,-.015,-.089,-.124,1.482,.035),(.038,-.023,-.074,-.103,1.548,.034),
 (.031,-.005,-.05,-.078,1.591,.034),(.039,.002,-.015,-.049,1.570,.029),
 (.04,.011,.009,-.013,1.538,.022),(.043,.032,.039,.017,1.571,.018),
 (.045,.059,.072,.081,1.583,.028),(.044,.081,.096,.107,1.548,.03),(.052,.108,.13,.12,1.464,.027)]):
 def front(x,h,pad=.011):return zface(x,h)+pad
 tuft(N,['hair','ocean','wave','ocean','ocean','wave','ocean','wave','ocean'][idx],[(a,1.727,.008,.008),(b,1.69,.102-abs(b)*.27,r*.84),((c+b)/2,1.657,front((c+b)/2,1.657,.03),r),(c,1.625,front(c,1.625,.018),r*.82),((d+c)*.5,(y+1.618)/2,front((d+c)/2,(y+1.618)/2,.018),r*.57),(d,y,front(d,y,.011),.0003)],(1,0,0),idx%3!=2)
for s in (-1,1):
 for i in range(3):
  def wt(f):return mix(N,'Lock'+('L' if s>0 else 'R'),(f-.22)*1.6)
  tuft(wt,['ocean','wave','hair'][i],[(.068*s,1.706,.048,.01),(.124*s,1.631,.063,.022),((.13+i*.006)*s,1.554,.055+i*.008,.021),((.119+i*.008)*s,1.491,.066+i*.01,.014),((.116+i*.013)*s,1.448-i*.031,.108-i*.018,.00025)],(.78,0,-s*.66),i==0)
 for i in range(3):
  strand('Nape','ocean',[(s*.087,1.677,-.04,.0004),(s*.15,1.568+.02*i,-.084,.001), (s*(.164+i*.007)-.018,1.48,-.099,.0012),(s*.137-.037,1.395-i*.009,-.096,.0001)],5,k=5)
tuft(N,'ocean',[(.016,1.716,0,.004),(.06,1.766,-.012,.006),(.041,1.789,-.017,.005),(-.023,1.797,-.025,.002),(-.051,1.809,-.025,.0002)],(0,0,1))
# Polished crescent ornament on the temple.
strand(N,'gold',[(.115+.018*cos(a),1.607+.021*sin(a),.11-.022*cos(a),.0004+.0038*sin(t*pi/15)) for t in range(16) for a in [1.24+t*4.68/15]],7)
gem(N,'light',(.11,1.614,.121),(.004,.005,.004))
# Scale the head about the jaw, including the four local pivots.
headScale=.888
V[:]=[(x*headScale,(y-(.00145 if E in w else 0))*headScale,1.432+(z-1.432)*headScale) for (x,y,z),w in zip(V,weights)]
# A tailored fitted coat with adaptive side panels.
def waist(y):return mix(H,T,(y-.965)/.136)
shell(T,'skin',[(1.311,.078,.061),(1.361,.058,.054),(1.408,.048,.049),(1.468,.054,.053),(1.489,.06,.063)],24,2)
coat=spline([(.93,.169,.114,.001),(.954,.157,.11,0),(.99,.144,.101,-.001),(1.046,.122,.085,-.001),(1.082,.12,.086,0),(1.142,.134,.099,.005),(1.202,.153,.125,.016),(1.246,.16,.122,.012),(1.289,.166,.098,.003),(1.315,.165,.087,0),(1.345,.133,.079,0),(1.368,.079,.069,0)],2)
def coatP(y,a,lift=0):
 w,d,z=interp(coat,y)
 return ((w+lift)*sin(a),y,z+(d+lift)*cos(a))
shell(waist,'ivory',[(y,w,d,0,z) for y,w,d,z in coat],40)
def placket(f,j,m,rows,start,end,n=6):
 prev=[]
 for y in rows:
  left=start(y) if callable(start) else start;right=end(y) if callable(end) else end
  cur=[v(f(y,left+(right-left)*i/n),j(y) if callable(j) else j) for i in range(n+1)]
  addrow(prev,cur,m,False);prev=cur
for s in (-1,1):
 yy=[i[0] for i in coat]
 def edge(y):return s*(.83+.26*exp(-((y-1.198)/.078)**2)-.38*exp(-((y-1.35)/.073)**2))
 placket(lambda y,a:coatP(y,a,.0026),waist,'blue',yy,edge,s*2.29,13)
 for a,m,r in [(edge,'gold',.00174),(lambda y:s*.40,'fold',.00144),(lambda y:s*2.29,'seam',.0025)]:
  cord(lambda f:waist(interp([(i/(len(yy)-1),y) for i,y in enumerate(yy)],f)[0]),m,[coatP(y,a(y),.0035) for y in yy],r)
 # Individual dart seams and embroidered standing lapels.
 placket(lambda y,a:coatP(y,a,.003),waist,'porcelain',yy,0,s*.098,4)
 placket(lambda y,a:coatP(y,a,.006),T,'deep',[y for y in yy if y>1.14],lambda y:s*(y-1.14)*.66,lambda y:s*(y-1.14)*2.62)
 cord(T,'gold',[coatP(y,s*(y-1.14)*2.64,.0065) for y in yy if y>1.14],.0025)
 for h in (1.044,1.053,1.113):
  strand(waist(h),'fold',[(*coatP(h+.013*i,s*(.89-.27*i),.004),r) for i,r in enumerate([.0001,.003,.0001])],5,k=3)
cord(lambda f:waist(.94+.39*f),'saddle',[coatP(y,0,.004) for y,_,_,_ in coat],.00143)
for y in [1.009,1.059,1.109,1.159,1.209,1.259]:
 p=coatP(y,0,.006)
 gem(waist(y),'bronze',p,(.0087,.0089,.004))
 gem(waist(y),'gold',(0,y,p[2]+.003),(.0069,.0071,.003))
# Continuous trousers and soft joint gradients at each knee, ankle and elbow.
shell(H,'leg',[(.789,.042,.048,0,-.018),(.809,.113,.077,0,-.015),(.849,.165,.115,0,-.012),(.892,.176,.119,0,-.009),(.918,.174,.113),(.985,.149,.099)],28,2)
def clasp(j,x,y,z,w,h,t=.0036):
 cord(j,'gold',[(x+w*a,y+h*b,z) for a,b in [(-.92,-1),(.92,-1),(1,-.79),(1,.79),(.92,1),(-.92,1),(-1,.79),(-1,-.79),(-.92,-1)]],t,6)
 cord(j,'gold',[(x,y-.002,z+t),(x+w*1.09,y-.002,z+t)],t*.7)
for s,c in ((-1,'R'),(1,'L')):
 thigh,shin,foot='Thigh'+c,'Shin'+c,'Foot'+c
 xx=.091*s
 def legs(y):return mix(shin,thigh,(y-.432)/.109) if y<.7 else mix(thigh,H,(y-.805)/.144)
 trouser=[(.319,.054,.065,xx,-.019),(.383,.059,.074,xx,-.007),(.438,.055,.064,xx,.001),(.459,.059,.062,xx,.007),(.476,.056,.064,xx,.013),(.497,.054,.06,xx,.014),(.536,.056,.063,xx,.006),(.604,.068,.076,xx,.004),(.716,.083,.094,.089*s,.002),(.796,.087,.104,.087*s,-.005),(.854,.089,.111,.086*s,-.006),(.902,.077,.091,.083*s,-.004),(.937,.049,.067,.081*s,0)]
 shell(legs,'leg',trouser,22,2)
 for a in [1.31,1.47]:
  def point(y):
   w,d,x,z=interp(trouser,y)
   return (x+s*(w+.001)*sin(a),y,z+d*cos(a))
  cord(lambda f:legs(.381+.499*f),'seam' if a==1.31 else 'deep',[point(.381+.499*i/34) for i in range(35)],.00194 if a==1.31 else .004)
 # Narrow leather boot with modeled toe box, heel and laminated sole.
 def shoe(y):return mix(foot,shin,(y-.063)/.067)
 def shape(x,y,z,a):return (x+.043*s*(z+.02),y,z)
 shell(foot,'sole',[(.004,.044,.046,xx,-.028),(.029,.048,.052,xx,-.027)],16)
 shell(foot,'sole',[(.012,.051,.118,xx,.044),(.017,.057,.122,xx,.044),(.033,.057,.122,xx,.044),(.035,.053,.118,xx,.044)],26,func=shape)
 shell(foot,'edge',[(.031,.0555,.121,xx,.044),(.036,.055,.1205,xx,.044)],26,func=shape)
 boot=[(.035,.054,.118,xx,.044),(.052,.055,.115,xx,.043),(.066,.053,.106,xx,.036),(.084,.049,.073,xx,.005),(.114,.045,.056,xx,-.005),(.129,.05,.06,xx,-.009),(.142,.045,.053,xx,-.012),(.165,.048,.056,xx,-.014),(.197,.047,.058,xx,-.016),(.268,.058,.073,xx,-.019),(.321,.064,.08,xx,-.017),(.357,.063,.079,xx,-.012),(.384,.066,.076,xx,-.009)]
 shell(shoe,'hide',boot,26,2,shape)
 for i in (-1,1):
  cord(shin,'saddle',[(x+i*w*.96,y,z+.27*d) for y,w,d,x,z in boot[5:]],.0025)
 for h,w,d,z in [(.149,.051,.062,-.011),(.343,.069,.085,-.013)]:
  shell(shin,'saddle',[(h-.013,w,d,xx,z),(h+.012,w,d,xx,z)],18)
  for t in [-1,1]:
   shell(shin,'edge',[(h+t*.011,w+.0007,d+.001,xx,z),(h+t*.011+.0018,w+.0007,d+.001,xx,z)],18,cap=False)
  clasp(shin,xx+s*.022,h,z+d-.001,.014,.011,.0028)
 shell(shin,'hide',[(.358,.068,.083,xx,-.012),(.385,.071,.082,xx,-.009),(.394,.07,.081,xx,-.009)],22)
 shell(shin,'edge',[(.389,.071,.082,xx,-.009),(.394,.0715,.0825,xx,-.009)],22)
 cord(foot,'saddle',[(xx+.005*s+.048*cos(a),.036+.035*sin(a),.091+.012*sin(a)) for a in [pi*i/16 for i in range(17)]],.00184)
 # Fitted gathered sleeves and folded cuffs.
 armB,fore,hand='Arm'+c,'Fore'+c,'Grip'+c
 def armW(y):return mix(fore,armB,(y-1.008)/.081) if y<1.264 else mix(armB,T,(y-1.274)/.163)
 def drape(x,y,z,a):return (x+.0023*sin(a*4+12*y),y+.006*sin(a*3+16*y),z+.0028*cos(a*5+18*y))
 sleeve=[(1.006,.048,.049,.216*s,.007),(1.036,.053,.056,.216*s,0),(1.062,.06,.063,.211*s,0),(1.074,.052,.053,.209*s,0),(1.092,.059,.057,.207*s,0),(1.103,.052,.054,.205*s,0),(1.12,.056,.057,.204*s,0),(1.156,.051,.053,.2*s,0),(1.238,.055,.062,.183*s,0),(1.287,.058,.067,.171*s,0),(1.327,.053,.06,.163*s,0),(1.35,.034,.045,.156*s,0),(1.36,.009,.011,.153*s,0)]
 shell(armW,'ivory',sleeve,20,2,drape)
 for z,h in ((.056,1.077),(.054,1.106)):
  strand(armW(h),'fold',[(s*.17,h+.028,z-.031,.0003),(s*.208,h,z,.0029),(s*.244,h-.002,z-.012,.0003)],5,k=4)
 for h,m,w,h2 in [(1.003,'fold',.057,1.043),(1.011,'porcelain',.058,1.041),(1.039,'gold',.0575,1.043)]:
  shell(armW,m,[(h,w,w,.217*s,.006),(h2,w-.003,w+.001,.215*s,.005)],20,func=lambda x,y,z,a:(x,y+s*.008*sin(a),z))
 gem(armW(1.027),'gold',(.251*s,1.031,.052),(.008,.008,.006))
 def foreW(y):return mix(hand,fore,(y-.764)/.064) if y<.94 else armW(y)
 shell(foreW,'skin',[(.775,.026,.029,.239*s,.051),(.816,.026,.028,.237*s,.046),(.878,.031,.033,.231*s,.033),(.955,.042,.044,.221*s,.016),(1.01,.042,.042,.215*s,.006),(1.071,.04,.039,.207*s,0)],18,2)
 shell(foreW,'glove',[(.742,.03,.039,.24*s,.052),(.777,.031,.038,.24*s,.051),(.811,.032,.034,.238*s,.047),(.847,.036,.038,.235*s,.041)],16)
 for h,m,r,z in [(.821,'hide',.036,.045),(.84,'edge',.0365,.042),(.846,'glove',.037,.042)]:
  shell(fore,m,[(h-.005,r,r+.002,.236*s,z),(h+.005,r,r+.002,.236*s,z)],16)
 gem(fore,'gold',(.263*s,.821,.07),(.006,.006,.006))
 # Curled fingers close over the handle, with independent glove openings.
 for i in range(4):
  z=.025+i*.018;y=.74+(i==0)*.012
  x=.244+(i-1)*.001
  strand(hand,'glove',[(s*x,.768,z,.0124),(s*(x+.011),y+.008,z,.0121),(s*(x+.009),y-.003,z,.0101)],8,k=2)
  strand(hand,'skin',[(s*(x+.009),y+.001,z,.0097),(s*(x+.001),y-.013,z,.0094),(s*(x-.015),y-.019,z+.001,.0084),(s*(x-.022),y-.012,z,.0058)],7,k=2)
 strand(hand,'glove',[(s*.23,.781,.062,.017),(s*.217,.764,.078,.014),(s*.219,.754,.085,.012)],8,k=2)
 strand(hand,'skin',[(s*.218,.762,.084,.01),(s*.218,.746,.087,.01),(s*.23,.739,.085,.006)],8,k=2)
# Utility belt and two flapped pouches.
def belt(x,y,z,a):return x,y-.081*x+.007*cos(a),z
shell(H,'hide',[(.91,.18,.125),(.937,.175,.121),(.975,.163,.114)],36,func=belt)
for y,w,d in [(.912,.1805,.126),(.969,.1664,.117)]:
 shell(H,'edge',[(y,w,d),(y+.003,w-.0005,d-.0005)],36,func=belt,cap=False)
clasp(H,0,.948,.126,.038,.026,.0048)
for i in range(4):
 a=.32+i*.119
 gem(H,'bronze',(.175*sin(a),.936,.121*cos(a)),(.003,.003,.003),7,4)
for a in [-2.56,-.72,.95,1.82,2.72]:
 x,z=sin(a),cos(a)
 strand(H,'saddle',[(x*.18,.902-.014*x,z*.124,.012),(x*.187,.926-.014*x,z*.127,.012),(x*.165,.973-.014*x,z*.119,.012),(x*.153,.988-.014*x,z*.109,.012)],7,(z,0,-x),.37)
 gem(H,'gold',(.171*x,.966-.013*x,.124*z),(.005,.005,.005),7,4)
for x,y,z,l,t in [(-.112,.907,-.116,.063,-1),(-.139,.915,.079,.041,1)]:
 def boxform(x,y,z,a):
  return (cx+l*math.copysign(abs(sin(a))**.56,sin(a)),y,z)
 cx=x
 shell(H,'saddle',[(y-.053,l,.023,x,z),(y-.04,l,.033,x,z),(y+.05,l,.034,x,z)],16,func=boxform)
 shell(H,'hide',[(y-.008,l,.036,x,z),(y+.036,l,.039,x,z),(y+.053,l,.031,x,z)],16,func=boxform)
 strand(H,'edge',[(x,y+.042,z+t*.039,.012),(x,y-.016,z+t*.039,.012),(x,y-.034,z+t*.034,.007)],6,(1,0,0),.24)
 gem(H,'gold',(x,y-.014,z+t*.042),(.009,.009,.006))
for a in range(2):
 cord(H,'gold',[(.04+.101*f,.945-(.042+.021*a)*sin(pi*f),.126-.052*f**2) for f in [i/16 for i in range(17)]],.0019)
gem(H,'gold',(.138,.942,.081),(.014,.014,.007))
gem(H,'jewel',(.138,.942,.087),(.008,.009,.004))
# Navy shoulder yoke, curved scalloped edge and compass pin.
def yoke(x,y,z,a):
 u=abs(sin(a))
 return (x,y+.026*cos(a)**2+.004*cos(a)-.003*sin(a)+.080*u**5*(1-(y-1.28)/.105),z-.014-.024*max(0,cos(a))**2*min(1,max(0,(y-1.292)/.036)))
shell(T,'blue',[(1.282,.179,.137),(1.302,.179,.128),(1.341,.168,.121),(1.367,.142,.093),(1.374,.079,.068)],56,2,yoke,cap=False)
shell(T,'gold',[(1.28,.18,.138),(1.286,.18,.138)],56,func=yoke,cap=False)
# Curved cape and separate double piping. Its bottom sweeps towards the right shoulder.
def cloakP(f,t):
 x=(.191+.055*sin(pi*f*.88))*t-.049*f
 y=1.348-.333*f+.133*(abs(t)**2.15)*f+.038*t*f-.028*t*t
 z=-.12-.099*f-.036*sin(pi*f)+.089*t*t+.009*sin(11*t+1.7*f)*f
 return x,y,z
prev=[]
for f in [i/20 for i in range(20)]+[.962,.971,.977,.989,1]:
 cur=[v(cloakP(f,i/18-1),mix(T,C,f*4)) for i in range(37)]
 addrow(prev,cur,'gold' if f in (.971,1) else 'seam' if f in (.962,.977) else 'blue',False)
 prev=cur
for s in [-1,1]:
 cord(lambda f:mix(T,C,4*f),'gold',[cloakP(i/20,s) for i in range(21)],.00246)
compass(C,-.018,1.161,-.223,.078,-1)
for x in [-.079,.044]:
 gem(C,'gold',(x,1.198,-.222),(.004,.004,.003))
# Multiple overlapping folds in the rust-orange neck wrap.
for s in (-1,1):
 cord(T,'gold',[(s*.114,1.316,.092),(s*.11,1.288,.09),(s*.084,1.264,.114),(0,1.251,.143)],.002,k=4)
gem(T,'bronze',(0,1.251,.15),(.019,.023,.006))
gem(T,'jewel',(0,1.251,.155),(.012,.016,.006))
shell(T,'deep',[(1.36,.092,.088),(1.417,.078,.076),(1.422,.072,.071)],28)
shell(T,'scarf',[(1.315,.105,.112),(1.335,.133,.135),(1.365,.14,.124),(1.393,.123,.111),(1.415,.084,.087)],36,2,lambda x,y,z,a:(x,y+.009*sin(a)-.008*cos(a),z))
for k,(y,w,d,m) in enumerate([(1.351,.128,.128,'rust'),(1.366,.134,.131,'scarf'),(1.395,.121,.109,'scarf')]):
 def loop(a):return (w*sin(a),y+.019*sin(a+.46*k)-.021*cos(a),d*cos(a))
 strand(T,m,[(*loop(a),.014+.005*cos(3*a+2*k)) for a in [i*TAU/42 for i in range(43)]],9,(0,1,0),.73)
 strand(T,'silk',[(x,h+.009,z+.009,.0019+.0015*sin(i*pi/33)) for i in range(30) for x,h,z in [loop(-1.57+.104*i)]],5)
gem(T,'blue',(.124,1.332,.099),(.033,.035,.017))
compass(T,.124,1.332,.117,.034,1)
gem(T,'rust',(-.073,1.372,-.112),(.049,.048,.045))
def ribbonW(t):
 val=min(3,max(0,t-.4));low=min(2,int(val));return mix('Ribbon'+str(low),'Ribbon'+str(low+1),val-low)
for q in [0,1]:
 span=4-q*.72
 def fabric(f,u):
  a=f*span
  x=-.069-.059*a-.032*q+.036*sin(a*2.04+.5*q)+u*(.023*cos(a*1.81+q))
  y=1.381-.051*a+.033*sin(a*2.62+q)+.082*q*f+u*(.047-q*.012)*(.92+.26*sin(a*2.63))
  z=-.124-.179*a+.018*u*u*sin(2*a)+.022*(1-abs(u))*f**11
  return x,y,z
 prev=[]
 for f in [i/48 for i in range(47)]+[.963,.972,.98,.99,1]:
  cur=[v(fabric(f,i/4-1),ribbonW(f*span)) for i in range(9)]
  addrow(prev,cur,'gold' if f==.972 else 'silk' if f in (1,.963) else 'scarf',False);prev=cur
 for u in [-1,1]:
  cord(lambda f:ribbonW(f*span),'silk' if u==1 else 'rust',[fabric(i/48,u) for i in range(49)],.002)
# Finalize the skinned mesh, blend weights and the shared palette.
mesh=bpy.data.meshes.new('Traveler')
mesh.from_pydata(V,[],F);mesh.validate();mesh.update()
body=bpy.data.objects.new('Traveler',mesh);bpy.context.collection.objects.link(body)
for name,c in palette.items():
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF')
 m.diffuse_color=tuple((int(c[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
 p.inputs['Base Color'].default_value=m.diffuse_color;p.inputs['Roughness'].default_value=.77
 p.inputs['Specular IOR Level'].default_value=.078
 mesh.materials.append(m)
assert len(mesh.polygons)==len(M),(len(mesh.polygons),len(M))
for poly,m,not_smooth in zip(mesh.polygons,M,flat):
 poly.material_index=m;poly.use_smooth=not not_smooth
groups={b.name:body.vertex_groups.new(name=b.name) for b in arm.bones}
for i,w in enumerate(weights):
 assert abs(sum(w.values())-1)<.0001
 for k,a in w.items():
  if a>0:groups[k].add([i],a,'REPLACE')
body.parent=obj
mod=body.modifiers.new('Rig','ARMATURE');mod.object=obj
obj.show_in_front=False;arm.display_type='STICK'
bpy.context.scene.render.fps=30
bpy.context.preferences.filepaths.save_version=0
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   sp=area.spaces.active;sp.overlay.show_overlays=False;sp.region_3d.view_location=(0,0,.91);sp.region_3d.view_distance=2.79
   sp.region_3d.view_rotation=(.738,.664,.06,.086)
   sp.shading.color_type='MATERIAL'
print(len(V),'vertices',len(arm.bones),'bones')
if '--preview' not in __import__('sys').argv:
 assert all(any(name in w for w in weights) for name in groups)
 bpy.ops.export_scene.gltf(filepath=str(base/'Aster.glb'),export_format='GLB',export_yup=True,export_animations=False,export_skins=True)

# Cel ramps depend on the normal in world space. A warm key, cool shadow and narrow edge light.
for m in body.data.materials:
    m.cycles.emission_sampling='NONE'
    nt=m.node_tree; nodes=nt.nodes;nodes.clear();graph=nt.links.new
    color=m.diffuse_color[:3]
    def node(typ,x,y):
        n=nodes.new(typ);n.location=(x,y);return n
    out=node('ShaderNodeOutputMaterial',560,140)
    light=node('ShaderNodeEmission',320,140);light.inputs[1].default_value=1
    graph(light.outputs[0],out.inputs[0])
    if m.name in ['liner','lip','blush','sclera','spark','sunlit','honey','umber','glint','light','jewel','shadow']:
        light.inputs['Color'].default_value=(*color,1)
        continue
    g=node('ShaderNodeNewGeometry',-840,140)
    mul=node('ShaderNodeVectorMath',-610,140);mul.operation='DOT_PRODUCT'
    mul.inputs[1].default_value=(-.46,-.49,.73)
    graph(g.outputs['Normal'],mul.inputs[0])
    cv=node('ShaderNodeMapRange',-375,140);cv.inputs[1].default_value=-1
    graph(mul.outputs['Value'],cv.inputs[0])
    ramp=node('ShaderNodeValToRGB',-105,140);col=ramp.color_ramp;col.interpolation='LINEAR'
    col.elements.remove(col.elements[1])
    factors=[(.0,(.37,.38,.53)),(.47,(.5,.51,.69)),(.485,(.79,.81,.92)),(.69,(.86,.88,.96)),(.704,(1.03,1.015,.986)),(1,(1.13,1.09,1.08))]
    if m.name=='skin':factors=[(0,(.67,.46,.48)),(.29,(.91,.685,.701)),(.33,(1,.939,.98)),(.9,(1.04,1,1))]
    for i,(pos,fac) in enumerate(factors):
        item=col.elements.new(pos) if i else col.elements[0]
        item.color=(*(v*f for v,f in zip(color,fac)),1)
    graph(cv.outputs[0],ramp.inputs[0]);graph(ramp.outputs['Color'],light.inputs[0])
    m.cycles.emission_sampling='NONE'

scene=bpy.context.scene
scene.view_settings.view_transform='Standard'
scene.render.engine='CYCLES';scene.cycles.use_denoising=False
if '--preview' not in __import__('sys').argv:
 bpy.ops.wm.save_as_mainfile(filepath=str(base/'Aster.blend'),compress=True)
