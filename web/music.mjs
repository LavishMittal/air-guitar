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

export const FRETS={C:[-1,3,2,0,1,0],G:[3,2,0,0,0,3],Am:[-1,0,2,2,1,0],F:[1,3,3,2,1,1],D:[-1,-1,0,2,3,2],Em:[0,2,2,0,0,0],A:[-1,0,2,2,2,0],Dm:[-1,-1,0,2,3,1]};
export const TUNING=[40,45,50,55,59,64];
export const RHYTHMS={
  down:{label:'Steady downstrokes',pattern:'D · D · D · D'},
  ballad:{label:'Acoustic ballad',pattern:'D — D U D U D U'},
  alternating:{label:'Down / up',pattern:'D U · D U · D U · D U'},
  fingerpick:{label:'Fingerpicked arpeggio',pattern:'Bass · 3 · 2 · 1 · 3 · 2 · 1 · 2'},
  sway:{label:'12/8 sway',pattern:'ONE-and-a TWO-and-a THREE-and-a FOUR-and-a'},
};
export function rhythmEvents(style,beat,chord){
  const strings=FRETS[chord].flatMap((f,i)=>f<0?[]:[i]);
  const treble=strings.slice(-4),pick=i=>[i===0?strings[0]:treble[Math.min(treble.length-1,i-1)]];
  const down={offset:0,up:false,velocity:beat%4===0?1:.78};
  if(style==='fingerpick'){
    const pair=[[0,2],[3,4],[2,3],[4,3]][beat%4];
    return pair.map((i,n)=>({offset:n*.5,up:false,strings:pick(i),velocity:n===0?.9:.65}));
  }
  if(style==='sway')return [down,{offset:1/3,up:true,strings:treble.slice(-2),velocity:.36},{offset:2/3,up:true,strings:treble.slice(-3),velocity:.45}];
  if(style==='alternating'||(style==='ballad'&&beat%4!==0))return [down,{offset:.5,up:true,strings:treble,velocity:.55}];
  return [down];
}

