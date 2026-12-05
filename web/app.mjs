import {CHORDS,FRETS,TUNING,RHYTHMS,noteName,rhythmEvents,soundingChord,voicingFor,GuitarEngine} from './music.mjs';
import {ChordLatch,PoseGate,RhythmGesture,handPose,isPlayPose} from './gestures.mjs';
import {handIcon,gestureDescription,GESTURES,playHandIcon} from './hand-icons.mjs';
import {SONGS,songBeatAt,songSlicesAt,songEventsAt,SongRhythmControl} from './songs.mjs';
import {AudioTransport,StrumMotion} from './transport.mjs';

const $=id=>document.getElementById(id),guitar=new GuitarEngine();
const defaults={volume:70,reverb:12,touch:75,tempo:80,tone:'warm',rhythm:'ballad',mode:'manual',playMode:'hold',transpose:0,sensitivity:'responsive',swap:false,metronome:false,palmMute:false,controlsVersion:3};
let settings={...defaults};
try{
  const saved=JSON.parse(localStorage.getItem('air-guitar-studio')||'{}');
  for(const [key,min,max] of [['volume',0,100],['reverb',0,50],['touch',25,100],['tempo',40,180],['transpose',-5,7]])if(Number.isFinite(saved[key]))settings[key]=Math.max(min,Math.min(max,saved[key]));
  if(['warm','bright','soft'].includes(saved.tone))settings.tone=saved.tone;
  if(RHYTHMS[saved.rhythm])settings.rhythm=saved.rhythm;
  if(['responsive','balanced','steady'].includes(saved.sensitivity))settings.sensitivity=saved.sensitivity;
  if(saved.controlsVersion===3){if(['manual','gesture'].includes(saved.mode))settings.mode=saved.mode;if(['hold','motion'].includes(saved.playMode))settings.playMode=saved.playMode;}
  for(const key of ['swap','metronome','palmMute'])if(typeof saved[key]==='boolean')settings[key]=saved[key];
}catch{}
let chord='C',count=0,chosenSong=SONGS[0],lessonActive=false,lessonPosition=0,shownBeat=null;
let demo=false,keyboardPlay=false,finishing=false,performanceMuted=false,audioEpoch=0,loading=0,checkingSound=false,needsAttack=true;
let running=false,starting=false,stream=null,worker=null,frameId=0,lastFrame=-1,lastSent=0,frameBusy=false,cameraEpoch=0,lastTracking=0,gateOpen=false,observedChord=null;
const stable=new ChordLatch(65),leftGate=new PoseGate(45,140),motion=new StrumMotion();
const rhythmGesture=new RhythmGesture(),rhythmControl=new SongRhythmControl();
const canvas=$('overlay'),ctx=canvas.getContext('2d'),video=$('video'),visualTimers=new Set();
const baseChord=name=>(lessonActive&&chosenSong.gestures?.[name])||({Em7:'Em',Cadd9:'C',A7:'A',Fmaj7:'F'}[name]||name);
const response=()=>({responsive:1,balanced:.5,steady:0}[settings.sensitivity]);
// Keep every instruction outside the video rectangle, including during lessons.
for(const selector of ['.camera-left-guide','#camera-guide','#live-trainer','.stage-bottom','.wave-dock'])$('performance-guides').append(document.querySelector(selector));
function setCameraFocus(expanded){
  document.querySelector('.workspace').classList.toggle('camera-expanded',expanded);
  $('camera-focus').textContent=expanded?'Compact view':'Expand view';$('camera-focus').setAttribute('aria-pressed',String(expanded));
}
$('camera-focus').addEventListener('click',()=>setCameraFocus($('camera-focus').getAttribute('aria-pressed')!=='true'));
const icon=name=>GESTURES[baseChord(name)]?handIcon(baseChord(name)):'<span class="note-symbol" aria-hidden="true">♮</span>';
const description=name=>GESTURES[baseChord(name)]?gestureDescription(baseChord(name))+(baseChord(name)!==name?` · plays ${name} in this lesson`:''):`${name}: use the chord menu or fretboard`;
const transport=new AudioTransport({clock:()=>guitar.context?.currentTime||0,schedule:scheduleBeat});
function save(){try{localStorage.setItem('air-guitar-studio',JSON.stringify(settings));}catch{}}
function message(text,error=false){if($('message').textContent!==text)$('message').textContent=text;$('message').classList.toggle('error',error);}
function at(when,callback){const id=setTimeout(()=>{visualTimers.delete(id);callback();},Math.max(0,(when-(guitar.context?.currentTime||0))*1000));visualTimers.add(id);}
function clearVisuals(){for(const id of visualTimers)clearTimeout(id);visualTimers.clear();}
function applySettings(){
  for(const key of ['volume','reverb','touch','tempo','tone','rhythm','transpose'])$(key).value=settings[key];
  $('chord-mode').value=settings.mode;$('play-mode').value=settings.playMode;
  $('sensitivity').value=settings.sensitivity;stable.stable.delay=180-115*response();leftGate.attack=120-75*response();motion.setSensitivity(response());
  for(const key of ['swap','metronome'])$(key).checked=settings[key];$('palm-mute').checked=settings.palmMute;
  for(const key of ['volume','reverb','touch'])$(key+'-value').textContent=settings[key]+'%';
  $('tempo-value').textContent=settings.tempo+' BPM';$('rhythm-pattern').textContent=RHYTHMS[settings.rhythm].pattern;
  $('control-hint').textContent=settings.mode==='manual'?'Buttons and keys own chord selection. The camera can control rhythm without replacing your selected chord.':'Right-hand fingers select chords. Clicking a chord returns to manual control.';
  $('left-guide-title').textContent=settings.playMode==='hold'?'Hold L shape':'Move down / up';
  $('left-guide-copy').textContent=settings.playMode==='hold'?'Index up + thumb out':'Left hand strums';
  transport.bpm=settings.tempo;guitar.setVolume(settings.volume/100);guitar.setAmbience(settings.reverb/100);
  if(lessonActive)renderSongPitch(true);
  updateRhythmUI();
}
function currentRhythmView(){return lessonActive?(shownBeat||songBeatAt(chosenSong,lessonPosition)):songBeatAt(chosenSong,0);}
function renderRhythmGrid(style){
  const preset=RHYTHMS[style],subdivision=preset.subdivision||2;
  $('rhythm-grid').hidden=!preset.steps;
  $('rhythm-grid').innerHTML=preset.steps?[...preset.steps].map((stroke,i)=>{
    const part=i%subdivision,count=part===0?Math.floor(i/subdivision)+1:subdivision===4?['','e','&','a'][part]:subdivision===3?['','trip','let'][part]:'&';
    return `<span class="rhythm-cell${stroke==='-'?' rest':''}${part===0?' pulse':''}"><small>${count}</small><strong>${stroke==='-'?'—':stroke}</strong></span>`;
  }).join(''):'';
}
function updateRhythmUI(){
  const pending=rhythmControl.pending,automatic=pending==='auto'||(pending===null&&rhythmControl.automatic);
  $('song-rhythm-auto').checked=automatic;
  $('rhythm').value=pending&&pending!=='auto'?pending:settings.rhythm;
  $('rhythm-pattern').textContent=RHYTHMS[pending&&pending!=='auto'?pending:settings.rhythm].pattern;
  renderRhythmGrid(pending&&pending!=='auto'?pending:settings.rhythm);
  const view=currentRhythmView(),name=RHYTHMS[settings.rhythm].label;
  const status=pending!==null?`Next bar: ${pending==='auto'?'automatic song rhythm':RHYTHMS[pending].label}`:rhythmControl.automatic?`Auto · ${chosenSong.title} · ${lessonActive?view.section:'start practice for section changes'}`:'Custom rhythm · hold right fist 1.2 seconds, then release to restore Auto';
  $('rhythm-status').textContent=status;
  $('live-rhythm').hidden=!(running||lessonActive);
  $('live-rhythm').textContent=`${name} · ${status}${running&&settings.mode==='gesture'&&settings.playMode==='hold'?' · Right fist + release: next pattern':''}`;
}
function requestRhythm(choice){
  if(choice==='next'){
    const patterns=Object.keys(RHYTHMS),current=rhythmControl.pending&&rhythmControl.pending!=='auto'?rhythmControl.pending:settings.rhythm;
    choice=patterns[(patterns.indexOf(current)+1)%patterns.length];
  }
  const playing=transport.running&&requestedPlay();
  if(!rhythmControl.request(choice,playing))return;
  if(!playing)settings.rhythm=rhythmControl.atBeat(0,currentRhythmView().rhythm);
  updateRhythmUI();save();
  message(`${playing?'Next bar':'Rhythm selected'}: ${choice==='auto'?'automatic song rhythm':RHYTHMS[choice].label}. Your chord stays selected.`);
}
function setChord(name){
  if(!CHORDS[name])return;chord=name;
  const sounds=soundingChord(name,settings.transpose),voicing=voicingFor(name,settings.transpose);
  $('chord-name').textContent=name;$('audio-stage-chord').textContent=sounds;$('chord-detail').textContent=`Sounds ${sounds}${settings.transpose?' · shape '+name:''}`;
  const colors={C:'#a5d9f5',G:'#a6c7eb',Am:'#b8b7ee',F:'#9bd7d3',D:'#a4c4ff',Em:'#bdcde2',A:'#b2d8ee',Dm:'#b1c4e9'};
  document.documentElement.style.setProperty('--chord-color',colors[baseChord(name)]||'#a5d9f5');
  for(const button of document.querySelectorAll('[data-chord]')){const selected=button.dataset.chord===name||(button.classList.contains('camera-chord')&&button.dataset.chord===baseChord(name));button.classList.toggle('selected',selected);button.setAttribute('aria-pressed',String(selected));}
  $('current-gesture').innerHTML=icon(name)+`<span>${description(name)}</span>`;
  document.querySelectorAll('.string-key').forEach((button,i)=>{
    const fret=voicing.frets[i];button.disabled=fret<0;button.querySelector('small').textContent=fret<0?'Muted':`${fret===0?'Open':'Fret '+fret} · ${noteName(TUNING[i]+fret+voicing.shift)}`;
    button.setAttribute('aria-label',`Pick ${['low E','A','D','G','B','high E'][i]} string, ${fret<0?'muted':noteName(TUNING[i]+fret+voicing.shift)}`);
  });
  const root=((CHORDS[name][0]+settings.transpose)%12+12)%12;
  document.querySelectorAll('.fret-note').forEach(button=>{const midi=Number(button.dataset.midi)+settings.transpose;button.querySelector('span').textContent=noteName(midi).replace(/-?\d+$/,'');button.classList.toggle('root-note',midi%12===root);button.setAttribute('aria-label',`String ${button.dataset.string}, fret ${button.dataset.fret}, ${noteName(midi)}`);});
}
async function prepareSound(){
  const tone=settings.tone;loading++;
  if(!guitar.readyBanks.has(guitar.bank(tone))){$('sound-source').textContent='LOADING';$('sample-status').textContent='Loading and decoding guitar recordings…';}
  try{
    const recorded=await guitar.prepare(tone);
    if(tone!==settings.tone)return prepareSound();
    $('sound-source').textContent=recorded?'RECORDED':'BACKUP';
    $('sample-status').textContent=recorded?`${tone==='soft'?'Nylon':'Steel'} recordings ready · ${guitar.context.sampleRate/1000} kHz`:'Recordings unavailable. Backup synthesis is active; retry to restore the guitar voice.';
    $('retry-sound').hidden=recorded;return recorded;
  }catch(error){$('sound-source').textContent='AUDIO ERROR';$('sample-status').textContent=error.message;$('retry-sound').hidden=false;message(error.message,true);throw error;}
  finally{loading--;}
}
function audibleOptions(extra={}){return {velocity:settings.touch/100,transpose:settings.transpose,palmMute:settings.palmMute,...extra};}
function pulse(name,plays=1,beat=0){
  setChord(name);count+=plays;$('strum-count').textContent=count+' plays';
  document.querySelectorAll('#beat-lights i').forEach((node,i)=>node.classList.toggle('active',i===beat%4));
  $('session-status').textContent=demo?'Listening to '+chosenSong.title:'In time';
}
async function manualStrum(up=false){
  if(settings.volume===0){message('Volume is at zero. Raise Volume in the sound desk to hear the guitar.',true);return;}
  const epoch=audioEpoch;
  try{await prepareSound();if(epoch!==audioEpoch)return;const target=lessonActive?songBeatAt(chosenSong,lessonPosition).chord:null,played=target&&baseChord(target)===baseChord(chord)?target:chord;guitar.play(played,settings.tone,up,audibleOptions());pulse(played,1,transport.position);
    message(`${played} · ${up?'up':'down'}stroke · ${CHORDS[played].map(n=>noteName(n+settings.transpose)).join(' / ')}`);
    if(lessonActive&&!transport.running){
      if(lessonPosition>=chosenSong.totalBeats)lessonPosition=0;
      const view=songBeatAt(chosenSong,lessonPosition);
      if(baseChord(played)===baseChord(view.chord)){lessonPosition++;renderTraining(view,view.hit+1);if(lessonPosition>=view.total)finishLesson();}
      else $('training-status').textContent=`Choose ${view.chord} to continue this phrase.`;
    }
  }catch{}
}
function userChooseChord(name){
  if(!CHORDS[name])return;
  if(demo||checkingSound)stopPlayback();
  settings.mode='manual';if(lessonActive)$('training-mode').value='coach';applySettings();save();setChord(name);
  if(!transport.running)manualStrum();else message(`${name} selected. It will play on the next beat.`);
}
function requestedPlay(){return !finishing&&!checkingSound&&(demo||keyboardPlay||(running&&gateOpen&&!performanceMuted&&settings.playMode==='hold'));}
function scheduleBeat({when,beat,duration}){
  if(!requestedPlay()){needsAttack=true;return false;}
  let played=chord,view=null,rhythm=settings.rhythm;
  if(lessonActive){
    view=songBeatAt(chosenSong,lessonPosition);
    const follows=demo||$('training-mode').value==='follow';
    if(!follows&&baseChord(chord)!==baseChord(view.chord)){
      needsAttack=true;at(when,()=>{renderTraining(view,view.hit);$('training-status').textContent=`Waiting for ${view.chord}. The beat clock keeps time.`;});return false;
    }
    played=view.chord;
  }
  const musicalBeat=lessonActive?lessonPosition:beat;
  rhythm=rhythmControl.atBeat(musicalBeat,view?.rhythm||chosenSong.rhythm);
  const events=lessonActive?songEventsAt(chosenSong,lessonPosition,rhythmControl.automatic?undefined:rhythm,settings.transpose):rhythmEvents(rhythm,musicalBeat,played,settings.transpose);
  if(needsAttack&&!RHYTHMS[rhythm]?.steps&&!events.some(event=>event.offset===0))events.unshift({offset:0,chord:played,up:false,velocity:.85});needsAttack=false;
  for(const event of events){
    if(lessonActive&&!demo&&$('training-mode').value==='coach'&&baseChord(event.chord||played)!==baseChord(chord))continue;
    guitar.play(event.chord||played,settings.tone,event.up,audibleOptions({when:when+event.offset*duration,velocity:settings.touch/100*event.velocity,strings:event.strings}));
  }
  if(settings.metronome)guitar.click(when,musicalBeat%4===0);
  const index=lessonPosition,slices=lessonActive?songSlicesAt(chosenSong,index):[];
  if(lessonActive)lessonPosition++;
  at(when,()=>{
    pulse(played,events.length,musicalBeat);
    $('transport-state').textContent=demo?'LISTENING':lessonActive?'PRACTISING':'PLAYING';
    settings.rhythm=rhythm;
    if(view){renderTraining(view,view.hit+1);$('training-status').textContent=`${demo?'Listening':'Playing'} · ${view.section} · bar ${Math.floor(index/4)+1} · beat ${index%4+1}`;}
    updateRhythmUI();
  });
  // A chord may begin halfway through this beat. Show its gesture when it sounds.
  for(const slice of slices.filter(slice=>slice.offset>0))at(when+slice.offset*duration,()=>{if(demo||$('training-mode').value==='follow')setChord(slice.view.chord);renderTraining(slice.view,0);});
  if(lessonActive&&lessonPosition>=view.total){
    if($('loop-song').checked)lessonPosition=0;
    else{finishing=true;at(when+duration,finishLesson);}
  }
  return true;
}
function ensureTransport(){if(!transport.running)transport.start({bpm:settings.tempo,position:transport.position});}
async function toggleRhythm(){
  if(keyboardPlay||demo){stopPlayback();message('Paused. Press Play rhythm to continue.');return;}
  const epoch=audioEpoch;
  try{await prepareSound();if(epoch!==audioEpoch)return;if(lessonActive&&lessonPosition>=chosenSong.totalBeats)lessonPosition=0;
    keyboardPlay=true;performanceMuted=false;finishing=false;ensureTransport();renderPlayButton();message(lessonActive?'Practice running. Stop pauses the phrase.':'Steady rhythm started. Choose another chord while it plays.');
  }catch{}
}
function renderPlayButton(){$('play-rhythm').textContent=demo?'Ⅱ Pause demo':keyboardPlay?'Ⅱ Pause rhythm':'▶ Play rhythm';$('play-rhythm').setAttribute('aria-pressed',String(keyboardPlay||demo));}
function stopPlayback(mute=true){
  audioEpoch++;checkingSound=false;clearVisuals();transport.stop();keyboardPlay=false;demo=false;finishing=false;performanceMuted=true;needsAttack=true;
  if(mute)guitar.mute();$('transport-state').textContent='PAUSED';$('session-status').textContent='Studio paused';
  document.querySelectorAll('#beat-lights i').forEach(node=>node.classList.remove('active'));renderPlayButton();$('listen-song').textContent='▶ Hear guitar preview';
}
function finishLesson(){
  stopPlayback(false);lessonPosition=chosenSong.totalBeats;
  $('training-status').textContent='Phrase complete. Listen again or practise it at your own pace.';
  message('Guitar phrase complete. The last chord is allowed to ring.');
}
function renderTraining(view=songBeatAt(chosenSong,Math.min(lessonPosition,chosenSong.totalBeats-1)),completed=view.hit){
  shownBeat=view;$('live-trainer').hidden=!lessonActive;$('audio-stage').hidden=!lessonActive||running;$('empty-stage').hidden=lessonActive||running;$('stage').classList.toggle('training-on',lessonActive);
  $('training-current').textContent=view.chord;$('training-next').textContent=view.next;
  $('training-current-icon').innerHTML=icon(view.chord);$('training-next-icon').innerHTML=icon(view.next);
  $('training-section').textContent=view.section.toUpperCase();$('training-position').textContent=`SOUNDS ${soundingChord(view.chord,settings.transpose)}`;
  $('training-count').textContent=`${Math.min(completed,view.required)} / ${view.required} beats`;
  $('training-beats').replaceChildren();for(let i=0;i<4;i++){const mark=document.createElement('span');mark.className='training-beat'+(i<=Math.floor(view.position%4)?' done':'');mark.textContent=i+1;$('training-beats').append(mark);}
  document.querySelectorAll('.song-step').forEach((node,i)=>node.classList.toggle('active',i===view.step));
}
function chooseSong(song){
  stopPlayback();lessonActive=false;lessonPosition=0;chosenSong=song;shownBeat=null;rhythmControl.reset();rhythmGesture.reset();settings.rhythm=song.rhythm;applySettings();
  $('live-trainer').hidden=true;$('stage').classList.remove('training-on');$('training-exit').hidden=true;
  document.querySelectorAll('.song-choice').forEach(node=>{const selected=node.dataset.song===song.id;node.classList.toggle('selected',selected);node.setAttribute('aria-pressed',String(selected));});
  $('song-title').textContent=song.title;$('audio-stage-title').textContent=song.title;$('quick-listen').textContent='Listen to '+song.title;$('audio-stage').hidden=true;$('empty-stage').hidden=running;$('song-artist').textContent=song.artist+' · '+song.language;$('song-section').textContent=song.section;
  $('song-key').textContent=`${song.key} · guitar accompaniment`;$('song-tip').textContent=song.tip;$('song-level').textContent=song.level;$('song-note').textContent=song.note;renderSongPitch();
  $('training-source').hidden=!song.source;if(song.source)$('training-source').href=song.source;$('training-status').textContent='Listen without the camera, then choose a practice mode.';
  $('song-timeline').replaceChildren();song.chords.forEach((name,i)=>{const node=document.createElement('div');node.className='song-step';node.innerHTML=`<strong>${name}</strong><small>${song.beats[i]} beats</small>`;node.title=song.sections[i];$('song-timeline').append(node);});
}
function renderSongPitch(live=false){
  const shift=live?settings.transpose:Number($('song-pitch').value),tempo=live?settings.tempo:Math.max(40,Math.round(chosenSong.tempo*Number($('song-speed').value)*2)/2);
  $('song-playback-info').textContent=`Sounds ${soundingChord(chosenSong.key,shift)} · ${Number(tempo.toFixed(1))} BPM · ${chosenSong.key} gestures`;
}
function applySongPitch(){
  settings.transpose=Number($('song-pitch').value);
  settings.tempo=Math.max(40,Math.round(chosenSong.tempo*Number($('song-speed').value)*2)/2);renderSongPitch();
}
async function startLesson(listen=false){
  stopPlayback();lessonPosition=0;lessonActive=true;shownBeat=null;performanceMuted=false;rhythmControl.reset();rhythmGesture.reset();applySongPitch();settings.rhythm=chosenSong.rhythm;settings.palmMute=false;applySettings();setChord(chosenSong.chords[0]);
  $('training-exit').hidden=false;renderTraining();
  if(!listen){
    if($('training-mode').value==='follow')setChord(chosenSong.chords[0]);
    $('training-status').textContent='Press Play rhythm for camera-free practice, or enable the camera and use your left play pose.';
    message('Practice ready. Easy mode changes chords; Coach waits for your selected shape.');
    $('stage').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});return;
  }
  const epoch=audioEpoch;
  try{await prepareSound();if(epoch!==audioEpoch)return;demo=true;finishing=false;performanceMuted=false;ensureTransport();renderPlayButton();$('listen-song').textContent='Ⅱ Pause guitar preview';
    message('Guitar preview: the app plays the lesson accompaniment. Sing the melody over these chords.');
    $('stage').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});
  }catch{}
}
async function soundCheck(){
  if(settings.volume===0){message('Raise Volume above zero, then run Check sound.',true);return;}
  stopPlayback();checkingSound=true;lessonActive=false;settings.transpose=0;applySettings();$('audio-stage').hidden=true;$('empty-stage').hidden=running;$('live-trainer').hidden=true;$('stage').classList.remove('training-on');$('training-exit').hidden=true;
  const epoch=audioEpoch;
  try{await prepareSound();if(epoch!==audioEpoch)return;settings.mode='manual';applySettings();save();
    const start=guitar.context.currentTime+.05;
    ['C','Am','F','G'].forEach((name,i)=>{const when=start+i*1.15;guitar.play(name,settings.tone,false,audibleOptions({when,transpose:0,palmMute:false}));at(when,()=>{pulse(name);message(`Sound check ${i+1}/4 · ${name} · ${CHORDS[name].map(noteName).join(' / ')}`);});});
    at(start+4.6,()=>{checkingSound=false;performanceMuted=true;message('Four different chords played. If the output meter moved but you heard nothing, check the browser tab and your device audio output.');});
  }catch{checkingSound=false;}
}

