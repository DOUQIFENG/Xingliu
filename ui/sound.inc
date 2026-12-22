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
