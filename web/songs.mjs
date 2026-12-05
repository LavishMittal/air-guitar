import {rhythmEvents,RHYTHMS} from './music.mjs';
// Guided guitar accompaniments with explicit sources and scope.
function song(spec,phrases){
  const chords=[],beats=[],sections=[],styles=[];
  for(const phrase of phrases)for(let repeat=0;repeat<(phrase.repeat||1);repeat++){
    phrase.chords.forEach((chord,i)=>{chords.push(chord);beats.push(phrase.beats[i]);sections.push(phrase.name);styles.push(phrase.rhythm||spec.rhythm);});
  }
  return {...spec,chords,beats,sections,styles,totalBeats:beats.reduce((a,b)=>a+b,0)};
}
// Short, sourced beginner guitar accompaniments. These do not contain vocals
// or claim to reproduce the complete commercial recording or its lead melody.
export const SONGS=[
  song({id:'give-me-some-sunshine',title:'Give Me Some Sunshine',artist:'Suraj Jagan & Sharman Joshi · 3 Idiots',language:'Hindi',level:'Start here · 3 chords',key:'C',tempo:97,rhythm:'sunshine',section:'Chorus · 8 bars',
    source:'https://abhiguitar.com/bollywood-songs/guitar-chords-give-me-some-sunshine-3-idiots/',
    tip:'C and G share each four-beat bar. After three C/G pairs, use F then G. Start at 70% speed; sing the tune over your guitar part.',
    note:'Beginner chorus accompaniment in C. The sixteenth-note turn follows the linked guitar lesson; chord holds are arranged for this short practice loop. Vocals and lead melody are not included.'},[
    {name:'Chorus · first pass',chords:['C','G','C','G','C','G','F','G'],beats:[2,2,2,2,2,2,2,2]},
    {name:'Chorus · repeat',chords:['C','G','C','G','C','G','F','G'],beats:[2,2,2,2,2,2,2,2]}
  ]),
  song({id:'papa-kehte-hain',title:'Papa Kehte Hain',artist:'Udit Narayan · Qayamat Se Qayamat Tak',language:'Hindi',level:'Next step · 4 chords',key:'C',tempo:95,rhythm:'down',section:'Opening chorus · 8 bars',
    source:'https://strumtheguitar.com/wp-content/uploads/2016/07/Papa-Kehte-Hain-Bada-Naam-Karega-Guitar-Chords.pdf',
    tip:'The opening C/Am and F/G changes happen after two beats. Later chords last a full four-beat bar. Follow the beat numbers, not one full pattern per chord.',
    note:'Opening eight-bar guitar chorus from the linked chart, at its 95 BPM lesson pulse. Open guitar voicings are used. This is accompaniment to sing over, not the vocal tune.'},[
    {name:'Opening changes',chords:['C','Am','F','G','C','F','G'],beats:[2,2,2,2,4,2,2]},
    {name:'Longer holds',chords:['C','Am','F','G'],beats:[4,4,4,4]}
  ]),
  song({id:'gulabi-aankhen',title:'Gulabi Aankhen',artist:'Mohammed Rafi · acoustic guitar version',language:'Hindi',level:'Next step · 4 chords',key:'Am',tempo:150,rhythm:'island',gestures:{E:'Em'},section:'Main refrain · 8 bars',
    source:'https://mjmusicnotes.com/gulabi-aankhen-guitar-chords/',
    tip:'Repeat Am → G → F → E. E must be MAJOR. In this lesson only, the Em hand shape (2 fingers up, thumb out) plays E major. Use 70% speed while learning.',
    note:'Am/G/F/E harmony follows the linked lesson. DDUUDU is an easier acoustic-cover pattern, not a transcription of the recording. The 150 BPM pulse is a starting reference, not a tempo map. Sing the melody over these chords.'},[
    {name:'Refrain · first pass',chords:['Am','G','F','E'],beats:[4,4,4,4]},
    {name:'Refrain · repeat',chords:['Am','G','F','E'],beats:[4,4,4,4]}
  ]),
  song({id:'leaving-on-a-jet-plane',title:'Leaving on a Jet Plane',artist:'John Denver',language:'English',level:'Start here · 3 chords',key:'G',tempo:136,rhythm:'half',section:'Opening verse · 8 bars',
    source:'https://strumtheguitar.com/wp-content/uploads/2016/12/Leaving-on-a-Jet-Plane-John-Denver-Guitar-Chords.pdf',
    tip:'Alternate G and C three times, then hold D for two bars. The guitar brushes on beats 1 and 3. Start at 70% speed to learn the changes.',
    note:'Opening eight-bar verse accompaniment from the linked G-key chart, using its 136 BPM pulse and half-note strums. It omits the vocal melody and does not claim to duplicate a particular studio version.'},[
    {name:'Verse · alternating chords',chords:['G','C','G','C','G','C'],beats:[4,4,4,4,4,4]},
    {name:'Verse · D turnaround',chords:['D'],beats:[8]}
  ]),
  song({id:'knockin-on-heavens-door',title:'Knockin’ on Heaven’s Door',artist:'Bob Dylan',language:'English',level:'Next step · 4 chords',key:'G',tempo:69,rhythm:'ballad',section:'Main phrase · 8 bars',
    source:'https://www.fender.com/articles/chords/learn-to-play-knockin-on-heavens-door',
    tip:'G and D last two beats each. Am lasts four. Repeat G and D, then resolve to C for four beats. Keep the strum moving across the chord change.',
    note:'Beginner G-key acoustic accompaniment using G/D/Am/C. This short loop uses a gentle ballad pattern and a 69 BPM practice pulse; it is not the complete recording or vocal melody.'},[
    {name:'Main phrase',chords:['G','D','Am','G','D','C'],beats:[2,2,4,2,2,4]},
    {name:'Main phrase · repeat',chords:['G','D','Am','G','D','C'],beats:[2,2,4,2,2,4]}
  ]),
  song({id:'stand-by-me',title:'Stand by Me',artist:'Ben E. King · beginner acoustic version',language:'English',level:'Next step · 4 chords',key:'G',tempo:120,rhythm:'island',section:'Main progression · 8 bars',
    source:'https://goodguitarist.com/youtube-post/stand-by-me-guitar-tutorial-ben-e-king/',
    tip:'Hold G for two bars, Em for two, then C and D for one bar each. Finish on G for two bars. Choose +2 semitones to make G shapes sound in the original A key.',
    note:'Eight-bar G/Em/C/D/G acoustic accompaniment with DDUUDU, using the linked beginner lesson. The recognizable bass riff and sung melody are separate parts and are not included in this chord-only preview.'},[
    {name:'Main progression',chords:['G','Em','C','D','G'],beats:[8,8,4,4,8]}
  ])
];
export function songBeatAt(song,position){
  const total=song.beats.reduce((a,b)=>a+b,0),loop=Math.floor(position/total);
  let remaining=((position%total)+total)%total;
  for(let step=0;step<song.chords.length;step++){
    if(remaining<song.beats[step])return {step,hit:remaining,required:song.beats[step],until:song.beats[step]-remaining,chord:song.chords[step],next:song.chords[(step+1)%song.chords.length],
      section:song.sections?.[step]||song.section,rhythm:song.styles?.[step]||song.rhythm||'down',loop,total,position};
    remaining-=song.beats[step];
  }
}
// Split a clock pulse at harmonic boundaries, including changes on an eighth note.
export function songSlicesAt(song,position){
  const slices=[];let offset=0;
  while(offset<1-1e-8){const view=songBeatAt(song,position+offset),duration=Math.min(1-offset,view.until);slices.push({offset,duration,view});offset+=duration;}
  return slices;
}
export function songEventsAt(song,position,override,transpose=0){
  return songSlicesAt(song,position).flatMap(({offset,duration,view})=>{
    const style=override||view.rhythm;
    if(style==='sustain')return view.hit===0?[{chord:view.chord,offset,up:false,velocity:.85}]:[];
    const events=rhythmEvents(style,Math.floor(position),view.chord,transpose).filter(event=>event.offset>=offset&&event.offset<offset+duration);
    if(view.hit===0&&!RHYTHMS[style]?.steps&&!events.some(event=>event.offset===offset))events.unshift({offset,up:false,velocity:.85});
    return events.map(event=>({...event,chord:view.chord}));
  });
}

// Song sections supply the default pattern. Overrides enter on a bar boundary.
export class SongRhythmControl {
  constructor(){this.reset();}
  reset(){this.override=null;this.pending=null;}
  get automatic(){return this.override===null;}
  request(pattern,playing=false){
    if(pattern!=='auto'&&!RHYTHMS[pattern])return false;
    if(playing)this.pending=pattern;else this.apply(pattern);
    return true;
  }
  apply(pattern){this.override=pattern==='auto'?null:pattern;this.pending=null;}
  atBeat(beat,automaticPattern){
    if(this.pending!==null&&beat%4===0)this.apply(this.pending);
    return this.override||automaticPattern;
  }
}
export class SongPractice {
  constructor(){this.stop();}
  start(song){this.song=song;this.step=0;this.hits=0;this.loops=0;}
  stop(){this.song=null;this.step=0;this.hits=0;this.loops=0;}
  get target(){return this.song?.chords[this.step]||null;}
  get required(){return this.song?.beats[this.step]||0;}
  register(chord,duration=1){
    if(!this.song||chord!==this.target)return false;
    this.hits+=duration;
    if(this.hits>=this.required){this.hits=0;if(++this.step===this.song.chords.length){this.step=0;this.loops++;}}
    return true;
  }
}
