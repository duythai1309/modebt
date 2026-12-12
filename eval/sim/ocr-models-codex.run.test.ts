import { it, expect } from "vitest";
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { scanVision } from "../../lib/server/ai/vision";
import { compare } from "../scoring.mjs";
import { CodexResponses } from "./codex-responses.mjs";
const MODELS=["gpt-6.2-sol","gpt-6-luna"];
const path="eval/results/2026-12-02-ocr-models-codex.raw.json";
const money=(field:string)=>/^(total|subtotal|vatAmount|items\[\d+\]\.amount|\[\d+\]\.amount)$/.test(field);
async function cases(){const rows=[];for(const set of ["ocr","ocr-hard"]){for(const file of (await readdir("eval/data/"+set)).filter(f=>/\.(jpg|jpeg|png)$/i.test(f)).sort()){const c=JSON.parse(await readFile(join("eval/data",set,file.replace(/\.[^.]+$/,".json")),"utf8"));rows.push({set,file,id:file.replace(/\.[^.]+$/,""),c,group:c.kind==="book"?"book":c.expect.handwritten?"handwritten":"printed"});}}return rows;}
function summarize(rows:any[]){const fields=rows.flatMap(r=>r.checks),m=fields.filter((c:any)=>money(c.field));const percentile=(key:string,p:number)=>{const vals=rows.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b);return vals.length?Math.round(vals[Math.ceil(vals.length*p)-1]):null;};return{n:rows.length,pass:rows.filter(r=>r.pass).length,fields:fields.length,correct:fields.filter((c:any)=>c.ok).length,money:m.length,moneyCorrect:m.filter((c:any)=>c.ok).length,errors:rows.filter(r=>r.error).length,firstP50:percentile("firstMs",.5),firstP95:percentile("firstMs",.95),finalP50:percentile("finalMs",.5),finalP95:percentile("finalMs",.95),callsMean:rows.length?rows.reduce((n,r)=>n+r.modelCalls,0)/rows.length:null};}
it("runs the production OCR pipeline through ChatGPT-authenticated Codex, with no API key",async()=>{
 expect(process.env.OPENAI_API_KEY).toBeUndefined();
 const adapter=new CodexResponses(3),all=await cases();expect(all).toHaveLength(81);const smoke=process.env.CODEX_OCR_PHASE!=="full";
 const result:any={sourceCommit:"197ad89",transport:"codex exec; ChatGPT auth; no API key",smoke,startedAt:new Date().toISOString(),rows:[],calls:adapter.calls,stopReason:null};
 const save=async()=>writeFile(path,JSON.stringify(result,null,2));await mkdir("eval/results",{recursive:true});
 const one=async(model:string,row:any)=>{
   const {set,file,id,c,group}=row,start=performance.now();let firstMs:number|undefined;
   const context={modelUnderTest:model,set,id};const before=adapter.calls.length;
   try{
     const input=new File([await readFile(join("eval/data",set,file))],file,{type:file.endsWith(".png")?"image/png":"image/jpeg"});
     const shop={name:c.shop?.name??c.shopName??c.shop?.shopName??c.expect?.buyer?.name??""};
     const client={responses:{create:(params:any,opts:any)=>adapter.create(params,opts,context)}};
     const value=await scanVision(input,shop,[],{client,model,fastModel:undefined} as any,{onDraft:()=>{firstMs??=performance.now()-start;}});
     const finalMs=performance.now()-start;firstMs??=finalMs;
     const actual=value.doc?{...value.doc,checks:Object.fromEntries(value.doc.checks.map(c=>[c.rule,c.ok]))}:value.lines;
     const checks=compare(actual,c.expect,"",c.match);
     return{model,set,id,group,firstMs,finalMs,modelCalls:value.modelCalls,warnings:value.warnings,checks,pass:checks.every((c:any)=>c.ok),actual};
   }catch(error){return{model,set,id,group,firstMs:firstMs??null,finalMs:performance.now()-start,modelCalls:adapter.calls.slice(before).filter(c=>c.modelUnderTest===model&&c.id===id&&c.set===set).length,warnings:[],checks:[],pass:false,error:error instanceof Error?error.message:"OCR failed"};}
 };
 try{
  for(const model of MODELS){
   for(const row of smoke?all.filter(c=>c.set==="ocr"&&c.id==="synthetic-001"):all){
    if(adapter.stopped)break;
    const value=await one(model,row);result.rows.push(value);await adapter.waitIdle();await save();
    console.log(JSON.stringify({model,set:value.set,id:value.id,pass:value.pass,firstMs:Math.round(value.firstMs??0),finalMs:Math.round(value.finalMs),modelCalls:value.modelCalls,error:value.error??null}));
   }
   if(adapter.stopped)break;
  }
 }finally{result.stopReason=adapter.stopped;result.finishedAt=new Date().toISOString();result.peakChildren=adapter.maxActive;result.summaries=Object.fromEntries(MODELS.map(model=>[model,Object.fromEntries(["overall","ocr","ocr-hard","printed","handwritten","book"].map(group=>[group,summarize(result.rows.filter((r:any)=>r.model===model&&(group==="overall"||r.set===group||r.group===group)))]))]));await save();}
 if(smoke){expect(result.rows).toHaveLength(2);for(const row of result.rows){expect(row.error).toBeUndefined();expect(row.actual.total.value).toBe(74500);}}
});
