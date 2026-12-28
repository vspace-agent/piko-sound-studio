/* Independent live acoustic keyboard input. No legacy MIDI dependency. */
(() => {
  "use strict";
  window.PikoAcousticKeyboard = Object.freeze({
    install(adapter) {
      const button=document.getElementById("acousticKeyboardToggle");
      const status=document.getElementById("acousticKeyboardStatus");
      const allowed=new Set(["organ","harp","balalaika","bamboo","piano","guitar",
        "violin","cello","guzheng","erhu","bowl","kalimba"]);
      let access=null, enabled=false, session=null, mode=null, generation=0;
      let busy=false, octave=4, activation=0;
      const computerPort={id:"piko-computer-keyboard"};
      const computerHeld=new Map();
      const keyMap=new Map([
        ["KeyA",0],["KeyW",1],["KeyS",2],["KeyE",3],
        ["KeyD",4],["KeyF",5],["KeyT",6],["KeyG",7],
        ["KeyY",8],["KeyH",9],["KeyU",10],["KeyJ",11],
        ["KeyK",12],["KeyO",13],["KeyL",14],["KeyP",15]
      ]);
      let layout=null;
      const label=code=>(layout?.get(code)||code.replace("Key","")).toUpperCase();
      const noteNames=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
      function refreshGuide(){
        const grid=document.getElementById("acousticGuideKeys");
        const title=document.getElementById("acousticGuideTitle");
        const octaveHint=document.getElementById("acousticGuideOctave");
        if(!grid||!title||!octaveHint)return;
        const selected=adapter.selected();
        const tile=document.querySelector('[data-mode="'+selected+'"]');
        title.textContent=(allowed.has(selected)?(tile?.getAttribute("aria-label")||selected):"Acoustic instruments")+" · C"+octave;
        grid.replaceChildren();
        for(const [code,offset] of keyMap){
          const note=12*(octave+1)+offset;
          const cell=document.createElement("span");
          cell.className="acoustic-guide-key"+(noteNames[note%12].includes("♯")?" sharp":"");
          const key=document.createElement("kbd");
          key.textContent=label(code);
          const pitch=document.createElement("span");
          pitch.textContent=noteNames[note%12]+(Math.floor(note/12)-1);
          cell.append(key,pitch);
          grid.append(cell);
        }
        octaveHint.textContent=label("KeyZ")+" / "+label("KeyX")+" · octave down / up";
        button.title=[...keyMap.keys()].map(label).join(" ")+" · "+octaveHint.textContent;
      }
      if(navigator.keyboard?.getLayoutMap){
        navigator.keyboard.getLayoutMap().then(result=>{
          layout=result;refreshGuide();
        }).catch(()=>{});
      }
      const keyboardHint="Physical piano keys · open Key Guide for notes";
      button.title=keyboardHint;
      function reportReady(){
        refreshGuide();
        report("C"+octave+" · "+inputs.size+" MIDI · "+
          (allowed.has(adapter.selected())?adapter.selected():"select instrument"));
      }
      function editable(event){
        return event.composedPath().some(node=>node instanceof HTMLElement&&
          (node.isContentEditable||node.matches("input,textarea,select,[role=textbox]")));
      }
      function computerDown(event){
        if(!enabled||!allowed.has(adapter.selected())||event.defaultPrevented||
           event.metaKey||event.ctrlKey||event.altKey||event.isComposing||editable(event))return;
        if(event.code==="KeyZ"||event.code==="KeyX"){
          event.preventDefault();
          if(!event.repeat){
            octave=Math.max(1,Math.min(7,octave+(event.code==="KeyX"?1:-1)));
            reportReady();
          }
          return;
        }
        if(!keyMap.has(event.code))return;
        event.preventDefault();
        if(event.repeat||computerHeld.has(event.code))return;
        const note=12*(octave+1)+keyMap.get(event.code);
        computerHeld.set(event.code,note);
        receive(computerPort,{data:[144,note,100]});
      }
      function computerUp(event){
        if(!computerHeld.has(event.code))return;
        const note=computerHeld.get(event.code);
        computerHeld.delete(event.code);
        event.preventDefault();
        receive(computerPort,{data:[128,note,0]});
      }
      window.addEventListener("keydown",computerDown);
      window.addEventListener("keyup",computerUp);
      const inputs=new Map(), held=new Map();
      const report=text=>{status.textContent=text;};
      function release(){
        generation++;
        held.clear();
        computerHeld.clear();
        if(session){adapter.dispose(session);session=null;}
        mode=null;
        adapter.refresh();
      }
      function selectionChanged(){
        refreshGuide();
        release();
        if(enabled)reportReady();
      }
      function disconnect(){
        enabled=false;
        activation++;
        for(const [port,handler] of inputs)port.removeEventListener("midimessage",handler);
        inputs.clear();
        access?.removeEventListener("statechange",syncInputs);
        access=null;
        release();
        button.setAttribute("aria-pressed","false");
        button.textContent="Keyboard";
        report("Keyboard off");
      }
      async function receive(port,event){
        if(!enabled)return;
        const [statusByte,note,velocity]=event.data;
        const type=statusByte&240, channel=statusByte&15;
        const key=JSON.stringify([port.id,channel,note]);
        if(type===176&&(note===120||note===123)){release();return;}
        if(type===128||(type===144&&velocity===0)){
          held.delete(key);
          if(session)adapter.off(session,key);
          return;
        }
        if(type!==144||!velocity||!allowed.has(adapter.selected()))return;
        const selected=adapter.selected();
        if(mode&&mode!==selected)release();
        const epoch=generation, token={};
        held.set(key,token);
        try{
          const state=await adapter.audio();
          if(!enabled||epoch!==generation||held.get(key)!==token||
             selected!==adapter.selected())return;
          if(!session){session=adapter.create(state,selected);mode=selected;}
          adapter.on(session,key,note,0.5,1-velocity/127);
          adapter.refresh();
        }catch(error){
          release();
          report("Keyboard error: "+error.message);
        }
      }
      function syncInputs(){
        if(!access||!enabled)return;
        for(const [port,handler] of inputs){
          if(port.state==="disconnected"){
            port.removeEventListener("midimessage",handler);
            inputs.delete(port);
            release();
          }
        }
        for(const port of access.inputs.values()){
          if(port.state==="disconnected"||inputs.has(port))continue;
          const handler=event=>receive(port,event);
          inputs.set(port,handler);
          port.addEventListener("midimessage",handler);
        }
        reportReady();
      }
      button.addEventListener("click",async()=>{
        if(enabled){disconnect();return;}
        if(busy)return;
        busy=true;
        button.disabled=true;
        const epoch=++activation;
        try{
          await adapter.audio();
          if(epoch!==activation)return;
          enabled=true;
          button.setAttribute("aria-pressed","true");
          button.textContent="Keyboard On";
          reportReady();
          // Hardware MIDI permission is optional and never blocks typing keys.
          if(navigator.requestMIDIAccess){
            navigator.requestMIDIAccess({sysex:false}).then(result=>{
              if(!enabled||epoch!==activation)return;
              access=result;
              access.addEventListener("statechange",syncInputs);
              syncInputs();
            }).catch(()=>{if(enabled&&epoch===activation)reportReady();});
          }
        }catch(error){
          disconnect();
          report("MIDI unavailable: "+error.message);
        }finally{
          busy=false;
          button.disabled=false;
        }
      });
      window.addEventListener("blur",release);
      window.addEventListener("pagehide",disconnect);
      document.addEventListener("visibilitychange",()=>{
        if(document.hidden)release();
      });
      return Object.freeze({
        stop:release, selectionChanged, refreshGuide,
        active:()=>Boolean(session),
        accepts:modeId=>enabled&&allowed.has(modeId),
        update(modeId,params){
          if(session&&mode===modeId)adapter.change(session,params);
        }
      });
    }
  });
})();
