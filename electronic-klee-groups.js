/* Piko Klee Color Families V1 — visual metadata only; independent of synthesis and playback order. */
(() => {
  "use strict";
  const families = [
    {id:"ember",name:"Ember · Electronic Pulses",color:"#A84D32",instruments:["sub", "acid", "fm", "pulse", "glitch", "bells"],pigments:[["#d9a6a1", "#cb4135", "#83241c"], ["#c69c86", "#9e5834", "#582f19"], ["#d29a8f", "#b8452f", "#6e2517"], ["#c1997c", "#925a31", "#4c2d16"], ["#cf8b87", "#ae352d", "#651a15"], ["#bd8872", "#87482d", "#402013"]]},
    {id:"sun",name:"Sun · Electric Percussion",color:"#D39A35",instruments:["rubber", "sparks", "laser", "bitcrusher", "mallets", "drums"],pigments:[["#ead4bf", "#df964f", "#b56518"], ["#dacba1", "#cda634", "#856a1b"], ["#e3cbac", "#db953a", "#9e6315"], ["#d5cb96", "#c1a930", "#786818"], ["#e0c0a3", "#d98030", "#945014"], ["#d1bd8b", "#b58e2d", "#6b5216"]]},
    {id:"water",name:"Water · Flowing Atmospheres",color:"#327E91",instruments:["pad", "ocean", "wind", "magnetic", "circuit", "cloud"],pigments:[["#94cdd0", "#36adb3", "#1c686c"], ["#7ba7bb", "#346e88", "#173643"], ["#82bfc8", "#3091a0", "#175058"], ["#719bb6", "#305e7c", "#132a38"], ["#7ac2c4", "#2d9397", "#144d4f"], ["#669db1", "#2b5e71", "#10252e"]]},
    {id:"night",name:"Night · Cosmic Textures",color:"#796392",instruments:["gravity", "resonance", "aurora", "deep_space", "forest", "choir"],pigments:[["#c7c1d4", "#8371aa", "#544477"], ["#b6a6c1", "#7b5994", "#49335a"], ["#bcb2ca", "#7a61a0", "#4c3a67"], ["#b19dbb", "#78538b", "#442d50"], ["#b3abc5", "#6f5c9a", "#42365f"], ["#a694b5", "#694e81", "#382846"]]},
    {id:"forest",name:"Forest · Keys & Plucked Strings",color:"#688557",instruments:["organ", "harp", "balalaika", "bamboo", "piano", "guitar"],pigments:[["#bfcab2", "#82a261", "#52683a"], ["#a0b798", "#5e8550", "#324a2a"], ["#b0c0a3", "#719356", "#425731"], ["#95b18f", "#537b4a", "#294024"], ["#adbb9c", "#718b52", "#3f502c"], ["#91ab86", "#527244", "#26361f"]]},
    {id:"rose",name:"Rose · Bowed & Resonant Voices",color:"#B85D70",instruments:["violin", "cello", "guzheng", "erhu", "bowl", "kalimba"],pigments:[["#e6cfd8", "#c97392", "#a2385e"], ["#d3b5b8", "#b15c65", "#77353c"], ["#debfc7", "#c1607c", "#8f324c"], ["#cdabac", "#ac5254", "#6d3031"], ["#dab7c4", "#be587e", "#862f50"], ["#c7a2a7", "#a14e59", "#622c33"]]}
  ];
  const byInstrument = new Map();
  for (const family of families) {
    family.instruments.forEach((id,index) => {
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
