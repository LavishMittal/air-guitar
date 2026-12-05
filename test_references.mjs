import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RECORDINGS,recordingURL,mountReferencePlayer} from './web/references.mjs';
import {SONGS} from './web/songs.mjs';

assert.equal(RECORDINGS.length,7);
assert.equal(new Set(RECORDINGS.map(track=>track.id)).size,7);
assert.equal(RECORDINGS[0].title,'Tum Hi Ho');
assert.equal(RECORDINGS[0].publisher,'T-Series');
assert.throws(()=>recordingURL({videoId:'javascript:bad'}),/Invalid recording/);
for(const track of RECORDINGS){
  assert.equal(new URL(recordingURL(track)).hostname,'www.youtube.com');
  const embed=new URL(recordingURL(track,true));
  assert.equal(embed.hostname,'www.youtube-nocookie.com');
  assert.equal(embed.searchParams.get('autoplay'),'0');
  assert.ok(!SONGS.some(exercise=>exercise.id===track.id||exercise.title===track.title),'Do not market a generic exercise as the original song.');
}
// Test the production player's lifecycle: a reference never loads on selection,
// replaces rather than stacks players, and can be stopped without a network API.
function node(){return {children:[],listeners:{},hidden:false,value:'',textContent:'',
  append(child){this.children.push(child);},replaceChildren(...children){this.children=children;},
  addEventListener(type,fn){this.listeners[type]=fn;},click(){this.listeners.click?.();}};}
const nodes=new Map(),doc={createElement:()=>node(),getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);}};
let exits=0;
const player=mountReferencePlayer(doc,{beforeLoad:()=>{exits++;}}),get=id=>nodes.get(id);
assert.equal(get('reference-player').children.length,0);
assert.equal(get('reference-track').children.length,7);
get('reference-load').click();
assert.equal(exits,1);
const frame=get('reference-player').children[0];
assert.match(frame.src,/pmxa2wKwhrA/);assert.match(frame.title,/official YouTube recording/);
assert.equal(frame.referrerPolicy,'strict-origin-when-cross-origin');
assert.equal(get('reference-load').hidden,true);
get('reference-load').click();assert.equal(exits,1,'A second click must not stack playback.');
get('reference-track').value='tay-hai';get('reference-track').listeners.change();
assert.equal(get('reference-player').children.length,0,'Changing tracks stops the previous recording.');
assert.match(get('reference-link').href,/HzkJ7sYh39g/);
get('reference-load').click();assert.match(get('reference-player').children[0].src,/HzkJ7sYh39g/);
get('reference-stop').click();assert.equal(get('reference-player').children.length,0);
get('reference-load').click();player.stop();player.stop();
assert.equal(get('reference-player').children.length,0);
assert.equal(get('reference-placeholder').hidden,false);
const html=readFileSync(new URL('./web/index.html',import.meta.url),'utf8');
assert.match(html,/YOUR GUITAR/);assert.match(html,/do not follow this recording automatically/);
console.log('Passed official reference URLs, distinct exercise labels, explicit loading, track replacement, and stop/unload lifecycle.');
