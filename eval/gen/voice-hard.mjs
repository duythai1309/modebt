import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
import {voiceHardCommands,historyForVoice} from './hard-options.mjs';
const out=new URL('../data/voice-hard/',import.meta.url);await mkdir(out,{recursive:true});
const temp=await mkdtemp(join(tmpdir(),'modebt-hard-audio-'));
function pcm(wav){let data,length,rate;for(let p=12;p+8<wav.length;){const id=wav.toString('ascii',p,p+4),n=wav.readUInt32LE(p+4);if(id==='fmt '){if(wav.readUInt16LE(p+8)!==1||wav.readUInt16LE(p+10)!==1||wav.readUInt16LE(p+22)!==16)throw Error('PCM16 mono required');rate=wav.readUInt32LE(p+12);}if(id==='data'){data=p+8;length=n;break;}p+=8+n+n%2;}if(!data||!rate)throw Error('Invalid WAV');const samples=Array.from({length:length/2},(_,i)=>wav.readInt16LE(data+i*2));return {wav,data,length,rate,samples,rms:Math.sqrt(samples.reduce((s,n)=>s+n*n,0)/samples.length)};}
function synth(text,rate,name){const file=join(temp,name);execFileSync('say',['-v','Linh','-r',String(rate),'-o',file+'.aiff',text]);execFileSync('afconvert',[file+'.aiff',file+'.wav','-f','WAVE','-d','LEI16@22050','-c','1']);return file+'.wav';}
try{
 const background=pcm(await readFile(synth('Cho tôi ba tô hủ tiếu, hai ly cà phê đá. Bàn số bảy tính tiền nhé. Lấy thêm mấy chai nước và hai phần bánh mì.','185','background')));
 for(let i=0;i<voiceHardCommands.length;i++)for(let v=0;v<2;v++){
  const [transcript,expect,group]=voiceHardCommands[i],id=`hard-${String(i*2+v+1).padStart(3,'0')}`,rate=v?300:250,snr=v?8:13;
  const speech=pcm(await readFile(synth(transcript,rate,'speech')));let seed=187+i*13+v;
  const mixed=speech.samples.map((value,j)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;const bg=background.samples[(j+1379*i)%background.samples.length]/background.rms;const noise=((seed/4294967296)*2-1)*.35;return value+speech.rms/10**(snr/20)*(bg+noise);});
  const peak=Math.max(...mixed.map(Math.abs)),gain=Math.min(1,31000/peak);
  for(let j=0;j<mixed.length;j++)speech.wav.writeInt16LE(Math.round(mixed[j]*gain),speech.data+j*2);
  const wav=join(temp,'mix.wav');await writeFile(wav,speech.wav);execFileSync('afconvert',[wav,fileURLToPath(new URL(id+'.m4a',out)),'-f','m4af','-d','aac','-b','48000']);
  await writeFile(new URL(id+'.json',out),JSON.stringify({transcript,history:historyForVoice(i),expect,tags:['hard','synthetic','tts','Linh',group,'fast','noise','background_speech',`rate_${rate}`,`snr_${snr}dB`],source:'Foreground Linh + independently synthesized Vietnamese shop chatter and seeded noise; transcript is foreground only',rate,snrDb:snr},null,2)+'\n');console.log('voice-hard',id);
 }
}finally{await rm(temp,{recursive:true,force:true});}
