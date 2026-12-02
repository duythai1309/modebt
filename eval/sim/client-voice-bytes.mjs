// Local MediaRecorder measurement on a replayed speech fixture, no physical mic/API.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),require=createRequire(resolve(root,'mobile/package.json'));
const {chromium}=require('@playwright/test'),ts=require('typescript');
const source=await readFile(resolve(root,'mobile/lib/web-voice.ts'),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/^export /gm,'');
const fixture=await readFile(resolve(root,'eval/data/voice-hard/hard-001.m4a'));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
try{
 const page=await browser.newPage();await page.setContent('<html><body></body></html>');await page.addScriptTag({content:js+'\nwindow.WebRecorder=WebVoiceRecorder;'});
 const result=await page.evaluate(async(base64)=>{
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const sources=[];
  const media=async()=>{const ctx=new AudioContext({sampleRate:44100});const buffer=await ctx.decodeAudioData(bytes.buffer.slice(0));const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true;const dest=ctx.createMediaStreamDestination();src.connect(dest);await ctx.resume();src.start();sources.push({ctx,src});return dest.stream;};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:media}});
  const duration=5000;
  const before=await(async()=>{const stream=await media();const recorder=new MediaRecorder(stream,{mimeType:'audio/webm',bitsPerSecond:128000});const chunks=[];recorder.ondataavailable=(e)=>chunks.push(e.data);const stopped=new Promise(resolve=>recorder.onstop=resolve);recorder.start();const t=performance.now();await new Promise(r=>setTimeout(r,duration));recorder.stop();await stopped;const elapsed=performance.now()-t;stream.getTracks().forEach(t=>t.stop());const blob=new Blob(chunks,{type:recorder.mimeType});return{bytes:blob.size,ms:elapsed,bytesPerSecond:blob.size/(elapsed/1000),mime:recorder.mimeType};})();
  const recorder=new window.WebRecorder();await recorder.begin(new AbortController().signal);const inputSampleRate=recorder.context?.sampleRate??null,settings=recorder.output?.getAudioTracks()[0]?.getSettings()??{};const t=performance.now();await new Promise(r=>setTimeout(r,duration));const uri=await recorder.finish();const elapsed=performance.now()-t;const blob=await(await fetch(uri)).blob();await recorder.release();URL.revokeObjectURL(uri);for(const s of sources){s.src.stop();await s.ctx.close();}
  return{label:'Measured local Chromium replay of voice-hard/hard-001.m4a, 5 seconds per profile; no physical microphone or API. Not transcription accuracy.',before,after:{bytes:blob.size,ms:elapsed,bytesPerSecond:blob.size/(elapsed/1000),mime:blob.type,inputSampleRate,settings,targetBitsPerSecond:32000}};
 },fixture.toString('base64'));
 await writeFile(resolve(root,'eval/results/round15-client-voice-bytes.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
