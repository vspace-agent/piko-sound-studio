
(function(){
  "use strict";
  window.PikoPerformanceRecorder={
    create(canvas, audio){
      let active=null, recording=null, starting=false;
      const limit=128*1024*1024;
      function supported(){
        return typeof MediaRecorder!=="undefined" &&
          typeof canvas.captureStream==="function";
      }
      function release(session){
        try{session.bus.disconnect(session.destination);}catch(_){}
        session.stream.getTracks().forEach(track=>track.stop());
      }
      async function start(){
        if(active||starting)throw new Error("Recording already active.");
        if(!supported())throw new Error("Performance recording is unavailable in this browser.");
        starting=true;
        let destination,video,bus,session;
        try{
          const output=await audio();
          bus=output.bus;
          destination=output.ctx.createMediaStreamDestination();
          video=canvas.captureStream(30);
          const stream=new MediaStream([
            ...video.getVideoTracks(),
            ...destination.stream.getAudioTracks()
          ]);
          if(!stream.getVideoTracks().length||!stream.getAudioTracks().length)
            throw new Error("Audio or video capture unavailable.");
          const mimeType=[
            "video/webm;codecs=vp8,opus",
            "video/webm;codecs=vp9,opus",
            "video/mp4"
          ].find(type=>MediaRecorder.isTypeSupported(type));
          if(!mimeType)throw new Error("No supported audio/video recording format.");
          const recorder=new MediaRecorder(stream,{
            mimeType,videoBitsPerSecond:4000000,audioBitsPerSecond:128000
          });
          session={recorder,bus,destination,stream,chunks:[],bytes:0,
            started:performance.now(),error:null};
          session.done=new Promise((resolve,reject)=>{
            recorder.ondataavailable=event=>{
              if(event.data.size){
                session.bytes+=event.data.size;
                if(session.bytes>limit){
                  session.error=new Error("Recording exceeded the 128 MiB limit.");
                  if(recorder.state!=="inactive")recorder.stop();
                }else if(!session.error)session.chunks.push(event.data);
              }
            };
            recorder.onerror=event=>{
              session.error=event.error||new Error("Recording failed.");
              if(recorder.state!=="inactive")recorder.stop();
            };
            recorder.onstop=()=>{
              clearTimeout(session.timer);
              release(session);
              active=null;
              if(session.error){reject(session.error);return;}
              const blob=new Blob(session.chunks,{type:recorder.mimeType});
              if(!blob.size){reject(new Error("Empty recording."));return;}
              recording=Object.freeze({
                blob,durationMs:performance.now()-session.started,
                width:canvas.width,height:canvas.height
              });
              resolve(recording);
            };
          });
          session.done.catch(()=>{});
          bus.connect(destination);
          recorder.start(1000);
          recording=null;
          active=session;
          session.timer=setTimeout(()=>{
            if(recorder.state!=="inactive")recorder.stop();
          },180000);
          return session.done;
        }catch(error){
          if(session)release(session);
          else{
            if(bus&&destination)try{bus.disconnect(destination);}catch(_){}
            destination?.stream.getTracks().forEach(track=>track.stop());
            video?.getTracks().forEach(track=>track.stop());
          }
          throw error;
        }finally{starting=false;}
      }
      function stop(){
        if(!active)return Promise.resolve(recording);
        const session=active;
        if(session.recorder.state!=="inactive")session.recorder.stop();
        return session.done;
      }
      return Object.freeze({
        supported,start,stop,
        current:()=>recording,
        state:()=>starting?"starting":active?"recording":recording?"ready":"idle",
        discard(){
          if(active||starting)throw new Error("Stop recording first.");
          recording=null;
        }
      });
    }
  };
})();
