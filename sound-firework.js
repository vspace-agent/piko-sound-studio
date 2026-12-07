(() => {
  "use strict";

  const TAU=Math.PI*2;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const species=Object.freeze({
    sub:       {name:"Deep Bloom",hue:158,form:"sphere",speed:.55,count:140},
    acid:      {name:"Acid Comet",hue:68,form:"zigzag",speed:1.6,count:150},
    fm:        {name:"Metallic Star",hue:220,form:"star",speed:1.3,count:180},
    pad:       {name:"Nebula Blossom",hue:275,form:"nebula",speed:.35,count:260},
    pulse:     {name:"Clockwork Rings",hue:28,form:"rings",speed:1.4,count:144},
    glitch:    {name:"Broken Constellation",hue:340,form:"shards",speed:2,count:160},
    bells:     {name:"Glass Chrysanthemum",hue:190,form:"petals",speed:.8,count:200},
    ocean:     {name:"Ocean Radiance",hue:174,form:"waves",speed:.55,count:220},
    wind:      {name:"Solar Stream",hue:42,form:"wind",speed:1.1,count:210},
    magnetic:  {name:"Magnetic Spiral",hue:255,form:"spiral",speed:1,count:220},
    circuit:   {name:"Living Branches",hue:110,form:"branches",speed:1.3,count:180},
    cloud:     {name:"Spectral Mist",hue:295,form:"mist",speed:.3,count:280},
    gravity:   {name:"Orbital Galaxy",hue:210,form:"orbit",speed:.65,count:220},
    resonance: {name:"Resonant Halo",hue:15,form:"halo",speed:.65,count:200},
    organ:     {name:"Golden Cathedral",hue:43,form:"columns",speed:.5,count:240},
    harp:      {name:"Silver Willow",hue:195,form:"willow",speed:.85,count:190},
    balalaika: {name:"Amber Crackle",hue:25,form:"crackle",speed:1.7,count:150},
    bamboo:    {name:"Jade Ribbons",hue:105,form:"ribbons",speed:.65,count:180}
  });

  function create(canvas){
    const g=canvas.getContext("2d");
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let width=0,height=0,mode=null,particles=[],lastTime=null,light=0;
    let lastVoice=null,frameCount=0;
    let seed=1;

    function random(){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }

    function reset(id){
      mode=id;
      seed=Array.from(id).reduce((a,c)=>Math.imul(a,31)+c.charCodeAt(0),123)>>>0;
      const profile=species[id]||species.organ;
      particles=Array.from({length:profile.count*2},(_,i)=>({
        a:i*2.3999632297,
        r:.18+.82*random(),
        z:random(),
        phase:random()*TAU,
        size:.55+random()*1.5,
        band:i%12,
        x:null,y:null
      }));
      light=0;
      lastTime=null;
      g.clearRect(0,0,canvas.width,canvas.height);
    }

    function position(p,i,form,t,motion,character,beat){
      const a=p.a;
      const r=p.r;
      const spin=t*(.15+motion*.8);
      const wave=Math.sin(t*2+p.phase);
      const petal=Math.cos(a*6);
      switch(form){
        case "sphere":
          return [Math.cos(a)*r*(.8+.15*beat),Math.sin(a)*r*(.8+.15*beat)];
        case "zigzag":
          return [Math.cos(a)*r+.14*Math.sin(t*7+p.band),Math.sin(a)*r+.18*Math.sign(Math.sin(t*5+p.phase))];
        case "star":
          return [Math.cos(a)*r*(.55+.45*Math.abs(Math.cos(a*5))),Math.sin(a)*r*(.55+.45*Math.abs(Math.cos(a*5)))];
        case "nebula":
          return [Math.cos(a+spin*.3)*r*1.2,Math.sin(a+spin*.3)*r*.55+.12*wave];
        case "rings":{
          const ring=.22+(i%4)*.22;
          return [Math.cos(a+spin)*ring*(.8+.2*beat),Math.sin(a+spin)*ring*(.8+.2*beat)];
        }
        case "shards":
          return [Math.round(Math.cos(a)*r*8)/8+.1*wave,Math.round(Math.sin(a)*r*8)/8];
        case "petals":
          return [Math.cos(a)*r*(.7+.3*petal),Math.sin(a)*r*(.7+.3*petal)];
        case "waves":
          return [(p.z-.5)*2,Math.sin(p.z*TAU*1.5-t*1.8+p.band*.28)*.28+(p.band-5.5)*.09];
        case "wind":
          return [((p.z+t*.12)%1-.5)*2.3,Math.sin(p.z*5+t+p.band*.3)*.28+(p.band-5.5)*.065];
        case "spiral":{
          const angle=p.band%3*TAU/3+r*5+spin;
          return [Math.cos(angle)*r,Math.sin(angle)*r];
        }
        case "branches":{
          const angle=Math.floor(p.z*7)*TAU/7+Math.sin(r*8+t)*.22;
          return [Math.cos(angle)*r,Math.sin(angle)*r];
        }
        case "mist":
          return [Math.cos(a+spin*.15)*r*1.15+.12*wave,Math.sin(a)*r*.65+.12*Math.cos(t+p.phase)];
        case "orbit":
          return [Math.cos(a+spin/(.35+r))*r*1.2,Math.sin(a+spin/(.35+r))*r*.48];
        case "halo":
          return [Math.cos(a+spin)*(.72+.18*wave),Math.sin(a+spin)*(.72+.18*wave)];
        case "columns":
          return [(p.band-5.5)*.155+.035*Math.sin(p.phase+t),-.9+p.z*1.8];
        case "willow":
          return [Math.cos(a)*r*(.4+.6*p.z),-.65+p.z*1.5+.18*wave];
        case "crackle":
          return [Math.cos(a)*r*(.55+.45*beat),Math.sin(a)*r*(.55+.45*beat)];
        case "ribbons":
          return [(p.z-.5)*1.8,Math.sin(p.z*7-t+p.band*.36)*.38+(p.band-5.5)*.045];
        default:
          return [Math.cos(a)*r,Math.sin(a)*r];
      }
    }

    function render(frame){
      const profile=species[frame.mode]||species.organ;
      const rect=canvas.getBoundingClientRect();
      const dpr=Math.min(2,window.devicePixelRatio||1);
      const w=Math.max(1,Math.round(rect.width*dpr));
      const h=Math.max(1,Math.round(rect.height*dpr));
      if(w!==width||h!==height){
        width=w;height=h;
        canvas.width=w;canvas.height=h;
        mode=null;
      }
      if(mode!==frame.mode||lastVoice!==frame.voice){
        reset(frame.mode);
        lastVoice=frame.voice;
      }

      const p=frame.params;
      const motion=clamp(p.motion/100);
      const character=clamp(p.character/100);
      const space=clamp(p.space/100);
      const rms=Math.max(0,frame.rms||0);
      const db=20*Math.log10(Math.max(1e-8,rms));
      const target=frame.running?clamp((db+60)/45):0;
      const dt=lastTime===null?1/60:clamp(frame.time-lastTime,0,.1);
      lastTime=frame.time;
      light=target;
      const t=reduced.matches?0:Math.max(0,frame.age||0)*profile.speed*(.35+motion*1.3);
      const beat=.5+.5*Math.sin(t*TAU*p.tempo/60);
      const hueShift=48*Math.log2(p.pitch/110);
      const trail=reduced.matches?1:1-Math.exp(-Math.max(dt,1/120)/(.06+space*.48));
      g.setTransform(1,0,0,1,0,0);
      g.fillStyle=`rgba(5,9,20,${frame.running?Math.max(.06,trail):1})`;
      g.fillRect(0,0,width,height);

      if(light>.001){
        const scale=Math.min(width*.39,height*.42)*(.55+.35*light+.10*space);
        const expansion=.35+.65*(1-Math.exp(-Math.max(0,frame.age)*3));
        g.globalCompositeOperation="lighter";
        for(let i=0;i<particles.length;i++){
          const particle=particles[i];
          const [px,py]=position(particle,i,profile.form,t,motion,character,beat);
          const x=width*.5+px*scale*expansion;
          const y=height*.43+py*scale*expansion*.82;
          const band=frame.bands?.[particle.band]||0;
          const intensity=clamp(light*(.48+.52*band)*(.8+.2*Math.sin(particle.phase+t*3)));
          const hue=((profile.hue+hueShift+(particle.z-.5)*(12+character*65))%360+360)%360;
          const size=(particle.size*.45+character*.35)*dpr*(.65+light*.7);
          g.strokeStyle=`hsla(${hue},28%,82%,${intensity*.48})`;
          g.fillStyle=`hsla(${hue},42%,88%,${intensity})`;
          g.lineWidth=Math.max(.45*dpr,size*.38);
          if(!reduced.matches){
            const span=.08+space*.42+motion*.14;
            g.beginPath();
            g.moveTo(x,y);
            for(let k=1;k<=7;k++){
              const u=k/7;
              const [qx,qy]=position(particle,i,profile.form,t-u*span,motion,character,beat);
              const radial=1-u*(.12+particle.z*.38);
              const twist=u*(particle.z-.5)*(.15+motion*.45);
              const fx=(qx*Math.cos(twist)-qy*Math.sin(twist))*radial;
              const fy=(qx*Math.sin(twist)+qy*Math.cos(twist))*radial;
              g.lineTo(width*.5+fx*scale*expansion,height*.43+fy*scale*expansion*.82);
            }
            g.stroke();
          }
          if(particle.x!==null&&!reduced.matches&&space>.05){
            g.beginPath();
            g.moveTo(particle.x,particle.y);
            g.lineTo(x,y);
            g.stroke();
          }
          g.beginPath();
          if(profile.form==="shards"||profile.form==="crackle"){
            g.rect(x-size,y-size,size*2,size*2);
          }else{
            g.arc(x,y,size,0,TAU);
          }
          g.fill();
          particle.x=x;particle.y=y;
        }
        g.globalCompositeOperation="source-over";
      }else{
        for(const particle of particles){particle.x=null;particle.y=null;}
      }

      frameCount++;
      canvas.dataset.species=frame.mode;
      canvas.dataset.form=profile.form;
      canvas.dataset.luminosity=light.toFixed(4);
      canvas.dataset.frame=String(frameCount);
      return profile.name;
    }

    return {render};
  }

  window.SoundFirework=Object.freeze({create,species});
})();
