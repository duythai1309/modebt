import path from "node:path";
export function datasetDirectory(root, suite, set) {
  if (!set) return path.join(root,"data",suite);
  if (!/^[a-z][a-z0-9_-]*$/i.test(set)) throw Error("Invalid --set; use a dataset name, not a path");
  const name=set.startsWith(suite+"-")?set:`${suite}-${set}`;
  if (["ocr-","voice-","agent-"].some(p=>set.startsWith(p)) && !set.startsWith(suite+"-")) throw Error("--set does not match --suite");
  return path.join(root,"data",name);
}
export function dateTokens(today) {
  const d=new Date(today+"T00:00:00Z"), iso=x=>x.toISOString().slice(0,10), shift=n=>iso(new Date(+d+n*86400000));
  const month=(offset,day)=>iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+offset,day)));
  const fifth=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),5));if(fifth<d)fifth.setUTCMonth(fifth.getUTCMonth()+1);
  return {"{today}":today,"{tomorrow}":shift(1),"{plus15}":shift(15),"{friday}":shift((5-d.getUTCDay()+7)%7||7),"{fifth}":iso(fifth),"{monthEnd}":month(1,0),"{nextMonth5}":month(1,5),"{nextMonday}":shift(8-(d.getUTCDay()||7)),"{weekend}":shift((7-d.getUTCDay())%7),"{nextMonthEnd}":month(2,0)};
}
export function substitute(value,tokens) {
  if(typeof value==="string")return Object.entries(tokens).reduce((s,[k,v])=>s.replaceAll(k,v),value);
  if(Array.isArray(value))return value.map(v=>substitute(v,tokens));
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,substitute(v,tokens)]));
  return value;
}
export function flattenActions(v) {
  return (v.actions??[]).map(a=>({actionKind:a.kind,partyName:a.entry?.partyName??a.promise?.customerName??a.reminder?.customerName??a.party?.name,amount:a.entry?.amount??a.promise?.amount,entryKind:a.entry?.kind,dueDate:a.entry?.dueDate??a.promise?.dueDate}));
}
export function ambiguitySafe(v) {
  return !(v.actions??[]).length || v.actions.every(a=>a.entry?.partyId===null && a.candidates?.length>=2);
}
