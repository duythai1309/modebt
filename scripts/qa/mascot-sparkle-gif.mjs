import {chromium} from '@playwright/test';
import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const assets=new URL('../../public/illustrations/',import.meta.url);
const svg=await readFile(new URL('modebt-ai-sparkle.svg',assets),'utf8');
const size=144,count=48,delay=50;
const browser=await chromium.launch({channel:'chrome'}),frames=[];
try{
 const page=await browser.newPage({viewport:{width:size,height:size},deviceScaleFactor:1});
 await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.emulateMedia({reducedMotion:'reduce'});
 await sharp(await page.screenshot({omitBackground:true})).png().toFile(fileURLToPath(new URL('modebt-ai-sparkle.png',assets)));
 await page.emulateMedia({reducedMotion:'no-preference'});
 for(let frame=0;frame<count;frame++){
  await page.evaluate(time=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=time;}),frame*delay);
  const png=await page.screenshot({omitBackground:true});
  frames.push(await sharp(png).ensureAlpha().raw().toBuffer());
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 if(await page.locator('.icon').evaluate(n=>getComputedStyle(n).animationName)!=='none')throw Error('Reduced motion failed');
}finally{await browser.close();}
const output=fileURLToPath(new URL('modebt-ai-sparkle.gif',assets));
await sharp(Buffer.concat(frames),{raw:{width:size,height:size*count,channels:4,pageHeight:size}}).gif({loop:0,delay:Array(count).fill(delay),colours:128,effort:7,dither:.2}).toFile(output);
const meta=await sharp(output,{animated:true}).metadata();if(meta.pages<2||meta.pageHeight!==size||!meta.hasAlpha||meta.loop!==0||meta.delay.reduce((a,b)=>a+b,0)!==count*delay)throw Error('Invalid GIF');
console.log(JSON.stringify({output,width:size,height:size,frames:meta.pages,durationMs:count*delay}));