export class GuitarEngine {
  constructor(){
    this.cache=new Map();this.samples=new Map();this.readyBanks=new Set();this.bankLoads=new Map();
    this.voices=new Set();this.voiceGains=new Map();this.voiceStates=new Map();
    this.volume=.65;this.ambience=.15;this.muted=false;this.sourceStatus='Not loaded';this.lastSampleError='';
  }
  async init(){
    if(!this.context){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!Context)throw new Error('Your browser does not support Web Audio. Try Chrome or Edge.');
      const ctx=this.context=new Context({latencyHint:'interactive'});
      this.master=ctx.createGain();this.master.gain.value=this.volume*.75;
      const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-14;compressor.ratio.value=4;compressor.attack.value=.005;compressor.release.value=.16;
      this.analyser=ctx.createAnalyser();this.analyser.fftSize=512;this.analyser.smoothingTimeConstant=.8;this.waveData=new Uint8Array(this.analyser.fftSize);
      this.master.connect(compressor);compressor.connect(this.analyser);this.analyser.connect(ctx.destination);
      this.reverb=ctx.createConvolver();this.wet=ctx.createGain();this.wet.gain.value=this.ambience;
      const impulse=ctx.createBuffer(2,Math.floor(ctx.sampleRate*1.25),ctx.sampleRate);
      for(let c=0;c<2;c++){const d=impulse.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3)*.16;}
      this.reverb.buffer=impulse;this.reverb.connect(this.wet);this.wet.connect(this.master);
    }
    await this.context.resume();
  }
  bank(tone){return tone==='soft'?'nylon':'steel';}
  async prepare(tone='warm'){
    await this.init();const bank=this.bank(tone);
    if(this.readyBanks.has(bank)){this.sourceStatus='Recorded guitar';return true;}
    if(!this.bankLoads.has(bank)){
      const loading=(async()=>{
        this.sourceStatus='Loading guitar recordings';
        const response=await fetch('/samples/manifest.json');
        if(!response.ok)throw new Error('Guitar sample manifest is missing');
        const manifest=await response.json();
        if(manifest.license!=='CC0-1.0'||!manifest.banks?.[bank])throw new Error('Invalid guitar sample bank');
        const entries=Object.entries(manifest.banks[bank]),decoded=new Map();
        let cursor=0;
        await Promise.all(Array.from({length:4},async()=>{
          while(cursor<entries.length){
            const [midi,asset]=entries[cursor++];
            if(!/^\/samples\/(steel|nylon)\/\d{2}\.mp3$/.test(asset.url))throw new Error('Invalid sample path');
            const file=await fetch(asset.url);if(!file.ok)throw new Error(`Missing guitar note ${midi}`);
            const audio=await this.context.decodeAudioData(await file.arrayBuffer());
            decoded.set(`${bank}:${midi}`,audio);
          }
        }));
        for(const [key,buffer] of decoded)this.samples.set(key,buffer);
        this.readyBanks.add(bank);this.sourceStatus='Recorded guitar';this.lastSampleError='';return true;
      })().catch(error=>{
        this.lastSampleError=error.message;this.sourceStatus='Synthetic fallback';this.bankLoads.delete(bank);return false;
      });
      this.bankLoads.set(bank,loading);
    }
    return this.bankLoads.get(bank);
  }
  setVolume(value){this.volume=value;if(this.master&&!this.muted)this.master.gain.setTargetAtTime(value*.75,this.context.currentTime,.02);}
  setAmbience(value){this.ambience=value;if(this.wet)this.wet.gain.setTargetAtTime(value,this.context.currentTime,.02);}
  buffer(midi,tone){
    const bank=this.bank(tone);
    if(this.readyBanks.has(bank)&&this.samples.has(`${bank}:${midi}`))return this.samples.get(`${bank}:${midi}`);
    const key=`${midi}:${tone}`;
    if(!this.cache.has(key)){
      const data=pluck(440*2**((midi-69)/12),this.context.sampleRate,tone);
      const buffer=this.context.createBuffer(1,data.length,this.context.sampleRate);buffer.copyToChannel(data,0);this.cache.set(key,buffer);
    }
    return this.cache.get(key);
  }
  async warm(tone){return this.prepare(tone);}
  play(chord,tone='warm',up=false,options={}){
    if(!this.context||!FRETS[chord])return;
    const ctx=this.context,start=Math.max(ctx.currentTime+.006,options.when??0);
    this.muted=false;this.master.gain.setTargetAtTime(this.volume*.75,start,.008);
    const frets=FRETS[chord],velocity=Math.max(.12,Math.min(1,options.velocity??.8));
    // A changed fret damps that string; unchanged strings can keep resonating.
    for(const voice of this.voices){
      const state=this.voiceStates.get(voice);
      if(state&&frets[state.string]+TUNING[state.string]!==state.midi)this.releaseVoice(voice,.16,start);
    }
    while(this.voices.size>64){const old=this.voices.values().next().value;this.releaseVoice(old,.04);this.voices.delete(old);}
    let strings=(options.strings||frets.flatMap((f,i)=>f<0?[]:[i])).filter(i=>frets[i]>=0);
    if(up){if(!options.strings)strings=strings.slice(-4);strings=[...strings].reverse();}
    strings.forEach((string,i)=>{
      const midi=TUNING[string]+frets[string],when=start+i*(up?.009:.014);
      for(const old of this.voices)if(this.voiceStates.get(old)?.string===string)this.releaseVoice(old,.09,when);
      const source=ctx.createBufferSource();source.buffer=this.buffer(midi,tone);
      const gain=ctx.createGain(),filter=ctx.createBiquadFilter();filter.type='lowpass';
      filter.frequency.value=(tone==='bright'?12000:tone==='soft'?6000:8000)*(.55+velocity*.45);filter.Q.value=.45;
      const level=.65/Math.sqrt(6)*velocity*(string<2?.95:.85);
      gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(level,when+.003);
      source.connect(filter);filter.connect(gain);gain.connect(this.master);gain.connect(this.reverb);
      this.voices.add(source);this.voiceGains.set(source,gain);this.voiceStates.set(source,{string,midi,filter,endAt:Infinity});
      source.onended=()=>{this.voices.delete(source);this.voiceGains.delete(source);this.voiceStates.delete(source);source.disconnect();filter.disconnect();gain.disconnect();};
      source.start(when);source.stop(when+Math.min(source.buffer.duration||8,8));
    });
  }
  releaseVoice(voice,seconds,when=this.context.currentTime){
    const state=this.voiceStates.get(voice),end=when+seconds;
    if(state&&state.endAt<=end)return;
    if(state)state.endAt=end;
    const gain=this.voiceGains.get(voice);
    if(gain){gain.gain.cancelScheduledValues(when);gain.gain.setTargetAtTime(0,when,seconds/4);}
    try{voice.stop(end);}catch{}
  }
  mute(){
    this.muted=true;
    if(this.master){this.master.gain.cancelScheduledValues(this.context.currentTime);this.master.gain.setTargetAtTime(0,this.context.currentTime,.015);}
    for(const voice of this.voices)this.releaseVoice(voice,.06);
  }
}
