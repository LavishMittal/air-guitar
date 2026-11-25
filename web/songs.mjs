// Short beginner accompaniment exercises, not full recording transcriptions.
// Tempos below are deliberately slow practice suggestions.
export const SONGS = [
  {id:'tay-hai',title:'Tay Hai · Rustom',artist:'Ankit Tiwari',section:'Refrain practice · key of C',
    chords:['C','Em','F','G','C','Em','F','G'],beats:[4,4,4,4,4,4,4,4],tempo:80,rhythm:'ballad',
    tip:'Hold each chord for four beats. Use down, rest, down-up, down-up, down-up across the bar. Keep the left play pose steady; the guitar handles the down/up strokes.',
    source:'https://www.youtube.com/watch?v=NXO0DGZh36Y',
    note:'Refrain accompaniment exercise in C with a down/up acoustic pattern. The practice tempo and chord holds are simplified; the original melody and vocals are separate.'},
  {id:'let-it-be',title:'Let It Be',artist:'The Beatles',section:'Verse practice',
    chords:['C','G','Am','F','C','G','F','C'],beats:[2,2,2,2,2,2,2,2],tempo:60,
    tip:'Strum twice on each card. Count “one, two”, then move to the next chord. Repeat the eight-card phrase.',
    source:'https://www.justinguitar.com/songs/the-beatles-let-it-be-chords-tabs-guitar-lesson-bs-910',
    note:'Simplified verse accompaniment in C; F is used instead of the easier physical-guitar Fmaj7 option.'},
  {id:'stand-by-me',title:'Stand by Me',artist:'Ben E. King',section:'Main progression · key of G',
    chords:['G','Em','C','D','G'],beats:[8,8,4,4,8],tempo:65,rhythm:'fingerpick',
    tip:'Stay on G and Em for eight strums each. Play C and D four times each, then return to G for eight. The guide counts for you.',
    source:'https://tomasmichaud.com/stand-by-me-guitar/',
    note:'Beginner accompaniment in G, transposed from the original key. Count in groups of four.'},
  {id:'im-yours',title:"I’m Yours",artist:'Jason Mraz',section:'Main four-chord loop · key of G',
    chords:['G','D','Em','C'],beats:[4,4,4,4],tempo:65,rhythm:'ballad',
    tip:'Give each chord four even strums. Keep your hand relaxed and repeat the loop. Start slowly before trying a lighter, bouncy rhythm.',
    source:'https://www.musikalessons.com/blog/2016/11/im-yours-chords-tutorial/',
    note:'Main-loop exercise in G, transposed from B. The bridge and additional A7 variation are outside this exercise.'},
  {id:'perfect',title:'Perfect',artist:'Ed Sheeran',section:'Verse practice · key of G',
    chords:['G','Em','C','D'],beats:[4,4,4,4],tempo:55,rhythm:'sway',
    tip:'Play four slow strums per chord. Think “ONE-and-a, TWO-and-a, THREE-and-a, FOUR-and-a”; strum on each number.',
    source:'https://www.fender.com/articles/songs/learn-perfect-ed-sheeran-guitar',
    note:'Simplified verse in G, using plain triads instead of Em7 and Cadd9. Practice the main pulses of the compound rhythm.'},
  {id:'knockin',title:'Knockin’ on Heaven’s Door',artist:'Bob Dylan',section:'Main progression · key of G',
    chords:['G','D','Am','G','D','C'],beats:[2,2,4,2,2,4],tempo:60,rhythm:'ballad',
    tip:'Strum G twice, D twice, then Am four times. Repeat G twice and D twice, but finish with C four times.',
    source:'https://guitarcoachmag.com/wp-content/uploads/2015/10/6WeekGuitar01_CourseGuide.pdf',
    note:'Simplified main progression in G. Longer Am and C cards give you time to prepare the next change.'},
];

export class SongPractice {
  constructor(){this.stop();}
  start(song){this.song=song;this.step=0;this.hits=0;this.loops=0;}
  stop(){this.song=null;this.step=0;this.hits=0;this.loops=0;}
  get target(){return this.song?.chords[this.step]||null;}
  get required(){return this.song?.beats[this.step]||0;}
  register(chord){
    if(!this.song||chord!==this.target)return false;
    this.hits++;
    if(this.hits>=this.required){
      this.hits=0;this.step++;
      if(this.step===this.song.chords.length){this.step=0;this.loops++;}
    }
    return true;
  }
}
