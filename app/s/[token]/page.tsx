import type {Statement} from '@/lib/contracts';
import {mock} from '@/lib/client/mock';
import {StatementView} from '@/components/statement/StatementView';
export const metadata={title:'Xem sổ nợ',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{token:string}>}){const {token}=await params;let statement:Statement;try{if(process.env.NEXT_PUBLIC_MOCK==='1')statement=await mock.getStatement(token);else{const r=await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/statement/${encodeURIComponent(token)}`,{cache:'no-store'});if(r.status===404)return <section className="card"><h1>Link không còn hiệu lực</h1><p>Bạn nhờ tiệm gửi lại link xem sổ mới nhé.</p></section>;if(!r.ok)throw Error('Không thể tải sổ');statement=await r.json();}}catch{return <section className="card"><h1>{process.env.NEXT_PUBLIC_MOCK==='1'?'Link không còn hiệu lực':'Chưa mở được sổ'}</h1><p>Bạn thử lại hoặc nhờ tiệm gửi link xem sổ mới nhé.</p></section>;}return <StatementView statement={statement}/>;}
