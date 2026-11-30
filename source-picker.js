/* Shared Piko source selection: collection, narrative search, saved audio and local files. */
window.createPikoSourcePicker = function(onSource){
 const $=id=>document.getElementById(id);
 const PIKO_API="https://audioeditcloud.vercel.app";
function validLibraryURL(url){
  try {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname);
    if(u.origin !== "https://raw.githubusercontent.com" ||
       u.search || u.hash || u.username || u.password ||
       /%2f|%5c/i.test(u.pathname) ||
       /(?:^|\/)(?:\.|\.\.)(?:\/|$)/.test(decodeURIComponent(url))) return false;
    return /^\/asopozala-prog\/(?:mushroom-audio-narrative-library(?:-(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))?\/main\/[A-Za-z0-9_./-]+\.flac|Piko_Sound_Studio\/main\/(?:projects\/[A-Za-z0-9][A-Za-z0-9 _-]{0,79}\/)?(?:uploads|processed)\/[A-Za-z0-9 _-]+\.(?:wav|mp3|flac|webm|ogg|m4a|aac|mp4))$/.test(path);
  } catch { return false; }
}

const vocabulary = {
  style: {
    jazz: ['jazz', 'swing'], classical: ['classical', 'orchestral'],
    chamber: ['chamber'], ambient: ['ambient', 'atmospheric']
  },
  instrument: {
    saxophone: ['saxophone', 'sax'], piano: ['piano'],
    cello: ['cello', 'cellos'], violin: ['violin', 'violins'],
    guitar: ['guitar'], bass: ['bass'], drums: ['drums', 'percussion']
  },
  mood: {
    gentle: ['gentle', 'delicate'], playful: ['playful'],
    warm: ['warm'], tense: ['tense', 'tension'],
    romantic: ['romantic']
  }
};

function containsWord(text, word) {
  return new RegExp('(?:^|[^a-z])' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:$|[^a-z])', 'i').test(text);
}

function matchesFilter(prompt, category, selected) {
  if (!selected) return true;
  return (vocabulary[category][selected] || []).some(word => containsWord(prompt, word));
}

function sceneBPM(prompt) {
  const match = prompt.match(/\b(\d{2,3})\s*BPM\b/i);
  return match ? Number(match[1]) : null;
}


let batches=[];
let archiveStories=null;
let matchingScenes=[];
let collectionPromise=null;
let archivePromise=null;
let sourceRevision=0;

function fillOptions(id,items,placeholder){
 const select=$(id);
 select.replaceChildren(new Option(placeholder,''));
 for(const item of items)select.add(new Option(item.label,item.value));
}

function resetRecording(){
 fillOptions('file',[],'Choose recording');
 $('localFile').value='';
 onSource(null);
}

function showPrompt(id,text){
 $(id).textContent=text||'';
 $(id).hidden=!text;
}

function recordingOptions(recordings){
 fillOptions('file',recordings.filter(r=>validLibraryURL(r.url)).map((r,i)=>({
  label:`${i+1} · ${r.label||r.path?.split('/').pop()||'Recording'}`,
  value:r.url
 })),'Choose recording');
}

function themeKey(batch){return batch.theme||`untitled:${batch.id}`;}

function renderThemes(){
 const terms=$('themeQuery').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
 const themes=[...new Set(batches.map(themeKey))].sort();
 fillOptions('themeSelect',themes.filter(theme=>
  terms.every(term=>theme.replaceAll('_',' ').toLowerCase().includes(term))
 ).map(theme=>({label:theme.replaceAll('_',' '),value:theme})),'Choose batch theme');
 fillOptions('batchSelect',[],'Choose collection batch');
 fillOptions('trackSelect',[],'Choose prompt / track');
 showPrompt('promptPreview','');
 resetRecording();
}

async function loadCollection(){
 if(!collectionPromise){
  collectionPromise=fetch(PIKO_API+'/api/audio/batches')
   .then(response=>{
    if(!response.ok)throw Error('Collection unavailable.');
    return response.json();
   }).then(result=>{
    if(!Array.isArray(result.batches))throw Error('Invalid collection.');
    batches=result.batches;
   }).catch(error=>{collectionPromise=null;throw error;});
 }
 await collectionPromise;
}

$('themeQuery').addEventListener('input',renderThemes);

