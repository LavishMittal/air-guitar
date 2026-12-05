import assert from 'node:assert/strict';
import {SweepDetector,StableChord} from './web/gestures.mjs';
import {CHORDS,pluck} from './web/music.mjs';
const sweep=new SweepDetector();
assert.equal(sweep.update(.5,0),false);
assert.equal(sweep.update(.55,50),false);
assert.equal(sweep.update(.55,100),true);
assert.equal(sweep.update(.55,300),false,'held position must not retrigger');
assert.equal(sweep.update(.45,350),false);
assert.equal(sweep.update(.45,400),true,'reverse sweep should strum');
sweep.update(null,450);
assert.equal(sweep.update(.7,500),false,'reappearance must not strum');
assert.equal(sweep.update(.3,1000),false,'discard stale frame');
const stable=new StableChord();
assert.equal(stable.update('C',0),null);
assert.equal(stable.update('G',100),null);
assert.equal(stable.update('G',300),'G');
assert.equal(stable.update(null,400),null);
for(const tone of ['warm','bright','soft']){
  const samples=pluck(220,44100,tone);
  assert.equal(samples.length,123479);
  assert(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=.701));
  assert(samples.some(x=>Math.abs(x)>.1));
}
assert.deepEqual(CHORDS.F.map(n=>n%12),[5,0,5,9,0,5]);
console.log('Browser logic checks passed: sweeps, cooldown, tracking loss, chord stability, audio samples, F voicing.');

// Every illustrated chord must match both thumb positions in recognition.
const {gestureChord}=await import('./web/gestures.mjs');
const {GESTURES,handIcon}=await import('./web/hand-icons.mjs');
for(const [name,gesture] of Object.entries(GESTURES)){
  const hand=Array.from({length:21},()=>({x:0,y:0}));
  for(const [i,tip] of [8,12,16,20].entries()){
    const x=.2-i*.15;
    hand[tip-3]={x,y:-.5};hand[tip-2]={x,y:-.8};
    hand[tip]={x,y:i<gesture.count?-1.2:-.3};
  }
  hand[2]={x:.45,y:-.15};
  hand[3]=gesture.thumb?{x:.65,y:-.3}:{x:.2,y:-.3};
  hand[4]=gesture.thumb?{x:.95,y:-.35}:{x:.1,y:-.45};
  assert.equal(gestureChord(hand),name);
  const {handPose}=await import('./web/gestures.mjs');
  assert.equal(handPose(hand,1,1).chord,name,'Responsive geometry must retain all eight chord mappings.');
  const rotated=hand.map(({x,y})=>({x:-y*.5+2,y:x*.5+3}));
  assert.equal(gestureChord(rotated),name,'gesture should survive scale and rotation');
  assert(handIcon(name).includes('role="img"'));
}
console.log('All eight illustrated chord gestures match recognition, including scaled/rotated hands.');

const {HoldPlayer,isPlayPose}=await import('./web/gestures.mjs');
function poseFor(count,thumb=true){
  const hand=Array.from({length:21},()=>({x:0,y:0}));
  for(const [i,tip] of [8,12,16,20].entries()){
    const x=.2-i*.15;hand[tip-3]={x,y:-.5};hand[tip-2]={x,y:-.8};hand[tip]={x,y:i<count?-1.2:-.3};
  }
  hand[2]={x:.45,y:-.15};hand[3]=thumb?{x:.6,y:-.25}:{x:.2,y:-.3};hand[4]=thumb?{x:.75,y:-.3}:{x:.1,y:-.45};
  return hand;
}
const dm=poseFor(4);dm[20].y=-.85;
assert.equal(gestureChord(dm),'Dm','short little finger and modest thumb opening must detect Dm');
assert(isPlayPose(poseFor(1)));
assert(!isPlayPose(poseFor(1,false)),'folded thumb must not enable audio');
assert(!isPlayPose(poseFor(4)),'open palm must not enable audio');
const wrongFinger=poseFor(0);wrongFinger[12].y=-1.2;
assert(!isPlayPose(wrongFinger),'middle finger cannot replace the left index');
assert(!isPlayPose(wrongFinger,1,1),'Responsive mode must still require the index specifically.');
const relaxed=poseFor(1);relaxed[8]={x:.4,y:-1.03};
assert(!isPlayPose(relaxed,1,0),'Steady mode keeps its stricter extension rule.');
assert(isPlayPose(relaxed,1,1),'Responsive mode accepts a slightly bent index.');
assert(!isPlayPose(null));
const hold=new HoldPlayer(),beats=[];
for(let t=0;t<=960;t+=40)if(hold.update(true,'C',t,80))beats.push(t);
assert.deepEqual(beats,[160,920],'holding still generates steady beats');
assert(hold.update(true,'Dm',1000,80),'chord change sounds without a sweep');
assert(!hold.update(false,'Dm',1040,80));
assert(!hold.update(true,'Dm',1080,80),'require stable pose after release');
assert(!hold.update(true,'Dm',2000,80),'camera gap must not cause an immediate note');
const guided=new HoldPlayer();
for(let t=0;t<=200;t+=40)guided.update(true,'C',t,80,false);
assert(!guided.update(true,'G',240,80,false),'guide chord changes must wait for the next beat');
console.log('Passed Dm regression, left-hand gate, held beats, chord changes and dropout safety.');

