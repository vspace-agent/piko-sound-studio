/* Piko Klee Color Families V2: three genuine synthesis families, not arbitrary six-pad groups. */
(() => {
  "use strict";
  const families=[
    {id:"event",name:"Electronic \u00b7 Triggered Sounds",color:"#B77538",instruments:["sub", "acid", "fm", "pulse", "glitch", "bells", "rubber", "sparks", "laser", "bitcrusher", "mallets", "drums"],pigments:[["#E7BF75", "#C68D39", "#674B32"], ["#E9B76A", "#BE6F35", "#744938"], ["#D5C7A7", "#A79C80", "#514E48"], ["#E4A65F", "#BA733B", "#69452E"], ["#E9C990", "#D99B51", "#73543C"], ["#D9B684", "#9B8C6E", "#4C5149"], ["#E4B26D", "#CB8547", "#724332"], ["#CFBBA0", "#A39B82", "#55544D"], ["#E8C07D", "#D09243", "#7B5033"], ["#D5B895", "#A7896D", "#51483F"], ["#E5AE67", "#BA7644", "#713E30"], ["#C5BA9E", "#9B9581", "#464945"]]},
    {id:"continuous",name:"Atmospheric \u00b7 Continuous Sounds",color:"#C77975",instruments:["pad", "ocean", "wind", "magnetic", "circuit", "cloud", "gravity", "resonance", "aurora", "deep_space", "forest", "choir"],pigments:[["#F2D2C9", "#E2A3A0", "#9C686A"], ["#EBD9D1", "#D99B91", "#8E676A"], ["#DEE4DD", "#AFC4C5", "#697E80"], ["#F0C9BB", "#E49D8B", "#9C655F"], ["#E4E7DF", "#B8C9C8", "#70878A"], ["#F1D8CC", "#DDA3A0", "#956C70"], ["#E9D5CF", "#CE8D8B", "#865D62"], ["#D8DFDC", "#A5BCBD", "#648286"], ["#F4D5C5", "#E2A58B", "#9B746C"], ["#DEE6DF", "#A8C6C5", "#668385"], ["#EFCAC4", "#CF8988", "#8E6269"], ["#E2E5DD", "#B8C7BE", "#6E8580"]]},
    {id:"acoustic",name:"Acoustic \u00b7 Modeled Instruments",color:"#6B9E99",instruments:["organ", "harp", "balalaika", "bamboo", "piano", "guitar", "violin", "cello", "guzheng", "erhu", "bowl", "kalimba"],pigments:[["#C7DED0", "#91BFB8", "#527C7B"], ["#B6D7CF", "#84ADA9", "#456F75"], ["#D6E4D7", "#A9C6A9", "#65886D"], ["#BFDDD8", "#8CBFC0", "#4B8387"], ["#D9E5D4", "#B4C9AD", "#748C71"], ["#BCD6CF", "#8FAFA5", "#517B77"], ["#C8E1D9", "#91C4B9", "#4C8680"], ["#D7E2D6", "#A5BCAA", "#698779"], ["#B9D7D6", "#8BB6B8", "#4A7881"], ["#E2E9DC", "#BCCDB8", "#799387"], ["#C7DCD1", "#9CBFB3", "#5D8480"], ["#D2E5DA", "#AACCC0", "#628B88"]]}
  ];
  // Hand-composed mark-making inspired by the three painting fragments.
  // Each object belongs to one sound pad, rather than a repeating family-wide skin.
  // The atmospheric cool-gray panels deliberately carry coral/ochre pigment dots.
  const texturePlans={
    event:[
      [12,14,3,4,34,"#774E36B8","#E2A34FAD",19,35],
      [14,12,4,3,29,"#6C533DB3","#DDBB82AA",29,42],
      [11,15,2,4,43,"#414A49BA","#C58C54A6",37,33],
      [16,13,3,3,27,"#824934B8","#E8C06DA0",23,51],
      [13,16,4,5,39,"#97612FBA","#D27342A5",32,30],
      [15,11,3,4,47,"#47514EC2","#D6A461B0",43,43],
      [12,13,2,3,31,"#965630BD","#E8BA75B8",26,39],
      [16,15,5,4,41,"#525451C8","#D19B62B3",35,54],
      [11,14,3,5,36,"#B17037BB","#E9B169AA",45,36],
      [14,16,4,4,52,"#494641C8","#BE8758BC",28,46],
      [13,12,2,5,24,"#AA663CBB","#E5BD75AA",39,40],
      [15,14,5,3,49,"#55534AC5","#DEAE69B5",33,57]
    ],
    continuous:[
      [12,12,3,3,37,"#B66367B2","#F6C8A6A8",26,43],
      [14,13,4,3,44,"#A76E70BF","#E7AE85BB",39,35],
      [11,15,2,4,30,"#758C91AF","#CE705EC8",31,41],
      [16,12,3,4,51,"#B86F68B6","#E7C3A6B0",41,53],
      [13,15,4,4,35,"#748F93B8","#D87958C9",24,35],
      [12,16,3,5,46,"#BD7077B4","#E5B17CBB",37,47],
      [15,13,4,3,29,"#A95D67C0","#E6A78BC0",43,40],
      [11,14,3,4,41,"#71868BB6","#D67457D0",30,51],
      [14,12,2,3,34,"#C07D67B5","#E6B28BBB",36,42],
      [16,15,4,5,53,"#6D8790C1","#C66F56D2",42,32],
      [12,13,3,3,27,"#B66B74C3","#F0B894B2",28,47],
      [13,16,4,4,47,"#778987BE","#D47C5ACD",35,38]
    ],
    acoustic:[
      [12,15,3,4,35,"#5B8E88AD","#B9C9A99A",28,47],
      [14,12,4,3,43,"#477E81B6","#C8C9A6A1",36,38],
      [11,16,3,5,30,"#778F72AD","#E0D9B6A3",26,54],
      [15,13,2,4,48,"#448887B0","#BDD8C6A7",41,43],
      [13,15,4,4,37,"#859477B7","#D9D3A6A4",33,35],
      [16,12,3,3,53,"#59837BAD","#D0CBB2A7",45,49],
      [12,14,2,5,28,"#4F9288BB","#D1DBC0A0",31,40],
      [15,16,4,4,45,"#688E7AAD","#E3DBB6A7",39,55],
      [11,13,3,3,33,"#568B90BA","#C6D9C6A6",25,38],
      [14,15,5,4,50,"#8A9D89AE","#E6DDBC9D",44,48],
      [13,12,3,5,39,"#57857FB8","#D4D6BAA8",34,44],
      [16,14,4,3,46,"#6F9185BA","#D4DEC7A2",41,51]
    ]
  };
  for(const family of families) {
    family.textures=texturePlans[family.id].map(
      ([x,y,dx,dy,angle,ink,warm,split,shift],index)=>Object.freeze({
        spacingX:x+"px",spacingY:y+"px",
        dotWidth:dx+"px",dotHeight:dy+"px",
        angle:angle+"deg",ink,warm,
        split:split+"%",shift:shift+"%",
        warmDotWidth:(index%3===0?2.8:2.1)+"px",
        warmDotHeight:(index%4===0?3.3:2.5)+"px",
        offsetX:(2+index%5)+"px",
        offsetY:(3+(index*3)%7)+"px"
      })
    );
    Object.freeze(family.textures);
  }
  const byInstrument=new Map();
  for(const family of families) {
    family.instruments.forEach((id,index)=>{
      if(byInstrument.has(id))throw Error("Duplicate visual instrument identity: "+id);
      byInstrument.set(id,{family,colors:family.pigments[index],
        texture:family.textures[index]});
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
