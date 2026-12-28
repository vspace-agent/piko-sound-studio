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
      let busy=false;
      const inputs=new Map(), held=new Map();
      const report=text=>{status.textContent=text;};
      function release(){
        generation++;
        held.clear();
        if(session){adapter.dispose(session);session=null;}
        mode=null;
        adapter.refresh();
      }
      function selectionChanged(){
        release();
        if(enabled)report(allowed.has(adapter.selected())
          ?"Ready · "+adapter.selected()
          :"Select a green-blue instrument");
      }
      function disconnect(){
        enabled=false;
        for(const [port,handler] of inputs)port.removeEventListener("midimessage",handler);
        inputs.clear();
        access?.removeEventListener("statechange",syncInputs);
        access=null;
        release();
        button.setAttribute("aria-pressed","false");
        button.textContent="MIDI Keyboard";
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
        report(inputs.size
          ?inputs.size+" MIDI input(s) · "+(allowed.has(adapter.selected())?adapter.selected():"select green-blue instrument")
          :"Connect a MIDI keyboard");
      }
      button.addEventListener("click",async()=>{
        if(enabled){disconnect();return;}
        if(busy)return;
        if(!navigator.requestMIDIAccess){report("Web MIDI unavailable in this browser");return;}
        busy=true;
        button.disabled=true;
        const epoch=generation;
        try{
          const audio=adapter.audio();
          const permission=navigator.requestMIDIAccess({sysex:false});
          const [,result]=await Promise.all([audio,permission]);
          if(epoch!==generation)return;
          access=result;
          enabled=true;
          access.addEventListener("statechange",syncInputs);
          button.setAttribute("aria-pressed","true");
          button.textContent="MIDI Keyboard On";
          syncInputs();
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
        stop:release, selectionChanged,
        active:()=>Boolean(session),
        accepts:modeId=>enabled&&allowed.has(modeId),
        update(modeId,params){
          if(session&&mode===modeId)adapter.change(session,params);
        }
      });
    }
  });
})();
