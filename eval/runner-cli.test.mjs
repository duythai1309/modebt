import {test} from 'node:test';import assert from 'node:assert/strict';
import {createServer} from 'node:http';import {once} from 'node:events';
import {mkdtemp,mkdir,copyFile,writeFile,readFile,readdir,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
const exec=promisify(execFile);
test('CLI loads old/hard sets, sends history, and writes set-labelled results against fake auth/API only',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'modebt-runner-test-'));const requests=[];
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const token=`${encode({alg:'HS256'})}.${encode({sub:'00000000-0000-4000-8000-000000000001',exp:Math.floor(Date.now()/1000)+3600})}.c2lnbmF0dXJl`;
 const server=createServer(async(req,res)=>{let raw='';for await(const c of req)raw+=c;const body=raw?JSON.parse(raw):{};requests.push({url:req.url,body});res.setHeader('Content-Type','application/json');
  if(req.url==='/auth/v1/signup')return res.end(JSON.stringify({access_token:token,refresh_token:'refresh',token_type:'bearer',expires_in:3600,user:{id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',is_anonymous:true,user_metadata:{},app_metadata:{}}}));
  if(req.url==='/api/demo/seed')return res.end('{}');
  assert.equal(req.url,'/api/ai/agent');res.end(JSON.stringify({reply:'Bạn kiểm tra trước khi xác nhận.',actions:[{kind:'entry',entry:{partyName:'Tạp hóa Chị Lan',kind:'credit',amount:20000},candidates:[]}],cards:[],toolsUsed:['record_entry'],modelCalls:0}));
 });server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
  await symlink(resolve('node_modules'),join(temp,'node_modules'),'dir');await mkdir(join(temp,'eval'));
  for(const file of ['run.mjs','scoring.mjs','set-options.mjs'])await copyFile(new URL(file,import.meta.url),join(temp,'eval',file));
  for(const name of ['agent','agent-hard']){await mkdir(join(temp,'eval/data',name),{recursive:true});await writeFile(join(temp,'eval/data',name,'cases.json'),JSON.stringify([{id:'context-test',text:'Ghi thêm cho chị ấy 20 nghìn.',history:[{role:'user',text:'Đang xem Tạp hóa Chị Lan.'},{role:'assistant',text:'Đã mở thông tin khách.'}],expect:{partyName:'Tạp hóa Chị Lan',amount:20000,actionCount:1},tags:['context']}]))}
  const base=`http://127.0.0.1:${server.address().port}`;
  for(const set of [null,'hard'])await exec(process.execPath,[join(temp,'eval/run.mjs'),'--suite','agent',...(set?['--set',set]:[]),'--base',base],{cwd:temp,env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:base,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'public-test-key'}});
  const agent=requests.filter(r=>r.url==='/api/ai/agent');assert.equal(agent.length,2);assert.equal(agent[0].body.messages.length,3);assert.equal(agent[0].body.messages[0].text,'Đang xem Tạp hóa Chị Lan.');
  const files=(await readdir(join(temp,'eval/results'))).filter(f=>f.endsWith('.json'));assert.equal(files.length,2);assert.ok(files.some(f=>f.endsWith('-agent-hard.json')));assert.ok(files.some(f=>f.endsWith('-agent.json')));
  for(const file of files){const rows=JSON.parse(await readFile(join(temp,'eval/results',file),'utf8'));assert.equal(rows[0].pass,true);}
 }finally{server.close();server.closeAllConnections();await rm(temp,{recursive:true,force:true});}
});
