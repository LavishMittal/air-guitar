export const CHORDS = {
  C: [48,52,55,60,64], G: [43,47,50,55,59,67], Am: [45,52,57,60,64],
  F: [41,48,53,57,60,65], D: [50,57,62,66], Em: [40,47,52,55,59,64],
  A: [45,52,57,61,64], Dm: [50,57,62,65],
};

// A plucked-string delay loop: synthesize once per note/tone, reuse every strum.
export function pluck(frequency, sampleRate, tone='warm') {
  const length = Math.floor(sampleRate * 2.8);
  const delay = Math.max(2, Math.round(sampleRate / frequency));
  const output = new Float32Array(length);
  let seed = Math.round(frequency * 100);
  for (let i=0; i<delay; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    output[i] = (seed/4294967296*2-1)*0.7;
  }
  const damping = tone==='bright' ? .998 : tone==='soft' ? .989 : .995;
  for (let i=delay; i<length; i++) {
    output[i] = damping * .5 * (output[i-delay] + output[Math.max(0,i-delay-1)]);
  }
  let peak = .001;
  for(let i=0;i<length;i++) {
    output[i] *= Math.min(1,i/(sampleRate*.003)) * Math.min(1,(length-i)/(sampleRate*.04));
    peak = Math.max(peak,Math.abs(output[i]));
  }
  for(let i=0;i<length;i++) output[i] *= .7/peak;
  return output;
}

