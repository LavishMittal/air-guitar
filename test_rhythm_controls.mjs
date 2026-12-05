import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {ChordLatch,PoseGate,RhythmGesture} from './web/gestures.mjs';
import {StrumMotion} from './web/transport.mjs';
import {SONGS,songBeatAt,songSlicesAt,songEventsAt,SongRhythmControl} from './web/songs.mjs';
import {RHYTHMS,rhythmEvents} from './web/music.mjs';

const gesture=new RhythmGesture();
for(let time=0;time<=480;time+=80)assert.equal(gesture.update(true,false,time),null);
assert.equal(gesture.update(false,true,560),'next');
assert.equal(gesture.update(false,true,640),null,'One release must yield one command.');
for(let time=720;time<=2000;time+=80)assert.equal(gesture.update(true,false,time),null);
assert.equal(gesture.update(false,true,2080),'auto');
gesture.update(true,false,2160);assert.equal(gesture.update(false,true,2240),null,'Brief finger transitions must not change rhythm.');
gesture.update(true,false,2320);gesture.update(true,false,2400);
assert.equal(gesture.update(false,true,2800),null,'A tracking gap cancels the command.');
gesture.update(true,false,2880);gesture.update(true,false,2960,false);
assert.equal(gesture.update(false,true,3040),null,'Releasing the left play pose cancels the command.');

const selection=new SongRhythmControl(),song={title:'Rhythm control fixture',chords:['C','G','Am'],beats:[16,16,16],sections:['Picking','Bass','Full progression'],styles:['fingerpick','bass','ballad'],totalBeats:48,rhythm:'fingerpick'};
for(let beat=0;beat<song.totalBeats;beat++)assert.equal(selection.atBeat(beat,songBeatAt(song,beat).rhythm),songBeatAt(song,beat).rhythm);
selection.request('ballad',true);
assert.equal(selection.atBeat(1,'fingerpick'),'fingerpick');assert.equal(selection.atBeat(3,'fingerpick'),'fingerpick');
assert.equal(selection.atBeat(4,'fingerpick'),'ballad');assert.equal(selection.automatic,false);
selection.request('auto',true);assert.equal(selection.atBeat(5,'down'),'ballad');
assert.equal(selection.atBeat(8,'down'),'down');assert.equal(selection.automatic,true);
selection.request('bass',true);selection.request('alternating',true);
assert.equal(selection.atBeat(12,'sustain'),'alternating','The latest request wins without stacking changes.');
assert.equal(selection.request('unknown'),false);selection.reset();assert.equal(selection.automatic,true);assert.equal(selection.pending,null);

// Exercise the real frame handler and audio scheduler with deterministic hand
// observations, fake output calls, and no camera/audio-device side effects.
const source=readFileSync(new URL('./web/app.mjs',import.meta.url),'utf8');
function excerpt(from,to){const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start);return source.slice(start,end);}
function studio(){
  const nodes=new Map(),calls={play:[],mute:0,messages:[]};
  const $=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',value:'follow',checked:false,hidden:false});return nodes.get(id);};
  const c={running:true,lastTracking:0,now:0,canvas:{width:640,height:480},video:{videoWidth:640,videoHeight:480},
    ctx:{clearRect(){},beginPath(){},arc(){},fill(){}},settings:{mode:'gesture',playMode:'hold',swap:false,tone:'warm',touch:75,rhythm:'fingerpick'},
    stable:new ChordLatch(65),leftGate:new PoseGate(45,140),motion:new StrumMotion(),rhythmGesture:new RhythmGesture(),rhythmControl:new SongRhythmControl(),
    chord:'C',observedChord:null,gateOpen:false,performanceMuted:false,finishing:false,checkingSound:false,demo:false,keyboardPlay:false,
    lessonActive:false,lessonPosition:0,chosenSong:song,shownBeat:null,needsAttack:true,
    $,RHYTHMS,rhythmEvents,songBeatAt,songSlicesAt,songEventsAt,
    handPose:hand=>({chord:hand.chord,count:hand.count,thumbOut:false}),isPlayPose:hand=>!!hand?.playPose,
    response:()=>1,baseChord:name=>name,save(){},at:(when,callback)=>callback(),audibleOptions:options=>options,
    transport:{running:true,position:0},ensureTransport(){},clearVisuals(){}};
  c.performance={now:()=>c.now};c.guitar={play:(...args)=>calls.play.push(args),mute:()=>calls.mute++};
  c.setChord=name=>{c.chord=name;};c.pulse=name=>{c.chord=name;};c.renderTraining=view=>{c.shownBeat=view;};
  c.message=text=>calls.messages.push(text);c.finishLesson=()=>{c.finishing=true;};
  const context=vm.createContext(c);
  vm.runInContext(excerpt('function currentRhythmView(', 'function setChord('),context);
  vm.runInContext(excerpt('function requestedPlay(', 'function ensureTransport('),context);
  vm.runInContext(excerpt('function processHands(', "\n$('camera-toggle')"),context);
  function frame(time,{fist=false,right=true,left=true,playPose=true,chord='C',count=1}={}){
    c.now=time;const landmarks=[],handedness=[];
    const hand=(playPose,chord,count)=>Object.assign(Array.from({length:21},()=>({x:.5,y:.4})),{playPose,chord,count});
    if(left){landmarks.push(hand(playPose,null,1));handedness.push([{categoryName:'Left',score:.99}]);}
    if(right){landmarks.push(hand(false,fist?null:chord,fist?0:count));handedness.push([{categoryName:'Right',score:.99}]);}
    c.processHands({landmarks,handedness},time);
  }
  const beat=position=>c.scheduleBeat({when:position*.75,beat:position,duration:.75});
  return {c,calls,nodes,frame,beat};
}
const playing=studio();playing.frame(0);playing.frame(80);playing.beat(0);
for(let time=160;time<=640;time+=80){playing.frame(time,{fist:true});assert.equal(playing.c.observedChord,'C');}
assert.equal(playing.c.rhythmControl.pending,null,'Holding the fist alone must not cycle repeatedly.');
playing.frame(720);assert.equal(playing.c.rhythmControl.pending,'bass');
assert.equal(playing.c.chord,'C');assert.equal(playing.calls.mute,0,'The left L pose and current chord stay active during the command.');
playing.beat(1);assert.equal(playing.c.settings.rhythm,'fingerpick');
playing.beat(4);assert.equal(playing.c.settings.rhythm,'bass');assert.equal(playing.nodes.get('song-rhythm-auto').checked,false);
for(let time=800;time<=2080;time+=160)playing.frame(time,{fist:true});
playing.frame(2160);assert.equal(playing.c.rhythmControl.pending,'auto');
playing.beat(5);assert.equal(playing.c.settings.rhythm,'bass');
playing.beat(8);assert.equal(playing.c.settings.rhythm,'fingerpick');assert.equal(playing.c.rhythmControl.automatic,true);

