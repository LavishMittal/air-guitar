import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SONGS,songBeatAt,songEventsAt} from './web/songs.mjs';
import {CHORDS,RHYTHMS} from './web/music.mjs';

assert.equal(SONGS.length,6);
assert.equal(new Set(SONGS.map(song=>song.id)).size,6);
for(const language of ['Hindi','English'])assert.equal(SONGS.filter(song=>song.language===language).length,3);
for(const song of SONGS){
  assert.equal(song.chords.length,song.beats.length);
  assert.equal(song.totalBeats,32,'Each beginner lesson is one eight-bar phrase.');
  assert.ok(song.chords.every(chord=>CHORDS[chord]));
  assert.ok(song.styles.every(style=>RHYTHMS[style]));
  assert.ok(song.tempo>=40&&song.tempo<=180);
  assert.equal(new URL(song.source).protocol,'https:');
  assert.ok(song.tip.length>50);assert.ok(song.note.length>50);
  for(let beat=0;beat<song.totalBeats;beat++){
    const view=songBeatAt(song,beat);assert.ok(view.until>0);
    for(const event of songEventsAt(song,beat))assert.ok(event.offset>=0&&event.offset<1);
  }
}
const find=id=>SONGS.find(song=>song.id===id);
const papa=find('papa-kehte-hain');
assert.deepEqual(papa.chords,['C','Am','F','G','C','F','G','C','Am','F','G']);
assert.deepEqual(papa.beats,[2,2,2,2,4,2,2,4,4,4,4]);
assert.deepEqual(find('stand-by-me').beats,[8,8,4,4,8]);
assert.deepEqual(find('leaving-on-a-jet-plane').chords,['G','C','G','C','G','C','D']);
assert.deepEqual(find('leaving-on-a-jet-plane').beats,[4,4,4,4,4,4,8]);
assert.deepEqual(find('gulabi-aankhen').chords.slice(0,4),['Am','G','F','E']);
assert.notDeepEqual(CHORDS.E,CHORDS.Em,'E major must be a different sound from Em.');
assert.equal(find('gulabi-aankhen').gestures.E,'Em');
assert.deepEqual([0,1,2,3].flatMap(beat=>songEventsAt(find('leaving-on-a-jet-plane'),beat).map(event=>beat+event.offset)),[0,2]);
assert.deepEqual([0,1,2,3].flatMap(beat=>songEventsAt(find('give-me-some-sunshine'),beat).map(event=>beat+event.offset)),[0,.5,1,2,2.25,2.5,2.75,3.5]);
const html=readFileSync(new URL('./web/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('./web/app.mjs',import.meta.url),'utf8');
assert.doesNotMatch(html,/<iframe|id="recordings"|reference-player|youtube-nocookie/i);
assert.doesNotMatch(app,/referencePlayer|references\.mjs/);
assert.match(html,/Vocals and lead melody are not included/);
assert.match(html,/data-language="Hindi"/);assert.match(html,/data-language="English"/);
console.log('Passed six sourced lesson timelines, 3+3 languages, chord durations, song-specific strums, E-major harmony, and removed YouTube UI.');