// Build controls from the same chord and note data used by the sound engine.
$('rhythm-label').textContent=`Rhythm pattern · ${Object.keys(RHYTHMS).length} feels`;
for(const [value,rhythm] of Object.entries(RHYTHMS))$('rhythm').add(new Option(rhythm.label,value));
for(let shift=-5;shift<=7;shift++)$('transpose').add(new Option(shift===0?'Original shapes · no shift':`${shift>0?'+':''}${shift} semitones`,shift));
Object.keys(GESTURES).forEach((name,i)=>{
  const node=document.createElement('button');node.className='chord';node.dataset.chord=name;node.innerHTML=`<span class="shortcut">${i+1}</span><span class="note">${name}</span><span class="quality">${name.endsWith('m')?'minor':'major'}</span>${icon(name)}<span class="gesture-caption">${GESTURES[name].count} up · thumb ${GESTURES[name].thumb?'out':'in'}</span>`;
  node.setAttribute('aria-label',`Select ${name} chord, key ${i+1}`);node.addEventListener('click',()=>userChooseChord(name));$('chord-rack').append(node);
});
for(const name of ['C','D','G','Em','Am','A','F','Dm']){
  const node=document.createElement('button');node.className='camera-chord';node.dataset.chord=name;node.innerHTML=icon(name)+`<span>${name}</span>`;
  node.setAttribute('aria-label',`${name}: ${description(name)}`);node.addEventListener('click',()=>userChooseChord(name));$('camera-chords').append(node);
}
for(const name of Object.keys(CHORDS).filter(name=>!GESTURES[name]))$('extra-chord').add(new Option(name,name));
$('camera-left-icon').innerHTML=playHandIcon();
for(let string=0;string<6;string++){
  const node=document.createElement('button');node.className='string-key';node.innerHTML=`<span>STRING ${6-string}</span><strong>${['Low E','A','D','G','B','High E'][string]}</strong><small></small>`;
  node.addEventListener('click',async()=>{const epoch=audioEpoch;try{await prepareSound();if(epoch!==audioEpoch)return;const {frets,shift}=voicingFor(chord,settings.transpose),midi=TUNING[string]+frets[string]+shift;guitar.playNote(midi,settings.tone,audibleOptions({string}));noteFlash(node,midi);}catch{}});$('guitar-strings').append(node);
}
$('fretboard').append(Object.assign(document.createElement('span'),{className:'fret-label',textContent:'FRET'}));
for(let fret=0;fret<=12;fret++)$('fretboard').append(Object.assign(document.createElement('span'),{className:'fret-label',textContent:String(fret)}));
for(let string=5;string>=0;string--){
  $('fretboard').append(Object.assign(document.createElement('span'),{className:'string-label',textContent:['E','A','D','G','B','e'][string]}));
  for(let fret=0;fret<=12;fret++){
    const midi=TUNING[string]+fret,node=document.createElement('button');node.className='fret-note';node.dataset.midi=midi;node.dataset.string=6-string;node.dataset.fret=fret;node.innerHTML='<span></span>';
    node.addEventListener('click',async()=>{const epoch=audioEpoch;try{await prepareSound();if(epoch!==audioEpoch)return;guitar.playNote(midi+settings.transpose,settings.tone,audibleOptions({string}));noteFlash(node,midi+settings.transpose);}catch{}});$('fretboard').append(node);
  }
}
function noteFlash(node,midi){node.classList.add('picked');setTimeout(()=>node.classList.remove('picked'),250);count++;$('strum-count').textContent=count+' plays';message(`Picked ${noteName(midi)} · string ${node.dataset.string||'voice'}`);}
for(const song of SONGS){
  const node=document.createElement('button');node.className='song-choice';node.dataset.song=song.id;node.dataset.language=song.language;node.innerHTML=`<strong>${song.title}</strong><small>${song.language} · ${song.level}</small><span><span>${song.key} / ${song.tempo} BPM</span><span>${song.totalBeats/4} BARS ↗</span></span>`;
  node.addEventListener('click',()=>chooseSong(song));$('song-list').append(node);
}
$('song-count').textContent='3 HINDI · 3 ENGLISH';
for(const filter of document.querySelectorAll('[data-language]:not(.song-choice)'))filter.addEventListener('click',()=>{
  const language=filter.dataset.language;
  for(const button of document.querySelectorAll('[data-language]:not(.song-choice)'))button.setAttribute('aria-pressed',String(button===filter));
  for(const button of document.querySelectorAll('.song-choice'))button.hidden=language!=='All'&&button.dataset.language!==language;
  if(language!=='All'&&chosenSong.language!==language)chooseSong(SONGS.find(song=>song.language===language));
});
$('quick-listen').addEventListener('click',()=>startLesson(true));
$('listen-song').addEventListener('click',()=>demo?stopPlayback():startLesson(true));$('practise-song').addEventListener('click',()=>startLesson(false));
$('training-restart').addEventListener('click',()=>startLesson(demo));
for(const key of ['song-pitch','song-speed'])$(key).addEventListener('change',()=>{renderSongPitch();if(lessonActive)startLesson(demo);});
function exitPractice(){stopPlayback();lessonActive=false;shownBeat=null;updateRhythmUI();$('training-status').textContent='Practice inactive. Choose Start practice to begin.';$('audio-stage').hidden=true;$('empty-stage').hidden=running;$('live-trainer').hidden=true;$('stage').classList.remove('training-on');$('training-exit').hidden=true;message('Free play. Choose a chord and strum.');}
$('training-exit').addEventListener('click',exitPractice);
$('training-mode').addEventListener('change',()=>{if(demo)stopPlayback();if(lessonActive){renderTraining();message($('training-mode').value==='follow'?'Automatic chord changes enabled.':'Coach enabled. Match the displayed chord using buttons or gestures.');}});
$('play-rhythm').addEventListener('click',toggleRhythm);$('strum').addEventListener('click',()=>manualStrum());$('upstroke').addEventListener('click',()=>manualStrum(true));
$('mute').addEventListener('click',()=>{stopPlayback();message('Stopped. Press Play rhythm, strum, or release and form your play pose to resume.');});
$('sound-check').addEventListener('click',soundCheck);$('retry-sound').addEventListener('click',()=>prepareSound().catch(()=>{}));
$('extra-chord').addEventListener('change',()=>{if($('extra-chord').value)userChooseChord($('extra-chord').value);});
for(const key of ['volume','touch','reverb','tempo'])$(key).addEventListener('input',()=>{settings[key]=Number($(key).value);applySettings();save();if(key==='volume'&&settings.volume===0)message('Volume is at zero. Raise it to hear your guitar.');});
$('rhythm').addEventListener('change',()=>requestRhythm($('rhythm').value));
for(const name of ['island','campfire','folk'])$('rhythm-'+name).addEventListener('click',()=>requestRhythm(name));
$('song-rhythm-auto').addEventListener('change',()=>requestRhythm($('song-rhythm-auto').checked?'auto':settings.rhythm));
$('transpose').addEventListener('change',()=>{settings.transpose=Number($('transpose').value);applySettings();setChord(chord);save();});
$('tone').addEventListener('change',async()=>{settings.tone=$('tone').value;applySettings();save();try{await prepareSound();}catch{}});
$('chord-mode').addEventListener('change',()=>{settings.mode=$('chord-mode').value;stable.reset();rhythmGesture.reset();applySettings();save();message(settings.mode==='manual'?'Manual chord control. Choose any chord; it stays selected.':'Right-hand chord selection enabled.');});
$('play-mode').addEventListener('change',()=>{settings.playMode=$('play-mode').value;motion.reset();if(!keyboardPlay&&!demo)stopPlayback();applySettings();save();});
$('sensitivity').addEventListener('change',()=>{settings.sensitivity=$('sensitivity').value;stable.reset();leftGate.reset();motion.reset();gateOpen=false;applySettings();save();message('Gesture response updated. Responsive needs less finger straightening and confirms changes sooner.');});
for(const [id,key] of [['metronome','metronome'],['palm-mute','palmMute'],['swap','swap']])$(id).addEventListener('change',()=>{settings[key]=$(id).checked;if(key==='swap'){leftGate.reset();stable.reset();gateOpen=false;motion.reset();if(!keyboardPlay&&!demo)guitar.mute();}save();});
$('help').addEventListener('click',()=>$('help-dialog').showModal());$('close-help').addEventListener('click',()=>$('help-dialog').close());
$('reset').addEventListener('click',()=>{stopPlayback();settings={...defaults};applySettings();save();lessonActive=false;chooseSong(SONGS[0]);setChord('C');count=0;$('strum-count').textContent='0 plays';message('Settings reset. Start with Check sound.');});
document.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.metaKey||event.altKey||$('help-dialog').open||['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName))return;
  if(event.code==='Space'&&!event.target.closest('button,a')){event.preventDefault();if(!event.repeat)manualStrum(event.shiftKey);}
  if(!event.repeat&&/^[1-8]$/.test(event.key))userChooseChord(Object.keys(GESTURES)[Number(event.key)-1]);
  if(!event.repeat&&event.key.toLowerCase()==='m'){stopPlayback();message('Stopped and muted.');}
});

