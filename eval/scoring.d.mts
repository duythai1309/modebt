export function norm(value: unknown): string;
export type FieldScore = {field:string;ok:boolean;expected?:unknown;actual?:unknown};
export function compare(actual:unknown,expected:unknown,prefix?:string,modes?:Record<string,string>,out?:FieldScore[]):FieldScore[];
export function editDistance(a:string|string[],b:string|string[]):number;
