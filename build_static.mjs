// Dependency-free static build for Vercel. The Python desktop app is not deployed.
import {readFile,writeFile,mkdir,copyFile,access,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ROOT=dirname(fileURLToPath(import.meta.url));
const MODEL_URL='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const MODEL_SHA256='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
const ASSETS=['index.html','style.css','app.mjs','music.mjs','gestures.mjs','hand-icons.mjs','transport.mjs','tracker.worker.mjs'];
const sha256=data=>createHash('sha256').update(data).digest('hex');

export async function buildStatic({root=ROOT,fetchModel=globalThis.fetch}={}){
  const output=join(root,'dist');
  const manifest=JSON.parse(await readFile(join(root,'web/samples/manifest.json'),'utf8'));
  if(manifest.license!=='CC0-1.0'||!manifest.banks)throw new Error('Invalid guitar sample manifest.');
  const samples=[];
  for(const [bank,notes] of Object.entries(manifest.banks)){
    if(!['steel','nylon'].includes(bank))throw new Error('Unknown guitar bank.');
    for(const [midi,asset] of Object.entries(notes)){
      if(!/^\d{2}$/.test(midi)||asset.url!==`/samples/${bank}/${midi}.mp3`)throw new Error('Invalid guitar sample path.');
      const path=asset.url.slice(1),data=await readFile(join(root,'web',path));
      if(sha256(data)!==asset.sha256)throw new Error(`Guitar sample integrity check failed: ${path}`);
      samples.push(path);
    }
  }
  const modelPath=join(root,'models/hand_landmarker.task');
  let model;
  try{model=await readFile(modelPath);}catch(error){
    if(error.code!=='ENOENT')throw error;
    console.log('Downloading the hand model for this build…');
    const response=await fetchModel(MODEL_URL,{signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw new Error(`Hand model download failed: HTTP ${response.status}`);
    model=Buffer.from(await response.arrayBuffer());
  }
  if(sha256(model)!==MODEL_SHA256)throw new Error('Hand model integrity check failed. Restore the official model.');
  // Cache only verified downloads. On Vercel, only dist is published.
  await mkdir(dirname(modelPath),{recursive:true});
  await writeFile(modelPath,model);
  await mkdir(join(output,'models'),{recursive:true});
  // Remove retired features from an existing local output directory.
  for(const name of ['references.mjs','songs.mjs'])await unlink(join(output,name)).catch(error=>{if(error.code!=='ENOENT')throw error;});
  await writeFile(join(output,'models/hand_landmarker.task'),model);
  for(const asset of ASSETS)await copyFile(join(root,'web',asset),join(output,asset));
  for(const path of ['samples/manifest.json',...samples,...Object.keys(manifest.banks).flatMap(bank=>[
    `samples/${bank}/LICENSE.txt`,`samples/${bank}/SOURCE.json`
  ])]){
    const destination=join(output,path);
    await mkdir(dirname(destination),{recursive:true});
    await copyFile(join(root,'web',path),destination);
  }
  await access(join(output,'index.html'));
  console.log(`Static release ready: ${output} (${samples.length} verified guitar recordings + verified hand model).`);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  buildStatic().catch(error=>{console.error(`Build failed: ${error.message}`);process.exitCode=1;});
}
