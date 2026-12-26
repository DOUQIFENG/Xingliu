// Browser fallback for devices where a WebGL2 context cannot be created.
// Uses the same scene graph, bone transforms, camera, textures and game state.
import * as T from 'three'
export function portable(canvas){
 const ctx=canvas.getContext('2d',{alpha:false})
 const textures=new WeakMap(),geometry=new WeakMap()
 const mvp=new T.Matrix4(),model=new T.Matrix4(),normal=new T.Matrix3(),temporary=new T.Matrix4()
 const light=new T.Vector3(-.46,.73,.49)
 const pose=[],joint=[]
 const clamp=(x,a,b)=>x<a?a:x>b?b:x
 let image,px,depth,w,h,f,ratio=1
 const near=.055
 function resize(width,height){
  const budget=api.detail==='low'?760000:api.detail==='high'?3200000:1850000
  const s=Math.min(ratio,Math.sqrt(budget/(width*height)))
  w=canvas.width=Math.max(1,Math.round(width*s))
  h=canvas.height=Math.max(1,Math.round(height*s))
  canvas.style.width=width+'px';canvas.style.height=height+'px'
  image=ctx.createImageData(w,h);px=new Uint32Array(image.data.buffer);depth=new Float32Array(w*h)
 }
 function texture(map){
  if(textures.has(map))return textures.get(map)
  const img=map.image,cv=document.createElement('canvas')
  cv.width=img.width;cv.height=img.height
  const c=cv.getContext('2d',{willReadFrequently:true})
  c.drawImage(img,0,0)
  const data=c.getImageData(0,0,cv.width,cv.height).data
  const result={w:cv.width,h:cv.height,bytes:data,words:new Uint32Array(data.buffer),flip:map.flipY}
  // Pre-filter small textures for distant masonry and oblique facades.
  if(!map.isDataTexture&&img.width<2000){
   let level=result
   while(cv.width>96&&cv.height>96){
    cv.width=Math.max(1,cv.width>>1);cv.height=Math.max(1,cv.height>>1)
    c.imageSmoothingQuality='high';c.drawImage(img,0,0,cv.width,cv.height)
    level=level.small={w:cv.width,h:cv.height,bytes:c.getImageData(0,0,cv.width,cv.height).data,flip:map.flipY}
   }
  }
  textures.set(map,result);return result
 }
 // Rows use camera coordinates, UV, signed light and projected screen coordinates.
 const stride=9,clip1=new Float32Array(4*stride)
 function project(q,i){
  const z=1/q[i+2];q[i+6]=w*.5+q[i]*z*f;q[i+7]=h*.5-q[i+1]*z*f;q[i+8]=z
 }
 let red,green,blue,opacity,mode,double,tex,cut,lit
 function tri(q,a,b,c){
  const ax=q[a+6],ay=q[a+7],bx=q[b+6],by=q[b+7],cx=q[c+6],cy=q[c+7]
  const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay
  const area=dx*ey-dy*ex
  if((area>=0&&!double)||Math.abs(area)<.009)return
  const l=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),r=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5))
  if(l>r)return
  const top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),bot=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5))
  if(top>bot)return
  const za=q[a+8],zb=q[b+8],zc=q[c+8],db=zb-za,dc=zc-za
  const ix=ey/area,iy=-ex/area,jx=-dy/area,jy=dx/area
  const ua=q[a+3]*za,va=q[a+4]*za,ub=q[b+3]*zb-ua,vb=q[b+4]*zb-va,uc=q[c+3]*zc-ua,vc=q[c+4]*zc-va
  const m=area>0?-1:1,la=q[a+5]*m,lb=q[b+5]*m-la,lc=q[c+5]*m-la
  let tile=tex
  if(tex&&tex.small){
   const du=q[b+3]-q[a+3],dv=q[b+4]-q[a+4],ev=q[c+4]-q[a+4],eu=q[c+3]-q[a+3]
   let density=Math.abs((du*ev-dv*eu)*tex.w*tex.h/area)
   while(density>4.8&&tile.small){tile=tile.small;density*=.25}
  }
  const fog=mode?0:Math.min(.68,1.55e-3/((za+zb+zc)**2))
  for(let y=top;y<=bot;y++){
   let i=(l+.5-ax)*ix+(y+.5-ay)*iy,j=(l+.5-ax)*jx+(y+.5-ay)*jy
   for(let x=l,k=y*w+l;x<=r;x++,k++,i+=ix,j+=jx){
    if(i<-.00001||j<-.00001||i+j>1.00001)continue
    const z=za+i*db+j*dc
    if(z<=depth[k])continue
    let rr=red,gg=green,bb=blue,al=opacity
    if(tile){
     const u=(ua+i*ub+j*uc)/z,v=(va+i*vb+j*vc)/z
     const sx=Math.min(tile.w-1,Math.abs(u-2*Math.floor(u*.5+.5))*tile.w|0)
     const vt=Math.abs(v-2*Math.floor(v*.5+.5))
     const sy=Math.min(tile.h-1,(tile.flip?1-vt:vt)*tile.h|0)
     const off=(sy*tile.w+sx)*4,d=tile.bytes
     if(d[off+3]<cut)continue
     rr*=d[off]/255;gg*=d[off+1]/255;bb*=d[off+2]/255
     if(cut<1)al*=d[off+3]/255
    }
    if(lit){
     const v=la+i*lb+j*lc
     if(mode===2){
      if(v<-.36){rr*=.93;gg*=.81;bb*=.82}
     }else if(mode===1){
      if(v<-.045){rr*=.71;gg*=.72;bb*=.826}
      else if(v<.40){rr*=.92;gg*=.93;bb*=.98}
      else {rr*=1.04;gg*=1.025}
     }else{
      const b=.774+.325*Math.max(0,v)+.116*Math.min(0,v)
      rr*=b;gg*=b;bb*=b+.09-.096*Math.max(0,v)
     }
    }
    if(fog){rr+=(193-rr)*fog;gg+=(220-gg)*fog;bb+=(248-bb)*fog}
    if(al<.997){
     const rgb=px[k]
     rr=al*rr+(1-al)*(rgb&255);gg=al*gg+(1-al)*((rgb>>8)&255);bb=al*bb+(1-al)*((rgb>>16)&255)
    }else depth[k]=z
    px[k]=0xff000000|(Math.min(255,rr)|0)|(Math.min(255,gg)<<8)|(Math.min(255,bb)<<16)
   }
  }
 }
 function clipped(q,a,b,c){
  if(q[a+2]<near&&q[b+2]<near&&q[c+2]<near)return
  let n=0,prev=c
  for(let t=0;t<3;t++){
   const cur=t===0?a:t===1?b:c
   if((q[prev+2]<near)!==(q[cur+2]<near)){
    const p=(near-q[prev+2])/(q[cur+2]-q[prev+2])
    for(let i=0;i<6;i++)clip1[n+i]=q[prev+i]+p*(q[cur+i]-q[prev+i])
    project(clip1,n);n+=stride
   }
   if(q[cur+2]>=near){
    for(let i=0;i<stride;i++)clip1[n+i]=q[cur+i]
    n+=stride
   }
   prev=cur
  }
  tri(clip1,0,stride,2*stride)
  if(n===4*stride)tri(clip1,0,2*stride,3*stride)
 }
 function matrices(o,view){
  if(!o.isSkinnedMesh){
   pose[0].multiplyMatrices(view,o.matrixWorld)
   normal.getNormalMatrix(o.matrixWorld)
   const e=normal.elements
   const sx=Math.hypot(e[0],e[1],e[2])||1,sy=Math.hypot(e[3],e[4],e[5])||1,sz=Math.hypot(e[6],e[7],e[8])||1
   joint[0].set((e[0]*.61+e[1]*.74+e[2]*.27)/sx,(e[3]*.61+e[4]*.74+e[5]*.27)/sy,(e[6]*.61+e[7]*.74+e[8]*.27)/sz)
   return
  }
  const rig=o.skeleton
  temporary.multiplyMatrices(o.matrixWorld,o.bindMatrixInverse)
  for(let i=0;i<rig.bones.length;i++){
   if(!pose[i]){pose[i]=new T.Matrix4();joint[i]=new T.Vector3()}
   model.multiplyMatrices(temporary,rig.bones[i].matrixWorld).multiply(rig.boneInverses[i]).multiply(o.bindMatrix)
   pose[i].multiplyMatrices(view,model)
   const e=model.elements
   joint[i].set(light.x*e[0]+light.y*e[1]+light.z*e[2],light.x*e[4]+light.y*e[5]+light.z*e[6],light.x*e[8]+light.y*e[9]+light.z*e[10])
  }
 }
 pose[0]=new T.Matrix4();joint[0]=new T.Vector3()
 function draw(o,view){
  const g=o.geometry,m=o.material,A=g.attributes
  if(!A.normal||!m.color||!m.visible||m.opacity<=0)return
  matrices(o,view)
  let q=geometry.get(g)
  if(!q){q=new Float32Array(A.position.count*stride);geometry.set(g,q)}
  const P=A.position.array,N=A.normal.array,U=A.uv?.array,I=A.skinIndex?.array,W=A.skinWeight?.array
  const color=m.color.getHex()
  red=color>>16;green=(color>>8)&255;blue=color&255
  mode=o.isSkinnedMesh?(m.name==='skin'||m.name==='portray'?2:1):0;lit=!m.isMeshBasicMaterial
  tex=m.map?texture(m.map):null;double=m.side===T.DoubleSide;opacity=m.opacity;cut=m.alphaTest*255
  for(let i=0,k=0,p=0;i<A.position.count;i++,k+=stride,p+=3){
   const x=P[p],y=P[p+1],z=P[p+2]
   const nx=N[p],ny=N[p+1],nz=N[p+2]
   let X=0,Y=0,Z=0,L=0
   for(let j=i*4;j<i*4+(I?4:1);j++){
    const wt=W?W[j]:1
    if(wt===0)continue
    const id=I?I[j]:0,e=pose[id].elements,v=joint[id]
    X+=wt*(e[0]*x+e[4]*y+e[8]*z+e[12])
    Y+=wt*(e[1]*x+e[5]*y+e[9]*z+e[13])
    Z-=wt*(e[2]*x+e[6]*y+e[10]*z+e[14])
    L+=wt*(nx*v.x+ny*v.y+nz*v.z)
   }
   q[k]=X;q[k+1]=Y;q[k+2]=Z;q[k+5]=L
   if(U){q[k+3]=U[2*i];q[k+4]=U[2*i+1]}
   if(Z>=near)project(q,k)
  }
  const index=g.index?.array,n=index?index.length:A.position.count
  for(let i=0;i<n;i+=3){
   const a=(index?index[i]:i)*stride,b=(index?index[i+1]:i+1)*stride,c=(index?index[i+2]:i+2)*stride
   if(q[a+2]<near||q[b+2]<near||q[c+2]<near)clipped(q,a,b,c)
   else tri(q,a,b,c)
  }
 }
 // Sample the same panoramic sky and lake for pixels past the edge of the square.
 function backdrop(camera,sky,clock,waterOnly){
  const e=camera.matrixWorld.elements
  const yaw=Math.atan2(-e[8],e[10])
  for(let y=0;y<h;y++){
   const v=(.5*h-y-.5)/f,dy=v*e[5]-e[9],forward=e[5]+v*e[9]
   const wet=dy<-.009,ripple=wet?Math.sin(y*.89+clock*1.2)*.33+Math.sin(y*1.7-clock*2.1)*.25+.47:0
   if(waterOnly&&!wet)continue
   for(let x=0,k=y*w;x<w;x++,k++){
    if(depth[k])continue
    const dx=(x+.5-.5*w)/f
    let a=yaw+Math.atan2(dx,forward)
    if(a>Math.PI)a-=Math.PI*2
    if(a< -Math.PI)a+=Math.PI*2
    let u=.68+a/2.22
    if(u>1)u=1-(u-1)*.82
    if(u<0)u=-u*.72
    let t=.258+1.57*dy/Math.max(.001,Math.sqrt(dx*dx+forward*forward))
    if(wet)t=.28-.60*dy+ripple*.021
    const tx=clamp(u*sky.w|0,0,sky.w-1),ty=clamp((1-t)*sky.h|0,0,sky.h-1)
    let col=sky.words[ty*sky.w+tx]
    if(wet||t>.88){
     const a=wet?.245+.45*Math.max(0,1+3*dy):clamp((1.02-t)/.14,0,1)
     const shade=wet?14*ripple:0
     const red=(col&255)*a+(1-a)*(wet?16:101)+shade
     const green=(col>>8&255)*a+(1-a)*156+shade
     const blue=(col>>16&255)*a+(1-a)*(wet?172:224)+shade
     col=0xff000000|Math.min(255,red)|(Math.min(255,green)<<8)|(Math.min(255,blue)<<16)
    }
    px[k]=col
   }
  }
 }
 const view=new T.Matrix4(),staticDepth={},last=new T.Matrix4(),frustum=new T.Frustum()
 const ray1=new T.Vector3(),ray2=new T.Vector3()
 function render(scene,camera){
  scene.updateMatrixWorld();camera.updateMatrixWorld()
  view.copy(camera.matrixWorldInverse);f=camera.projectionMatrix.elements[5]*h/2
  mvp.multiplyMatrices(camera.projectionMatrix,view);frustum.setFromProjectionMatrix(mvp)
  const staticList=[],actors=[],overlay=[],lines=[]
  let sky,clock=0
  scene.traverseVisible(o=>{
   if(o.isLine){lines.push(o);return}
   if(!o.isMesh)return
   if(o.material.isShaderMaterial){
    sky=texture(o.material.uniforms.sky.value)
    if(o.material.uniforms.clock)clock=o.material.uniforms.clock.value
    return
   }
   if(!o.isSkinnedMesh&&o.frustumCulled&&!frustum.intersectsObject(o))return
   if(o.material.name==='sunPatch')staticList.push(o)
   else if(o.material.transparent)overlay.push(o)
   else if(!o.isSkinnedMesh&&o.geometry.type==='BufferGeometry'&&o.parent?.parent===scene)staticList.push(o)
   else actors.push(o)
  })
  // The static panorama is also cached. Only animated water needs a new sample.
  if(staticDepth.w!==w||staticDepth.h!==h||!last.equals(mvp)){
   depth.fill(0);px.fill(0xffdfa763)
   for(const o of staticList)draw(o,view)
   if(sky)backdrop(camera,sky,clock,false)
   if(staticDepth.w!==w||staticDepth.h!==h){staticDepth.z=new Float32Array(w*h);staticDepth.p=new Uint32Array(w*h)}
   staticDepth.w=w;staticDepth.h=h;staticDepth.z.set(depth);staticDepth.p.set(px);last.copy(mvp)
  }else{depth.set(staticDepth.z);px.set(staticDepth.p)}
  for(const o of actors)draw(o,view)
  if(sky)backdrop(camera,sky,clock,true)
  for(const o of overlay)draw(o,view)
  ctx.putImageData(image,0,0)
  for(const o of lines){
   const a=o.geometry.attributes.position
   ray1.fromBufferAttribute(a,0).applyMatrix4(o.matrixWorld).project(camera)
   ray2.fromBufferAttribute(a,1).applyMatrix4(o.matrixWorld).project(camera)
   if(ray1.z>1||ray2.z>1)continue
   ctx.strokeStyle='#fff5cd';ctx.beginPath();ctx.moveTo((1+ray1.x)*w/2,(1-ray1.y)*h/2)
   ctx.lineTo((1+ray2.x)*w/2,(1-ray2.y)*h/2);ctx.stroke()
  }
 }
 const api={domElement:canvas,shadowMap:{},render,setSize:resize,setPixelRatio(n){ratio=n}}
 return api
}
