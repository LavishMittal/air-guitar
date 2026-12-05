import assert from 'node:assert/strict';
import {readFile,mkdtemp,cp,writeFile,unlink,access,rm,mkdir} from 'node:fs/promises';
import {dirname,join,basename,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildStatic} from './build_static.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const fixture=await mkdtemp(join(root,'.deploy-test-'));
try{
  await cp(join(root,'web'),join(fixture,'web'),{recursive:true});
  await writeFile(join(fixture,'web/references.mjs'),'retired player');
  await mkdir(join(fixture,'dist'));
  await writeFile(join(fixture,'dist/references.mjs'),'retired local build');
  await writeFile(join(fixture,'dist/songs.mjs'),'retired song library');
  const model=await readFile(join(root,'models/hand_landmarker.task'));
  let downloads=0;
  await buildStatic({root:fixture,fetchModel:async url=>{
    assert.equal(url,'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task');
    downloads++;
    return {ok:true,arrayBuffer:async()=>model};
  }});
  assert.equal(downloads,1,'A fresh Git clone must fetch the ignored model.');
  assert.deepEqual(await readFile(join(fixture,'dist/models/hand_landmarker.task')),model);
  await access(join(fixture,'dist/index.html'));
  await access(join(fixture,'dist/transport.mjs'));
  await assert.rejects(access(join(fixture,'dist/references.mjs')));
  await assert.rejects(access(join(fixture,'dist/songs.mjs')));
  await access(join(fixture,'dist/tracker.worker.mjs'));
  await assert.rejects(access(join(fixture,'dist/audio-quality.html')));
  await access(join(fixture,'dist/samples/steel/LICENSE.txt'));
  await assert.rejects(access(join(fixture,'dist/requirements.txt')));
  await assert.rejects(access(join(fixture,'dist/serve.py')));
  await buildStatic({root:fixture,fetchModel:()=>{throw new Error('Cached model should not download.');}});
  await writeFile(join(fixture,'models/hand_landmarker.task'),'broken model');
  await assert.rejects(buildStatic({root:fixture}),/Hand model integrity check failed/);
  await unlink(join(fixture,'models/hand_landmarker.task'));
  await assert.rejects(buildStatic({root:fixture,fetchModel:async()=>({ok:false,status:503})}),/HTTP 503/);
  await writeFile(join(fixture,'web/samples/steel/40.mp3'),'broken recording');
  await assert.rejects(buildStatic({root:fixture}),/Guitar sample integrity check failed/);
  const config=JSON.parse(await readFile(join(root,'vercel.json'),'utf8'));
  assert.equal(config.framework,null);
  assert.equal(config.outputDirectory,'dist');
  assert.equal(config.installCommand,'');
  assert.equal(config.buildCommand,'node build_static.mjs');
  console.log('Deployment checks passed: fresh-clone model fetch, cache, corruption rejection, download failure, and static-only output.');
}finally{
  const target=resolve(fixture);
  assert.equal(dirname(target),root);
  assert.ok(basename(target).startsWith('.deploy-test-'));
  await rm(target,{recursive:true,force:true});
}
