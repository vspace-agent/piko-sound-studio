(() => {
  "use strict";
  const synth = window.ElectronicSoundEngine;
  if (!synth) throw new Error("Missing Electronic Sound Engine");
  const el = id => document.getElementById(id);
  const controlIds = ["pitch","character","motion","space","tempo"];
  const defaults = {pitch:110,character:55,motion:50,space:25,tempo:108};
  let selected = synth.modes[0].id;
  let live = null;
  let timer = null;
  let wavURL = null;
  let rendering = false;
  let midiData = null;
  let midiImportedFile = "";
  let midiImportTicket = 0;
  let midiSourceRestart = Promise.resolve();

  // Browser-only experiment serialization. MIDI notes are embedded, not linked.
  const PRESET_KIND="mushroom-electronic-sound-lab";
  let recording=null;
  let recordStopPromise=null;
  let recordedURL=null;
  function showRecorded(blob,seconds) {
    if(wavURL) URL.revokeObjectURL(wavURL);
    recordedURL=URL.createObjectURL(blob);
    wavURL=recordedURL;
    el("outputAudio").src=wavURL;
    el("download").href=wavURL;
    el("download").download="mushroom-electronic-live-"+selected+"-"+Math.round(seconds)+"s.wav";
    el("outputTitle").textContent="Your live performance · "+synth.modes.find(x=>x.id===selected).title;
    el("outputInfo").textContent=seconds.toFixed(2)+" sec · stereo 44.1 kHz PCM WAV · "+(blob.size/1048576).toFixed(1)+" MiB";
    el("outputPanel").hidden=false;
  }
  function exportFile(blob,filename) {
    const url=URL.createObjectURL(blob);
    const link=document.createElement("a");
    link.href=url;link.download=filename;
    document.body.appendChild(link);
    link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function saveExperiment() {
    const part=selectedPart();
    const snapshot={
      kind:PRESET_KIND,version:1,
      instrument:selected,
      controls:values(),
      melody:{
        useMidi:Boolean(midiData&&el("useMidi").checked),
        filename:midiImportedFile||null,
        selectedPart:part?part.index:null,
        data:midiData?JSON.parse(JSON.stringify(midiData)):null
      }
    };
    exportFile(new Blob([JSON.stringify(snapshot,null,2)+"\n"],{type:"application/json"}),
      "mushroom-electronic-"+selected+"-experiment.json");
    el("presetStatus").textContent="Settings JSON saved · "+
      (part?"MIDI notes embedded":"original sound pattern")+".";
  }
  function validateExperiment(snapshot) {
    if(!snapshot||typeof snapshot!=="object"||snapshot.kind!==PRESET_KIND||
       snapshot.version!==1||!synth.modes.some(x=>x.id===snapshot.instrument))
      throw new Error("Not a compatible Electronic Sound Lab experiment JSON");
    if(!snapshot.controls||typeof snapshot.controls!=="object"||
       !controlIds.every(id=>Number.isFinite(snapshot.controls[id])&&
         snapshot.controls[id]>=Number(el(id).min)&&
         snapshot.controls[id]<=Number(el(id).max)))
      throw new Error("Invalid saved instrument controls");
    const melody=snapshot.melody;
    if(!melody||typeof melody!=="object"||typeof melody.useMidi!=="boolean")
      throw new Error("Invalid melody source");
    if(melody.data!==null) {
      if(!melody.data||!Array.isArray(melody.data.parts)||
         !melody.data.parts.length||melody.data.parts.length>32||
         typeof melody.filename!=="string"||melody.filename.length>255)
        throw new Error("Invalid embedded MIDI score");
      let total=0;
      const used=new Set();
      for(const part of melody.data.parts) {
        if(!Number.isInteger(part.index)||part.index<0||part.index>127||
           used.has(part.index)||typeof part.name!=="string"||
           part.name.length>70||!Array.isArray(part.notes)||!part.notes.length)
          throw new Error("Invalid embedded MIDI part");
        used.add(part.index);
        total+=part.notes.length;
        if(total>5000) throw new Error("JSON exceeds the 5,000 MIDI note limit");
        for(const n of part.notes) {
          if(!Number.isFinite(n.start)||!Number.isFinite(n.end)||
             n.start<0||n.end<=n.start||n.end>180||
             !Number.isInteger(n.pitch)||n.pitch<0||n.pitch>127||
             !Number.isInteger(n.velocity)||n.velocity<1||n.velocity>127)
            throw new Error("Invalid embedded MIDI note");
        }
      }
      if(!used.has(melody.selectedPart))
        throw new Error("Selected MIDI part is missing");
    } else if(melody.useMidi) {
      throw new Error("MIDI notes are missing");
    }
    return snapshot;
  }
  async function loadExperiment(file) {
    if(!file) return;
    if(file.size>1500000||file.size<2) {
      el("presetStatus").textContent="JSON file must be smaller than 1.5 MB";
      return;
    }
    try {
      const snapshot=validateExperiment(JSON.parse(await file.text()));
      ++midiImportTicket; // Invalidate any outstanding MIDI file upload.
      await stopLive();
      for(const id of controlIds) el(id).value=snapshot.controls[id];
      selected=snapshot.instrument;
      const melody=snapshot.melody;
      midiData=melody.data;
      midiImportedFile=melody.filename||"";
      const chooser=el("midiPart");
      chooser.replaceChildren();
      if(midiData){
        for(const part of midiData.parts)
          chooser.add(new Option(`${part.index+1} · ${part.name} · ${part.notes.length} notes`,String(part.index)));
        chooser.value=String(melody.selectedPart);
      } else {
        chooser.add(new Option("Import a MIDI file first",""));
      }
      chooser.disabled=!midiData;
      el("useMidi").disabled=!midiData;
      el("useMidi").checked=Boolean(midiData&&melody.useMidi);
      el("midiFile").value="";
      el("midiStatus").textContent=midiData
        ? "Restored embedded MIDI notes · "+midiImportedFile
        : "Restored original synthesis pattern.";
      updateLabels();
      showMode();
      el("presetStatus").textContent="Experiment restored · press Start live sound to listen.";
    } catch(error) {
      el("presetStatus").textContent="Cannot load settings: "+error.message;
    }
  }

  // Capture the *existing live master output*, without recording a microphone.
  let preparingRecording=false;
  async function startRecording(){
    if(recording||recordStopPromise||preparingRecording) return;
    preparingRecording=true;
    el("recordStart").disabled=true;
    try {
    if(!live) await startLive();
    if(!live) throw new Error("Live sound could not start");
    if(!live.ctx.audioWorklet) throw new Error("AudioWorklet unavailable in this browser");
    const {ctx,session}=live;
    await ctx.audioWorklet.addModule("sound-lab-v33-capture.js?v=v33-cloud-1");
    if(!live||live.ctx!==ctx) throw new Error("Live playback changed during recording setup");
    const node=new AudioWorkletNode(ctx,"mushroom-capture-processor",{
      numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]
    });
    const chunks=[];
    const capture={ctx,node,chunks,frames:0,startedAt:ctx.currentTime,maxFrames:ctx.sampleRate*120,
      stopped:false,timeout:null,finish:null};
    recording=capture;
    const completion=new Promise(resolve=>capture.finish=resolve);
    capture.completion=completion;
    node.port.onmessage=event=>{
      if(recording!==capture) return;
      const data=event.data;
      if(data.type==="samples"){
        const remaining=capture.maxFrames-capture.frames;
        if(remaining>0){
          const n=Math.min(remaining,data.left.length);
          chunks.push({left:data.left.subarray(0,n),right:data.right.subarray(0,n)});
          capture.frames+=n;
        }
        if(capture.frames>=capture.maxFrames&&!capture.stopped)
          stopRecording().catch(error=>{el("recordStatus").textContent=error.message;});
      } else if(data.type==="stopped") {
        capture.finish();
      }
    };
    session.mix.master.connect(node);
    // Silent worklet output keeps the processing graph alive.
    node.connect(ctx.destination);
    capture.timeout=setTimeout(()=>{
      if(recording===capture) stopRecording().catch(()=>{});
    },120100);
    el("recordStart").disabled=true;
    el("recordStop").disabled=false;
    el("recordStatus").textContent="● Recording live output · press Stop Recording to save WAV";
    } finally {
      preparingRecording=false;
      if(!recording) el("recordStart").disabled=false;
    }
  }
  async function stopRecording(){
    if(recordStopPromise) return recordStopPromise;
    const capture=recording;
    if(!capture) return;
    capture.stopped=true;
    clearTimeout(capture.timeout);
    el("recordStop").disabled=true;
    el("recordStatus").textContent="Finalizing live WAV…";
    recordStopPromise=(async()=>{
      try{
        capture.node.port.postMessage("stop");
        await Promise.race([
          capture.completion,
          new Promise((_,reject)=>setTimeout(()=>reject(new Error("Capture worker did not stop")),2500))
        ]);
        capture.node.disconnect();
        const frames=capture.frames;
        if(frames===0) throw new Error("No sound frames were captured");
        const buffer=capture.ctx.createBuffer(2,frames,capture.ctx.sampleRate);
        const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
        let offset=0;
        for(const chunk of capture.chunks){
          left.set(chunk.left,offset);right.set(chunk.right,offset);
          offset+=chunk.left.length;
        }
        const blob=synth.wav(buffer);
        showRecorded(blob,frames/capture.ctx.sampleRate);
        el("recordStatus").textContent="Live recording ready · listen and download WAV below.";
      } finally{
        try{capture.node.disconnect();}catch(_){}
        try{capture.node.port.close();}catch(_){}
        if(recording===capture) recording=null;
        recordStopPromise=null;
        el("recordStart").disabled=false;
        el("recordStop").disabled=true;
      }
    })();
    return recordStopPromise;
  }


  function chosenMidiNotes() {
    if (synth.isContinuous(selected) || !midiData || !el("useMidi").checked) return null;
    const index = Number(el("midiPart").value);
    const part = midiData.parts.find(part => part.index === index);
    return part ? part.notes : null;
  }
  function selectedPart() {
    if (!midiData) return null;
    const index = Number(el("midiPart").value);
    return midiData.parts.find(part => part.index === index) || null;
  }
  function selectedDuration() {
    const notes = synth.isContinuous(selected) ? null : chosenMidiNotes();
    if (!notes) return Number(el("duration").value);
    return Math.min(180, Math.ceil(Math.max(...notes.map(n => n.end)) + 0.6));
  }
  function makeSession(ctx,mode,parameters,offline=false) {
    // Continuous sound machines are not note-triggered instruments.
    // Preserve the imported MIDI score for later event-based instruments.
    const notes = synth.isContinuous(mode) ? null : chosenMidiNotes();
    return notes
      ? synth.createMidiSession(ctx,mode,parameters,notes,!offline)
      : synth.createSession(ctx,mode,parameters);
  }
  function scheduleSession(session,until) {
    if (!session.midi) {
      let total=0,batch;
      do {
        batch=synth.scheduleUntil(session,until);
        total+=batch;
      } while(batch===400 && total<20000);
      return total;
    }
    // MIDI may contain simultaneous notes; drain bounded scheduler batches.
    let total=0, batch=0;
    do {
      batch=synth.scheduleMidiUntil(session,until);
      total+=batch;
    } while (batch===160 && total<=5000);
    return total;
  }
  function restartLiveForMelody() {
    // Serialize live restarts to avoid overlapping AudioContexts.
    midiSourceRestart=midiSourceRestart.then(async()=>{
      if (!live) return;
      await stopLive();
      await startLive();
    }).catch(showLiveError);
  }
  async function importMidi(file) {
    const ticket=++midiImportTicket;
    midiData=null;
    midiImportedFile="";
    el("useMidi").checked=false;
    el("useMidi").disabled=true;
    el("midiPart").disabled=true;
    el("midiPart").replaceChildren(new Option("Import a MIDI file first",""));
    restartLiveForMelody();
    if (!file) {
      el("midiStatus").textContent="No MIDI loaded. Original patterns are available.";
      return;
    }
    if (!/\.(mid|midi)$/i.test(file.name) || !file.size || file.size>1000000) {
      el("midiStatus").textContent="Choose a .mid/.midi file between 1 byte and 1 MB.";
      return;
    }
    el("midiStatus").textContent="Reading MIDI notes and timing…";
    try {
      if(typeof window.parseElectronicMidi!=="function")
        throw new Error("Browser MIDI parser unavailable");
      const data=window.parseElectronicMidi(await file.arrayBuffer());
      if(ticket!==midiImportTicket) return;
      
      if(!Array.isArray(data.parts)||!data.parts.length) throw new Error("No pitched MIDI parts found");
      midiData=data;
      midiImportedFile=file.name;
      const chooser=el("midiPart");
      chooser.replaceChildren();
      for(const part of data.parts) {
        chooser.add(new Option(`${part.index+1} · ${part.name} · ${part.notes.length} notes`,String(part.index)));
      }
      chooser.disabled=false;
      el("useMidi").disabled=false;
      el("useMidi").checked=true;
      updateModeControls();
      el("midiStatus").textContent=`Loaded ${file.name}: ${data.parts.length} pitched part(s), ${data.total_notes} notes, ${data.duration.toFixed(1)} sec. MIDI melody enabled.`;
      restartLiveForMelody();
    } catch (error) {
      if(ticket!==midiImportTicket) return;
      el("midiStatus").textContent="MIDI import failed: "+error.message;
    }
  }

  function values() {
    return Object.fromEntries(controlIds.map(id=>[id, Number(el(id).value)]));
  }
  function updateLabels() {
    for (const id of controlIds) {
      const suffix = id==="pitch" ? " Hz" : id==="tempo" ? " BPM" : "%";
      el(id+"Value").value = el(id).value+suffix;
    }
  }
  function updateModeControls() {
    const continuous=synth.isContinuous(selected);
    el("useMidi").disabled=continuous||!midiData;
    el("midiPart").disabled=continuous||!midiData;
    el("midiModeHint").textContent=continuous
      ?"MIDI is bypassed for free-running generators. Your imported melody is retained for note-based instruments."
      :"MIDI is available for all twenty-four note-based electronic and acoustic instruments.";
    el("tempoHint").textContent=continuous
      ?"Speed of internal modulation (BPM-scaled, not note triggering)"
      :"Speed of repeated notes or events";
  }
  function showMode() {
    for (const button of document.querySelectorAll(".instrument")) {
      button.setAttribute("aria-pressed",String(button.dataset.mode===selected));
    }
    const mode=synth.modes.find(x=>x.id===selected);
    el("selectedName").textContent=mode.title;
    updateModeControls();
    el("modeExplanation").textContent=(mode.family==="continuous"
      ? "Continuous synthesis · free-running sound. "
      : mode.family==="acoustic"?("Acoustic instrument emulation · Signature composition: "+(window.AcousticRepertoire?.[mode.id]?.title || "Original study")+". "):("Event-based synthesis · Signature performance: "+(window.ElectronicRepertoire?.[mode.id]?.title || "Original sequence")+". "))+mode.description;

    if (live) {
      // Changing machines starts a fresh live session rather than overlapping sounds.
      stopLive().then(startLive).catch(e=>showLiveError(e));
    }
  }
  function showLiveError(error) {
    el("liveStatus").textContent="Audio error: "+error.message;
    el("liveStart").disabled=false;
    el("liveStop").disabled=true;
    el("liveLight").classList.remove("on");
  }
  async function stopLive() {
    if(recording||recordStopPromise) await stopRecording();
    if (timer!==null) {clearInterval(timer);timer=null;}
    const old=live;live=null;
    el("liveStart").disabled=false;
    el("liveStop").disabled=true;
    el("liveLight").classList.remove("on");
    el("liveStatus").textContent="Stopped · use Play to hear changes live";
    if (old) {
      synth.mute(old.session);
      await new Promise(resolve=>setTimeout(resolve,35));
      await old.ctx.close();
    }
  }
  async function startLive() {
    if (live) return;
    if (timer!==null) {clearInterval(timer);timer=null;}
    const Context=window.AudioContext||window.webkitAudioContext;
    if (!Context) throw new Error("Web Audio unavailable in this browser");
    const ctx=new Context({sampleRate:44100});
    try {
      await ctx.resume();
      const session=makeSession(ctx,selected,values(),false);
      live={ctx,session};
      scheduleSession(session,ctx.currentTime+0.12);
      timer=setInterval(()=>{
        if (!live || ctx.state==="closed") return;
        try {
          scheduleSession(session,ctx.currentTime+0.13);
        } catch (error) {
          stopLive().catch(()=>{});
          showLiveError(error);
        }
      },35);
      el("liveStart").disabled=true;
      el("liveStop").disabled=false;
      el("liveLight").classList.add("on");
      el("liveStatus").textContent="LIVE · drag the sliders and listen";
    } catch (error) {
      await ctx.close().catch(()=>{});
      throw error;
    }
  }
  async function render() {
    if (rendering) return;
    if(recording||recordStopPromise) {
      el("renderStatus").textContent="Stop live recording before running the offline renderer.";
      return;
    }
    const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if (!Offline) {el("renderStatus").textContent="OfflineAudioContext unavailable";return;}
    rendering=true;
    el("renderButton").disabled=true;
    const duration=selectedDuration();
    const mode=selected;
    const parameters=values();
    const usingMidi=!synth.isContinuous(mode)&&Boolean(chosenMidiNotes());
    const midiLabel=usingMidi ? (" · MIDI: "+midiImportedFile) : (synth.isContinuous(mode)?" · continuous generator":" · original pattern");
    el("renderStatus").textContent="Rendering "+duration+" seconds of "+mode+midiLabel+"…";
    try {
      const rate=44100;
      const ctx=new Offline(2,rate*duration,rate);
      const session=makeSession(ctx,mode,parameters,true);
      // Schedule extra notes only within the duration. Web Audio automatically
      // trims decay and echo to the requested export length.
      scheduleSession(session,duration);
      {
        const gain=session.mix.master.gain;
        const fade=Math.min(duration*0.2,0.12+parameters.space/100*1.4);
        gain.setValueAtTime(0.65,duration-fade);
        gain.linearRampToValueAtTime(0,duration);
      }
      const buffer=await ctx.startRendering();
      const blob=synth.wav(buffer);
      if (wavURL) URL.revokeObjectURL(wavURL);
      wavURL=URL.createObjectURL(blob);
      el("outputAudio").src=wavURL;
      const filename="mushroom-electronic-"+mode+
        (usingMidi ? "-midi-" : synth.isContinuous(mode) ? "-continuous-" : "-pattern-")+duration+"s.wav";
      el("download").href=wavURL;
      el("download").download=filename;
      const title=synth.modes.find(x=>x.id===mode).title;
      el("outputTitle").textContent=title+" · your rendered recording";
      el("outputInfo").textContent=duration+" sec · stereo 44.1 kHz PCM WAV · "+(blob.size/1048576).toFixed(2)+" MiB";
      el("outputPanel").hidden=false;
      el("renderStatus").textContent="Ready · WAV rendered locally in your browser";
      el("outputPanel").scrollIntoView({behavior:"smooth",block:"nearest"});
    } catch (error) {
      el("renderStatus").textContent="Rendering failed: "+error.message;
    } finally {
      rendering=false;
      el("renderButton").disabled=false;
    }
  }
  for (const mode of synth.modes) {
    const button=document.createElement("button");
    button.type="button";
    button.className="instrument";
    button.dataset.mode=mode.id;
    button.style.setProperty("--instrument-accent",mode.color);
    button.setAttribute("aria-pressed",String(selected===mode.id));
    const accent=document.createElement("span");accent.className="indicator";
    const title=document.createElement("strong");title.textContent=mode.title;
    const description=document.createElement("small");description.textContent=mode.description;
    button.append(accent,title,description);
    button.addEventListener("click",()=>{selected=mode.id;showMode();});
    el(mode.family==="continuous"?"continuousGrid":mode.family==="acoustic"?"acousticGrid":"instrumentGrid").appendChild(button);
  }
  for (const id of controlIds) {
    el(id).addEventListener("input",()=>{
      updateLabels();
      if (live) synth.change(live.session,values());
    });
  }
  el("resetControls").addEventListener("click",()=>{
    for (const [id,value] of Object.entries(defaults)) el(id).value=value;
    updateLabels();
    if (live) synth.change(live.session,values());
  });
  el("liveStart").addEventListener("click",()=>{startLive().catch(showLiveError);});
  el("liveStop").addEventListener("click",()=>{stopLive().catch(showLiveError);});
  el("renderButton").addEventListener("click",render);
  el("saveExperiment").addEventListener("click",saveExperiment);
  el("loadExperiment").addEventListener("change",()=>{
    const file=el("loadExperiment").files[0]||null;
    el("loadExperiment").value="";
    loadExperiment(file);
  });
  el("recordStart").addEventListener("click",()=>{
    startRecording().catch(error=>{
      el("recordStatus").textContent="Recording failed: "+error.message;
    });
  });
  el("recordStop").addEventListener("click",()=>{
    stopRecording().catch(error=>{
      el("recordStatus").textContent="Recording failed: "+error.message;
    });
  });

  el("midiFile").addEventListener("change",()=>{
    importMidi(el("midiFile").files[0]||null);
  });
  el("midiPart").addEventListener("change",()=>{
    const part=selectedPart();
    if(part) el("midiStatus").textContent=
      `${midiImportedFile} · ${part.name} · ${part.notes.length} notes · ${part.duration.toFixed(1)} sec`;
    restartLiveForMelody();
  });
  el("useMidi").addEventListener("change",()=>{
    restartLiveForMelody();
    if(midiData) el("midiStatus").textContent=
      `MIDI ${el("useMidi").checked ? "enabled" : "disabled"} · ${midiImportedFile}`;
  });
  window.addEventListener("pagehide",()=>{
    if (timer!==null) clearInterval(timer);
    if (live) {synth.mute(live.session);live.ctx.close().catch(()=>{});live=null;}
    if (wavURL) URL.revokeObjectURL(wavURL);
  });
  updateLabels();
  showMode();
})();
