import {rhythmEvents,RHYTHMS} from './music.mjs';
// Guitar accompaniment excerpts. Shape names stay easy; recordingShift sets pitch.
function song(spec,phrases){
  const chords=[],beats=[],sections=[],styles=[];
  for(const phrase of phrases)for(let repeat=0;repeat<(phrase.repeat||1);repeat++){
    phrase.chords.forEach((chord,i)=>{chords.push(chord);beats.push(phrase.beats[i]);sections.push(phrase.name);styles.push(phrase.rhythm||spec.rhythm);});
  }
  return {...spec,chords,beats,sections,styles,totalBeats:beats.reduce((a,b)=>a+b,0)};
}
export const SONGS=[
  song({id:'tum-hi-ho',title:'Tum Hi Ho',artist:'Arijit Singh',key:'Am',recordingKey:'Fm',recordingShift:-4,tempo:87,rhythm:'fingerpick',
    section:'Intro, verse + chorus · 23 bars',source:'https://strumtheguitar.com/wp-content/uploads/2016/08/Aashiqui-2-Tum-Hi-Ho-Guitar-Chords.pdf',
    pitchSource:'https://www.musicnotes.com/sheetmusic/arijit-singh/tum-hi-ho/MN0126344_D3',
    tip:'Use the Am-family gestures; recording pitch sounds Fm, B♭m, E♭, Cm and D♭. The verse ends with six beats on F. In the chorus, Em lasts 1½ beats and F lasts 2½. Listen for the early change.',
    note:'Guitar accompaniment, starting at chart bar 5. The piano opening, vocal melody and full recording are not included. Tempo: chart quarter-note = 87; recording pitch: F minor.'},[
    {name:'Picked introduction',chords:['Am','Dm','G','Em','F'],beats:[4,4,4,2,2],rhythm:'fingerpick'},
    {name:'Held introduction',chords:['Am','Am'],beats:[4,4],rhythm:'sustain'},
    {name:'Verse',chords:['Am','Dm','G','Em','F'],beats:[4,4,4,2,2],rhythm:'down'},
    {name:'Verse ending',chords:['Am','Dm','G','Em','F'],beats:[4,4,4,2,6],rhythm:'down'},
    {name:'Chorus',chords:['Am','Dm','G','Em','F'],beats:[4,4,4,1.5,2.5],rhythm:'sustain',repeat:2}
  ]),
  song({id:'tay-hai',title:'Tay Hai · Rustom',artist:'Ankit Tiwari',key:'C',recordingKey:'C',recordingShift:0,tempo:63.5,rhythm:'ballad',section:'Refrain · 8 bars',
    tip:'Four beats per chord. Let the downstroke ring and brush the higher strings lightly on the upstrokes.',
    source:'https://music.dhruvpiano.com/product/tay-hai/',note:'Simplified refrain in C. Approximate half-time practice pulse: 63½ BPM (127 double-time). This excerpt omits the vocal melody and instrumental fills.'},[
    {name:'Refrain',chords:['C','Em','F','G'],beats:[4,4,4,4],repeat:2}
  ]),
  song({id:'let-it-be',title:'Let It Be',artist:'The Beatles',key:'C',recordingKey:'C',recordingShift:0,tempo:72,rhythm:'down',section:'Verse + chorus · 12 bars',
    tip:'Two beats per chord. The chorus starts on Am; watch the next-chord cue rather than waiting for a new bar.',
    source:'https://www.justinguitar.com/songs/the-beatles-let-it-be-chords-tabs-guitar-lesson-bs-910',note:'Beginner verse/chorus accompaniment in C. Fmaj7 uses the F gesture; the piano fills and vocal line are separate.'},[
    {name:'Verse',chords:['C','G','Am','Fmaj7','C','G','Fmaj7','C'],beats:[2,2,2,2,2,2,2,2],repeat:2},
    {name:'Chorus',chords:['Am','G','Fmaj7','C','C','G','Fmaj7','C'],beats:[2,2,2,2,2,2,2,2]}
  ]),
  song({id:'stand-by-me',title:'Stand by Me',artist:'Ben E. King',key:'G',recordingKey:'A',recordingShift:2,tempo:120,rhythm:'backbeat',section:'Main phrase · 8 bars',
    tip:'G and Em last two bars each. C and D last one bar each. The final G resolves the phrase for two bars.',
    source:'https://tomasmichaud.com/stand-by-me-guitar/',note:'G shapes shifted +2 to sound A, matching the recording key. Bass and accented chord brushes suggest the groove; the recognizable bass riff is not a lead track.'},[
    {name:'Main phrase',chords:['G','Em','C','D','G'],beats:[8,8,4,4,8]}
  ]),
  song({id:'im-yours',title:'I’m Yours',artist:'Jason Mraz',key:'G',recordingKey:'B',recordingShift:4,tempo:76,rhythm:'reggae',section:'Verse + chorus · 17 bars',
    tip:'One bar on each chord. Listen for bass on beats one and three, then a light down/up response.',
    source:'https://www.musikalessons.com/blog/2016/11/im-yours-chords-tutorial/',note:'G shapes shifted +4 to sound B. Includes the A7 chorus tag; no vocal melody or bridge. Light offbeat brushes provide the guitar groove.'},[
    {name:'Verse',chords:['G','D','Em','C'],beats:[4,4,4,4],repeat:2},
    {name:'Chorus',chords:['G','D','Em','C'],beats:[4,4,4,4],repeat:2},
    {name:'Chorus tag',chords:['A7'],beats:[4]}
  ]),
  song({id:'perfect',title:'Perfect',artist:'Ed Sheeran',key:'G',recordingKey:'A♭',recordingShift:1,tempo:63,rhythm:'sway',section:'Verse · 8 bars',
    tip:'Count ONE-and-a TWO-and-a THREE-and-a FOUR-and-a. Each chord lasts four main pulses, not four individual notes.',
    source:'https://www.fender.com/articles/songs/learn-perfect-ed-sheeran-guitar',note:'Verse only: G shapes shifted +1 to A♭, with Em7 and Cadd9 voicings. 12/8, four dotted-quarter pulses per bar at 63 BPM. The chorus has a different progression.'},[
    {name:'Verse',chords:['G','Em7','Cadd9','D'],beats:[4,4,4,4],repeat:2}
  ]),
  song({id:'knockin',title:'Knockin’ on Heaven’s Door',artist:'Bob Dylan',key:'G',recordingKey:'G',recordingShift:0,tempo:69,rhythm:'ballad',section:'Main phrase · 8 bars',
    tip:'G and D share a bar. Hold Am for a full bar; in the second half, use C instead of Am.',
    source:'https://guitarcoachmag.com/wp-content/uploads/2015/10/6WeekGuitar01_CourseGuide.pdf',note:'Main-phrase study in G. Correct half-bar/full-bar holds with a gentle ballad rhythm.'},[
    {name:'Main phrase',chords:['G','D','Am','G','D','C'],beats:[2,2,4,2,2,4],repeat:2}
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
    if(view.hit===0&&!events.some(event=>event.offset===offset))events.unshift({offset,up:false,velocity:.85});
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
