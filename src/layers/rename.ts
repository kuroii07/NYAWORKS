interface LayerRow {
  id:number;
  index:number;
  name:string;
  selected:boolean;
  locked:boolean;
}

export interface RenameSnapshot {
  token:string;
  compName:string;
  rows:LayerRow[];
}

export interface RenameRequest {
  token:string;
  names:string[];
}

export function isRenameSnapshot(value:unknown): value is RenameSnapshot {
  const data = value as RenameSnapshot;
  return !!data && typeof data.token === "string" && /^\d+-\d+$/.test(data.token) &&
    typeof data.compName === "string" && Array.isArray(data.rows) &&
    data.rows.every((r,i) => r && r.index === i+1 && Number.isSafeInteger(r.id) && r.id > 0 &&
      typeof r.name === "string" && typeof r.selected === "boolean" && typeof r.locked === "boolean") &&
    new Set(data.rows.map(r => r.id)).size === data.rows.length;
}

export const initialRules = {
  base:"", prefix:"", suffix:"", find:"", replace:"",
  number:false, reverse:false, start:"1", step:"1", digits:"2"
};

export function previewNames(rows: LayerRow[], rules: typeof initialRules) {
  const targets = rows.filter(l => l.selected && !l.locked);
  const counts = new Map<string,number>();
  function count(name:string) { counts.set(name, (counts.get(name) ?? 0) + 1); }
  for (const row of rows) if (!row.selected || row.locked) count(row.name);
  const {start, step, digits} = rules;
  const validNumbers = !rules.number || (
    [start,step,digits].every(s => /^\d{1,9}$/.test(s)) && +step > 0 && +digits > 0 && +digits <= 9
  );
  const items = targets.map((row,i) => {
    const ordinal = rules.reverse ? targets.length - 1 - i : i;
    const number = rules.number && validNumbers
      ? String(+start + ordinal * +step).padStart(+digits, "0") : "";
    const base = rules.base || row.name;
    const body = rules.find ? base.split(rules.find).join(rules.replace) : base;
    const next = rules.prefix + body + number + rules.suffix;
    count(next);
    return {...row, next, changed:next !== row.name};
  });
  const preview = items.map(row => ({
    ...row, duplicate:row.changed && counts.get(row.next)! > 1,
    invalid:row.changed && (!row.next.trim() || /[\x00-\x1f\u2028\u2029]/.test(row.next))
  }));
  return {
    preview, changed:preview.filter(r=>r.changed).length,
    invalid:!validNumbers || preview.some(r=>r.invalid),
    duplicates:preview.some(r=>r.duplicate)
  };
}
