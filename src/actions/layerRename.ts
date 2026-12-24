import { evaluateHostScript, type CepEnvironment } from "../host/cepBridge";
import { isRenameSnapshot, type RenameRequest } from "../layers/rename";
import type { ActionResult } from "./types";

export async function executeRename(request?:RenameRequest, environment?:CepEnvironment):Promise<ActionResult> {
  const failure = (code:string) => ({success:false, message:"Layer rename failed", error:{code}});
  let args = "";
  if (request !== undefined) {
    if (!request || typeof request.token !== "string" || !/^\d+-\d+$/.test(request.token) ||
      !Array.isArray(request.names) || !request.names.length ||
      !request.names.every(n => typeof n === "string")) return failure("invalid-rename");
    const names = request.names.map(name => encodeURIComponent(name)).join("|");
    args = JSON.stringify(request.token) + "," + JSON.stringify(names);
  }
  const raw = await evaluateHostScript("NYAWORKS.runLayerRename(" + args + ")",environment);
  if (!raw) return failure("host-unavailable");
  try {
    const data = JSON.parse(raw);
    if (data.ok !== true) return failure(data.reason || "rename-failed");
    if (request ? Number.isSafeInteger(data.count) && data.count > 0 && data.count <= request.names.length
      : isRenameSnapshot(data)) return {success:true, message:"Layer rename", data};
  } catch { /* Invalid CEP response */ }
  return failure("invalid-host-response");
}
