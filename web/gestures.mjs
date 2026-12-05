export class SweepDetector {
  constructor(){this.reset();}
  reset(){this.anchor=null;this.side=0;this.previous=null;this.lastHit=-Infinity;this.candidate=0;this.since=0;}
  update(x,time,margin=.03){
    if(x==null){this.reset();return false;}
    if(this.previous==null||time-this.previous>250||time<=this.previous){this.reset();this.anchor=x;this.previous=time;return false;}
    this.previous=time;
    const distance=x-this.anchor;
    const side=distance>margin?1:distance<-margin?-1:0;
    if(side!==this.candidate){this.candidate=side;this.since=time;}
    if(side&&side!==this.side&&time-this.since>=35&&time-this.lastHit>=170){
      this.side=side;this.lastHit=time;return true;
    }
    // Recenter gradually when a hand has stayed far from its original position.
    if(time-this.lastHit>1200&&Math.abs(distance)>margin*4){this.anchor=x;this.side=0;}
    return false;
  }
}
function distance(hand,a,b,aspect=1){
  return Math.hypot((hand[a].x-hand[b].x)*aspect,hand[a].y-hand[b].y);
}
function jointAngle(hand,a,b,c,aspect=1){
  const ux=(hand[a].x-hand[b].x)*aspect,uy=hand[a].y-hand[b].y;
  const vx=(hand[c].x-hand[b].x)*aspect,vy=hand[c].y-hand[b].y;
  const length=Math.hypot(ux,uy)*Math.hypot(vx,vy);
  return length<1e-9?null:Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/length)))*180/Math.PI;
}
export function fingers(hand,aspect=1,sensitivity=0){
  const wrist=hand[0];let count=0;
  for(const tip of [8,12,16,20]){
    const dist=p=>Math.hypot((p.x-wrist.x)*aspect,p.y-wrist.y);
    const angle=jointAngle(hand,tip-3,tip-2,tip,aspect);
    // A short straight little finger should count even when its tip is only
    // slightly farther from the wrist than its middle joint.
    if(dist(hand[tip])>dist(hand[tip-2])*(1.04-.02*sensitivity) &&
       (angle===null||angle>145-10*sensitivity))count++;
  }
  return count;
}
export class StableChord {
  constructor(delay=180){this.delay=delay;this.reset();}
  reset(){this.candidate=null;this.since=0;}
  update(chord,time){
    if(chord!==this.candidate){this.candidate=chord;this.since=time;}
    return chord&&time-this.since>=this.delay?chord:null;
  }
}

export function handPose(hand,aspect=1,sensitivity=0) {
  const count=fingers(hand,aspect,sensitivity);
  const dist=(a,b)=>distance(hand,a,b,aspect);
  const palm=Math.max(dist(5,17),1e-6);
  const angle=jointAngle(hand,2,3,4,aspect);
  const thumbOut=dist(4,17)>dist(2,17)*(1.05-.02*sensitivity) && dist(4,5)>palm*(.28-.04*sensitivity) &&
    ((angle!==null&&angle>135)||dist(4,5)>dist(3,5)*1.15);
  const chord=count>=1&&count<=4?
    (thumbOut?['D','Em','A','Dm']:['C','G','Am','F'])[count-1]:null;
  return {count,thumbOut,chord};
}
export function gestureChord(hand,aspect=1) {
  return handPose(hand,aspect).chord;
}

export function isPlayPose(hand,aspect=1,sensitivity=0){
  if(!hand)return false;
  const pose=handPose(hand,aspect,sensitivity);
  if(pose.count!==1||!pose.thumbOut)return false;
  // Require the index specifically, rather than any one raised finger.
  const indexDistance=distance(hand,8,0,aspect);
  const middleDistance=distance(hand,6,0,aspect);
  const angle=jointAngle(hand,5,6,8,aspect);
  return indexDistance>middleDistance*(1.04-.02*sensitivity)&&(angle===null||angle>145-10*sensitivity);
}

