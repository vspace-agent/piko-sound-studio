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
    ["release","Release",0.005,8,0.005," s"],
    ["resonance","Resonance",0,8,0.05," s"]
  ];

  let source={...sourceDefaults};
  let shape={...envelopes.defaults,resonance:0};
  let ctx=null,bus=null,analyser=null,active=null;
  let generation=0,held=false,latched=false,pending=false;
  const voices=new Set();
  const inputs=new Map();
  let waveformData=null,frequencyData=null;
  let visualSeries=null;
  const visualBands=new Float32Array(12);
  let measurement=null;
  const silenceThreshold=0.001;
  const historyLimit=12000;

  function beginMeasurement(voice){
    finishMeasurement(true);
    measurement={
      voice,origin:voice.started,releaseAt:null,design:voice.design||null,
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
      gain:m.voice.session.mix.envelope?.valueAt(time)??null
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

  let instrument="organ";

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
          if(!editedInstruments.has(instrument))return;
          instrumentEnvelopes.set(instrument,{...shape});
          embedded()?.changeEnvelope(instrument,shape);
          if(active&&active.session.mode===instrument)active.session.mix.envelope.change(shape);
        }else{
          source[key]=value;
          if(active)engine.change(active.session,source);
        }
        output.textContent=format(key,value,unit);
        drawEnvelope();
      });
    }
  }

  buildControls("envelopeControls",envelopeSpecs,shape,true);

  function syncControls(){
    for(const [key,entry] of inputs){
      const value=(entry.isEnvelope?shape:source)[key];
      entry.input.value=value;
      entry.output.textContent=format(key,value,entry.unit);
    }
    syncNativeSound();
    drawEnvelope();
  }

  const audioActivation=document.createElement("button");
  audioActivation.type="button";
  audioActivation.id="enablePerformanceAudio";
  audioActivation.textContent="Enable Sound";
  document.body.append(audioActivation);
  audioActivation.addEventListener("click",async()=>{
    audioActivation.disabled=true;
    try{
      const ready=ensureAudio();
      if(ctx&&ctx.state!=="running"){
        const source=ctx.createBufferSource();
        source.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
        source.connect(ctx.destination);
        source.onended=()=>source.disconnect();
        source.start();
      }
      await ready;
      audioActivation.hidden=ctx.state==="running";
    }catch(error){
      status(error.message);
    }finally{
      audioActivation.disabled=false;
    }
  });

  async function ensureAudio(){
    // Request media playback rather than the default ambient audio session.
    // Unsupported browsers retain their existing Web Audio behavior.
    if(navigator.audioSession){
      try{
        if(navigator.audioSession.type!=="playback")
          navigator.audioSession.type="playback";
      }catch(_){}
    }
    if(!ctx){
      const AudioContext=window.AudioContext||window.webkitAudioContext;
      if(!AudioContext)throw new Error("Web Audio is unavailable.");
      ctx=new AudioContext();
      ctx.addEventListener("statechange",()=>{
        audioActivation.hidden=ctx.state==="running";
      });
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
    voice.tailEnd=end+Math.max(0.08,engine.spaceTail(session.params.space))+0.15;

    // Continue the existing event sequence during the release phase.
    // Stop excitation at zero amplitude, retaining the reverberation tail.
    for(const node of session.continuous?.sources||[]){
      try{node.stop(end);}catch(_){}
    }

    status("Release · reverberation continues naturally.");
  }

  async function start(){
    visualSeries?.stop();
    if(active||pending)return;
    const ticket=++generation;
    pending=true;
    try{
      const audioReady=ensureAudio();
      await embedded()?.stop();
      await audioReady;
      if(ticket!==generation||(!held&&!latched))return;
      // A measured audition must contain only one sound.
      // Finish the previous measurement before starting another.
      finishMeasurement(true);
      for(const previous of [...voices])destroy(previous);
      const session=engine.createSession(
        ctx,instrument,source,{envelope:shape,singleSound:true}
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
    

  }

  function updateGate(){
    syncTransport();
    if(held||latched)start();
    else release();
  }

  function stopAll(){
    visualSeries?.stop();
    embedded()?.stop().catch(error=>status(error.message));
    stopAudition();
  }
  function stopAudition(){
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

  window.addEventListener("keydown",event=>{
    if(event.key==="Escape")stopAll();
  });

  const settings=$("performanceSettings");
  const settingsButton=$("openPerformanceSettings");
  settingsButton.addEventListener("click",()=>{
    if(!settings.open){
      settings.show();
      visualSeries?.randomizePalette();
    }
    settingsButton.setAttribute("aria-expanded","true");
    drawEnvelope();
  });
  $("closePerformanceSettings").addEventListener("click",()=>settings.close());
  settings.addEventListener("close",()=>{
    settingsButton.setAttribute("aria-expanded","false");
    settingsButton.focus();
  });
  settings.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!$("soundPicker").open){
      event.preventDefault();
      settings.close();
    }
  });

  const picker=$("soundPicker");
  const pickerButton=$("selectSound");
  const frame=$("electronicLabFrame");
  const instrumentEnvelopes=new Map(engine.modes.map(mode=>[mode.id,{...envelopes.defaults,resonance:0}]));
  const editedInstruments=new Set();
  let changingNativeAdsr=false;
  function syncNativeSound(){
    const enabled=editedInstruments.has(instrument);
    $("enableNativeAdsr").checked=enabled;
    $("enableNativeAdsr").disabled=changingNativeAdsr;
    $("nativeSoundStatus").textContent=enabled
      ?"Custom instrument ADSR · sound editing enabled"
      :"Original instrument sound · passive measurement";
    $("nativeEnvelopeLabel").textContent=enabled?"ENVELOPE · GAIN / RMS":"ORIGINAL SOUND · RMS";
    for(const [key,entry] of inputs){
      if(entry.isEnvelope){
        entry.input.disabled=!enabled||changingNativeAdsr;
        if(key==="resonance")entry.input.parentElement.hidden=true;
      }
    }
  }
  $("enableNativeAdsr").addEventListener("change",async()=>{
    if(changingNativeAdsr)return;
    const mode=instrument,enabled=$("enableNativeAdsr").checked;
    changingNativeAdsr=true;
    syncNativeSound();
    try{
      const lab=embedded();
      lab?.performanceSurface(false);
      await lab?.stop();
      nativeNotes.clear();
      endNativeMeasurement(true);
      measurement=null;
      $("measuredDuration").textContent="Not measured";
      if(enabled)editedInstruments.add(mode);
      else editedInstruments.delete(mode);
    }catch(error){status(error.message);}
    finally{
      changingNativeAdsr=false;
      shape={...instrumentEnvelopes.get(instrument)};
      syncControls();
      nativeOverlay();
    }
  });
  const embedded=()=>{try{return frame.contentWindow?.PikoEmbeddedLab;}catch{return null;}};
  const nativeNotes=new Map();
  let nativeSerial=0,nativeMeasurement=null;
  function endNativeMeasurement(interrupted=false){
    if(!nativeMeasurement)return;
    if(measurement?.voice===nativeMeasurement)finishMeasurement(interrupted);
    try{nativeMeasurement.session.mix.master.disconnect(nativeMeasurement.splitter);}catch(_){}
    nativeMeasurement.splitter.disconnect();
    nativeMeasurement.stereoMeter.forEach(m=>m.analyser.disconnect());
    nativeMeasurement=null;
  }
  function measureNative(session){
    if(nativeMeasurement?.session===session&&!measurement?.finished){
      nativeMeasurement.tailEnd=null;
      measurement.releaseAt=null;
      return;
    }
    endNativeMeasurement(true);
    const splitter=session.ctx.createChannelSplitter(2);
    session.mix.master.connect(splitter);
    const stereoMeter=[0,1].map(index=>{
      const analyser=session.ctx.createAnalyser();
      analyser.fftSize=2048;
      splitter.connect(analyser,index);
      return {analyser,data:new Float32Array(analyser.fftSize)};
    });
    nativeMeasurement={session,splitter,stereoMeter,
      started:session.ctx.currentTime,
      design:session.mix.envelope?{...instrumentEnvelopes.get(instrument)}:null,
      originalSound:!session.mix.envelope,tailEnd:null};
    beginMeasurement(nativeMeasurement);
  }
  let previewHandoff=null;
  function nativeOverlay(){
    const enabled=engine.modes.some(mode=>mode.id===instrument)&&!picker.open;
    document.body.classList.toggle("native-instrument",enabled);
    if(enabled&&!frame.getAttribute("src"))
      frame.src="electronic-sound-lab.html?design=1";
    if(!enabled){
      nativeNotes.clear();
      endNativeMeasurement(true);
    }
    const lab=embedded();
    if(!enabled)lab?.performanceSurface(false);
    else if(lab&&!previewHandoff)lab.performanceSurface(true);
  }
  async function enterPerformance(){
    const lab=embedded();
    if(!lab||picker.open)return;
    const handoff=lab.previewEnabled(false);
    previewHandoff=handoff;
    try{
      await handoff;
      if(previewHandoff===handoff){
        previewHandoff=null;
        if(!picker.open)nativeOverlay();
      }
    }catch(error){
      if(previewHandoff===handoff)previewHandoff=null;
      status(error.message);
    }
  }
  frame.addEventListener("load",()=>{
    if(picker.open)embedded()?.previewEnabled(true);
    else enterPerformance();
  });
  window.PikoDesignHost={
    nativeNote(type,mode,contact,point,session){
      if(mode!==instrument||!document.body.classList.contains("native-instrument"))return;
      const now=session?.ctx.currentTime||0;
      if(type==="note-on"&&point&&session){
        for(const note of nativeNotes.values()){
          if(note.contact===contact&&note.released===null)note.released=now;
        }
        const pads=[...frame.contentDocument.querySelectorAll("#touchSurface [data-note]")];
        const padIndex=pads.indexOf(point.pad);
        // Renderer palette slots never determine native pitch or sound.
        const index=padIndex>=0
          ?Math.min(11,Math.floor(padIndex*12/Math.max(1,pads.length)))
          :Math.min(11,Math.max(0,Math.floor(point.x*12)));
        measureNative(session);
        const voice=session.touch.voices.get(contact);
        const token="native-"+(++nativeSerial);
        nativeNotes.set(token,{contact,index,token,born:now,session,voice,released:null,
          pitch:point.pitch,x:point.x,y:point.y});
      }else if(type==="note-move"&&point&&session){
        for(const note of nativeNotes.values()){
          if(note.contact===contact&&note.session===session&&note.released===null){
            note.pitch=point.pitch;
            note.x=point.x;
            note.y=point.y;
          }
        }
      }else if(type==="note-off"&&session){
        if(nativeMeasurement&&session===nativeMeasurement.session&&!session.touch.voices.size){
          measurement.releaseAt=now;
          nativeMeasurement.tailEnd=now+
            (session.mix.envelope?instrumentEnvelopes.get(mode).release:1.5)+
            Math.max(.08,engine.spaceTail(session.params.space))+.15;
        }
        for(const note of nativeNotes.values()){
          if(note.contact===contact&&note.released===null)note.released=now;
        }
      }
    },
    selected:()=>instrument,
    envelope:mode=>editedInstruments.has(mode)?{...instrumentEnvelopes.get(mode)}:null,
    audio(){
      visualSeries?.stop();
      if(active||pending||voices.size)stopAudition();
      ensureAudio().catch(error=>status(error.message));
      return ctx;
    },
    bus:()=>bus,
    selection(mode,params){
      if(instrument!==mode){
        nativeNotes.clear();
        endNativeMeasurement(true);
        finishMeasurement(true);
        measurement=null;
        $("measuredDuration").textContent="Not measured";
      }
      instrument=mode;
      visualSeries?.setInstrument(mode);
      shape={...instrumentEnvelopes.get(mode)};
      source={...params};
      pickerButton.textContent="Electronic Sound Lab · "+engine.modes.find(item=>item.id===mode).title;
      syncControls();
      nativeOverlay();
    }
  };
  pickerButton.addEventListener("click",()=>{
    if(!frame.getAttribute("src"))frame.src="electronic-sound-lab.html?design=1";
    if(!picker.open)picker.show();
    nativeOverlay();
    embedded()?.previewEnabled(true);
    pickerButton.setAttribute("aria-expanded","true");
  });
  $("closeSoundPicker").addEventListener("click",()=>picker.close());
  picker.addEventListener("close",async()=>{
    pickerButton.setAttribute("aria-expanded","false");
    pickerButton.focus();
    await enterPerformance();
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
        if(!active&&!voices.size)status("Ready to play.");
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
    const chartShape=measurement?.design||shape;
    const left=27,right=w-12,top=10,bottom=h-19;
    const transition=chartShape.attack+chartShape.decay+chartShape.release;
    const originalSound=measurement?Boolean(measurement.voice.originalSound):!editedInstruments.has(instrument);
    $("transitionDuration").textContent=originalSound?"Native":transition.toFixed(3)+" s";
    const m=measurement;
    const elapsed=m&&ctx
      ? Math.max(0,(m.finished?(m.history.at(-1)?.time||0):ctx.currentTime-m.origin))
      :0;
    const releaseAt=m?.releaseAt===null||!m
      ?null:Math.max(0,m.releaseAt-m.origin);
    const attackEnd=chartShape.attack;
    const decayEnd=attackEnd+chartShape.decay;
    const gateEnd=releaseAt===null?Math.max(decayEnd,elapsed):releaseAt;
    const required=Math.max(transition,elapsed,gateEnd+chartShape.release);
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
      if(originalSound)return;
      line([[0,0],[attackEnd,1]],"#d7e8e8",3);
      line([[attackEnd,1],[decayEnd,chartShape.sustain]],"#d7e8e8",3);
      line([[decayEnd,chartShape.sustain],[domain,chartShape.sustain]],"#d7e8e8",2,true);
      g.fillStyle="#a5b7c1";

    }else{
      const history=m.history;
      if(!originalSound)line(history.map(p=>[p.time,p.gain]),"#d7e8e8",2);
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
      $("phase").textContent=measurement&&!measurement.finished
        ?(measurement.voice.session.mix.envelope?.phaseAt()||(measurement.releaseAt===null?"Playing":"Release"))
        :"Ready";
    }

    const external=embedded()?.snapshot();
    const externalSession=external?.session;
    if(externalSession&&!active){
      $("phase").textContent=externalSession.mix.envelope?.phaseAt()||"Playing";
      if(!nativeMeasurement&&!document.body.classList.contains("native-instrument"))
        $("measuredDuration").textContent="Live orchestra · mixed signal";
    }else if($("measuredDuration").textContent==="Live orchestra · mixed signal"){
      $("measuredDuration").textContent="Not measured";
    }
    const visualVoice=active||[...voices].at(-1)||null;
    const session=externalSession||visualVoice?.session;
    let fallback=null;
    if(session&&ctx?.state==="running"){
      const pitch=[...(session.touch?.voices?.values()||[])].at(-1)?.pitch
        ??69+12*Math.log2((session.params.pitch||110)/440);
      const index=((Math.round(pitch)%12)+12)%12;
      if(session!==lastVisualSession){
        lastVisualSession=session;
        visualBorn=ctx.currentTime;
        visualToken++;
      }
      fallback={index,token:visualToken,born:visualBorn,
        level:session.mix.envelope?.valueAt(ctx.currentTime)??Math.min(1,visualRms*8)};
    }
    const nativeMode=document.body.classList.contains("native-instrument");
    const now=ctx?.currentTime||0;
    if(nativeMeasurement&&measurement?.finished)endNativeMeasurement();
    const native=[];
    for(const [contact,note] of nativeNotes){
      if(note.voice?.finished||(note.session!==externalSession&&
         !(note.session===nativeMeasurement?.session&&note.released!==null))){
        nativeNotes.delete(contact);continue;
      }
      const level=note.session.mix.envelope?.valueAt(now)??Math.min(1,visualRms*8);
      native.push({index:note.index,token:note.token,born:note.born,level,
        phase:note.released===null?"Playing":"Release",pitch:note.pitch,x:note.x,y:note.y});
    }
    visualSeries.render(now,nativeMode?null:fallback,nativeMode?native:null);

    requestAnimationFrame(animate);
  }

  window.addEventListener("resize",drawEnvelope);
  let lastVisualSession=null,visualBorn=0,visualToken=0;
  visualSeries=window.PikoVisualSeries.create($("fireworkCanvas"),{
    engine,
    async audio(){
      const ready=ensureAudio();
      if(active||pending||voices.size)stopAudition();
      await embedded()?.stop();
      await ready;
      return {ctx,bus,mode:instrument,params:{...source},shape:{...shape}};
    },
    noteStarted(voice){
      voice.splitter=ctx.createChannelSplitter(2);
      voice.output.connect(voice.splitter);
      voice.stereoMeter=[0,1].map(index=>{
        const meter=ctx.createAnalyser();
        meter.fftSize=2048;
        voice.splitter.connect(meter,index);
        return {analyser:meter,data:new Float32Array(meter.fftSize)};
      });
      beginMeasurement(voice);
    },
    noteReleased(voice){
      if(measurement?.voice===voice)measurement.releaseAt=ctx.currentTime;
    },
    noteDisposed(voice){
      if(measurement?.voice===voice)finishMeasurement(ctx.currentTime<voice.end);
    },
    designChanged(design){
      shape={...instrumentEnvelopes.get(instrument)};
      syncControls();
    },
    error:error=>status(error.message)
  });
  window.PikoVisualKeyboard=visualSeries;
  window.PikoPerformanceRecording=window.PikoPerformanceRecorder.create(
    $("fireworkCanvas"),async()=>{
      await ensureAudio();
      return {ctx,bus};
    }
  );

  shape={...instrumentEnvelopes.get(instrument)};
  syncControls();
  nativeOverlay();
  animate();
})();
