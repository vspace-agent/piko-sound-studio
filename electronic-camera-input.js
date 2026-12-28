/* Independent, browser-local camera-to-musical-event input. */
(() => {
  "use strict";
  const allowed=new Set(["sub","acid","fm","pulse","glitch","bells",
    "rubber","sparks","laser","bitcrusher","mallets","drums"]);
  const clamp=n=>Math.max(0,Math.min(1,n));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  window.PikoCameraInput=Object.freeze({
    install(adapter){
      const button=document.getElementById("cameraInputToggle");
      const panel=document.getElementById("cameraInputPanel");
      const video=document.getElementById("cameraInputVideo");
      const status=document.getElementById("cameraInputStatus");
      const canvas=document.getElementById("cameraInputOverlay");
      const context=canvas.getContext("2d");
      let enabled=false,epoch=0,stream=null,detector=null,session=null;
      let audioState=null,frame=0,lastTime=-1,lastFrame=-1;
      const held=new Map();
      const report=text=>{status.textContent=text;};
      function release(){
        held.clear();
        if(session){adapter.dispose(session);session=null;}
        adapter.refresh();
      }
      function stop(){
        enabled=false;
        epoch++;
        cancelAnimationFrame(frame);
        frame=0;
        release();
        stream?.getTracks().forEach(track=>track.stop());
        stream=null;
        video.srcObject=null;
        detector?.close();
        detector=null;
        audioState=null;
        context.clearRect(0,0,canvas.width,canvas.height);
        panel.hidden=true;
        button.textContent="Camera";
        button.setAttribute("aria-pressed","false");
        report("Camera off");
      }
      function selectionChanged(){
        release();
        if(enabled)report(allowed.has(adapter.selected())
          ?"Pinch to play · "+adapter.selected()
          :"Select a golden-brown instrument");
      }
      function process(result){
        const mode=adapter.selected();
        const seen=new Set();
        context.clearRect(0,0,canvas.width,canvas.height);
        for(let i=0;i<result.landmarks.length;i++){
          const points=result.landmarks[i];
          if(points.length<21)continue;
          const label=result.handedness?.[i]?.[0]?.categoryName||String(i);
          const id="camera:"+label+(seen.has("camera:"+label)?":"+i:"");
          const palm=Math.max(.001,distance(points[0],points[9]));
          const pinch=distance(points[4],points[8])/palm;
          const x=clamp(1-points[8].x),y=clamp(points[8].y);
          const note=48+Math.round(x*36);
          const wasHeld=held.has(id);
          const down=pinch<(wasHeld ? .48 : .30);
          seen.add(id);
          context.beginPath();
          context.arc(x*canvas.width,y*canvas.height,down?9:5,0,Math.PI*2);
          context.fillStyle=down?"#ffce65":"#ffffff";
          context.fill();
          if(!allowed.has(mode))continue;
          if(down&&!wasHeld){
            if(!session)session=adapter.create(audioState,mode);
            held.set(id,note);
            adapter.on(session,id,note,x,y);
            adapter.refresh();
          }else if(!down&&wasHeld){
            held.delete(id);
            adapter.off(session,id);
          }else if(down&&wasHeld){
            adapter.move(session,id,held.get(id),x,y);
          }
        }
        for(const id of [...held.keys()]){
          if(!seen.has(id)){
            held.delete(id);
            adapter.off(session,id);
          }
        }
      }
      function tick(now){
        if(!enabled||!detector)return;
        if(document.hidden){stop();return;}
        try{
          if(video.readyState>=2&&video.currentTime!==lastTime&&now-lastFrame>=50){
            lastTime=video.currentTime;
            lastFrame=now;
            process(detector.detectForVideo(video,now));
          }
        }catch(error){stop();report("Camera error: "+error.message);panel.hidden=false;return;}
        frame=requestAnimationFrame(tick);
      }
      async function start(){
        const token=++epoch;
        enabled=true;
        panel.hidden=false;
        button.setAttribute("aria-pressed","true");
        button.textContent="Camera On";
        report("Starting local hand tracking…");
        try{
          if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera access unavailable");
          const state=await adapter.audio();
          if(token!==epoch)return;
          audioState=state;
          const incoming=await navigator.mediaDevices.getUserMedia({
            audio:false,video:{facingMode:"user",width:{ideal:640},height:{ideal:480}}
          });
          if(token!==epoch){incoming.getTracks().forEach(t=>t.stop());return;}
          stream=incoming;
          stream.getVideoTracks().forEach(track=>track.addEventListener("ended",()=>{
            if(token===epoch)stop();
          },{once:true}));
          video.srcObject=stream;
          await video.play();
          if(token!==epoch)return;
          const {FilesetResolver,HandLandmarker}=await import("./vision/vision_bundle.mjs");
          if(token!==epoch)return;
          const files=await FilesetResolver.forVisionTasks(
            new URL("./vision/wasm",document.baseURI).href);
          if(token!==epoch)return;
          const model=await HandLandmarker.createFromOptions(files,{
            baseOptions:{modelAssetPath:new URL("./vision/hand_landmarker.task",document.baseURI).href,delegate:"CPU"},
            runningMode:"VIDEO",numHands:2,
            minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,
            minTrackingConfidence:.6
          });
          if(token!==epoch){model.close();return;}
          detector=model;
          lastTime=-1;lastFrame=-1;
          selectionChanged();
          frame=requestAnimationFrame(tick);
        }catch(error){
          if(token!==epoch)return;
          stop();
          panel.hidden=false;
          report("Camera unavailable: "+error.message);
        }
      }
      button.addEventListener("click",()=>enabled?stop():start());
      document.getElementById("cameraInputClose").addEventListener("click",stop);
      window.addEventListener("pagehide",stop);
      document.addEventListener("visibilitychange",()=>{if(document.hidden&&enabled)stop();});
      return Object.freeze({
        stop,selectionChanged,
        active:()=>enabled,
        accepts:mode=>enabled&&allowed.has(mode),
        update(mode,params){if(session&&adapter.selected()===mode)adapter.change(session,params);}
      });
    }
  });
})();
