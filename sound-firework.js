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


  const groupSpecies=Object.freeze([
    species.organ,
    {name:"Ruby Heart",hue:345,form:"heart",speed:.65,count:240},
    {name:"Sapphire Butterfly",hue:220,form:"butterfly",speed:.65,count:260},
    {name:"Emerald Lotus",hue:145,form:"lotus",speed:.6,count:280},
    {name:"Amethyst Vortex",hue:285,form:"vortex",speed:.75,count:260},
    {name:"Rainbow Crown",hue:35,form:"crown",speed:.7,count:280}
  ]);

  function create(canvas){
    const g=canvas.getContext("2d");
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let width=0,height=0,mode=null,particles=[],lastTime=null;
    let lastVoice=null,frameCount=0,seed=1,singleBurstDone=false;
    let clock=0,nextBurst=0,previousEnergy=0,flash=0;
    let origin={x:.5,y:.43};
    let groupIndex=0,displayProfile=null;

    function random(){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }

    function burst(profile,frame,energy,motion,character,space){
      const scale=Math.min(width,height)*2.8;
      origin={
        x:.5+(random()-.5)*.12,
        y:.48+random()*.08
      };
      const count=Math.round(profile.count*(.65+.65*energy));
      const pitch=Math.max(1,frame.params.pitch||110);
      const baseHue=profile.hue+48*Math.log2(pitch/110);
      const rotation=random()*TAU;
      const speed=Math.min(
        scale*(.48+.18*energy)*(.8+.4*motion)*Math.sqrt(profile.speed),
        Math.min(width,height)*.85
      );
      flash=.75*energy;
      for(let i=0;i<count;i++){
        let angle=i*TAU/count+rotation+(random()-.5)*.045;
        let radius=.28+.72*Math.sqrt(random());
        let vertical=1;
        switch(profile.form){
          case "heart": {
            const t=i*TAU/count;
            const x=16*Math.sin(t)**3/18;
            const y=-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/18;
            angle=Math.atan2(y,x);
            radius=Math.hypot(x,y)*(.86+.14*random());
            break;
          }
          case "butterfly": {
            const t=i*TAU/count;
            const r=Math.exp(Math.cos(t))-2*Math.cos(4*t)-Math.sin(t/12)**5;
            const x=Math.sin(t)*r/4;
            const y=-Math.cos(t)*r/4;
            angle=Math.atan2(y,x);
            radius=Math.hypot(x,y)*(.82+.18*random());
            break;
          }
          case "lotus": {
            const petal=i%8;
            const u=random();
            angle=-Math.PI/2+(petal-3.5)*.32+(random()-.5)*.28*Math.sin(Math.PI*u);
            radius=.25+.75*u;
            vertical=.85;
            break;
          }
          case "vortex": {
            const arm=i%3;
            radius=.18+.82*random();
            angle=arm*TAU/3+radius*5.4+rotation+(random()-.5)*.09;
            vertical=.72;
            break;
          }
          case "crown": {
            const ray=i%9;
            angle=-Math.PI+(ray+.5)*Math.PI/9+(random()-.5)*.08;
            radius=(ray%2===0?.95:.65)*(.65+.35*random());
            break;
          }
          case "sphere": radius=.65+.35*random(); break;
          case "star": radius*=.48+.52*Math.abs(Math.cos(angle*5)); break;
          case "petals": radius*=.64+.36*Math.cos(angle*6); break;
          case "rings": radius=.4+(i%3)*.29; break;
          case "halo": radius=.92+.08*random(); break;
          case "columns": angle=Math.PI*1.5+(random()-.5)*1.5; break;
          case "willow": angle=Math.PI*1.5+(random()-.5)*2.5; break;
          case "branches": angle=Math.round(angle/TAU*8)*TAU/8+(random()-.5)*.13; break;
          case "spiral": angle+=radius*2.7; break;
          case "orbit": vertical=.48; break;
          case "nebula": vertical=.68; break;
          case "waves": vertical=.48+.22*Math.sin(angle*3); break;
          case "wind": angle=(random()-.5)*1.8; break;
          case "ribbons": angle+=Math.sin(radius*9)*.3; break;
          case "zigzag": angle=Math.round(angle*4)/4; break;
          case "shards": radius=.45+.55*random(); break;
          case "mist": radius*=.78; break;
        }
        const band=i%12;
        const spectral=clamp(frame.bands?.[band]||0);
        const velocity=speed*radius*(.75+.25*spectral);
        const life=(1.35+random()*1.25+space*.8)
          *(profile.form==="willow"?1.35:1);
        particles.push({
          x:origin.x*width,y:origin.y*height,
          vx:Math.cos(angle)*velocity*Math.min(1.65,Math.max(1,width/height)),
          vy:Math.sin(angle)*velocity*vertical,
          gravity:Math.min(width,height)*1.65*(profile.form==="willow"?.19:.115),
          drag:profile.form==="willow"?.72:.85,
          age:0,life,band,
          hue:((baseHue+(profile.form==="crown"?(i%9)*40:
            profile.form==="vortex"?radius*65:0)
            +(random()-.5)*(22+character*75))%360+360)%360,
          size:1.15+random()*1.65,
          brightness:(.72+.28*energy)*(.8+.2*spectral),
          phase:random()*TAU,
          history:[],
          trailTime:.12+space*.32,
          crackle:profile.form==="crackle"||profile.form==="shards"
        });
      }
      if(particles.length>1800)particles.splice(0,particles.length-1800);
    }

    function render(frame){
      const baseProfile=species[frame.mode]||species.organ;
      const rect=canvas.getBoundingClientRect();
      const dpr=Math.min(2,window.devicePixelRatio||1);
      const w=Math.max(1,Math.round(rect.width*dpr));
      const h=Math.max(1,Math.round(rect.height*dpr));
      const now=performance.now()/1000;
      const dt=lastTime===null?1/60:clamp(now-lastTime,0,.05);
      lastTime=now;
      clock+=dt;

      if(w!==width||h!==height){
        const sx=width?w/width:1,sy=height?h/height:1;
        for(const p of particles){
          p.x*=sx;p.y*=sy;p.vx*=sx;p.vy*=sy;
          p.gravity*=sy;
          for(const q of p.history){q.x*=sx;q.y*=sy;}
        }
        width=w;height=h;canvas.width=w;canvas.height=h;
      }

      if(mode!==frame.mode||lastVoice!==frame.voice){
        if(frame.voice||mode!==frame.mode){
          nextBurst=clock;
          previousEnergy=0;
          singleBurstDone=false;
          groupIndex=0;
          displayProfile=baseProfile;
        }
        mode=frame.mode;
        lastVoice=frame.voice;
      }

      const params=frame.params;
      const motion=clamp(params.motion/100);
      const character=clamp(params.character/100);
      const space=clamp(params.space/100);
      const db=20*Math.log10(Math.max(1e-8,frame.rms||0));
      const energy=frame.running?clamp((db+60)/45):0;
      const onset=energy-previousEnergy>.12;
      const interval=clamp(60/Math.max(30,params.tempo||120)*2,.65,2.5)
        *(1.3-.5*motion);

      if(energy>.035&&(frame.singleSound
        ? !singleBurstDone
        : (clock>=nextBurst||(onset&&clock>=nextBurst-interval*.35)))){
        singleBurstDone=true;
        displayProfile=frame.singleSound?baseProfile:
          groupSpecies[groupIndex++%groupSpecies.length];
        burst(displayProfile,frame,energy,motion,character,space);
        nextBurst=clock+interval*(1.15-.3*energy);
      }
      previousEnergy=energy;
      flash*=Math.exp(-dt*12);

      g.setTransform(1,0,0,1,0,0);
      g.globalCompositeOperation="source-over";
      g.fillStyle="#050914";
      g.fillRect(0,0,width,height);
      g.globalCompositeOperation="lighter";

      if(flash>.005&&!reduced.matches){
        const x=origin.x*width,y=origin.y*height;
        const radius=Math.min(width,height)*.19;
        const glow=g.createRadialGradient(x,y,0,x,y,radius);
        glow.addColorStop(0,`rgba(255,244,208,${flash})`);
        glow.addColorStop(.15,`rgba(255,192,85,${flash*.38})`);
        glow.addColorStop(1,"rgba(255,160,40,0)");
        g.fillStyle=glow;
        g.fillRect(x-radius,y-radius,radius*2,radius*2);
      }

      for(const p of particles){
        p.age+=dt;
        if(p.age>=p.life)continue;
        const decay=Math.exp(-p.drag*dt);
        p.vx*=decay;
        p.vy=p.vy*decay+p.gravity*dt;
        p.x+=p.vx*dt;
        p.y+=p.vy*dt;
        const remaining=1-p.age/p.life;
        const spectral=clamp(frame.bands?.[p.band]||0);
        const flicker=.8+.2*Math.sin(p.phase+p.age*(p.crackle?65:14));
        const alpha=clamp(Math.pow(remaining,.85)*p.brightness
          *flicker*(.8+.2*spectral));
        const size=p.size*dpr*(.5+.5*remaining);
        const x=p.x,y=p.y;

        if(!reduced.matches){
          if(!p.history.length||clock-p.history[0].t>=1/60){
            p.history.unshift({x,y,t:clock});
          }
          while(p.history.length&&clock-p.history.at(-1).t>p.trailTime){
            p.history.pop();
          }
          let from={x,y};
          for(let k=0;k<p.history.length;k++){
            const q=p.history[k];
            const fade=Math.pow(clamp(1-(clock-q.t)/p.trailTime),1.6);
            g.strokeStyle=`hsla(${p.hue},95%,58%,${alpha*fade*.75})`;
            g.lineWidth=Math.max(.35*dpr,size*fade*1.5);
            g.beginPath();
            g.moveTo(from.x,from.y);
            g.lineTo(q.x,q.y);
            g.stroke();
            from=q;
          }
        }

        g.fillStyle=`hsla(${p.hue},100%,52%,${alpha*.12})`;
        g.beginPath();
        g.arc(x,y,size*3.1,0,TAU);
        g.fill();
        g.fillStyle=`hsla(${p.hue},95%,72%,${alpha})`;
        g.beginPath();
        g.arc(x,y,size,0,TAU);
        g.fill();
        g.fillStyle=`rgba(255,249,230,${alpha*.85})`;
        g.beginPath();
        g.arc(x,y,size*.48,0,TAU);
        g.fill();
      }

      particles=particles.filter(p=>p.age<p.life);
      g.globalCompositeOperation="source-over";
      frameCount++;
      const profile=frame.singleSound?baseProfile:(displayProfile||baseProfile);
      canvas.dataset.species=frame.mode;
      canvas.dataset.firework=profile.name;
      canvas.dataset.form=profile.form;
      canvas.dataset.luminosity=energy.toFixed(4);
      canvas.dataset.frame=String(frameCount);
      canvas.dataset.particles=String(particles.length);
      return profile.name;
    }

    return {render};
  }

  window.SoundFirework=Object.freeze({create,species,groupSpecies});
})();
