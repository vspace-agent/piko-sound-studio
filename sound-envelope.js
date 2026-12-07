(() => {
  "use strict";

  const defaults=Object.freeze({
    attack:0.15,
    decay:0.3,
    sustain:0.75,
    release:0.8
  });

  function validate(raw={}){
    const bounded=(key,min,max)=>{
      const value=Number(raw[key]??defaults[key]);
      if(!Number.isFinite(value))throw new Error("Invalid envelope: "+key);
      return Math.max(min,Math.min(max,value));
    };
    return {
      attack:bounded("attack",0.005,5),
      decay:bounded("decay",0.005,5),
      sustain:bounded("sustain",0,1),
      release:bounded("release",0.005,8)
    };
  }

  function create(ctx,initial=defaults){
    const node=ctx.createGain();
    node.gain.value=0;

    let settings=validate(initial);
    let segments=[{time:ctx.currentTime,value:0}];
    let state="idle";
    let onset=ctx.currentTime;
    let releasedAt=null;

    function valueAt(time){
      if(time<=segments[0].time)return segments[0].value;
      for(let i=1;i<segments.length;i++){
        const a=segments[i-1],b=segments[i];
        if(time<=b.time){
          const fraction=(time-a.time)/Math.max(1e-9,b.time-a.time);
          return a.value+(b.value-a.value)*fraction;
        }
      }
      return segments[segments.length-1].value;
    }

    function automate(at,points){
      const value=valueAt(at);
      const previous=segments.filter(point=>point.time<at);
      const ramping=segments.some(point=>point.time>at);

      node.gain.cancelScheduledValues(at);
      if(ramping&&previous.length){
        node.gain.linearRampToValueAtTime(value,at);
      }else{
        node.gain.setValueAtTime(value,at);
      }

      segments=[...previous,{time:at,value},...points];
      for(const point of points){
        node.gain.linearRampToValueAtTime(point.value,point.time);
      }
    }

    function noteOn(at=ctx.currentTime){
      at=Math.max(ctx.currentTime,at);
      onset=at;
      releasedAt=null;
      const {attack,decay,sustain}=settings;
      automate(at,[
        {time:at+attack,value:1},
        {time:at+attack+decay,value:sustain}
      ]);
      state="held";
      return at;
    }

    function noteOff(at=ctx.currentTime){
      at=Math.max(ctx.currentTime,at);
      releasedAt=at;
      const end=at+settings.release;
      automate(at,[{time:end,value:0}]);
      state="released";
      return end;
    }

    function change(raw){
      settings=validate(raw);
      const at=ctx.currentTime;
      if(state==="held"){
        const {attack,decay,sustain}=settings;
        const attackEnd=onset+attack;
        const decayEnd=attackEnd+decay;
        if(at<onset){
          noteOn(onset);
        }else if(at<attackEnd){
          automate(at,[
            {time:attackEnd,value:1},
            {time:decayEnd,value:sustain}
          ]);
        }else if(at<decayEnd){
          automate(at,[{time:decayEnd,value:sustain}]);
        }else{
          automate(at,[{time:at+0.035,value:sustain}]);
        }
      }
      return {...settings};
    }

    function stop(at=ctx.currentTime){
      at=Math.max(ctx.currentTime,at);
      automate(at,[{time:at+0.015,value:0}]);
      state="idle";
    }

    function phaseAt(time=ctx.currentTime){
      if(state==="idle")return "Ready";
      if(state==="released"){
        return time<releasedAt+settings.release?"Release":"Reverb tail";
      }
      if(time<onset)return "Starting";
      if(time<onset+settings.attack)return "Attack";
      if(time<onset+settings.attack+settings.decay)return "Decay";
      return "Sustain";
    }

    return {
      node,noteOn,noteOff,change,stop,valueAt,phaseAt,
      get settings(){return {...settings};},
      get state(){return state;}
    };
  }

  window.SoundEnvelope=Object.freeze({defaults,validate,create});
})();