const {ChordLatch,PoseGate}=await import('./web/gestures.mjs');
const latch=new ChordLatch();
assert.equal(latch.update('C',0),null);
assert.equal(latch.update('C',200),'C');
assert.equal(latch.update(null,250,true),'C','changing fingers must keep the last chord');
assert.equal(latch.update('G',300,true),'C');
assert.equal(latch.update('G',500,true),'G');
assert.equal(latch.update(null,650,false),'G','brief tracking dropout should not cut notes');
assert.equal(latch.update(null,750,false),null,'a lost hand eventually stops new notes');
const poseGate=new PoseGate();
assert(!poseGate.update(true,0));assert(poseGate.update(true,150));
assert(poseGate.update(false,190),'one bad pose frame should not mute');
assert(poseGate.update(true,230));assert(poseGate.update(false,270));
assert(!poseGate.update(false,400),'lowering the play hand still pauses');
const steady=new HoldPlayer(),schedule=[];
for(let t=0;t<=1750;t+=50)if(steady.update(true,t<550?'C':'G',t,80,false))schedule.push(t);
assert.deepEqual(schedule,[200,950,1700],'chord changes must preserve beat spacing');
const {GuitarEngine,FRETS,TUNING,RHYTHMS,rhythmEvents}=await import('./web/music.mjs');
for(const [name,frets] of Object.entries(FRETS)){
  assert.deepEqual(frets.flatMap((f,i)=>f<0?[]:[f+TUNING[i]]),CHORDS[name]);
  assert([0,1,2,3].flatMap(b=>rhythmEvents('fingerpick',b,name)).some(event=>event.strings.includes(5)),'fingerpicking must include the high E string');
  for(const style of Object.keys(RHYTHMS))for(let beat=0;beat<4;beat++){
    const events=rhythmEvents(style,beat,name);
    assert(events.length>0||style==='sustain'||RHYTHMS[style].steps?.slice(beat*(RHYTHMS[style].subdivision||2),(beat+1)*(RHYTHMS[style].subdivision||2)).split('').every(stroke=>stroke==='-'));
    for(const event of events){assert(event.offset>=0&&event.offset<1);assert(event.velocity>0&&event.velocity<=1);if(event.strings)assert(event.strings.every(i=>frets[i]>=0));}
  }
}
assert.equal([0,1,2,3].flatMap(b=>rhythmEvents('ballad',b,'C')).length,7);
assert.equal([0,1,2,3].flatMap(b=>rhythmEvents('sway',b,'C')).length,12);
assert.equal(Object.keys(RHYTHMS).length,19);
// Absolute positions are an independent musical expectation, not generated from
// the pattern grid: skip beat 3's downstroke, keeping the preceding chord ringing.
const bar=style=>[0,1,2,3].flatMap(beat=>rhythmEvents(style,beat,'C').map(e=>[beat+e.offset,e.up?'U':'D']));
assert.deepEqual(bar('island'),[[0,'D'],[1,'D'],[1.5,'U'],[2.5,'U'],[3,'D'],[3.5,'U']]);
assert.deepEqual(bar('campfire'),[[0,'D'],[1,'D'],[1.5,'U'],[2.5,'U'],[3,'D']]);
assert.deepEqual(bar('folk'),[[0,'D'],[1,'D'],[1.5,'U'],[2,'D'],[3,'D'],[3.5,'U']]);
assert.deepEqual(bar('rock'),[[0,'D'],[1,'D'],[2,'D'],[3,'D'],[3.5,'U']]);
assert.deepEqual(bar('slowpop'),[[0,'D'],[1.5,'U'],[2,'D'],[3.5,'U']]);
assert.deepEqual(bar('offbeat'),[[.5,'U'],[1.5,'U'],[2.5,'U'],[3.5,'U']]);
assert.equal(rhythmEvents('shuffle',0,'C')[1].offset,2/3);
assert.deepEqual(rhythmEvents('sixteenth',1,'C').map(e=>e.offset),[0,.25,.5,.75]);
for(const style of Object.keys(RHYTHMS))for(let beat=0;beat<4;beat++){
  assert.deepEqual(rhythmEvents(style,beat,'C').map(e=>[e.offset,e.up]),rhythmEvents(style,beat+4,'G').map(e=>[e.offset,e.up]),'Chord changes and repeats must preserve rhythmic timing.');
}
const engine=new GuitarEngine(),stops=[],starts=[];
const param=()=>({value:0,setTargetAtTime(){},cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}});
engine.context={currentTime:1,
  createBufferSource:()=>({connect(){},disconnect(){},start(time){starts.push(time);},stop(time){stops.push(time);}}),
  createBiquadFilter:()=>({frequency:{value:0},Q:{value:0},connect(){},disconnect(){}}),
  createGain:()=>({gain:param(),connect(){},disconnect(){}})};
