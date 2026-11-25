import {CHORDS,FRETS,RHYTHMS,rhythmEvents,GuitarEngine} from './music.mjs';
import {ChordLatch,PoseGate,handPose,isPlayPose,HoldPlayer} from './gestures.mjs';
import {handIcon,gestureDescription,GESTURES,playHandIcon} from './hand-icons.mjs';
import {SONGS,SongPractice} from './songs.mjs';
const $=id=>document.getElementById(id);
const guitar=new GuitarEngine(),hold=new HoldPlayer(),stable=new ChordLatch(),leftGate=new PoseGate();
const practice=new SongPractice();
let chosenSong=SONGS[0],previousMode=null;
let trainingMode='coach';
let observedChord=null;
const defaults={volume:65,reverb:15,tempo:80,touch:75,rhythm:'ballad',tone:'warm',mode:'gesture',controlsVersion:2,swap:false};
let settings={...defaults};
try{const saved=JSON.parse(localStorage.getItem('air-guitar-studio')||'{}');for(const key of ['volume','reverb','tempo']){if(Number.isFinite(saved[key]))settings[key]=Math.min(key==='reverb'?70:key==='tempo'?140:100,Math.max(key==='tempo'?40:0,saved[key]));}if(['warm','bright','soft'].includes(saved.tone))settings.tone=saved.tone;if(saved.controlsVersion===2&&['manual','gesture'].includes(saved.mode))settings.mode=saved.mode;if(typeof saved.swap==='boolean')settings.swap=saved.swap;}catch{}
try{const saved=JSON.parse(localStorage.getItem('air-guitar-studio')||'{}');if(RHYTHMS[saved.rhythm])settings.rhythm=saved.rhythm;if(Number.isFinite(saved.touch))settings.touch=Math.min(100,Math.max(25,saved.touch));}catch{}
let nextAudioBeat=null,rhythmStep=0,soundBusy=false;
let chord='C',count=0,tracker=null,stream=null,running=false,starting=false,frameId=0,lastFrame=-1,lastDetect=0,gateOpen=false,performanceMuted=false,flashTimer;
const canvas=$('overlay'),ctx=canvas.getContext('2d'),video=$('video');
function message(text,error=false){$('message').textContent=text;$('message').classList.toggle('error',error);}
function save(){try{localStorage.setItem('air-guitar-studio',JSON.stringify(settings));}catch{}}
function applySettings(){
  for(const key of ['volume','reverb','tempo'])$(key).value=settings[key];
  $('tone').value=settings.tone;$('chord-mode').value=settings.mode;$('swap').checked=settings.swap;
  $('volume-value').textContent=`${settings.volume}%`;$('reverb-value').textContent=`${settings.reverb}%`;
  $('tempo-value').textContent=`${settings.tempo} BPM`;
  $('rhythm').value=settings.rhythm;$('touch').value=settings.touch;
  $('touch-value').textContent=settings.touch<45?'Gentle':settings.touch>85?'Strong':'Natural';
  $('rhythm-pattern').textContent=RHYTHMS[settings.rhythm].pattern;
  if(practice.song)$('training-rhythm').textContent=RHYTHMS[settings.rhythm].pattern;
  guitar.setVolume(settings.volume/100);guitar.setAmbience(settings.reverb/100);
}
function selectChord(name){
  if(!CHORDS[name])return;chord=name;
  $('chord-name').replaceChildren(document.createTextNode(name+' '));
  const small=document.createElement('small');small.textContent=name.endsWith('m')?'minor':'major';$('chord-name').append(small);
  document.querySelectorAll('.chord').forEach(b=>{const selected=b.dataset.chord===name;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));});
  $('current-gesture').innerHTML=handIcon(name)+`<span>${gestureDescription(name)}<small>Left index + thumb out to play; lower to pause</small></span>`;
  document.querySelectorAll('.camera-chord').forEach(b=>{
    b.classList.toggle('selected',b.dataset.chord===name);
    b.setAttribute('aria-pressed',String(b.dataset.chord===name));
  });
  $('camera-target').textContent=`${name} · ${GESTURES[name].count} up · thumb ${GESTURES[name].thumb?'out':'in'}`;
  $('stage-chord').textContent=name;
  const colors={C:'#f4b9c8',G:'#e8c99e',Am:'#d5b2e5',F:'#f3ae9c',D:'#bdc4ed',Em:'#e4a8ce',A:'#eed0ab',Dm:'#c6acd9'};
  document.documentElement.style.setProperty('--chord-color',colors[name]);
  if(practice.song)updateTrainingStatus();
  document.querySelectorAll('.string-key').forEach((button,i)=>{
    const fret=FRETS[name][i];button.disabled=fret<0;
    button.querySelector('small').textContent=fret<0?'Muted':fret===0?'Open':`Fret ${fret}`;
    button.setAttribute('aria-label',`Pick ${['low E','A','D','G','B','high E'][i]} string, ${fret<0?'muted':`fret ${fret}`}`);
  });
}
Object.keys(CHORDS).forEach((name,i)=>{
  const b=document.createElement('button');b.className='chord';b.dataset.chord=name;
  b.innerHTML=`<span class="shortcut">${i+1}</span><span class="note">${name}</span><span class="quality">${name.endsWith('m')?'minor':'major'}</span>${handIcon(name)}<span class="gesture-caption">${GESTURES[name].count} up · thumb ${GESTURES[name].thumb?'out':'in'}</span>`;
  b.title=gestureDescription(name);
  b.setAttribute('aria-label',`Select ${name} chord, key ${i+1}`);b.addEventListener('click',()=>selectChord(name));$('chord-rack').append(b);
});
for(const name of ['C','D','G','Em','Am','A','F','Dm']){
  const b=document.createElement('button');b.className='camera-chord';b.dataset.chord=name;
  b.innerHTML=handIcon(name)+`<span>${name}</span>`;
  b.setAttribute('aria-label',`${name}: ${gestureDescription(name)}`);
  b.title=gestureDescription(name);b.addEventListener('click',()=>selectChord(name));
  $('camera-chords').append(b);
}
document.querySelectorAll('[data-pick]').forEach(b=>b.addEventListener('click',()=>selectChord(b.dataset.pick)));
async function prepareSound(tone=settings.tone){
  soundBusy=true;if(!guitar.readyBanks.has(guitar.bank(tone)))$('sound-source').textContent='LOADING';
  try{
    const recorded=await guitar.prepare(tone);
    if(tone===settings.tone){
      $('sound-source').textContent=recorded?'RECORDED':'BACKUP SOUND';
      const status=recorded?`${tone==='soft'?'Nylon fingerstyle':'Steel-string guitar'} recordings ready.`:'Guitar recordings could not load. Using a backup sound.';
      if($('sample-status').textContent!==status)$('sample-status').textContent=status;
      $('retry-sound').hidden=recorded;
    }
    return recorded;
  }catch(error){
    $('sound-source').textContent='SOUND UNAVAILABLE';
    $('sample-status').textContent=error.message;
    $('retry-sound').hidden=false;message(error.message,true);
    throw error;
  }finally{soundBusy=false;}
}
async function strum(up=false,fromCamera=false,asBeat=false){
  if(running&&(!gateOpen||performanceMuted)){
    if(!fromCamera)message('Hold your LEFT index + thumb out before playing. Lower it to pause.');
    return;
  }
  try{
    if(fromCamera&&soundBusy)return;
    await prepareSound();
    if(fromCamera&&(!running||!gateOpen||performanceMuted))return;
    const played=chord;
    let strokes=1;
    if(asBeat){
      const duration=60/settings.tempo,now=guitar.context.currentTime;
      if(nextAudioBeat===null||nextAudioBeat<now-.12)nextAudioBeat=now+.03;
      const events=rhythmEvents(settings.rhythm,rhythmStep++,played);strokes=events.length;
      for(const event of events)guitar.play(played,settings.tone,event.up,{when:nextAudioBeat+event.offset*duration,velocity:settings.touch/100*event.velocity,strings:event.strings});
      nextAudioBeat+=duration;
    }else guitar.play(played,settings.tone,up,{velocity:settings.touch/100});
    count+=strokes;$('strum-count').textContent=count;
    $('stage').classList.add('sounding');
    $('strum-flash').classList.add('active');document.querySelector('.string-visual').classList.add('playing');
    clearTimeout(flashTimer);flashTimer=setTimeout(()=>{$('strum-flash').classList.remove('active');document.querySelector('.string-visual').classList.remove('playing');$('stage').classList.remove('sounding');},450);
    $('session-status').textContent='In the groove';
    message(`${played} ${played.endsWith('m')?'minor':'major'} · ${up?'upstroke':'downstroke'}`);
    if(practice.song){
      if(practice.register(played)){
        renderLesson();if(trainingMode==='follow')selectChord(practice.target);
        updateTrainingStatus();
        message(`Played ${played}. Next: ${practice.target} · beat ${practice.hits+1} of ${practice.required}.`);
      }else message(`The guide needs ${practice.target}. Select it, then strum to continue.`);
    }
  }catch(error){message(error.message,true);}
}
function mutePerformance(){performanceMuted=true;hold.reset();guitar.mute();message('Muted. Lower your left hand, then form the play pose to resume.');}
$('strum').addEventListener('click',()=>strum());$('mute').addEventListener('click',mutePerformance);
document.addEventListener('keydown',event=>{
  if(event.ctrlKey||event.metaKey||event.altKey||$('help-dialog').open||['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName))return;
  if(event.code==='Space'){event.preventDefault();if(!event.repeat)strum(event.shiftKey);}
  if(!event.repeat&&/^[1-8]$/.test(event.key))selectChord(Object.keys(CHORDS)[Number(event.key)-1]);
  if(event.key.toLowerCase()==='m')mutePerformance();
});
for(const key of ['volume','reverb','tempo','touch'])$(key).addEventListener('input',()=>{settings[key]=Number($(key).value);if(key==='tempo')nextAudioBeat=null;applySettings();save();});
$('tone').addEventListener('change',async()=>{settings.tone=$('tone').value;save();await prepareSound().catch(()=>{});});
$('rhythm').addEventListener('change',()=>{settings.rhythm=$('rhythm').value;rhythmStep=0;nextAudioBeat=null;applySettings();save();});
$('retry-sound').addEventListener('click',()=>prepareSound().catch(()=>{}));
for(let i=0;i<6;i++){
  const button=document.createElement('button');button.className='string-key';
  button.innerHTML=`<span>STRING ${6-i}</span><strong>${['Low E','A','D','G','B','High E'][i]}</strong><i></i><small>Open</small>`;
  button.addEventListener('click',async()=>{
    if(running&&(!gateOpen||performanceMuted)){message('Hold your left play pose before picking a string.');return;}
    try{await prepareSound();}catch{return;}if(running&&(!gateOpen||performanceMuted))return;
    guitar.play(chord,settings.tone,false,{strings:[i],velocity:settings.touch/100});
    button.classList.add('picked');setTimeout(()=>button.classList.remove('picked'),220);
    message(`Picked ${['low E','A','D','G','B','high E'][i]} · ${chord}`);
  });$('guitar-strings').append(button);
}
$('chord-mode').addEventListener('change',()=>{settings.mode=$('chord-mode').value;stable.reset();save();message(settings.mode==='gesture'?'Match a chord’s RIGHT-hand icon. Thumb folded: C, G, Am, F. Thumb out: D, Em, A, Dm.':'Pick a chord below or use number keys.');});
$('swap').addEventListener('change',()=>{settings.swap=$('swap').checked;hold.reset();leftGate.reset();gateOpen=false;guitar.mute();stable.reset();save();});
$('reset').addEventListener('click',()=>{stopLesson();settings={...defaults};applySettings();save();hold.reset();stable.reset();gateOpen=false;count=0;$('strum-count').textContent='0';selectChord('C');message('Settings reset. Select a chord and press Space.');});
$('help').addEventListener('click',()=>$('help-dialog').showModal());$('close-help').addEventListener('click',()=>$('help-dialog').close());
async function loadTracker(){
  if(tracker)return;
  const version='0.10.18';
  const {FilesetResolver,HandLandmarker}=await import(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/+esm`);
  const files=await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${version}/wasm`);
  const options={baseOptions:{modelAssetPath:'/models/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.6};
  try{tracker=await HandLandmarker.createFromOptions(files,options);}catch{options.baseOptions.delegate='CPU';tracker=await HandLandmarker.createFromOptions(files,options);}
}
async function startCamera(){
  if(starting||running)return;starting=true;$('training-camera').disabled=true;$('training-camera').textContent='Preparing camera…';$('start-camera').disabled=true;$('start-camera').textContent='Preparing studio…';
  try{
    if(!window.isSecureContext)throw new Error('Camera access needs HTTPS. Open the secure site address, or use localhost on your computer.');
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser does not support camera access. Try current Chrome or Edge, or play with the buttons.');
    await prepareSound();
    message('Loading hand tracker. Allow camera access when your browser asks.');
    await loadTracker();
    stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false});
    video.srcObject=stream;await video.play();running=true;lastFrame=-1;lastDetect=0;hold.reset();leftGate.reset();gateOpen=false;nextAudioBeat=null;rhythmStep=0;
    $('empty-stage').hidden=true;$('stop-camera').hidden=false;$('stage-badge').textContent='CAMERA LIVE';
    $('camera-guide').hidden=false;
    $('stage').classList.add('camera-on');performanceMuted=false;
    renderLesson();
    message('Hold LEFT index + thumb out to play. Choose chords with your RIGHT hand. No sweeping needed.');
    stream.getVideoTracks()[0].addEventListener('ended',()=>{if(running)stopCamera();});
    frameId=requestAnimationFrame(tick);
  }catch(error){
    stopCamera();const cameraErrors={NotAllowedError:'Camera access was declined. Allow it in your browser site settings, then try again.',NotFoundError:'No camera found. You can still play using the chord buttons and Space.',NotReadableError:'The camera is busy. Close the Python camera preview or other camera apps and try again.'};
    message(cameraErrors[error.name]||`Could not start tracking. Check your internet connection and reload the page. ${error.message}`,true);
  }finally{starting=false;$('training-camera').disabled=false;$('training-camera').textContent='Enable training camera';$('start-camera').disabled=false;$('start-camera').textContent='Enable camera';}
}
function stopCamera(){
  running=false;cancelAnimationFrame(frameId);if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}video.srcObject=null;
  ctx.clearRect(0,0,canvas.width,canvas.height);hold.reset();leftGate.reset();stable.reset();gateOpen=false;observedChord=null;nextAudioBeat=null;
  guitar.mute();$('stage').classList.remove('camera-on','sounding');$('play-state').textContent='PAUSED';
  $('empty-stage').hidden=false;$('stop-camera').hidden=true;$('fps').textContent='CAMERA OFF';$('stage-badge').textContent='GESTURE STUDIO';$('tracking-status').textContent='Keyboard & buttons are ready';$('session-status').textContent='Camera paused';
  $('camera-guide').hidden=true;$('pose-readout').textContent='Show your right palm to select a chord';
  renderLesson();updateTrainingStatus();
}
function draw(hand){
  const w=canvas.width,h=canvas.height;
  ctx.fillStyle='rgba(195, 199, 195, .8)';
  for(const p of hand){ctx.beginPath();ctx.arc((1-p.x)*w,p.y*h,2.5,0,Math.PI*2);ctx.fill();}
}
function tick(now){
  if(!running)return;
  // Limit inference to 24 fps and skip duplicate video frames.
  if(now-lastDetect>=1000/24&&video.readyState>=2&&video.currentTime!==lastFrame){
    const elapsed=lastDetect?now-lastDetect:0;lastDetect=now;lastFrame=video.currentTime;
    try{
      if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){canvas.width=video.videoWidth;canvas.height=video.videoHeight;}
      const result=tracker.detectForVideo(video,now);ctx.clearRect(0,0,canvas.width,canvas.height);
      let right=null,left=null;
      for(let i=0;i<result.landmarks.length;i++){
        const category=result.handedness[i]?.[0];if(!category||category.score<.6)continue;
        let label=category.categoryName;if(settings.swap)label=label==='Left'?'Right':'Left';
        const hand=result.landmarks[i];if(label==='Right')right=hand;else left=hand;
        draw(hand);
        ctx.fillStyle='#c3c7c3';ctx.font='14px sans-serif';ctx.fillText(label,(1-hand[0].x)*canvas.width,hand[0].y*canvas.height+25);
      }
      const aspect=video.videoWidth/video.videoHeight;
      const pose=right?handPose(right,aspect):null;
      const readout=pose?`Right: ${pose.count} up · thumb ${pose.thumbOut?'out':'in'}${pose.chord?' · '+pose.chord:''}`:'Show your right palm to select a chord';
      if($('pose-readout').textContent!==readout)$('pose-readout').textContent=readout;
      const selected=stable.update(pose?.chord||null,now,!!right);
      observedChord=selected;
      if(settings.mode==='gesture'){
        if(selected&&selected!==chord)selectChord(selected);
      }
      const previousLeftReady=leftGate.open;
      const leftReady=leftGate.update(isPlayPose(left,aspect),now);
      if(!leftReady)performanceMuted=false;
      const chordReady=settings.mode==='manual'||selected;
      const correctTarget=!practice.song||trainingMode==='follow'||chord===practice.target;
      const nextGate=!!(leftReady&&chordReady&&correctTarget&&!performanceMuted);
      // Only the play hand commands a mute. Finger transitions keep ringing.
      if(previousLeftReady&&!leftReady)guitar.mute();
      gateOpen=nextGate;
      if(!gateOpen)nextAudioBeat=null;
      if(hold.update(gateOpen,chord,now,settings.tempo,false))strum(false,true,true);
      $('play-state').textContent=gateOpen?'PLAYING':performanceMuted?'MUTED':'HOLD LEFT L-SHAPE';
      $('stage').classList.toggle('gate-open',gateOpen);
      $('tracking-status').textContent=gateOpen?`Playing ${chord} · ${settings.tempo} BPM · lower LEFT hand to pause`:'LEFT index + thumb out = play · RIGHT fingers = chord';
      updateTrainingStatus();
      $('fps').textContent=elapsed?`${Math.round(1000/elapsed)} FPS · ${result.landmarks.length} HAND${result.landmarks.length===1?'':'S'}`:'TRACKING';
    }catch(error){stopCamera();message(`Tracking stopped: ${error.message}. Buttons and keyboard still work.`,true);return;}
  }
  frameId=requestAnimationFrame(tick);
}
$('start-camera').addEventListener('click',startCamera);
$('stop-camera').addEventListener('click',()=>{stopCamera();message('Camera stopped. You can keep playing with buttons and keyboard.');});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(running)stopCamera();guitar.mute();}});
window.addEventListener('pagehide',()=>{stopCamera();guitar.mute();tracker?.close();});

