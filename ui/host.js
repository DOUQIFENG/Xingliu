/* The canvas adapter and frame scheduler are shared by the editor and exported programs. */
(function(root){
  'use strict';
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
        c.font='600 '+Math.min(size,2048)+'px system-ui, sans-serif';c.textBaseline='middle';
        c.textAlign=({'左':'left','居中':'center','右':'right'})[align]||align;
        c.fillStyle=color;c.fillText(value,x,y);
      },
      polygon(points,color){c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fillStyle=color;c.fill();},
      path(points,color,w=1){if(!w)return;c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.strokeStyle=color;c.lineWidth=w;c.stroke();}
    };
    return {resize,emit:(name,values)=>methods[name](...values),clear:()=>methods.background('#0b1020')};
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
    let audio=null,voices=0;
    function unlock(){
      try{
        if(!audio&&root.AudioContext)audio=new root.AudioContext();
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
    canvas.addEventListener('pointerdown',e=>{
      unlock();canvas.focus({preventScroll:true});move(e);pointer.down=true;pointer.tap=true;
      try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    });
    canvas.addEventListener('pointermove',move);
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,()=>{pointer.down=false;});
    canvas.addEventListener('keydown',e=>{
      if(!e.repeat)unlock();keys.add(e.code);
      if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Enter'].includes(e.code)){
        e.preventDefault();keys.add(e.code);
        if(!e.repeat&&['Space','Enter'].includes(e.code)){pointer.tap=true;pointer.down=true;}
      }
    });
    canvas.addEventListener('keyup',e=>{keys.delete(e.code);if(['Space','Enter'].includes(e.code))pointer.down=false;});
    canvas.addEventListener('blur',()=>{keys.clear();pointer.down=false;});
    function pause(){playing=false;cancelAnimationFrame(tick);prev=0;pointer.tap=false;}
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
      try{vm.frame(dt,pointer);save();pointer.tap=false;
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
        vm=Xingliu.run(src,{draw,tone,params,state,view:opts.view,history:opts.history||0});
        quality=vm.program.fps?adaptive(vm.program.fps):null;
        vm.performance=quality?.report();
        if(vm.animated)vm.frame(0,pointer);
        // Copy only after the runtime accepted the state. Never remove the old key.
        if(migrate)rev=-1;
        if(auto)play();save();update(vm,true);return vm;
      }catch(e){pause();vm=null;onError(e,true);return null;}
    }
    document.addEventListener('visibilitychange',()=>{prev=0;keys.clear();pointer.down=false;});
    return {start,pause,play,select,dispatch,sync:save,get storageOK(){return storageOK;},get playing(){return playing;},get vm(){return vm;}};
  }
  root.XingHost={stage,renderer,adaptive};
})(globalThis);
