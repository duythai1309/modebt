import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { words } from "./common.mjs";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../data");
assert.equal(words(516986789),"Năm trăm mười sáu triệu chín trăm tám mươi sáu nghìn bảy trăm tám mươi chín đồng");
assert.equal(words(1000000),"Một triệu đồng");assert.equal(words(105025),"Một trăm lẻ năm nghìn không trăm hai mươi lăm đồng");
const counts={};
for(const suite of ["ocr","voice"]) {
  const dir=resolve(root,suite), files=(await readdir(dir)).filter(f=>/^synthetic-.*\.json$/.test(f));
  assert.ok(files.length>=40);counts[suite]=files.length;
  for(const file of files) {
    const c=JSON.parse(await readFile(resolve(dir,file),"utf8")); assert.ok(c.tags.includes("synthetic"));
    const asset=resolve(dir,file.replace(/\.json$/,suite==="ocr"?".jpg":".m4a"));assert.ok((await stat(asset)).size>1000);
    if(suite==="voice") {assert.ok(c.transcript.length>10);assert.ok(c.expect.tool);assert.ok((await readFile(asset)).subarray(0,40).includes(Buffer.from("ftyp")));continue;}
    if(c.kind==="book") {assert.equal(c.expect.length,4);for(const row of c.expect) assert.ok(Number.isSafeInteger(row.amount)&&row.amount>0);continue;}
    const d=c.expect;let sum=0; for(const item of d.items) {assert.equal(item.qty*item.unitPrice,item.amount);sum+=item.amount;}
    assert.equal(sum,d.subtotal);assert.equal(d.subtotal+(d.vatAmount??0),d.total);assert.equal(d.totalInWords,words(d.total));
    if(d.vatRate!==null) assert.equal(Math.round(d.subtotal*d.vatRate),d.vatAmount);
    assert.match(d.seller.taxCode,/^\d{10}$/);assert.equal(d.issueDate,"2026-12-02");
  }
}
console.log(`Validated ${counts.ocr} OCR + ${counts.voice} voice fixtures, assets, integer totals, tax and words`);