export class HoldPlayer {
  constructor(){this.reset();}
  reset(){this.since=null;this.lastBeat=null;this.lastChord=null;this.previous=null;}
  update(enabled,chord,time,bpm=80,immediateChange=true){
    if(!enabled||!chord){this.reset();return false;}
    if(this.previous!==null&&(time-this.previous>250||time<=this.previous))this.reset();
    this.previous=time;
    if(this.since===null)this.since=time;
    if(time-this.since<160)return false;
    const interval=60000/Math.min(140,Math.max(40,bpm));
    if(this.lastBeat===null||(immediateChange&&chord!==this.lastChord)||time-this.lastBeat>=interval){
      const onBeat=this.lastBeat!==null&&time-this.lastBeat>=interval;
      this.lastBeat=onBeat&&time-this.lastBeat<interval*2?this.lastBeat+interval:time;
      this.lastChord=chord;return true;
    }
    this.lastChord=chord;
    return false;
  }
}

export class ChordLatch {
  constructor(delay=180){this.stable=new StableChord(delay);this.reset();}
  reset(){this.stable.reset();this.confirmed=null;this.lastGood=-Infinity;}
  update(candidate,time,visible=true){
    const next=this.stable.update(candidate,time);
    if(next){this.confirmed=next;this.lastGood=time;}
    // Changing fingers is not a mute command. A lost hand has a shorter grace.
    return time-this.lastGood<=(visible?700:200)?this.confirmed:null;
  }
}

export class PoseGate {
  constructor(attack=120,release=120){this.attack=attack;this.release=release;this.reset();}
  reset(){this.open=false;this.candidate=false;this.since=0;this.previous=null;}
  update(pose,time){
    if(this.previous!==null&&(time-this.previous>250||time<=this.previous))this.reset();
    this.previous=time;
    if(pose!==this.candidate){this.candidate=pose;this.since=time;}
    if(time-this.since>=(pose?this.attack:this.release))this.open=pose;
    return this.open;
  }
}

// A deliberate right fist followed by a chord shape is a rhythm command.
// Short transitions, tracking gaps and releasing the left play pose cancel it.
export class RhythmGesture {
  constructor({minimum=300,automatic=1200}={}){this.minimum=minimum;this.automatic=automatic;this.reset();}
  reset(){this.started=null;this.previous=null;}
  update(closed,released,time,enabled=true){
    if(!enabled||(!closed&&!released)||!Number.isFinite(time)){this.reset();return null;}
    if(this.previous!==null&&(time<=this.previous||time-this.previous>250))this.reset();
    this.previous=time;
    if(closed){if(this.started===null)this.started=time;return null;}
    if(this.started===null)return null;
    const duration=time-this.started;this.started=null;
    return duration>=this.automatic?'auto':duration>=this.minimum?'next':null;
  }
}

// Thumb/index separation is measured in palm widths so camera distance does
// not act as a volume knob. Smooth changes and hold the last level on dropout.
export class PinchVolume {
  constructor(){this.reset();}
  reset(){this.value=null;this.previous=null;}
  update(hand,time,aspect=1,enabled=true,current=70){
    if(!enabled||!hand||!Number.isFinite(time)){this.reset();return null;}
    if(![4,5,8,17].every(i=>Number.isFinite(hand[i]?.x)&&Number.isFinite(hand[i]?.y))){this.reset();return null;}
    const palm=distance(hand,5,17,aspect);
    if(palm<.01){this.reset();return null;}
    const gap=distance(hand,4,8,aspect)/palm;
    const target=Math.max(0,Math.min(100,(gap-.65)/1.6*100));
    if(this.previous===null||time<=this.previous||time-this.previous>300)this.value=current;
    const dt=this.previous===null?50:Math.max(1,Math.min(100,time-this.previous));this.previous=time;
    this.value+=(target-this.value)*(1-Math.exp(-dt/130));
    return Math.round(this.value);
  }
}
