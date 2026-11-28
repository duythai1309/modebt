import {Suspense} from 'react';
import { ReminderComposer } from '@/components/remind/ReminderComposer';
type Props={params:Promise<{id:string}>};
async function Content({params}:Props){const {id}=await params;return <ReminderComposer id={id}/>;}
export default function Page(props:Props){return <Suspense fallback={<p className="skeleton">Đang mở sổ…</p>}><Content {...props}/></Suspense>;}
