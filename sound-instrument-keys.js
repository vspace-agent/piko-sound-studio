(() => {
  "use strict";
  const touchStrings=new Set(["harp","guitar","guzheng","balalaika","kalimba"]);
  const touchBowed=new Set(["violin","cello","erhu","bamboo"]);
  const touchKeyboard=new Set(["piano","organ"]);
  const touchRoots={sub:48,acid:48,rubber:48,cello:48,violin:60,erhu:60,bamboo:60,
    guitar:52,balalaika:55,guzheng:55,harp:60,kalimba:60};
  const touchNoteNames=["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"];
  function kind(mode,engine){
    return engine.isContinuous(mode)?"xy":mode==="drums"?"drums":
      touchBowed.has(mode)?"bow":touchStrings.has(mode)?"strings":
      touchKeyboard.has(mode)?"keys":"pads";
  }
  function base(mode){return touchRoots[mode]||60;}
  function noteName(pitch){
    return touchNoteNames[pitch%12]+(Math.floor(pitch/12)-1);
  }
  function layout(mode,engine){
    const type=kind(mode,engine),root=base(mode);
    const pentatonic=[0,2,4,7,9,12,14,16,19,21,24,26];
    const pads=[0,2,3,5,7,9,10,12,14,15,17,19];
    return Array.from({length:12},(_,i)=>{
      const x=i/11;
      let pitch=root+i,label,frequency,y=.5;
      if(type==="drums"){
        const hit=Math.floor(i/4),variant=i%4;
        pitch=[36,60,72][hit];
        y=[.85,.62,.38,.15][variant];
        label=["Kick","Snare","Hi-hat"][hit]+" "+(variant+1);
      }else if(type==="xy"){
        frequency=55*Math.pow(8,x);
        pitch=69+12*Math.log2(frequency/440);
        label=Math.round(frequency)+" Hz";
      }else{
        if(type==="strings")pitch=root+pentatonic[i];
        else if(type==="bow")pitch=root+Math.round(24*x);
        else if(type==="pads")pitch=root+pads[i];
        label=noteName(pitch);
      }
      return Object.freeze({id:mode+":"+i,index:i,type,pitch,x,y,label,
        frequency:frequency??440*Math.pow(2,(pitch-69)/12)});
    });
  }
  window.PikoInstrumentKeys=Object.freeze({kind,base,noteName,layout});
})();
