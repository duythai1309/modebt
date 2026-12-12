import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
export class CodexLimitError extends Error {}
export class CodexResponses {
  active = 0; maxActive = 0; queue = []; children = new Set(); calls = []; stopped = null;
  constructor(limit = 3) { this.limit = limit; }
  async waitIdle() { while(this.active || this.queue.length) await new Promise(resolve=>setTimeout(resolve,25)); }
  stop(reason) {
    this.stopped ??= reason;
    for (const child of this.children) this.kill(child);
    this.drain();
  }
  kill(child) {
    try { process.kill(-child.pid, "SIGTERM"); } catch {}
    const timer = setTimeout(() => { try { process.kill(-child.pid, "SIGKILL"); } catch {} }, 1000);
    timer.unref();
  }
  drain() {
    while (this.queue.length && (this.stopped || this.active < this.limit)) {
      const job = this.queue.shift();
      job.signal?.removeEventListener("abort", job.abort);
      if (this.stopped) { job.reject(new CodexLimitError(this.stopped)); continue; }
      if (job.signal?.aborted) { job.reject(new DOMException("Aborted", "AbortError")); continue; }
      this.active++; this.maxActive = Math.max(this.maxActive, this.active); job.resolve();
    }
  }
  acquire(signal) {
    return new Promise((resolve, reject) => {
      const job = { resolve, reject, signal, abort: () => { const i=this.queue.indexOf(job); if(i>=0)this.queue.splice(i,1); reject(new DOMException("Aborted", "AbortError")); } };
      if(signal?.aborted) return job.abort();
      signal?.addEventListener("abort", job.abort, {once:true}); this.queue.push(job); this.drain();
    });
  }
  create = async (params, options = {}, context = {}) => {
    const queued = performance.now(); await this.acquire(options.signal);
    const started = performance.now();
    const record = { ...context, model:params.model, schema:params.text?.format?.name, detail:params.input?.[0]?.content?.[0]?.detail, queueMs:started-queued, ms:0, status:"starting" };
    this.calls.push(record);
    let dir, child;
    try {
      const data = params.input?.[0]?.content?.[0]?.image_url?.match(/^data:(image\/[\w.+-]+);base64,([\s\S]+)$/);
      if(!data)throw new Error("Expected one inline image");
      dir=await mkdtemp(join(tmpdir(),"modebt-codex-ocr-"));
      const image=join(dir,data[1]==="image/png"?"image.png":"image.jpg"),schema=join(dir,"schema.json"),out=join(dir,"out.json");
      await Promise.all([writeFile(image,Buffer.from(data[2],"base64")),writeFile(schema,JSON.stringify(params.text.format.schema))]);
      const prompt=params.instructions+"\nChỉ trả JSON đúng schema. Không dùng công cụ, không chạy lệnh, không đọc tệp hay truy cập mạng. Chỉ chép nội dung từ ảnh đính kèm; không làm phép tính để sửa số.";
      const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("OPENAI_")&&k!=="CODEX_API_KEY"));
      const args=["-u","OPENAI_API_KEY","codex","exec","--ignore-user-config","-m",params.model,"-c","model_reasoning_effort=low","--ephemeral","--skip-git-repo-check","-s","read-only","-i",image,"--output-schema",schema,"-o",out,"--json",prompt];
      let stdout="",stderr="";
      const exit=await new Promise((resolve,reject)=>{
        child=spawn("env",args,{cwd:dir,env,stdio:["ignore","pipe","pipe"],detached:true});this.children.add(child);
        const abort=()=>this.kill(child); options.signal?.addEventListener("abort",abort,{once:true});
        const timeout=setTimeout(()=>{record.timedOut=true;this.kill(child);},120000);
        child.stdout.on("data",b=>{stdout=(stdout+b.toString()).slice(-262144);});
        child.stderr.on("data",b=>{stderr=(stderr+b.toString()).slice(-131072);});
        child.on("error",reject);child.on("close",code=>{clearTimeout(timeout);options.signal?.removeEventListener("abort",abort);resolve(code);});
        if(options.signal?.aborted)abort();
      });
      const logs=stdout+"\n"+stderr;
      if(/usage_limit|usage limit|rate.limit|quota|limit.*reached|429|not enough credits|credits.*exhausted/i.test(logs)) { record.status="usage-limit";this.stop("Codex usage limit reached");throw new CodexLimitError(this.stopped); }
      if(options.signal?.aborted){record.status="aborted";throw new DOMException("Aborted","AbortError");}
      const events=stdout.split("\n").flatMap(line=>{try{return[JSON.parse(line)];}catch{return[];}});
      record.usage=events.find(e=>e.type==="turn.completed")?.usage??null;
      record.toolEvents=events.filter(e=>e.item && /command_execution|mcp_tool_call|web_search/.test(e.item.type)).map(e=>e.item.type);
      if(exit!==0){record.status="error";record.error=logs.slice(-3000).replace(/sk-[A-Za-z0-9_-]+/g,"[redacted]");throw new Error("Codex subprocess failed (exit "+exit+")");}
      const output_text=await readFile(out,"utf8");JSON.parse(output_text);record.status="ok";
      return {output_text,output:[]};
    } catch(error) { if(record.status==="starting")record.status="error";throw error; }
    finally {record.ms=performance.now()-started;console.log(JSON.stringify({event:"codex-call",model:record.model,set:record.set,id:record.id,schema:record.schema,status:record.status,ms:Math.round(record.ms)}));if(child)this.children.delete(child);if(dir)await rm(dir,{recursive:true,force:true});this.active--;this.drain();}
  };
}
