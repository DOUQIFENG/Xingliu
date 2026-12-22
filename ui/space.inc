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
