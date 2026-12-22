/* The canvas adapter and frame scheduler are shared by the editor and exported programs. */
(function(root){
  'use strict';
  /* --- space --- */
  // Camera space uses +Z forward. Compose affine transforms before touching vertices.
  function space3D(canvas,ctx){
    const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);
    const axis=(m,p)=>[dot(m[0],p),dot(m[1],p),dot(m[2],p)];
    const point=(m,p)=>[dot(m[0],p)+m[0][3],dot(m[1],p)+m[1][3],dot(m[2],p)+m[2][3]];
    function transform(parent,p,[x,y,z],[a,b,c]){
      const X=Math.sin(x),C=Math.cos(x),Y=Math.sin(y),D=Math.cos(y),Z=Math.sin(z),E=Math.cos(z);
      // Scale, roll Z, pitch X and yaw Y, followed by translation.
      const i=[D*E+Y*X*Z,C*Z,D*X*Z-Y*E],j=[Y*X*E-D*Z,C*E,Y*Z+D*X*E],k=[Y*C,-X,D*C];
      return parent.map(v=>[dot(v,i)*a,dot(v,j)*b,dot(v,k)*c,dot(v,p)+v[3]]);
    }
    const box=[[],[0,1,3,0,3,2,4,6,7,4,7,5,0,4,5,0,5,1,2,3,7,2,7,6,0,2,6,0,6,4,1,5,7,1,7,3]];
    for(let i=0;i<8;i++)box[0].push([(i&1)-.5,((i>>1)&1)-.5,((i>>2)&1)-.5]);
    const sphere=[[],[]],cylinder=[[[0,-.5,0],[0,.5,0]],[]],quad=[0,1,2,0,2,3];
    for(let j=0;j<=8;j++)for(let i=0;i<12;i++){
      const x=Math.sin(i*Math.PI/6),z=Math.cos(i*Math.PI/6),lat=j*Math.PI/8;
      sphere[0].push([x*Math.sin(lat),Math.cos(lat),z*Math.sin(lat)]);
      const k=j*12+i,n=j*12+(i+1)%12;
      if(j<8){if(j>0)sphere[1].push(k,n,k+12);if(j<7)sphere[1].push(n,n+12,k+12);}
      if(!j){
        cylinder[0].push([x,-.5,z],[x,.5,z]);
        const a=i*2+2,b=((i+1)%12)*2+2;
        cylinder[1].push(0,a,b,1,b+1,a+1,a,a+1,b,b,a+1,b+1);
      }
    }
    const shapes={box3:box,sphere3:sphere,cylinder3:cylinder};
    let vertices=new Float32Array(65536),len=0,view,stack,cam,ambient,power,light,tint,haze,fog,sky,horizon,sun;
    let device,divider=0;
    function model(v,idx,m,color,e){
      const pts=v.map(p=>point(m,p)),col=rgb(color);
      const need=len+idx.length*6;
      if(need>vertices.length){
        const buf=new Float32Array(Math.max(need,vertices.length*2));buf.set(vertices);vertices=buf;
      }
      for(let k=0;k<idx.length;k+=3){
        const a=pts[idx[k]],b=pts[idx[k+1]],c=pts[idx[k+2]];
        if(a[2]<.1&&b[2]<.1&&c[2]<.1)continue;
        const n=cross(sub(b,a),sub(c,a)),l=Math.sqrt(dot(n,n));
        if(l<1e-10)continue;
        const shade=power*Math.max(0,(dot(n,a)>0?-1:1)*dot(n,light)/l);
        const r=col[0]*(e+(1-e)*(ambient+tint[0]*shade)),g=col[1]*(e+(1-e)*(ambient+tint[1]*shade)),blue=col[2]*(e+(1-e)*(ambient+tint[2]*shade));
        for(let j=k;j<k+3;j++){
          const p=pts[idx[j]];
          vertices[len++]=p[0];vertices[len++]=p[1];vertices[len++]=p[2];
          vertices[len++]=r;vertices[len++]=g;vertices[len++]=blue;
        }
      }
    }
    function command(name,v){
      if(name==='scene3'){
        [cam,sky,horizon,fog]=v;divider=len=0;sun=null;haze=rgb(horizon);
        view=[cam.r,cam.u,cam.f].map(row=>[...row,-dot(row,cam.eye)]);stack=[view];
        light=axis(view,[-.48,.8,-.36]);tint=[1,1,1];ambient=.45;power=.65;return;
      }
      const top=stack[stack.length-1];
      switch(name){
        case 'backdrop3':divider=len;break;
        case 'light3':light=axis(view,v[0]);tint=rgb(v[1]);ambient=v[2];power=v[3];break;
        case 'sun3':sun=[axis(view,v[0]),v[1],v[2]];break;
        case 'push3':stack.push(transform(top,...v));break;
        case 'pop3':stack.pop();break;
        case 'mesh3':model(v[0],v[1],top,v[2],v[3]);break;
        case 'face3':model(v[0],quad,top,v[1],v[2]);break;
        default:{
          const [p,s,c,r,e]=v,[points,indices]=shapes[name];
          model(points,indices,transform(top,p,r,s),c,e);
        }
      }
    }
    function hardware(){
      const out=document.createElement('canvas');
      const gl=out.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:false});
      if(!gl)return null;
      const program=gl.createProgram();
      function shader(kind,source){
        const s=gl.createShader(kind);gl.shaderSource(s,source);gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(program,s);gl.deleteShader(s);
      }
      shader(gl.VERTEX_SHADER,`attribute vec3 position;
        attribute vec3 color;
        uniform float focal;
        varying mediump vec3 ink;
        varying mediump float depth;
        void main(){
          gl_Position=vec4(position.x*focal/1.5,position.y*focal,position.z*1.00004-0.200004,position.z);
          ink=color;depth=position.z;
        }`);
      shader(gl.FRAGMENT_SHADER,`precision mediump float;
        varying mediump vec3 ink;
        varying mediump float depth;
        uniform float fog;
        uniform vec3 haze;
        void main(){
          float f=clamp(depth/fog,0.0,1.0);
          gl_FragColor=vec4(mix(ink,haze,f*(0.22+0.78*f)),1.0);
        }`);
      gl.bindAttribLocation(program,0,'position');gl.bindAttribLocation(program,1,'color');gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
      const uniforms=['focal','haze','fog'].map(s=>gl.getUniformLocation(program,s));
      return ()=>{
        if(gl.isContextLost())throw Error('WebGL context lost');
        if(out.width!==canvas.width||out.height!==canvas.height){out.width=canvas.width;out.height=canvas.height;}
        gl.viewport(0,0,out.width,out.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(uniforms[0],cam.focal/240);gl.uniform3f(uniforms[1],...haze);gl.uniform1f(uniforms[2],fog);
        gl.bufferData(gl.ARRAY_BUFFER,vertices.subarray(0,len),gl.STREAM_DRAW);
        if(divider){gl.drawArrays(gl.TRIANGLES,0,divider/6);gl.clear(gl.DEPTH_BUFFER_BIT);}
        gl.drawArrays(gl.TRIANGLES,divider/6,(len-divider)/6);return out;
      };
    }
    // Same geometry on devices without WebGL. Clip in camera space, then
    // interpolate reciprocal depth. This keeps intersecting surfaces ordered.
    function software(){
      const out=document.createElement('canvas'),cx=out.getContext('2d');
      let w,h,z,frame,pix,focal;
      function tri(a,b,c,i){
        const A=1/a[2],B=1/b[2],C=1/c[2];
        const x=w/2+a[0]*focal*A,y=h/2-a[1]*focal*A,u=w/2+b[0]*focal*B,v=h/2-b[1]*focal*B,r=w/2+c[0]*focal*C,s=h/2-c[1]*focal*C;
        const left=Math.max(0,Math.floor(Math.min(x,u,r))),right=Math.min(w-1,Math.ceil(Math.max(x,u,r)));
        const top=Math.max(0,Math.floor(Math.min(y,v,s))),bottom=Math.min(h-1,Math.ceil(Math.max(y,v,s)));
        if(right<left||bottom<top)return;
        const d=(v-s)*(x-r)+(r-u)*(y-s);if(Math.abs(d)<1e-8)return;
        const dx=(v-s)/d,dy=(r-u)/d,ex=(s-y)/d,ey=(x-r)/d;
        const red=vertices[i+3],green=vertices[i+4],blue=vertices[i+5];
        for(let j=top;j<=bottom;j++){
          let t=(left+.5-r)*dx+(j+.5-s)*dy,q=(left+.5-r)*ex+(j+.5-s)*ey;
          for(let k=left,id=j*w+left;k<=right;k++,id++,t+=dx,q+=ex){
            if(t<-.000001||q<-.000001||t+q>1.000001)continue;
            const near=C+(A-C)*t+(B-C)*q;
            if(near<z[id]||near<.0002)continue;
            z[id]=near;
            const f=Math.min(1,1/(near*fog)),m=f*(.22+.78*f),p=id*4;
            pix[p]=(red+(haze[0]-red)*m)*255;pix[p+1]=(green+(haze[1]-green)*m)*255;
            pix[p+2]=(blue+(haze[2]-blue)*m)*255;pix[p+3]=255;
          }
        }
      }
      function cut(a,b){
        const t=(.1-a[2])/(b[2]-a[2]);return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,.1];
      }
      return ()=>{
        const width=Math.min(720,canvas.width);
        if(w!==width){
          w=out.width=width;h=out.height=Math.round(w/1.5);z=new Float32Array(w*h);
          frame=cx.createImageData(w,h);pix=frame.data;
        }
        z.fill(0);pix.fill(0);focal=cam.focal*w/720;
        for(let i=0;i<len;i+=18){
          if(i===divider&&divider)z.fill(0);
          const a=vertices.subarray(i,i+3),b=vertices.subarray(i+6,i+9),c=vertices.subarray(i+12,i+15);
          if(Math.min(a[2],b[2],c[2])>=.1){tri(a,b,c,i);continue;}
          let prev=c;const poly=[];
          for(const p of [a,b,c]){
            if((p[2]<.1)!==(prev[2]<.1))poly.push(cut(prev,p));
            if(p[2]>=.1)poly.push(p);prev=p;
          }
          for(let j=2;j<poly.length;j++)tri(poly[0],poly[j-1],poly[j],i);
        }
        cx.putImageData(frame,0,0);return out;
      };
    }
    function finish(){
      const grad=ctx.createLinearGradient(0,0,0,Math.max(60,240+cam.focal*cam.f[1]/Math.max(.01,cam.u[1])));
      grad.addColorStop(0,sky);grad.addColorStop(1,horizon);ctx.fillStyle=grad;ctx.fillRect(0,0,720,480);
      if(sun&&sun[0][2]>.01){
        const [[x,y,z],r,c]=sun,X=360+cam.focal*x/z,Y=240-cam.focal*y/z;
        const glow=ctx.createRadialGradient(X,Y,0,X,Y,r*4);
        glow.addColorStop(0,c+'bf');glow.addColorStop(1,c+'00');ctx.fillStyle=glow;
        ctx.fillRect(X-r*4,Y-r*4,r*8,r*8);ctx.beginPath();ctx.arc(X,Y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
      }
      if(!len)return;
      if(!device){try{device=hardware();}catch(_){}if(!device)device=software();}
      let image;
      try{image=device();}catch(_){device=software();image=device();}
      ctx.drawImage(image,0,0,720,480);
    }
    return {command,finish};
  }
  /* --- END space --- */
  /* --- sound --- */
  // Named voices live for as long as the program submits them. Short effects
  // have independent envelopes. All audio nodes belong to this stage only.
  function mixer(audio){
    const tracks=new Map(),voices=new Set(),active=new Set();
    let noise=null;
    function create(type,hz,pan){
      const gain=audio.createGain(),panner=audio.createStereoPanner?.();
      let source,pitch;
      if(type==='noise'){
        if(!noise){
          noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
          const data=noise.getChannelData(0);let n=1234;
          for(let i=0;i<data.length;i++){n=Math.imul(n,1664525)+1013904223|0;data[i]=n/2147483648;}
        }
        source=audio.createBufferSource();source.buffer=noise;source.loop=true;pitch=source.playbackRate;
      }else{source=audio.createOscillator();source.type=type;pitch=source.frequency;}
      gain.gain.value=0;pitch.value=type==='noise'?hz/440:hz;
      source.connect(gain);
      if(panner){panner.pan.value=pan;gain.connect(panner);panner.connect(audio.destination);}
      else gain.connect(audio.destination);
      const v={source,gain:gain.gain,pitch,type,pan:panner?.pan};
      voices.add(v);source.onended=()=>{voices.delete(v);source.disconnect();gain.disconnect();panner?.disconnect();};
      source.start();return v;
    }
    function release(v){
      if(v.releasing)return;v.releasing=true;
      const t=audio.currentTime;
      v.gain.cancelScheduledValues(t);v.gain.setTargetAtTime(0,t,.009);v.source.stop(t+.05);
    }
    function play(kind,id,hz,end,dt,type,volume,pan){
      if(audio.state!=='running'||!volume)return;
      const t=audio.currentTime,k=type==='noise'?1/440:1,amp=volume*.32;
      if(kind==='effect'){
        if(voices.size>=48)return;
        const v=create(type,hz,pan);
        v.pitch.exponentialRampToValueAtTime(end*k,t+dt);
        v.gain.setValueAtTime(0,t);v.gain.linearRampToValueAtTime(amp,t+.005);
        v.gain.exponentialRampToValueAtTime(.00001,t+dt);v.source.stop(t+dt+.01);return;
      }
      let v=tracks.get(id);
      if(v&&v.type!==type){release(v);tracks.delete(id);v=null;}
      if(!v){if(voices.size>=48)return;v=create(type,hz,pan);tracks.set(id,v);}
      active.add(id);
      v.pitch.setTargetAtTime(hz*k,t,.018);v.gain.setTargetAtTime(amp,t,.014);v.pan?.setTargetAtTime(pan,t,.016);
    }
    function end(){
      for(const [id,v] of tracks)if(!active.has(id)){release(v);tracks.delete(id);}
      active.clear();
    }
    function quiet(){for(const v of voices)release(v);active.clear();tracks.clear();}
    return {play,end,quiet};
  }
  /* --- END sound --- */
  function renderer(canvas){
    const c=canvas.getContext('2d',{alpha:false});
    let factor;
    function resize(ratio){
      if(factor===ratio)return;
      factor=ratio;canvas.width=Math.round(720*ratio);canvas.height=Math.round(480*ratio);
      c.scale(ratio,ratio);c.lineCap='round';c.lineJoin='round';
    }
    resize(2);
    const methods={
      background(color){c.fillStyle=color;c.fillRect(0,0,720,480);},
      gradient(a,b){
        const fill=c.createLinearGradient(0,0,0,480);fill.addColorStop(0,a);fill.addColorStop(1,b);
        c.fillStyle=fill;c.fillRect(0,0,720,480);
      },
      glow(x,y,r,col){
        if(!r)return;const fill=c.createRadialGradient(x,y,0,x,y,r);
        fill.addColorStop(0,col);fill.addColorStop(1,'transparent');
        c.fillStyle=fill;c.fillRect(x-r,y-r,r*2,r*2);
      },
      circle(x,y,r,col){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();},
      ring(x,y,r,col,w=1){if(!w)return;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle=col;c.lineWidth=w;c.stroke();},
      line(x,y,x2,y2,col,w=1){if(!w)return;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=w;c.stroke();},
      ellipse(x,y,a,b,angle,col,w=1){
        if(!w)return;c.beginPath();c.ellipse(x,y,a,b,angle,0,Math.PI*2);
        c.strokeStyle=col;c.lineWidth=w;c.stroke();
      },
      star(x,y,r,color,angle=0){
        c.save();c.translate(x,y);c.rotate(angle);c.beginPath();c.moveTo(0,-r);
        const k=.105*r;
        c.quadraticCurveTo(k,-k,r,0);c.quadraticCurveTo(k,k,0,r);
        c.quadraticCurveTo(-k,k,-r,0);c.quadraticCurveTo(-k,-k,0,-r);
        c.closePath();c.fillStyle=color;c.fill();c.restore();
      },
      rect(x,y,w,h,color,r=0){
        c.fillStyle=color;if(!r||!c.roundRect)c.fillRect(x,y,w,h);
        else{c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
      },
      text(value,x,y,size,color,align='center'){
        if(!size)return;
        c.font='600 '+Math.min(size,2048)+'px system-ui, Noto Sans CJK SC, sans-serif';c.textBaseline='middle';
        c.textAlign=({'左':'left','居中':'center','右':'right'})[align]||align;
        c.fillStyle=color;c.fillText(value,x,y);
      },
      polygon(points,color){c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fillStyle=color;c.fill();},
      path(points,color,w=1){if(!w)return;c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.strokeStyle=color;c.lineWidth=w;c.stroke();}
    };
    let space,pending=false;
    function finish(){if(pending){space.finish();pending=false;}}
    function emit(name,args){
      if(name.endsWith('3')){
        if(!space)space=space3D(canvas,c);
        space.command(name,args);pending=true;
      }else{finish();methods[name](...args);}
    }
    return {resize,emit,finish,clear(){pending=false;methods.background('#0b1020');}};
  }

  // Only the backing pixel buffer is resized. The logical coordinate system,
  // simulation state, input semantics and replay stream never depend on quality.
  function adaptive(target){
    const levels=[.75,1,1.5,2];
    let index=3,seconds=0,n=0,miss=0,spare=0,fps=null,switches=0;
    const report=()=>({target,fps,scale:levels[index],switches});
    function observe(dt){
      if(!target)return null;
      // A slow visible frame is evidence of load. Only explicit discontinuities
      // (pause, visibility change, invalid clock) should reset this window.
      if(!(dt>0)||!Number.isFinite(dt)){n=seconds=miss=spare=0;return report();}
      seconds+=dt;n++;
      if(n>=24||seconds>=.8){
        fps=Math.round(n/seconds*10)/10;seconds=n=0;
        miss=fps<target*.88?miss+1:0;
        spare=fps>=target*.98?spare+1:0;
        const next=miss>=2?Math.max(0,index-1):spare>=4?Math.min(levels.length-1,index+1):index;
        if(next!==index){index=next;switches++;miss=spare=0;}
      }
      return report();
    }
    return {observe,report};
  }
  function stage(canvas,update,onError) {
    let options={},rev=0,storageOK=true;
    const temporary=new Map(),protectedKeys=new Set();
    function save(){
      if(!vm||rev===vm.rev)return;
      rev=vm.rev;
      if(options.key&&vm.memory.size){
        const data=JSON.stringify(vm.snapshot());
        try{
          if(protectedKeys.has(options.key))throw Error('存档需要修复');
          localStorage.setItem(options.key,data);temporary.delete(options.key);storageOK=true;
        }catch(_){temporary.set(options.key,data);storageOK=false;}
      }
    }
    function refresh(auto=true){
      pause();draw.clear();
      if(vm.animated)vm.frame(0,pointer);
      if(auto)play();save();update(vm,true);
    }
    function select(kind){
      if(!vm)return;
      try{vm.select(kind);refresh();}
      catch(e){pause();onError(e,true);}
    }
    function dispatch(id,value){
      if(!vm)return;
      try{
        const prev=vm.current;
        vm.dispatch(id,value);save();
        if(vm.current!==prev)refresh();
        else if(value===undefined)update(vm,true);
      }catch(e){onError(e,false);}
    }
    const pointer={x:360,y:240,down:false,tap:false};
    const keys=new Set();let tick=0,vm=null,prev=0,playing=false,lastUI=0;
    const draw=renderer(canvas);pointer.keys=keys;
    let quality=null;
    let audio=null,voices=0,mix=null;
    const fingers=new Map();pointer.touches=[];pointer.taps=[];
    function collect(){pointer.touches=Array.from(fingers.values());pointer.down=fingers.size>0;}
    function releaseInput(){
      fingers.clear();collect();keys.clear();pointer.tap=false;pointer.taps=[];mix?.quiet();
    }
    function sound(...args){if(!document.hidden&&focused)mix?.play(...args);}
    let focused=true;
    function unlock(){
      try{
        focused=true;
        if(!audio&&root.AudioContext){audio=new root.AudioContext();mix=mixer(audio);}
        if(audio?.state==='suspended')audio.resume().catch(()=>{});
      }catch(_){}
    }
    function tone(hz,duration,volume){
      if(!audio||audio.state!=='running'||voices>10||!volume)return;
      const start=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
      osc.type='sine';osc.frequency.value=hz;
      gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(volume*.38,start+.006);
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      osc.connect(gain);gain.connect(audio.destination);
      voices++;osc.onended=()=>{voices--;osc.disconnect();gain.disconnect();};
      osc.start(start);osc.stop(start+duration+.015);
    }
    function move(e){
      const r=canvas.getBoundingClientRect();
      if(!r.width)return;
      pointer.x=Math.max(0,Math.min(720,720*(e.clientX-r.left)/r.width));
      pointer.y=Math.max(0,Math.min(480,480*(e.clientY-r.top)/r.height));
    }
    function touch(e){return {id:e.pointerId,x:pointer.x,y:pointer.y};}
    canvas.addEventListener('pointerdown',e=>{
      unlock();canvas.focus({preventScroll:true});move(e);pointer.tap=true;
      if(fingers.size<10){fingers.set(e.pointerId,touch(e));collect();}
      if(pointer.taps.length<10)pointer.taps.push(touch(e));
      try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    });
    canvas.addEventListener('pointermove',e=>{
      move(e);if(fingers.has(e.pointerId)){fingers.set(e.pointerId,touch(e));collect();}
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(e?.pointerId==null)fingers.clear();else fingers.delete(e.pointerId);collect();});
    canvas.addEventListener('keydown',e=>{
      if(!e.repeat)unlock();keys.add(e.code);
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Enter'].includes(e.code)){
        e.preventDefault();keys.add(e.code);
        if(!e.repeat&&['Space','Enter'].includes(e.code)){pointer.tap=true;pointer.down=true;}
      }
    });
    canvas.addEventListener('keyup',e=>{keys.delete(e.code);if(['Space','Enter'].includes(e.code))collect();});
    canvas.addEventListener('blur',()=>{focused=false;releaseInput();});
    canvas.addEventListener('focus',()=>{focused=true;});
    function pause(){playing=false;cancelAnimationFrame(tick);prev=0;releaseInput();}
    function next(now) {
      if(!playing)return;
      let dt=prev?(now-prev)*.001:1/60;
      if(quality){
        vm.performance=quality.observe(prev&&!document.hidden?dt:0);
        draw.resize(vm.performance.scale);
      }
      prev=now;dt=Math.min(.08,dt);
      pointer.x=Math.max(0,Math.min(720,pointer.x+dt*540*(keys.has('ArrowRight')-keys.has('ArrowLeft'))));
      pointer.y=Math.max(0,Math.min(480,pointer.y+dt*540*(keys.has('ArrowDown')-keys.has('ArrowUp'))));
      try{vm.frame(dt,pointer);mix?.end();save();pointer.tap=false;pointer.taps=[];
        if(now-lastUI>140){lastUI=now;update(vm,false);}
      }catch(e){pause();onError(e,true);return;}
      if(playing)tick=requestAnimationFrame(next);
    }
    function play(){if(vm?.animated&&!playing){playing=true;tick=requestAnimationFrame(next);}}
    function start(src,params={},auto=true,opts={}){
      pause();vm=null;draw.clear();options=opts;storageOK=true;rev=0;
      let state,migrate=false;
      if(opts.key){
        let item=temporary.get(opts.key);
        if(item!==undefined)storageOK=false;
        else try{
          item=localStorage.getItem(opts.key);
          if(item===null&&opts.legacyKey){
            item=localStorage.getItem(opts.legacyKey);migrate=item!==null;
          }
        }catch(_){storageOK=false;}
        if(item!=null)try{
          state=JSON.parse(item);
          if(!state||typeof state!=='object'||Array.isArray(state))throw Error('存档格式无效');
        }catch(_){
          state=undefined;storageOK=false;migrate=false;protectedKeys.add(opts.key);
        }
      }
      pointer.down=false;pointer.x=360;pointer.y=240;keys.clear();
      try{
        draw.resize(2);
        vm=Xingliu.run(src,{draw,tone,sound,params,state,view:opts.view,history:opts.history||0});
        quality=vm.program.fps?adaptive(vm.program.fps):null;
        vm.performance=quality?.report();
        if(vm.animated)vm.frame(0,pointer);
        // Copy only after the runtime accepted the state. Never remove the old key.
        if(migrate)rev=-1;
        if(auto)play();save();update(vm,true);return vm;
      }catch(e){pause();vm=null;onError(e,true);return null;}
    }
    document.addEventListener('visibilitychange',()=>{prev=0;releaseInput();});
    return {start,pause,play,select,dispatch,sync:save,get storageOK(){return storageOK;},get playing(){return playing;},get vm(){return vm;}};
  }
  root.XingHost={stage,renderer,adaptive,mixer};
})(globalThis);
