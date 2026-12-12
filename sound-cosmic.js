(() => {
"use strict";
  const TAU=Math.PI*2;
  const specs=[
    ["C","Solar Core","255,224,172","a"],
    ["C#","Solar Flare","255,184,158","w"],
    ["D","Binary Stars","242,239,255","s"],
    ["D#","Saturn Rings","245,222,184","e"],
    ["E","Nebula","204,181,255","d"],
    ["F","Stellar Nursery","255,194,221","f"],
    ["F#","Pulsar","177,226,255","t"],
    ["G","Spiral Galaxy","193,207,255","g"],
    ["G#","Comet","185,245,255","y"],
    ["A","Aurora","165,245,216","h"],
    ["A#","Black Hole","255,207,169","u"],
    ["B","Supernova","255,239,220","j"]
  ];

function create(canvas){
  const c=canvas.getContext("2d",{alpha:false});
  const voices=new Map();
  let dpr=1,w=0,h=0,time=0;
  function random(seed){
    let x=seed>>>0;
    return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
  }
  function geometry(index){
    const rnd=random(1701+index*997),out=[];
    for(let i=0;i<14000;i++){
      const u=rnd(),v=rnd(),q=rnd(),a=u*TAU;
      const z=2*v-1,r=Math.sqrt(1-z*z);
      let x=r*Math.cos(a),y=r*Math.sin(a),zz=z;
      switch(index){
        case 0:
          [x,y,zz]=CosmicGeometry.moon[i%CosmicGeometry.moon.length];
          x+=(u-.5)*.025;y+=(v-.5)*.025;zz+=(q-.5)*.025;break;
        case 1:{
          const f=1+.8*q*Math.pow(Math.sin(a*3),2);
          x*=f;y*=f;zz*=.7;break;
        }
        case 2:{
          const sign=i%2?1:-1;
          x=x*.46+sign*.66;y*=.46;zz*=.46;break;
        }
        case 3:
          if(i>4000){const rr=.72+q*.85;x=Math.cos(a)*rr;y=(v-.5)*.045;zz=Math.sin(a)*rr;}
          else{x*=.55;y*=.55;zz*=.55;}break;
        case 4:{
          const rr=Math.pow(q,.6)*1.5;
          x=Math.cos(a+rr*2)*rr;y=Math.sin(a+rr*2)*rr*.68;zz=z*.5;break;
        }
        case 5:{
          const p=CosmicGeometry.network.p[i%CosmicGeometry.network.p.length];
          x=p[0]+(u-.5)*.12;y=p[1]+(v-.5)*.12;zz=p[2]+(q-.5)*.12;break;
        }
        case 6:
          if(i>5000){const sign=i%2?1:-1;x=(u-.5)*q*.24;y=sign*(.2+q*1.5);zz=(v-.5)*q*.24;}
          else{x*=.35;y*=.35;zz*=.35;}break;
        case 7:{
          const rr=.12+Math.pow(q,.65)*1.45,theta=rr*4.6+(i%3)*TAU/3+(v-.5)*.65;
          x=rr*Math.cos(theta);y=(u-.5)*.12;zz=rr*Math.sin(theta);break;
        }
        case 8:
          if(i>3500){x=-q*2.1;y=(v-.5)*q*.65;zz=(u-.5)*q*.5;}
          else{x=x*.26+.65;y*=.26;zz*=.26;}break;
        case 9:
          x=(u-.5)*2.8;y=Math.sin(x*2.5)*.25+(v-.5)*.9;zz=Math.cos(x*2)*.4+(q-.5)*.15;break;
        case 10:{
          const rr=.55+q*.85;x=rr*Math.cos(a);y=(v-.5)*.07;zz=rr*Math.sin(a);break;
        }
        case 11:{
          const rr=.35+q*1.3;x*=rr;y*=rr;zz*=rr;break;
        }
      }
      out.push([x,y,zz,q]);
    }
    return out;
  }
  const models=specs.map((_,i)=>geometry(i));
  const sprites=new Map();
  const prepared=new Map();
  let paletteRevision=-1;
  function luminousRGB(rgb){
    const channels=rgb.split(",").map(Number);
    const peak=Math.max(...channels);
    if(!peak)return rgb;
    const gain=Math.max(1,220/peak);
    return channels.map(value=>Math.min(255,Math.round(value*gain))).join(",");
  }
  function prepare(count){
    const composition=window.PikoColorComposition;
    if(!composition?.revision)return null;
    if(paletteRevision!==composition.revision){
      sprites.clear();
      prepared.clear();
      paletteRevision=composition.revision;
    }
    if(!prepared.has(count)){
      const assigned=composition.allocate(count);
      prepared.set(count,{
        particles:assigned.map(color=>particleSprite(luminousRGB(color.rgb))),
        rgb:luminousRGB(assigned[0].rgb)
      });
    }
    return prepared.get(count);
  }
  function particleSprite(rgb){
    if(sprites.has(rgb))return sprites.get(rgb);
    const sprite=document.createElement("canvas");
    sprite.width=sprite.height=32;
    const g=sprite.getContext("2d");
    const glow=g.createRadialGradient(16,16,0,16,16,16);
    glow.addColorStop(0,`rgba(${rgb},.58)`);
    glow.addColorStop(.12,`rgba(${rgb},.46)`);
    glow.addColorStop(.28,`rgba(${rgb},.18)`);
    glow.addColorStop(.55,`rgba(${rgb},.035)`);
    glow.addColorStop(1,`rgba(${rgb},0)`);
    g.fillStyle=glow;
    g.fillRect(0,0,32,32);
    sprites.set(rgb,sprite);
    return sprite;
  }
  specs.forEach(spec=>particleSprite(spec[2]));
  function resize(){
    dpr=Math.min(devicePixelRatio||1,2);
    const rect=canvas.getBoundingClientRect();
    w=Math.round(rect.width*dpr);h=Math.round(rect.height*dpr);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  }
  function draw(voice,level){
    const i=voice.index,age=time-voice.born;
    const palette=prepare(models[i].length);
    const rgb=palette?.rgb||specs[i][2];
    const a=age*.095+i*.43,ca=Math.cos(a),sa=Math.sin(a);
    const tilt=(i===3||i===7||i===10)?.65:.18;
    const ct=Math.cos(tilt),st=Math.sin(tilt);
    const orbit=i*TAU/12;
    const spread=voice.spread;
    const cx=w*.5+Math.cos(orbit)*w*.19*spread;
    const cy=h*.5+Math.sin(orbit)*h*.19*spread;
    const extent=[1,1.8,1.15,1.6,1.5,1.25,1.7,1.6,2.1,1.55,1.4,2.4][i];
    const scale=Math.min(w,h)*(.37-.15*spread)/extent*(.88+.12*level);
    const grain=.85*dpr;
    c.save();c.globalCompositeOperation="source-over";
    const points=models[i];
    const stride=Math.max(1,Math.ceil(voices.size/2));
    const sprite=particleSprite(rgb);
    const spriteSize=4.5*dpr;
    const pulse=i===6?.75+.25*Math.pow(Math.max(0,Math.sin(age*5)),4):1;
    const buckets=Array.from({length:6},()=>[]);
    const luminosity=Math.max(0,Math.min(1,level));
    const haze=c.createRadialGradient(cx,cy,0,cx,cy,scale*extent*1.35);
    haze.addColorStop(0,`rgba(${rgb},${luminosity*.022})`);
    haze.addColorStop(.55,`rgba(${rgb},${luminosity*.008})`);
    haze.addColorStop(1,`rgba(${rgb},0)`);
    c.fillStyle=haze;
    c.fillRect(cx-scale*extent*1.35,cy-scale*extent*1.35,scale*extent*2.7,scale*extent*2.7);
    for(let j=0;j<points.length;j+=stride){
      let [x,y,z,q]=points[j];
      if(i===11){const expansion=1+Math.min(age,2)*.45;x*=expansion;y*=expansion;z*=expansion;}
      if(i===1){const f=1+.12*level*Math.sin(age*3+q*6);x*=f;y*=f;}
      if(i===9)y+=Math.sin(age*1.6+x*3)*.14;
      const xx=x*ca-z*sa,zz=x*sa+z*ca;
      const yy=y*ct-zz*st;
      const depth=Math.max(.2,Math.min(1,.6+zz*.25));
      const px=cx+xx*scale,py=cy+yy*scale;
      const bucket=Math.min(5,Math.floor(depth*6));
      buckets[bucket].push(px,py,palette?palette.particles[j]:sprite);
    }
    for(let b=0;b<buckets.length;b++){
      const positions=buckets[b];
      c.globalAlpha=luminosity*pulse*(.18+.045*b);
      for(let j=0;j<positions.length;j+=3){
        c.drawImage(positions[j+2],
          positions[j]-spriteSize*.5,
          positions[j+1]-spriteSize*.5,
          spriteSize,spriteSize);
      }
    }
    c.globalAlpha=1;
    if(i===5){
      const p=CosmicGeometry.network.p;
      c.strokeStyle=`rgba(${rgb},${level*.075})`;
      c.lineWidth=.6*dpr;c.beginPath();
      const project=([x,y,z])=>[cx+(x*ca-z*sa)*scale,cy+(y*ct-(x*sa+z*ca)*st)*scale];
      for(const [a,b] of CosmicGeometry.network.e){
        const p1=project(p[a]),p2=project(p[b]);
        c.moveTo(...p1);c.lineTo(...p2);
      }
      c.stroke();
    }
    c.restore();
  }

  function render(notes,now){
    time=now;
    resize();
    c.globalAlpha=1;
    c.globalCompositeOperation="source-over";
    c.fillStyle="#000";
    c.fillRect(0,0,w,h);
    const indices=new Set(notes.map(note=>note.token));
    for(const i of voices.keys()){
      if(!indices.has(i))voices.delete(i);
    }
    for(const note of notes){
      let voice=voices.get(note.token);
      if(!voice||voice.token!==note.token){
        voice={index:note.index,born:note.born,spread:0,token:note.token};
        voices.set(note.token,voice);
      }
    }
    for(const note of notes){
      const voice=voices.get(note.token);
      voice.spread+=((voices.size>1?1:0)-voice.spread)*.045;
      draw(voice,Math.max(0,Math.min(1,note.level)));
    }
  }
  return {render,reset:()=>voices.clear()};
}
window.PikoCosmic=Object.freeze({
  create,
  names:Object.freeze(specs.map(spec=>spec[1]))
});
})();
