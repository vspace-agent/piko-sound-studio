
(() => {
  "use strict";
  const TAU=Math.PI*2;
  const specs=[
    ["Peony",["255,115,145","255,190,205"],420,.95,1.8,.025],
    ["Chrysanthemum",["255,202,115","255,235,185"],540,1,2.4,.15],
    ["Golden Willow",["235,183,85","255,222,145"],380,.85,4.2,.35],
    ["Palm Tree",["255,190,90","255,235,170"],300,1,3.2,.24],
    ["Dahlia",["195,145,255","255,155,205"],190,1.1,2.5,.07],
    ["Brocade Crown",["255,211,125","230,169,72"],620,.95,3.8,.28],
    ["Silver Strobe",["205,225,245","245,245,255"],360,.95,2.6,.06],
    ["Spider",["255,170,85","255,220,140"],220,1.2,1.9,.18],
    ["Horsetail",["155,205,255","205,230,255"],380,.65,3.5,.32],
    ["Falling Leaves",["155,230,175","255,190,125"],210,.75,3.8,.09],
    ["Ring Shell",["135,195,255","205,165,255"],360,1.05,2.7,.06],
    ["Kamuro",["245,195,105","255,230,160"],720,.8,4.8,.38]
  ];
  function random(seed){
    let x=seed>>>0;
    return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
  }
  function shell(index,seed){
    const r=random(seed),spec=specs[index],stars=[];
    for(let j=0;j<spec[2]*20;j++){
      let a=r()*TAU,z=r()*2-1;
      let radial=Math.sqrt(1-z*z);
      let vx=Math.cos(a)*radial,vy=Math.sin(a)*radial;
      let speed=spec[3]*(.84+r()*.24);
      if(index===3){
        a=Math.round(a/TAU*9)*TAU/9+(r()-.5)*.11;
        vx=Math.cos(a)*(.65+r()*.35);
        vy=Math.sin(a)*.75-.25;
      }
      if(index===4)speed*=.75+r()*.4;
      if(index===7){
        a=Math.round(a/TAU*13)*TAU/13+(r()-.5)*.065;
        vx=Math.cos(a);vy=Math.sin(a);
        speed*=.65+r()*.35;
      }
      if(index===8){
        a=r()*TAU;
        const arc=.72+r()*.28;
        vx=Math.cos(a)*arc*.95;
        vy=Math.sin(a)*arc*.85-.42;
        speed*=.85+r()*.3;
      }
      if(index===9)speed*=.45+r()*.65;
      if(index===10){
        a=j/(spec[2]*20)*TAU+(r()-.5)*.018;
        vx=Math.cos(a);vy=Math.sin(a)*.78;
        speed=spec[3]*(.97+r()*.06);
      }
      const rank=r();
      stars.push({
        vx:vx*speed,vy:vy*speed,
        life:spec[4]*(.7+r()*.3),
        color:spec[1][r()<.72?0:1],
        phase:r()*TAU,weight:.45+r()*.55,
        layer:rank<.60?0:rank<.85?1:rank<.95?2:3,
        flicker:5+r()*19,
        grain:.65+r()*.7,
        trailRank:r(),
        trail:spec[5]*(.7+r()*.6)
      });
    }
    return stars;
  }

  function create(canvas){
    const c=canvas.getContext("2d",{alpha:false});
    const bursts=new Map();
    const sprites=new Map();
    let serial=0;
    const prepared=new Map();
    let paletteRevision=-1;
    function prepare(count){
      const composition=window.PikoColorComposition;
      if(!composition?.revision)return null;
      if(paletteRevision!==composition.revision){
        sprites.clear();
        prepared.clear();
        paletteRevision=composition.revision;
      }
      if(!prepared.has(count)){
        prepared.set(count,composition.allocate(count).map(color=>sprite(color.rgb)));
      }
      return prepared.get(count);
    }
    function sprite(rgb){
      if(sprites.has(rgb))return sprites.get(rgb);
      const s=document.createElement("canvas");
      s.width=s.height=24;
      const g=s.getContext("2d");
      const glow=g.createRadialGradient(12,12,0,12,12,12);
      glow.addColorStop(0,`rgba(${rgb},.95)`);
      glow.addColorStop(.15,`rgba(${rgb},.75)`);
      glow.addColorStop(.38,`rgba(${rgb},.16)`);
      glow.addColorStop(1,`rgba(${rgb},0)`);
      g.fillStyle=glow;g.fillRect(0,0,24,24);
      sprites.set(rgb,s);
      return s;
    }
    function position(p,t,index){
      const drag=index===7?1.15:index===8?1.1:1.35;
      const travel=(1-Math.exp(-drag*t))/drag;
      const gravity=index===8?.12:index===2||index===11?.11:.065;
      return [
        p.vx*travel+(index===9?Math.sin(t*5+p.phase)*.025*t:0),
        p.vy*travel+gravity*t*t
      ];
    }
    function render(notes,now){
      const dpr=Math.min(devicePixelRatio||1,2);
      const rect=canvas.getBoundingClientRect();
      const w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);
      if(canvas.width!==w||canvas.height!==h){
        canvas.width=w;canvas.height=h;
      }
      c.globalAlpha=1;c.globalCompositeOperation="source-over";
      c.fillStyle="#000";c.fillRect(0,0,w,h);
      const current=new Set(notes.map(n=>n.token));
      for(const i of bursts.keys())if(!current.has(i))bursts.delete(i);
      for(const note of notes){
        const i=note.index,spec=specs[i];
        let b=bursts.get(note.token);
        if(!b||b.token!==note.token){
          b={token:note.token,born:note.born,
            stars:shell(i,++serial*7919+i*101),spread:0};
          bursts.set(note.token,b);
        }
        b.spread+=((notes.length>1?1:0)-b.spread)*.045;
        const age=Math.max(0,now-b.born);
        const level=Math.max(0,Math.min(1,note.level));
        const orbit=i*TAU/12;
        const cx=w*.5+Math.cos(orbit)*w*.22*b.spread;
        const cy=h*(i===8?.46:.49)+Math.sin(orbit)*h*.13*b.spread;
        // Fit the complete particle lifetime, including descending tails.
        if(!b.bounds){
          let left=0,right=0,top=0,bottom=0;
          for(const p of b.stars){
            for(let k=0;k<=64;k++){
              const t=p.life*k/64;
              const [x,y]=position(p,t,i);
              left=Math.min(left,x);right=Math.max(right,x);
              top=Math.min(top,y);bottom=Math.max(bottom,y);
            }
          }
          b.bounds={left,right,top,bottom};
        }
        const {left,right,top,bottom}=b.bounds;
        const margin=16*dpr;
        const scale=Math.max(0,Math.min(
          (cx-margin)/Math.max(.01,-left),
          (w-cx-margin)/Math.max(.01,right),
          (cy-margin)/Math.max(.01,-top),
          (h-cy-margin)/Math.max(.01,bottom)
        ))*(1-.40*b.spread);
        const stride=Math.max(1,Math.ceil(notes.length*1.5)-1);
        const assigned=prepare(b.stars.length);
        const launch=.16;
        if(age<launch){
          const y=cy+(h*.83-cy)*(1-age/launch);
          c.globalAlpha=level*.8;
          c.drawImage((assigned?.[0]||sprite(spec[1][0])),cx-4*dpr,y-4*dpr,8*dpr,8*dpr);
          continue;
        }
        const t=age-launch;
        for(let j=0;j<b.stars.length;j+=stride){
          const p=b.stars[j];
          const particle=assigned?.[j]||sprite(p.color);
          if(t>p.life)continue;
          const fade=Math.pow(Math.max(0,1-t/p.life),.85);
          const twinkle=i===6?
            .12+.88*Math.pow(Math.max(0,Math.sin(t*17+p.phase)),5):
            .76+.24*Math.sin(t*9+p.phase);
          const shimmer=.48+.52*Math.pow(.5+.5*Math.sin(t*p.flicker+p.phase),3);
          const layerGain=[.42,.76,1.05,1.65][p.layer];
          const alpha=level*fade*p.weight*twinkle*layerGain*
            (p.layer===3?.35+.65*Math.pow(.5+.5*Math.sin(t*p.flicker+p.phase),4):p.layer===2?shimmer:1);
          const [x,y]=position(p,t,i);
          const px=cx+x*scale,py=cy+y*scale;
          if(p.trail>.04&&p.layer!==0&&p.trailRank<(p.layer===3?1:p.layer===2?.35:.10)&&(notes.length<=3||p.layer>=2)){
            const steps=notes.length>3?3:i===2||i===5||i===8||i===11?10:6;
            for(let k=steps;k>=1;k--){
              const previous=t-p.trail*k/steps;
              if(previous<0)continue;
              const [tx,ty]=position(p,previous,i);
              const size=([0,2.5,3.8,5.0][p.layer]-1.3*k/steps)*p.grain*dpr;
              c.globalAlpha=Math.min(1,alpha*.48*(1-k/(steps+1)));
              c.drawImage(particle,cx+tx*scale-size/2,
                cy+ty*scale-size/2,size,size);
            }
          }
          const size=([3.2,5.2,8.5,12.0][p.layer])*p.grain*dpr;
          c.globalAlpha=Math.min(1,alpha);
          c.drawImage(particle,px-size/2,py-size/2,size,size);
        }
      }
      c.globalAlpha=1;
    }
    return {render,reset:()=>bursts.clear()};
  }
  window.PikoFireworks=Object.freeze({
    create,names:Object.freeze(specs.map(s=>s[0]))
  });
})();
