import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { words, money, REFERENCE_DATE } from "./common.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = resolve(root, "eval/data/ocr"); await mkdir(out, { recursive: true });
const font = (await readFile(resolve(root, "eval/gen/fonts/PatrickHand-Regular.ttf"))).toString("base64");
const partyNames = ["Đại lý nước giải khát Thành Công", "Nhà phân phối Gạo Đồng Xanh", "Cửa hàng Bách Hóa An Phú", "Công ty Minh Phát"];
const goods = ["Nước giải khát", "Gạo thơm", "Dầu ăn", "Đường trắng", "Sữa tươi", "Bột giặt"];
const effects = [[],["rotated"],["perspective"],["blurry"],["dark"],["noise"],["shadow"],["low_quality"],["cropped"],["rotated","dark","noise"]];
const esc = s => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1500 }, deviceScaleFactor: 1 });
  for (let i=0; i<40; i++) {
    const id=`synthetic-${String(i+1).padStart(3,"0")}`;
    const kind=i>=36?"book":"invoice";
    const docType=i<16?"vat_invoice":i<24?"sales_invoice":i<32?"delivery_note":"receipt";
    const handwritten=i%2===1 || kind==="book";
    const tags=["synthetic",kind==="book"?"book":docType,handwritten?"handwritten":"printed",...effects[i%effects.length]];
    let expect, content;
    if (kind==="book") {
      expect=["Quán cơm Bình Dân","Quán cà phê Góc Phố","Anh Tuấn","Cô Lan"].map((partyName,j)=>({ partyName,role:"customer",kind:j===2?"payment":"credit",amount:50000+(i-36)*15000+j*70000,date:REFERENCE_DATE,dueDate:null,items:[],note:null }));
      content=`<h1>SỔ BÁN CHỊU</h1><p>Tạp hóa Phú Lộc · Ngày 02/12/2026</p><table><tr><th>Ngày</th><th>Khách hàng</th><th>Nội dung</th><th>Số tiền (đ)</th></tr>${expect.map(r=>`<tr><td>02/12/2026</td><td class="ink">${r.partyName}</td><td class="ink">${r.kind==="payment"?"Đã trả":"Mua chịu"}</td><td class="ink number">${money(r.amount)}</td></tr>`).join("")}</table><p class="ink">Chủ tiệm kiểm tra từng khoản trước khi nhập sổ.</p>`;
    } else {
      const items=Array.from({length:2+i%3},(_,j)=>({ name:goods[(i+j)%goods.length],unit:j%2?"Túi":"Thùng",qty:1+(i+j)%5,unitPrice:15000+(i+1)*2500+j*11000,amount:0,note:null }));
      items.forEach(r=>r.amount=r.qty*r.unitPrice);
      const subtotal=items.reduce((s,r)=>s+r.amount,0), rate=docType==="vat_invoice"?[0,.05,.08,.1][i%4]:null;
      const vatAmount=rate===null?null:Math.round(subtotal*rate), total=subtotal+(vatAmount??0);
      expect={docType,handwritten,formNo:docType==="vat_invoice"?"01GTKT0/001":null,series:docType==="vat_invoice"?"MD/26E":null,invoiceNo:String(1201+i).padStart(7,"0"),issueDate:REFERENCE_DATE,
        seller:{name:partyNames[i%4],taxCode:"0312345678",address:"25 Nguyễn Trãi, TP. Hồ Chí Minh",phone:"0901234567",bankAccount:null},
        buyer:{name:"Tạp hóa Phú Lộc",taxCode:"0311111111",address:"12 Lê Lợi, TP. Hồ Chí Minh",phone:null,bankAccount:null},paymentMethod:i%2?"CK":"TM",items,subtotal,nonTaxable:0,vatRate:rate,vatAmount,total,totalInWords:words(total),ledgerRole:"supplier",checks:{items_sum:true,total_math:true,words_match:true,date_valid:true,tax_code_valid:true,...(rate===null?{}:{vat_math:true})}};
      const title={vat_invoice:"HÓA ĐƠN GIÁ TRỊ GIA TĂNG",sales_invoice:"HÓA ĐƠN BÁN HÀNG",delivery_note:"PHIẾU GIAO HÀNG",receipt:"BIÊN LAI BÁN LẺ"}[docType];
      content=`<h1>${title}</h1><div class="serial">Mẫu số: ${expect.formNo??"—"} · Ký hiệu: ${expect.series??"—"}<br>Số: <b class="ink">${expect.invoiceNo}</b> · Ngày 02 tháng 12 năm 2026</div><p>Người bán: <b class="ink">${esc(expect.seller.name)}</b><br>MST: <span class="ink">${expect.seller.taxCode}</span><br>Địa chỉ: <span class="ink">${expect.seller.address}</span><br>Điện thoại: <span class="ink">${expect.seller.phone}</span></p><p>Người mua: <b class="ink">Tạp hóa Phú Lộc</b><br>MST: <span class="ink">0311111111</span><br>Địa chỉ: <span class="ink">12 Lê Lợi, TP. Hồ Chí Minh</span><br>Thanh toán: <span class="ink">${expect.paymentMethod}</span></p><table><tr><th>STT</th><th>Tên hàng hóa</th><th>ĐVT</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr>${items.map((r,j)=>`<tr class="ink"><td>${j+1}</td><td>${r.name}</td><td>${r.unit}</td><td>${r.qty}</td><td class="number">${money(r.unitPrice)}</td><td class="number">${money(r.amount)}</td></tr>`).join("")}</table><section><p>Cộng tiền hàng: <b class="ink">${money(subtotal)}</b></p>${rate!==null?`<p>Thuế suất GTGT: <b class="ink">${rate*100}%</b> · Tiền thuế: <b class="ink">${money(vatAmount)}</b></p>`:""}<p>Không chịu thuế: <span class="ink">0</span></p><h2>Tổng cộng: <span class="ink">${money(total)}</span> đồng</h2><p>Bằng chữ: <span class="ink">${expect.totalInWords}</span></p></section><footer><span>Người mua hàng</span><span>Người bán hàng<br><i class="ink">Đã ký</i></span></footer>`;
    }
    const rotated=tags.includes("rotated")?(i%2?-7:6):0;
    const transform=`rotate(${rotated}deg) ${tags.includes("perspective")?"perspective(1400px) rotateY(-8deg) rotateX(4deg)":""}`;
    const filter=`${tags.includes("blurry")?"blur(1.1px)":""} ${tags.includes("dark")?"brightness(.57)":""}`;
    await page.setContent(`<style>@font-face{font-family:Hand;src:url(data:font/ttf;base64,${font})}*{box-sizing:border-box}body{margin:0;background:#72716d;padding:110px 100px;font-family:Arial;font-size:19px}.paper{position:relative;background:#fffdf7;color:#a33941;padding:45px;width:870px;min-height:1180px;box-shadow:0 20px 40px #1119;transform:${transform};filter:${filter};${tags.includes("cropped")?"left:-115px;top:-100px;":""}}h1{text-align:center;font-size:27px}h2{font-size:25px}.serial{text-align:right;font-size:18px}.ink{color:#164b91;font-family:${handwritten?"Hand":"Arial"};font-size:${handwritten?"25":"21"}px}p{line-height:1.6}table{width:100%;border-collapse:collapse;margin:25px 0}th,td{border:1px solid #b2535b;padding:10px 7px}th{font-size:17px}.number{text-align:right;white-space:nowrap}footer{display:flex;justify-content:space-around;margin-top:70px;text-align:center;line-height:2}.noise{pointer-events:none;position:fixed;inset:0;opacity:.13;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.7' numOctaves='3' seed='${i+1}'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}.shadow{position:fixed;inset:0;background:linear-gradient(115deg,transparent 20%,#0009 58%,transparent 85%);pointer-events:none}</style><article class="paper">${content}</article>${tags.includes("noise")?'<div class="noise"></div>':""}${tags.includes("shadow")?'<div class="shadow"></div>':""}`);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:resolve(out,id+".jpg"),type:"jpeg",quality:tags.includes("low_quality")?32:90});
    await writeFile(resolve(out,id+".json"),JSON.stringify({kind,source:"Synthetic HTML rendered locally by eval/gen/ocr.mjs; all identities fictional",tags,expect},null,2)+"\n");
  }
} finally { await browser.close(); }
console.log("Generated 40 OCR fixtures + ground truth");
