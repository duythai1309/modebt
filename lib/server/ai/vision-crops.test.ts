import {expect,it} from "vitest";
import sharp from "sharp";
import {cropCell,pixelBox} from "./vision-crops";
it("converts normalized coordinates without reading adjacent cells",()=>{
 expect(pixelBox({x:.2,y:.1,width:.3,height:.4},100,100)).toEqual({left:20,top:10,width:30,height:40});
 expect(()=>pixelBox({x:.9,y:0,width:.5,height:.1},100,100)).toThrow();
 expect(()=>pixelBox({x:0,y:0,width:0,height:.1},100,100)).toThrow();
});
it("crops and enlarges a small actual image by three",async()=>{
 const image=await sharp({create:{width:100,height:60,channels:3,background:"#ddd"}}).png().toBuffer();
 const result=await cropCell(image,{x:.2,y:.1,width:.3,height:.4});
 const meta=await sharp(result).metadata();
 expect([meta.width,meta.height]).toEqual([90,72]);
});
