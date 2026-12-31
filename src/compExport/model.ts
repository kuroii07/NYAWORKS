export type ExportReview={selection?:string;
  kind:"exportReview";token:string;ready:boolean;project:boolean;directory:string;title:string;skipped:number;
  rows:{id:number;name:string;width:number;height:number}[];
};
export type ExportOptions={
  merge:boolean;title:string;directory:string;prefix:string;suffix:string;
  date:boolean;sub:boolean;version:boolean;collect:boolean;
};
export type ExportRequest={op:"pickDirectory";prompt:string} |
  (ExportOptions & {token:string;ids:number[]} & ({op:"planExport"}|{op:"writeExport";files:string[]}));
export type ExportResult={kind:"exported";files:string[];warnings:string[];copied:number};

export function validExport(value:unknown,op?:string){
  if(!value || typeof value!=="object" || !("ok" in value) || value.ok!==true)return false;
  const v=value as Record<string,unknown>;
  const strings=(list:unknown)=>Array.isArray(list) && list.every(s=>typeof s==="string" && s.length>0);
  const natural=(n:unknown)=>Number.isSafeInteger(n) && Number(n)>=0;
  if(op==="pickDirectory")return v.kind==="directory" && typeof v.directory==="string";
  if(op===undefined)return v.kind==="exportReview" && typeof v.token==="string" && !!v.token &&
    typeof v.ready==="boolean" && typeof v.project==="boolean" && natural(v.skipped) &&
    typeof v.directory==="string" && typeof v.title==="string" && Array.isArray(v.rows) &&
    v.rows.every(r=>r && natural(r.id) && r.id>0 && typeof r.name==="string" && natural(r.width) && natural(r.height));
  if(!Array.isArray(v.files) || !v.files.length || !strings(v.files))return false;
  return op==="planExport"?v.kind==="exportPlan":op==="writeExport" && v.kind==="exported" && natural(v.copied) && strings(v.warnings);
}
