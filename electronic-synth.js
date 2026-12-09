/* Mushroom House Electronic Sound Lab.
 * One Web Audio synthesis engine for live playing and OfflineAudioContext WAV rendering.
 * No external packages, plug-ins, audio uploads, or server-side DSP.
 */
(() => {
  "use strict";
  const MODES = [
    {id:"sub", title:"01 · Deep Sub", description:"Rounded, physical low-frequency pressure", color:"#a8edcf"},
    {id:"acid", title:"02 · Acid Circuit", description:"Resonant, squelching analog-style sequences", color:"#e4e575"},
    {id:"fm", title:"03 · Metallic FM", description:"Sharp, inharmonic electrical tones", color:"#a9bdfa"},
    {id:"pad", title:"04 · Nebula Pad", description:"Slow, drifting harmonic clouds", color:"#d0a6fb"},
    {id:"pulse", title:"05 · Clockwork Pulse", description:"Precise, mechanical rhythmic impulses", color:"#ffc49e"},
    {id:"glitch", title:"06 · Digital Glitch", description:"Broken data bursts and noisy fragments", color:"#ef9bb0"},
    {id:"bells", title:"07 · Glass Bells", description:"Fragile, shimmering inharmonic resonances", color:"#97e2f1"}
  ];
  MODES.push(
    {id:"ocean",title:"08 · Harmonic Ocean",description:"Additive synthesis — slowly changing layers of harmonic sine waves.",color:"#83d9d2"},
    {id:"wind",title:"09 · Solar Wind",description:"Subtractive noise synthesis — flowing noise shaped by moving filters.",color:"#efce8d"},
    {id:"magnetic",title:"10 · Magnetic Field",description:"Frequency modulation (FM) — sustained tones with evolving spectral sidebands.",color:"#a9a7f5"},
    {id:"circuit",title:"11 · Living Circuit",description:"Cross-modulation — interacting oscillators create organic pitch movement.",color:"#a6e8a1"},
    {id:"cloud",title:"12 · Spectral Cloud",description:"Granular synthesis — overlapping windowed sound particles form a continuous cloud.",color:"#e1b5ed"},
    {id:"gravity",title:"13 · Gravity Wave",description:"Beating and interference — nearby frequencies produce slow amplitude waves.",color:"#91bff0"},
    {id:"resonance",title:"14 · Endless Resonance",description:"Resonator synthesis — filtered noise excites a bank of ringing frequencies.",color:"#f2ad91"}
  );
  MODES.push(
    {id:"organ",title:"15 · Cathedral Organ",description:"Additive pipe synthesis — sustained fundamentals and harmonic pipe registers.",color:"#e5c994"},
    {id:"harp",title:"16 · Crystal Harp",description:"Karplus–Strong synthesis — vibrating plucked strings with soft, lingering resonance.",color:"#bce4ef"},
    {id:"balalaika",title:"17 · Wooden Balalaika",description:"Karplus–Strong synthesis — bright plucked strings with a woody resonant body.",color:"#e5ac7c"},
    {id:"bamboo",title:"18 · Bamboo Flute",description:"Harmonic and filtered breath-noise synthesis — airy tones with gentle vibrato.",color:"#b5dca0"}
  );
  const acousticIds=new Set(["organ","harp","balalaika","bamboo"]);
  const continuousIds=new Set(["ocean","wind","magnetic","circuit","cloud","gravity","resonance"]);
  const isContinuous=mode=>continuousIds.has(mode);
  for(const mode of MODES) mode.family=isContinuous(mode.id)?"continuous":acousticIds.has(mode.id)?"acoustic":"event";
  const clamp = (x, a, b) => Math.min(b, Math.max(a, Number(x) || 0));
  const controls = x => ({
    pitch:clamp(x.pitch,55,440),
    character:clamp(x.character,0,100),
    motion:clamp(x.motion,0,100),
    space:clamp(x.space,0,100),
    tempo:clamp(x.tempo,60,180),
    volume:clamp(x.volume??100,0,100)
  });
  const noiseCache = new WeakMap();
  function noise(ctx) {
    if (noiseCache.has(ctx)) return noiseCache.get(ctx);
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 2463534242;
    for (let i=0;i<d.length;i++) {
      s ^= s<<13; s ^= s>>>17; s ^= s<<5;
      d[i] = ((s>>>0)/2147483648-1)*0.66;
    }
    noiseCache.set(ctx,b);
    return b;
  }
  function oscillator(ctx, destination, wave, hz, at, until, gain=1) {
    const o=ctx.createOscillator(), g=ctx.createGain();
    o.type=wave;
    o.frequency.setValueAtTime(Math.max(1,hz),at);
    g.gain.setValueAtTime(gain,at);
    o.connect(g);g.connect(destination);
    o.start(at);o.stop(until);
    return {o,g};
  }
  function envelope(ctx,destination,at,attack,decay,peak) {
    const g=ctx.createGain();
    g.gain.setValueAtTime(0.00001,at);
    g.gain.linearRampToValueAtTime(peak,at+attack);
    g.gain.exponentialRampToValueAtTime(0.00001,at+attack+decay);
    g.connect(destination);
    return g;
  }
  // Per-instrument spatial profiles and preliminary gain calibration.
  // Volume is independent of timbre and available to future polyphonic sessions.
  const profiles={
    sub:[0.9,0.28,1.05],acid:[1.5,0.42,1.25],
    fm:[2.2,0.55,0.95],pad:[4.0,0.75,0.8],
    pulse:[0.8,0.35,1.2],glitch:[1.3,0.45,1.5],
    bells:[4.2,0.75,0.7],ocean:[4.5,0.8,1.0],
    wind:[3.5,0.7,1.6],magnetic:[3.2,0.65,0.9],
    circuit:[2.0,0.5,0.95],cloud:[4.8,0.8,1.3],
    gravity:[3.8,0.7,1.0],resonance:[3.8,0.7,6.0],
    organ:[5.5,0.9,0.8],harp:[3.6,0.7,1.0],
    balalaika:[1.5,0.5,1.05],bamboo:[3.2,0.65,0.75]
  };
  const roomCache=new WeakMap();
  function roomImpulse(ctx,duration){
    let cache=roomCache.get(ctx);
    if(!cache){cache=new Map();roomCache.set(ctx,cache);}
    if(cache.has(duration))return cache.get(duration);
    const length=Math.ceil(duration*ctx.sampleRate);
    const impulse=ctx.createBuffer(2,length,ctx.sampleRate);
    for(let channel=0;channel<2;channel++){
      const data=impulse.getChannelData(channel);
      let seed=1234567+channel*76543,previous=0;
      for(let i=0;i<length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const t=i/ctx.sampleRate;
        const noise=seed/4294967296*2-1;
        previous=0.65*previous+0.35*noise;
        const fade=Math.min(1,t/0.025);
        data[i]=previous*fade*Math.exp(-6.9*t/duration);
      }
      [0.031,0.047,0.071,0.113].forEach((time,i)=>{
        const n=Math.floor((time+channel*0.006)*ctx.sampleRate);
        if(n<length)data[n]+=0.5/(i+1);
      });
    }
    cache.set(duration,impulse);
    return impulse;
  }
  function makeMix(ctx,params,mode,options={}) {
    const input=ctx.createGain();
    const filter=ctx.createBiquadFilter();
    filter.type="lowpass";filter.Q.value=0.45;
    const [duration,depth,calibration]=profiles[mode];
    // Android Chrome: isolate the high-cost per-voice convolution DSP.
    // The dry channel remains fully functional; wet reverb is bypassed.
    const tabletAudio=/Android/i.test(navigator.userAgent);
    const room=tabletAudio?ctx.createGain():ctx.createConvolver();
    if(!tabletAudio)room.buffer=roomImpulse(ctx,duration);
    const roomTone=ctx.createBiquadFilter();
    roomTone.type="lowpass";roomTone.Q.value=0.5;
    const dry=ctx.createGain(),wet=ctx.createGain(),master=ctx.createGain();
    const envelope=options.envelope
      ? window.SoundEnvelope.create(ctx,options.envelope)
      : null;
    if(envelope){
      input.connect(envelope.node);
      envelope.node.connect(filter);
    }else{
      input.connect(filter);
    }
    filter.connect(dry);dry.connect(master);
    filter.connect(room);room.connect(roomTone);
    roomTone.connect(wet);wet.connect(master);
    master.connect(ctx.destination);
    const mix={ctx,input,filter,room,roomTone,dry,wet,master,envelope,roomDuration:duration,
      depth,calibration,params:controls(params)};
    updateMix(mix,mix.params,true);
    return mix;
  }
  function updateMix(mix,params,initial=false) {
    const p=controls(params),t=mix.ctx.currentTime;
    mix.params=p;
    const set=(param,value)=>{
      if(initial)param.setValueAtTime(value,t);
      else param.setTargetAtTime(value,t,0.035);
    };
    const space=p.space/100;
    set(mix.filter.frequency,Math.min(17000,1600+p.character*100));
    set(mix.dry.gain,1-0.35*space);
    set(mix.wet.gain,/Android/i.test(navigator.userAgent)?0:space*mix.depth*1.15);
    set(mix.roomTone.frequency,8000-5500*space);
    set(mix.master.gain,0.65*mix.calibration*p.volume/100);
  }
  function spacing(mode,p) {
    const beat=60/p.tempo;
    return mode==="organ" ? 2*beat :
           mode==="harp" ? beat*0.75 :
           mode==="balalaika" ? beat*0.5 :
           mode==="bamboo" ? 1.5*beat :
           mode==="pad" ? 2.35*beat :
           mode==="sub" ? beat :
           mode==="bells" ? beat*0.75 :
           mode==="glitch" ? beat*0.25 :
           mode==="pulse" ? beat*0.25 : beat*0.5;
  }
  // Acoustic approximations generated locally, without recorded instrument samples.
  function sustainedEnvelope(ctx,out,at,held,attack,release,peak) {
    const g=ctx.createGain(),a=Math.min(attack,held*0.45);
    g.gain.setValueAtTime(0.00001,at);
    g.gain.linearRampToValueAtTime(peak,at+a);
    g.gain.setValueAtTime(peak,at+held);
    g.gain.exponentialRampToValueAtTime(0.00001,at+held+release);
    g.connect(out);
    return g;
  }

  function pluckedString(ctx,out,hz,at,duration,character,bright,seed,level) {
    // Fractional-delay Karplus–Strong approximation with a lossy averaging loop.
    const sr=ctx.sampleRate;
    const frequency=Math.max(16,Math.min(hz,sr/8));
    const period=sr/frequency-0.5;
    const size=Math.ceil(period)+3;
    const ring=new Float32Array(size);
    let random=(seed+1)>>>0;
    for(let i=0;i<size;i++){
      random=(Math.imul(random,1664525)+1013904223)>>>0;
      ring[i]=(random/4294967296*2-1);
      if(!bright && i>0) ring[i]=0.55*ring[i-1]+0.45*ring[i];
    }
    const length=Math.max(1,Math.ceil(duration*sr));
    const buffer=ctx.createBuffer(1,length,sr),data=buffer.getChannelData(0);
    const damping=Math.pow(0.001,1/(frequency*duration));
    const loss=Math.min(0.99999,damping);
    let write=0,previous=0;
    for(let i=0;i<length;i++){
      const read=(write-period+size)%size;
      const j=Math.floor(read),fraction=read-j;
      const sample=ring[j]*(1-fraction)+ring[(j+1)%size]*fraction;
      const averaged=(sample+previous)*0.5;
      ring[write]=averaged*loss;
      previous=sample;
      write=(write+1)%size;
      const attack=Math.min(1,i/(sr*0.002));
      const release=Math.min(1,(length-i)/(sr*0.06));
      data[i]=sample*attack*release;
    }
    const source=ctx.createBufferSource(),body=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=buffer;
    body.type="lowpass";
    body.frequency.value=Math.min(sr*0.45,hz*(bright?8+character*14:4+character*9));
    body.Q.value=bright?1.1:0.65;
    gain.gain.value=level;
    source.connect(body);body.connect(gain);gain.connect(out);
    source.start(at);
    source.stop(at+duration);
  }

  function trigger(ctx,bus,mode,raw,at,index,midiNote=null) {
    const p=controls(raw), character=p.character/100, motion=p.motion/100;
    const base=p.pitch, beat=60/p.tempo;
    const sequence=[1,1.12246,1.33484,1.49831,1.78180,1.33484,1.12246,0.8909];
    const note=midiNote ? 440*Math.pow(2,(midiNote.pitch-69)/12) :
      base*sequence[index%sequence.length];
    const held=midiNote ? Math.max(0.025,midiNote.end-midiNote.start) : null;
    const out=bus.input;
    if(mode==="organ") {
      const length=held===null?beat*1.85:held;
      const release=0.12+motion*0.35;
      const e=sustainedEnvelope(ctx,out,at,length,0.045,release,0.19);
      const registers=[[0.5,0.24],[1,0.72],[2,0.32],[3,0.16],[4,0.09],[5,0.05],[8,0.035]];
      const tremolo=ctx.createOscillator(),tremoloDepth=ctx.createGain();
      const expression=ctx.createGain();
      expression.gain.value=1-motion*0.3;
      tremolo.frequency.value=3.5+motion*4;
      tremoloDepth.gain.value=motion*0.3;
      tremolo.connect(tremoloDepth);tremoloDepth.connect(expression.gain);
      e.disconnect();e.connect(expression);expression.connect(out);
      tremolo.start(at);tremolo.stop(at+length+release+0.02);
      registers.forEach(([ratio,level],i)=>{
        if(note*ratio>=ctx.sampleRate*0.45) return;
        oscillator(ctx,e,"sine",note*ratio,at,at+length+release+0.02,
          level*(i<2?1:0.3+character*1.2));
      });
    } else if(mode==="harp") {
      const duration=held===null?2.5+motion*1.3:Math.min(4,held+0.8+motion*1.2);
      pluckedString(ctx,out,note,at,duration,character,false,index*31+17,0.48);
    } else if(mode==="balalaika") {
      const duration=held===null?0.65+motion*0.65:Math.min(2,held+0.25+motion*0.5);
      pluckedString(ctx,out,note,at,duration,character,true,index*31+41,0.39);
      pluckedString(ctx,out,note*Math.pow(2,4/1200),at+0.006,
        duration*0.85,character,true,index*31+53,0.13);
    } else if(mode==="bamboo") {
      const length=held===null?beat*1.35:held;
      const release=0.12;
      const end=at+length+release+0.02;
      const e=sustainedEnvelope(ctx,out,at,length,0.065+motion*0.04,release,0.22);
      const vibrato=ctx.createOscillator(),depth=ctx.createGain();
      vibrato.type="sine";vibrato.frequency.value=4.2+motion*1.7;
      depth.gain.value=motion*65;
      vibrato.connect(depth);
      [[1,0.8],[2,0.04+character*0.38],[3,0.035+character*0.09],[4,0.025*character]].forEach(([ratio,level])=>{
        if(note*ratio>=ctx.sampleRate*0.45) return;
        const voice=oscillator(ctx,e,"sine",note*ratio,at,end,level);
        depth.connect(voice.o.detune);
      });
      vibrato.start(at);vibrato.stop(end);
      const breath=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
      breath.buffer=noise(ctx);breath.loop=true;
      f.type="bandpass";f.frequency.value=Math.min(6500,note*2.7+900);f.Q.value=0.85;
      g.gain.value=0.08+character*0.14;
      breath.connect(f);f.connect(g);g.connect(e);
      breath.start(at);breath.stop(end);
    } else if (mode==="sub") {
      const length=held===null ? Math.min(1.25,beat*0.88) : Math.max(0.14,held);
      const e=envelope(ctx,out,at,0.012,Math.max(0.14,length-0.012),0.47);
      const fundamental=oscillator(ctx,e,"sine",note/2,at,at+length+0.035,0.85);
      const bend=ctx.createOscillator(),bendDepth=ctx.createGain();
      bend.frequency.value=2+motion*8;
      bendDepth.gain.value=motion*180;
      const pulse=ctx.createOscillator(),pulseDepth=ctx.createGain();
      const expression=ctx.createGain();
      expression.gain.value=1-motion*0.35;
      pulse.frequency.value=3+motion*9;
      pulseDepth.gain.value=motion*0.35;
      pulse.connect(pulseDepth);pulseDepth.connect(expression.gain);
      e.disconnect();e.connect(expression);expression.connect(out);
      pulse.start(at);pulse.stop(at+length+0.035);
      bend.connect(bendDepth);bendDepth.connect(fundamental.o.detune);
      bend.start(at);bend.stop(at+length+0.035);
      oscillator(ctx,e,"triangle",note,at,at+length+0.035,0.04+character*0.55);
      oscillator(ctx,e,"sine",note*1.5,at,at+length+0.035,character*0.23);
      oscillator(ctx,e,"sine",note*2,at,at+length+0.035,character*0.16);
    } else if (mode==="acid") {
      const length=held===null ? Math.max(0.16,beat*0.42) : Math.max(0.10,held), f=ctx.createBiquadFilter();
      f.type="lowpass";f.Q.value=8+character*13;
      f.frequency.setValueAtTime(320+character*150,at);
      f.frequency.exponentialRampToValueAtTime(1800+motion*5400,at+0.045);
      f.frequency.exponentialRampToValueAtTime(280+character*160,at+length);
      const e=envelope(ctx,out,at,0.008,length,0.29);
      f.connect(e);
      oscillator(ctx,f,"sawtooth",note/2,at,at+length+0.04,1);
    } else if (mode==="fm") {
      const length=held===null ? 0.14+beat*0.28 : Math.max(0.07,held);
      const e=envelope(ctx,out,at,0.003,length,0.33);
      const carrier=oscillator(ctx,e,"sine",note*2,at,at+length+0.035,1);
      const mod=ctx.createOscillator(), depth=ctx.createGain();
      mod.type="sine";mod.frequency.setValueAtTime(note*(2.71+motion*1.35),at);
      depth.gain.setValueAtTime(note*(0.6+character*6),at);
      depth.gain.exponentialRampToValueAtTime(Math.max(0.1,note*0.08),at+length);
      mod.connect(depth);depth.connect(carrier.o.frequency);
      mod.start(at);mod.stop(at+length+0.035);
    } else if (mode==="pad") {
      const length=held===null ? Math.max(2.5,beat*3.1) : Math.max(0.10,held);
      const e=ctx.createGain();
      e.gain.setValueAtTime(0.00001,at);
      e.gain.linearRampToValueAtTime(0.22,at+Math.min(0.8,length*0.26));
      e.gain.setValueAtTime(0.22,at+length*0.64);
      e.gain.exponentialRampToValueAtTime(0.00001,at+length);
      e.connect(out);
      [-9,0,11].forEach((cents,j)=>{
        const voice=oscillator(ctx,e,j===1?"triangle":"sawtooth",
          note*(j===0?0.5:j===2?1.49831:1),
          at,at+length+0.035,j===1?0.75:0.19+character*0.13);
        voice.o.detune.value=cents*(1+motion*6);
        const drift=ctx.createOscillator(),depth=ctx.createGain();
        drift.frequency.value=0.25+j*0.17+motion*2.5;
        depth.gain.value=motion*(25+j*20);
        drift.connect(depth);depth.connect(voice.o.detune);
        drift.start(at);drift.stop(at+length+0.035);
      });
    } else if (mode==="pulse") {
      const enabled=[1,0,1,1,0,1,0,1][index%8];
      if (!enabled && !midiNote) return;
      const length=held===null ? 0.035+0.09*motion : Math.max(0.025,Math.min(held,0.30));
      const e=envelope(ctx,out,at,0.002,length,0.34+character*0.14);
      const hz=note*(index%4===0?0.5:1);
      oscillator(ctx,e,"sine",hz,at,at+length+0.025,1-character*0.75);
      oscillator(ctx,e,"square",hz,at,at+length+0.025,character*0.75);
    } else if (mode==="glitch") {
      const length=held===null ? 0.02+0.11*character : Math.max(0.02,Math.min(held,0.22));
      const e=envelope(ctx,out,at,0.001,length,0.29);
      if (index%3===0) {
        const source=ctx.createBufferSource();
        source.buffer=noise(ctx);
        source.playbackRate.value=0.25+motion*5.75;
        const hp=ctx.createBiquadFilter();
        hp.type="highpass";hp.frequency.value=700+character*7000;
        source.connect(hp);hp.connect(e);source.start(at);source.stop(at+length+0.015);
      } else {
        const hz=note*(index%2?7:13);
        const fragment=oscillator(ctx,e,"square",hz,at,at+length+0.02,0.85);
        fragment.o.frequency.exponentialRampToValueAtTime(
          Math.max(20,hz*(1+motion*2.5)),at+length);
      }
    } else if (mode==="bells") {
      const length=held===null ? 1.1+beat*1.7 : Math.max(0.12,held+0.35);
      const ratios=[1,2.01,2.86,4.17,5.43];
      ratios.forEach((ratio,j)=>{
        const duration=length*(1-j*0.12)*(0.45+motion*1.3);
        const e=envelope(ctx,out,at,0.002,duration,0.27/(j+1)*(1+character*j*0.19));
        oscillator(ctx,e,"sine",note*ratio,at,at+duration+0.03,1);
      });
    } else {
      throw new Error("Unknown synthesis mode: "+mode);
    }
  }
  // Persistent synthesis graphs: no repeated note envelopes or melodic scheduler.
  function createContinuous(session) {
    const {ctx,mode,mix}=session;
    const at=ctx.currentTime+0.06;
    const output=ctx.createGain();
    output.gain.setValueAtTime(0,at);
    output.gain.linearRampToValueAtTime(0.7,at+0.25);
    output.connect(mix.input);
    const updates=[], sources=[];
    const smooth=(param,value)=>param.setTargetAtTime(value,ctx.currentTime,0.07);
    function bind(param,fn) {
      updates.push(p=>smooth(param,fn(p)));
    }
    function osc(wave,dest,hz,level) {
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type=wave;o.frequency.value=hz;g.gain.value=level;
      o.connect(g);g.connect(dest);o.start(at);sources.push(o);
      return {o,g};
    }
    function lfo(dest,rate,depth) {
      const v=osc("sine",dest,0.1,0);
      bind(v.o.frequency,rate);bind(v.g.gain,depth);
      return v;
    }
    function filter(type,dest,q) {
      const f=ctx.createBiquadFilter();
      f.type=type;f.Q.value=q;f.connect(dest);return f;
    }
    function noiseStream(dest) {
      const n=ctx.createBufferSource();
      n.buffer=noise(ctx);n.loop=true;n.connect(dest);n.start(at);sources.push(n);
      return n;
    }
    function rate(p,k=1) {return k*(0.12+1.6*p.motion/100)*(p.tempo/108)**2;}
    function tone(wave,ratio,level,dest=output) {
      const v=osc(wave,dest,110*ratio,level);
      bind(v.o.frequency,p=>p.pitch*ratio);
      return v;
    }
    if(mode==="ocean") {
      const tide=ctx.createGain();
      tide.gain.value=0.65;tide.connect(output);
      lfo(tide.gain,p=>0.12*(p.tempo/60)**2.5,p=>0.32);
      [1,2,3,4,5,7].forEach((ratio,i)=>{
        const v=tone("sine",ratio,0.08/(1+i*0.4),tide);
        bind(v.g.gain,p=>(0.12/(1+i*0.55))*(i===0?1:0.15+0.85*p.character/100));
        lfo(v.g.gain,p=>rate(p,0.35+i*0.19),p=>0.045*p.motion/100/(1+i*0.2));
      });
    } else if(mode==="wind") {
      const f=filter("bandpass",output,0.8),g=ctx.createGain();
      g.gain.value=0.48;g.connect(f);noiseStream(g);
      bind(f.frequency,p=>p.pitch*(2+10*p.character/100));
      bind(f.Q,p=>0.5+3*p.character/100);
      lfo(f.detune,p=>rate(p,0.6),p=>1000*p.motion/100);
      lfo(g.gain,p=>rate(p,0.31),p=>0.18*p.motion/100);
    } else if(mode==="magnetic") {
      const carrier=tone("sine",1,0.19);
      const mod=osc("sine",carrier.o.frequency,220,0);
      bind(mod.o.frequency,p=>p.pitch*(1.41+1.6*p.character/100));
      bind(mod.g.gain,p=>p.pitch*(0.12+2.8*p.character/100));
      lfo(mod.g.gain,p=>rate(p,0.7),p=>p.pitch*0.65*p.motion/100);
      lfo(carrier.o.detune,p=>rate(p,0.33),p=>45*p.motion/100);
    } else if(mode==="circuit") {
      const gate=ctx.createGain();
      gate.gain.value=0.7;gate.connect(output);
      lfo(gate.gain,p=>0.2*(p.tempo/60)**2.5,p=>0.38);
      const a=tone("triangle",1,0.13,gate),b=tone("sine",1.51,0.11,gate);
      const ab=ctx.createGain(),ba=ctx.createGain();
      // Delay nodes break the audio-rate feedback cycles.
      const d1=ctx.createDelay(0.1),d2=ctx.createDelay(0.1);
      d1.delayTime.value=0.013;d2.delayTime.value=0.019;
      a.o.connect(d1);d1.connect(ab);ab.connect(b.o.frequency);
      b.o.connect(d2);d2.connect(ba);ba.connect(a.o.frequency);
      bind(ab.gain,p=>p.pitch*(0.03+0.65*p.character/100));
      bind(ba.gain,p=>p.pitch*(0.02+0.38*p.character/100));
      lfo(b.o.detune,p=>rate(p,0.77),p=>180*p.motion/100);
      lfo(a.o.detune,p=>rate(p,0.41),p=>95*p.motion/100);
    } else if(mode==="cloud") {
      // A looping, Hann-windowed grain source with overlapping free-running voices.
      const length=Math.round(ctx.sampleRate*0.24);
      const buffer=ctx.createBuffer(1,length,ctx.sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0;i<length;i++){
        const t=i/ctx.sampleRate,w=0.5-0.5*Math.cos(2*Math.PI*i/(length-1));
        data[i]=w*(0.65*Math.sin(2*Math.PI*110*t)+0.23*Math.sin(2*Math.PI*223*t)+0.12*Math.sin(2*Math.PI*337*t));
      }
      [0.5,0.75,1,1.5,2,2.01].forEach((ratio,i)=>{
        const n=ctx.createBufferSource(),g=ctx.createGain();
        n.buffer=buffer;n.loop=true;g.gain.value=0.075;
        n.connect(g);g.connect(output);
        bind(n.playbackRate,p=>p.pitch/110*ratio);
        bind(g.gain,p=>0.07*(i<3?1:0.15+0.85*p.character/100));
        lfo(n.detune,p=>rate(p,0.35+i*0.12),p=>95*p.motion/100);
        n.start(at,0.24*i/6);sources.push(n);
      });
    } else if(mode==="gravity") {
      [0.5,1,2].forEach((ratio,i)=>{
        const a=tone("sine",ratio,0.09/(i+1));
        const b=tone("sine",ratio,0.09/(i+1));
        bind(b.o.detune,p=>3+28*p.character/100);
        lfo(b.o.detune,p=>rate(p,0.45+i*0.2),p=>45*p.motion/100);
      });
    } else if(mode==="resonance") {
      const input=ctx.createGain();input.gain.value=0.75;noiseStream(input);
      [1,1.5,2,2.76,4].forEach((ratio,i)=>{
        const g=ctx.createGain();g.gain.value=0.22;g.connect(output);
        const f=filter("bandpass",g,12);
        input.connect(f);
        bind(f.frequency,p=>p.pitch*ratio);
        bind(f.Q,p=>5+25*p.character/100);
        bind(g.gain,p=>0.22*Math.sqrt((5+25*p.character/100)/17.5));
        lfo(f.detune,p=>rate(p,0.27+i*0.13),p=>280*p.motion/100);
        lfo(g.gain,p=>rate(p,0.39+i*0.17),p=>0.12*p.motion/100);
      });
    }
    const patch={sources,update:p=>updates.forEach(fn=>fn(p))};
    patch.update(session.params);
    return patch;
  }
  function createSession(ctx,mode,params,options={}) {
    if (!MODES.some(x=>x.id===mode)) throw new Error("Unknown mode");
    const mix=makeMix(ctx,params,mode,options);
    const session={ctx,mode,mix,params:controls(params),index:0,next:ctx.currentTime+0.06};
    session.singleSound=options.singleSound===true;
    if(isContinuous(mode)) session.continuous=createContinuous(session);
    return session;
  }
  function scheduleUntil(session,endTime) {
    if(session.continuous) return 0;
    if(session.singleSound){
      if(session.index!==0||session.next>=endTime)return 0;
      trigger(session.ctx,session.mix,session.mode,session.params,session.next,0);
      session.index=1;
      return 1;
    }
    let count=0;
    while (session.next<endTime && count<400) {
      trigger(session.ctx,session.mix,session.mode,session.params,
        session.next,session.index++);
      session.next+=spacing(session.mode,session.params);
      count++;
    }
    return count;
  }

  function createMidiSession(ctx,mode,params,notes,loop=true) {
    if(isContinuous(mode)) throw new Error("Continuous generators do not trigger MIDI notes");
    if (!Array.isArray(notes) || !notes.length || notes.length>5000)
      throw new Error("Choose a nonempty MIDI instrument part (maximum 5,000 notes)");
    const normalized=notes.map(n=>({
      start:Number(n.start),end:Number(n.end),
      pitch:Number(n.pitch),velocity:Number(n.velocity)
    }));
    for (const n of normalized) {
      if (![n.start,n.end,n.pitch,n.velocity].every(Number.isFinite) ||
          n.start<0 || n.end<=n.start || n.end>180 ||
          !Number.isInteger(n.pitch) || n.pitch<0 || n.pitch>127 ||
          !Number.isInteger(n.velocity) || n.velocity<1 || n.velocity>127)
        throw new Error("Invalid MIDI note timing, pitch, or velocity");
    }
    normalized.sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
    const duration=Math.max(...normalized.map(n=>n.end));
    const s=createSession(ctx,mode,params);
    s.midi={notes:normalized,loop:Boolean(loop),duration,
      cycle:0,index:0,startAt:ctx.currentTime+0.065,finished:false};
    return s;
  }

  function scheduleMidiUntil(session,endTime) {
    const m=session.midi;
    if (!m) throw new Error("Session has no MIDI score");
    let count=0;
    while (!m.finished && count<160 &&
           m.index<m.notes.length &&
           m.startAt+m.cycle*m.duration+m.notes[m.index].start<endTime) {
      const n=m.notes[m.index];
      const at=m.startAt+m.cycle*m.duration+n.start;
      const voice= session.ctx.createGain();
      // MIDI velocity controls output level, without altering instrument timbre.
      voice.gain.value=(n.velocity/127)**1.5;
      voice.connect(session.mix.input);
      trigger(session.ctx,{input:voice},session.mode,session.params,
        at,m.index,n);
      m.index++;
      count++;
      if(m.index===m.notes.length) {
        if (m.loop) {m.index=0;m.cycle++;}
        else {m.finished=true;}
      }
    }
    return count;
  }

  function change(session,params) {
    session.params=controls(params);
    updateMix(session.mix,session.params);
    if(session.continuous) session.continuous.update(session.params);
  }
  function dispose(session) {
    if (!session) return;
    mute(session);
    session.mix.envelope?.stop();
    const at=session.ctx.currentTime+0.065;
    for(const source of session.continuous?.sources||[]) {
      try { source.stop(at); } catch(_) {}
    }
    setTimeout(()=>{
      for(const source of session.continuous?.sources||[]) {
        try { source.disconnect(); } catch(_) {}
      }
      try { session.mix.envelope?.node.disconnect(); } catch(_) {}
      for(const key of ["input","filter","room","roomTone","dry","wet","master"]) {
        try { session.mix[key].disconnect(); } catch(_) {}
      }
    },100);
  }
  function mute(session) {
    if (!session) return;
    session.mix.master.gain.setTargetAtTime(0,session.ctx.currentTime,0.012);
  }
  function wav(buffer) {
    const channels=2, length=buffer.length, bytes=44+length*channels*2;
    const ab=new ArrayBuffer(bytes), v=new DataView(ab);
    const string=(position,s)=>{for(let i=0;i<s.length;i++)v.setUint8(position+i,s.charCodeAt(i));};
    string(0,"RIFF");v.setUint32(4,bytes-8,true);string(8,"WAVE");
    string(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);
    v.setUint16(22,channels,true);v.setUint32(24,buffer.sampleRate,true);
    v.setUint32(28,buffer.sampleRate*4,true);v.setUint16(32,4,true);
    v.setUint16(34,16,true);string(36,"data");v.setUint32(40,length*4,true);
    const left=buffer.getChannelData(0);
    const right=buffer.numberOfChannels>1?buffer.getChannelData(1):left;
    let pos=44;
    for(let i=0;i<length;i++) for(const sample of [left[i],right[i]]) {
      const x=Math.max(-1,Math.min(1,sample));
      v.setInt16(pos,x<0?Math.round(x*32768):Math.round(x*32767),true);pos+=2;
    }
    return new Blob([ab],{type:"audio/wav"});
  }
  return (window.ElectronicSoundEngine={
    modes:MODES,isContinuous,controls,createSession,scheduleUntil,createMidiSession,scheduleMidiUntil,change,mute,dispose,wav
  });
})();
