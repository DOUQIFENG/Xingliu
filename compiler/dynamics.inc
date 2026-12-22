  // Translation-only rigid bodies. Bodies use ordinary immutable Xingliu records,
  // so an imagined future needs neither a parallel engine nor special snapshots.
  const add3=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const scale3=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm3=a=>Math.hypot(...a);
  const clamp3=(x,l,h)=>Math.max(l,Math.min(h,x));
  function vec3(x,t){
    if(!Array.isArray(x)||x.length!==3||!x.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e12))
      fail(t,'三维向量应为 [x, y, z]，每个数的绝对值不超过 1 万亿。');
    return x;
  }
  function unit3(a,t){
    const d=norm3(a);if(d<1e-12)fail(t,'方向向量不能为零。');return scale3(a,1/d);
  }
  function range3(x,a,b,t){
    if(!Number.isFinite(x)||x<a||x>b)fail(t,'参数需要是 '+a+' 到 '+b+' 之间的数。');return x;
  }
  function gameSeconds(x,t){
    if(x instanceof Q){match(x,quantity(1,'秒',t),t);return x.n;}
    return number(x,t);
  }
  function installDynamics(vm,def){
    for(const [label,fn] of [['向量加 add3',add3],['向量减 sub3',sub3],['点乘 dot3',dot3],['叉乘 cross3',cross3]]){
      def(label,2,([a,b],t)=>fn(vec3(a,t),vec3(b,t)));
    }
    def('向量长 length3',1,([v],t)=>norm3(vec3(v,t)));
    def('单位向量 normalize3',1,([v],t)=>unit3(vec3(v,t),t));
    def('向量缩放 scale3',2,([v,s],t)=>vec3(scale3(vec3(v,t),number(s,t)),t));
    def('轮胎余力 tireGrip',2,([grip,long],t)=>{
      range3(grip,0,1e10,t);number(long,t);return Math.sqrt(Math.max(0,grip*grip-long*long));
    });
    def('定步更新 fixedStep',2,([period,fn],t)=>{
      if(vm.tx||vm.viewMode||vm.checking||!vm.inFrame||vm.fixedBusy||vm.fixedUsed)
        fail(t,'每帧只能执行一次定步更新，不能嵌套或放入预演。');
      if(!(fn instanceof Fn)||fn.native||fn.params.length||fn.action)fail(t,'定步更新需要一个无参函数。');
      const dt=range3(gameSeconds(period,t),.001,1,t);
      const old=['时间','time','间隔','dt','帧数','frameCount'].map(n=>vm.base.vars.get(n)),save=old.map(v=>v.value);
      vm.fixedUsed=vm.fixedBusy=true;
      vm.fixedRest+=save[2];let steps=0;
      try{
        while(vm.fixedRest+1e-10>=dt){
          vm.cost(5,t);vm.fixedRest=Math.max(0,vm.fixedRest-dt);vm.fixedTime+=dt;vm.fixedTicks++;steps++;
          old[0].value=old[1].value=vm.fixedTime;old[2].value=old[3].value=dt;
          old[4].value=old[5].value=vm.fixedTicks;
          vm.call(fn,[],t);
        }
      }finally{vm.fixedBusy=false;old.forEach((s,i)=>s.value=save[i]);}
      return steps;
    });
    def('重置定步 resetFixed',0,(_,t)=>{
      if(vm.tx||vm.checking||vm.viewMode||vm.fixedBusy)fail(t,'不能在预演、界面或定步函数内重置时钟。');
      vm.fixedTicks=vm.fixedRest=vm.fixedTime=0;return null;
    });
    function create(pos,vel,size,mass,bounce,mu,sensor,t){
      const p=vec3(pos,t),v=vec3(vel,t);
      if(typeof size==='number')range3(size,1e-6,1e9,t);
      else vec3(size,t).forEach(k=>range3(k,1e-6,1e9,t));
      range3(mass,0,1e10,t);if(mass>0&&mass<1e-8)fail(t,'质量过小。');
      return {p,v:mass?v:[0,0,0],size,w:mass?1/mass:0,mass,e:range3(bounce,0,1,t),mu:range3(mu,0,5,t),sensor:truth(sensor,t)};
    }
    function load(v,t){
      if(!(v instanceof Record))fail(t,'请传入刚体记录。');
      const f=v.fields;
      return create(f.get('位置'),f.get('速度'),f.get('尺寸'),f.get('质量'),f.get('弹性'),f.get('摩擦'),f.get('感应'),t);
    }
    function store(a,t){
      return futureRecord({位置:vec3(a.p,t),速度:vec3(a.v,t),尺寸:a.size,质量:a.mass,弹性:a.e,摩擦:a.mu,感应:a.sensor});
    }
    def('刚体 body3',4,([p,v,s,m,e=.3,mu=.45,trigger=false],t)=>store(create(p,v,s,m,e,mu,trigger,t),t),7);
    function boxSphere(a,b){
      const r=b.size,d=sub3(b.p,a.p),h=scale3(a.size,.5);
      const delta=d.map((n,i)=>n-clamp3(n,-h[i],h[i])),l=norm3(delta);
      if(l>r+1e-9)return null;
      if(l>1e-9)return {n:scale3(delta,1/l),depth:Math.max(0,r-l)};
      const gap=h.map((x,i)=>x-Math.abs(d[i])),k=gap.indexOf(Math.min(...gap)),n=[0,0,0];
      n[k]=d[k]<0?-1:1;return {n,depth:r+gap[k]};
    }
    function contact(a,b){
      const A=Array.isArray(a.size),B=Array.isArray(b.size);
      if(A&&!B)return boxSphere(a,b);
      if(!A&&B){const c=boxSphere(b,a);if(c)c.n=scale3(c.n,-1);return c;}
      const d=sub3(b.p,a.p);
      if(A){
        const overlap=d.map((n,i)=>(a.size[i]+b.size[i])*.5-Math.abs(n)),depth=Math.min(...overlap);
        if(depth< -1e-9)return null;
        const k=overlap.indexOf(depth),n=[0,0,0];n[k]=d[k]<0?-1:1;
        return {n,depth:Math.max(0,depth)};
      }
      const r=a.size+b.size,l=norm3(d);
      return l>r+1e-9?null:{n:l>1e-9?scale3(d,1/l):[1,0,0],depth:Math.max(0,r-l)};
    }
    def('发生碰撞 overlaps3',2,([a,b],t)=>!!contact(load(a,t),load(b,t)));
    def('施加冲量 impulse3',2,([v,j],t)=>{
      const a=load(v,t);a.v=add3(a.v,scale3(vec3(j,t),a.w));return store(a,t);
    });
    def('施力 force3',3,([v,f,dt],t)=>{
      const a=load(v,t);a.v=add3(a.v,scale3(vec3(f,t),a.w*range3(gameSeconds(dt,t),0,1,t)));return store(a,t);
    });
    function solve(a,b,c){
      const w=a.w+b.w;if(!w||a.sensor||b.sensor)return 0;
      const n=c.n;
      if(c.depth>0){
        a.p=sub3(a.p,scale3(n,c.depth*a.w/w));b.p=add3(b.p,scale3(n,c.depth*b.w/w));
      }
      const dv=sub3(b.v,a.v),normal=dot3(n,dv);
      if(normal>=0)return 0;
      const bounce=Math.min(a.e,b.e),j=-(1+(normal<-.2?bounce:0))*normal/w;
      const tangent=sub3(dv,scale3(n,normal)),speed=norm3(tangent);
      const friction=speed>1e-10?Math.min(speed/w,j*Math.sqrt(a.mu*b.mu))/speed:0;
      const impulse=sub3(scale3(n,j),scale3(tangent,friction));
      a.v=sub3(a.v,scale3(impulse,a.w));b.v=add3(b.v,scale3(impulse,b.w));return j;
    }
    def('物理步进 physics3',2,([items,duration,g=[0,-9.81,0],sub=2,drag=0],t)=>{
      list(items,t);if(items.length>128)guard(t,'单个物理世界最多 128 个刚体。');
      const dt=range3(gameSeconds(duration,t),0,.5,t);vec3(g,t);range3(integer(sub,t),1,32,t);range3(drag,0,100,t);
      const bs=items.map(o=>load(o,t)),events=new Map(),h=dt/sub,decay=Math.exp(-drag*h);
      vm.cost(sub*(bs.length*6+bs.length*bs.length*2),t);
      for(let k=0;k<sub;k++){
        for(const a of bs)if(a.w){
          a.v=scale3(add3(a.v,scale3(g,h)),decay);a.p=add3(a.p,scale3(a.v,h));
        }
        for(let pass=0;pass<3;pass++)for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){
          const a=bs[i],b=bs[j];if(!a.w&&!b.w)continue;
          const c=contact(a,b);if(!c)continue;
          const impulse=dt?solve(a,b,c):0,key=i*128+j;
          const prev=events.get(key);
          if(!prev||prev.fields.get('冲量')<impulse)events.set(key,futureRecord({甲:i,乙:j,法线:c.n,深度:c.depth,冲量:impulse,感应:a.sensor||b.sensor}));
        }
      }
      return futureRecord({物体:bs.map(x=>store(x,t)),碰撞:[...events.values()]});
    },5);
    def('射线检测 raycast3',3,([items,origin,dir,limit=1e9],t)=>{
      vec3(origin,t);const d=unit3(vec3(dir,t),t);range3(limit,0,1e12,t);vm.cost(12*list(items,t).length,t);
      let best=null;
      for(let i=0;i<items.length;i++){
        const a=load(items[i],t),o=sub3(origin,a.p);
        let near=0,far=limit;
        if(typeof a.size==='number'){
          const b=dot3(o,d),s=b*b-dot3(o,o)+a.size*a.size;if(s<0)continue;
          const q=Math.sqrt(s);near=Math.max(0,-b-q);far=Math.min(limit,-b+q);
        }else for(let k=0;k<3;k++){
          const r=a.size[k]*.5;
          if(Math.abs(d[k])<1e-12){if(Math.abs(o[k])>r){far=-1;break;}continue;}
          const l=(-r-o[k])/d[k],h=(r-o[k])/d[k];
          near=Math.max(near,Math.min(l,h));far=Math.min(far,Math.max(l,h));
        }
        if(near>far||(best&&near>=limit))continue;
        limit=near;best=futureRecord({编号:i,距离:near,位置:add3(origin,scale3(d,near))});
      }
      return best;
    },4);
  }
