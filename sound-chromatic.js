
(() => {
"use strict";
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const linear=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;};
const srgb=x=>Math.round(255*clamp(x<=.0031308?12.92*x:1.055*Math.max(0,x)**(1/2.4)-.055));
function lab(rgb){
 const [r,g,b]=rgb.map(linear);
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
 const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
 const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
 return [.2104542553*l+.793617785*m-.0040720468*s,
  1.9779984951*l-2.428592205*m+.4505937099*s,
  .0259040371*l+.7827717662*m-.808675766*s];
}
function css([L,a,b]){
 const l=(L+.3963377774*a+.2158037573*b)**3;
 const m=(L-.1055613458*a-.0638541728*b)**3;
 const s=(L-.0894841775*a-1.291485548*b)**3;
 return `rgb(${[
  4.0767416621*l-3.3077115913*m+.2309699292*s,
  -1.2684380046*l+2.6097574011*m-.3413193965*s,
  -.0041960863*l-.7034186147*m+1.707614701*s
 ].map(srgb).join(",")})`;
}
function random(seed){
 let x=seed>>>0;
 return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
}

const defaults=window.PikoChromaticDefaults;
let rules=structuredClone(defaults.rules.compositions);
let palettes=[],revisions=Array(12).fill(0),revision=0;
const TAU=Math.PI*2;
function normalize(p){
 if(p?.schema!=="piko.color_selection.v1"||!p.selected_colors?.length)throw Error("Invalid palette");
 return p.selected_colors.map(c=>{
  if(!/^#[0-9a-f]{6}$/i.test(c.hex))throw Error("Invalid color");
  const v=lab(c.hex.slice(1).match(/../g).map(x=>parseInt(x,16)));
  return {lab:v,hex:c.hex,weight:c.approx_share>0?c.approx_share:1,
   family:c.family||"unclassified",role:c.role||"",chroma:Math.hypot(v[1],v[2])};
 });
}
function configure(p,r,index){
 const colors=normalize(p);
 if(r?.compositions?.length!==12)throw Error("Invalid composition rules");
 if(index!==undefined&&(!Number.isInteger(index)||index<0||index>11))throw Error("Invalid key");
 rules=structuredClone(r.compositions);
 for(const i of index===undefined?Array.from({length:12},(_,i)=>i):[index]){
  palettes[i]=colors;revisions[i]++;
 }
 revision++;
}
configure(defaults.palette,defaults.rules);
function make(index){
 const rule=rules[index],r=random(rule.seed),pool=palettes[index];
 const sorted=[...pool].sort((a,b)=>a.lab[0]-b.lab[0]);
 const dark=sorted[0],light=sorted.at(-1);
 const accents=[...pool].sort((a,b)=>b.chroma-a.chroma).slice(0,Math.max(1,Math.ceil(pool.length/3)));
 const families=[...new Set(pool.map(c=>c.family))].map(f=>pool.filter(c=>c.family===f));
 const shapes=[];
 function pick(colors=pool){
  let x=r()*colors.reduce((s,c)=>s+c.weight,0);
  for(const c of colors){x-=c.weight;if(x<=0)return c;}
  return colors.at(-1);
 }
 function rank(t){return sorted[Math.min(sorted.length-1,Math.floor(clamp(t)*sorted.length))];}
 function add(kind,x,y,w,h,color,group=0,angle=0,extra={}){
  shapes.push({kind,x,y,w,h,base:color.lab,hex:color.hex,group,angle,
   phase:r()*TAU,response:.2+.8*r(),...extra});
 }
 function rect(x,y,w,h,c,g=0,a=0){add("rect",x,y,w,h,c,g,a);}
 function disc(x,y,w,h,c,g=0,a=0){add("disc",x,y,w,h,c,g,a);}
 function tri(x,y,w,h,c,g=0,a=0){add("triangle",x,y,w,h,c,g,a);}
 function grain(x,y,w,h,count,colors,g){
  for(let j=0;j<count;j++){
   const size=.0015+.017*Math.pow(r(),4);
   rect(x+(r()-.5)*w,y+(r()-.5)*h,size,size*(.3+r()*2),pick(colors),g);
  }
 }
 switch(index){
 case 0:{
  let x=0;
  const total=pool.reduce((s,c)=>s+c.weight,0);
  for(const [i,c] of [...pool].sort((a,b)=>b.weight-a.weight).entries()){
   const w=c.weight/total;
   rect(x+w/2,.5,w+.001,1,c,i);
   if(i%3===0)grain(x+w/2,.25+r()*.5,w*.8,.32,80,[c,...accents],i);
   x+=w;
  }
  break;
 }
 case 1:{
  let x=0,g=0;
  while(x<1){
   const w=Math.min(1-x,.004+.13*Math.pow(r(),3));
   const colors=families[g%families.length];
   rect(x+w/2,.5,w*.95,1,pick(colors),g);
   const count=4+Math.floor(85*Math.pow(r(),2));
   for(let j=0;j<count;j++){
    const h=.005+.22*Math.pow(r(),3);
    rect(x+w*(.15+r()*.7),r(),w*(.08+r()*.28),h,pick(colors),g);
   }
   x+=w;g++;
  }
  break;
 }
 case 2:{
  let y=1;
  const total=sorted.reduce((s,c)=>s+c.weight,0);
  sorted.forEach((c,i)=>{
   const h=c.weight/total;
   rect(.5,y-h/2,1,h+.001,c,i);
   let x=0;
   while(x<1){
    const w=.005+.16*Math.pow(r(),3);
    rect(x+w/2,y-h*(.1+r()*.8),w,h*.12,pick(sorted.slice(Math.max(0,i-2),i+1)),i);
    x+=w*1.2;
   }
   y-=h;
  });
  break;
 }
 case 3:{
  for(let g=0;g<11;g++){
   const x=-.15+g*.13,y=.78-g*.055;
   tri(x,y,.23+r()*.35,.7+r()*.4,rank(g/10),g,-.75);
   for(let j=0;j<90;j++){
    const t=r(),size=.004+.075*Math.pow(r(),3);
    tri(x+(t-.5)*.24,y+(t-.5)*.9,size,size*(1+r()*4),pick(g%3===0?accents:pool),g,-.75+(r()-.5)*.35);
   }
  }
  break;
 }
 case 4:{
  const centers=[[.36,.5,.65],[.78,.32,.27],[.78,.76,.19]];
  centers.forEach(([x,y,radius],g)=>{
   for(let j=0;j<36;j++){
    const t=1-j/36,rr=radius*t;
    add("ring",x,y,rr,rr,rank(1-t),g,0,{thickness:.25+r()*.7});
    const n=Math.floor(8+55*t);
    for(let k=0;k<n;k++){
     const a=k/n*TAU+j*.13;
     const s=.002+.012*Math.pow(r(),2);
     disc(x+Math.cos(a)*rr/2,y+Math.sin(a)*rr/2,s,s,pick(),g);
    }
   }
  });
  break;
 }
 case 5:{
  function tile(x,y,w,h,depth,g){
   if(depth>7||(depth>1&&r()<.21)){
    rect(x+w/2,y+h/2,w*.93,h*.93,pick(families[g%families.length]),g);
    return;
   }
   const t=.18+r()*.64;
   if(w>h||r()<.4){
    tile(x,y,w*t,h,depth+1,g);tile(x+w*t,y,w*(1-t),h,depth+1,g);
   }else{
    tile(x,y,w,h*t,depth+1,g);tile(x,y+h*t,w,h*(1-t),depth+1,g);
   }
  }
  for(let g=0;g<24;g++)tile(g%6/6,Math.floor(g/6)/4,1/6,1/4,0,g);
  break;
 }
 case 6:{
  for(let g=0;g<7;g++){
   const cx=.1+r()*.8,cy=.1+r()*.8;
   const a0=r()*TAU;
   for(let j=0;j<220;j++){
    const d=.025+.4*Math.pow(r(),2),a=a0+(r()-.5)*1.5;
    const s=.002+.055*Math.pow(r(),4);
    tri(cx+Math.cos(a)*d,cy+Math.sin(a)*d,s,s*(1+r()*5),
     pick(j%9===0?accents:pool),g,a,{});
    shapes.at(-1).origin=[cx,cy];
   }
  }
  break;
 }
 case 7:{
  for(let g=0;g<17;g++){
   const y=.035+g*.058,amp=.03+r()*.13,freq=1.2+r()*2;
   const width=.008+.047*Math.pow(r(),2);
   add("ribbon",.5,y,1,width,pick(families[g%families.length]),g,0,{amp,freq});
   for(let j=0;j<95;j++){
    const x=r(),s=.002+.012*Math.pow(r(),3);
    disc(x,y+amp*Math.sin(x*freq*TAU+g*.3)+(r()-.5)*width,s,s*.65,pick(),g);
   }
  }
  break;
 }
 case 8:{
  rect(.25,.5,.5,1,dark,0);
  rect(.76,.26,.45,.5,rank(.45),1);
  disc(.62,.67,.48,.48,rank(.75),2);
  tri(.88,.77,.24,.42,light,3,.2);
  rect(.22,.29,.26,.075,pick(accents),4,-.12);
  grain(.17,.72,.24,.44,650,sorted.slice(0,Math.max(1,sorted.length/2)),0);
  grain(.76,.24,.31,.16,280,accents,1);
  grain(.62,.67,.12,.12,120,pool,2);
  break;
 }
 case 9:{
  const n=Math.max(5,Math.min(12,families.length*3));
  for(let g=0;g<n;g++){
   const a=g*2.399963,rr=.12+.32*Math.sqrt(g/n);
   const x=.5+Math.cos(a)*rr,y=.5+Math.sin(a)*rr;
   const colors=families[g%families.length],size=.055+.16*Math.pow(r(),2);
   disc(x,y,size,size*.8,pick(colors),g);
   for(let j=0;j<160;j++){
    const a=r()*TAU,d=size*Math.sqrt(r())*.85;
    const s=.003+.027*Math.pow(r(),3);
    disc(x+Math.cos(a)*d,y+Math.sin(a)*d,s,s*(.6+r()*.6),pick(colors),g);
   }
  }
  break;
 }
 case 10:{
  for(let g=0;g<22;g++){
   const x=(g+.5)/22;
   rect(x,.5,.008+.035*Math.pow(r(),2),1.2,pick(),g,.32);
  }
  for(let g=0;g<26;g++){
   const y=(g+.5)/26;
   for(let j=0;j<22;j++){
    if((j+g)%2===0)continue;
    rect((j+.5)/22,y,.07,.009+.019*r(),pick(families[g%families.length]),22+g,-.32);
   }
  }
  for(let j=0;j<650;j++){
   const g=Math.floor(r()*22),y=r();
   rect((g+.5)/22-Math.sin(.32)*(y-.5),y,.002,.006+r()*.015,pick(),g,.32);
  }
  break;
 }
 case 11:{
  for(let g=0;g<16;g++){
   const x=r(),y=r(),size=.3+.65*r();
   add("halo",x,y,size,size*.75,pick(),g,0,{alpha:.3+.35*r()});
   for(let j=0;j<95;j++){
    const a=r()*TAU,d=size*.4*Math.pow(r(),2),s=.002+.014*Math.pow(r(),4);
    disc(x+Math.cos(a)*d,y+Math.sin(a)*d,s,s,pick(),g,0);
    shapes.at(-1).alpha=.08+.2*r();
   }
  }
  break;
 }
 }
 const composition=window.PikoColorComposition;
 if(composition?.revision){
  const assigned=composition.allocate(shapes.length);
  const converted=new Map(pool.map(c=>[c.hex,c.lab]));
  // Retain proportional bands in the two explicitly area-weighted styles.
  if(index!==0&&index!==2&&shapes.length>=pool.length){
   for(let i=0;i<shapes.length;i++){
    const color=assigned[i];
    shapes[i].hex=color.hex;
    shapes[i].base=converted.get(color.hex);
   }
  }
  // Ensure that every source color has a visible representative.
  const present=new Set(shapes.map(s=>s.hex));
  const missing=pool.filter(c=>!present.has(c.hex));
  for(let i=0;i<missing.length;i++){
   const color=missing[i],size=Math.max(.018,Math.min(.065,Math.sqrt(color.weight)*.25));
   disc(.08+.84*((i*.61803398875+.5)%1),.08+.84*((i*.41421356237+.5)%1),size,size,color,0);
  }
 }
 return {rule,shapes,dark:dark.lab,light:light.lab};
}
function create(canvas){
 const c=canvas.getContext("2d",{alpha:false});
 const paintings=new Map(),layers=new Map();
 let frame=0;
 function paint(p,n,now,ctx,w,h){
  const e=smooth(n.level),age=Math.max(0,now-n.born),i=n.index;
  const phase=String(n.phase||"").toLowerCase();
  const attack=phase==="attack",release=phase==="release";
  const pulse=Math.sin(age*2.2);
  ctx.setTransform(1,0,0,1,0,0);
  ctx.globalAlpha=1;
  ctx.fillStyle=css(mix([.025,0,0],p.dark,.55));
  ctx.fillRect(0,0,w,h);
  const unit=Math.min(w,h);
  for(const s of p.shapes){
   let x=s.x,y=s.y,sx=1,sy=1,a=s.angle,alpha=s.alpha??1;
   let tone=.62+.38*e;
   const wave=Math.sin(age*1.3+s.phase),g=s.group;
   switch(i){
    case 0:tone=.35+.65*e;alpha*=.6+.4*e;break;
    case 1:sx=.22+.78*e;sy=1+.025*wave*e;break;
    case 2:y=1-(1-y)*(.55+.45*e);sy=.45+.55*e;break;
    case 3:a+=(1-e)*.48*(g%2?1:-1);x+=(1-e)*.13*(g%2?1:-1);break;
    case 4:sx=sy=.25+.75*e;break;
    case 5:alpha*=clamp(e*1.8-s.response*.65);sx=sy=.75+.25*e;break;
    case 6:{
     const [ox,oy]=s.origin||[.5,.5],spread=.12+e*(attack?1.35:1);
     x=ox+(x-ox)*spread;y=oy+(y-oy)*spread;
     a+=e*wave*.24;break;
    }
    case 7:y+=Math.sin(x*8+age*1.6+g*.4)*.045*e;sy=.5+.5*e;break;
    case 8:x+=(g%2?1:-1)*(1-e)*.08;sx=.75+.25*e;break;
    case 9:sx=sy=.3+.7*e;x+=Math.cos(g*2.4)*e*.035;y+=Math.sin(g*2.4)*e*.035;break;
    case 10:x+=Math.sin(g*.8+age)*.035*e;y+=(g%2?1:-1)*.025*e;break;
    case 11:sx=sy=.6+.7*e;alpha*=e*(release?.65:1);tone=.45+.55*e;break;
   }
   if(alpha<.005)continue;
   const color=mix(p.dark,s.base,tone);
   ctx.globalAlpha=alpha;
   ctx.fillStyle=css(color);ctx.strokeStyle=ctx.fillStyle;
   ctx.save();
   ctx.translate(x*w,y*h);ctx.rotate(a);
   const ww=s.w*(["disc","ring","halo"].includes(s.kind)?unit:w)*sx;
   const hh=s.h*(["disc","ring","halo"].includes(s.kind)?unit:h)*sy;
   if(s.kind==="rect")ctx.fillRect(-ww/2,-hh/2,ww,hh);
   else if(s.kind==="triangle"){
    ctx.beginPath();ctx.moveTo(0,-hh/2);ctx.lineTo(ww/2,hh/2);ctx.lineTo(-ww/2,hh/2);ctx.closePath();ctx.fill();
   }else if(s.kind==="disc"||s.kind==="ring"){
    ctx.beginPath();ctx.ellipse(0,0,Math.max(.1,ww/2),Math.max(.1,hh/2),0,0,TAU);
    if(s.kind==="ring"){ctx.lineWidth=Math.max(.6,unit*.006*s.thickness);ctx.stroke();}else ctx.fill();
   }else if(s.kind==="ribbon"){
    ctx.beginPath();
    for(let j=0;j<=60;j++){
     const t=j/60,yy=Math.sin(t*s.freq*TAU+g*.3+age*.3*e)*s.amp*h;
     if(j===0)ctx.moveTo((t-.5)*w,yy);else ctx.lineTo((t-.5)*w,yy);
    }
    ctx.lineWidth=Math.max(1,hh);ctx.lineCap="round";ctx.stroke();
   }else if(s.kind==="halo"){
    ctx.scale(Math.max(.001,ww/2),Math.max(.001,hh/2));
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0,css(color));gradient.addColorStop(1,"transparent");
    ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);
   }
   ctx.restore();
  }
  ctx.globalAlpha=1;
 }
 function render(notes,now){
  const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;layers.clear();}
  c.globalAlpha=1;c.fillStyle="#000";c.fillRect(0,0,w,h);
  const active=notes.filter(n=>n.level>.0001),keys=new Set(active.map(n=>n.token));
  for(const key of layers.keys())if(!keys.has(key))layers.delete(key);
  frame++;
  const cadence=Math.max(1,Math.ceil(active.length/3));
  active.forEach((n,j)=>{
   const key=n.index;
   let p=paintings.get(key);
   if(!p||p.revision!==revisions[key]){
    p=make(key);p.revision=revisions[key];paintings.set(key,p);
   }
   let layer=layers.get(n.token);
   if(!layer||layer.revision!==p.revision){
    const surface=document.createElement("canvas");surface.width=w;surface.height=h;
    layer={surface,context:surface.getContext("2d",{alpha:false}),token:null,revision:p.revision};layers.set(n.token,layer);
   }
   if(layer.token!==n.token||(frame+j)%cadence===0){
    paint(p,n,now,layer.context,w,h);layer.token=n.token;
   }
   c.globalAlpha=smooth(n.level*2)/(j===0?1:Math.sqrt(j+1));
   c.drawImage(layer.surface,0,0);
  });
  c.globalAlpha=1;
 }
 return {render,reset:()=>{paintings.clear();layers.clear();frame=0;}};
}
window.PikoChromatic=Object.freeze({
 create,configure,get names(){return rules.map(r=>r.name);},
 get revision(){return revision;},
 inspect:index=>make(index).shapes.map(s=>({...s})),
 palette:index=>palettes[index].map(c=>({...c,lab:[...c.lab]}))
});
})();
