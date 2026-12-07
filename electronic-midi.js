"use strict";

window.parseElectronicMidi = function parseElectronicMidi(buffer) {
  const bytes = new Uint8Array(buffer);
  if (!bytes.length || bytes.length > 1000000)
    throw new Error("MIDI file must be between 1 byte and 1 MB");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 0, limit = bytes.length;
  const requireBytes = n => {
    if (pos + n > limit) throw new Error("Truncated MIDI data");
  };
  const u8 = () => { requireBytes(1); return bytes[pos++]; };
  const u16 = () => { requireBytes(2); const n=view.getUint16(pos); pos+=2; return n; };
  const u32 = () => { requireBytes(4); const n=view.getUint32(pos); pos+=4; return n; };
  const text = n => {
    requireBytes(n);
    const value = new TextDecoder().decode(bytes.subarray(pos,pos+n));
    pos += n;
    return value;
  };
  const skip = n => { requireBytes(n); pos+=n; };
  const vlq = () => {
    let n=0;
    for(let i=0;i<4;i++) {
      const b=u8();
      n=n*128+(b&127);
      if (!(b&128)) return n;
    }
    throw new Error("Invalid MIDI variable-length value");
  };
  if(text(4)!=="MThd") throw new Error("Expected a Standard MIDI File");
  const headerLength=u32();
  if(headerLength<6) throw new Error("Invalid MIDI header");
  const format=u16(), trackCount=u16(), division=u16();
  if(format>1 || !trackCount || trackCount>128 || (format===0 && trackCount!==1))
    throw new Error("Only Standard MIDI formats 0 and 1 with up to 128 tracks are supported");
  if(!division || division&0x8000)
    throw new Error("SMPTE MIDI timing is not supported");
  skip(headerLength-6);

  const tempos=[{tick:0,tempo:500000}];
  const groups=[];
  let eventCount=0, noteCount=0;

  for(let track=0;track<trackCount;track++) {
    if(text(4)!=="MTrk") throw new Error("Missing MIDI track");
    const length=u32();
    requireBytes(length);
    const end=pos+length;
    limit=end;
    let tick=0, running=0, name="";
    const programs=new Uint8Array(16);
    const active=new Map();
    const parts=new Map();

    while(pos<end) {
      if(++eventCount>200000) throw new Error("MIDI contains too many events");
      tick+=vlq();
      if(tick>0x7fffffff) throw new Error("MIDI tick limit exceeded");
      let status=u8();
      if(status<128) {
        if(!running) throw new Error("Invalid MIDI running status");
        pos--;
        status=running;
      }
      if(status===255) {
        const type=u8(), size=vlq();
        requireBytes(size);
        if(type===81) {
          if(size!==3) throw new Error("Invalid MIDI tempo");
          const tempo=u8()*65536+u8()*256+u8();
          if(!tempo) throw new Error("Invalid MIDI tempo");
          tempos.push({tick,tempo});
        } else if(type===3) {
          name=text(size).trim().slice(0,70);
        } else {
          skip(size);
        }
        if(type===47) break;
        continue;
      }
      if(status===240 || status===247) {
        running=0;
        skip(vlq());
        continue;
      }
      if(status<128 || status>=240) throw new Error("Unsupported MIDI event");
      running=status;
      const type=status&240, channel=status&15;
      const a=u8(), b=(type===192||type===208)?0:u8();
      if(a>127 || b>127) throw new Error("Invalid MIDI channel data");
      if(type===192) {
        programs[channel]=a;
        continue;
      }
      if(channel===9) continue;
      const key=channel*128+a;
      if(type===144 && b>0) {
        if(++noteCount>5000) throw new Error("MIDI exceeds the 5,000-note limit");
        if(!active.has(key)) active.set(key,[]);
        active.get(key).push({tick,velocity:b,program:programs[channel]});
      } else if(type===128 || (type===144 && b===0)) {
        const pending=active.get(key)||[];
        const remaining=[];
        for(const note of pending) {
          if(note.tick===tick) {
            remaining.push(note);
            continue;
          }
          const partKey=channel*128+note.program;
          if(!parts.has(partKey)) parts.set(partKey,{program:note.program,notes:[]});
          parts.get(partKey).notes.push({
            startTick:note.tick,endTick:tick,pitch:a,velocity:note.velocity
          });
        }
        if(remaining.length) active.set(key,remaining);
        else active.delete(key);
      }
    }
    pos=end;
    limit=bytes.length;
    for(const part of parts.values()) {
      if(groups.length>=32) throw new Error("MIDI contains too many instrument parts");
      groups.push({...part,name});
    }
  }

  tempos.sort((a,b)=>a.tick-b.tick);
  const timeline=[];
  let lastTick=0, seconds=0, tempo=500000;
  for(const entry of tempos) {
    seconds+=(entry.tick-lastTick)*tempo/(division*1000000);
    timeline.push({tick:entry.tick,seconds,tempo:entry.tempo});
    lastTick=entry.tick;
    tempo=entry.tempo;
  }
  function time(tick) {
    let lo=0,hi=timeline.length;
    while(lo+1<hi) {
      const mid=(lo+hi)>>1;
      if(timeline[mid].tick<=tick) lo=mid;
      else hi=mid;
    }
    const e=timeline[lo];
    return e.seconds+(tick-e.tick)*e.tempo/(division*1000000);
  }
  let total=0;
  const parts=groups.map((part,index)=>{
    const notes=part.notes.map(n=>{
      const start=time(n.startTick),end=time(n.endTick);
      if(!Number.isFinite(end)||start<0||end<=start||end>180)
        throw new Error("MIDI note timing must fit within 180 seconds");
      const roundedStart=Number(start.toFixed(5)),roundedEnd=Number(end.toFixed(5));
      if(roundedEnd<=roundedStart) throw new Error("MIDI note is too short");
      return {start:roundedStart,end:roundedEnd,pitch:n.pitch,velocity:n.velocity};
    }).sort((a,b)=>a.start-b.start||a.pitch-b.pitch||a.end-b.end);
    total+=notes.length;
    return {index,name:part.name||`Instrument ${index+1}`,program:part.program,
      notes,duration:Math.max(...notes.map(n=>n.end))};
  });
  if(!parts.length) throw new Error("MIDI contains no pitched instrument notes");
  return {parts,total_notes:total,duration:Math.max(...parts.map(p=>p.duration))};
};
