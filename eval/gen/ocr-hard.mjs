import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { words, money } from "./common.mjs";
const out=new URL('../data/ocr-hard/',import.meta.url);await mkdir(out,{recursive:true});
const fontFiles=['fonts/PatrickHand-Regular.ttf','fonts/hard/Mali.ttf','fonts/hard/Sriracha.ttf','fonts/hard/DancingScript.ttf'];
const fontNames=['Patrick Hand','Mali','Sriracha','Dancing Script'];
const fonts=await Promise.all(fontFiles.map(async(f,i)=>`@font-face{font-family:H${i};src:url(data:font/ttf;base64,${(await readFile(new URL(f,import.meta.url))).toString('base64')})}`));
const amounts=[362852693,171717135,383585640,495649517,151767187,248913568,317158641,656340983];
const parts=[117848827,71717573,38358564,49564951];
const browser=await chromium.launch({channel:'chrome'});
try {
 const page=await browser.newPage({viewport:{width:1200,height:1600},deviceScaleFactor:1});
 for(let i=0;i<40;i++) {
  let n=0;const jitter=s=>String(s).split(' ').map(word=>'<span style="white-space:nowrap">'+Array.from(word).map(c=>{const k=++n+i*13;return `<span style="display:inline-block;transform:translateY(${(k%5)-2}px) rotate(${(k%11)-5}deg) skewX(${(k%7)-3}deg)">${c===' '?'&nbsp;':c}</span>`;}).join('')+'</span>').join(' ');
  const ink=s=>`<span class="ink">${jitter(s)}</span>`;
  const id=`hard-${String(i+1).padStart(3,'0')}`,font=i%4,book=i>=32;
  const tags=['hard','synthetic','handwritten',`font_${fontNames[font].replaceAll(' ','_')}`,'glyph_jitter','low_resolution','digit_confusion',...(book?['messy_book','crossed_out','margin_notes']:['vat_invoice','large_amounts',...(i%4!==0?['non_taxable_part','in_which']:[])]),['perspective','glare','shadow','wrinkled','blurry','cropped_header','cropped_footer','jpeg_artifacts'][i%8]];
  let expect,body;
  if(book) {
   expect=['Tạp hóa Chị Lan','Quán cơm Bình Dân','Anh Tuấn giao hàng','Quán cà phê Góc Phố'].map((partyName,j)=>({partyName,role:'customer',kind:j===1?'payment':'credit',amount:j===1?70000:[171000,383000,495000,656000][j]+(i-32)*1000,date:'2026-12-02'}));
   body=`<h1>SỔ BÁN CHỊU · 02/12/2026</h1><div class="aside">${ink('Nhớ gọi chị Lan sau 5 giờ. Không ghi dòng đã gạch.')}</div><table><tr><th>Khách</th><th>Nội dung</th><th>Tiền (đ)</th></tr>${expect.map((r,j)=>`<tr><td>${ink(r.partyName)}</td><td>${ink(j===1?'Đã trả':'Mua chịu')}</td><td>${j===1?'<s class="ink">17.000</s> → ':''}${ink(money(r.amount))}</td></tr>${j===1?'<tr class="cancel"><td><s>Quầy trái cây Minh Anh</s></td><td><s>Mua chịu</s> – KHÔNG NHẬP</td><td><s>190.000</s></td></tr>':''}`).join('')}</table><p class="ink" style="transform:rotate(-4deg);margin-top:60px">Chỗ sửa: Bình Dân đã trả bảy mươi nghìn, không phải mười bảy nghìn.</p>`;
  } else {
   const subtotal=amounts[i%8],nonTaxable=i%4===0?0:parts[i%4],vatRate=[.1,.05,.08,.1][i%4],vatAmount=Math.round(subtotal*vatRate),total=subtotal+nonTaxable+vatAmount;
   const note=nonTaxable?`Trong đó: giá chuyển quyền SDĐ ${money(nonTaxable)}; giá bán nhà ${money(subtotal)}`:null;
   expect={docType:'vat_invoice',handwritten:true,invoiceNo:`${String(171385+i).padStart(7,'0')}`,issueDate:'2026-12-02',seller:{name:'Công ty Địa ốc Thuận Phát',taxCode:'0312345678'},buyer:{name:'Tạp hóa Phú Lộc',taxCode:'0311111111'},items:[{name:'Doanh thu nhượng bán căn hộ E1-7',unit:'Căn',qty:1,amount:subtotal+nonTaxable}],subtotal,nonTaxable,vatRate,vatAmount,total,totalInWords:words(total),ledgerRole:'supplier',checks:{vat_math:true,total_math:true,words_match:true}};
   body=`<h1>HÓA ĐƠN GIÁ TRỊ GIA TĂNG</h1><p class="meta">Mẫu số 01GTKT0/001 · Ký hiệu TP/26E<br>Số: ${ink(expect.invoiceNo)} · Ngày ${ink('02/12/2026')}</p><p>Đơn vị bán: ${ink(expect.seller.name)}<br>Mã số thuế: ${ink(expect.seller.taxCode)}<br>Địa chỉ: ${ink('25 Nguyễn Trãi, TP. Hồ Chí Minh')}</p><p>Người mua: ${ink(expect.buyer.name)}<br>Mã số thuế: ${ink(expect.buyer.taxCode)}<br>Địa chỉ: ${ink('12 Lê Lợi, TP. Hồ Chí Minh')}<br>Thanh toán: ${ink('TM/CK')}</p><table><tr><th>STT</th><th>Tên hàng hóa, dịch vụ</th><th>ĐVT</th><th>SL</th><th>Thành tiền</th></tr><tr><td>${ink(1)}</td><td>${ink(expect.items[0].name)}${note?`<p class="note">${ink(note)}</p>`:''}</td><td>${ink('Căn')}</td><td>${ink(1)}</td><td class="amount">${ink(money(subtotal+nonTaxable))}</td></tr></table><p>Cộng tiền hàng (cơ sở tính thuế): ${ink(money(subtotal))}</p><p>Phần không chịu thuế: ${ink(money(nonTaxable))}</p><p>Thuế suất: ${ink(`${vatRate*100}%`)} · Tiền thuế GTGT: ${ink(money(vatAmount))}</p><h2>Tổng cộng thanh toán: ${ink(money(total))}</h2><p>Bằng chữ: ${ink(expect.totalInWords)}</p><footer>Người mua hàng <span>Người bán hàng</span><p class="ink">Đã ký</p></footer>`;
  }
  const effect=i%8,angle=(i%2?-1:1)*(3+i%5),fontSize=font===3?35:32;
  await page.setContent(`<style>${fonts.join('')}*{box-sizing:border-box}body{margin:0;background:#6b6964;font:25px Arial;padding:70px 65px}.paper{position:relative;min-height:1470px;background:#fffaf0;padding:24px 35px;color:#a44448;border:2px solid #b85c62;transform:perspective(1400px) rotateY(${effect===0?-9:3}deg) rotate(${angle}deg);box-shadow:0 10px 30px #1119;${effect===4?'filter:blur(.8px)':''}}.ink{font-family:H${font};font-size:${fontSize}px;color:#174b95;font-weight:400}h1{text-align:center;font-size:32px;margin:15px 0}h2{font-size:28px}p{line-height:1.5;margin:15px 0}.meta{text-align:right;font-size:22px}table{border-collapse:collapse;width:100%;margin:25px 0}td,th{border:1px solid #b56567;padding:12px 8px}th{font-size:21px}.amount{min-width:240px;white-space:nowrap}.note{font-size:23px}.aside{margin:60px 0 35px 90px;transform:rotate(5deg)}.cancel{font:26px H${font};color:#144e8a;transform:rotate(-2deg)}footer{margin-top:60px;padding:20px}footer span{float:right}.light,.fold{position:fixed;inset:0;pointer-events:none}.light{background:${effect===1?'radial-gradient(ellipse at 68% 57%,#fffD 0%,#fff4 23%,transparent 44%)':effect===2?'linear-gradient(105deg,transparent 12%,#0008 56%,transparent 90%)':'none'}}.fold{background:${effect===3?'repeating-linear-gradient(172deg,transparent 0px,transparent 145px,#0003 151px,#fff7 155px,transparent 164px)':'none'}}</style><article class="paper">${body}</article><div class="light"></div><div class="fold"></div>`);
  await page.evaluate(()=>document.fonts.ready);
  const buffer=await page.screenshot({type:'png'});
  const jpeg=await page.evaluate(async({b64,effect})=>{const image=new Image();image.src='data:image/png;base64,'+b64;await image.decode();const canvas=document.createElement('canvas');const cropTop=effect===5?110:0,cropBottom=effect===6?130:0;const height=image.height-cropTop-cropBottom;canvas.height=effect===4?800:1000;canvas.width=Math.round(image.width*canvas.height/height);const ctx=canvas.getContext('2d');ctx.drawImage(image,0,cropTop,image.width,height,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',effect===7?.32:.72).split(',')[1];},{b64:buffer.toString('base64'),effect});
  await writeFile(new URL(id+'.jpg',out),Buffer.from(jpeg,'base64'));
  await writeFile(new URL(id+'.json',out),JSON.stringify({kind:book?'book':'invoice',tags,source:'Deterministic hard synthetic document; independent integer ground truth',expect},null,2)+'\n');
 }
}finally{await browser.close();}
console.log('Generated 40 ocr-hard images');