function renderLesson(){
  const active=!!practice.song;
  $('live-trainer').hidden=!active;
  $('training-controls').hidden=!active;
  $('stage').classList.toggle('training-on',active);
  $('chord-mode').disabled=active;
  $('training-camera').hidden=running;
  $('training-camera').disabled=starting;
  $('training-camera').textContent=starting?'Preparing camera…':'Enable training camera';
  document.querySelectorAll('.song-choice').forEach(b=>{
    b.classList.toggle('selected',b.dataset.song===chosenSong.id);
    b.setAttribute('aria-pressed',String(active&&b.dataset.song===chosenSong.id));
  });
  if(!active)return;
  const target=practice.target,next=chosenSong.chords[(practice.step+1)%chosenSong.chords.length];
  $('training-title').textContent=chosenSong.title;
  $('training-position').textContent=`Chord ${practice.step+1} of ${chosenSong.chords.length} · Loop ${practice.loops+1}`;
  $('training-current').textContent=target;
  $('training-current-icon').innerHTML=handIcon(target);
  $('training-shape').textContent=gestureDescription(target);
  $('training-rhythm').textContent=RHYTHMS[settings.rhythm].pattern;
  $('training-next').textContent=next;
  $('training-next-icon').innerHTML=handIcon(next);
  $('training-count').textContent=`${practice.hits} / ${practice.required} beats played`;
  $('training-mode').value=trainingMode;
  $('training-source').href=chosenSong.source;
  $('training-beats').replaceChildren();
  for(let i=0;i<practice.required;i++){
    const beat=document.createElement('span');beat.className='training-beat';
    beat.classList.toggle('done',i<practice.hits);
    beat.classList.toggle('next',i===practice.hits);
    beat.textContent=i+1;$('training-beats').append(beat);
  }
  $('camera-lesson').textContent=`SONG · ${target} · ${practice.hits+1}/${practice.required}`;
  updateTrainingStatus();
}
function updateTrainingStatus(){
  if(!practice.song)return;
  let status;
  if(!running)status=`Enable the camera to train, or select ${practice.target} and press Space.`;
  else if(performanceMuted)status='Muted. Lower your left hand, then hold the play pose again.';
  else if(trainingMode==='coach'&&observedChord!==practice.target)status=`Make ${practice.target} with your RIGHT hand. Take your time.`;
  else if(!gateOpen)status=`${practice.target} is ready. Hold LEFT index + thumb out to play.`;
  else status=`Good! Keep holding · ${practice.required-practice.hits} more beat${practice.required-practice.hits===1?'':'s'} on ${practice.target}.`;
  if($('training-status').textContent!==status)$('training-status').textContent=status;
  $('training-detected').textContent=`Your chord: ${running&&trainingMode==='coach'?(observedChord||'—'):chord}`;
  $('live-trainer').classList.toggle('correct',trainingMode==='follow'||(running?observedChord:chord)===practice.target);
}
function stopLesson(){
  practice.stop();hold.reset();
  if(previousMode!==null){settings.mode=previousMode;previousMode=null;applySettings();}
  stable.reset();renderLesson();$('camera-lesson').textContent='LEFT INDEX + THUMB · HOLD TO PLAY';
}
function beginLesson(song){
  if(previousMode===null)previousMode=settings.mode;
  chosenSong=song;practice.start(song);stable.reset();hold.reset();
  settings.mode=trainingMode==='coach'?'gesture':'manual';
  settings.tempo=song.tempo;settings.rhythm=song.rhythm||'down';rhythmStep=0;nextAudioBeat=null;applySettings();
  if(trainingMode==='follow')selectChord(practice.target);
  renderLesson();
  $('stage').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
  message(`Live training: ${song.title}. Match the right-hand icon and hold your left play pose.`);
  if(!running&&!starting)startCamera();
}
for(const song of SONGS){
  const b=document.createElement('button');b.className='song-choice';b.dataset.song=song.id;
  b.innerHTML=`<strong>${song.title}</strong><small>${song.artist}</small>`;
  b.addEventListener('click',()=>beginLesson(song));$('song-list').append(b);
}
$('training-exit').addEventListener('click',()=>{stopLesson();message('Live training ended. Free play is ready.');});
$('training-restart').addEventListener('click',()=>beginLesson(chosenSong));
$('training-camera').addEventListener('click',startCamera);
$('training-mode').addEventListener('change',()=>{
  trainingMode=$('training-mode').value;
  settings.mode=trainingMode==='coach'?'gesture':'manual';stable.reset();hold.reset();
  if(trainingMode==='follow')selectChord(practice.target);
  applySettings();renderLesson();
});
renderLesson();
$('left-play-icon').innerHTML=playHandIcon();
$('camera-left-icon').innerHTML=playHandIcon();
applySettings();selectChord('C');

