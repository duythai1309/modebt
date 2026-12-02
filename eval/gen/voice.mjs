import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const out=resolve(root,"eval/data/voice"); await mkdir(out,{recursive:true});
const commands=[
  ["Quán cơm Bình Dân trả bảy mươi nghìn.",{tool:"record_entry",partyName:"Quán cơm Bình Dân",amount:70000,kind:"payment"}],
  ["Anh Tuấn mua chịu năm chục nghìn, hẹn thứ sáu trả.",{tool:"record_entry",partyName:"Anh Tuấn",amount:50000,kind:"credit",dueDate:"2026-12-04"}],
  ["Quán cà phê Góc Phố mua chịu một triệu rưỡi.",{tool:"record_entry",partyName:"Quán cà phê Góc Phố",amount:1500000,kind:"credit"}],
  ["Nhập hai thùng nước của Đại lý nước giải khát Thành Công sáu trăm nghìn, hạn mười lăm ngày.",{tool:"record_entry",partyName:"Đại lý nước giải khát Thành Công",amount:600000,kind:"purchase",dueDate:"2026-12-17"}],
  ["Trả nhà cung cấp Gạo Đồng Xanh hai triệu đồng.",{tool:"record_entry",partyName:"Gạo Đồng Xanh",amount:2000000,kind:"payout"}],
  ["Quán cà phê Góc Phố hẹn trả hai trăm năm mươi nghìn cuối tháng.",{tool:"create_promise",partyName:"Quán cà phê Góc Phố",amount:250000,dueDate:"2026-12-31"}],
  ["Nhắc Quán cơm Bình Dân thanh toán giúp tôi.",{tool:"draft_reminder",partyName:"Quán cơm Bình Dân"}],
  ["Hôm nay ai hẹn trả?",{tool:"list_due"}],
  ["Tiền đang có bao nhiêu?",{tool:"get_cash"}],
  ["Thêm khách Anh Hưng.",{tool:"create_party",partyName:"Anh Hưng"}],
];
// Deterministic synthetic ambience, not a recording of real people or a real shop.
function mixAmbience(wav, seed) {
  if(wav.toString("ascii",0,4)!=="RIFF") throw new Error("Expected WAV");
  let data, length, rate;
  for(let p=12;p+8<=wav.length;) {
    const id=wav.toString("ascii",p,p+4), n=wav.readUInt32LE(p+4);
    if(id==="fmt ") { if(wav.readUInt16LE(p+8)!==1 || wav.readUInt16LE(p+10)!==1 || wav.readUInt16LE(p+22)!==16) throw new Error("Expected mono PCM16"); rate=wav.readUInt32LE(p+12); }
    if(id==="data") {data=p+8;length=n;break;}
    p+=8+n+(n%2);
  }
  if(data===undefined || !rate) throw new Error("Bad WAV chunks");
  let energy=0;
  for(let p=data;p<data+length;p+=2) energy+=wav.readInt16LE(p)**2;
  const rms=Math.sqrt(energy/(length/2)); let pink=0;
  for(let p=data,i=0;p<data+length;p+=2,i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const white=(seed/4294967296)*2-1; pink=.94*pink+.06*white;
    const t=i/rate, chatter=Math.sin(2*Math.PI*330*t)*Math.sin(2*Math.PI*4.7*t)*.25;
    const ambience=(white*.18+pink*2+chatter+Math.sin(2*Math.PI*100*t)*.1)*rms*.65;
    wav.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(wav.readInt16LE(p)+ambience))),p);
  }
  return wav;
}
const temp=await mkdtemp(join(tmpdir(),"modebt-voice-"));
try {
  for(let i=0;i<commands.length;i++) for(let variant=0;variant<4;variant++) {
    const selected = process.argv.indexOf("--command");
    if (selected >= 0 && i !== Number(process.argv[selected + 1])) continue;
    const id=`synthetic-${String(i*4+variant+1).padStart(3,"0")}`;
    const [transcript,expect]=commands[i], rate=[150,180,220,180][variant];
    const text=join(temp,"input.txt"), aiff=join(temp,"speech.aiff"), wav=join(temp,"speech.wav");
    await writeFile(text,transcript);
    execFileSync("say",["-v","Linh","-r",String(rate),"-f",text,"-o",aiff]);
    execFileSync("afconvert",[aiff,wav,"-f","WAVE","-d","LEI16@22050","-c","1"]);
    if(variant===3) await writeFile(wav,mixAmbience(await readFile(wav),100+i));
    execFileSync("afconvert",[wav,resolve(out,id+".m4a"),"-f","m4af","-d","aac","-b","64000"]);
    await writeFile(resolve(out,id+".json"),JSON.stringify({transcript,expect,tags:["synthetic","tts","vi_VN","Linh",`rate_${rate}`,...(variant===3?["noise","synthetic_shop_ambience"]:["clean"])],referenceDate:"2026-12-02",source:"macOS say -v Linh + afconvert AAC, 10 commands × 4 acoustic profiles"},null,2)+"\n");
    console.log(id);
  }
} finally { await rm(temp,{recursive:true,force:true}); }
