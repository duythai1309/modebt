import {ReminderComposer} from '@/components/remind/ReminderComposer';
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <ReminderComposer id={id}/>;}
