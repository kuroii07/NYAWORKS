import type { ActionResult, ActionRunOptions } from "./types";
import { evaluateHostScript, type CepEnvironment } from "../host/cepBridge";
import { isLockCommand, isSelectionKind } from "./definitions/selectionActions";

export interface LockSnapshot {
  compId: number;
  compName: string;
  layers: {id:number; index:number; name:string}[];
  all: boolean;
}

function validId(id:number) {
  return Number.isSafeInteger(id) && id > 0;
}
export function isLockSnapshot(data:unknown): data is LockSnapshot {
  const list = data as LockSnapshot;
  return !!list && typeof list.all === "boolean" && validId(list.compId) &&
    typeof list.compName === "string" && Array.isArray(list.layers) && list.layers.length > 0 &&
    list.layers.every(l => l && validId(l.id) && validId(l.index) && typeof l.name === "string") &&
    new Set(list.layers.map(l => l.id)).size === list.layers.length;
}

export async function executeLocks(kind:unknown, options?:ActionRunOptions, environment?:CepEnvironment):Promise<ActionResult> {
  const invalid = {success:false,message:"Invalid lock request",error:{code:"invalid-selection"}};
  if (!isSelectionKind(kind) || !isLockCommand(kind) ||
      (options?.selectionMode ?? "replace") !== "replace") return invalid;
  const unlock = options?.unlock;
  const args:(string|number|boolean)[] = [kind];
  if (unlock !== undefined) {
    if (!unlock || kind === "lockSelected" || !validId(unlock.compId) || typeof unlock.select !== "boolean" ||
        !Array.isArray(unlock.ids) || !unlock.ids.length || !unlock.ids.every(validId) ||
        new Set(unlock.ids).size !== unlock.ids.length) return invalid;
    args.push(unlock.compId,unlock.ids.join(","),unlock.select);
  }
  const script = "NYAWORKS.runLayerLocks(" + args.map(value=>JSON.stringify(value)).join(",") + ")";
  const raw = await evaluateHostScript(script,environment);
  if (!raw) return {success:false,message:"Host unavailable",error:{code:"host-unavailable"}};
  try {
    const result = JSON.parse(raw);
    if (result.ok !== true) return {success:false,message:"Layer locks failed",error:{code:result.reason || "lock-failed"}};
    if (kind !== "lockSelected" && !unlock) {
      const list = {...result, all:kind === "unlockAll"};
      if (isLockSnapshot(list)) return {success:true,message:"Locked layers",data:list};
    } else if (validId(result.count) && (!unlock || result.count === unlock.ids.length)) {
      const lock = !unlock ? "locked" : unlock.select ? "selected" : "unlocked";
      return {success:true,message:"Layer locks updated",data:{lock,count:result.count}};
    }
  } catch { /* CEP may return a non-JSON error string. */ }
  return {success:false,message:"Invalid lock response",error:{code:"lock-failed"}};
}
