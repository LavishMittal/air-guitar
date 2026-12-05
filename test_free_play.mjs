import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('./web/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('./web/app.mjs',import.meta.url),'utf8');
assert.doesNotMatch(html,/song-library|live-trainer|training-mode|audio-stage|quick-listen|song-rhythm-auto/);
assert.doesNotMatch(app,/SONGS|lessonActive|chosenSong|songBeatAt|training-mode/);
for(const id of ['stage','camera-toggle','quick-sound','sound-check','rhythm','strum','play-rhythm','chord-rack','fretboard'])assert.ok(html.includes(`id="${id}"`),`${id} must remain available`);
assert.match(html,/DDUUDU/);assert.match(html,/reset to DDUUDU/);
// Every literal ID referenced by the controller must still have a real UI node.
const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(match=>match[1]));
for(const [,id] of app.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.has(id),`Missing UI node: ${id}`);
console.log('Passed complete song UI removal and retained camera, chord, rhythm and fretboard controls.');