export class GuitarEngine {
  constructor({context}={}){
    this.context=context;
    this.samples=new Map();this.cache=new Map();this.readyBanks=new Set();this.bankLoads=new Map();
    this.voices=new Set();this.voiceStates=new Map();this.voiceGains=new Map();
    this.volume=.7;this.ambience=.12;this.muted=false;this.sequence=0;this.lastSampleError='';
  }
  async init(){
    if(!this.master){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!this.context&&!Context)throw new Error('Audio is unavailable in this browser. Try Chrome or Edge.');
      const ctx=this.context=this.context||new Context({latencyHint:'interactive'});
      this.master=ctx.createGain();this.master.gain.value=this.volume;
      this.compressor=ctx.createDynamicsCompressor();
      this.compressor.threshold.value=-12;this.compressor.knee.value=18;this.compressor.ratio.value=3;
      this.compressor.attack.value=.005;this.compressor.release.value=.18;
      this.analyser=ctx.createAnalyser();this.analyser.fftSize=512;this.waveData=new Uint8Array(512);
      this.master.connect(this.compressor);this.compressor.connect(this.analyser);this.analyser.connect(ctx.destination);
      this.reverb=ctx.createConvolver();this.wet=ctx.createGain();this.wet.gain.value=this.ambience;
      const impulse=ctx.createBuffer(2,ctx.sampleRate*.85,ctx.sampleRate);
      for(let channel=0;channel<2;channel++){
        const data=impulse.getChannelData(channel);
        for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,3)*.1;
      }
      this.reverb.buffer=impulse;this.reverb.connect(this.wet);this.wet.connect(this.master);
    }
    if(!this.context.startRendering&&this.context.state!=='running')await this.context.resume();
  }
  bank(tone){return tone==='soft'?'nylon':'steel';}
  async prepare(tone='warm'){
    await this.init();const bank=this.bank(tone);
    if(this.readyBanks.has(bank))return true;
    if(!this.bankLoads.has(bank)){
      const load=(async()=>{
        const response=await fetch('/samples/manifest.json',{signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw new Error('Guitar recordings were not found. Reload or retry the sound.');
        const manifest=await response.json();
        if(manifest.license!=='CC0-1.0'||!manifest.banks?.[bank])throw new Error('Invalid guitar recordings.');
        const entries=Object.entries(manifest.banks[bank]),decoded=new Map();let cursor=0;
        await Promise.all(Array.from({length:4},async()=>{
          while(cursor<entries.length){
            const [midi,asset]=entries[cursor++];
            if(!/^\/samples\/(steel|nylon)\/\d{2}\.mp3$/.test(asset.url))throw new Error('Invalid recording path.');
            const response=await fetch(asset.url,{signal:AbortSignal.timeout(15000)});
            if(!response.ok)throw new Error(`Recording ${midi} is missing.`);
            const buffer=await this.context.decodeAudioData(await response.arrayBuffer());
            // Match note levels using the attack's RMS; retain the recorded decay.
            let sum=0,peak=0,n=Math.min(buffer.length,Math.floor(buffer.sampleRate*.4));
            for(let channel=0;channel<buffer.numberOfChannels;channel++){
              const data=buffer.getChannelData(channel);
              for(let i=0;i<n;i++){sum+=data[i]*data[i];peak=Math.max(peak,Math.abs(data[i]));}
            }
            const rms=Math.sqrt(sum/Math.max(1,n*buffer.numberOfChannels));
            decoded.set(`${bank}:${midi}`,{buffer,normalization:Math.min(3.5,.14/Math.max(.01,rms),.92/Math.max(.01,peak))});
          }
        }));
        for(const [key,value] of decoded)this.samples.set(key,value);
        this.readyBanks.add(bank);this.lastSampleError='';return true;
      })().catch(error=>{this.lastSampleError=error.message;this.bankLoads.delete(bank);return false;});
      this.bankLoads.set(bank,load);
    }
    return this.bankLoads.get(bank);
  }
  async warm(tone){return this.prepare(tone);}
  setVolume(value){this.volume=value;if(this.master&&!this.muted)this.master.gain.setTargetAtTime(value,this.context.currentTime,.02);}
  setAmbience(value){this.ambience=value;if(this.wet)this.wet.gain.setTargetAtTime(value,this.context.currentTime,.03);}
  sample(midi,tone){
    const bank=this.bank(tone);
    if(this.readyBanks.has(bank)){
      const notes=[...this.samples.keys()].filter(key=>key.startsWith(bank+':')).map(key=>Number(key.split(':')[1]));
      const nearest=notes.reduce((a,b)=>Math.abs(b-midi)<Math.abs(a-midi)?b:a,notes[0]);
      const sample=this.samples.get(`${bank}:${nearest}`);
      if(sample)return {...(sample.buffer?sample:{buffer:sample,normalization:1}),rate:2**((midi-nearest)/12)};
    }
    const key=`${midi}:${tone}`;
    if(!this.cache.has(key)){
      const data=pluck(440*2**((midi-69)/12),this.context.sampleRate,tone);
      const buffer=this.context.createBuffer(1,data.length,this.context.sampleRate);buffer.copyToChannel(data,0);this.cache.set(key,buffer);
    }
    return {buffer:this.cache.get(key),normalization:1,rate:1};
  }
  buffer(midi,tone){return this.sample(midi,tone).buffer;}
  play(chord,tone='warm',up=false,options={}){
    if(!this.context||!FRETS[chord])return;
    const start=Math.max(this.context.currentTime+.006,options.when??0);
    const {frets,shift}=voicingFor(chord,options.transpose||0);
    for(const voice of this.voices){
      const state=this.voiceStates.get(voice);
      if(state&&(frets[state.string]<0||frets[state.string]+TUNING[state.string]+shift!==state.midi))this.releaseVoice(voice,.14,start);
    }
    let strings=(options.strings||frets.flatMap((f,i)=>f<0?[]:[i])).filter(i=>frets[i]>=0);
    if(up)strings=[...(options.strings?strings:strings.slice(-4))].reverse();
    const stroke=this.sequence++;
    strings.forEach((string,i)=>this.playNote(TUNING[string]+frets[string]+shift,tone,{
      ...options,string,when:start+i*(up?.012:.019),
      velocity:(options.velocity??.8)*(string<2?1:.82)*(1+Math.sin(stroke*2.4+string)*.035)
    }));
  }
  playNote(midi,tone='warm',options={}){
    if(!this.context)return;
    const ctx=this.context,when=Math.max(ctx.currentTime+.006,options.when??0),string=options.string??5;
    const velocity=Math.max(.08,Math.min(1,options.velocity??.8));
    for(const old of this.voices)if(this.voiceStates.get(old)?.string===string)this.releaseVoice(old,.075,when);
    while(this.voices.size>72){const old=this.voices.values().next().value;this.releaseVoice(old,.03,when);this.voices.delete(old);}
    const sample=this.sample(midi,tone),source=ctx.createBufferSource();source.buffer=sample.buffer;
    if(source.playbackRate)source.playbackRate.value=sample.rate;
    if(source.detune)source.detune.value=Math.sin(this.sequence++*1.7)*1.2;
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain();filter.type='lowpass';
    filter.frequency.value=(tone==='bright'?12500:tone==='soft'?6800:9500)*(.6+velocity*.4);filter.Q.value=.45;
    const level=.36*velocity*sample.normalization;
    gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(level,when+.003);
    source.connect(filter);filter.connect(gain);gain.connect(this.master);gain.connect(this.reverb);
    this.muted=false;this.master.gain.setTargetAtTime(this.volume,when,.008);
    this.voices.add(source);this.voiceGains.set(source,gain);this.voiceStates.set(source,{string,midi,filter,endAt:Infinity});
    source.onended=()=>{this.voices.delete(source);this.voiceGains.delete(source);this.voiceStates.delete(source);source.disconnect();filter.disconnect();gain.disconnect();};
    source.start(when);source.stop(when+Math.min(sample.buffer.duration/sample.rate||8,8));
    if(options.palmMute)this.releaseVoice(source,.22,when+.08);
  }
  releaseVoice(voice,seconds,when=this.context.currentTime){
    const state=this.voiceStates.get(voice),end=when+seconds;
    if(state&&state.endAt<=end)return;if(state)state.endAt=end;
    const param=this.voiceGains.get(voice)?.gain;
    if(param){if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(when);else param.cancelScheduledValues(when);param.setTargetAtTime(0,when,seconds/4);}
    try{voice.stop(end);}catch{}
  }
  click(when,accent=false){
    const ctx=this.context,osc=ctx.createOscillator(),gain=ctx.createGain();osc.frequency.value=accent?1200:850;
    gain.gain.setValueAtTime(.035,when);gain.gain.exponentialRampToValueAtTime(.001,when+.04);
    osc.connect(gain);gain.connect(this.master);osc.onended=()=>{osc.disconnect();gain.disconnect();};osc.start(when);osc.stop(when+.05);
  }
  mute(){
    this.muted=true;if(!this.context)return;
    this.master.gain.cancelScheduledValues(this.context.currentTime);this.master.gain.setTargetAtTime(0,this.context.currentTime,.015);
    for(const voice of this.voices)this.releaseVoice(voice,.06);
  }
}

export const FRETS={C:[-1,3,2,0,1,0],G:[3,2,0,0,0,3],Am:[-1,0,2,2,1,0],F:[1,3,3,2,1,1],D:[-1,-1,0,2,3,2],Em:[0,2,2,0,0,0],A:[-1,0,2,2,2,0],Dm:[-1,-1,0,2,3,1]};
Object.assign(FRETS,{E:[0,2,2,1,0,0],Bm:[-1,2,4,4,3,2],B7:[-1,2,1,2,0,2],Em7:[0,2,2,0,3,0],Cadd9:[-1,3,2,0,3,0],A7:[-1,0,2,0,2,0],Fmaj7:[-1,-1,3,2,1,0],Fm:[1,3,3,1,1,1],'B♭m':[-1,1,3,3,2,1],'E♭':[-1,6,8,8,8,6],Cm:[-1,3,5,5,4,3],'D♭':[-1,4,6,6,6,4]});
export const TUNING=[40,45,50,55,59,64];
for(const [name,frets] of Object.entries(FRETS))CHORDS[name]=frets.flatMap((f,i)=>f<0?[]:[f+TUNING[i]]);
const PITCH_CLASSES=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
export function soundingChord(name,shift=0){
  const [,root,quality]=name.match(/^([A-G](?:♭|#)?)(.*)$/),pitch={'C':0,'D♭':1,'D':2,'E♭':3,'E':4,'F':5,'G♭':6,'G':7,'A♭':8,'A':9,'B♭':10,'B':11}[root];
  return PITCH_CLASSES[((pitch+shift)%12+12)%12]+quality;
}
export function voicingFor(name,shift=0){
  // A negative virtual capo can fall below a real guitar's low E. Use a real
  // standard-tuning shape in the destination key instead whenever available.
  const destination=soundingChord(name,shift);
  return shift<0&&FRETS[destination]?{frets:FRETS[destination],shift:0}:{frets:FRETS[name],shift};
}
export const NOTE_NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const noteName=midi=>NOTE_NAMES[((midi%12)+12)%12]+(Math.floor(midi/12)-1);
export const RHYTHMS={
  down:{label:'Steady downstrokes · DDDD',pattern:'D · D · D · D',steps:'D-D-D-D-'},
  ballad:{label:'Acoustic ballad · DDUDUDU',pattern:'D — D U D U D U',steps:'D-DUDUDU'},
  alternating:{label:'Down / up · DUDUDUDU',pattern:'D U · D U · D U · D U',steps:'DUDUDUDU'},
  island:{label:'Classic pop / island · DDUUDU',pattern:'D — D U — U D U',steps:'D-DU-UDU'},
  campfire:{label:'Campfire · DDUUD',pattern:'D — D U — U D —',steps:'D-DU-UD-'},
  folk:{label:'Folk / country · DDUDDU',pattern:'D — D U D — D U',steps:'D-DUD-DU'},
  rock:{label:'Driving rock · DDDDU',pattern:'D — D — D — D U',steps:'D-D-D-DU'},
  slowpop:{label:'Slow pop · DUDU',pattern:'D — — U D — — U',steps:'D--UD--U'},
  offbeat:{label:'Offbeat upstrokes · UUUU',pattern:'— U — U — U — U',steps:'-U-U-U-U'},
  shuffle:{label:'Blues shuffle · swung DUDUDUDU',pattern:'D — U · D — U · D — U · D — U',steps:'D-UD-UD-UD-U',subdivision:3},
  sixteenth:{label:'16th-note pop groove',pattern:'D — — — / D U D U / — — D U / D U D U',steps:'D---DUDU--DUDUDU',subdivision:4},
  sunshine:{label:'Acoustic folk · 16th-note turn',pattern:'D — U — / D — — — / D U D U / — — D —',steps:'D-U-D---DUDU--D-',subdivision:4},
  half:{label:'Two gentle downstrokes · DD',pattern:'D — — — D — — —',steps:'D---D---'},
  fingerpick:{label:'Fingerpicked arpeggio',pattern:'Bass · 3 · 2 · 1 · 3 · 2 · 1 · 2'},
  bass:{label:'Bass + chord',pattern:'BASS · D U · BASS · D U'},
  sway:{label:'12/8 sway',pattern:'ONE-and-a TWO-and-a THREE-and-a FOUR-and-a'},
  sustain:{label:'Let chords ring',pattern:'One stroke at each chord change · hold'},
  backbeat:{label:'Soul backbeat',pattern:'BASS · BRUSH · BASS · BRUSH'},
  reggae:{label:'Light offbeat',pattern:'bass & BRUSH · & BRUSH · bass & BRUSH · & BRUSH'},
};
// Free-play rhythm changes take effect at the next bar, without restarting it.
export class RhythmControl {
  constructor(pattern='island'){this.reset(pattern);}
  reset(pattern='island'){this.pattern=RHYTHMS[pattern]?pattern:'island';this.pending=null;}
  request(pattern,playing=false){
    if(!RHYTHMS[pattern])return false;
    if(playing)this.pending=pattern;else{this.pattern=pattern;this.pending=null;}
    return true;
  }
  atBeat(beat){
    if(this.pending!==null&&beat%4===0){this.pattern=this.pending;this.pending=null;}
    return this.pattern;
  }
}
export function rhythmEvents(style,beat,chord,transpose=0){
  const strings=voicingFor(chord,transpose).frets.flatMap((f,i)=>f<0?[]:[i]);
  const treble=strings.slice(-4),pick=i=>[i===0?strings[0]:treble[Math.min(treble.length-1,i-1)]];
  const down={offset:0,up:false,velocity:beat%4===0?1:.78};
  const preset=RHYTHMS[style];
  if(preset?.steps){
    const subdivision=preset.subdivision||2;
    return [...preset.steps.slice((beat%4)*subdivision,(beat%4+1)*subdivision)].flatMap((direction,i)=>direction==='-'?[]:[{
      offset:i/subdivision,up:direction==='U',velocity:direction==='U'?.55:i===0?down.velocity:.68,
      ...(direction==='U'?{strings:treble}:{})
    }]);
  }
  if(style==='fingerpick'){
    const pair=[[0,2],[3,4],[2,3],[4,3]][beat%4];
    return pair.map((i,n)=>({offset:n*.5,up:false,strings:pick(i),velocity:n===0?.9:.65}));
  }
  if(style==='bass')return beat%2===0?[{offset:0,up:false,strings:strings.slice(0,2),velocity:.95}]:[{...down,strings:treble,velocity:.7},{offset:.5,up:true,strings:treble,velocity:.45}];
  if(style==='sustain')return beat%4===0?[down]:[];
  if(style==='backbeat')return [{...down,strings:beat%2===0?strings.slice(0,2):treble,velocity:beat%2===0?.85:.6}];
  if(style==='reggae')return [...(beat%2===0?[{...down,strings:strings.slice(0,1),velocity:.75}]:[]),{offset:.5,up:false,strings:treble,velocity:.5}];
  if(style==='sway')return [down,{offset:1/3,up:false,strings:treble.slice(-2),velocity:.36},{offset:2/3,up:false,strings:treble.slice(-3),velocity:.45}];
  if(style==='alternating'||(style==='ballad'&&beat%4!==0))return [down,{offset:.5,up:true,strings:treble,velocity:.55}];
  return [down];
}
