/* Mushroom House Electronic Sound Lab.
 * One Web Audio synthesis engine for live playing and OfflineAudioContext WAV rendering.
 * No external packages, plug-ins, audio uploads, or server-side DSP.
 */
(() => {
  "use strict";
  const MODES = [
  {
    "id": "sub",
    "title": "01 · Deep Sub",
    "description": "Rounded, physical low-frequency pressure",
    "color": "#a8edcf",
    "family": "event"
  },
  {
    "id": "acid",
    "title": "02 · Acid Circuit",
    "description": "Resonant, squelching analog-style sequences",
    "color": "#e4e575",
    "family": "event"
  },
  {
    "id": "fm",
    "title": "03 · Metallic FM",
    "description": "Sharp, inharmonic electrical tones",
    "color": "#a9bdfa",
    "family": "event"
  },
  {
    "id": "pulse",
    "title": "04 · Clockwork Pulse",
    "description": "Precise, mechanical rhythmic impulses",
    "color": "#ffc49e",
    "family": "event"
  },
  {
    "id": "glitch",
    "title": "05 · Digital Glitch",
    "description": "Broken data bursts and noisy fragments",
    "color": "#ef9bb0",
    "family": "event"
  },
  {
    "id": "bells",
    "title": "06 · Glass Bells",
    "description": "Fragile, shimmering inharmonic resonances",
    "color": "#97e2f1",
    "family": "event"
  },
  {
    "id": "rubber",
    "title": "07 · Rubber Bass",
    "description": "Envelope-controlled resonant filtering",
    "color": "#b8e4a0",
    "family": "event"
  },
  {
    "id": "sparks",
    "title": "08 · Electric Sparks",
    "description": "Ring modulation — metallic sum and difference frequencies",
    "color": "#f2ca85",
    "family": "event"
  },
  {
    "id": "laser",
    "title": "09 · Laser Drops",
    "description": "Pitch-envelope synthesis — rapidly descending electronic tones",
    "color": "#91e8f4",
    "family": "event"
  },
  {
    "id": "bitcrusher",
    "title": "10 · Bit Crusher",
    "description": "Digital quantization — reduced amplitude and time resolution",
    "color": "#f3a5bb",
    "family": "event"
  },
  {
    "id": "mallets",
    "title": "11 · Crystal Mallets",
    "description": "Modal percussion — rapidly decaying resonant partials",
    "color": "#c5c8fa",
    "family": "event"
  },
  {
    "id": "drums",
    "title": "12 · Analog Drums",
    "description": "Electronic percussion — synthesized kick, snare and hi-hat",
    "color": "#eab99c",
    "family": "event"
  },
  {
    "id": "pad",
    "title": "13 · Nebula Pad",
    "description": "Free-running polyphonic pad synthesis — sustained chords with slow spectral movement.",
    "color": "#d0a6fb",
    "family": "continuous"
  },
  {
    "id": "ocean",
    "title": "14 · Palace Fountain",
    "description": "Grand multi-tiered palace fountain — layered water jets, marble basins, cascades and courtyard reflections.",
    "color": "#83d9d2",
    "family": "continuous"
  },
  {
    "id": "wind",
    "title": "15 · Solar Wind",
    "description": "Subtractive noise synthesis — flowing noise shaped by moving filters.",
    "color": "#efce8d",
    "family": "continuous"
  },
  {
    "id": "magnetic",
    "title": "16 · Ocean Waves",
    "description": "Natural ocean surf — approaching swells, breaking waves, sea foam and receding water.",
    "color": "#a9a7f5",
    "family": "continuous"
  },
  {
    "id": "circuit",
    "title": "17 · Living Circuit",
    "description": "Cross-modulation — interacting oscillators create organic pitch movement.",
    "color": "#a6e8a1",
    "family": "continuous"
  },
  {
    "id": "cloud",
    "title": "18 · Living Spring",
    "description": "Natural freshwater synthesis — flowing water, irregular bubbles and delicate ripples over stones.",
    "color": "#e1b5ed",
    "family": "continuous"
  },
  {
    "id": "gravity",
    "title": "19 · Gravity Wave",
    "description": "Beating and interference — nearby frequencies produce slow amplitude waves.",
    "color": "#91bff0",
    "family": "continuous"
  },
  {
    "id": "resonance",
    "title": "20 · Endless Resonance",
    "description": "Resonator synthesis — filtered noise excites a bank of ringing frequencies.",
    "color": "#f2ad91",
    "family": "continuous"
  },
  {
    "id": "aurora",
    "title": "21 · Aurora Borealis",
    "description": "Wavetable crossfading — evolving harmonic spectra",
    "color": "#a7e5cd",
    "family": "continuous"
  },
  {
    "id": "deep_space",
    "title": "22 · Deep Space",
    "description": "Subharmonic drone — layered low-frequency oscillations",
    "color": "#a8b7e5",
    "family": "continuous"
  },
  {
    "id": "forest",
    "title": "23 · Forest Atmosphere",
    "description": "Multiband stochastic noise — rustling and airy natural textures",
    "color": "#a9d8a0",
    "family": "continuous"
  },
  {
    "id": "choir",
    "title": "24 · Garden Rain",
    "description": "Natural garden rainfall — crisp leaf taps, soft soil impacts, fine pattering and irregular splats.",
    "color": "#d6b7ed",
    "family": "continuous"
  },
  {
    "id": "organ",
    "title": "25 · Cathedral Organ",
    "description": "Additive pipe synthesis — sustained fundamentals and harmonic pipe registers.",
    "color": "#e5c994",
    "family": "acoustic"
  },
  {
    "id": "harp",
    "title": "26 · Crystal Harp",
    "description": "Karplus–Strong synthesis — vibrating plucked strings with soft, lingering resonance.",
    "color": "#bce4ef",
    "family": "acoustic"
  },
  {
    "id": "balalaika",
    "title": "27 · Wooden Balalaika",
    "description": "Karplus–Strong synthesis — bright plucked strings with a woody resonant body.",
    "color": "#e5ac7c",
    "family": "acoustic"
  },
  {
    "id": "bamboo",
    "title": "28 · Bamboo Flute",
    "description": "Harmonic and filtered breath-noise synthesis — airy tones with gentle vibrato.",
    "color": "#b5dca0",
    "family": "acoustic"
  },
  {
    "id": "piano",
    "title": "29 · Grand Piano",
    "description": "Struck-string modal synthesis — decaying harmonic and slightly stretched partials",
    "color": "#e4d3b0",
    "family": "acoustic"
  },
  {
    "id": "guitar",
    "title": "30 · Classical Guitar",
    "description": "Karplus–Strong strings with wooden body resonance",
    "color": "#d9ae87",
    "family": "acoustic"
  },
  {
    "id": "violin",
    "title": "31 · Violin",
    "description": "Bowed-string approximation — harmonic excitation and body filtering",
    "color": "#e9bcac",
    "family": "acoustic"
  },
  {
    "id": "cello",
    "title": "32 · Cello",
    "description": "Bowed-string approximation — warm low-register body resonance",
    "color": "#d6a68d",
    "family": "acoustic"
  },
  {
    "id": "guzheng",
    "title": "33 · Guzheng",
    "description": "Plucked-string synthesis with bridge resonance and pitch inflection",
    "color": "#cce4a8",
    "family": "acoustic"
  },
  {
    "id": "erhu",
    "title": "34 · Hang Drum",
    "description": "Handpan modal synthesis — warm central Ding, tuned steel tone fields and shimmering shell resonance.",
    "color": "#edc0a2",
    "family": "acoustic"
  },
  {
    "id": "bowl",
    "title": "35 · Tibetan Singing Bowl",
    "description": "Inharmonic modal synthesis — long-lived ringing resonances",
    "color": "#d6c6ed",
    "family": "acoustic"
  },
  {
    "id": "kalimba",
    "title": "36 · Kalimba",
    "description": "Metal tine modal synthesis — bright attack and mellow decay",
    "color": "#a5ddd5",
    "family": "acoustic"
  }
];
  const acousticIds=new Set(["organ", "harp", "balalaika", "bamboo", "piano", "guitar", "violin", "cello", "guzheng", "erhu", "bowl", "kalimba"]);
  const continuousIds=new Set(["pad", "ocean", "wind", "magnetic", "circuit", "cloud", "gravity", "resonance", "aurora", "deep_space", "forest", "choir"]);
  const isContinuous=mode=>continuousIds.has(mode);
  for(const mode of MODES) mode.family=isContinuous(mode.id)?"continuous":acousticIds.has(mode.id)?"acoustic":"event";
  const clamp = (x, a, b) => Math.min(b, Math.max(a, Number(x) || 0));
  const controls = x => ({
    pitch:clamp(x.pitch,55,440),
    character:clamp(x.character,0,100),
    motion:clamp(x.motion,0,100),
    space:clamp(x.space,0,100),
    tempo:clamp(x.tempo,60,180),
    volume:clamp(x.volume??100,0,100),
    speed:clamp(x.speed??100,50,200)
  });
  const noiseCache = new WeakMap();
  const nativeVoiceContexts = new WeakMap();
  function noise(ctx) {
    ctx=nativeVoiceContexts.get(ctx)||ctx;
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
  // Space: parallel damped feedback paths with asymmetric stereo reflections.
  const spaceTail=value=>25*Math.pow(clamp(value,0,100)/100,3.2);
  function makeMix(ctx,params,options={}) {
    const input=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain();
    const master=ctx.createGain(),filter=ctx.createBiquadFilter();
    filter.type="lowpass";filter.Q.value=0.45;
    master.gain.value=0.65*controls(params).volume/100;
    const envelope=options.envelope?window.SoundEnvelope.create(ctx,options.envelope):null;
    if(envelope){input.connect(envelope.node);envelope.node.connect(filter);}
    else input.connect(filter);
    filter.connect(dry);dry.connect(master);
    wet.connect(master);
    const tabletAudio=/Android/i.test(navigator.userAgent);
    const paths=[];
    if(!tabletAudio) [0.73,0.89,1.07,1.31,1.57,1.91].forEach((ratio,i)=>{
      const delay=ctx.createDelay(2);
      const damping=ctx.createBiquadFilter(),feedback=ctx.createGain();
      const reflection=ctx.createGain(),pan=ctx.createStereoPanner();
      damping.type="lowpass";damping.Q.value=0.45;
      reflection.gain.value=0.16;
      pan.pan.value=[-0.85,0.85,-0.45,0.45,-0.2,0.2][i];
      filter.connect(delay);
      delay.connect(damping);
      damping.connect(feedback);feedback.connect(delay);
      damping.connect(reflection);reflection.connect(pan);pan.connect(wet);
      paths.push({delay,damping,feedback,ratio});
    });
    const limiter=ctx.createDynamicsCompressor();
    limiter.threshold.value=-8;
    limiter.knee.value=6;
    limiter.ratio.value=12;
    limiter.attack.value=0.003;
    limiter.release.value=0.18;
    dry.disconnect();
    wet.disconnect();
    dry.connect(limiter);wet.connect(limiter);
    limiter.connect(master);
    master.connect(ctx.destination);
    const mix={ctx,input,filter,dry,wet,master,limiter,paths,envelope,params:controls(params)};
    updateMix(mix,mix.params,true);
    return mix;
  }
  function updateMix(mix,params,initial=false) {
    const p=controls(params),x=p.space/100;
    mix.params=p;
    const t=mix.ctx.currentTime;
    const set=(param,value,time=0.08)=>{
      if(initial) param.setValueAtTime(value,t);
      else param.setTargetAtTime(value,t,time);
    };
    set(mix.master.gain,0.65*p.volume/100);
    set(mix.filter.frequency,Math.min(mix.ctx.sampleRate*0.45,18000));
    set(mix.dry.gain,1-0.52*x);
    set(mix.wet.gain,mix.paths.length?0.9*Math.pow(x,0.8):0);
    const tail=Math.max(0.08,spaceTail(p.space));
    for(const path of mix.paths){
      const seconds=(0.018+0.58*x*x)*path.ratio;
      set(path.delay.delayTime,seconds,0.18);
      set(path.feedback.gain,Math.min(0.94,Math.pow(0.001,seconds/tail)),0.12);
      set(path.damping.frequency,Math.min(mix.ctx.sampleRate*0.45,10500-7600*x));
    }
  }

  // Seeded irregularity keeps offline recordings reproducible.
  function variation(index,salt=0) {
    let n=Math.imul(index+1,0x9e3779b1)^Math.imul(salt+1,0x85ebca6b);
    n=Math.imul(n^(n>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967295;
  }
  function eventEnergy(index,motion) {
    const m=motion/100;
    return 1-m*(0.78*variation(index,17))+m*0.24*variation(index,31);
  }

  function spacing(mode,p) {
    const beat=60/(p.tempo*p.speed/100);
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
    body.frequency.value=Math.min(sr*0.45,hz*(bright?3+character*28:1.8+character*20));
    body.Q.value=bright?1.1:0.65;
    gain.gain.value=level;
    source.connect(body);body.connect(gain);gain.connect(out);
    source.start(at);
    source.stop(at+duration);
  }

  function trigger(ctx,bus,mode,raw,at,index,midiNote=null,energyIndex=index,liveVoice=null) {
    const p=controls(raw), character=p.character/100, motion=p.motion/100;
    const base=p.pitch, beat=60/p.tempo;
    const sequence=[1,1.12246,1.33484,1.49831,1.78180,1.33484,1.12246,0.8909];
    const note=midiNote ? 440*Math.pow(2,(midiNote.pitch-69)/12)*(midiNote.demo?p.pitch/110:1) :
      base*sequence[index%sequence.length];
    const held=midiNote ? Math.max(0.025,midiNote.end-midiNote.start) : null;
    const out=ctx.createGain();
    out.gain.value=eventEnergy(energyIndex,p.motion)*
      (midiNote?.demo ? (midiNote.velocity/127)**1.25 : 1);
    out.connect(bus.input);
    if(liveVoice) liveVoice.output=out;
    if(!liveVoice){
      const cleanup=ctx.createBufferSource();
      cleanup.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
      cleanup.onended=()=>out.disconnect();
      cleanup.start(at+Math.max(12,(held||0)+12));
    }
    // Extended event-based synthesis and acoustic instrument models.
    const duration=(factor,minimum=0.08)=>held===null?Math.max(minimum,beat*factor):Math.max(minimum,held);
    const partials=(ratios,levels,decays,length,peak,attack=0.003)=>{
      ratios.forEach((ratio,i)=>{
        if(note*ratio>=ctx.sampleRate*0.45) return;
        const d=Math.max(0.035,length*decays[i]);
        const e=envelope(ctx,out,at,attack,d,peak*levels[i]);
        oscillator(ctx,e,"sine",note*ratio,at,at+attack+d+0.02);
      });
    };
    const noiseBurst=(dest,length,frequency,type="bandpass",level=0.1)=>{
      const n=ctx.createBufferSource(),f=ctx.createBiquadFilter();
      n.buffer=noise(ctx);n.loop=true;
      f.type=type;f.frequency.value=frequency;f.Q.value=0.8;
      const e=envelope(ctx,dest,at,0.002,length,level);
      n.connect(f);f.connect(e);n.start(at);n.stop(at+length+0.02);
    };
    if(mode==="rubber") {
      const length=duration(0.85),f=ctx.createBiquadFilter();
      f.type="lowpass";f.Q.value=0.7+character*15;
      f.frequency.setValueAtTime(180+character*300,at);
      f.frequency.exponentialRampToValueAtTime(1000+character*4200,at+0.025);
      f.frequency.exponentialRampToValueAtTime(120+motion*240,at+length);
      const e=envelope(ctx,out,at,0.008,length,0.24);
      f.connect(e);
      oscillator(ctx,f,"square",note,at,at+length+0.04,0.65);
      oscillator(ctx,f,"sine",note/2,at,at+length+0.04,0.5);
    } else if(mode==="sparks") {
      const length=duration(0.35),e=envelope(ctx,out,at,0.002,length,0.24);
      const ring=ctx.createGain();ring.gain.value=0;ring.connect(e);
      oscillator(ctx,ring,"sine",note*2,at,at+length+0.02);
      oscillator(ctx,ring.gain,"sine",note*(1+character*5.7),at,at+length+0.02,0.85);
      noiseBurst(out,0.035,3500+motion*3500,"highpass",0.045);
    } else if(mode==="laser") {
      const length=duration(0.48),e=envelope(ctx,out,at,0.002,length,0.25);
      const v=oscillator(ctx,e,"triangle",note*(1.2+character*14),at,at+length+0.03);
      v.o.frequency.exponentialRampToValueAtTime(Math.max(20,note*0.65),at+length*0.85);
    } else if(mode==="bitcrusher") {
      const length=Math.min(3,duration(0.75));
      const sr=ctx.sampleRate,n=Math.ceil(sr*length);
      const buffer=ctx.createBuffer(1,n,sr),data=buffer.getChannelData(0);
      const steps=2**Math.round(12-character*10);
      const hold=Math.round(1+character*30+motion*12);
      let value=0;
      for(let i=0;i<n;i++){
        if(i%hold===0){
          const phase=(i*note/sr)%1;
          value=Math.round((2*phase-1)*steps)/steps;
        }
        data[i]=value*Math.min(1,i/(sr*0.004),(n-i)/(sr*0.04))*0.25;
      }
      const source=ctx.createBufferSource();
      source.buffer=buffer;source.connect(out);source.start(at);source.stop(at+length);
    } else if(mode==="mallets") {
      partials([1,3.99,9.02,15.8],[1,0.04+character*0.65,0.015+character*0.28,0.005+character*0.12],
        [1,0.45,0.18,0.09],0.35+motion*1.1,0.23);
    } else if(mode==="drums") {
      const hit=midiNote?(midiNote.pitch<48?0:midiNote.pitch<65?1:2):
        [0,2,1,2,0,2,1,2][index%8];
      if(hit===0){
        const length=0.16+motion*0.24,e=envelope(ctx,out,at,0.002,length,0.38);
        const v=oscillator(ctx,e,"sine",65+character*170,at,at+length+0.02);
        v.o.frequency.exponentialRampToValueAtTime(38,at+length*0.65);
      }else if(hit===1){
        noiseBurst(out,0.10+motion*0.12,500+character*4500,"bandpass",0.24);
        const e=envelope(ctx,out,at,0.002,0.10,0.10);
        oscillator(ctx,e,"triangle",180,at,at+0.13);
      }else{
        noiseBurst(out,0.035+motion*0.14,2200+character*9500,"highpass",0.17);
      }
    } else if(mode==="piano") {
      const length=Math.min(5,duration(1.5)+0.8+motion*1.5);
      const ratios=Array.from({length:8},(_,i)=>(i+1)*Math.sqrt(1+0.00015*i*i));
      partials(ratios,[1,0.15+character*0.65,0.06+character*0.5,0.02+character*0.32,0.01+character*0.22,0.005+character*0.14,0.003+character*0.09,0.002+character*0.05],
        [1,0.85,0.62,0.42,0.31,0.23,0.15,0.11],length,0.17,0.002);
      noiseBurst(out,0.025,1200+character*2800,"bandpass",0.035);
    } else if(mode==="guitar") {
      const body=ctx.createBiquadFilter();
      body.type="peaking";body.frequency.value=190;body.Q.value=1.5;body.gain.value=2+character*8;
      body.connect(out);
      pluckedString(ctx,body,note,at,Math.min(3.5,duration(1)+0.7+motion),
        character,false,index*43+71,0.38);
      noiseBurst(out,0.025,1800,"bandpass",0.025);
     } else if(mode==="violin") {
      const length=duration(1.5),release=0.16+motion*0.12,end=at+length+release+0.03;
      const e=sustainedEnvelope(ctx,out,at,length,0.055+motion*0.035,release,0.20);
      const body=ctx.createGain();
      const bright=ctx.createBiquadFilter();
      bright.type="lowpass";bright.frequency.value=2200+character*6800;
      body.connect(bright);bright.connect(e);
      [480,1100,2800,3400].forEach((hz,i)=>{
        const f=ctx.createBiquadFilter(),g=ctx.createGain();
        f.type="bandpass";f.frequency.value=hz;f.Q.value=2+i*.6;
        g.gain.value=[.18,.24,.46,.24][i];
        body.connect(f);f.connect(g);g.connect(e);
      });
      const voices=[
        oscillator(ctx,body,"sawtooth",note,at,end,.52),
        oscillator(ctx,body,"triangle",note*2,at,end,.13+character*.14)
      ];
      const vibrato=ctx.createOscillator(),depth=ctx.createGain();
      vibrato.frequency.value=5.5+motion*1.6;
      depth.gain.setValueAtTime(0,at);
      depth.gain.linearRampToValueAtTime(8+motion*22,at+Math.min(.22,length*.4));
      vibrato.connect(depth);voices.forEach(v=>depth.connect(v.o.detune));
      vibrato.start(at);vibrato.stop(end);
      noiseBurst(e,.045,3600,"bandpass",.012+character*.04);

    } else if(mode==="cello") {
      const length=duration(2),release=.35+motion*.22,end=at+length+release+.03;
      const e=sustainedEnvelope(ctx,out,at,length,.19+motion*.10,release,.28);
      const body=ctx.createGain(),warm=ctx.createBiquadFilter();
      warm.type="lowpass";warm.frequency.value=650+character*2400;
      body.connect(warm);warm.connect(e);
      [105,220,430,850].forEach((hz,i)=>{
        const f=ctx.createBiquadFilter(),g=ctx.createGain();
        f.type="bandpass";f.frequency.value=hz;f.Q.value=1.3+i*.4;
        g.gain.value=[.42,.34,.22,.12][i];
        body.connect(f);f.connect(g);g.connect(e);
      });
      const voices=[
        oscillator(ctx,body,"triangle",note,at,end,.65),
        oscillator(ctx,body,"sine",note*2,at,end,.24),
        oscillator(ctx,body,"sawtooth",note,at,end,.09+character*.22)
      ];
      const vibrato=ctx.createOscillator(),depth=ctx.createGain();
      vibrato.frequency.value=3.6+motion*1.1;
      depth.gain.setValueAtTime(0,at);
      depth.gain.linearRampToValueAtTime(7+motion*19,at+Math.min(.4,length*.5));
      vibrato.connect(depth);voices.forEach(v=>depth.connect(v.o.detune));
      vibrato.start(at);vibrato.stop(end);
      noiseBurst(e,.13,420,"bandpass",.018+character*.04);

    } else if(mode==="erhu") {
      // Hang Drum: struck steel modes with independently decaying resonances.
      const ding=midiNote ? midiNote.pitch<55 : note<196;
      const length=(ding?3.8:2.8)+motion*1.1;
      const strength=0.82+motion*0.18;
      const modes=[
        [1,ding?.25:.22,length,.004],
        [2,.065+character*.055,length*.63,.003],
        [3,.038+character*.045,length*.43,.0025],
        [2.006,.012+character*.012,length*.51,.005],
        [4.17,.009+character*.025,length*.16,.0018],
        [5.43,.006+character*.019,length*.09,.0015]
      ];
      for(const [ratio,level,decay,attack] of modes){
        if(note*ratio>=ctx.sampleRate*.45) continue;
        const e=envelope(ctx,out,at,attack,decay,level*strength);
        const v=oscillator(ctx,e,"sine",note*ratio,at,at+attack+decay+.025);
        if(ratio===1){
          v.o.detune.setValueAtTime(2+character*5,at);
          v.o.detune.linearRampToValueAtTime(0,at+.075);
        }
      }
      // Short finger contact, without a sustained metallic hiss.
      noiseBurst(out,.018+character*.025,1100+character*2400,
        "bandpass",.012+character*.035);

      // Quiet shell modes give each strike a common resonant body.
      const shellBase=146.832*(midiNote?.demo?p.pitch/110:1);
      [1,1.51,2.38].forEach((ratio,i)=>{
        const decay=[1.45,.85,.48][i];
        const e=envelope(ctx,out,at,.006,decay,
          [0.012,0.008,0.004][i]*(.7+character*.6));
        oscillator(ctx,e,"sine",shellBase*ratio,at,at+decay+.04);
      });

    } else if(mode==="guzheng") {
      const body=ctx.createBiquadFilter();
      body.type="peaking";body.frequency.value=450+character*2200;
      body.Q.value=2;body.gain.value=5;body.connect(out);
      const length=Math.min(4,duration(1.2)+1.2+motion);
      pluckedString(ctx,body,note,at,length,character,true,index*47+101,0.36);
      const e=envelope(ctx,out,at,0.005,0.5+motion*0.6,0.055);
      const v=oscillator(ctx,e,"sine",note*2*0.985,at,at+0.55+motion*0.6);
      v.o.frequency.exponentialRampToValueAtTime(note*2,at+0.12);
    } else if(mode==="bowl") {
      partials([1,2.756,5.404,8.93,13.34],[1,0.03+character*0.65,0.015+character*0.35,0.005+character*0.18,0.002+character*0.08],
        [1,0.78,0.53,0.32,0.17],Math.min(8,duration(3)+3+motion*2),0.19,0.012);
    } else if(mode==="kalimba") {
      partials([1,3.1,6.27,10.8],[1,0.03+character*0.65,0.01+character*0.22,0.003+character*0.09],
        [1,0.25,0.10,0.045],0.7+motion*1.4,0.24,0.002);
      noiseBurst(out,0.018,2800,"bandpass",0.025);
    } else if(mode==="organ") {
      const length=held===null?beat*1.85:held;
      const release=0.16+motion*0.18;
      const e=sustainedEnvelope(ctx,out,at,length,0.045,release,0.19);
      const registers=[[0.5,0.24],[1,0.72],[2,0.32],[3,0.16],[4,0.09],[5,0.05],[8,0.035]];
      registers.forEach(([ratio,level],i)=>{
        if(note*ratio>=ctx.sampleRate*0.45) return;
        oscillator(ctx,e,"sine",note*ratio,at,at+length+release+0.02,
          level*(i<2?1:0.025+character*2.1));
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
      depth.gain.value=4+motion*22;
      vibrato.connect(depth);
      [[1,0.8],[2,0.025+character*0.45],[3,0.008+character*0.22],[4,0.025*character]].forEach(([ratio,level])=>{
        if(note*ratio>=ctx.sampleRate*0.45) return;
        const voice=oscillator(ctx,e,"sine",note*ratio,at,end,level);
        depth.connect(voice.o.detune);
      });
      vibrato.start(at);vibrato.stop(end);
      const breath=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
      breath.buffer=noise(ctx);breath.loop=true;
      f.type="bandpass";f.frequency.value=Math.min(6500,note*2.7+900);f.Q.value=0.85;
      g.gain.value=0.015+character*0.32;
      breath.connect(f);f.connect(g);g.connect(e);
      breath.start(at);breath.stop(end);
    } else if (mode==="sub") {
      const length=held===null ? Math.min(1.25,beat*0.88) : Math.max(0.14,held);
      const e=envelope(ctx,out,at,0.012,Math.max(0.14,length-0.012),0.47);
      oscillator(ctx,e,"sine",note/2,at,at+length+0.035,0.85);
      oscillator(ctx,e,"triangle",note,at,at+length+0.035,0.015+character*0.65);
    } else if (mode==="acid") {
      const length=held===null ? Math.max(0.16,beat*0.42) : Math.max(0.10,held), f=ctx.createBiquadFilter();
      f.type="lowpass";f.Q.value=1.5+character*19;
      f.frequency.setValueAtTime(320+character*150,at);
      f.frequency.exponentialRampToValueAtTime(1800+motion*5400,at+0.045);
      f.frequency.exponentialRampToValueAtTime(280+character*160,at+length);
      const e=envelope(ctx,out,at,0.008,length,0.29);
      f.connect(e);
      const voice=oscillator(ctx,f,"sawtooth",note/2,at,at+length+0.04,1);
      if(midiNote?.demo && midiNote.slide){
        voice.o.detune.setValueAtTime(midiNote.slide,at);
        voice.o.detune.linearRampToValueAtTime(0,at+length*0.65);
      }
    } else if (mode==="fm") {
      const length=held===null ? 0.14+beat*0.28 : Math.max(0.07,held);
      const e=envelope(ctx,out,at,0.003,length,0.33);
      const carrier=oscillator(ctx,e,"sine",note*2,at,at+length+0.035,1);
      const mod=ctx.createOscillator(), depth=ctx.createGain();
      mod.type="sine";mod.frequency.setValueAtTime(note*(2.71+motion*1.35),at);
      depth.gain.setValueAtTime(note*(0.05+character*12),at);
      depth.gain.exponentialRampToValueAtTime(Math.max(0.1,note*0.08),at+length);
      mod.connect(depth);depth.connect(carrier.o.frequency);
      mod.start(at);mod.stop(at+length+0.035);
        } else if (mode==="pulse") {
      const enabled=[1,0,1,1,0,1,0,1][index%8];
      if (!enabled && !midiNote) return;
      const length=held===null ? 0.035+0.09*motion : Math.max(0.025,Math.min(held,0.30));
      const e=envelope(ctx,out,at,0.002,length,0.34+character*0.14);
      oscillator(ctx,e,"square",note*(index%4===0?0.5:1),at,at+length+0.025,0.12+character*0.88);
      oscillator(ctx,e,"sine",note*(index%4===0?0.5:1),at,at+length+0.025,0.88*(1-character));
    } else if (mode==="glitch") {
      const length=held===null ? 0.02+0.11*character : Math.max(0.02,Math.min(held,0.22));
      const e=envelope(ctx,out,at,0.001,length,0.29);
      if (index%3===0) {
        const source=ctx.createBufferSource();
        source.buffer=noise(ctx);
        source.playbackRate.value=0.5+motion*3.5;
        const hp=ctx.createBiquadFilter();
        hp.type="highpass";hp.frequency.value=150+character*12000;
        source.connect(hp);hp.connect(e);source.start(at);source.stop(at+length+0.015);
      } else {
        oscillator(ctx,e,"square",note*(index%2?7:13),at,at+length+0.02,0.85);
      }
    } else if (mode==="bells") {
      const length=held===null ? 1.1+beat*1.7 : Math.max(0.12,held+0.35);
      const ratios=[1,2.01,2.86,4.17,5.43];
      ratios.forEach((ratio,j)=>{
        const duration=length*(1-j*0.12);
        const e=envelope(ctx,out,at,0.002,duration,0.27/(j+1)*(j===0?1:0.08+character*2.4));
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
    const energy=ctx.createGain();
    energy.gain.value=1;
    output.connect(energy);energy.connect(mix.input);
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
    // Smooth stochastic energy motion, shared by every continuous generator.
    const modulationBuffer=ctx.createBuffer(1,ctx.sampleRate*8,ctx.sampleRate);
    const modulationData=modulationBuffer.getChannelData(0);
    const knots=Array.from({length:16},(_,i)=>variation(i,79)*2-1);
    for(let i=0;i<modulationData.length;i++){
      const position=i/modulationData.length*knots.length;
      const j=Math.floor(position),u=position-j;
      const blend=u*u*(3-2*u);
      modulationData[i]=knots[j]*(1-blend)+knots[(j+1)%knots.length]*blend;
    }
    const fluctuation=ctx.createBufferSource(),depth=ctx.createGain();
    fluctuation.buffer=modulationBuffer;fluctuation.loop=true;
    fluctuation.connect(depth);depth.connect(energy.gain);
    fluctuation.start(at);sources.push(fluctuation);
    bind(depth.gain,p=>0.78*p.motion/100);
    bind(fluctuation.playbackRate,p=>0.35+2.2*p.motion/100);
    bind(energy.gain,p=>1-0.22*p.motion/100);
    function filter(type,dest,q) {
      const f=ctx.createBiquadFilter();
      f.type=type;f.Q.value=q;f.connect(dest);return f;
    }
    function noiseStream(dest) {
      const n=ctx.createBufferSource();
      n.buffer=noise(ctx);n.loop=true;n.connect(dest);n.start(at);sources.push(n);
      return n;
    }
    function rate(p,k=1) {return k*(0.025+0.45*p.motion/100)*p.tempo/108*p.speed/100;}
    function tone(wave,ratio,level,dest=output) {
      const v=osc(wave,dest,110*ratio,level);
      bind(v.o.frequency,p=>p.pitch*ratio);
      return v;
    }
    if(mode==="pad") {
      const f=filter("lowpass",output,0.6);
      bind(f.frequency,p=>180+9000*(p.character/100)**2);
      lfo(f.frequency,p=>rate(p,0.45),p=>100+p.motion*4);
      [0.5,1,1.498307,2].forEach((ratio,i)=>{
        const v=tone(i===0?"sine":"triangle",ratio,0.10,f);
        v.o.detune.value=[-7,4,-3,8][i];
        lfo(v.g.gain,p=>rate(p,0.3+i*0.17),p=>0.015+p.motion*0.0004);
        lfo(v.o.detune,p=>rate(p,0.5+i*0.2),p=>2+p.motion*0.08);
      });
    } else if(mode==="aurora") {
      // Crossfade two periodic wave tables with different harmonic spectra.
      const a=osc("sine",output,110,0.12),b=osc("sine",output,110,0.12);
      const real=new Float32Array(7);
      a.o.setPeriodicWave(ctx.createPeriodicWave(real,new Float32Array([0,1,0.4,0.2,0.1,0.05,0.02])));
      b.o.setPeriodicWave(ctx.createPeriodicWave(real,new Float32Array([0,0.35,0,0.8,0,0.4,0.1])));
      [a,b].forEach(v=>bind(v.o.frequency,p=>p.pitch));
      const morph=osc("sine",a.g.gain,0.08,0.09);
      const inverse=ctx.createGain();inverse.gain.value=-1;
      morph.g.connect(inverse);inverse.connect(b.g.gain);
      bind(morph.o.frequency,p=>rate(p,0.5));
      bind(morph.g.gain,p=>0.005+p.character*0.0011);
      tone("sine",1.5,0.055);
    } else if(mode==="deep_space") {
      const f=filter("lowpass",output,0.5);
      bind(f.frequency,p=>65+2500*(p.character/100)**2);
      [0.25,1/3,0.5,1].forEach((ratio,i)=>{
        const v=tone(i===3?"triangle":"sine",ratio,0.13-i*0.022,f);
        lfo(v.g.gain,p=>rate(p,0.1+i*0.08),p=>0.015+p.motion*0.0003);
      });
    } else if(mode==="forest") {
      [180,900,3200].forEach((hz,i)=>{
        const g=ctx.createGain();g.gain.value=[0.13,0.09,0.045][i];g.connect(output);
        const f=filter("bandpass",g,0.55+i*0.25);
        bind(f.frequency,p=>hz*(0.25+2.2*p.character/100)*(p.pitch/110)**0.25);
        noiseStream(f);
        lfo(g.gain,p=>rate(p,0.7+i*1.3),p=>0.015+p.motion*0.00025);
      });
    } else if(mode==="choir") {
      // Garden Rain V2: stochastic surface impacts, without tonal resonances.
      let seed=29841763;
      function random(){
        seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
        return (seed>>>0)/4294967296;
      }

      function impacts(seconds,spacing,minLength,maxLength,amplitude,brightness,splash){
        const sr=ctx.sampleRate;
        const buffer=ctx.createBuffer(1,Math.round(sr*seconds),sr);
        const data=buffer.getChannelData(0);
        let t=0;

        while(t<seconds){
          t+=-Math.log(Math.max(0.000001,random()))*spacing;
          if(t>=seconds)break;

          const start=Math.floor(t*sr);
          const length=Math.max(2,Math.round(sr*(minLength+random()*(maxLength-minLength))));
          const level=amplitude*(0.25+0.75*Math.pow(random(),1.7));
          const attack=Math.max(1,Math.round(sr*(0.0002+random()*0.001)));
          let low=0,body=0;
          const cutoff=brightness*(0.65+random()*0.35);

          for(let j=0;j<length;j++){
            const white=random()*2-1;
            low+=cutoff*(white-low);
            body+=0.12*(low-body);
            const u=j/length;
            const envelope=Math.min(1,j/attack)*Math.exp(-5*u)*(1-u);
            const transient=low-body*0.65;
            const scatter=splash?0.65+0.35*random():1;
            data[(start+j)%data.length]+=level*envelope*transient*scatter;
          }
        }
        return buffer;
      }

      function layer(buffer,type,q,frequency,gain,speed){
        const g=ctx.createGain(),f=filter(type,g,q);
        const n=ctx.createBufferSource();
        n.buffer=buffer;n.loop=true;
        n.connect(f);g.connect(output);
        bind(f.frequency,frequency);
        bind(g.gain,gain);
        bind(n.playbackRate,speed);
        n.start(at);sources.push(n);
      }

      // Dense, fine pattering on surrounding foliage.
      layer(impacts(11,0.008,0.003,0.012,0.18,0.72,false),
        "lowpass",0.5,
        p=>4200+p.character*38,
        p=>0.25+p.motion*0.007,
        p=>(p.tempo/108)*(0.55+p.motion*0.009));

      // Individual crisp taps on broad leaves.
      layer(impacts(13,0.065,0.004,0.019,0.48,0.82,false),
        "lowpass",0.55,
        p=>2200+p.character*48+p.pitch*3,
        p=>0.8+p.character*0.003+p.motion*0.004,
        p=>(p.tempo/108)*(0.6+p.motion*0.008));

      // Muted rain impacts on damp soil.
      layer(impacts(17,0.035,0.008,0.032,0.32,0.19,false),
        "lowpass",0.5,
        p=>700+p.pitch*3+p.character*9,
        p=>0.75-p.character*0.003+p.motion*0.003,
        p=>(p.tempo/108)*(0.55+p.motion*0.009));

      // Larger irregular splats, with no bubble oscillation or pitch sweep.
      layer(impacts(19,0.24,0.012,0.055,0.55,0.48,true),
        "lowpass",0.55,
        p=>1200+p.pitch*4+p.character*20,
        p=>0.65+p.motion*0.003,
        p=>(p.tempo/108)*(0.7+p.motion*0.006));

    } else if(mode==="ocean") {
      // Palace Fountain: seven physical water textures and stone reflections.
      let seed=67194283;
      function random(){
        seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
        return (seed>>>0)/4294967296;
      }

      const sr=ctx.sampleRate;
      const fountain=ctx.createGain();
      fountain.gain.value=0.82;
      fountain.connect(output);

      function texture(seconds,fill){
        const buffer=ctx.createBuffer(1,Math.round(sr*seconds),sr);
        fill(buffer.getChannelData(0));
        return buffer;
      }

      function stream(seconds,fastRate,slowRate,phase){
        return texture(seconds,data=>{
          let fast=0,slow=0,drift=0;
          for(let i=0;i<data.length;i++){
            const white=random()*2-1;
            fast+=fastRate*(white-fast);
            slow+=slowRate*(white-slow);
            drift+=0.0004*(white-drift);
            const x=i/data.length;
            const pressure=0.88+0.07*Math.sin(2*Math.PI*x+phase)
              +0.05*Math.sin(6*Math.PI*x+phase);
            data[i]=(fast-slow)*pressure*(1+drift*4);
          }
          const fade=Math.max(1,Math.round(sr*0.008));
          for(let i=0;i<fade;i++){
            data[i]*=i/fade;
            data[data.length-1-i]*=i/fade;
          }
        });
      }

      function impacts(seconds,spacing,minLength,maxLength,level,brightness,bubble){
        return texture(seconds,data=>{
          let t=0;
          while(t<seconds){
            t+=-Math.log(Math.max(0.000001,random()))*spacing;
            if(t>=seconds)break;
            const start=Math.floor(t*sr);
            const length=Math.max(2,Math.round(sr*(minLength+random()*(maxLength-minLength))));
            const amplitude=level*(0.25+0.75*random());
            const attack=Math.max(1,Math.round(sr*0.0007));
            const frequency=260+random()*620;
            let smooth=0,body=0;
            for(let j=0;j<length;j++){
              smooth+=brightness*(random()*2-1-smooth);
              body+=0.09*(smooth-body);
              const u=j/length;
              const e=Math.min(1,j/attack)*Math.exp(-4.5*u)*(1-u);
              const splash=smooth-body*0.5;
              const resonance=bubble?0.12*Math.sin(2*Math.PI*frequency*j/sr*(1+0.12*u)):0;
              data[(start+j)%data.length]+=amplitude*e*(splash+resonance);
            }
          }
        });
      }

      function layer(buffer,panPosition,type,frequency,gain,speed){
        const g=ctx.createGain(),pan=ctx.createStereoPanner();
        const f=filter(type,g,0.55),n=ctx.createBufferSource();
        pan.pan.value=panPosition;
        n.buffer=buffer;n.loop=true;
        n.connect(f);g.connect(pan);pan.connect(fountain);
        bind(f.frequency,frequency);
        bind(g.gain,gain);
        bind(n.playbackRate,speed);
        n.start(at);sources.push(n);
      }

      const jetRate=p=>0.85+p.motion*0.003;
      const dropRate=p=>(p.tempo/108)*(0.65+p.motion*0.007);

      // 1. Central high jet: steady, relatively deep pressure texture.
      layer(stream(11,0.18,0.018,0),0,"bandpass",
        p=>550+p.pitch*3+p.character*7,
        p=>0.16+p.motion*0.002,jetRate);

      // 2. Fine surrounding jets: lighter water projection to one side.
      layer(stream(13,0.52,0.07,0.7),-0.58,"bandpass",
        p=>1500+p.pitch*3+p.character*23,
        p=>0.10+p.motion*0.0015,jetRate);

      // 3. Upper marble basin: bright, dense small splashes.
      layer(impacts(17,0.022,0.006,0.035,0.38,0.72,false),0.38,"lowpass",
        p=>2600+p.character*45,
        p=>0.95+p.character*0.004+p.motion*0.003,dropRate);

      // 4. Tiered cascade: broad water curtain on the opposite side.
      layer(stream(19,0.32,0.025,1.8),0.62,"bandpass",
        p=>850+p.pitch*2+p.character*16,
        p=>0.18+p.motion*0.002,jetRate);

      // 5. Lower marble basin: fuller overlapping water impacts.
      layer(impacts(23,0.035,0.018,0.085,0.48,0.31,false),-0.32,"lowpass",
        p=>1100+p.pitch*3+p.character*15,
        p=>1.0+p.motion*0.006,dropRate);

      // 6. Scattered droplets: distinct crystalline accents.
      layer(impacts(29,0.095,0.004,0.025,0.62,0.85,false),0.78,"lowpass",
        p=>3300+p.character*48,
        p=>0.85+p.character*0.005,dropRate);

      // 7. Pool agitation: restrained, localized water resonance.
      layer(impacts(31,0.045,0.025,0.09,0.28,0.22,true),-0.12,"lowpass",
        p=>750+p.pitch*2+p.character*8,
        p=>0.45+p.motion*0.004,dropRate);

      // 8. Courtyard reflections: two short, damped, non-feedback taps.
      // These establish stone enclosure independently of the shared Space effect.
      [0.038,0.071].forEach((seconds,i)=>{
        const delay=ctx.createDelay(0.2),g=ctx.createGain();
        const pan=ctx.createStereoPanner(),f=filter("lowpass",g,0.5);
        delay.delayTime.value=seconds;
        f.frequency.value=i===0?3800:2400;
        pan.pan.value=i===0?-0.72:0.72;
        fountain.connect(delay);delay.connect(f);
        g.connect(pan);pan.connect(output);
        bind(g.gain,p=>(i===0?0.085:0.055)*(0.7+p.character*0.006));
      });

      // The independent textures already provide local movement.
      // Retain only gentle shared pressure variation across the fountain.
      bind(depth.gain,p=>0.12*p.motion/100);
      bind(energy.gain,p=>1-0.04*p.motion/100);
      bind(fluctuation.playbackRate,p=>0.18+p.motion*0.003);

    } else if(mode==="wind") {
      const f=filter("bandpass",output,0.8),g=ctx.createGain();
      g.gain.value=0.48;g.connect(f);noiseStream(g);
      bind(f.frequency,p=>p.pitch*(0.8+24*p.character/100));
      bind(f.Q,p=>0.35+7*p.character/100);
      lfo(f.detune,p=>rate(p,0.6),p=>1000*p.motion/100);
      lfo(g.gain,p=>rate(p,0.31),p=>0.18*p.motion/100);
    } else if(mode==="magnetic") {
      // Ocean Waves: coordinated physical surf phases without musical tones.
      let seed=81462937;
      function random(){
        seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
        return (seed>>>0)/4294967296;
      }

      const sr=ctx.sampleRate;
      const cycles=[8.2,11.4,7.6,10.8,9.3];
      const strengths=[0.78,1.0,0.64,0.92,0.83];
      const seconds=cycles.reduce((a,b)=>a+b,0);
      const length=Math.round(sr*seconds);

      function envelope(x,start,peak,end){
        if(x<=start||x>=end)return 0;
        const u=x<peak?(x-start)/(peak-start):(end-x)/(end-peak);
        return u*u*(3-2*u);
      }

      function texture(kind){
        const buffer=ctx.createBuffer(1,length,sr);
        const data=buffer.getChannelData(0);
        let cycle=0,offset=0;
        let slow=0,mid=0,fast=0,drift=0,foam=0;

        for(let i=0;i<length;i++){
          const t=i/sr;
          while(cycle<cycles.length-1&&t>=offset+cycles[cycle]){
            offset+=cycles[cycle++];
          }
          const x=(t-offset)/cycles[cycle];
          const strength=strengths[cycle];
          const white=random()*2-1;

          slow+=0.012*(white-slow);
          mid+=0.065*(white-mid);
          fast+=0.38*(white-fast);
          drift+=0.0007*(white-drift);
          foam*=0.995;
          if(random()<0.0015)foam+=0.35+random()*0.65;

          if(kind===0){
            // Gradually approaching, low-frequency turbulent swell.
            const e=envelope(x,0.02,0.35,0.64);
            data[i]=strength*e*slow*2.8;
          }else if(kind===1){
            // Broad breaking crest with a faster attack than decay.
            const e=envelope(x,0.28,0.40,0.73);
            data[i]=strength*e*(fast-slow)*(0.85+drift*3);
          }else if(kind===2){
            // Fine, irregular foam fizz after the crest.
            const e=envelope(x,0.39,0.52,0.84);
            data[i]=strength*e*(white-fast)*(0.18+0.65*Math.min(1,foam));
          }else{
            // Retreating wash, gradually disappearing into the shore.
            const e=envelope(x,0.48,0.65,0.98);
            data[i]=strength*e*(mid-slow)*1.6;
          }
        }
        return buffer;
      }

      function layer(kind,type,q,frequency,gain){
        const g=ctx.createGain(),f=filter(type,g,q);
        const n=ctx.createBufferSource();
        n.buffer=texture(kind);n.loop=true;
        n.connect(f);g.connect(output);
        bind(f.frequency,frequency);
        bind(g.gain,gain);
        // All layers share the same playback rate and starting time.
        bind(n.playbackRate,p=>(p.tempo/108)*(0.85+p.motion*0.003));
        n.start(at);sources.push(n);
      }

      layer(0,"lowpass",0.55,
        p=>100+p.pitch*1.6,
        p=>0.48+p.motion*0.007);

      layer(1,"lowpass",0.6,
        p=>1100+p.pitch*2+p.character*38,
        p=>0.65+p.motion*0.012);

      layer(2,"highpass",0.55,
        p=>1800+p.character*22,
        p=>0.10+p.character*0.004+p.motion*0.002);

      layer(3,"bandpass",0.5,
        p=>450+p.pitch*2+p.character*14,
        p=>0.35+p.motion*0.004);

      // Preserve the coordinated wave envelope rather than applying
      // the generic continuous generator's additional random energy motion.
      bind(depth.gain,p=>0);
      bind(energy.gain,p=>1);

    } else if(mode==="circuit") {
      const a=tone("triangle",1,0.13),b=tone("sine",1.51,0.11);
      const ab=ctx.createGain(),ba=ctx.createGain();
      // Delay nodes break the audio-rate feedback cycles.
      const d1=ctx.createDelay(0.1),d2=ctx.createDelay(0.1);
      d1.delayTime.value=0.013;d2.delayTime.value=0.019;
      a.o.connect(d1);d1.connect(ab);ab.connect(b.o.frequency);
      b.o.connect(d2);d2.connect(ba);ba.connect(a.o.frequency);
      bind(ab.gain,p=>p.pitch*(0.005+1.1*p.character/100));
      bind(ba.gain,p=>p.pitch*(0.005+0.85*p.character/100));
      lfo(b.o.detune,p=>rate(p,0.77),p=>180*p.motion/100);
      lfo(a.o.detune,p=>rate(p,0.41),p=>95*p.motion/100);
    } else if(mode==="cloud") {
      // Living Spring: procedural freshwater, without samples or musical tones.
      // Independent long-loop textures avoid a short, recognizable repetition.
      let seed=18374621;
      function random(){
        seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
        return (seed>>>0)/4294967296;
      }
      function texture(seconds,fill){
        const length=Math.round(ctx.sampleRate*seconds);
        const buffer=ctx.createBuffer(1,length,ctx.sampleRate);
        fill(buffer.getChannelData(0),ctx.sampleRate);
        return buffer;
      }
      function loop(buffer,dest){
        const source=ctx.createBufferSource();
        source.buffer=buffer;source.loop=true;
        source.connect(dest);source.start(at);sources.push(source);
        return source;
      }

      // Continuous water flowing around small stones.
      const flow=texture(11,(data,sr)=>{
        let slow=0,fast=0,drift=0;
        for(let i=0;i<data.length;i++){
          const white=random()*2-1;
          slow+=0.018*(white-slow);
          fast+=0.24*(white-fast);
          drift+=0.0007*(white-drift);
          data[i]=(fast-slow)*0.85*(0.75+0.25*Math.sin(i/sr*2.7)+drift*2);
        }
      });
      const flowGain=ctx.createGain();
      flowGain.connect(output);
      const flowFilter=filter("bandpass",flowGain,0.65);
      loop(flow,flowFilter);
      bind(flowFilter.frequency,p=>250+p.pitch*1.5+p.character*6);
      bind(flowGain.gain,p=>0.12+p.motion*0.0015);

      // Individual air bubbles: brief, damped, upward-sweeping resonances.
      const bubbles=texture(17,(data,sr)=>{
        let t=0;
        while(t<data.length/sr){
          t+=0.025+random()*0.145;
          const start=Math.floor(t*sr);
          const duration=0.009+random()*0.055;
          const length=Math.round(duration*sr);
          const frequency=280+Math.pow(random(),1.7)*2300;
          const amplitude=0.055+random()*0.19;
          const sweep=0.08+random()*0.45;
          for(let j=0;j<length;j++){
            const u=j/length,dt=j/sr;
            const envelope=Math.min(1,u*22)*Math.exp(-5*u)*(1-u);
            const phase=2*Math.PI*frequency*dt*(1+sweep*u*0.5);
            const value=amplitude*envelope*(Math.sin(phase)+0.13*Math.sin(phase*1.91));
            data[(start+j)%data.length]+=value;
          }
        }
      });
      const bubbleGain=ctx.createGain();
      bubbleGain.connect(output);
      const bubbleFilter=filter("lowpass",bubbleGain,0.7);
      const bubbleSource=loop(bubbles,bubbleFilter);
      bind(bubbleSource.playbackRate,p=>
        Math.pow(p.pitch/110,0.32)*(p.tempo/108)*(0.65+p.motion*0.007));
      bind(bubbleFilter.frequency,p=>1700+p.character*65);
      bind(bubbleGain.gain,p=>0.95+p.motion*0.008);

      // Irregular miniature splashes, with independent density and brightness.
      const ripples=texture(13,(data,sr)=>{
        let t=0;
        while(t<data.length/sr){
          t+=0.065+Math.pow(random(),1.5)*0.48;
          const start=Math.floor(t*sr);
          const length=Math.round(sr*(0.018+random()*0.095));
          const amplitude=0.04+random()*0.17;
          let previous=0;
          for(let j=0;j<length;j++){
            const u=j/length,white=random()*2-1;
            previous+=0.35*(white-previous);const high=previous;
            const envelope=Math.min(1,u*12)*Math.exp(-4*u)*(1-u);
            data[(start+j)%data.length]+=high*amplitude*envelope;
          }
        }
      });
      const rippleGain=ctx.createGain();
      rippleGain.connect(output);
      const rippleFilter=filter("bandpass",rippleGain,0.8);
      const rippleSource=loop(ripples,rippleFilter);
      bind(rippleSource.playbackRate,p=>(p.tempo/108)*(0.55+p.motion*0.009));
      bind(rippleFilter.frequency,p=>850+p.pitch*2+p.character*18);
      bind(rippleGain.gain,p=>0.07+p.character*0.0025+p.motion*0.002);

    } else if(mode==="gravity") {
      [0.5,1,2].forEach((ratio,i)=>{
        const a=tone("sine",ratio,0.09/(i+1));
        const b=tone("sine",ratio,0.09/(i+1));
        bind(b.o.detune,p=>0.5+75*p.character/100);
        lfo(b.o.detune,p=>rate(p,0.45+i*0.2),p=>2*p.motion/100);
      });
    } else if(mode==="resonance") {
      const input=ctx.createGain();input.gain.value=0.75;noiseStream(input);
      [1,1.5,2,2.76,4].forEach((ratio,i)=>{
        const g=ctx.createGain();g.gain.value=0.22;g.connect(output);
        const f=filter("bandpass",g,12);
        input.connect(f);
        bind(f.frequency,p=>p.pitch*ratio);
        bind(f.Q,p=>1+45*p.character/100);
        lfo(f.detune,p=>rate(p,0.27+i*0.13),p=>75*p.motion/100);
        lfo(g.gain,p=>rate(p,0.39+i*0.17),p=>0.12*p.motion/100);
      });
    }
    const patch={sources,output,update:p=>updates.forEach(fn=>fn(p))};
    patch.update(session.params);
    return patch;
  }
  function createSession(ctx,mode,params,options={}) {
    if (!MODES.some(x=>x.id===mode)) throw new Error("Unknown mode");
    const mix=makeMix(ctx,params,options);
    const session={ctx,mode,mix,params:controls(params),index:0,next:ctx.currentTime+0.06,singleSound:options.singleSound===true};
    if(isContinuous(mode)) session.continuous=createContinuous(session);
    session.repertoire=window.AcousticRepertoire?.[mode] || window.ElectronicRepertoire?.[mode] || null;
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
    if(session.repertoire) {
      const score=session.repertoire;
      while(session.next<endTime && count<400) {
        const i=session.index%score.notes.length;
        const [position,pitch,length,velocity,slide]=score.notes[i];
        const beat=60/(session.params.tempo*session.params.speed/100);
        const at=session.next;
        trigger(session.ctx,session.mix,session.mode,session.params,at,session.index,
          {pitch,velocity,start:0,end:length*beat,slide,demo:true});
        session.index++;
        const j=session.index%score.notes.length;
        const delta=j===0?score.beats-position+score.notes[0][0]:
          score.notes[j][0]-position;
        session.next+=delta*beat;
        count++;
      }
      return count;
    }
    while (session.next<endTime && count<400) {
      trigger(session.ctx,session.mix,session.mode,session.params,
        session.next,session.index++);
      const irregularity=(variation(session.index,53)*2-1)*0.22*session.params.motion/100;
      session.next+=spacing(session.mode,session.params)*(1+irregularity);
      count++;
    }
    return count;
  }

  function createMidiSession(ctx,mode,params,notes,loop=true,options={}) {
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
    const s=createSession(ctx,mode,params,options);
    s.repertoire=null;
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
           m.startAt+(m.cycle*m.duration+m.notes[m.index].start)/
              (session.params.speed/100)<endTime) {
      const n=m.notes[m.index];
      const at=m.startAt+(m.cycle*m.duration+n.start)/(session.params.speed/100);
      const voice= session.ctx.createGain();
      // MIDI velocity controls output level, without altering instrument timbre.
      voice.gain.value=(n.velocity/127)**1.5;
      voice.connect(session.mix.input);
      // Speed affects both MIDI onset spacing and note length.
      const speed=session.params.speed/100;
      const timedNote={...n,end:n.start+(n.end-n.start)/speed};
      trigger(session.ctx,{input:voice},session.mode,session.params,
        at,m.index,timedNote,m.cycle*m.notes.length+m.index);
      m.index++;
      count++;
      if(m.index===m.notes.length) {
        if (m.loop) {m.index=0;m.cycle++;}
        else {m.finished=true;}
      }
    }
    return count;
  }

  // Touch performance uses the same instrument models and master effects.
  const touchSustain=new Set(["organ","violin","cello","bamboo"]);
  const touchPluck=new Set(["harp","guitar","guzheng","balalaika","piano","kalimba","bowl","bells","mallets","drums","erhu"]);
  function createTouchSession(ctx,mode,params,options={}) {
    const session=createSession(ctx,mode,params,options);
    session.repertoire=null;
    session.externalGate=options.externalGate===true;
    // Contacts describe fingers; sounding holds independent acoustic events.
    session.touch={voices:new Map(),sounding:new Map(),retiring:new Set(),serial:0};
    if(!session.continuous){
      const headroom=ctx.createGain();
      headroom.gain.value=1;
      headroom.connect(session.mix.input);
      session.touch.bus={input:headroom};
    }
    if(session.continuous){
      session.continuous.output.gain.cancelScheduledValues(ctx.currentTime);
      session.continuous.output.gain.setValueAtTime(0,ctx.currentTime);
    }
    return session;
  }
  function touchExpression(session) {
    if(!session.continuous) return;
    const {ctx,touch,continuous}=session;
    const points=[...touch.voices.values()];
    const n=points.length;
    continuous.output.gain.setTargetAtTime(n?0.7:0,ctx.currentTime,n?0.045:0.09);
    if(!n) return;
    const x=points.reduce((sum,v)=>sum+v.x,0)/n;
    const y=points.reduce((sum,v)=>sum+v.y,0)/n;
    continuous.update(controls({...session.params,
      pitch:55*Math.pow(8,x),character:100*(1-y)}));
  }
  const TOUCH_CONTACT_LIMIT=10;
  const TOUCH_VOICE_LIMIT=32;
  const TOUCH_SOURCE_LIMIT=384;
  const TOUCH_RETIRING_LIMIT=8;

  function touchHeadroom(session){
    const touch=session.touch;
    if(!touch.bus) return;
    const count=touch.sounding.size+touch.retiring.size;
    touch.bus.input.gain.setTargetAtTime(
      1/Math.sqrt(Math.max(1,count/3)),session.ctx.currentTime,.025);
  }

  function finishTouchVoice(session,voice){
    if(voice.finished) return;
    voice.finished=true;
    const touch=session.touch;
    touch.sounding.delete(voice.serial);
    touch.retiring.delete(voice);
    if(touch.voices.get(voice.contact)===voice)
      touch.voices.delete(voice.contact);
    if(voice.output) voice.output.disconnect();
    for(const node of voice.nodes){
      try{node.disconnect();}catch(_){}
    }
    voice.nodes.length=0;
    voice.sources.length=0;
    voice.pending.clear();
    touchHeadroom(session);
  }

  function releaseTouchVoice(session,voice,immediate=false){
    if(voice.finished) return;
    const touch=session.touch;
    if(touch.voices.get(voice.contact)===voice)
      touch.voices.delete(voice.contact);
    voice.released=true;
    // A resonant strike does not depend on continued finger contact.
    if(voice.oneShot&&!immediate) return;
    if(voice.releasing&&!immediate) return;
    voice.releasing=true;
    const now=session.ctx.currentTime;
    const externalGate=session.externalGate&&!immediate&&!!session.mix.envelope;
    const release=immediate?.025:externalGate?session.mix.envelope.settings.release:voice.release;
    if(voice.output&&!externalGate){
      voice.output.gain.cancelScheduledValues(now);
      voice.output.gain.setTargetAtTime(0,now,release/4);
    }
    for(const source of voice.pending){
      try{source.stop(now+release+.02);}catch(_){}
    }
    if(!voice.pending.size) finishTouchVoice(session,voice);
  }

  function retireTouchVoice(session,voice){
    const touch=session.touch;
    touch.sounding.delete(voice.serial);
    touch.retiring.add(voice);
    releaseTouchVoice(session,voice,true);
    // Bound the number of short fading victims even during rapid input.
    while(touch.retiring.size>TOUCH_RETIRING_LIMIT){
      const oldest=touch.retiring.values().next().value;
      for(const source of oldest.pending){
        try{source.stop(session.ctx.currentTime);}catch(_){}
      }
      finishTouchVoice(session,oldest);
    }
  }

  function reserveTouchVoice(session,sourceReserve=0){
    const touch=session.touch;
    const sourceCount=()=>[...touch.sounding.values()]
      .reduce((n,v)=>n+v.pending.size,0);
    while(touch.sounding.size>=TOUCH_VOICE_LIMIT||
          sourceCount()+sourceReserve>TOUCH_SOURCE_LIMIT){
      const voices=[...touch.sounding.values()];
      // Preserve held contacts where possible; retire oldest released sound first.
      const victim=voices.find(v=>v.released)||voices[0];
      if(!victim) break;
      retireTouchVoice(session,victim);
    }
  }

  function touchOff(session,id,immediate=false) {
    if(!session?.touch) return;
    const voice=session.touch.voices.get(id);
    if(!voice) return;
    session.touch.voices.delete(id);
    if(!session.touch.voices.size)session.mix.envelope?.noteOff();
    if(session.continuous){
      if(!session.externalGate||immediate||session.touch.voices.size)touchExpression(session);
      return;
    }
    releaseTouchVoice(session,voice,immediate);
  }

  function touchOn(session,id,pitch,x=0.5,y=0.5) {
    if(!session?.touch) throw new Error("Not a touch session");
    // Reusing a finger ID releases its old note naturally, never cuts its tail.
    touchOff(session,id);
    const {ctx,mode,touch}=session;
    if(touch.voices.size>=TOUCH_CONTACT_LIMIT)
      touchOff(session,touch.voices.keys().next().value);
    const sustained=touchSustain.has(mode);
    const voice={x:clamp(x,0,1),y:clamp(y,0,1),pitch,
      contact:id,serial:touch.serial++,sources:[],nodes:[],pending:new Set(),
      output:null,oneShot:!sustained,released:false,releasing:false,finished:false,
      release:mode==="cello"?.42:sustained?.22:.08};
    touch.voices.set(id,voice);
    if(touch.voices.size===1)session.mix.envelope?.noteOn();
    if(session.continuous){touchExpression(session);return voice;}

    reserveTouchVoice(session,24);
    touch.sounding.set(voice.serial,voice);
    const at=ctx.currentTime+.008;
    const held=sustained?30:touchPluck.has(mode)?1.4:.65;

    // Track native nodes without replacing any instrument synthesis model.
    const tracked=new Proxy(ctx,{
      get(target,key){
        const value=Reflect.get(target,key,target);
        if(typeof value!=="function") return value;
        if(typeof key==="string"&&key.startsWith("create")&&
           key!=="createBuffer"&&key!=="createPeriodicWave")
          return (...args)=>{
            const node=value.apply(target,args);
            voice.nodes.push(node);
            if(key==="createOscillator"||key==="createBufferSource"){
              voice.sources.push(node);
              voice.pending.add(node);
              node.addEventListener("ended",()=>{
                voice.pending.delete(node);
                if(!voice.pending.size) finishTouchVoice(session,voice);
              },{once:true});
            }
            return node;
          };
        return value.bind(target);
      }
    });
    nativeVoiceContexts.set(tracked,ctx);
    try{
      trigger(tracked,touch.bus,mode,
        {...session.params,character:clamp(session.params.character+(0.5-voice.y)*60,0,100)},
        at,voice.serial,{pitch:Math.round(clamp(pitch,0,127)),start:0,end:held},0,voice);
      // Preserve Cloud Piko's X-axis brightness for plucked strings.
      if(["harp","guitar","guzheng","balalaika","kalimba"].includes(mode)&&voice.output){
        const tone=ctx.createBiquadFilter();
        tone.type="lowpass";
        tone.frequency.value=900+14500*Math.pow(voice.x,1.65);
        voice.output.disconnect();
        voice.output.connect(tone);
        tone.connect(touch.bus.input);
        voice.toneFilter=tone;
        voice.nodes.push(tone);
      }
      if(voice.output){
        voice.baseGain=voice.output.gain.value;
        voice.output.gain.value=voice.baseGain*(.35+.65*(1-voice.y));
      }
      if(!voice.pending.size) finishTouchVoice(session,voice);
      touchHeadroom(session);
      return voice;
    }catch(error){
      releaseTouchVoice(session,voice,true);
      finishTouchVoice(session,voice);
      throw error;
    }
  }
  function touchMove(session,id,pitch,x,y) {
    const voice=session?.touch?.voices.get(id);
    if(!voice) return;
    voice.x=clamp(x,0,1);voice.y=clamp(y,0,1);
    if(session.continuous){touchExpression(session);return;}
    if(voice.toneFilter&&!voice.finished){
      voice.toneFilter.frequency.setTargetAtTime(
        900+14500*Math.pow(voice.x,1.65),session.ctx.currentTime,.035);
    }
    if(voice.finished||touchPluck.has(session.mode)) return;
    const cents=100*(pitch-voice.pitch);
    for(const source of voice.sources){
      if(source.detune)
        source.detune.setTargetAtTime(cents,session.ctx.currentTime,0.035);
    }
    if(voice.output)
      voice.output.gain.setTargetAtTime(voice.baseGain*(0.35+0.65*(1-voice.y)),session.ctx.currentTime,0.04);
  }
  function touchAllOff(session) {
    if(!session?.touch) return;
    const touch=session.touch;
    session.mix.envelope?.stop();
    if(session.continuous){
      touch.voices.clear();
      touchExpression(session);
      return;
    }
    touch.voices.clear();
    for(const voice of [...touch.sounding.values(),...touch.retiring])
      releaseTouchVoice(session,voice,true);
  }
  function change(session,params) {
    const next=controls(params);
    // Keep MIDI's musical phase continuous when Speed changes live.
    // Avoid restarting the score or jumping its playhead backward.
    if(session.midi&&next.speed!==session.params.speed){
      const now=session.ctx.currentTime;
      const midi=session.midi;
      const oldSpeed=session.params.speed/100;
      const newSpeed=next.speed/100;
      midi.startAt=now-(now-midi.startAt)*oldSpeed/newSpeed;
    }
    session.params=next;
    updateMix(session.mix,session.params);
    if(session.continuous) session.continuous.update(session.params);
    if(session.touch&&session.continuous) touchExpression(session);
  }
  function dispose(session) {
    if(!session)return;
    mute(session);
    session.mix.envelope?.stop();
    const at=session.ctx.currentTime+0.065;
    for(const source of session.continuous?.sources||[]) {
      try {source.stop(at);}catch(_){}
    }
    for(const voice of [
      ...(session.touch?.sounding?.values()||[]),
      ...(session.touch?.retiring||[])
    ]){
      for(const source of voice.sources||[]){
        try{source.stop(at);}catch(_){}
      }
    }
    setTimeout(()=>{
      for(const source of session.continuous?.sources||[]) {
        try{source.disconnect();}catch(_){}
      }
      try{session.continuous?.output?.disconnect();}catch(_){}
      try{session.mix.envelope?.node.disconnect();}catch(_){}
      for(const key of ["input","filter","dry","wet","limiter","master"]){
        try{session.mix[key]?.disconnect();}catch(_){}
      }
      for(const path of session.mix.paths||[]){
        for(const node of Object.values(path)){
          try{node?.disconnect?.();}catch(_){}
        }
      }
    },100);
  }
  function mute(session) {
    if (!session) return;
    touchAllOff(session);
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
    modes:MODES,isContinuous,controls,spaceTail,createSession,scheduleUntil,createMidiSession,scheduleMidiUntil,createTouchSession,touchOn,touchMove,touchOff,touchAllOff,change,mute,dispose,wav
  });
})();
