import type {PartyRole,EntryKind,CustomerSummary} from '@/lib/contracts';
export const labels:Record<EntryKind,string>={credit:'Mua chịu',payment:'Đã thanh toán',purchase:'Nhập hàng chịu',payout:'Đã trả nhà cung cấp'};
export const increase=(kind:EntryKind)=>kind==='credit'||kind==='purchase';
export const partyPath=(role:PartyRole,id:string)=>`/${role==='supplier'?'suppliers':'customers'}/${id}`;
export const shortName=(name:string)=>name.replace(/^Đại lý nước giải khát |^Nhà phân phối mì /,'');
export function initials(name:string){const words=name.split(' ').filter(Boolean);return words.slice(0,2).map(w=>w[0]).join('').toUpperCase();}
export function dueDays(date:string,now=new Date()){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).format(now);return Math.round((Date.parse(date)-Date.parse(today))/86400000);}
export function dueLabel(date:string,now?:Date){const days=dueDays(date,now);return days<0?`Quá hạn ${-days} ngày`:days===0?'Đến hạn hôm nay':`Còn ${days} ngày`;}
export function contactReason(c:CustomerSummary){const missed=c.risk.reasons.find(r=>r.code==='missed_promises')?.value;const days=c.risk.reasons.find(r=>r.code==='overdue_days')?.value;return missed?`Lỡ hẹn ${missed} lần`:c.risk.level==='medium'?'Hẹn thanh toán hôm nay':days?`Chưa thu ${days} ngày`:'Theo dõi lời hẹn thanh toán';}
