
(() => {
  "use strict";
  
  const keys="awsedftgyhuj";
  function create(canvas,host){
    const select=document.getElementById("visualSeries");
    const keyboard=document.getElementById("visualKeyboard");
    const heading=document.getElementById("fireworkHeading");
    const label=document.getElementById("fireworkSpecies");
    const voices=new Map(),contacts=new Map(),buttons=[];
    const renderers={};
    let instrument="organ";
    let layout=window.PikoInstrumentKeys.layout(instrument,host.engine);
    let names=layout.map(key=>key.label);
    const instrumentStorage="piko.visual.instrument-designs.v1";
    let profiles={};
    try{profiles=JSON.parse(localStorage.getItem(instrumentStorage)||"{}")||{};}
    catch(error){host.error(error);}
    let serial=0;
    const engines={fireworks:window.PikoFireworks,cosmic:window.PikoCosmic,chromatic:window.PikoChromatic};
    const titles={fireworks:"Sound Firework",cosmic:"Cosmic Space",chromatic:"Chromatic Composition",off:"Sound Design"};
    const config=document.getElementById("chromaticConfig");
    const configStatus=document.getElementById("chromaticConfigStatus");
    const savedSelect=document.getElementById("chromaticSaved");
    const pasteButton=document.getElementById("chromaticPaste");
    const storageKey="piko.chromatic.saved-palettes.v1";
    const rules=window.PikoChromaticDefaults.rules;
    let saved=[],selected="original",editingKey=0;
    let assignments=Array(12).fill("original");
    const keySelect=document.getElementById("chromaticKey");
    const designStorage="piko.visual.key-designs.v1";
    const defaultDesign={...window.SoundEnvelope.defaults,resonance:0};
    const limits={attack:[.005,5],decay:[.005,5],sustain:[0,1],release:[.005,8],resonance:[0,8]};
    function normalizeDesign(value){
      return Object.fromEntries(Object.entries(limits).map(([k,[lo,hi]])=>{
        const n=value?.[k];
        return [k,typeof n==="number"&&Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):defaultDesign[k]];
      }));
    }
    let designs=Array.from({length:12},()=>({...defaultDesign}));
    let storedDesignKey=null;
    try{
      const data=JSON.parse(localStorage.getItem(designStorage)||"null");
      if(data){
        designs=Array.from({length:12},(_,i)=>normalizeDesign(data.designs?.[i]));
        if(Number.isInteger(data.editingKey)&&data.editingKey>=0&&data.editingKey<12)storedDesignKey=data.editingKey;
      }
    }catch(error){host.error(error);}
    function saveProfile(){
      profiles[instrument]={designs:designs.map(d=>({...d})),
        assignments:[...assignments],editingKey};
      try{localStorage.setItem(instrumentStorage,JSON.stringify(profiles));}
      catch(error){host.error(error);}
    }
    function saveDesigns(){
      saveProfile();
      try{if(instrument==="organ")localStorage.setItem(designStorage,JSON.stringify({designs,editingKey}));}
      catch(error){host.error(error);}
    }
    function notifyDesign(){
      host.designChanged?.({...designs[editingKey]});
    }
    const noteNames=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
    rules.compositions.forEach((rule,i)=>{
      const option=document.createElement("option");
      option.value=String(i);
      option.textContent=noteNames[i]+" · "+rule.name;
      keySelect.append(option);
    });

    function normalizePalette(p){
      if(p?.schema==="piko.color_selection.v1"){
        if(!Array.isArray(p.selected_colors)||!p.selected_colors.length||
           p.selected_colors.length>256||
           !p.selected_colors.every(c=>c&&/^#[0-9a-f]{6}$/i.test(c.hex)))
          throw Error("Invalid legacy color selection JSON");
        return p;
      }
      if(p?.schema!=="piko.color_analysis"||p.schema_version!=="1.0.0")
        throw Error("Expected piko.color_analysis version 1.0.0");
      if(!Array.isArray(p.colors)||!p.colors.length||p.colors.length>256)
        throw Error("Invalid colors array");
      const colors=new Map();
      for(const c of p.colors){
        if(!c||typeof c.id!=="string"||!c.id||colors.has(c.id)||
           !/^#[0-9a-f]{6}$/i.test(c.hex))
          throw Error("Invalid or duplicate color identifier");
        colors.set(c.id,c);
      }
      if(!Array.isArray(p.data?.dominant_colors)||!p.data.dominant_colors.length)
        throw Error("Missing dominant color proportions");
      const weights=new Map();
      for(const d of p.data.dominant_colors){
        if(!d||!colors.has(d.color_id)||weights.has(d.color_id)||
           !Number.isFinite(d.proportion)||d.proportion<0||d.proportion>1)
          throw Error("Invalid dominant color reference or proportion");
        weights.set(d.color_id,d.proportion);
      }
      if(weights.size!==colors.size||
         ![...weights.values()].some(v=>v>0))
        throw Error("Every color requires a proportion; total must be positive");
      const membership=new Map();
      const families=p.data.families??[];
      if(!Array.isArray(families))throw Error("Invalid color families");
      for(const family of families){
        if(!family||typeof family.id!=="string"||!Array.isArray(family.members))
          throw Error("Invalid color family");
        for(const member of family.members){
          if(!member||!colors.has(member.color_id)||membership.has(member.color_id))
            throw Error("Invalid or duplicate family color reference");
          membership.set(member.color_id,{
            family:family.name||family.id,
            role:typeof member.role==="string"?member.role:""
          });
        }
      }
      const selected_colors=[];
      for(const [id,c] of colors){
        const weight=weights.get(id);
        if(weight===0)continue;
        const member=membership.get(id);
        selected_colors.push({
          ...c,
          id,
          role:member?.role||"",
          family:member?.family||"",
          approx_share:weight
        });
      }
      return {
        schema:"piko.color_selection.v1",
        source:typeof p.source?.filename==="string"?p.source.filename:"",
        source_sha256:p.source?.sha256,
        selected_colors,
        selected_gradients:[]
      };
    }

    function validatePalette(p){normalizePalette(p);}

    function paletteName(p){
      const normalized=normalizePalette(p);
      const families=new Map();
      for(const c of normalized.selected_colors){
        const id=typeof c.id==="string"?c.id:"";
        const family=(c.family||id.replace(/_(?:deep_shadow|midtone|shadow|light|highlight)(?:_\d+)?$/i,"")
                       .replace(/_\d+$/,"")).replace(/[_-]+/g," ").trim();
        if(family&&!/^color [0-9a-f]{6}$/i.test(family)){
          const weight=Number.isFinite(c.approx_share)&&c.approx_share>0?c.approx_share:1;
          families.set(family,(families.get(family)||0)+weight);
        }
      }
      const title=[...families].sort((a,b)=>b[1]-a[1]).slice(0,2)
        .map(([name])=>name.replace(/\b\w/g,c=>c.toUpperCase())).join(" & ");
      const source=typeof normalized.source==="string"?normalized.source.split(/[\\/]/).pop().replace(/\.[^.]+$/,""):"";
      const metadata=typeof p.name==="string"?p.name.trim():"";
      const colors=normalized.selected_colors.slice(0,2).map(c=>c.hex.slice(1).toUpperCase()).join("-");
      return (metadata||[title||"Palette",source||colors].filter(Boolean).join(" · "))
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g,"-").replace(/\.json$/i,"").slice(0,100)+".json";
    }

    function canonical(value){
      if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
      if(value&&typeof value==="object")
        return "{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k])).join(",")+"}";
      return JSON.stringify(value);
    }

    function paletteFingerprint(p){
      const colors=normalizePalette(p).selected_colors.map(c=>({
        hex:c.hex.toLowerCase(),
        weight:Number(c.approx_share)>0?Number(c.approx_share):1,
        family:c.family||"unclassified",
        role:c.role||""
      }));
      return canonical(colors.map(c=>canonical(c)).sort());
    }

    const original={
      id:"original",
      name:paletteName(window.PikoChromaticDefaults.palette),
      palette:window.PikoChromaticDefaults.palette
    };

    function uniqueName(p,entries){
      const name=paletteName(p),stem=name.slice(0,-5);
      const used=new Set(entries.map(e=>e.name.toLowerCase()));
      let result=name,n=2;
      while(used.has(result.toLowerCase()))result=stem+" ("+n+++").json";
      return result;
    }

    function status(text,error=false){
      configStatus.textContent=text;
      configStatus.dataset.error=String(error);
    }

    function persist(next,id,key=editingKey){
      const updated=[...assignments];updated[key]=id;
      localStorage.setItem(storageKey,JSON.stringify({saved:next,selected:(instrument==="organ"?updated:profiles.organ?.assignments||[])[0]||"original",assignments:instrument==="organ"?updated:profiles.organ?.assignments||Array(12).fill("original"),editingKey:instrument==="organ"?editingKey:profiles.organ?.editingKey||0}));
      saved=next;assignments=updated;selected=assignments[editingKey];saveProfile();
    }

    function refresh(){
      savedSelect.replaceChildren();
      for(const entry of [original,...saved]){
        const option=document.createElement("option");
        option.value=entry.id;
        option.textContent=entry.name;
        savedSelect.append(option);
      }
      savedSelect.value=selected;
    }

    function apply(id,key=editingKey){
      const entry=[original,...saved].find(p=>p.id===id)||original;
      window.PikoChromatic.configure(normalizePalette(entry.palette),rules,key);
      assignments[key]=entry.id;
      selected=assignments[editingKey];
      refresh();
      return entry;
    }

    keySelect.addEventListener("change",()=>{
      editingKey=Number(keySelect.value);
      saveDesigns();notifyDesign();
      selected=assignments[editingKey];
      refresh();
      status(names[editingKey]+" · "+savedSelect.selectedOptions[0].textContent);
    });

    let storageError=false;
    try{
      const data=JSON.parse(localStorage.getItem(storageKey)||"null");
      if(data&&Array.isArray(data.saved)){
        const migrated=[];
        const aliases=new Map();
        const fingerprints=new Map([[paletteFingerprint(original.palette),"original"]]);
        for(const entry of data.saved){
          try{
            validatePalette(entry.palette);
            if(typeof entry.id!=="string"||entry.id==="original")continue;
            const fingerprint=paletteFingerprint(entry.palette);
            if(fingerprints.has(fingerprint)){
              aliases.set(entry.id,fingerprints.get(fingerprint));
              continue;
            }
            fingerprints.set(fingerprint,entry.id);
            migrated.push({...entry,name:uniqueName(entry.palette,[original,...migrated])});
          }catch{}
        }
        saved=migrated;
        assignments=Array.from({length:12},(_,i)=>
           typeof data.assignments?.[i]==="string"?data.assignments[i]:data.selected||"original");
         assignments=assignments.map(id=>aliases.get(id)||id);
         editingKey=Number.isInteger(data.editingKey)&&data.editingKey>=0&&data.editingKey<12?data.editingKey:0;
         selected=assignments[editingKey];
      }
    }catch(error){storageError=true;}
    if(storedDesignKey!==null)editingKey=storedDesignKey;
    if(profiles.organ){
      designs=Array.from({length:12},(_,i)=>normalizeDesign(profiles.organ.designs?.[i]));
      assignments=Array.from({length:12},(_,i)=>profiles.organ.assignments?.[i]||"original");
      editingKey=Math.max(0,Math.min(11,Number(profiles.organ.editingKey)||0));
    }
    keySelect.value=String(editingKey);
    for(let i=0;i<12;i++)apply(assignments[i],i);
    if(!storageError){
      try{persist(saved,assignments[editingKey],editingKey);}
      catch{storageError=true;}
    }
    if(storageError)status("Saved JSON storage unavailable.",true);

    savedSelect.addEventListener("change",()=>{
      const previous=selected;
      try{
        persist(saved,savedSelect.value);
        const entry=apply(selected);
        status("Active: "+entry.name);
      }catch(error){
        apply(previous);
        status("Selection could not be saved.",true);
      }
    });

    pasteButton.addEventListener("click",async()=>{
      if(pasteButton.disabled)return;
      pasteButton.disabled=true;
      const targetKey=editingKey,targetInstrument=instrument;
      try{
        if(!navigator.clipboard?.readText)
          throw Error("Clipboard access unavailable in this browser");
        const raw=await navigator.clipboard.readText();
        if(targetInstrument!==instrument)throw Error("Instrument changed; paste again for the selected instrument");
        if(!raw.trim())throw Error("Clipboard is empty");
        const data=JSON.parse(raw);
        validatePalette(data);
        const fingerprint=paletteFingerprint(data);
        const existing=[original,...saved].find(e=>paletteFingerprint(e.palette)===fingerprint);
        if(existing){
          persist(saved,existing.id,targetKey);
          apply(existing.id,targetKey);
          status(names[targetKey]+" · Existing palette activated: "+existing.name);
          return;
        }
        const id=globalThis.crypto?.randomUUID?.()||
          ("palette-"+Date.now()+"-"+Math.random().toString(36).slice(2,8));
        const entry={id,name:uniqueName(data,[original,...saved]),palette:data,json:raw};
        persist([...saved,entry],id,targetKey);
        apply(id,targetKey);
        status(names[targetKey]+" · Saved and activated: "+entry.name);
      }catch(error){
        status("Not saved: "+(error.name==="NotAllowedError"?
          "Allow clipboard access and click Paste JSON again.":error.message),true);
      }finally{
        pasteButton.disabled=false;
      }
    });
    function renderer(){
      const mode=select.value;
      if(mode==="off")return null;
      return renderers[mode]||(renderers[mode]=
        engines[mode].create(canvas));
    }
    function setInstrument(mode){
      if(mode===instrument)return;
      stop();
      saveProfile();
      instrument=mode;
      layout=window.PikoInstrumentKeys.layout(mode,host.engine);
      names=layout.map(key=>key.label);
      const profile=profiles[mode];
      designs=Array.from({length:12},(_,i)=>normalizeDesign(
        profile?.designs?.[i]??(mode==="drums"?{...defaultDesign,attack:.005}:defaultDesign)
      ));
      assignments=Array.from({length:12},(_,i)=>profile?.assignments?.[i]||"original");
      editingKey=Math.max(0,Math.min(11,Number(profile?.editingKey)||0));
      keySelect.value=String(editingKey);
      for(let i=0;i<12;i++)apply(assignments[i],i);
      status("");
      sync();notifyDesign();
    }
    function sync(){
      const species=(engines[select.value]||engines.fireworks).names;
      heading.textContent=titles[select.value];
      config.hidden=select.value!=="chromatic";
      configStatus.hidden=config.hidden;
      keySelect.hidden=false;
      for(let i=0;i<12;i++){
        keySelect.options[i].textContent=names[i]+" · "+species[i];
      }
      for(let i=0;i<12;i++){
        buttons[i].querySelector("strong").textContent=names[i];
        buttons[i].querySelector("small").textContent=species[i];
        buttons[i].setAttribute("aria-pressed",String([...contacts.values()].some(v=>v.index===i)));
      }
      keyboard.hidden=false;
    }
    // A quiet modal tail is excited at each strike, independently of ADSR.
    function exciteResonance(ctx,bus,frequency,duration,amplitude){
      if(duration<=0||amplitude<=0)return null;
      const t=ctx.currentTime;
      const end=t+duration;
      
      const nodes=[];
      for(const [ratio,weight] of [[1,.7],[2,.22],[3,.08]]){
        const oscillator=ctx.createOscillator(),gain=ctx.createGain();
        oscillator.type="sine";
        oscillator.frequency.value=frequency*ratio;
        gain.gain.setValueAtTime(0,t);
        gain.gain.linearRampToValueAtTime(amplitude*weight,t+.005);
        gain.gain.exponentialRampToValueAtTime(amplitude*weight*.01,Math.max(t+.006,end-.02));
        gain.gain.linearRampToValueAtTime(0,Math.max(t+.007,end));
        oscillator.connect(gain);gain.connect(bus);
        oscillator.start(t);oscillator.stop(Math.max(t+.007,end+.01));
        nodes.push({oscillator,gain});
      }
      return {nodes,end};
    }
    function dispose(v){
      voices.delete(v.token);
      host.noteDisposed?.(v);
      if(v.session)host.engine.dispose(v.session);
      for(const {oscillator,gain} of v.resonance?.nodes||[]){
        try{oscillator.stop();}catch{}
        oscillator.disconnect();gain.disconnect();
      }
      v.splitter?.disconnect();
      for(const meter of v.stereoMeter||[])meter.analyser.disconnect();
      v.output?.disconnect();
    }
    async function start(index,input){
      if(contacts.has(input))return;
      if(!Number.isInteger(index)||index<0||index>=12)return;
      const contact={index,voice:null};
      contacts.set(input,contact);sync();
      const design={...designs[index]},key=layout[index],mode=instrument;
      try{
        const state=await host.audio();
        if(contacts.get(input)!==contact||mode!==instrument||state.mode!==mode)return;
        if(voices.size>=24){
          const oldest=[...voices.values()].find(v=>v.released);
          if(oldest)dispose(oldest);
          else{contacts.delete(input);sync();return;}
        }
        const session=host.engine.createTouchSession(
          state.ctx,state.mode,state.params,{envelope:design,externalGate:true}
        );
        session.mix.master.disconnect();
        const output=state.ctx.createGain();
        output.connect(state.bus);
        session.mix.master.connect(output);
        session.mix.master.gain.value*=.28;
        const v={index,key,session,token:++serial,born:state.ctx.currentTime,
          design,output,started:state.ctx.currentTime,
          tailEnd:null,released:false,end:Infinity,resonance:null};
        contact.voice=v;
        voices.set(v.token,v);
        host.engine.touchOn(session,0,key.pitch,key.x,key.y);
        const volume=Math.max(0,Math.min(1,Number(state.params.volume??100)/100));
        v.resonance=exciteResonance(state.ctx,output,key.frequency,design.resonance,.065*volume);
        host.noteStarted?.(v);
      }catch(error){
        if(contact.voice)dispose(contact.voice);
        contacts.delete(input);sync();host.error(error);
      }
    }
    function release(input){
      const contact=contacts.get(input);
      if(!contact)return;
      contacts.delete(input);sync();
      const v=contact.voice;
      if(!v||v.released)return;
      host.engine.touchOff(v.session,0);
      if(v.session.mix.envelope.state==="held")v.session.mix.envelope.noteOff();
      v.released=true;
      v.end=Math.max(v.resonance?.end||0,v.session.ctx.currentTime+
        v.session.mix.envelope.settings.release+
        Math.max(.08,host.engine.spaceTail(v.session.params.space))+.15);
      v.tailEnd=v.end;
      host.noteReleased?.(v);
    }
    function resonanceLevel(v,now){
      const duration=v.design.resonance;
      if(!duration||now>=v.born+duration)return 0;
      return .16*Math.exp(-Math.log(100)*Math.max(0,now-v.born)/duration);
    }
    function stop(){
      contacts.clear();
      for(const v of [...voices.values()])dispose(v);
      for(const r of Object.values(renderers))r.reset();
      sync();
    }
    for(let i=0;i<12;i++){
      const b=document.createElement("button");
      b.type="button";b.className="visual-note";
      b.innerHTML=`<strong>${names[i]}</strong><small></small><kbd>${keys[i].toUpperCase()}</kbd>`;
      b.addEventListener("pointerdown",e=>{
        if(e.button!==0)return;
        e.preventDefault();b.setPointerCapture(e.pointerId);
        start(i,"p"+e.pointerId);
      });
      for(const event of ["pointerup","pointercancel","lostpointercapture"])
        b.addEventListener(event,e=>release("p"+e.pointerId));
      b.addEventListener("keydown",e=>{
        if(![" ","Enter"].includes(e.key))return;
        e.preventDefault();if(!e.repeat)start(i,"b"+i);
      });
      b.addEventListener("keyup",e=>{
        if([" ","Enter"].includes(e.key)){e.preventDefault();release("b"+i);}
      });
      b.addEventListener("blur",()=>release("b"+i));
      keyboard.append(b);buttons.push(b);
    }
    window.addEventListener("keydown",e=>{
      if(e.key==="Escape"){stop();return;}
      if(e.ctrlKey||e.altKey||e.metaKey||e.repeat||
        e.target.closest("input,select,textarea,[contenteditable],dialog"))return;
      const i=keys.indexOf(e.key.toLowerCase());
      if(i>=0){e.preventDefault();start(i,"k"+i);}
    });
    window.addEventListener("keyup",e=>{
      const i=keys.indexOf(e.key.toLowerCase());
      if(i>=0)release("k"+i);
    });
    window.addEventListener("blur",()=>{
      for(const input of [...contacts.keys()])release(input);
    });
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
    select.addEventListener("change",()=>{stop();sync();notifyDesign();});
    function render(now,fallback){
      for(const v of [...voices.values()])if(now>=v.end)dispose(v);
      const notes=[...voices.values()].map(v=>({
        index:v.index,token:v.token,born:v.born,
        level:Math.max(v.session.mix.envelope.valueAt(now),resonanceLevel(v,now)),
        phase:resonanceLevel(v,now)>v.session.mix.envelope.valueAt(now)?"Release":v.session.mix.envelope.phaseAt()
      }));
      if(!notes.length&&fallback)notes.push(fallback);
      const r=renderer();
      if(r)r.render(notes,now);
      else{
        const c=canvas.getContext("2d");
        c.fillStyle="#000";c.fillRect(0,0,canvas.width,canvas.height);
      }
      const species=(engines[select.value]||engines.fireworks).names;
      label.textContent=select.value==="off"?"Visuals off":notes.length?
        notes.map(n=>names[n.index]+" · "+species[n.index]).join(" / "):
        "Ready · Play a note";
    }
    sync();
    return {start,release,stop,render,setInstrument,layout:()=>layout.map(key=>({...key})),
      isDesignActive:()=>true,
      design:()=>({...designs[editingKey]}),
      saveDesign(shape){
        designs[editingKey]=normalizeDesign(shape);
        saveDesigns();
      },
      snapshot:()=>[...voices.values()].map(v=>({
        index:v.index,key:{...v.key},token:v.token,released:v.released,design:{...v.design},
        resonance:resonanceLevel(v,v.session.ctx.currentTime),
        level:v.session.mix.envelope.valueAt(v.session.ctx.currentTime),
        phase:v.session.mix.envelope.phaseAt()
      }))
    };
  }
  window.PikoVisualSeries=Object.freeze({create});
})();
