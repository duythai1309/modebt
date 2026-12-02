import {expect,it} from "vitest";
import {imageProposal} from "./agent-image";
import type {ScanDoc} from "@/lib/contracts";
const p={name:{value:"Đại lý",confidence:1},taxCode:{value:null},address:{value:null},phone:{value:null}};
const doc={seller:p,buyer:p,total:{value:600000,confidence:1},ledgerRole:null,checks:[]} as unknown as ScanDoc;
const now=new Date("2026-12-02T00:00:00Z");
it("requires a role when the shop cannot be identified and blocks viewer writes",()=>{
 for(const [text,viewer] of [["",false],["nhập hàng",true]] as const)expect(imageProposal({kind:"invoice",doc,lines:[],warnings:[],usedAi:true},text,[],now,viewer).actions).toEqual([]);
});