async function startCamera(){
  if(running||starting)return;starting=true;const epoch=++cameraEpoch;$('start-camera').disabled=true;$('camera-toggle').disabled=true;$('camera-toggle').textContent='Loading…';$('start-camera').textContent='Preparing camera…';
  let candidate;
  try{
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error('Camera access needs HTTPS or localhost and a supported browser. Buttons and listening still work.');
    await prepareSound();if(epoch!==cameraEpoch)return;
    message('Loading the hand tracker in the background…');
    candidate=new Worker(new URL('./tracker.worker.mjs',import.meta.url));worker=candidate;
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('The tracker could not load. Check your connection and retry.')),30000);
      candidate.onmessage=({data})=>{if(data.type==='ready'){clearTimeout(timer);resolve();}else if(data.type==='error'){clearTimeout(timer);reject(new Error(data.message));}};
      candidate.onerror=()=>{clearTimeout(timer);reject(new Error('The background tracker could not load. Retry in Chrome or Edge.'));};
      candidate.postMessage({type:'init',model:new URL('/models/hand_landmarker.task',location.href).href});
    });
    if(epoch!==cameraEpoch)return;
    const media=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30},facingMode:'user'},audio:false});
    if(epoch!==cameraEpoch){media.getTracks().forEach(track=>track.stop());return;}
    stream=media;video.srcObject=stream;await video.play();
    $('stage').style.setProperty('--camera-aspect',`${video.videoWidth}/${video.videoHeight}`);setCameraFocus(true);
    if(epoch!==cameraEpoch)return;
    running=true;lastTracking=performance.now();lastFrame=-1;lastSent=0;frameBusy=false;leftGate.reset();stable.reset();motion.reset();rhythmGesture.reset();performanceMuted=false;updateRhythmUI();
    candidate.onmessage=({data})=>{if(epoch!==cameraEpoch)return;frameBusy=false;if(data.type==='result')processHands(data.result,data.time);else if(data.type==='error'){stopCamera();message('Tracking stopped. '+data.message,true);}};
    candidate.onerror=()=>{if(epoch===cameraEpoch){stopCamera();message('Tracker stopped. Buttons and song playback are still available.',true);}};
    $('empty-stage').hidden=true;$('audio-stage').hidden=true;$('stop-camera').hidden=false;$('camera-guide').hidden=false;$('stage').classList.add('camera-on');$('camera-state').textContent='CAMERA LIVE';$('camera-toggle').disabled=false;$('camera-toggle').textContent='Camera off';$('stage-badge').textContent='LOCAL HAND TRACKING';
    stream.getVideoTracks()[0].addEventListener('ended',()=>{if(running)stopCamera();});
    message('Camera ready. Left hand plays; right-hand chords are active only when selected in Play controls.');$('stage').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});frameId=requestAnimationFrame(captureFrame);
  }catch(error){
    if(epoch===cameraEpoch){stopCamera();const errors={NotAllowedError:'Camera permission was declined. You can still listen, strum, and practise with buttons.',NotFoundError:'No camera found. Buttons and song listening are ready.',NotReadableError:'Camera is busy. Close other camera apps and retry.'};message(errors[error.name]||error.message,true);}
  }finally{if(candidate&&candidate!==worker)candidate.terminate();if(epoch===cameraEpoch||!running){starting=false;$('start-camera').disabled=false;$('start-camera').textContent='Enable camera ↗';}}
}
function stopCamera(){
  cameraEpoch++;running=false;starting=false;cancelAnimationFrame(frameId);worker?.terminate();worker=null;
  stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;frameBusy=false;gateOpen=false;leftGate.reset();stable.reset();motion.reset();observedChord=null;
  ctx.clearRect(0,0,canvas.width,canvas.height);$('stage').classList.remove('camera-on');$('empty-stage').hidden=lessonActive;$('audio-stage').hidden=!lessonActive;$('stop-camera').hidden=true;$('camera-guide').hidden=true;$('camera-state').textContent='CAMERA OFF';$('camera-toggle').disabled=false;$('camera-toggle').textContent='Enable camera';$('fps').textContent='LOCAL PROCESSING';$('stage-badge').textContent='GESTURE STUDIO';$('tracking-status').textContent='Keyboard and song listening are ready';$('start-camera').disabled=false;$('start-camera').textContent='Enable camera ↗';
  rhythmGesture.reset();updateRhythmUI();
  if(!keyboardPlay&&!demo){transport.stop();guitar.mute();}
}
async function captureFrame(time){
  if(!running)return;
  if(!frameBusy&&time-lastSent>35&&video.readyState>=2&&video.currentTime!==lastFrame){
    frameBusy=true;lastFrame=video.currentTime;lastSent=time;const epoch=cameraEpoch;
    try{const width=Math.min(640,video.videoWidth),height=Math.round(width*video.videoHeight/video.videoWidth),bitmap=await createImageBitmap(video,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'});if(!running||epoch!==cameraEpoch){bitmap.close();return;}worker.postMessage({type:'frame',bitmap,time},[bitmap]);}
    catch(error){frameBusy=false;stopCamera();message('Camera processing is unavailable. '+error.message,true);return;}
  }
  frameId=requestAnimationFrame(captureFrame);
}
function processHands(result,time){
  if(!running)return;
  const elapsed=lastTracking?performance.now()-lastTracking:0;lastTracking=performance.now();
  if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){canvas.width=video.videoWidth;canvas.height=video.videoHeight;}
  ctx.clearRect(0,0,canvas.width,canvas.height);let left=null,right=null;
  for(let i=0;i<result.landmarks.length;i++){
    let label=result.handedness[i]?.[0]?.categoryName;if(!label||result.handedness[i][0].score<.55)continue;
    if(settings.swap)label=label==='Left'?'Right':'Left';const hand=result.landmarks[i];if(label==='Left')left=hand;else right=hand;
    ctx.fillStyle='rgba(200,209,219,.85)';for(const point of hand){ctx.beginPath();ctx.arc((1-point.x)*canvas.width,point.y*canvas.height,2.4,0,Math.PI*2);ctx.fill();}
  }
  const aspect=video.videoWidth/video.videoHeight,pose=right?handPose(right,aspect,response()):null;
  const rhythmEnabled=settings.playMode==='hold'&&settings.mode==='gesture'&&!demo&&!keyboardPlay&&!checkingSound&&!!right&&!!left;
  const rightFist=!!pose&&pose.count===0&&!pose.thumbOut;
  // A rhythm-command fist holds the last confirmed chord instead of selecting
  // another chord or letting the normal transition grace period expire.
  const candidate=rhythmEnabled&&leftGate.open&&rightFist?stable.confirmed:pose?.chord;
  observedChord=stable.update(candidate||null,time,!!right);
  $('pose-readout').textContent=pose?`${pose.count} fingers · thumb ${pose.thumbOut?'out':'in'} · ${observedChord||'—'}`:'Show your right palm';
  if(!demo&&(!lessonActive||$('training-mode').value==='coach')&&settings.mode==='gesture'&&observedChord){
    const target=lessonActive?songBeatAt(chosenSong,lessonPosition).chord:null;
    const selected=target&&baseChord(target)===observedChord?target:observedChord;
    if(chord!==selected)setChord(selected);
  }
  const wasLeft=leftGate.open,leftReady=leftGate.update(isPlayPose(left,aspect,response()),time);
  const rhythmCommand=rhythmGesture.update(rightFist,!!pose?.chord,time,rhythmEnabled&&leftReady&&!!observedChord&&!performanceMuted);
  if(rhythmCommand)requestRhythm(rhythmCommand);
  if(!leftReady)performanceMuted=false;
  gateOpen=!!leftReady&&(settings.mode==='manual'||(lessonActive&&$('training-mode').value==='follow')||!!observedChord);
  if(wasLeft&&!leftReady&&!keyboardPlay&&!demo)guitar.mute();
  if(settings.playMode==='motion'&&!demo&&!keyboardPlay){
    const stroke=motion.update(left?.[0]?.y??null,time);
    if(stroke&&(!lessonActive||baseChord(chord)===baseChord(songBeatAt(chosenSong,lessonPosition).chord))){
      const played=lessonActive?songBeatAt(chosenSong,lessonPosition).chord:chord;guitar.play(played,settings.tone,stroke.up,audibleOptions({velocity:stroke.velocity*settings.touch/100}));pulse(played);message(`${played} · ${stroke.up?'up':'down'}stroke`);
      if(lessonActive){const view=songBeatAt(chosenSong,lessonPosition++);renderTraining(view,view.hit+1);if(lessonPosition>=view.total)finishLesson();}
    }
  }else if(requestedPlay())ensureTransport();
  $('tracking-status').textContent=demo?'Listening · guitar accompaniment':performanceMuted?'Paused · release the left pose to re-arm':settings.playMode==='motion'?'Left hand down / up = strum':gateOpen?'Playing · lower left hand to pause':settings.mode==='gesture'&&!observedChord?'Show a right-hand chord, then the left L shape':'Left L shape = play · lower to pause';
  if(rhythmGesture.started!==null){
    const held=time-rhythmGesture.started;
    $('tracking-status').textContent=held>=rhythmGesture.automatic?'Return to your chord shape: restore Auto rhythm':held>=rhythmGesture.minimum?'Return to your chord shape: next rhythm · hold longer for Auto':'Holding your chord · right fist rhythm shortcut';
  }
  $('fps').textContent=`${elapsed?Math.min(30,Math.round(1000/elapsed)):'—'} FPS · ${result.landmarks.length} HANDS`;
}
$('camera-toggle').addEventListener('click',()=>running?stopCamera():startCamera());
$('start-camera').addEventListener('click',startCamera);$('stop-camera').addEventListener('click',stopCamera);
setInterval(()=>{if(running&&performance.now()-lastTracking>450){const hadGate=gateOpen;gateOpen=false;observedChord=null;if(hadGate&&!keyboardPlay&&!demo)guitar.mute();$('tracking-status').textContent='Tracking paused · keep your hands visible';}},100);
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPlayback();if(running||starting)stopCamera();}});
window.addEventListener('pagehide',()=>{stopPlayback();stopCamera();});
applySettings();chooseSong(SONGS[0]);setChord('C');$('session-status').textContent='Studio ready';$('transport-state').textContent='READY';

