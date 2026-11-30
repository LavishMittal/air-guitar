// The audio clock owns rhythm. Camera inference never triggers musical beats.
export class AudioTransport {
  constructor({clock,schedule,timer=globalThis,horizon=.10,interval=25}){
    Object.assign(this,{clock,schedule,timer,horizon,interval});
    this.bpm=80;this.position=0;this.running=false;this.handle=null;
  }
  start({bpm=this.bpm,position=this.position}={}){
    this.stop();this.bpm=bpm;this.position=position;this.next=this.clock()+.05;this.running=true;
    this.pump();this.handle=this.timer.setInterval(()=>this.pump(),this.interval);
  }
  pump(){
    if(!this.running)return;
    const now=this.clock(),duration=60/Math.max(30,Math.min(180,this.bpm));
    // After a suspended page, resume on one future beat; never burst old notes.
    if(this.next<now-.12)this.next=now+.025;
    while(this.running&&this.next<now+this.horizon){
      const accepted=this.schedule({when:this.next,beat:this.position,duration});
      if(accepted!==false)this.position++;
      this.next+=duration;
    }
  }
  stop(){this.running=false;if(this.handle!==null)this.timer.clearInterval(this.handle);this.handle=null;}
}

// Intentional vertical strokes for the optional expressive mode.
export class StrumMotion {
  setSensitivity(value=0){this.threshold=.055-.02*value;}
  reset(){this.previous=null;this.direction=0;this.distance=0;this.lastStroke=-Infinity;}
  constructor(){this.reset();this.setSensitivity();}
  update(y,time){
    if(y==null||!Number.isFinite(y)){this.reset();return null;}
    if(!this.previous||time-this.previous.time>250){this.previous={y,time};this.distance=0;return null;}
    const dt=Math.max(1,time-this.previous.time),dy=y-this.previous.y,direction=Math.sign(dy);
    this.previous={y,time};
    if(Math.abs(dy)<.003)return null;
    if(direction!==this.direction){this.direction=direction;this.distance=0;}
    this.distance+=Math.abs(dy);
    if(this.distance<this.threshold||time-this.lastStroke<110)return null;
    this.distance=0;this.lastStroke=time;
    return {up:direction<0,velocity:Math.min(1,Math.max(.3,Math.abs(dy)/dt*170))};
  }
}
