import {CustomerLedger} from '@/components/customer/CustomerLedger';
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <CustomerLedger id={id}/>;}
