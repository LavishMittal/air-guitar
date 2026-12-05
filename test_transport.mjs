import assert from 'node:assert/strict';
import {AudioTransport,StrumMotion} from './web/transport.mjs';
import {SONGS,songBeatAt,songEventsAt,songSlicesAt} from './web/songs.mjs';
import {GuitarEngine,CHORDS,soundingChord,voicingFor,TUNING} from './web/music.mjs';
import {ChordLatch,PoseGate,handPose,isPlayPose} from './web/gestures.mjs';

let now=0,callback=null,enabled=true;
const events=[],timer={setInterval(fn){callback=fn;return 1;},clearInterval(){callback=null;}};
const transport=new AudioTransport({clock:()=>now,timer,schedule:event=>{if(!enabled)return false;events.push(event);}});
transport.start({bpm:80});
for(now=.025;now<4;now+=.025)callback();
assert.deepEqual(events.map(event=>Number(event.when.toFixed(3))),[.05,.8,1.55,2.3,3.05,3.8]);
// No camera frame is involved above. Pausing the gate must not change the beat grid.
enabled=false;const position=transport.position;
for(;now<5;now+=.025)callback();
assert.equal(transport.position,position);
enabled=true;for(;now<6;now+=.025)callback();
assert.ok(events.some(event=>Number(event.when.toFixed(3))===5.3),'Resuming stays on the original beat grid.');
assert.equal(Number(events.at(-1).when.toFixed(3)),6.05);
const before=events.length;now=14;callback();
assert.equal(events.length,before+1,'A long delay must not burst missed beats.');
assert.ok(events.at(-1).when>=now);
transport.stop();assert.equal(callback,null);

// A synthetic fixture keeps fractional timing and sustain covered without
// presenting an unverified commercial-song arrangement to visitors.
const phrasing={chords:['Am','Em','F','Am'],beats:[4,1.5,2.5,4],styles:['fingerpick','sustain','sustain','sustain'],sections:['Picking','Hold','Change','Resolve'],rhythm:'fingerpick'};
assert.equal(songBeatAt(phrasing,4).chord,'Em');
assert.equal(songBeatAt(phrasing,5.5).chord,'F');
assert.equal(songBeatAt(phrasing,7).required,2.5);
assert.deepEqual(songSlicesAt(phrasing,5).map(s=>[s.offset,s.view.chord]),[[0,'Em'],[.5,'F']]);
assert.deepEqual(songEventsAt(phrasing,5).map(e=>[e.offset,e.chord]),[[.5,'F']],'A held-chord change must sound on the eighth note.');
assert.deepEqual(songEventsAt(phrasing,0,undefined,-4)[0].strings,[0],'Revoiced Fm must pick its low F bass.');
assert.equal(songEventsAt(phrasing,6).length,0,'Held chords must ring rather than retrigger every beat.');
assert.deepEqual(['Am','Dm','G','Em','F'].map(c=>soundingChord(c,-4)),['Fm','B♭m','E♭','Cm','D♭']);
for(const name of ['Am','Dm','G','Em','F']){
  const {frets,shift}=voicingFor(name,-4),notes=frets.flatMap((f,i)=>f<0?[]:[f+TUNING[i]+shift]);
  assert.ok(notes.every(n=>n>=40),'Transposition must use real guitar range.');
  assert.deepEqual(notes,CHORDS[soundingChord(name,-4)]);
}
const fastLatch=new ChordLatch(65),fastGate=new PoseGate(45,140);
assert.equal(fastLatch.update('Dm',0),null);assert.equal(fastLatch.update('Dm',80),'Dm');
assert.equal(fastLatch.update('G',100),'Dm');assert.equal(fastLatch.update('G',170),'G');
assert.equal(fastGate.update(true,0),false);assert.equal(fastGate.update(true,50),true);
assert.equal(fastGate.update(false,80),true);assert.equal(fastGate.update(false,230),false);
for(const song of SONGS){
  assert.equal(song.totalBeats%4,0);
  assert.ok(CHORDS[song.key]);
  assert.equal(song.recordingKey,undefined,'Generic exercises must not claim recording metadata.');
  for(let beat=0;beat<song.totalBeats;beat++){
    const view=songBeatAt(song,beat);assert.ok(CHORDS[view.chord]);assert.ok(view.hit<view.required);
    for(const event of songEventsAt(song,beat)){assert.ok(CHORDS[event.chord]);assert.ok(event.offset>=0&&event.offset<1);}
  }
}
const motion=new StrumMotion();assert.equal(motion.update(.3,0),null);
assert.equal(motion.update(.33,40),null);
const down=motion.update(.38,80);assert.equal(down.up,false);assert.ok(down.velocity>0);
assert.equal(motion.update(.34,120),null);
const up=motion.update(.27,240);assert.equal(up.up,true);
assert.equal(motion.update(null,280),null);assert.equal(motion.update(.1,320),null);

const guitar=new GuitarEngine();guitar.readyBanks.add('steel');
guitar.samples.set('steel:64',{buffer:{id:'E4'},normalization:1});
guitar.samples.set('steel:67',{buffer:{id:'G4'},normalization:.8});
assert.equal(guitar.sample(64,'warm').rate,1);
assert.equal(guitar.sample(76,'warm').buffer.id,'G4');
assert.equal(guitar.sample(76,'warm').rate,2**(9/12),'Fretboard notes must keep their requested pitch.');
assert.notDeepEqual(CHORDS.C,CHORDS.Am);assert.notDeepEqual(CHORDS.F,CHORDS.G);
console.log('Passed independent audio-clock timing, pause/stall safety, fractional phrasing, all exercise timelines, expressive strokes, and pitched fretboard samples.');
