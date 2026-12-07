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
  let midiData = null;
  let midiImportedFile = "";
  let midiImportTicket = 0;
  let activeControl="character";
  let transportBusy=false;
  let performanceModes=new Set();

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
    const label=performanceModes.size>1?"multi-instrument":selected;
    el("download").download="mushroom-electronic-live-"+label+"-"+Math.round(seconds)+"s.wav";
    el("outputTitle").textContent="Your live performance · "+(performanceModes.size>1?"Multiple instruments":synth.modes.find(x=>x.id===selected).title);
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
    syncTransport();
    try {
    if(!live) await startLive();
    if(!live) throw new Error("Live sound could not start");
    if(!live.ctx.audioWorklet) throw new Error("AudioWorklet unavailable in this browser");
    const {ctx,bus}=live;
    await ctx.audioWorklet.addModule("./electronic-capture.js");
    if(!live||live.ctx!==ctx) throw new Error("Live playback changed during recording setup");
    const node=new AudioWorkletNode(ctx,"mushroom-capture-processor",{
      numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]
    });
    const chunks=[];
    const capture={ctx,bus,node,chunks,frames:0,startedAt:ctx.currentTime,maxFrames:ctx.sampleRate*120,
      stopped:false,timeout:null,finish:null};
    performanceModes=new Set([selected]);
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
    bus.connect(node);
    // Silent worklet output keeps the processing graph alive.
    node.connect(ctx.destination);
    capture.timeout=setTimeout(()=>{
      if(recording===capture) stopRecording().catch(()=>{});
    },120100);
    syncTransport();
    el("recordStatus").textContent="● Recording live output · press Stop Recording to save WAV";
    } finally {
      preparingRecording=false;
      syncTransport();
    }
  }
  async function stopRecording(){
    if(recordStopPromise) return recordStopPromise;
    const capture=recording;
    if(!capture) return;
    capture.stopped=true;
    clearTimeout(capture.timeout);
    syncTransport();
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
        try{capture.bus.disconnect(capture.node);}catch(_){}
        try{capture.node.disconnect();}catch(_){}
        try{capture.node.port.close();}catch(_){}
        if(recording===capture) recording=null;
        recordStopPromise=null;
        syncTransport();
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
  function makeSession(ctx,mode,parameters) {
    // Continuous sound machines are not note-triggered instruments.
    // Preserve the imported MIDI score for later event-based instruments.
    const notes = synth.isContinuous(mode) ? null : chosenMidiNotes();
    return notes
      ? synth.createMidiSession(ctx,mode,parameters,notes,true)
      : synth.createSession(ctx,mode,parameters);
  }
  function scheduleSession(session,until) {
    if (!session.midi) return synth.scheduleUntil(session,until);
    // MIDI may contain simultaneous notes; drain bounded scheduler batches.
    let total=0, batch=0;
    do {
      batch=synth.scheduleMidiUntil(session,until);
      total+=batch;
    } while (batch===160 && total<=5000);
    return total;
  }
  function restartLiveForMelody() {
    try { if(live) switchSession(); } catch(error) { showLiveError(error); }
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
    const input=el(activeControl);
    const fraction=(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min));
    el("performanceValue").value=activeControl[0].toUpperCase()+activeControl.slice(1)+" · "+el(activeControl+"Value").value;
    for(const pad of document.querySelectorAll(".instrument")) {
      pad.style.setProperty("--pad-value",fraction*100+"%");
    }
  }
  function updateModeControls() {
    const continuous=synth.isContinuous(selected);
    el("useMidi").disabled=continuous||!midiData;
    el("midiPart").disabled=continuous||!midiData;
    el("midiModeHint").textContent=continuous
      ?"MIDI is bypassed for free-running generators. Your imported melody is retained for note-based instruments."
      :"MIDI is available for all eleven note-based electronic and acoustic instruments.";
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
      : mode.family==="acoustic"?"Acoustic instrument emulation · synthesized musical notes. ":"Event-based synthesis · triggered notes. ")+mode.description;

    updateLabels();
    if(live && live.session.mode!==selected) switchSession();
  }
  function syncTransport() {
    const play=el("liveStart"),rec=el("recordStart");
    const capturing=Boolean(recording&&!recording.stopped);
    play.textContent=live?"■ Stop":"▶ Play";
    play.setAttribute("aria-pressed",String(Boolean(live)));
    rec.textContent=capturing?"■ Stop recording":"● Record";
    rec.setAttribute("aria-pressed",String(capturing));
    play.disabled=transportBusy||preparingRecording;
    rec.disabled=transportBusy||preparingRecording||Boolean(recordStopPromise)||Boolean(recording?.stopped);
    el("liveLight").classList.toggle("on",Boolean(live));
  }
  function showLiveError(error) {
    el("liveStatus").textContent="Audio error: "+error.message;
    syncTransport();
  }
  function connectSession(ctx,bus) {
    const session=makeSession(ctx,selected,values());
    session.mix.master.disconnect(ctx.destination);
    session.mix.master.connect(bus);
    return session;
  }
  function switchSession() {
    if(!live) return;
    const old=live.session;
    const next=connectSession(live.ctx,live.bus);
    try { scheduleSession(next,live.ctx.currentTime+0.12); }
    catch(error) { synth.dispose(next); throw error; }
    live.session=next;
    synth.dispose(old);
    if(recording) performanceModes.add(selected);
  }
  async function stopLive() {
    try {
      if(recording||recordStopPromise) await stopRecording();
    } finally {
      if(timer!==null){clearInterval(timer);timer=null;}
      const old=live;live=null;
      if(old) {
        synth.dispose(old.session);
        await new Promise(resolve=>setTimeout(resolve,70));
        await old.ctx.close();
      }
      el("liveStatus").textContent="Stopped";
      syncTransport();
    }
  }
  async function startLive() {
    if(live) return;
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context) throw new Error("Web Audio unavailable in this browser");
    const ctx=new Context({sampleRate:44100});
    try {
      await ctx.resume();
      const bus=ctx.createGain();
      bus.connect(ctx.destination);
      const session=connectSession(ctx,bus);
      live={ctx,bus,session};
      scheduleSession(session,ctx.currentTime+0.12);
      timer=setInterval(()=>{
        if(!live||live.ctx!==ctx||ctx.state==="closed") return;
        try { scheduleSession(live.session,ctx.currentTime+0.13); }
        catch(error){stopLive().catch(()=>{});showLiveError(error);}
      },35);
      el("liveStatus").textContent="LIVE";
      syncTransport();
    } catch(error) {
      live=null;
      if(timer!==null){clearInterval(timer);timer=null;}
      await ctx.close().catch(()=>{});
      throw error;
    }
  }
  const padHues=[158,65,224,276,24,342,192,178,43,245,110,306,211,12,48,199,31,86];
  function selectPad(mode) {
    if(selected===mode.id) return;
    selected=mode.id;
    showMode();
  }
  for(const [index,mode] of synth.modes.entries()) {
    const button=document.createElement("button");
    button.type="button";
    button.className="instrument";
    button.dataset.mode=mode.id;
    button.style.setProperty("--pad-hue",padHues[index]);
    button.setAttribute("aria-pressed",String(selected===mode.id));
    button.setAttribute("aria-label",mode.title+". "+mode.description);
    const title=document.createElement("strong");
    title.textContent=mode.title.replace(/^\\d+ · /,"");
    const marker=document.createElement("span");
    marker.className="pad-marker";
    marker.setAttribute("aria-hidden","true");
    button.append(title,marker);
    let pointer=null;
    function moveValue(event) {
      const rect=button.getBoundingClientRect();
      const fraction=Math.max(0,Math.min(1,(rect.bottom-event.clientY)/rect.height));
      const input=el(activeControl);
      input.value=Math.round(Number(input.min)+fraction*(Number(input.max)-Number(input.min)));
      input.dispatchEvent(new Event("input",{bubbles:true}));
    }
    button.addEventListener("pointerdown",event=>{
      if(!event.isPrimary||event.button!==0||pointer!==null) return;
      event.preventDefault();
      pointer=event.pointerId;
      button.setPointerCapture(pointer);
      button.focus({preventScroll:true});
      try { selectPad(mode);moveValue(event); } catch(error) { showLiveError(error); }
    });
    button.addEventListener("pointermove",event=>{
      if(event.pointerId===pointer) moveValue(event);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"]) {
      button.addEventListener(type,event=>{
        if(event.pointerId!==pointer) return;
        if(type==="pointerup") moveValue(event);
        pointer=null;
      });
    }
    button.addEventListener("click",event=>{
      if(event.detail===0) selectPad(mode);
    });
    button.addEventListener("keydown",event=>{
      if(!["ArrowUp","ArrowDown","Home","End"].includes(event.key)) return;
      event.preventDefault();
      selectPad(mode);
      const input=el(activeControl);
      input.value=event.key==="Home"?input.min:event.key==="End"?input.max:
        Number(input.value)+(event.key==="ArrowUp"?1:-1)*Number(input.step);
      input.dispatchEvent(new Event("input",{bubbles:true}));
    });
    el("instrumentGrid").appendChild(button);
  }
  for(const button of document.querySelectorAll("[data-control]")) {
    button.addEventListener("click",()=>{
      activeControl=button.dataset.control;
      for(const other of document.querySelectorAll("[data-control]"))
        other.setAttribute("aria-pressed",String(other===button));
      updateLabels();
    });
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
  async function toggleTransport(action,onError) {
    if(transportBusy||preparingRecording) return;
    transportBusy=true;
    syncTransport();
    try { await action(); }
    catch(error) { onError(error); }
    finally { transportBusy=false;syncTransport(); }
  }
  el("liveStart").addEventListener("click",()=>{
    toggleTransport(()=>live?stopLive():startLive(),showLiveError);
  });
  el("saveExperiment").addEventListener("click",saveExperiment);
  el("loadExperiment").addEventListener("change",()=>{
    const file=el("loadExperiment").files[0]||null;
    el("loadExperiment").value="";
    loadExperiment(file);
  });
  el("recordStart").addEventListener("click",()=>{
    toggleTransport(()=>recording?stopRecording():startRecording(),error=>{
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