// Real audio signal only: this meter does not access a microphone.
const wave=$('music-wave'),waveContext=wave.getContext('2d');let lastMeter=0;
function animateWave(time){
  const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(wave.clientWidth*dpr),h=Math.round(wave.clientHeight*dpr);
  if(wave.width!==w||wave.height!==h){wave.width=w;wave.height=h;}waveContext.clearRect(0,0,w,h);
  let rms=0;
  if(guitar.analyser){guitar.analyser.getByteTimeDomainData(guitar.waveData);for(const v of guitar.waveData)rms+=(v/128-1)**2;rms=Math.sqrt(rms/guitar.waveData.length);}
  waveContext.strokeStyle=getComputedStyle(document.documentElement).getPropertyValue('--chord-color').trim();waveContext.lineWidth=1.5*dpr;waveContext.beginPath();
  for(let i=0;i<256;i++){const value=guitar.waveData?(guitar.waveData[i]/128-1):0,x=i/255*w,y=h/2+Math.max(-.95,Math.min(.95,value*4))*h*.45;if(i===0)waveContext.moveTo(x,y);else waveContext.lineTo(x,y);}waveContext.stroke();
  if(time-lastMeter>100){lastMeter=time;$('audio-meter').value=Math.min(1,rms*5);$('signal-status').textContent=rms>.001?'Signal '+Math.round(20*Math.log10(rms))+' dB':settings.volume===0?'Volume zero':'No signal';}
  requestAnimationFrame(animateWave);
}
requestAnimationFrame(animateWave);