// A real output waveform: no microphone access or simulated audio levels.
const wave=$('music-wave'),waveContext=wave.getContext('2d');
function animateWave(){
  const width=Math.round(wave.clientWidth*devicePixelRatio),height=Math.round(wave.clientHeight*devicePixelRatio);
  if(wave.width!==width||wave.height!==height){wave.width=width;wave.height=height;}
  const w=wave.width,h=wave.height;waveContext.clearRect(0,0,w,h);
  if(guitar.analyser)guitar.analyser.getByteTimeDomainData(guitar.waveData);
  const data=guitar.waveData,color=getComputedStyle(document.documentElement).getPropertyValue('--chord-color').trim()||'#d7f989';
  waveContext.strokeStyle=color;waveContext.lineWidth=2*devicePixelRatio;
  waveContext.shadowColor=color;waveContext.shadowBlur=12*devicePixelRatio;
  waveContext.beginPath();
  for(let i=0;i<256;i++){
    const x=i/255*w,amplitude=data?Math.max(-.9,Math.min(.9,(data[i]/128-1)*6)):0;
    const y=h/2+amplitude*h*.42*Math.sin(Math.PI*i/255);
    if(i===0)waveContext.moveTo(x,y);else waveContext.lineTo(x,y);
  }
  waveContext.stroke();requestAnimationFrame(animateWave);
}
requestAnimationFrame(animateWave);