$('themeSelect').addEventListener('change',()=>{
 fillOptions('batchSelect',batches.map((batch,index)=>({batch,index}))
  .filter(item=>themeKey(item.batch)===$('themeSelect').value)
  .map(({batch,index})=>({
   label:`${batch.route||''} · ${batch.id} · ${batch.recording_count} recordings`,
   value:String(index)
  })),'Choose collection batch');
 fillOptions('trackSelect',[],'Choose prompt / track');
 showPrompt('promptPreview','');
 resetRecording();
});

function currentBatch(){
 return $('batchSelect').value===''?null:batches[Number($('batchSelect').value)];
}

$('batchSelect').addEventListener('change',()=>{
 const batch=currentBatch();
 fillOptions('trackSelect',(batch?.tracks||[]).map((track,index)=>({
  label:track.name.replaceAll('_',' '),value:String(index)
 })),'Choose prompt / track');
 showPrompt('promptPreview','');
 resetRecording();
});

$('trackSelect').addEventListener('change',()=>{
 resetRecording();
 const batch=currentBatch();
 const track=$('trackSelect').value===''?null:batch?.tracks[Number($('trackSelect').value)];
 if(!track)return;
 showPrompt('promptPreview',batch.music_prompts?.[track.name]||
  (track.name==='track_01_batch_story'?batch.story:''));
 recordingOptions(track.recordings||[]);
});

const archiveRepos=[
 'mushroom-audio-narrative-library',
 ...['monday','tuesday','wednesday','thursday','friday','saturday','sunday']
 .map(day=>'mushroom-audio-narrative-library-'+day)
];

async function loadArchive(){
 if(!archivePromise){
  archivePromise=(async()=>{
   const results=await Promise.all(archiveRepos.map(async(repo,index)=>{
    const base='https://raw.githubusercontent.com/asopozala-prog/'+repo+'/main/';
    try{
     const response=await fetch(base+'audio_narrative_catalog.json',{cache:'no-store'});
     if(response.status===404&&index!==0)return null;
     if(!response.ok)throw Error('HTTP '+response.status);
     const document=await response.json();
     if(!Array.isArray(document.stories))throw Error('Invalid archive catalog.');
     return {document,base};
    }catch(error){return {error:repo+': '+error.message};}
   }));
   if(!results[0]||results[0].error)throw Error('Main Audio Narrative archive unavailable.');
   const themes=new Map(),seen=new Set(),warnings=[];
   for(const result of results){
    if(!result)continue;
    if(result.error){warnings.push(result.error);continue;}
    for(const story of result.document.stories){
     if(!themes.has(story.id))themes.set(story.id,{...story,scenes:[]});
     const target=themes.get(story.id);
     for(const scene of story.scenes||[]){
      let merged=target.scenes.find(item=>item.id===scene.id);
      if(!merged){merged={...scene,recordings:[]};target.scenes.push(merged);}
      for(const recording of scene.recordings||[]){
       if(!recording.audio?.url)continue;
       const url=new URL(recording.audio.url,result.base).href;
       if(seen.has(recording.id)||!validLibraryURL(url))continue;
       seen.add(recording.id);
       merged.recordings.push({...recording,url,label:recording.model});
      }
     }
    }
   }
   archiveStories=[...themes.values()];
   return warnings;
  })().catch(error=>{archivePromise=null;throw error;});
 }
 return archivePromise;
}

function renderSearch(){
 const query=$('search-text').value.trim().toLowerCase();
 const terms=query.split(/\s+/).filter(Boolean);
 const minimum=$('bpm-min').value,maximum=$('bpm-max').value;
 matchingScenes=[];
 for(const story of archiveStories||[]){
  for(const scene of story.scenes){
   if(!scene.recordings.length)continue;
   const prompt=scene.prompt.toLowerCase();
   const bpm=sceneBPM(scene.prompt);
   if(!matchesFilter(prompt,'style',$('filter-style').value)||
      !matchesFilter(prompt,'instrument',$('filter-instrument').value)||
      !matchesFilter(prompt,'mood',$('filter-mood').value)||
      (minimum!==''&&(bpm===null||bpm<Number(minimum)))||
      (maximum!==''&&(bpm===null||bpm>Number(maximum))))continue;
   const haystack=[story.title,scene.title,scene.prompt].join(' ').toLowerCase();
   if(!terms.every(term=>haystack.includes(term)))continue;
   const score=terms.reduce((n,term)=>n+(prompt.includes(term)?2:1),0)+
    (query&&haystack.includes(query)?5:0);
   matchingScenes.push({story,scene,bpm,score});
  }
 }
 matchingScenes.sort((a,b)=>b.score-a.score||
  a.story.title.localeCompare(b.story.title)||a.scene.order-b.scene.order);
 $('search-count').textContent=matchingScenes.length+' matching prompts';
 fillOptions('sceneSelect',matchingScenes.map((item,index)=>({
  label:`${item.story.title} · ${item.scene.title}${item.bpm===null?'':' · '+item.bpm+' BPM'}`,
  value:String(index)
 })),'Choose matching prompt');
 showPrompt('searchPrompt','');
 resetRecording();
}

