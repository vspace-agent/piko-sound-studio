(() => {
  "use strict";
  let colors=[],revision=0;
  const allocations=new Map();
  function configure(palette){
    const source=palette.selected_colors;
    if(!source?.length)throw Error("Empty color composition");
    const weights=source.map(c=>Number.isFinite(c.approx_share)&&c.approx_share>=0?c.approx_share:1);
    const total=weights.reduce((a,b)=>a+b,0)||1;
    const mixed=weights.map(w=>(.35/source.length+.65*w/total)*(.35+1.65*Math.random()));
    const sum=mixed.reduce((a,b)=>a+b,0);
    colors=source.map((c,i)=>Object.freeze({
      ...c,source_share:weights[i],approx_share:mixed[i]/sum,
      rgb:c.hex.slice(1).match(/../g).map(x=>parseInt(x,16)).join(",")
    }));
    allocations.clear();
    revision++;
    return {...palette,selected_colors:colors.map(c=>({...c}))};
  }
  function allocate(count){
    if(!colors.length||!Number.isInteger(count)||count<1)return [];
    if(allocations.has(count))return allocations.get(count);
    const minimum=count>=colors.length?1:0;
    const remaining=count-minimum*colors.length;
    const quotas=colors.map((c,i)=>{
      const exact=c.approx_share*remaining;
      return {i,count:minimum+Math.floor(exact),remainder:exact-Math.floor(exact)};
    });
    let missing=count-quotas.reduce((s,q)=>s+q.count,0);
    const ranked=[...quotas].sort((a,b)=>b.remainder-a.remainder);
    for(let i=0;i<missing;i++)ranked[i%ranked.length].count++;
    const out=[];
    for(const q of quotas)for(let j=0;j<q.count;j++)out.push(colors[q.i]);
    for(let i=out.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [out[i],out[j]]=[out[j],out[i]];
    }
    const result=Object.freeze(out);
    if(allocations.size>=64)allocations.clear();
    allocations.set(count,result);
    return result;
  }
  window.PikoColorComposition=Object.freeze({
    configure,allocate,
    get revision(){return revision;},
    snapshot:()=>colors.map(c=>({...c}))
  });
})();
