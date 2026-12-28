(() => {
  "use strict";
  const synth = window.ElectronicSoundEngine;
  if (!synth) throw new Error("Missing Electronic Sound Engine");
  const el = id => document.getElementById(id);
  const host=window.parent!==window&&new URLSearchParams(location.search).has("design")
    ?window.parent.PikoDesignHost:null;
  const releasing=new Set();
  function envelopeOptions(mode){
    const envelope=host?.envelope(mode);
    return envelope?{envelope}:{};
  }
  function releaseChannel(session){
    if(!host||!session.mix.envelope){synth.dispose(session);return;}
    const end=session.mix.envelope.noteOff();
    releasing.add({session,end,tail:end+Math.max(.08,synth.spaceTail(session.params.space))+.15});
  }
  const controlIds = ["pitch","character","motion","space","tempo","volume","speed"];
  const defaults = {pitch:110,character:55,motion:50,space:25,tempo:108,volume:100,speed:100};
  const channelSettings=new Map(synth.modes.map(mode=>[mode.id,{...defaults}]));
  let acousticKeyboard=null,cameraInput=null;
  const PAD_DOUBLE_MS=330;
  let pendingPadTap=null;
  let mainInput=null,mainValue=null,mainTitle=null;
  let channelOperation=Promise.resolve();
  const timeline=window.PikoPerformance;
  if(!timeline)throw Error("Performance recorder unavailable");
  let capturingPerformance=null,finishedPerformance=null,replay=null;
  function clockOffset() {
    return Math.max(0,Math.min(timeline.MAX_SECONDS,
      (live?.ctx.currentTime??0)-(capturingPerformance?.at??0)));
  }
  function captureEvent(type,instrument,parameter,value) {
    if(!capturingPerformance)return;
    const record=capturingPerformance;
    timeline.event(record.data,clockOffset(),type,instrument,parameter,value);
    if(record.data.events.length>=timeline.MAX_EVENTS) finishPerformance();
  }
  // Touch notes are additive performance events; existing V1 timelines remain valid.
  function captureTouchEvent(type,mode,voice,point) {
    host?.nativeNote?.(type,mode,voice,point,touchSession);
    if(!capturingPerformance)return;
    const record=capturingPerformance;
    timeline.event(record.data,clockOffset(),type,mode,voice,point);
    if(record.data.events.length>=timeline.MAX_EVENTS)finishPerformance();
  }
  function updatePerformanceUI() {
    el("performanceRecord").textContent=capturingPerformance?"■ Finish Performance":"● Record Performance";
    el("performanceRecord").setAttribute("aria-pressed",String(Boolean(capturingPerformance)));
    el("performancePlay").disabled=!finishedPerformance||Boolean(replay)||Boolean(capturingPerformance);
    el("performanceSave").disabled=!finishedPerformance||Boolean(capturingPerformance);
    el("performancePublish").disabled=!finishedPerformance||Boolean(capturingPerformance);
    el("performanceStop").disabled=!replay;
    el("performanceRecord").disabled=Boolean(replay);
  }
  async function beginPerformance() {
    if(capturingPerformance||replay)return;
    await ensureAudio();
    const melody=el("useMidi").checked&&midiData&&selectedPart()?
      {useMidi:true,selectedPart:selectedPart().index,parts:midiData.parts}:null;
    const data=timeline.create(el("performanceTitle").value.trim().slice(0,100)||
      "Mushroom Orchestra",Object.fromEntries(channelSettings),
      [...live.channels.keys()],melody);
    capturingPerformance={at:live.ctx.currentTime,data};
    el("performanceStatus").textContent="● Recording changes and instrument gestures";
    updatePerformanceUI();
  }
  function finishPerformance() {
    if(!capturingPerformance)return;
    const current=capturingPerformance;
    current.data.duration=clockOffset();
    capturingPerformance=null;
    finishedPerformance=timeline.validate(current.data);
    el("performanceStatus").textContent="Performance ready · "+
      finishedPerformance.events.length+" events · "+
      finishedPerformance.duration.toFixed(1)+" seconds";
    updatePerformanceUI();
  }
  function restorePerformanceMelody(data) {
    if(!data.melody)return;
    midiData={parts:data.melody.parts};
    midiImportedFile="Performance timeline";
    el("useMidi").checked=true;
    const chooser=el("midiPart");
    chooser.replaceChildren();
    for(const part of midiData.parts)
      chooser.add(new Option(part.name,String(part.index)));
    chooser.value=String(data.melody.selectedPart);
    el("midiStatus").textContent="Embedded performance MIDI restored.";
  }
  async function stopReplay() {
    const current=replay;
    if(!current)return;
    replay=null;
    clearInterval(current.timer);
    for(const session of current.touchSessions?.values()||[])synth.dispose(session);
    current.touchSessions?.clear();
    await stopLive();
    el("performanceStatus").textContent="Performance replay stopped";
    updatePerformanceUI();
  }
  async function playPerformance() {
    if(!finishedPerformance||capturingPerformance||replay)return;
    const data=timeline.validate(finishedPerformance);
    await stopLive();
    for(const [mode,settings] of Object.entries(data.channels))
      channelSettings.set(mode,{...settings});
    restoreSelectedControls();
    updateLabels();
    if(data.melody)restorePerformanceMelody(data);
    else {
      midiData=null;
      midiImportedFile="";
      el("useMidi").checked=false;
      el("midiPart").replaceChildren(new Option("Import a MIDI file first",""));
      el("midiStatus").textContent="Original synthesis pattern restored.";
    }
    updateModeControls();
    await ensureAudio();
    const state=live;
    releaseTouchFingers();
    const current={at:state.ctx.currentTime,index:0,timer:null,touchSessions:new Map()};
    replay=current;
    updatePerformanceUI();
    try {
      for(const mode of data.initialPlaying)await startChannel(mode);
    }catch(error){await stopReplay();throw error;}
    current.at=state.ctx.currentTime;
    current.timer=setInterval(()=>{
      if(replay!==current||live!==state)return;
      const elapsed=state.ctx.currentTime-current.at;
      try{
        while(current.index<data.events.length&&data.events[current.index].time<=elapsed+0.008){
          const event=data.events[current.index++];
          if(event.type==="start") {
            if(!state.channels.has(event.instrument)){
              const session=connectSession(state.ctx,state.bus,event.instrument);
              scheduleSession(session,state.ctx.currentTime+0.12);
              state.channels.set(event.instrument,session);
              updateMixHeadroom(state);
              syncTransport();
            }
          }else if(event.type==="stop") {
            stopChannel(event.instrument);
          }else if(event.type.startsWith("note-")){
            let session=current.touchSessions.get(event.instrument);
            if(event.type==="note-on"&&!session){
              session=createTouchVoiceSession(state,event.instrument);
              current.touchSessions.set(event.instrument,session);
            }
            if(session){
              const voice=event.voice;
              if(event.type==="note-on")
                synth.touchOn(session,voice,event.pitch,event.x,event.y);
              else if(event.type==="note-move")
                synth.touchMove(session,voice,event.pitch,event.x,event.y);
              else synth.touchOff(session,voice);
            }
          }else{
            const params=channelSettings.get(event.instrument);
            params[event.parameter]=event.value;
            if(state.channels.has(event.instrument))
              synth.change(state.channels.get(event.instrument),{...params});
            if(event.instrument===selected){
              el(event.parameter).value=event.value;
              updateLabels();
            }
          }
        }
        if(elapsed>=data.duration+0.03&&current.index===data.events.length){
          stopReplay().catch(showLiveError);
          el("performanceStatus").textContent="Performance replay complete";
        }
      }catch(error){stopReplay().catch(()=>{});showLiveError(error);}
    },12);
    el("performanceStatus").textContent="▶ Replaying performance timeline";
  }

  const touchFingers=new Map();
  const touchStrings=new Set(["harp","guitar","guzheng","balalaika","kalimba"]);
  const touchBowed=new Set(["violin","cello","erhu","bamboo"]);
  const touchKeyboard=new Set(["piano","organ"]);
  const touchRoots={sub:48,acid:48,rubber:48,cello:48,violin:60,erhu:60,bamboo:60,
    guitar:52,balalaika:55,guzheng:55,harp:60,kalimba:60};
  const touchNoteNames=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
  let touchSession=null,touchMode=null;
  // A local, bounded phrase recorder independent of optional JSON capture.
  const touchMelodies=new Map(), melodyLoops=new Map();
  // Continue building each instrument's phrase across pauses until explicitly reset.
  const MELODY_JOIN_SECONDS=0.16;
  function rememberTouchMelody(type,mode,voice,point){
    const now=live?.ctx.currentTime;
    if(!Number.isFinite(now))return;
    let phrase=touchMelodies.get(mode);
    if(type==="note-on"&&!phrase){
      phrase={start:now,last:now,events:[]};
      touchMelodies.set(mode,phrase);
    }
    if(!phrase)return;
    if(type==="note-on"&&phrase.events.length&&now-phrase.last>MELODY_JOIN_SECONDS){
      // A pause between playing sessions should not insert minutes of silence
      // into the eventual loop. Continue after the previous musical event.
      phrase.start+=now-phrase.last-MELODY_JOIN_SECONDS;
    }
    const event={time:Math.max(0,now-phrase.start),type,voice};
    if(point){
      event.pitch=point.pitch;
      event.x=point.x;
      event.y=point.y;
    }
    // Never silently discard earlier notes or begin a different melody.
    // Once the event budget is exhausted, preserve the complete captured phrase.
    if(phrase.events.length>=10000){
      el("touchStatus").textContent="Melody recording full · Start New Melody to record again.";
      return;
    }
    phrase.events.push(event);
    phrase.last=now;
  }
  function stopMelodyLoop(mode){
    const loop=melodyLoops.get(mode);
    if(!loop)return false;
    clearInterval(loop.timer);
    melodyLoops.delete(mode);
    synth.touchAllOff(loop.session);
    synth.dispose(loop.session);
    updateMixHeadroom();
    syncTransport();
    return true;
  }
  async function toggleMelodyLoop(mode){
    if(replay||transportBusy||preparingRecording)return;
    if(melodyLoops.has(mode)){
      stopMelodyLoop(mode);
      return;
    }
    releaseTouchFingers();
    const phrase=touchMelodies.get(mode);
    const events=phrase?.events||[];
    if(!events.some(event=>event.type==="note-on")){
      el("touchStatus").textContent="Play a few notes first, then loop your melody.";
      return;
    }
    const state=await ensureAudio();
    if(el("autoPerformanceCapture").checked&&!capturingPerformance&&!replay)
      await beginPerformance();
    // Close any ordinary sustained channel to avoid doubling the loop's sound.
    if(state.channels.has(mode))stopChannel(mode);
    const session=createTouchVoiceSession(state,mode);
    const notes=events.map(event=>({...event}));
    const last=notes.at(-1).time;
    const duration=Math.max(.35,last+.24);
    const controlsAtCapture={...channelSettings.get(mode)};
    const loop={session,notes,duration,index:0,cycle:0,at:state.ctx.currentTime,
      timer:null,active:new Set(),controlsAtCapture};
    function transformPitch(pitch){
      const current=channelSettings.get(mode);
      return Math.max(0,Math.min(127,pitch+
        12*Math.log2(current.pitch/Math.max(1,controlsAtCapture.pitch))));
    }
    melodyLoops.set(mode,loop);
    function tick(){
      if(melodyLoops.get(mode)!==loop||live!==state)return;
      // Preserve musical phase while tempo changes during playback.
      const currentTempo=channelSettings.get(mode).tempo;
      const speed=currentTempo/Math.max(1,controlsAtCapture.tempo)*
        channelSettings.get(mode).speed/Math.max(1,controlsAtCapture.speed);
      const now=state.ctx.currentTime;
      loop.phase=(loop.phase||0)+(now-(loop.lastTick??now))*speed;
      loop.lastTick=now;
      const elapsed=loop.phase;
      try{
        let steps=0;
        while(steps++<120){
          const event=loop.notes[loop.index];
          if(loop.cycle*duration+event.time>elapsed+.008)break;
          if(event.type==="note-on"){
            synth.touchOn(session,event.voice,transformPitch(event.pitch),event.x,event.y);
            loop.active.add(event.voice);
            captureTouchEvent("note-on",mode,event.voice,event);
          }else if(event.type==="note-move"){
            if(loop.active.has(event.voice)){
              synth.touchMove(session,event.voice,transformPitch(event.pitch),event.x,event.y);
              captureTouchEvent("note-move",mode,event.voice,event);
            }
          }else if(loop.active.has(event.voice)){
            synth.touchOff(session,event.voice);
            captureTouchEvent("note-off",mode,event.voice);
            loop.active.delete(event.voice);
          }
          loop.index++;
          if(loop.index>=loop.notes.length){
            loop.index=0;
            loop.cycle++;
          }
        }
      }catch(error){stopMelodyLoop(mode);showLiveError(error);}
    }
    loop.timer=setInterval(tick,12);
    tick();
    updateMixHeadroom();
    syncTransport();
    el("touchStatus").textContent="Looping latest melody · closes safely with the editor.";
  }
  function touchKind(mode){
    return synth.isContinuous(mode)?"xy":mode==="drums"?"drums":
      touchBowed.has(mode)?"bow":touchStrings.has(mode)?"strings":
      touchKeyboard.has(mode)?"keys":"pads";
  }
  function touchBaseNote(mode){
    return (touchRoots[mode]||60)+Number(el("touchOctave").value);
  }
  // Group 2 continues sounding after finger release until another tap or Stop.
  let continuousLatched=null;
  function releaseTouchFingers(){
    if(continuousLatched&&touchSession?.touch){
      synth.touchOff(touchSession,continuousLatched.voice);
      captureTouchEvent("note-off",continuousLatched.mode,continuousLatched.voice);
      rememberTouchMelody("note-off",continuousLatched.mode,continuousLatched.voice);
    }
    continuousLatched=null;
    for(const finger of touchFingers.values()){
      if(finger.started&&touchSession?.touch){
        synth.touchOff(touchSession,finger.voice);
        captureTouchEvent("note-off",finger.mode,finger.voice);
        rememberTouchMelody("note-off",finger.mode,finger.voice);
      }
    }
    touchFingers.clear();
    if(touchSession?.touch)synth.touchAllOff(touchSession);
    el("touchSurface").querySelectorAll(".pressed").forEach(node=>node.classList.remove("pressed"));
  }
  function disposeTouchSession(){
    releaseTouchFingers();
    if(touchSession){
      synth.dispose(touchSession);
      touchSession=null;
      touchMode=null;
    }
  }
  function createTouchVoiceSession(state,mode){
    const session=synth.createTouchSession(state.ctx,mode,{...channelSettings.get(mode)},envelopeOptions(mode));
    session.mix.master.disconnect(state.ctx.destination);
    session.mix.master.connect(state.bus);
    return session;
  }
  function drawTouchSurface(){
    const surface=el("touchSurface"),mode=selected,kind=touchKind(mode);
    if(touchMode!==mode)disposeTouchSession();
    else releaseTouchFingers();
    surface.replaceChildren();
    surface.dataset.kind=kind;
    el("touchOctaveLabel").hidden=kind==="xy"||kind==="drums";
    const title=synth.modes.find(item=>item.id===mode).title;
    el("touchTitle").textContent=title+" · Play";
    el("touchHint").textContent={
      xy:"Tap a point to start continuous sound. Tap another point to change it. Dragging is disabled; Stop All ends playback.",
      bow:"Left/right = pitch · upper = short release, lower = long resonance.",
      strings:"Select a pitched string vertically · left = warm, right = bright · Tuning shifts all notes.",
      keys:"Play notes and chords · upper = short, lower = long overlapping tails.",
      pads:"Tap and bend notes · vertical position controls vibration tail.",
      drums:"Tap percussion · upper = short, lower = longer ringing tail."
    }[kind];
    if(kind==="xy"||kind==="bow"){
      const axis=document.createElement("span");
      axis.className="piko-touch-axis";
      axis.textContent=kind==="xy"?"LOW ← PITCH → HIGH":"LOW ← NOTE → HIGH";
      surface.append(axis);
    }else{
      const notes=kind==="drums"?[36,60,72]:
        (kind==="keys"?Array.from({length:13},(_,i)=>i):
        kind==="strings"?[0,2,4,7,9,12,14,16,19,21,24]:
        [0,2,3,5,7,9,10,12,14,15,17,19]).map(n=>n+touchBaseNote(mode));
      notes.forEach((note,i)=>{
        const pad=document.createElement("button");
        pad.type="button";pad.dataset.note=String(note);pad.className="piko-touch-pad";
        pad.textContent=kind==="drums"?["Kick","Snare","Hi-hat"][i]:
          touchNoteNames[note%12]+(Math.floor(note/12)-1);
        if(kind==="keys"){
          const sharp=[1,3,6,8,10].includes(note%12);
          const whiteBefore=notes.slice(0,i).filter(n=>![1,3,6,8,10].includes(n%12)).length;
          if(sharp)pad.classList.add("sharp");
          pad.style.setProperty("--key-left",((whiteBefore-(sharp?.32:0))/8*100)+"%");
        }
        surface.append(pad);
      });
    }
    updateTouchKeep();
  }
  function stringTuningOffset(mode){
    return touchStrings.has(mode)?
      12*Math.log2(channelSettings.get(mode).pitch/defaults.pitch):0;
  }
  function touchPoint(event,kind){
    const surface=el("touchSurface"),r=surface.getBoundingClientRect();
    const x=Math.max(0,Math.min(1,(event.clientX-r.left)/Math.max(1,r.width)));
    const y=Math.max(0,Math.min(1,(event.clientY-r.top)/Math.max(1,r.height)));
    const candidate=document.elementFromPoint(event.clientX,event.clientY)?.closest("[data-note]");
    const pad=candidate&&surface.contains(candidate)?candidate:null;
    const base=pad?Number(pad.dataset.note):touchBaseNote(selected)+24*x;
    return {x,y,pad,pitch:base+stringTuningOffset(selected)};
  }
  function updateTouchKeep(){
    const kept=melodyLoops.has(selected);
    el("touchKeep").textContent=kept?"■ Stop melody loop":"＋ Loop latest melody in Orchestra";
    el("touchKeep").setAttribute("aria-pressed",String(kept));
  }
  function showTouchWindow(open){
    if(!open)disposeTouchSession();
    el("touchPanel").hidden=!open;
    el("touchLaunch").setAttribute("aria-expanded",String(open));
    if(open)drawTouchSurface();
  }
  async function beginTouchSound(mode){
    const state=await ensureAudio();
    if(el("autoPerformanceCapture").checked&&!capturingPerformance&&!replay)
      await beginPerformance();
    // Do not clear the newly registered finger when creating the first session.
    // Disposal is only necessary when replacing an existing instrument session.
    if(touchSession&&touchMode!==mode)disposeTouchSession();
    if(!touchSession){
      touchSession=createTouchVoiceSession(state,mode);
      touchMode=mode;
    }
    return touchSession;
  }
  function installTouchWindow(){
    const surface=el("touchSurface");
    el("touchLaunch").addEventListener("click",()=>{
      showTouchWindow(el("touchPanel").hidden);
    });
    el("touchClose").addEventListener("click",()=>showTouchWindow(false));
    // Full-screen editing must preserve access to the existing Stop All transport.
    el("touchStopAll").addEventListener("click",()=>{
      if(host&&document.documentElement.classList.contains("native-performance")){
        stopLive().catch(showLiveError);
      }else el("liveStart").click();
    });
    el("touchPanic").addEventListener("click",()=>{
      releaseTouchFingers();
      touchMelodies.delete(selected);
      el("touchStatus").textContent="New melody ready · play notes to begin a fresh phrase.";
      updateTouchKeep();
    });
    el("touchOctave").addEventListener("change",drawTouchSurface);
    el("touchKeep").addEventListener("click",()=>{
      toggleMelodyLoop(selected).catch(showLiveError);
    });
    surface.addEventListener("pointerdown",async event=>{
      if(el("touchPanel").hidden||event.button>0||touchFingers.size>=10||replay)return;
      const mode=selected,kind=touchKind(mode),point=touchPoint(event,kind);
      if(kind==="xy"&&touchFingers.size)return;
      if(!point.pad&&kind!=="xy"&&kind!=="bow")return;
      event.preventDefault();
      const allocated=new Set([...touchFingers.values()].map(f=>f.voice));
      let voice=0;while(allocated.has(voice))voice++;
      const finger={...point,kind,mode,voice,started:false};
      touchFingers.set(event.pointerId,finger);
      surface.setPointerCapture(event.pointerId);
      point.pad?.classList.add("pressed");
      // Create or unlock the AudioContext during the trusted pointer gesture.
      if(!live)ensureAudio().catch(showLiveError);
      else gestureUnlockAudio();
      try{
        const session=await beginTouchSound(mode);
        if(touchFingers.get(event.pointerId)!==finger||selected!==mode)return;
        if(kind==="xy"&&continuousLatched?.mode===mode){
          finger.voice=continuousLatched.voice;
          synth.touchMove(session,finger.voice,point.pitch,point.x,point.y);
          captureTouchEvent("note-move",mode,finger.voice,point);
          rememberTouchMelody("note-move",mode,finger.voice,point);
        }else{
          synth.touchOn(session,voice,point.pitch,point.x,point.y);
          captureTouchEvent("note-on",mode,voice,point);
          rememberTouchMelody("note-on",mode,voice,point);
          if(kind==="xy")continuousLatched={mode,voice};
        }
        finger.started=true;
        el("touchStatus").textContent="Playing "+synth.modes.find(item=>item.id===mode).title;
        if(el("autoAudioCapture").checked&&!recording&&!preparingRecording&&!recordStopPromise)
          startRecording().catch(error=>{
            el("recordStatus").textContent="Browser recording failed: "+error.message;
          });
      }catch(error){releaseTouchFingers();showLiveError(error);}
    });
    surface.addEventListener("pointermove",event=>{
      const finger=touchFingers.get(event.pointerId);
      if(!finger)return;
      if(finger.kind==="xy")return; // Group 2 changes only on a fresh tap.
      const point=touchPoint(event,finger.kind);
      if(finger.kind==="strings"||finger.kind==="keys"||finger.kind==="drums"){
        if(!point.pad)return;
        if(point.pad===finger.pad){
          if(finger.kind==="strings"&&finger.started&&touchSession?.touch){
            // A lateral movement on the same string changes its plucking tone,
            // not its pitch and not the number of notes in the phrase.
            synth.touchMove(touchSession,finger.voice,finger.pitch,point.x,finger.y);
            const now=performance.now();
            if(!finger.lastMove||now-finger.lastMove>=55){
              const gesture={...point,pitch:finger.pitch,y:finger.y};
              captureTouchEvent("note-move",finger.mode,finger.voice,gesture);
              rememberTouchMelody("note-move",finger.mode,finger.voice,gesture);
              finger.lastMove=now;
            }
          }
          return;
        }
        finger.pad?.classList.remove("pressed");
        point.pad.classList.add("pressed");
        Object.assign(finger,point);
        if(finger.started&&touchSession?.touch){
          synth.touchOn(touchSession,finger.voice,point.pitch,point.x,point.y);
          captureTouchEvent("note-on",finger.mode,finger.voice,point);
          rememberTouchMelody("note-on",finger.mode,finger.voice,point);
        }
      }else{
        const pitch=finger.kind==="pads"?finger.pitch+(point.x-finger.x)*12:point.pitch;
        if(finger.started&&touchSession?.touch){
          synth.touchMove(touchSession,finger.voice,pitch,point.x,point.y);
          // Bound drag-event density to avoid exhausting a performance timeline.
          const now=performance.now();
          if(!finger.lastMove||now-finger.lastMove>=55){
            captureTouchEvent("note-move",finger.mode,finger.voice,{...point,pitch});
            rememberTouchMelody("note-move",finger.mode,finger.voice,{...point,pitch});
            finger.lastMove=now;
          }
        }
      }
    });
    const finish=event=>{
      const finger=touchFingers.get(event.pointerId);
      if(!finger)return;
      touchFingers.delete(event.pointerId);
      finger.pad?.classList.remove("pressed");
      if(finger.started&&touchSession?.touch&&finger.kind!=="xy"){
        synth.touchOff(touchSession,finger.voice);
        captureTouchEvent("note-off",finger.mode,finger.voice);
        rememberTouchMelody("note-off",finger.mode,finger.voice);
      }
    };
    for(const event of ["pointerup","pointercancel","lostpointercapture"])
      surface.addEventListener(event,finish);
    window.addEventListener("blur",releaseTouchFingers);
    document.addEventListener("visibilitychange",()=>{
      if(document.hidden)releaseTouchFingers();
    });
  }
  let selected = host?host.selected():synth.modes[0].id;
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
      controls:Object.fromEntries(controlIds.map(id=>[id,values()[id]])),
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
       !["pitch","character","motion","space","tempo"].every(id=>Number.isFinite(snapshot.controls[id])&&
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
      channelSettings.set(snapshot.instrument,{...defaults,...snapshot.controls});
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
      el("presetStatus").textContent="Experiment restored · double tap a pad to listen.";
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
    if(!live?.channels.size&&!touchSession) await startLive();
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
    performanceModes=new Set(live.channels.keys());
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
    try {
      if(live?.channels.has(selected)) switchSession(selected);
    } catch(error) { showLiveError(error); }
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
    return {...channelSettings.get(selected)};
  }
  function saveSelectedControls() {
    const settings=channelSettings.get(selected);
    for(const id of controlIds) settings[id]=Number(el(id).value);
    return {...settings};
  }
  function restoreSelectedControls() {
    const settings=channelSettings.get(selected);
    for(const id of controlIds) el(id).value=settings[id];
  }
  function updateLabels() {
    const stringInstrument=touchStrings.has(selected);
    for(const button of document.querySelectorAll('.piko-controller-tabs [data-control="pitch"]'))
      button.textContent=stringInstrument?"Tuning":"Pitch";
    const pitchHead=el("pitch").closest(".control").querySelector("strong");
    pitchHead.textContent=stringInstrument?"Tuning":"Pitch";
    for (const id of controlIds) {
      const suffix = id==="pitch" ? " Hz" : id==="tempo" ? " BPM" : "%";
      el(id+"Value").value = id==="pitch"&&stringInstrument?
        (12*Math.log2(Number(el(id).value)/defaults.pitch)).toFixed(1)+" st":
        el(id).value+suffix;
    }
    const input=el(activeControl);
    const fraction=(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min));
    const label=activeControl==="pitch"&&stringInstrument?"Tuning":
      activeControl[0].toUpperCase()+activeControl.slice(1);
    el("performanceValue").value=label+" · "+el(activeControl+"Value").value;
    for(const pad of document.querySelectorAll(".instrument")){
      const settings=channelSettings.get(pad.dataset.mode);
      const source=el(activeControl);
      const value=settings?.[activeControl]??Number(source.value);
      const padFraction=(value-Number(source.min))/
        (Number(source.max)-Number(source.min));
      pad.style.setProperty("--pad-value",Math.max(0,Math.min(100,padFraction*100))+"%");
    }
    if(mainInput?.isConnected){
      mainInput.value=el(activeControl).value;
      mainValue.value=el(activeControl+"Value").value;
      mainTitle.textContent=activeControl==="pitch"&&stringInstrument?"Tuning":
        activeControl[0].toUpperCase()+activeControl.slice(1);
      const pitchTab=document.querySelector('.piko-main-control-tabs [data-control="pitch"]');
      if(pitchTab)pitchTab.textContent=stringInstrument?"Tuning":"Pitch";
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
    el("mainControlTitle").textContent="Overall sound controls · "+mode.title;
    updateModeControls();
    el("modeExplanation").textContent=(mode.family==="continuous"
      ? "Continuous synthesis · free-running sound. "
      : mode.family==="acoustic"?"Acoustic instrument emulation · synthesized musical notes. ":"Event-based synthesis · triggered notes. ")+mode.description;

    restoreSelectedControls();
    updateLabels();
    host?.selection(selected,values());
  }
  function syncTransport() {
    const stop=el("liveStart");
    const count=(live?.channels.size||0)+melodyLoops.size;
    const keyboardActive=Boolean(acousticKeyboard?.active());
    const cameraActive=Boolean(cameraInput?.active());
    const capturing=Boolean(recording&&!recording.stopped);
    stop.textContent="■ Stop All";
    stop.setAttribute("aria-label","Stop all playing instruments");
    stop.disabled=transportBusy||preparingRecording||(!count&&!touchSession&&!keyboardActive&&!cameraActive);
    el("liveLight").classList.toggle("on",count>0||keyboardActive||cameraActive);
    const audioState=live?.ctx.state;
    el("liveStatus").textContent=count&&audioState!=="running"
      ?count+" sound"+(count===1?"":"s")+" selected · audio "+audioState+" · tap a pad to resume"
      :count?count+" sound"+(count===1?"":"s")+" playing":cameraActive?"Camera active":keyboardActive?"Keyboard active":"Stopped";
    updateTouchKeep();
    for(const pad of document.querySelectorAll(".instrument")){
      const playing=Boolean(live?.channels.has(pad.dataset.mode)||melodyLoops.has(pad.dataset.mode));
      pad.dataset.playing=String(playing);
      pad.setAttribute("aria-label",synth.modes.find(x=>x.id===pad.dataset.mode).title+
        (playing?", playing; tap for overall controls, double tap to stop":
          ", stopped; tap to play, double tap to open player"));
      if(pad.dataset.mode===selected){
        el("mainSoundControls").dataset.inactive=String(!playing);
        if(!playing)hideTileEditor();
        el("mainControlStatus").textContent=playing?"Playing · adjust overall sound":
          "Stopped · controls ready for next playback";
      }
    }
  }
  function showLiveError(error) {
    el("liveStatus").textContent="Audio error: "+error.message;
    syncTransport();
  }
  function updateMixHeadroom(state=live) {
    if(!state)return;
    const count=Math.max(1,state.channels.size+melodyLoops.size);
    state.bus.gain.setTargetAtTime(0.85/Math.pow(count,0.25),state.ctx.currentTime,0.025);
  }
  function connectSession(ctx,bus,mode) {
    const params={...channelSettings.get(mode)};
    const notes=mode===selected&&el("useMidi").checked&&!synth.isContinuous(mode)
      ?chosenMidiNotes():null;
    const session=notes?synth.createMidiSession(ctx,mode,params,notes,true,envelopeOptions(mode)):
      synth.createSession(ctx,mode,params,envelopeOptions(mode));
    session.mix.envelope?.noteOn(ctx.currentTime+.06);
    session.mix.master.disconnect(ctx.destination);
    session.mix.master.connect(bus);
    return session;
  }
  function switchSession(mode) {
    if(!live?.channels.has(mode)) return;
    const old=live.channels.get(mode);
    const next=connectSession(live.ctx,live.bus,mode);
    try { scheduleSession(next,live.ctx.currentTime+0.12); }
    catch(error) { synth.dispose(next);throw error; }
    live.channels.set(mode,next);
    synth.dispose(old);
  }
  // Unlock from a genuine pointer gesture: on WebKit and Chrome a suspended
  // AudioContext may not resolve resume() until a source has been started.
  function gestureUnlockAudio() {
    if(live?.ctx.state==="running")return;
    if(!live)return;
    const ctx=live.ctx;
    if(ctx.state==="closed")return;
    // A one-frame zero-valued source establishes an actual audio render quantum.
    // The sample is silent and adds no audible tone to the performance.
    const source=ctx.createBufferSource();
    source.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
    source.connect(ctx.destination);
    source.start();
    source.onended=()=>source.disconnect();
    if(ctx.state!=="running")ctx.resume().catch(showLiveError);
  }
  async function ensureAudio() {
    if(live){
      if(live.ctx.state!=="running")await live.ctx.resume();
      return live;
    }
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)throw new Error("Web Audio unavailable in this browser");
    const ctx=host?host.audio():new Context();
    const bus=ctx.createGain();
    bus.gain.value=0.7;
    if(host)bus.gain.value=0.7/host.bus().gain.value;
    bus.connect(host?host.bus():ctx.destination);
    live={ctx,bus,channels:new Map()};
    ctx.addEventListener("statechange",()=>{
      if(live?.ctx===ctx)syncTransport();
    });
    timer=setInterval(()=>{
      if(!live||live.ctx!==ctx||ctx.state==="closed")return;
      for(const entry of [...releasing]){
        if(ctx.currentTime>=entry.tail){synth.dispose(entry.session);releasing.delete(entry);}
        else if(ctx.currentTime<entry.end){
          try{scheduleSession(entry.session,Math.min(entry.end,ctx.currentTime+.13));}
          catch(error){synth.dispose(entry.session);releasing.delete(entry);showLiveError(error);}
        }
      }
      for(const [mode,session] of [...live.channels]){
        if(live?.ctx!==ctx)return;
        if(live.channels.get(mode)!==session)continue;
        try {
          scheduleSession(session,ctx.currentTime+0.13);
        } catch(error) {
          stopChannel(mode);
          el("liveStatus").textContent=mode+" stopped after audio error: "+error.message;
        }
      }
    },35);
    // Do not await resume before making the sound graph available: iOS may
    // suspend the promise until a source is scheduled on the same context.
    gestureUnlockAudio();
    return live;
  }
  let embeddedPreviewEnabled=true;
  let embeddedPreviewGeneration=0;
  async function startChannel(mode) {
    if(host&&!embeddedPreviewEnabled)return;
    const previewGeneration=embeddedPreviewGeneration;
    if(live?.channels.has(mode)) return;
    const state=await ensureAudio();
    // Begin automatic JSON capture before registering the first playing channel.
    // Otherwise it appears in initialPlaying AND as a duplicate start event.
    if(el("autoPerformanceCapture").checked&&!capturingPerformance&&!replay)
      await beginPerformance();
    if(host&&(!embeddedPreviewEnabled||previewGeneration!==embeddedPreviewGeneration||state!==live))return;
    const session=connectSession(state.ctx,state.bus,mode);
    try { scheduleSession(session,state.ctx.currentTime+0.12); }
    catch(error) { synth.dispose(session);throw error; }
    state.channels.set(mode,session);
    updateMixHeadroom(state);
    if(recording) performanceModes.add(mode);
    captureEvent("start",mode);
    syncTransport();
    if(el("autoAudioCapture").checked&&!recording&&!preparingRecording&&!recordStopPromise)
      startRecording().catch(error=>{
        el("recordStatus").textContent="Browser recording failed: "+error.message;
      });
  }
  function stopChannel(mode) {
    if(melodyLoops.has(mode)){
      stopMelodyLoop(mode);
      return;
    }
    const session=live?.channels.get(mode);
    if(!session) return;
    live.channels.delete(mode);
    updateMixHeadroom();
    captureEvent("stop",mode);
    releaseChannel(session);
    syncTransport();
  }
  function queueChannelToggle(mode) {
    const generation=embeddedPreviewGeneration;
    channelOperation=channelOperation.catch(()=>{}).then(async()=>{
      if(host&&(!embeddedPreviewEnabled||generation!==embeddedPreviewGeneration))return;
      if(transportBusy||preparingRecording||replay) return;
      if(live?.channels.has(mode)) stopChannel(mode);
      else await startChannel(mode);
    }).catch(showLiveError);
  }
  function queueChannelStart(mode){
    const generation=embeddedPreviewGeneration;
    channelOperation=channelOperation.catch(()=>{}).then(async()=>{
      if(host&&(!embeddedPreviewEnabled||generation!==embeddedPreviewGeneration))return;
      if(!transportBusy&&!preparingRecording&&!replay)await startChannel(mode);
    }).catch(showLiveError);
  }
  function queueChannelStop(mode){
    channelOperation=channelOperation.catch(()=>{}).then(()=>{
      if(!transportBusy&&!preparingRecording&&!replay)stopChannel(mode);
    }).catch(showLiveError);
  }
  function runPadSingle(tap){
    if(host&&!embeddedPreviewEnabled)return;
    // Selection happens synchronously on pointerdown. A delayed playback
    // action must not steal selection from a newer instrument tap.
    if(!synth.modes.some(mode=>mode.id===tap.mode))return;
    if(tap.playing){
      if(selected===tap.mode)showActiveControl();
    }else queueChannelStart(tap.mode);
  }
  async function stopLive() {
    acousticKeyboard?.stop();
    cameraInput?.stop();
    if(replay) {
      clearInterval(replay.timer);
      replay=null;
      updatePerformanceUI();
    }
    // Release active touch notes while JSON capture is still running.
    // The resulting note-off events must precede timeline completion.
    disposeTouchSession();
    for(const mode of [...melodyLoops.keys()])stopMelodyLoop(mode);
    if(capturingPerformance)finishPerformance();
    try {
      if(recording||recordStopPromise) await stopRecording();
    } finally {
      if(timer!==null){clearInterval(timer);timer=null;}
      const old=live;live=null;
      if(old) {
        for(const session of old.channels.values()) synth.dispose(session);
        old.channels.clear();
        await new Promise(resolve=>setTimeout(resolve,70));
        for(const entry of releasing)synth.dispose(entry.session);
        releasing.clear();
        if(host)old.bus.disconnect();else await old.ctx.close();
      }
      syncTransport();
    }
  }
  async function startLive() {
    await startChannel(selected);
  }
  // Recording and experiment settings remain folded on all screen sizes.
  const colorFamilies=window.PikoColorFamilies;
  if(!colorFamilies||synth.modes.some(mode=>!colorFamilies.forInstrument(mode.id)))
    throw Error("Klee visual groups must cover every sound instrument");
  const familyContainers=new Map();
  const familyPanels=new Map();
  for(const family of colorFamilies.groups) {
    const group=document.createElement("section");
    group.className="piko-family-block";
    group.dataset.group=family.id;
    group.setAttribute("aria-label",family.name);
    group.style.setProperty("--group-color",family.color);
    const inner=document.createElement("div");
    inner.className="piko-family-grid";
    group.appendChild(inner);
    el("instrumentGrid").appendChild(group);
    familyContainers.set(family.id,inner);
    familyPanels.set(family.id,group);
  }
  // Sound controls belong to the selected instrument's colored family panel.
  // Keep the original editor inputs as the single source of sound parameters.
  const mainSoundControls=document.createElement("section");
  mainSoundControls.id="mainSoundControls";
  mainSoundControls.className="piko-main-sound-controls piko-inline-sound-controls";
  mainSoundControls.setAttribute("aria-label","Select a controller, then slide on the selected colored sound");
  mainSoundControls.hidden=false;
  mainSoundControls.innerHTML=`
    <div class="piko-main-controls-heading">
      <strong id="mainControlTitle">Sound controls</strong>
      <button id="tileEditorClose" type="button" aria-label="Close sound controls">×</button>
      <span id="mainControlStatus" role="status">Ready to shape sound</span>
    </div>
    <div class="piko-main-control-tabs" role="group" aria-label="Sound controls"></div>
    <div id="mainControlSlider" class="piko-main-control-slider"></div>`;
  // The seven buttons are always visible in the existing Orchestra toolbar.
  // The painted sound tile itself is the controller's vertical value track.
  const stickyControls=document.querySelector(".performance-console > .unified-input-toolbar");
  stickyControls.appendChild(mainSoundControls);
  function placeControlsInColorPanel(){}
  function hideTileEditor(){}
  function showTileEditor(){
    showActiveControl();
  }
  function selectPad(mode) {
    if(selected===mode.id) return;
    disposeTouchSession();
    selected=mode.id;
    acousticKeyboard?.selectionChanged();
    cameraInput?.selectionChanged();
    hideTileEditor();
    placeControlsInColorPanel();
    showMode();
    if(!el("touchPanel").hidden)drawTouchSurface();
  }
  for(const [index,mode] of synth.modes.entries()) {
    const button=document.createElement("button");
    button.type="button";
    button.className="instrument";
    button.dataset.mode=mode.id;
    const visual=colorFamilies.forInstrument(mode.id);
    button.dataset.group=visual.family.id;
    button.style.setProperty("--family-color",visual.family.color);
    button.style.setProperty("--klee-top",visual.colors[0]);
    button.style.setProperty("--klee-mid",visual.colors[1]);
    button.style.setProperty("--klee-bottom",visual.colors[2]);
    // Consistent round dots; only pigment colors change between instruments.
    button.style.setProperty("--mark-ink",visual.texture.ink);
    button.style.setProperty("--mark-warm",visual.texture.warm);
    button.style.setProperty("--pad-hue",String(Math.round(index*360/synth.modes.length)));
    button.title=visual.family.name+" · "+mode.title;
    button.setAttribute("aria-pressed",String(selected===mode.id));
    button.setAttribute("aria-label",mode.title+". "+mode.description);
    const title=document.createElement("strong");
    title.textContent=mode.title.replace(/^\\d+ · /,"");
    const marker=document.createElement("span");
    marker.className="pad-marker";
    marker.setAttribute("aria-hidden","true");
    button.append(title,marker);
    // Defer a single tap until the double-tap window closes.
    // The second tap never inadvertently starts or stops a sound.
    let pointer=null,initialY=0,moved=false;
    button.addEventListener("pointerdown",event=>{
      if(!event.isPrimary||event.button!==0||pointer!==null)return;
      event.preventDefault();
      pointer=event.pointerId;initialY=event.clientY;moved=false;
      button.setPointerCapture(pointer);
      button.focus({preventScroll:true});
      // Selection is immediate; only playback waits for the double-tap window.
      selectPad(mode);
      if(!live)ensureAudio().catch(showLiveError);
      else if(live.ctx.state!=="running")gestureUnlockAudio();
    });
    button.addEventListener("pointermove",event=>{
      if(event.pointerId!==pointer)return;
      if(Math.abs(event.clientY-initialY)>7)moved=true;
      if(!moved)return;
      // Preserve direct touch selection and use vertical movement to
      // change the chosen controller on this instrument, live.
      const bounds=button.getBoundingClientRect();
      const input=el(activeControl);
      const fraction=Math.max(0,Math.min(1,
        (bounds.bottom-event.clientY)/Math.max(1,bounds.height)));
      const min=Number(input.min),max=Number(input.max),step=Number(input.step)||1;
      const next=Math.max(min,Math.min(max,
        min+Math.round(((min+fraction*(max-min))-min)/step)*step));
      if(input.value!==String(next)){
        input.value=String(next);
        input.dispatchEvent(new Event("input",{bubbles:true}));
      }
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"]){
      button.addEventListener(type,event=>{
        if(event.pointerId!==pointer)return;
        if(type==="pointerup"&&!moved&&(acousticKeyboard?.accepts(mode.id)||cameraInput?.accepts(mode.id))){
          if(pendingPadTap){
            clearTimeout(pendingPadTap.timer);
            pendingPadTap=null;
          }
          pointer=null;
          return;
        }
        if(type==="pointerup"&&!moved){
          const playing=Boolean(live?.channels.has(mode.id)||melodyLoops.has(mode.id));
          const now=performance.now();
          if(pendingPadTap?.mode===mode.id&&now-pendingPadTap.at<PAD_DOUBLE_MS){
            clearTimeout(pendingPadTap.timer);
            const initiallyPlaying=pendingPadTap.playing;
            pendingPadTap=null;
            selectPad(mode);
            if(initiallyPlaying){
              hideTileEditor();
              queueChannelStop(mode.id);
            }else showTouchWindow(true);
          }else{
            if(pendingPadTap){
              clearTimeout(pendingPadTap.timer);
              runPadSingle(pendingPadTap);
            }
            const tap={mode:mode.id,playing,at:now};
            tap.timer=setTimeout(()=>{
              if(pendingPadTap!==tap)return;
              pendingPadTap=null;
              runPadSingle(tap);
            },PAD_DOUBLE_MS);
            pendingPadTap=tap;
          }
        }
        pointer=null;
      });
    }
    button.addEventListener("click",event=>{
      if(event.detail===0){
        selectPad(mode);
        if((acousticKeyboard?.accepts(mode.id)||cameraInput?.accepts(mode.id)))return;
        if(live?.channels.has(mode.id)||melodyLoops.has(mode.id))showTileEditor();
        else queueChannelStart(mode.id);
      }
    });
    button.addEventListener("keydown",event=>{
      if(event.key==="Enter"||event.key===" "){
        event.preventDefault();
        selectPad(mode);
        showTouchWindow(true);
        return;
      }
      if(!["ArrowUp","ArrowDown","Home","End"].includes(event.key)) return;
      event.preventDefault();
      selectPad(mode);
      const input=el(activeControl);
      input.value=event.key==="Home"?input.min:event.key==="End"?input.max:
        Number(input.value)+(event.key==="ArrowUp"?1:-1)*Number(input.step);
      input.dispatchEvent(new Event("input",{bubbles:true}));
    });
    familyContainers.get(visual.family.id).appendChild(button);
  }
  // The main panel mirrors the original editor inputs, preserving one source
  // of truth for live sound changes, performance JSON, and instrument settings.
  const mainTabs=el("mainSoundControls").querySelector(".piko-main-control-tabs");
  for(const id of controlIds){
    const original=document.querySelector('.piko-controller-tabs [data-control="'+id+'"]');
    const mirror=original.cloneNode(true);
    mainTabs.append(mirror);
    mirror.addEventListener("click",()=>{
      activeControl=id;
      showActiveControl();
    });
  }
  const mainLabel=document.createElement("label");
  mainLabel.className="control";
  const mainHead=document.createElement("span");
  mainHead.className="control-head";
  mainTitle=document.createElement("strong");
  mainValue=document.createElement("output");
  mainInput=document.createElement("input");
  mainInput.id="mainControlRange";mainInput.type="range";
  mainHead.append(mainTitle,mainValue);
  mainLabel.append(mainHead,mainInput);
  el("mainControlSlider").append(mainLabel);
  mainInput.addEventListener("input",()=>{
    const source=el(activeControl);
    source.value=mainInput.value;
    source.dispatchEvent(new Event("input",{bubbles:true}));
  });
  function showActiveControl(){
    for(const button of document.querySelectorAll(".piko-controller-tabs [data-control],.piko-main-control-tabs [data-control]"))
      button.setAttribute("aria-pressed",String(button.dataset.control===activeControl));
    for(const id of controlIds)
      el(id).closest(".control").hidden=id!==activeControl;
    updateLabels();
    const source=el(activeControl);
    mainInput.min=source.min;mainInput.max=source.max;
    mainInput.step=source.step;mainInput.value=source.value;
    mainTitle.textContent=activeControl==="pitch"&&touchStrings.has(selected)?"Tuning":
      activeControl[0].toUpperCase()+activeControl.slice(1);
    mainValue.value=el(activeControl+"Value").value;
    mainInput.setAttribute("aria-label",mainTitle.textContent);
  }
  for(const button of document.querySelectorAll(".piko-controller-tabs [data-control]")){
    button.addEventListener("click",()=>{
      activeControl=button.dataset.control;
      showActiveControl();
    });
  }
  showActiveControl();
  for (const id of controlIds) {
    el(id).addEventListener("input",()=>{
      const before=channelSettings.get(selected)[id];
      saveSelectedControls();
      if(before!==channelSettings.get(selected)[id])
        captureEvent("change",selected,id,channelSettings.get(selected)[id]);
      updateLabels();
      host?.selection(selected,values());
      if(live?.channels.has(selected)) synth.change(live.channels.get(selected),values());
      if(touchSession&&touchMode===selected)synth.change(touchSession,values());
      acousticKeyboard?.update(selected,values());
      cameraInput?.update(selected,values());
      if(melodyLoops.has(selected))synth.change(melodyLoops.get(selected).session,values());
    });
  }
  el("resetControls").addEventListener("click",()=>{
    for (const [id,value] of Object.entries(defaults)) el(id).value=value;
    const previous={...channelSettings.get(selected)};
    saveSelectedControls();
    for(const id of controlIds)
      if(previous[id]!==channelSettings.get(selected)[id])
        captureEvent("change",selected,id,channelSettings.get(selected)[id]);
    updateLabels();
    host?.selection(selected,values());
    if(live?.channels.has(selected)) synth.change(live.channels.get(selected),values());
    if(touchSession&&touchMode===selected)synth.change(touchSession,values());
    acousticKeyboard?.update(selected,values());
      cameraInput?.update(selected,values());
    if(melodyLoops.has(selected))synth.change(melodyLoops.get(selected).session,values());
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
    if(replay)stopReplay().catch(showLiveError);
    else toggleTransport(()=>stopLive(),showLiveError);
  });
  el("performancePublish").addEventListener("click",async()=>{
    if(!finishedPerformance||capturingPerformance||replay)return;
    const project=el("performanceProject").value.trim();
    if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,79}$/.test(project)){
      el("performanceStatus").textContent="Enter a project name (1–80 letters, numbers, spaces, underscores or hyphens).";
      return;
    }
    const token=localStorage.getItem("piko-device-token");
    if(!token){
      el("performanceStatus").textContent="Pair this device on the main Piko Sound Studio page before publishing.";
      return;
    }
    if(!window.confirm("Publish this performance JSON and its title to Piko's PUBLIC GitHub library under project “"+
      project+"”? Anyone can download and replay its instrument changes."))return;
    const payload=JSON.stringify(timeline.validate(finishedPerformance));
    const blob=new Blob([payload],{type:"application/json"});
    if(blob.size>timeline.MAX_BYTES){
      el("performanceStatus").textContent="Composition exceeds the 1.5 MB publish limit.";
      return;
    }
    const button=el("performancePublish");
    button.disabled=true;
    el("performanceStatus").textContent="Saving authenticated performance to public library…";
    try{
      const params=new URLSearchParams({project,filename:finishedPerformance.title+".json"});
      const response=await fetch("https://audioeditcloud.vercel.app/api/performance/save?"+params,{
        method:"POST",headers:{Authorization:"Bearer "+token,
          "Content-Type":"application/json"},body:blob});
      const result=await response.json();
      if(!response.ok)throw Error(response.status===401?
        "Device pairing expired. Pair again on the main Piko page.":
        result.error||"Composition save failed");
      el("performanceStatus").replaceChildren(document.createTextNode("Published: "));
      const link=document.createElement("a");
      link.href=result.url;
      link.textContent=result.filename;
      link.target="_blank";
      link.rel="noopener noreferrer";
      el("performanceStatus").append(link);
    }catch(error){
      el("performanceStatus").textContent="Publish failed: "+error.message;
    }finally{updatePerformanceUI();}
  });
  async function loadPublicPerformance() {
    const encoded=new URLSearchParams(location.search).get("performance");
    if(!encoded)return;
    try{
      if(!/^projects\/[A-Za-z0-9][A-Za-z0-9 _-]{0,79}\/performances\/[A-Za-z0-9 _-]{1,110}\.json$/.test(encoded))
        throw Error("Invalid composition library path");
      const source="https://raw.githubusercontent.com/asopozala-prog/Piko_Sound_Studio/main/"+
        encoded.split("/").map(encodeURIComponent).join("/");
      const response=await fetch(source,{cache:"no-store"});
      if(!response.ok)throw Error("Composition not available in public library");
      const text=await response.text();
      if(text.length>timeline.MAX_BYTES)throw Error("Composition exceeds size limit");
      finishedPerformance=timeline.validate(JSON.parse(text));
      el("performanceTitle").value=finishedPerformance.title;
      el("performanceStatus").textContent="Public composition loaded · press Replay";
      updatePerformanceUI();
    }catch(error){el("performanceStatus").textContent="Composition load failed: "+error.message;}
  }
  el("performanceRecord").addEventListener("click",()=>{
    if(capturingPerformance)finishPerformance();
    else beginPerformance().catch(showLiveError);
  });
  el("performancePlay").addEventListener("click",()=>{
    playPerformance().catch(showLiveError);
  });
  el("performanceStop").addEventListener("click",()=>stopReplay().catch(showLiveError));
  el("performanceSave").addEventListener("click",()=>{
    if(!finishedPerformance)return;
    const data=timeline.validate(finishedPerformance);
    exportFile(new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"}),
      "mushroom-orchestra-"+Date.now()+".json");
    el("performanceStatus").textContent="Timeline JSON downloaded";
  });
  el("performanceLoad").addEventListener("change",async()=>{
    const file=el("performanceLoad").files[0];
    el("performanceLoad").value="";
    if(!file)return;
    try {
      if(file.size<2||file.size>timeline.MAX_BYTES)throw Error("JSON file exceeds limit");
      finishedPerformance=timeline.validate(JSON.parse(await file.text()));
      el("performanceTitle").value=finishedPerformance.title;
      el("performanceStatus").textContent="Loaded "+finishedPerformance.events.length+" performance events";
      updatePerformanceUI();
    }catch(error){el("performanceStatus").textContent="Import rejected: "+error.message;}
  });
  el("saveExperiment").addEventListener("click",saveExperiment);
  el("loadExperiment").addEventListener("change",()=>{
    const file=el("loadExperiment").files[0]||null;
    el("loadExperiment").value="";
    loadExperiment(file);
  });
  el("autoPerformanceCapture").addEventListener("change",()=>{
    if(el("autoPerformanceCapture").checked){
      if(live?.channels.size&&!capturingPerformance&&!replay)
        beginPerformance().catch(showLiveError);
    }else if(capturingPerformance)finishPerformance();
  });
  el("autoAudioCapture").addEventListener("change",()=>{
    if(el("autoAudioCapture").checked){
      if(live?.channels.size&&!recording&&!preparingRecording)
        startRecording().catch(error=>{
          el("recordStatus").textContent="Browser recording failed: "+error.message;
        });
    }else if(recording)stopRecording().catch(error=>{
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
    if(replay)clearInterval(replay.timer);
    disposeTouchSession();
    for(const mode of [...melodyLoops.keys()])stopMelodyLoop(mode);
    for(const session of replay?.touchSessions?.values()||[])synth.dispose(session);
    if (timer!==null) clearInterval(timer);
    if (live) {for(const session of live.channels.values()) synth.dispose(session);if(host)live.bus.disconnect();else live.ctx.close().catch(()=>{});live=null;}
    for(const entry of releasing)synth.dispose(entry.session);
    releasing.clear();
    if (wavURL) URL.revokeObjectURL(wavURL);
  });
  if(host){
    window.PikoEmbeddedLab={
      select(mode){selectPad(synth.modes.find(item=>item.id===mode));},
      stop:stopLive,
      async previewEnabled(enabled){
        if(!enabled&&!embeddedPreviewEnabled)return;
        embeddedPreviewEnabled=enabled;
        embeddedPreviewGeneration++;
        if(enabled)return;
        if(pendingPadTap){
          clearTimeout(pendingPadTap.timer);
          pendingPadTap=null;
        }
        if(live)live.bus.gain.setValueAtTime(0,live.ctx.currentTime);
        await stopLive();
      },
      performanceSurface(open){
        const root=document.documentElement;
        if(root.classList.contains("native-performance")===open)return;
        root.classList.toggle("native-performance",open);
        showTouchWindow(open);
      },
      changeEnvelope(mode,shape){
        live?.channels.get(mode)?.mix.envelope?.change(shape);
        if(touchMode===mode)touchSession?.mix.envelope?.change(shape);
        replay?.touchSessions?.get(mode)?.mix.envelope?.change(shape);
      },
      snapshot(){
        const audibleTouch=session=>session&&(session.touch.voices.size||
          session.touch.sounding.size||session.touch.retiring.size);
        const session=(audibleTouch(touchSession)?touchSession:null)
          ||[...(replay?.touchSessions?.values()||[])].find(audibleTouch)
          ||live?.channels.get(selected)||[...(live?.channels.values()||[])].at(-1)
          ||[...releasing].at(-1)?.session;
        return {selected,params:values(),session,playing:Boolean(session),count:live?.channels.size||0};
      }
    };
  }
  acousticKeyboard=window.PikoAcousticKeyboard?.install({
    selected:()=>selected,
    audio:ensureAudio,
    create:createTouchVoiceSession,
    on:synth.touchOn,
    off:synth.touchOff,
    dispose:synth.dispose,
    change:synth.change,
    refresh:syncTransport
  })||null;
  cameraInput=window.PikoCameraInput?.install({
    selected:()=>selected,
    audio:ensureAudio,
    create:createTouchVoiceSession,
    on:synth.touchOn,
    off:synth.touchOff,
    move:synth.touchMove,
    dispose:synth.dispose,
    change:synth.change,
    refresh:syncTransport
  })||null;
  const guideButton=el("acousticGuideToggle");
  familyPanels.get("acoustic").appendChild(guideButton);
  guideButton.hidden=false;
  guideButton.addEventListener("click",()=>{
    acousticKeyboard?.refreshGuide();
    if(!el("acousticGuide").open)el("acousticGuide").show();
  });
  el("acousticGuideClose").addEventListener("click",()=>el("acousticGuide").close());
  installTouchWindow();
  restoreSelectedControls();
  updateLabels();
  showMode();
  syncTransport();
  updatePerformanceUI();
  loadPublicPerformance().catch(showLiveError);
})();