for(const id of ['search-text','filter-style','filter-instrument','filter-mood','bpm-min','bpm-max']){
 $(id).addEventListener('input',renderSearch);
}

$('sceneSelect').addEventListener('change',()=>{
 resetRecording();
 const item=$('sceneSelect').value===''?null:matchingScenes[Number($('sceneSelect').value)];
 showPrompt('searchPrompt',item?.scene.prompt);
 if(item)recordingOptions(item.scene.recordings);
});

async function loadSaved(revision){
 const folder=$('savedFolder').value;
 const project=$('savedProject').value;
 const path=project?'projects/'+encodeURIComponent(project)+'/'+folder:folder;
 const response=await fetch('https://api.github.com/repos/asopozala-prog/Piko_Sound_Studio/contents/'+path+'?ref=main');
 if(revision!==sourceRevision)return;
 if(response.status===404){
  recordingOptions([]);
  $('catalogStatus').textContent='No recordings in this folder.';
  return;
 }
 if(!response.ok)throw Error('Saved audio unavailable: HTTP '+response.status);
 const entries=await response.json();
 if(!Array.isArray(entries))throw Error('Invalid saved audio listing.');
 const recordings=entries.filter(item=>item.type==='file'&&validLibraryURL(item.download_url))
  .map(item=>({url:item.download_url,label:item.name}));
 recordingOptions(recordings);
 $('catalogStatus').textContent=recordings.length+' saved recordings';
}

async function loadProjects(){
 const response=await fetch('https://api.github.com/repos/asopozala-prog/Piko_Sound_Studio/contents/projects?ref=main');
 if(response.status===404)return;
 if(!response.ok)throw Error('Projects unavailable: HTTP '+response.status);
 const entries=await response.json();
 const select=$('savedProject');
 const previous=select.value;
 select.replaceChildren(new Option('Legacy recordings',''));
 for(const item of entries.filter(x=>x.type==='dir')){
  select.add(new Option(item.name,item.name));
 }
 if([...select.options].some(o=>o.value===previous))select.value=previous;
}

async function loadFiles(){
 const revision=++sourceRevision;
 const mode=$('sourceMode').value;
 resetRecording();
 for(const [id,value] of [
  ['collectionPanel','collection'],['searchPanel','search'],
  ['savedPanel','saved'],['localPanel','local']
 ])$(id).hidden=mode!==value;
 $('recordingField').hidden=mode==='local';
 $('catalogStatus').textContent='Loading audio sources…';
 try{
  if(mode==='collection'){
   await loadCollection();
   if(revision!==sourceRevision)return;
   renderThemes();
   $('catalogStatus').textContent=batches.length+' collection batches';
  }else if(mode==='search'){
   const warnings=await loadArchive();
   if(revision!==sourceRevision)return;
   renderSearch();
   $('catalogStatus').textContent=warnings.length?
    'Some archives unavailable: '+warnings.join('; '):
    archiveStories.length+' Audio Narrative themes';
  }else if(mode==='saved'){
   await loadProjects();
    if(revision!==sourceRevision)return;
    await loadSaved(revision);
  }else{
   $('catalogStatus').textContent='Choose audio up to 4 MB.';
  }
 }catch(error){
  if(revision===sourceRevision)$('catalogStatus').textContent=error.message;
 }
}

$('sourceMode').addEventListener('change',loadFiles);
$('savedFolder').addEventListener('change',loadFiles);
$('savedProject').addEventListener('change',loadFiles);

$('file').addEventListener('change',()=>{
 $('localFile').value='';
 const url=$('file').value;
 onSource(validLibraryURL(url)?{url,name:decodeURIComponent(url.split('/').pop())}:null);
});

$('localFile').addEventListener('change',()=>{
 $('file').value='';
 const file=$('localFile').files[0];
 onSource(file?{file}:null);
 if(file&&file.size>4000000)$('status').textContent='Local audio exceeds the 4 MB upload limit.';
});


 return {load:loadFiles,validURL:validLibraryURL};
};
