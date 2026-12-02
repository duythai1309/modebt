import {expect,it} from "vitest";
import {compare,editDistance} from "../../eval/scoring.mjs";
it("unwraps document fields while preserving exact numeric values",()=>{
 expect(compare({total:{value:50000},seller:{name:{value:"Cửa Hàng"}}},{total:50000,seller:{name:"cua hang"}}).every(c=>c.ok)).toBe(true);
 expect(compare({total:{value:50001}},{total:50000})[0].ok).toBe(false);
});
it("matches paired items, explicit contains rules and item count",()=>{
 expect(compare({items:[{name:"Doanh thu căn hộ E1-7",amount:100}]},{items:[{name:"căn hộ",amount:100}]},"",{"items[0].name":"contains"}).every(c=>c.ok)).toBe(true);
 expect(compare({items:[]},{items:[{amount:100}]}).every(c=>c.ok)).toBe(false);
});
it("computes edit distance for transcript word and character errors",()=>{
 expect(editDistance(["xin","chào"],["xin","chào"])).toBe(0);
 expect(editDistance(["quán","Lan"],["quán","Lam"])).toBe(1);
 expect(editDistance("abc","ac")).toBe(1);
});
