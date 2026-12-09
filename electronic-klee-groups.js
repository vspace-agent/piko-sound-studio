/* Piko Klee Color Families V2: three genuine synthesis families, not arbitrary six-pad groups. */
(() => {
  "use strict";
  const families=[
    {id:"event",name:"Electronic \u00b7 Triggered Sounds",color:"#B77538",instruments:["sub", "acid", "fm", "pulse", "glitch", "bells", "rubber", "sparks", "laser", "bitcrusher", "mallets", "drums"],pigments:[["#E7BF75", "#C68D39", "#674B32"], ["#E9B76A", "#BE6F35", "#744938"], ["#D5C7A7", "#A79C80", "#514E48"], ["#E4A65F", "#BA733B", "#69452E"], ["#E9C990", "#D99B51", "#73543C"], ["#D9B684", "#9B8C6E", "#4C5149"], ["#E4B26D", "#CB8547", "#724332"], ["#CFBBA0", "#A39B82", "#55544D"], ["#E8C07D", "#D09243", "#7B5033"], ["#D5B895", "#A7896D", "#51483F"], ["#E5AE67", "#BA7644", "#713E30"], ["#C5BA9E", "#9B9581", "#464945"]]},
    {id:"continuous",name:"Atmospheric \u00b7 Continuous Sounds",color:"#C77975",instruments:["pad", "ocean", "wind", "magnetic", "circuit", "cloud", "gravity", "resonance", "aurora", "deep_space", "forest", "choir"],pigments:[["#F2D2C9", "#E2A3A0", "#9C686A"], ["#EBD9D1", "#D99B91", "#8E676A"], ["#DEE4DD", "#AFC4C5", "#697E80"], ["#F0C9BB", "#E49D8B", "#9C655F"], ["#E4E7DF", "#B8C9C8", "#70878A"], ["#F1D8CC", "#DDA3A0", "#956C70"], ["#E9D5CF", "#CE8D8B", "#865D62"], ["#D8DFDC", "#A5BCBD", "#648286"], ["#F4D5C5", "#E2A58B", "#9B746C"], ["#DEE6DF", "#A8C6C5", "#668385"], ["#EFCAC4", "#CF8988", "#8E6269"], ["#E2E5DD", "#B8C7BE", "#6E8580"]]},
    {id:"acoustic",name:"Acoustic \u00b7 Modeled Instruments",color:"#6B9E99",instruments:["organ", "harp", "balalaika", "bamboo", "piano", "guitar", "violin", "cello", "guzheng", "erhu", "bowl", "kalimba"],pigments:[["#C7DED0", "#91BFB8", "#527C7B"], ["#B6D7CF", "#84ADA9", "#456F75"], ["#D6E4D7", "#A9C6A9", "#65886D"], ["#BFDDD8", "#8CBFC0", "#4B8387"], ["#D9E5D4", "#B4C9AD", "#748C71"], ["#BCD6CF", "#8FAFA5", "#517B77"], ["#C8E1D9", "#91C4B9", "#4C8680"], ["#D7E2D6", "#A5BCAA", "#698779"], ["#B9D7D6", "#8BB6B8", "#4A7881"], ["#E2E9DC", "#BCCDB8", "#799387"], ["#C7DCD1", "#9CBFB3", "#5D8480"], ["#D2E5DA", "#AACCC0", "#628B88"]]}
  ];
  const byInstrument=new Map();
  for(const family of families) {
    family.instruments.forEach((id,index)=>{
      if(byInstrument.has(id))throw Error("Duplicate visual instrument identity: "+id);
      byInstrument.set(id,{family,colors:family.pigments[index]});
    });
    Object.freeze(family.instruments);
    family.pigments.forEach(Object.freeze);
    Object.freeze(family.pigments);
    Object.freeze(family);
  }
  window.PikoColorFamilies=Object.freeze({
    groups:Object.freeze(families),
    forInstrument(id){return byInstrument.get(id)||null;}
  });
})();