// Starting on an upstroke-only preset must not invent a downstroke at beat 1.
const offbeat=studio();offbeat.c.rhythmControl.request('offbeat');offbeat.c.settings.rhythm='offbeat';
offbeat.frame(0);offbeat.frame(80);offbeat.beat(0);
assert.equal(offbeat.calls.play.length,1);
assert.equal(offbeat.calls.play[0][2],true);
assert.equal(offbeat.calls.play[0][3].when,.375);

const lost=studio();lost.frame(0);lost.frame(80);
for(let time=160;time<=560;time+=80)lost.frame(time,{fist:true});
lost.frame(640,{right:false});lost.frame(720);
assert.equal(lost.c.rhythmControl.pending,null,'A missing right hand is not a fist release.');
const lowered=studio();lowered.frame(0);lowered.frame(80);lowered.frame(160,{fist:true});
lowered.frame(240,{fist:true,playPose:false});lowered.frame(400,{fist:true,playPose:false});lowered.frame(480,{playPose:false});
assert.equal(lowered.c.rhythmControl.pending,null,'The shortcut only works while the left play pose is held.');
const normal=studio();normal.frame(0);normal.frame(80);normal.frame(160,{chord:'F',count:4});normal.frame(240,{chord:'F',count:4});
assert.equal(normal.c.chord,'F');assert.equal(normal.c.rhythmControl.pending,null,'An open-hand F gesture still selects F.');

const lesson=studio();lesson.c.lessonActive=true;lesson.c.keyboardPlay=true;
for(let beat=0;beat<song.totalBeats;beat++){
  lesson.beat(beat);assert.equal(lesson.c.settings.rhythm,songBeatAt(song,beat).rhythm);
}
assert.match(lesson.nodes.get('rhythm-status').textContent,/Full progression/);
assert.ok(lesson.calls.play.length>0);
console.log('Passed hands-only rhythm commands, held chords, tracking-loss cancellation, preserved chord gestures, next-bar changes, Auto restoration, and production exercise-section playback.');

// Preview and Easy practice use precisely the same production scheduler and
// must emit the same guitar notes, velocities, strings and audio-clock times.
for(const actual of SONGS){
 const practice=studio(),preview=studio();
 for(const session of [practice,preview]){session.c.chosenSong=actual;session.c.lessonActive=true;}
 practice.c.keyboardPlay=true;preview.c.demo=true;
 for(let beat=0;beat<actual.totalBeats;beat++){
  practice.beat(beat);preview.beat(beat);
  assert.equal(practice.c.settings.rhythm,songBeatAt(actual,beat).rhythm);
 }
 assert.ok(practice.calls.play.length>0,actual.title+' must schedule guitar strokes');
 assert.deepEqual(JSON.parse(JSON.stringify(practice.calls.play)),JSON.parse(JSON.stringify(preview.calls.play)),actual.title+' preview and practice must match');
}
// Use the production lesson-only gesture mapping, not a separately coded alias.
const major=studio();major.c.chosenSong=SONGS.find(song=>song.id==='gulabi-aankhen');major.c.lessonActive=true;major.c.lessonPosition=12;major.c.$('training-mode').value='coach';
const baseStart=source.indexOf('const baseChord='),baseEnd=source.indexOf('\n',baseStart);
vm.runInContext(source.slice(baseStart,baseEnd).replace('const baseChord=','baseChord='),major.c);
major.frame(0,{chord:'Em',count:2});major.frame(80,{chord:'Em',count:2});major.beat(12);
assert.equal(major.c.chord,'E');assert.equal(major.calls.play[0][0],'E','The Gulabi E-major target must not sound Em.');
major.c.lessonActive=false;assert.equal(major.c.baseChord('E'),'E','Free play must retain its normal chord mapping.');
