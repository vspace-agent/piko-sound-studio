/* Piko Performance V1: validated, chronological control events, not audio samples. */
(() => {
  "use strict";
  const LEGACY_MODES = new Set(["sub","acid","fm","pad","pulse","glitch","bells","ocean",
    "wind","magnetic","circuit","cloud","gravity","resonance","organ","harp","balalaika","bamboo"]);
  const MODES = new Set(window.ElectronicSoundEngine?.modes.map(mode=>mode.id)||[]);
  if(MODES.size!==36)throw Error("V3.3 sound engine must load before performance recorder");
  const LIMITS = Object.freeze({
    pitch:[55,440],character:[0,100],motion:[0,100],space:[0,100],
    tempo:[60,180],volume:[0,100],speed:[50,200]
  });
  const MAX_SECONDS=1200,MAX_EVENTS=30000,MAX_BYTES=1500000;
  function settings(value) {
    if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid instrument settings");
    const result={};
    for(const [key,[min,max]] of Object.entries(LIMITS)) {
      const input=key==="speed"&&value[key]===undefined?100:value[key];
      if(!Number.isFinite(input)||input<min||input>max)
        throw Error("Invalid "+key+" value");
      result[key]=input;
    }
    return result;
  }
  function validate(input) {
    if(!input||typeof input!=="object"||Array.isArray(input)||
       input.format!=="piko-performance"||input.version!==1)
      throw Error("Unsupported performance JSON");
    if(typeof input.title!=="string"||input.title.length>100||
       !Number.isFinite(input.duration)||input.duration<0||input.duration>MAX_SECONDS)
      throw Error("Invalid performance title or duration");
    const channels=input.channels;
    if(!channels||typeof channels!=="object"||Array.isArray(channels)||
       ![MODES.size,LEGACY_MODES.size].includes(Object.keys(channels).length)||
        Object.keys(channels).some(key=>!MODES.has(key))||
        (Object.keys(channels).length===LEGACY_MODES.size &&
         Object.keys(channels).some(key=>!LEGACY_MODES.has(key))))
      throw Error("Invalid performance channels");
    const normalized={};
    for(const [mode,params] of Object.entries(channels))normalized[mode]=settings(params);
    if(!Array.isArray(input.initialPlaying)||input.initialPlaying.length>MODES.size||
       new Set(input.initialPlaying).size!==input.initialPlaying.length||
       input.initialPlaying.some(mode=>!MODES.has(mode)))
      throw Error("Invalid initial playing channels");
    if(!Array.isArray(input.events)||input.events.length>MAX_EVENTS)
      throw Error("Performance event limit exceeded");
    let previous=-1;
    const events=input.events.map(event=>{
      if(!event||typeof event!=="object"||!Number.isFinite(event.time)||
         event.time<0||event.time>input.duration+0.001||event.time<previous||
         !MODES.has(event.instrument)||!["start","stop","change","note-on","note-move","note-off"].includes(event.type))
        throw Error("Invalid performance event order or instrument");
      previous=event.time;
      if(event.type.startsWith("note-")) {
        if(!Number.isInteger(event.voice)||event.voice<0||event.voice>9)
          throw Error("Invalid touch voice identifier");
        if(event.type==="note-off")return {time:event.time,type:event.type,
          instrument:event.instrument,voice:event.voice};
        if(!Number.isFinite(event.pitch)||event.pitch<0||event.pitch>127||
           !Number.isFinite(event.x)||event.x<0||event.x>1||
           !Number.isFinite(event.y)||event.y<0||event.y>1)
          throw Error("Invalid touch note");
        return {time:event.time,type:event.type,instrument:event.instrument,
          voice:event.voice,pitch:event.pitch,x:event.x,y:event.y};
      }
      if(event.type==="change") {
        const [min,max]=LIMITS[event.parameter]||[];
        if(!Number.isFinite(event.value)||event.value<min||event.value>max)
          throw Error("Invalid performance control event");
        return {time:event.time,type:"change",instrument:event.instrument,
          parameter:event.parameter,value:event.value};
      }
      return {time:event.time,type:event.type,instrument:event.instrument};
    });
    let melody=null;
    if(input.melody!==null&&input.melody!==undefined) {
      const m=input.melody;
      if(!m||typeof m!=="object"||typeof m.useMidi!=="boolean"||
         !Number.isInteger(m.selectedPart)||m.selectedPart<0||m.selectedPart>127||
         !Array.isArray(m.parts)||m.parts.length<1||m.parts.length>32)
        throw Error("Invalid embedded performance melody");
      let count=0;
      const parts=m.parts.map(part=>{
        if(!part||!Number.isInteger(part.index)||part.index<0||part.index>127||
           !Array.isArray(part.notes)||part.notes.length<1||
           typeof part.name!=="string"||part.name.length>70)
          throw Error("Invalid melody part");
        count+=part.notes.length;
        if(count>5000)throw Error("MIDI note limit exceeded");
        const notes=part.notes.map(note=>{
          if(!Number.isFinite(note.start)||!Number.isFinite(note.end)||
             note.start<0||note.end<=note.start||note.end>180||
             !Number.isInteger(note.pitch)||note.pitch<0||note.pitch>127||
             !Number.isInteger(note.velocity)||note.velocity<1||note.velocity>127)
            throw Error("Invalid melody note");
          return {start:note.start,end:note.end,pitch:note.pitch,velocity:note.velocity};
        });
        return {index:part.index,name:part.name,notes};
      });
      if(!parts.some(part=>part.index===m.selectedPart))
        throw Error("Selected melody part missing");
      melody={useMidi:m.useMidi,selectedPart:m.selectedPart,parts};
    }
    return {format:"piko-performance",version:1,title:input.title,
      duration:input.duration,channels:normalized,
      initialPlaying:[...input.initialPlaying],events,melody};
  }
  function create(title,channels,initialPlaying,melody=null) {
    return validate({format:"piko-performance",version:1,title,duration:0,
      channels,initialPlaying,events:[],melody});
  }
  function event(performance,time,type,instrument,parameter,value) {
    if(!performance||performance.events.length>=MAX_EVENTS)throw Error("Performance event limit reached");
    const item={time:Math.min(MAX_SECONDS,Math.max(0,time)),type,instrument};
    if(type.startsWith("note-")){
      item.voice=parameter;
      if(type!=="note-off"){
        item.pitch=value.pitch;item.x=value.x;item.y=value.y;
      }
    }
    if(type==="change"){item.parameter=parameter;item.value=value;}
    performance.events.push(item);
    performance.duration=item.time;
    return item;
  }
  window.PikoPerformance=Object.freeze({validate,create,event,MAX_SECONDS,MAX_EVENTS,MAX_BYTES});
})();