engine.master={gain:param()};engine.reverb={};engine.sample=()=>({buffer:{duration:4},rate:1,normalization:1});
engine.play('C');assert.equal(starts.length,5);
engine.play('C');assert(stops.some(t=>t<1.3&&t>1.05),'replucked strings must fade, not hard-stop');
engine.play('G');assert(stops.every(t=>t>1.03),'no abrupt stop at the current audio time');
const before=starts.length;engine.play('G','warm',true);assert.equal(starts.length-before,4,'upstroke should brush four treble strings');
const picking=starts.length;engine.play('C','soft',false,{strings:[3],when:2});assert.equal(starts.length-picking,1);assert.equal(starts.at(-1),2);
const {readFileSync}=await import('node:fs');const {createHash}=await import('node:crypto');
const manifest=JSON.parse(readFileSync(new URL('./web/samples/manifest.json',import.meta.url)));
assert.equal(manifest.license,'CC0-1.0');
let sampleCount=0;
for(const bank of Object.values(manifest.banks))for(const [midi,asset] of Object.entries(bank)){
  assert(Number(midi)>=40&&Number(midi)<=84);
  const bytes=readFileSync(new URL('./web'+asset.url,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);sampleCount++;
}
assert.equal(sampleCount,90);
console.log('Passed recorded-guitar checks: 90 verified samples, real six-string voicings, upstrokes, picking, soft string damping, and rhythm subdivisions.');

const {PinchVolume}=await import('./web/gestures.mjs');
const pinchHand=(ratio,scale=1)=>{const h=Array.from({length:21},()=>({x:0,y:0}));h[5]={x:.2*scale,y:0};h[17]={x:.4*scale,y:0};h[4]={x:.1*scale,y:.1*scale};h[8]={x:(.1+.2*ratio)*scale,y:.1*scale};return h;};
const close=new PinchVolume(),wide=new PinchVolume();let low,high;
for(let time=0;time<=1500;time+=50){low=close.update(pinchHand(.4),time,1,true,70);high=wide.update(pinchHand(2.5),time,1,true,70);}
assert.equal(low,0);assert.equal(high,100);
const near=new PinchVolume(),far=new PinchVolume();
for(let time=0;time<=400;time+=50)assert.equal(near.update(pinchHand(1.4),time),far.update(pinchHand(1.4,.5),time),'Camera distance must not change volume.');
assert.equal(near.update(null,450),null);assert.equal(near.update(pinchHand(1),500,1,false),null);
assert.equal(near.update([],550),null);
const smooth=new PinchVolume();const first=smooth.update(pinchHand(2.5),0,1,true,20);assert.ok(first>20&&first<100,'A new pose must fade toward its target instead of jumping.');
console.log('Passed left thumb/index volume range, palm normalization, smoothing, pose release and tracking-loss safety.');
