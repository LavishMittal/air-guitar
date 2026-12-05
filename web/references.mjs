// Official artist/label uploads, verified 2026-12-05. Audio stays on YouTube.
export const RECORDINGS=Object.freeze([
  {id:'tum-hi-ho',title:'Tum Hi Ho',artist:'Arijit Singh · Aashiqui 2',publisher:'T-Series',videoId:'pmxa2wKwhrA'},
  {id:'tay-hai',title:'Tay Hai · Rustom',artist:'Ankit Tiwari',publisher:'Zee Music Company',videoId:'HzkJ7sYh39g'},
  {id:'let-it-be',title:'Let It Be',artist:'The Beatles · 2009 remaster',publisher:'The Beatles / Universal Music Group',videoId:'QDYfEBY9NM4'},
  {id:'stand-by-me',title:'Stand by Me',artist:'Ben E. King',publisher:'RHINO',videoId:'TJx9E-rUqhg'},
  {id:'im-yours',title:'I’m Yours',artist:'Jason Mraz',publisher:'Jason Mraz',videoId:'EkHTsc9PU2A'},
  {id:'perfect',title:'Perfect',artist:'Ed Sheeran',publisher:'Ed Sheeran',videoId:'2Vv-BfVoq4g'},
  {id:'knockin',title:'Knockin’ on Heaven’s Door',artist:'Bob Dylan',publisher:'Bob Dylan',videoId:'rm9coqlk8fY'}
]);

export function recordingURL(recording,embed=false){
  if(!/^[a-zA-Z0-9_-]{11}$/.test(recording.videoId))throw new Error('Invalid recording ID');
  return embed?`https://www.youtube-nocookie.com/embed/${recording.videoId}?autoplay=0&playsinline=1&rel=0`:`https://www.youtube.com/watch?v=${recording.videoId}`;
}

// No third-party request until Load is clicked. Replacing the iframe stops it.
export function mountReferencePlayer(doc,{beforeLoad=()=>{}}={}){
  const get=id=>doc.getElementById(id),select=get('reference-track'),host=get('reference-player');
  let selected=RECORDINGS[0],loaded=false;
  for(const recording of RECORDINGS){
    const option=doc.createElement('option');option.value=recording.id;option.textContent=`${recording.title} — ${recording.artist}`;select.append(option);
  }
  function stop(){
    loaded=false;host.replaceChildren();get('reference-placeholder').hidden=false;
    get('reference-load').hidden=false;get('reference-stop').hidden=true;
    get('reference-state').textContent='Ready · recording is separate from your guitar';
  }
  function render(){
    stop();get('reference-title').textContent=selected.title;
    get('reference-credit').textContent=`${selected.artist} · Official upload: ${selected.publisher}`;
    get('reference-link').href=recordingURL(selected);
  }
  function load(){
    if(loaded)return;
    beforeLoad();
    const frame=doc.createElement('iframe');frame.src=recordingURL(selected,true);
    frame.title=`${selected.title} — official YouTube recording`;
    frame.allow='encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;
    frame.referrerPolicy='strict-origin-when-cross-origin';
    host.replaceChildren(frame);loaded=true;get('reference-placeholder').hidden=true;
    get('reference-load').hidden=true;get('reference-stop').hidden=false;
    get('reference-state').textContent='Player loaded · press Play inside YouTube';
  }
  select.addEventListener('change',()=>{selected=RECORDINGS.find(track=>track.id===select.value)||RECORDINGS[0];render();});
  get('reference-load').addEventListener('click',load);get('reference-stop').addEventListener('click',stop);
  render();return {stop};
}
