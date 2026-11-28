import {Suspense} from 'react';
import { CustomerLedger } from '@/components/customer/CustomerLedger';
type Props={params:Promise<{id:string}>};
async function Content({params}:Props){const {id}=await params;return <CustomerLedger id={id}/>;}
export default function Page(props:Props){return <Suspense fallback={<p className="skeleton">Đang mở sổ…</p>}><Content {...props}/></Suspense>;}
