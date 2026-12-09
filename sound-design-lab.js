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
  let waveformData=null,frequencyData=null;
  const firework=window.SoundFirework.create($("fireworkCanvas"));
  const visualBands=new Float32Array(12);
  let measurement=null;
  const silenceThreshold=0.001;
  const historyLimit=12000;

  function beginMeasurement(voice){
    measurement={
      voice,origin:voice.started,releaseAt:null,
      firstAudible:null,lastAudible:null,history:[],
      finished:false,interrupted:false,lastSample:-Infinity
    };
    $("measuredDuration").textContent="Measuring…";
  }

  function finishMeasurement(interrupted=false){
    if(!measurement||measurement.finished)return;
    measurement.finished=true;
    measurement.interrupted=interrupted;
    const m=measurement;
    $("measuredDuration").textContent=m.firstAudible===null
      ?"No audible output"
      :Math.max(0,m.lastAudible-m.firstAudible).toFixed(2)+" s"
        +(interrupted?" (interrupted)":"");
    drawEnvelope();
  }

  function sampleOutput(){
    if(!measurement||measurement.finished||!ctx)return;
    const m=measurement,now=ctx.currentTime;
    const stereoMeter=m.voice.stereoMeter;
    if(ctx.state!=="running"||now<m.origin||now-m.lastSample<0.015)return;
    m.lastSample=now;
    let energy=0;
    for(const channel of stereoMeter){
      channel.analyser.getFloatTimeDomainData(channel.data);
      for(const value of channel.data)energy+=value*value;
    }
    const rms=Math.sqrt(energy/(2*stereoMeter[0].data.length));
    const time=Math.max(m.origin,now-stereoMeter[0].data.length/(2*ctx.sampleRate));
    if(rms>=silenceThreshold){
      if(m.firstAudible===null)m.firstAudible=time;
      m.lastAudible=time;
    }
    m.history.push({
      time:time-m.origin,rms,
      gain:m.voice.session.mix.envelope.valueAt(time)
    });
    if(m.history.length>historyLimit){
      m.history=m.history.filter((_,i)=>i%2===0);
    }
    if(m.firstAudible!==null){
      $("measuredDuration").textContent=
        Math.max(0,m.lastAudible-m.firstAudible).toFixed(2)+" s · measuring";
    }
    if(m.voice.tailEnd!==null&&now>=m.voice.tailEnd){
      finishMeasurement();
    }
  }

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
        if(measurement?.finished){
          measurement=null;
          $("measuredDuration").textContent="Not measured";
        }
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
      frequencyData=new Float32Array(analyser.frequencyBinCount);

    }
    if(ctx.state!=="running")await ctx.resume();
  }

  function destroy(voice){
    if(!voices.has(voice))return;
    voices.delete(voice);
    voice.splitter.disconnect();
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
    if(measurement?.voice===voice)measurement.releaseAt=ctx.currentTime;
    voice.tailEnd=end+session.mix.roomDuration+0.15;

    // Continue the existing event sequence during the release phase.
    // Stop excitation at zero amplitude, retaining the convolution tail.
    for(const node of session.continuous?.sources||[]){
      try{node.stop(end);}catch(_){}
    }

    status("Release · reverberation continues naturally.");
  }

  async function start(){
    if(active||pending)return;
    const ticket=++generation;
    pending=true;
    try{
      await ensureAudio();
      if(ticket!==generation||(!held&&!latched))return;
      // A measured audition must contain only one sound.
      // Finish the previous measurement before starting another.
      finishMeasurement(true);
      for(const previous of [...voices])destroy(previous);
      const session=engine.createSession(
        ctx,$("instrument").value,source,{envelope:shape,singleSound:$("playbackMode").value==="single"}
      );
      session.mix.master.disconnect();
      session.mix.master.connect(bus);
      const splitter=ctx.createChannelSplitter(2);
      session.mix.master.connect(splitter);
      const stereoMeter=[0,1].map(index=>{
        const meter=ctx.createAnalyser();
        meter.fftSize=2048;
        splitter.connect(meter,index);
        return {analyser:meter,data:new Float32Array(meter.fftSize)};
      });
      const voice={
        session,splitter,stereoMeter,started:ctx.currentTime+0.06,
        releaseEnd:null,tailEnd:null
      };
      voices.add(voice);
      active=voice;
      session.mix.envelope.noteOn(voice.started);
      beginMeasurement(voice);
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
    finishMeasurement(true);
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

  $("playbackMode").addEventListener("change",()=>{
    stopAll();
    measurement=null;
    $("measuredDuration").textContent="Not measured";
    drawEnvelope();
    status($("playbackMode").value==="single"
      ?"Single Sound · one attack per audition."
      :"Melody Group · automatic note sequence.");
  });

  $("instrument").addEventListener("change",()=>{
    const resume=latched;
    stopAll();
    measurement=null;
    $("measuredDuration").textContent="Not measured";
    drawEnvelope();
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
    for(const voice of [...voices]){
      if(voice.tailEnd!==null&&ctx.currentTime>=voice.tailEnd){
        if(measurement?.voice===voice){
          sampleOutput();
          finishMeasurement();
        }
        destroy(voice);
        if(!active&&!voices.size)status("Ready to audition.");
        continue;
      }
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
    const left=27,right=w-12,top=10,bottom=h-19;
    const transition=shape.attack+shape.decay+shape.release;
    $("transitionDuration").textContent=transition.toFixed(3)+" s";
    const m=measurement;
    const elapsed=m&&ctx
      ? Math.max(0,(m.finished?(m.history.at(-1)?.time||0):ctx.currentTime-m.origin))
      :0;
    const releaseAt=m?.releaseAt===null||!m
      ?null:Math.max(0,m.releaseAt-m.origin);
    const attackEnd=shape.attack;
    const decayEnd=attackEnd+shape.decay;
    const gateEnd=releaseAt===null?Math.max(decayEnd,elapsed):releaseAt;
    const required=Math.max(transition,elapsed,gateEnd+shape.release);
    const step=required<=5?1:required<=20?5:required<=60?10:30;
    const domain=Math.max(5,Math.ceil(required/step)*step);
    const x=t=>left+(right-left)*t/domain;
    const y=v=>bottom-(bottom-top)*Math.max(0,Math.min(1,v));

    g.font="9px ui-monospace, monospace";
    g.lineWidth=1;
    g.strokeStyle="rgba(205,225,230,.16)";
    g.fillStyle="#a5b7c1";
    for(const level of [0,0.5,1]){
      g.beginPath();
      g.moveTo(left,y(level));
      g.lineTo(right,y(level));
      g.stroke();
      g.fillText(Math.round(level*100)+"%",2,y(level)+4);
    }

    const tick=Math.max(step,Math.ceil(domain/step/5)*step);
    for(let t=0;t<=domain;t+=tick){
      g.strokeStyle="rgba(205,225,230,.16)";
      g.beginPath();
      g.moveTo(x(t),top);
      g.lineTo(x(t),bottom);
      g.stroke();
      g.fillStyle="#a5b7c1";
      g.textAlign=t===0?"left":"center";
      g.fillText(t+" s",x(t),bottom+13);
    }
    g.textAlign="left";

    function line(points,color,width=2,dashed=false){
      if(!points.length)return;
      g.strokeStyle=color;
      g.lineWidth=width;
      g.setLineDash(dashed?[5,4]:[]);
      g.beginPath();
      points.forEach(([t,v],i)=>{
        if(i===0)g.moveTo(x(t),y(v));
        else g.lineTo(x(t),y(v));
      });
      g.stroke();
      g.setLineDash([]);
    }

    // Before audition, show only known attack/decay timing.
    // Sustain has no invented duration; release awaits note-off.
    if(!m){
      line([[0,0],[attackEnd,1]],"#d7e8e8",3);
      line([[attackEnd,1],[decayEnd,shape.sustain]],"#d7e8e8",3);
      line([[decayEnd,shape.sustain],[domain,shape.sustain]],"#d7e8e8",2,true);
      g.fillStyle="#a5b7c1";

    }else{
      const history=m.history;
      line(history.map(p=>[p.time,p.gain]),"#d7e8e8",2);
      line(history.map(p=>[p.time,p.rms]),"#85d5c6",2);
      if(releaseAt!==null){
        g.strokeStyle="#d2a8e8";
        g.setLineDash([4,3]);
        g.beginPath();
        g.moveTo(x(releaseAt),top);
        g.lineTo(x(releaseAt),bottom);
        g.stroke();
        g.setLineDash([]);
      }
    }
  }

  function animate(){
    sampleOutput();
    drawEnvelope();
    const {g,w,h}=canvasContext($("waveform"));
    g.strokeStyle="rgba(205,225,230,.16)";
    g.beginPath();
    g.moveTo(0,h/2);
    g.lineTo(w,h/2);
    g.stroke();

    let visualRms=0;
    if(analyser&&waveformData){
      analyser.getFloatTimeDomainData(waveformData);
      let energy=0;
      g.strokeStyle="#85d5c6";
      g.lineWidth=.85;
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
      visualRms=rms;
      analyser.getFloatFrequencyData(frequencyData);
      for(let band=0;band<visualBands.length;band++){
        const low=40*Math.pow(400,band/visualBands.length);
        const high=40*Math.pow(400,(band+1)/visualBands.length);
        const from=Math.min(frequencyData.length-1,Math.floor(low*analyser.fftSize/ctx.sampleRate));
        const to=Math.min(frequencyData.length,Math.max(from+1,Math.ceil(high*analyser.fftSize/ctx.sampleRate)));
        let peak=-100;
        for(let i=from;i<to;i++)peak=Math.max(peak,frequencyData[i]);
        visualBands[band]=Math.max(0,Math.min(1,(peak+90)/65));
      }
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

    const visualVoice=active||[...voices].at(-1)||null;
    const visualMode=visualVoice?.session.mode||$("instrument").value;
    const speciesName=firework.render({
      mode:visualMode,
      params:visualVoice?.session.params||source,
      voice:visualVoice,
      singleSound:visualVoice?.session.singleSound??($("playbackMode").value==="single"),
      running:Boolean(visualVoice&&ctx?.state==="running"),
      time:ctx?.currentTime||0,
      age:visualVoice?Math.max(0,ctx.currentTime-visualVoice.started):0,
      rms:visualRms,
      bands:visualBands
    });
    if($("fireworkSpecies").textContent!==speciesName){
      $("fireworkSpecies").textContent=speciesName;
    }

    requestAnimationFrame(animate);
  }

  function preset(){
    return {
      format:"piko-sound-design",
      version:1,
      name:$("soundName").value.trim()||"Untitled sound",
      instrument:$("instrument").value,
      playbackMode:$("playbackMode").value,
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
      playbackMode:raw.playbackMode==="melody"?"melody":"single",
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
      measurement=null;
      $("measuredDuration").textContent="Not measured";
      $("instrument").value=data.instrument;
      $("playbackMode").value=data.playbackMode;
      $("soundName").value=data.name;
      syncControls();
      status("Sound preset imported.");
    }catch(error){status(error.message);}
  });

  $("reset").addEventListener("click",()=>{
    stopAll();
    source={...sourceDefaults};
    shape={...envelopes.defaults};
    measurement=null;
    $("measuredDuration").textContent="Not measured";
    $("soundName").value="Untitled sound";
    syncControls();
    status("Controls reset.");
  });

  window.addEventListener("resize",drawEnvelope);
  syncControls();
  animate();
})();
