
(() => {
  "use strict";
  const names=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
  const keys="awsedftgyhuj";
  function create(canvas,host){
    const select=document.getElementById("visualSeries");
    const keyboard=document.getElementById("visualKeyboard");
    const heading=document.getElementById("fireworkHeading");
    const label=document.getElementById("fireworkSpecies");
    const voices=new Map(),contacts=new Map(),buttons=[];
    const renderers={};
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
      localStorage.setItem(storageKey,JSON.stringify({saved:next,selected:updated[0],assignments:updated,editingKey}));
      saved=next;assignments=updated;selected=assignments[editingKey];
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
      selected=assignments[editingKey];
      refresh();
      status(noteNames[editingKey]+" · "+savedSelect.selectedOptions[0].textContent);
    });

    let storageError=false;
    try{
      const data=JSON.parse(localStorage.getItem(storageKey)||"null");
      if(data&&Array.isArray(data.saved)){
        const migrated=[];
        for(const entry of data.saved){
          try{
            validatePalette(entry.palette);
            if(typeof entry.id!=="string"||entry.id==="original")continue;
            migrated.push({...entry,name:uniqueName(entry.palette,[original,...migrated])});
          }catch{}
        }
        saved=migrated;
        assignments=Array.from({length:12},(_,i)=>
           typeof data.assignments?.[i]==="string"?data.assignments[i]:data.selected||"original");
         editingKey=Number.isInteger(data.editingKey)&&data.editingKey>=0&&data.editingKey<12?data.editingKey:0;
         selected=assignments[editingKey];
      }
    }catch(error){storageError=true;}
    keySelect.value=String(editingKey);
    for(let i=0;i<12;i++)apply(assignments[i],i);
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
      const targetKey=editingKey;
      try{
        if(!navigator.clipboard?.readText)
          throw Error("Clipboard access unavailable in this browser");
        const raw=await navigator.clipboard.readText();
        if(!raw.trim())throw Error("Clipboard is empty");
        const data=JSON.parse(raw);
        validatePalette(data);
        const fingerprint=canonical(data);
        const existing=[original,...saved].find(e=>canonical(e.palette)===fingerprint);
        if(existing){
          persist(saved,existing.id);
          apply(existing.id);
          status("Active: "+existing.name);
          return;
        }
        const id=globalThis.crypto?.randomUUID?.()||
          ("palette-"+Date.now()+"-"+Math.random().toString(36).slice(2,8));
        const entry={id,name:uniqueName(data,[original,...saved]),palette:data,json:raw};
        persist([...saved,entry],id);
        apply(id);
        status("Saved: "+entry.name);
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
    function sync(){
      const species=(engines[select.value]||engines.fireworks).names;
      heading.textContent=titles[select.value];
      config.hidden=select.value!=="chromatic";
      for(let i=0;i<12;i++){
        buttons[i].querySelector("small").textContent=species[i];
        buttons[i].setAttribute("aria-pressed",String([...contacts.values()].some(v=>v.index===i)));
      }
      keyboard.hidden=select.value==="off";
    }
    function dispose(v){
      if(voices.get(v.index)===v)voices.delete(v.index);
      if(v.session)host.engine.dispose(v.session);
    }
    async function start(index,input){
      if(contacts.has(input)||select.value==="off")return;
      const contact={index};
      contacts.set(input,contact);sync();
      try{
        const state=await host.audio();
        if(contacts.get(input)!==contact)return;
        let v=voices.get(index);
        if(v&&!v.released)return;
        if(v)dispose(v);
        const session=host.engine.createTouchSession(
          state.ctx,state.mode,state.params,{envelope:state.shape}
        );
        session.mix.master.disconnect();
        session.mix.master.connect(state.bus);
        session.mix.master.gain.value*=.28;
        v={index,session,token:++serial,born:state.ctx.currentTime,
          released:false,end:Infinity};
        voices.set(index,v);
        host.engine.touchOn(session,0,60+index,index/11,.5);
      }catch(error){
        contacts.delete(input);
        sync();host.error(error);
      }
    }
    function release(input){
      const contact=contacts.get(input);
      if(!contact)return;
      contacts.delete(input);sync();
      if([...contacts.values()].some(v=>v.index===contact.index))return;
      const v=voices.get(contact.index);
      if(!v||v.released)return;
      host.engine.touchOff(v.session,0);
      v.released=true;
      v.end=v.session.ctx.currentTime+
        v.session.mix.envelope.settings.release+
        Math.max(.08,host.engine.spaceTail(v.session.params.space))+.15;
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
      if(i>=0&&select.value!=="off"){e.preventDefault();start(i,"k"+i);}
    });
    window.addEventListener("keyup",e=>{
      const i=keys.indexOf(e.key.toLowerCase());
      if(i>=0)release("k"+i);
    });
    window.addEventListener("blur",()=>{
      for(const input of [...contacts.keys()])release(input);
    });
    document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
    select.addEventListener("change",()=>{stop();sync();});
    function render(now,fallback){
      for(const v of [...voices.values()])if(now>=v.end)dispose(v);
      const notes=[...voices.values()].map(v=>({
        index:v.index,token:v.token,born:v.born,
        level:v.session.mix.envelope.valueAt(now),
        phase:v.session.mix.envelope.phaseAt()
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
    return {start,release,stop,render,
      changeEnvelope(mode,shape){
        for(const v of voices.values())
          if(v.session.mode===mode)v.session.mix.envelope.change(shape);
      },
      snapshot:()=>[...voices.values()].map(v=>({
        index:v.index,released:v.released,
        level:v.session.mix.envelope.valueAt(v.session.ctx.currentTime),
        phase:v.session.mix.envelope.phaseAt()
      }))
    };
  }
  window.PikoVisualSeries=Object.freeze({create});
})();
