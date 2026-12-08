/* Piko Klee Color Families V2: three genuine synthesis families, not arbitrary six-pad groups. */
(() => {
  "use strict";
  const families=[
    {id:"event",name:"Electronic \u00b7 Triggered Sounds",color:"#A84D32",instruments:["sub", "acid", "fm", "pulse", "glitch", "bells", "rubber", "sparks", "laser", "bitcrusher", "mallets", "drums"],pigments:[["#dca2a2", "#cd3636", "#831a1a"], ["#c5887e", "#974031", "#4d1d15"], ["#d5a791", "#bd5d2f", "#703316"], ["#c29777", "#8f592f", "#452913"], ["#d18c86", "#b1362c", "#631a13"], ["#bc816a", "#82432a", "#381b0f"], ["#dab49c", "#c96d32", "#7d4018"], ["#c88685", "#9e3634", "#551917"], ["#d7a595", "#c15530", "#742e17"], ["#c08e73", "#8b4f2e", "#412312"], ["#d3938a", "#b53f2d", "#671f14"], ["#c49d7c", "#955f31", "#4b2e15"]]},
    {id:"continuous",name:"Atmospheric \u00b7 Continuous Sounds",color:"#327E91",instruments:["pad", "ocean", "wind", "magnetic", "circuit", "cloud", "gravity", "resonance", "aurora", "deep_space", "forest", "choir"],pigments:[["#94d2d1", "#35b6b3", "#1a6c6a"], ["#72b1b9", "#317781", "#133439"], ["#84b6cb", "#3082a5", "#154559"], ["#6b98b6", "#2e5b79", "#122736"], ["#79c3c7", "#2d9399", "#124a4d"], ["#5f9cb0", "#295c6c", "#122d36"], ["#8fb8d0", "#3483b0", "#184a66"], ["#79bdbc", "#338887", "#154040"], ["#87bdcd", "#318ea9", "#164e5e"], ["#689bb4", "#2c5e76", "#122a36"], ["#7dc1c8", "#2e919d", "#134b51"], ["#7099b9", "#305d7f", "#122737"]]},
    {id:"acoustic",name:"Acoustic \u00b7 Modeled Instruments",color:"#688557",instruments:["organ", "harp", "balalaika", "bamboo", "piano", "guitar", "violin", "cello", "guzheng", "erhu", "bowl", "kalimba"],pigments:[["#c3cfb0", "#8aaa5b", "#556c33"], ["#a0b98c", "#628545", "#304420"], ["#acc6a2", "#669d51", "#395c2c"], ["#8db586", "#4b7f41", "#223d1d"], ["#adc099", "#71934c", "#3d5227"], ["#8bae7b", "#4d733b", "#1f3117"], ["#b2ccac", "#67a756", "#3c6730"], ["#abbc92", "#708c48", "#3a4b23"], ["#b1c8a5", "#6da053", "#3f602d"], ["#8eb383", "#4e7b40", "#233a1b"], ["#aec29c", "#6f964d", "#3d5528"], ["#91b88a", "#4d8444", "#24421f"]]}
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
