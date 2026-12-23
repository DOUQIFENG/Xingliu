  // Host-independent protocol. Only confirmed frames are allowed to emit effects.
  function installGame(vm,def){
    const zero=[0,0,0];
    const label=(name,t)=>{
      if(!string(name,t).trim()||name.length>64)fail(t,'时刻名需要 1 到 64 个字符。');
      return name;
    };
    def('支持时刻 canMarkTime',0,()=>!!vm.rewindable);
    def('已有时刻 hasMoment',1,([name],t)=>vm.marks.has(label(name,t)));
    def('回溯数据 returnData',0,()=>vm.returnData);
    function request(name,t,save,data=null){
      visible(t);label(name,t);
      if(vm.fixedBusy)fail(t,'请在定步更新结束后操作时刻。');
      if(!vm.rewindable)fail(t,'时刻需要能建立快照的单入口游戏，请先判断 支持时刻()。');
      if(vm.pendingMark!==null||vm.pendingJump!==null)fail(t,'一帧只能保存或返回一个时刻。');
      if(save){
        if(!vm.marks.has(name)&&vm.marks.size>=8)guard(t,'最多保留 8 个命名时刻。重用同名时刻可以更新它。');
        vm.pendingMark=name;
      }else{
        if(!vm.marks.has(name))return false;
        const count={n:0};
        encode(data,t,count);
        if(count.n>1024||count.chars>16384)guard(t,'回溯数据最多 1024 个值和 16384 个字符。');
        vm.cost(count.n,t);vm.pendingJump={name,data};
      }
      return true;
    }
    def('保存时刻 markTime',1,([name],t)=>request(name,t,true));
    def('回到时刻 returnTo',1,([name,data],t)=>request(name,t,false,data),2);
    function visible(t){
      if(vm.tx||vm.checking||vm.viewMode||!vm.inFrame)fail(t,'三维绘图、时刻、游戏按钮和声音只能放在游戏或每帧逻辑中，不能放进预演。');
    }
    function color(x,t){
      if(!/^#[\da-f]{6}$/i.test(string(x,t)))fail(t,'三维颜色使用六位十六进制，例如 "#ff815d"。');
      return x;
    }
    function emit(name,args,t,triangles=0){
      visible(t);
      if(!vm.scene3||vm.overlay3)fail(t,'请先用 场景3D 设置相机，并把二维界面画在三维场景之后。');
      if(++vm.shapes>4000||(vm.faces3+=triangles)>48000)guard(t,'每帧最多 4000 次绘图、48000 个三角形。');
      vm.cost(triangles,t);vm.drawing=true;vm.draw?.emit(name,args);return null;
    }
    def('场景3D scene3',3,([eye,aim,fov,top='#112750',haze='#fbd4ad',distance=300],t)=>{
      visible(t);if(vm.scene3)fail(t,'每帧只能定义一次场景3D。');
      const f=unit3(sub3(vec3(aim,t),vec3(eye,t)),t),r=unit3(cross3(Math.abs(f[1])>.99999?[0,0,-1]:[0,1,0],f),t);
      const focal=240/Math.tan(range3(fov,10,150,t)*Math.PI/360);
      vm.scene3={eye,f,r,u:cross3(f,r),focal};
      return emit('scene3',[vm.scene3,color(top,t),color(haze,t),range3(distance,1,5000,t)],t);
    },6);
    def('远景结束 endBackdrop3',0,(_,t)=>{
      visible(t);
      if(vm.depth3||vm.backdrop3)fail(t,'远景结束需在根坐标下调用，每帧至多一次。');
      vm.backdrop3=true;return emit('backdrop3',[],t);
    });
    def('投影3D project3',1,([v],t)=>{
      const c=vm.scene3;if(!c)fail(t,'需要先设置场景3D。');
      const d=sub3(vec3(v,t),c.eye),z=dot3(d,c.f);
      return z<.1?null:[360+c.focal*dot3(d,c.r)/z,240-c.focal*dot3(d,c.u)/z,z];
    });
    def('光源3D light3',1,([v,col='#ffffff',ambient=.45,power=.65],t)=>
      emit('light3',[unit3(vec3(v,t),t),color(col,t),range3(ambient,0,2,t),range3(power,0,4,t)],t),4);
    def('日轮3D sun3',3,([v,r,col],t)=>emit('sun3',[unit3(vec3(v,t),t),range3(r,1,400,t),color(col,t)],t));
    function sizes(s,t){vec3(s,t).forEach(n=>range3(n,1e-6,1e6,t));return s;}
    def('进入局部 push3',1,([p,r=zero,s=[1,1,1]],t)=>{
      if(++vm.depth3>32)guard(t,'局部坐标嵌套最多 32 层。');
      return emit('push3',[vec3(p,t),vec3(r,t),sizes(s,t)],t);
    },3);
    def('退出局部 pop3',0,(_,t)=>{
      if(!vm.depth3)fail(t,'没有可退出的局部坐标。');
      vm.depth3--;return emit('pop3',[],t);
    });
    const intensity=(k,t)=>range3(k,0,1,t);
    def('方块3D box3',3,([p,s,c,r=zero,e=0],t)=>emit('box3',[vec3(p,t),sizes(s,t),color(c,t),vec3(r,t),intensity(e,t)],t,12),5);
    def('球体3D sphere3',3,([p,d,c,e=0],t)=>{
      const s=range3(d,1e-6,1e6,t);
      return emit('sphere3',[vec3(p,t),[s,s,s],color(c,t),zero,intensity(e,t)],t,168);
    },4);
    def('圆柱3D cylinder3',4,([p,d,h,c,r=zero,e=0],t)=>{
      return emit('cylinder3',[vec3(p,t),sizes([d,h,d],t),color(c,t),vec3(r,t),intensity(e,t)],t,48);
    },6);
    def('四边形3D face3',5,([a,b,c,d,col,e=0],t)=>
      emit('face3',[[a,b,c,d].map(x=>vec3(x,t)),color(col,t),intensity(e,t)],t,2),6);
    def('网格3D mesh3',3,([v,f,col,e=0],t)=>{
      if(list(v,t).length<3||!list(f,t).length||f.length%3)fail(t,'网格需要顶点和每三个一组的三角形下标。');
      vm.cost(v.length*3+f.length,t);v.forEach(a=>vec3(a,t));f.forEach(i=>range3(integer(i,t),0,v.length-1,t));
      return emit('mesh3',[v,f,color(col,t),intensity(e,t)],t,f.length/3);
    },4);
    function hits(points,x,y,w,h,t){
      number(x,t);number(y,t);range3(w,0,1e6,t);range3(h,0,1e6,t);
      return points.some(p=>p.x>=x&&p.x<x+w&&p.y>=y&&p.y<y+h);
    }
    def('触区 heldIn',4,([x,y,w,h],t)=>hits(vm.touches,x,y,w,h,t));
    def('点中 tappedIn',4,([x,y,w,h],t)=>hits(vm.taps,x,y,w,h,t));
    def('触点 touches',0,()=>vm.touches.map(p=>futureRecord({编号:p.id,横:p.x,纵:p.y})));
    def('摇杆 stick',3,([x,y,r],t)=>{
      number(x,t);number(y,t);range3(r,.01,1e6,t);
      for(const p of vm.touches){
        const a=(p.x-x)/r,b=(p.y-y)/r,d=Math.hypot(a,b);
        if(d<=1.6)return [a/Math.max(1,d),b/Math.max(1,d)];
      }
      return [0,0];
    });
    def('游戏按钮 gameButton',5,([title,x,y,w,h,bg='#26495e',ink='#ffffff',fs=18],t)=>{
      visible(t);string(title,t);range3(fs,1,256,t);
      const hit=hits(vm.taps,x,y,w,h,t);
      const paint=(name,args)=>vm.call(vm.base.vars.get(name).value,args,t);
      paint('矩形',[x,y,w,h,bg,Math.min(w/2,h/2,10)]);
      if(hits(vm.touches,x,y,w,h,t))paint('矩形',[x,y,w,h,'#ffffff25',Math.min(w/2,h/2,10)]);
      paint('文字',[title,x+w/2,y+h/2,fs,ink]);return hit;
    },8);
    const waves=new Map([['正弦','sine'],['方波','square'],['三角','triangle'],['锯齿','sawtooth'],['噪声','noise']]);
    function sound(kind,id,hz,end,len,wave,gain,pan,t){
      visible(t);const type=waves.get(wave)||wave;
      if(![...waves.values()].includes(type))fail(t,'声音波形应为正弦、方波、三角、锯齿或噪声。');
      range3(hz,16,16000,t);range3(end,16,16000,t);range3(gain,0,1,t);range3(pan,-1,1,t);
      if(string(id,t).length>80||++vm.sounds3>24)guard(t,'音轨名称最多 80 字，每帧最多 24 次声音指令。');
      if(!vm.muted)vm.opts.sound?.(kind,id,hz,end,len,type,gain,pan);return null;
    }
    def('音轨 trackSound',2,([id,hz,wave='正弦',gain=.2,pan=0],t)=>sound('track',id,hz,hz,0,wave,gain,pan,t),5);
    def('音效 soundEffect',3,([hz,end,dt,wave='正弦',gain=.32,pan=0],t)=>sound('effect','',hz,end,range3(gameSeconds(dt,t),.01,5,t),wave,gain,pan,t),6);
    def('乐段 sequenceSound',3,([id,notes,tempo,wave='三角',gain=.2,pan=0,clock=vm.totalTime],t)=>{
      range3(tempo,16,800,t);range3(clock,0,1e10,t);
      if(!list(notes,t).length||notes.length>512)fail(t,'乐段需要 1 至 512 个频率，休止写 0。');
      vm.cost(notes.length,t);for(const note of notes)if(note!==0)range3(note,16,16000,t);
      const beat=clock*tempo/60,n=notes[Math.floor(beat)%notes.length];
      return sound('track',id,n||220,n||220,0,wave,range3(gain,0,1,t)*(n?Math.min(1,5*(1-beat%1)):0),pan,t);
    },7);
  }
