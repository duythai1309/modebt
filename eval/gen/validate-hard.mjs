import {readdir,readFile,stat} from 'node:fs/promises';import assert from 'node:assert/strict';import {words} from './common.mjs';
const root=new URL('../data/',import.meta.url);
function jpegDimensions(b){for(let p=2;p<b.length;){if(b[p++]!==255)continue;const marker=b[p++];if(marker===0xd8||marker===0xd9)continue;const len=b.readUInt16BE(p);if([0xc0,0xc1,0xc2].includes(marker))return {height:b.readUInt16BE(p+3),width:b.readUInt16BE(p+5)};p+=len;}throw Error('JPEG frame not found');}
for(const suite of ['ocr','voice']){const dir=new URL(suite+'-hard/',root),json=(await readdir(dir)).filter(f=>f.endsWith('.json'));assert.ok(json.length>=40);const fonts=new Set();
 for(const file of json){const c=JSON.parse(await readFile(new URL(file,dir),'utf8'));assert.ok(c.tags.includes('hard'));const asset=new URL(file.replace('.json',suite==='ocr'?'.jpg':'.m4a'),dir);assert.ok((await stat(asset)).size>1000);
  if(suite==='voice'){assert.ok(c.transcript);assert.ok(c.expect);assert.ok((await readFile(asset)).subarray(0,40).includes(Buffer.from('ftyp')));continue;}
  const size=jpegDimensions(await readFile(asset));assert.ok(Math.max(size.width,size.height)<=1000);fonts.add(c.tags.find(t=>t.startsWith('font_')));
  if(c.kind==='book'){assert.equal(c.expect.length,4);assert.equal(c.expect[1].amount,70000);continue;}
  const d=c.expect;assert.equal(d.items[0].amount,d.subtotal+d.nonTaxable);assert.equal(d.vatAmount,Math.round(d.subtotal*d.vatRate));assert.equal(d.total,d.subtotal+d.nonTaxable+d.vatAmount);assert.equal(d.totalInWords,words(d.total));assert.ok(d.total>=1e8);
 }if(suite==='ocr')assert.ok(fonts.size>=4);console.log(`${suite}-hard: ${json.length} media/ground-truth pairs valid`);
}
const cases=JSON.parse(await readFile(new URL('agent-hard/cases.json',root),'utf8'));assert.ok(cases.length>=60);assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);for(const c of cases){assert.ok(c.text&&c.expect);assert.ok(c.history.length<20);for(const t of c.history)assert.ok(['user','assistant'].includes(t.role)&&t.text.length<=1000);}assert.equal(cases.filter(c=>c.tags.includes('compound')).length,8);console.log(`agent-hard: ${cases.length} cases valid`);
