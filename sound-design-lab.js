(() => {
  "use strict";

  const engine=window.ElectronicSoundEngine;
  const envelopes=window.SoundEnvelope;
  const $=id=>document.getElementById(id);
  const sourceDefaults={
    pitch:110,character:55,motion:50,space:25,tempo:108,volume:75
  };
  const sourceSpecs=[
    ["pitch","Pitch",55,440,1," Hz"],
    ["character","Character",0,100,1,"%"],
    ["motion","Motion",0,100,1,"%"],
    ["space","Space",0,100,1,"%"],
    ["tempo","Tempo",60,180,1," BPM"],
    ["volume","Volume",0,100,1,"%"]
  ];
  const envelopeSpecs=[
    ["attack","Attack",0.005,5,0.005," s"],
    ["decay","Decay",0.005,5,0.005," s"],
    ["sustain","Sustain",0,1,0.01,"%"],
    ["release","Release",0.005,8,0.005," s"]
  ];

  let source={...sourceDefaults};
  let shape={...envelopes.defaults};
  let ctx=null,bus=null,analyser=null,active=null;
  let generation=0,held=false,latched=false,pending=false;
  const voices=new Set();
  const inputs=new Map();
  let waveformData=null;

  for(const mode of engine.modes){
    const option=document.createElement("option");
    option.value=mode.id;
    option.textContent=mode.name||mode.label||mode.title||mode.id;
    $("instrument").append(option);
  }
  $("instrument").value="organ";

  function status(text){$("status").textContent=text;}

  function format(key,value,unit){
    if(key==="sustain")return Math.round(value*100)+"%";
    if(unit===" s")return Number(value.toFixed(3))+" s";
    return value+unit;
  }

  function buildControls(container,specs,values,isEnvelope){
    for(const [key,label,min,max,step,unit] of specs){
      const wrap=document.createElement("div");
      wrap.className="control";
      const caption=document.createElement("label");
      caption.htmlFor=key;
      caption.textContent=label;
      const input=document.createElement("input");
      input.type="range";
      input.id=key;
      Object.assign(input,{min,max,step,value:values[key]});
      const output=document.createElement("output");
      output.htmlFor=key;
      output.textContent=format(key,values[key],unit);
      wrap.append(caption,input,output);
      $(container).append(wrap);
      inputs.set(key,{input,output,unit,isEnvelope});
      input.addEventListener("input",()=>{
        const value=Number(input.value);
        if(isEnvelope){
          shape[key]=value;
          if(active)active.session.mix.envelope.change(shape);
        }else{
          source[key]=value;
          if(active)engine.change(active.session,source);
        }
        output.textContent=format(key,value,unit);
        drawEnvelope();
      });
    }
  }

  buildControls("sourceControls",sourceSpecs,source,false);
  buildControls("envelopeControls",envelopeSpecs,shape,true);

  function syncControls(){
    for(const [key,entry] of inputs){
      const value=(entry.isEnvelope?shape:source)[key];
      entry.input.value=value;
      entry.output.textContent=format(key,value,entry.unit);
    }
    drawEnvelope();
  }

  async function ensureAudio(){
    if(!ctx){
      const AudioContext=window.AudioContext||window.webkitAudioContext;
      if(!AudioContext)throw new Error("Web Audio is unavailable.");
      ctx=new AudioContext();
      bus=ctx.createGain();
      bus.gain.value=0.8;
      analyser=ctx.createAnalyser();
      analyser.fftSize=2048;
      bus.connect(analyser);
      analyser.connect(ctx.destination);
      waveformData=new Float32Array(analyser.fftSize);
    }
    if(ctx.state!=="running")await ctx.resume();
  }

  function destroy(voice){
    if(!voices.has(voice))return;
    clearTimeout(voice.cleanup);
    clearTimeout(voice.sourceStop);
    voices.delete(voice);
    engine.dispose(voice.session);
  }

  function release(){
    generation++;
    pending=false;
    const voice=active;
    active=null;
    if(!voice)return;
    const session=voice.session;
    const end=session.mix.envelope.noteOff();
    voice.releaseEnd=end;
    voice.tailEnd=end+session.mix.roomDuration+0.15;

    // Continue the existing event sequence during the release phase.
    // Stop excitation at zero amplitude, retaining the convolution tail.
    voice.sourceStop=setTimeout(()=>{
      for(const node of session.continuous?.sources||[]){
        try{node.stop();}catch(_){}
      }
    },Math.max(0,(end-ctx.currentTime)*1000));

    voice.cleanup=setTimeout(()=>{
      destroy(voice);
      if(!active&&!voices.size)status("Ready to audition.");
    },Math.max(0,(voice.tailEnd-ctx.currentTime)*1000));

    status("Release · reverberation continues naturally.");
  }

  async function start(){
    if(active||pending)return;
    const ticket=++generation;
    pending=true;
    try{
      await ensureAudio();
      if(ticket!==generation||(!held&&!latched))return;
      // Bound the number of overlapping release tails.
      while(voices.size>=6)destroy(voices.values().next().value);
      const session=engine.createSession(
        ctx,$("instrument").value,source,{envelope:shape}
      );
      session.mix.master.disconnect();
      session.mix.master.connect(bus);
      const voice={
        session,started:ctx.currentTime+0.06,
        releaseEnd:null,tailEnd:null
      };
      voices.add(voice);
      active=voice;
      session.mix.envelope.noteOn(voice.started);
      engine.scheduleUntil(session,ctx.currentTime+0.13);
      status("Playing · adjust the sound while listening.");
    }catch(error){
      if(ticket===generation){
        held=false;latched=false;
        status(error.message);
      }
    }finally{
      if(ticket===generation)pending=false;
      syncTransport();
    }
  }

  function syncTransport(){
    $("audition").setAttribute("aria-pressed",String(held));
    $("latch").setAttribute("aria-pressed",String(latched));
    $("latch").textContent=latched?"Release latch":"Latch";
  }

  function updateGate(){
    syncTransport();
    if(held||latched)start();
    else release();
  }

  function stopAll(){
    generation++;
    pending=false;
    held=false;
    latched=false;
    active=null;
    for(const voice of [...voices])destroy(voice);
    syncTransport();
    status("Stopped.");
  }

  const audition=$("audition");

  audition.addEventListener("pointerdown",event=>{
    if(event.button!==0||held)return;
    event.preventDefault();
    audition.setPointerCapture(event.pointerId);
    held=true;
    updateGate();
  });

  for(const type of ["pointerup","pointercancel","lostpointercapture"]){
    audition.addEventListener(type,()=>{
      if(!held)return;
      held=false;
      updateGate();
    });
  }

  audition.addEventListener("keydown",event=>{
    if(![" ","Enter"].includes(event.key))return;
    event.preventDefault();
    if(event.repeat)return;
    held=true;
    updateGate();
  });

  audition.addEventListener("keyup",event=>{
    if(![" ","Enter"].includes(event.key))return;
    event.preventDefault();
    held=false;
    updateGate();
  });

  audition.addEventListener("blur",()=>{
    if(held){held=false;updateGate();}
  });

  $("latch").addEventListener("click",()=>{
    latched=!latched;
    updateGate();
  });

  $("stop").addEventListener("click",stopAll);

  $("instrument").addEventListener("change",()=>{
    const resume=latched;
    stopAll();
    if(resume){latched=true;updateGate();}
  });

  window.addEventListener("pagehide",()=>{
    stopAll();
    if(ctx)ctx.close().catch(()=>{});
  });

  document.addEventListener("visibilitychange",()=>{
    if(document.hidden&&held){
      held=false;
      updateGate();
    }
  });

  setInterval(()=>{
    if(!ctx||ctx.state!=="running")return;
    for(const voice of voices){
      const horizon=voice.releaseEnd===null
        ? ctx.currentTime+0.13
        : Math.min(ctx.currentTime+0.13,voice.releaseEnd);
      if(horizon>ctx.currentTime){
        engine.scheduleUntil(voice.session,horizon);
      }
    }
  },35);

  function canvasContext(canvas){
    const rect=canvas.getBoundingClientRect();
    const scale=Math.min(2,window.devicePixelRatio||1);
    const width=Math.max(1,Math.round(rect.width*scale));
    const height=Math.max(1,Math.round(rect.height*scale));
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;
      canvas.height=height;
    }
    const g=canvas.getContext("2d");
    g.setTransform(scale,0,0,scale,0,0);
    g.clearRect(0,0,rect.width,rect.height);
    return {g,w:rect.width,h:rect.height};
  }

  function drawEnvelope(){
    const {g,w,h}=canvasContext($("envelopeGraph"));
    const left=34,right=w-15,top=23,bottom=h-30;
    const hold=1;
    const duration=shape.attack+shape.decay+hold+shape.release;
    const x=t=>left+(right-left)*t/duration;
    const y=v=>bottom-(bottom-top)*v;
    const points=[
      [0,0],
      [shape.attack,1],
      [shape.attack+shape.decay,shape.sustain],
      [shape.attack+shape.decay+hold,shape.sustain],
      [duration,0]
    ];

    g.font="11px system-ui";
    g.lineWidth=1;
    g.strokeStyle="#d3dfd5";
    g.fillStyle="#627269";
    for(const level of [0,0.5,1]){
      g.beginPath();
      g.moveTo(left,y(level));
      g.lineTo(right,y(level));
      g.stroke();
      g.fillText(Math.round(level*100)+"%",2,y(level)+4);
    }

    g.beginPath();
    points.forEach(([t,v],i)=>{
      if(i===0)g.moveTo(x(t),y(v));
      else g.lineTo(x(t),y(v));
    });
    g.lineTo(left,bottom);
    g.closePath();
    g.fillStyle="#dcebe1";
    g.fill();

    const colors=["#43866a","#b78338","#597fae","#a06b9e"];
    for(let i=0;i<4;i++){
      const a=points[i],b=points[i+1];
      g.strokeStyle=colors[i];
      g.lineWidth=3;
      g.beginPath();
      g.moveTo(x(a[0]),y(a[1]));
      g.lineTo(x(b[0]),y(b[1]));
      g.stroke();
      g.fillStyle=colors[i];
      g.beginPath();
      g.arc(x(b[0]),y(b[1]),4,0,Math.PI*2);
      g.fill();
    }

    g.fillStyle="#627269";
    g.fillText("0 s",left,bottom+19);
    g.textAlign="right";
    g.fillText(duration.toFixed(2)+" s",right,bottom+19);
    g.textAlign="left";
  }

  function animate(){
    const {g,w,h}=canvasContext($("waveform"));
    g.strokeStyle="#d3dfd5";
    g.beginPath();
    g.moveTo(0,h/2);
    g.lineTo(w,h/2);
    g.stroke();

    if(analyser&&waveformData){
      analyser.getFloatTimeDomainData(waveformData);
      let energy=0;
      g.strokeStyle="#286b56";
      g.lineWidth=1.5;
      g.beginPath();
      for(let i=0;i<waveformData.length;i++){
        const sample=waveformData[i];
        energy+=sample*sample;
        const x=i*w/(waveformData.length-1);
        const y=h/2-sample*h*0.47;
        if(i===0)g.moveTo(x,y);
        else g.lineTo(x,y);
      }
      g.stroke();
      const rms=Math.sqrt(energy/waveformData.length);
      $("meter").textContent=rms>1e-6
        ? (20*Math.log10(rms)).toFixed(1)+" dBFS"
        : "−∞ dBFS";
    }

    if(active&&ctx){
      $("phase").textContent=active.session.mix.envelope.phaseAt();
    }else if(voices.size&&ctx){
      $("phase").textContent=[...voices].some(v=>v.releaseEnd>ctx.currentTime)
        ?"Release":"Reverb tail";
    }else{
      $("phase").textContent="Ready";
    }

    requestAnimationFrame(animate);
  }

  function preset(){
    return {
      format:"piko-sound-design",
      version:1,
      name:$("soundName").value.trim()||"Untitled sound",
      instrument:$("instrument").value,
      synthesis:{...source},
      envelope:{...shape}
    };
  }

  function validatePreset(raw){
    if(!raw||raw.format!=="piko-sound-design"||raw.version!==1){
      throw new Error("Unsupported sound preset.");
    }
    if(!engine.modes.some(mode=>mode.id===raw.instrument)){
      throw new Error("Unknown sound source.");
    }
    if(typeof raw.name!=="string"||raw.name.length>80){
      throw new Error("Invalid sound name.");
    }
    function validateFields(object,specs){
      if(!object||typeof object!=="object")throw new Error("Missing controls.");
      const result={};
      for(const [key,,min,max] of specs){
        const value=object[key];
        if(typeof value!=="number"||!Number.isFinite(value)||value<min||value>max){
          throw new Error("Invalid control: "+key);
        }
        result[key]=value;
      }
      return result;
    }
    return {
      name:raw.name,
      instrument:raw.instrument,
      synthesis:validateFields(raw.synthesis,sourceSpecs),
      envelope:validateFields(raw.envelope,envelopeSpecs)
    };
  }

  $("save").addEventListener("click",()=>{
    const data=preset();
    const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    link.href=url;
    link.download=(data.name.replace(/[^a-zA-Z0-9_-]+/g,"-")||"sound")+".piko-sound.json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    status("Sound preset exported.");
  });

  $("load").addEventListener("click",()=>$("presetFile").click());

  $("presetFile").addEventListener("change",async()=>{
    const file=$("presetFile").files[0];
    $("presetFile").value="";
    if(!file)return;
    try{
      if(file.size>65536)throw new Error("Sound preset is too large.");
      const data=validatePreset(JSON.parse(await file.text()));
      stopAll();
      source=data.synthesis;
      shape=data.envelope;
      $("instrument").value=data.instrument;
      $("soundName").value=data.name;
      syncControls();
      status("Sound preset imported.");
    }catch(error){status(error.message);}
  });

  $("reset").addEventListener("click",()=>{
    stopAll();
    source={...sourceDefaults};
    shape={...envelopes.defaults};
    $("soundName").value="Untitled sound";
    syncControls();
    status("Controls reset.");
  });

  window.addEventListener("resize",drawEnvelope);
  syncControls();
  animate();
})();
