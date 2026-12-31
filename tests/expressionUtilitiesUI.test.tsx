// @vitest-environment jsdom
import {act} from "react";
import {createRoot,type Root} from "react-dom/client";
import {afterEach,expect,it,vi} from "vitest";
import {LanguageProvider} from "../src/i18n/LanguageProvider";
import {ExpressionUtilitiesDialog} from "../src/components/ExpressionUtilitiesDialog";
import type {UtilityReview,UtilityRow} from "../src/expressions/types";
import {LIBRARY_KEY,readLibrary} from "../src/expressions/library";
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
let root:Root|undefined;
const row:UtilityRow={index:1,name:"Card",property:"Transform / Opacity",matchName:"ADBE Opacity",keys:2,type:"scalar",code:"value + 2 // "+"x".repeat(600),enabled:true,error:"",locked:false,candidate:null,rule:"manual"};
const review=(key:UtilityReview["key"],rows=[row]):UtilityReview=>({utility:true,key,token:"15-1",compName:"Main",rows,scope:"selection",fps:25,start:0,end:49,maxFrame:99,recoverable:0,sampleTimes:[0,1,2]});
const ui=(s:string)=>document.querySelector<HTMLElement>(s)!;
const button=(text:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(b=>b.textContent===text)!;
const click=async(e:HTMLElement)=>act(async()=>e.click());
const input=async(selector:string,value:string)=>act(async()=>{
 const e=ui(selector) as HTMLInputElement;
 Object.getOwnPropertyDescriptor(e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,"value")!.set!.call(e,value);
 e.dispatchEvent(new Event("input",{bubbles:true}));
});
async function render(r:UtilityReview){
 const onRun=vi.fn();
 root=createRoot(document.body.appendChild(document.createElement("div")));
 await act(async()=>root?.render(<LanguageProvider><ExpressionUtilitiesDialog review={r} pending={false} onClose={()=>{}} onRun={onRun}/></LanguageProvider>));
 return onRun;
}
afterEach(()=>{act(()=>root?.unmount());root=undefined;document.body.replaceChildren();localStorage.clear();vi.restoreAllMocks();});
it("lists twelve searchable templates, protects existing code and submits explicit overwrite",async()=>{
 const run=await render(review("expressionLibrary"));
 expect(document.querySelectorAll(".eu-catalog>div")).toHaveLength(12);
 const primary=ui(".app-dialog__button--primary") as HTMLButtonElement;
 expect(primary.disabled).toBe(true);
 await click(ui(".eu-check input"));expect(primary.disabled).toBe(false);
 await click(primary);expect(run).toHaveBeenLastCalledWith(expect.objectContaining({op:"apply",template:"cycle",overwrite:true,picks:[0]}));
 await input('input[type=search]',"seed");expect(document.querySelectorAll(".eu-catalog>div")).toHaveLength(1);
});
it("saves full selected source, preserves it through reload and exports it",async()=>{
 await render(review("expressionLibrary"));await click(button("提取表达式"));
 expect((ui('textarea[aria-label="完整代码"]') as HTMLTextAreaElement).value).toBe(row.code);
 await click(button("保存"));expect(readLibrary().entries[0].code).toBe(row.code);
 await click(button("导出 JSON"));expect((ui('textarea[aria-label="JSON"]') as HTMLTextAreaElement).value).toContain(row.code);
 expect(localStorage.getItem(LIBRARY_KEY)).toContain(row.code);
});
it("imports conflicting IDs as independent entries without changing the existing source",async()=>{
 const e={id:"custom-a",name:"A",description:"",tags:"",type:"any",code:"value"};
 localStorage.setItem(LIBRARY_KEY,JSON.stringify({schema:1,entries:[e],favorites:[]}));
 await render(review("expressionLibrary"));await click(button("导入 JSON"));
 await input('textarea[aria-label="JSON"]',JSON.stringify({schema:1,entries:[{...e,code:"value+1"}],favorites:["custom-a"]}));
 await click(document.querySelector<HTMLButtonElement>(".eu-io .eu-inline button:last-child")!);
 const saved=readLibrary();expect(saved.entries).toHaveLength(2);expect(saved.entries[0].code).toBe("value");expect(saved.entries[1].code).toBe("value+1");
});
it("shows reviewed diffs, excludes unfixable or locked rows and requires consent",async()=>{
 const rows=[{...row,code:"value；",candidate:"value;",error:"Syntax",rule:"punctuation"},{...row,index:2,error:"Missing layer",candidate:null},{...row,index:3,locked:true,error:"Syntax",candidate:"value;"}];
 const run=await render(review("repairExpressions",rows));const primary=ui(".app-dialog__button--primary") as HTMLButtonElement;
 expect(primary.disabled).toBe(true);expect(ui(".eu-after").textContent).toBe("value;");
 await click(ui(".eu-check input"));await click(primary);expect(run).toHaveBeenLastCalledWith(expect.objectContaining({op:"repair",picks:[0]}));
});
it("changes scan scope only with an explicit action and reports real sample times",async()=>{
 const run=await render(review("locateExpressions",[{...row,error:"Missing layer"}]));
 await click(button("当前合成"));expect(run).toHaveBeenCalledWith({op:"scan",scope:"comp"});
 expect(document.body.textContent).toContain("0 · 1 · 2");
 await click(button("定位"));expect(run).toHaveBeenLastCalledWith({op:"locate",token:"15-1",picks:[0]});
});
it("submits inclusive bake frames and exposes session recovery",async()=>{
 const r={...review("bakeExpressions"),recoverable:1};const run=await render(r);
 await click(ui(".app-dialog__button--primary"));expect(run).toHaveBeenLastCalledWith(expect.objectContaining({op:"bake",start:0,end:49,step:1,picks:[0]}));
 expect(document.body.textContent).toContain("刷新扩展或关闭 AE 后清空");
 await click(button("恢复转换前数据 · 1"));expect(run).toHaveBeenLastCalledWith(expect.objectContaining({op:"restore"}));
});

it("blocks end frames outside the comp even when the sample count is small",async()=>{
 await render(review("bakeExpressions"));
 await input(".eu-range label:nth-child(2) input","100");
 expect((ui(".app-dialog__button--primary") as HTMLButtonElement).disabled).toBe(true);
 await input(".eu-range label:nth-child(2) input","99");
 expect((ui(".app-dialog__button--primary") as HTMLButtonElement).disabled).toBe(false);
});

it("keeps create mode exclusive to plus and exits it when browsing categories",async()=>{
 await render(review("expressionLibrary"));
 await click(button("关键帧重复"));
 await click(button("我的"));
 expect(document.querySelector('input[aria-label="名称"]')).toBeNull();
 expect(document.body.textContent).toContain("选择一个表达式");
 await click(button("收藏"));
 expect(document.querySelector('input[aria-label="名称"]')).toBeNull();
 await click(ui(".eu-tabs > button[aria-label]"));
 expect(document.querySelector('input[aria-label="名称"]')).not.toBeNull();
 await click(button("内置"));
 expect(document.querySelector('input[aria-label="名称"]')).toBeNull();
 expect(document.body.textContent).toContain("关键帧重复");
});
it("opens custom editing only after selecting an existing entry",async()=>{
 localStorage.setItem(LIBRARY_KEY,JSON.stringify({schema:1,entries:[{id:"saved",name:"Saved",description:"",tags:"",type:"any",code:"value"}],favorites:[]}));
 await render(review("expressionLibrary"));await click(button("我的"));
 expect(document.querySelector('input[aria-label="名称"]')).not.toBeNull();
 expect((ui('input[aria-label="名称"]') as HTMLInputElement).value).toBe("Saved");
});

it("explains zero keys and enables a compatible template immediately",async()=>{
 const run=await render(review("expressionLibrary",[{...row,keys:0,code:"",property:"位置",matchName:"ADBE Position",type:"vector"}]));
 expect(ui(".eu-hint").textContent).toContain("当前 0 个");
 expect(button("应用").disabled).toBe(true);expect(button("重新扫描")).toBeUndefined();
 await click(button("持续旋转"));expect(ui(".eu-hint").textContent).toContain("旋转轴");
 await click(button("随机抖动"));expect(button("应用").disabled).toBe(false);
 await click(button("应用"));expect(run).toHaveBeenCalledWith(expect.objectContaining({template:"wiggle",picks:[0]}));
});
it("filters automatic targets without renumbering picks or exposing unrelated code",async()=>{
 const r={...review("expressionLibrary",[{...row,autoFor:"fade"},{...row,autoFor:"spin",matchName:"ADBE Rotate Z",code:"",property:"Z 旋转"}]),layerOnly:true};
 const run=await render(r);
 expect(document.querySelectorAll(".eu-target")).toHaveLength(0);
 await click(button("持续旋转"));
 expect(document.querySelectorAll(".eu-target")).toHaveLength(1);
 expect(ui(".eu-hint").textContent).toContain("Z 旋转");
 expect(button("提取表达式").disabled).toBe(true);expect(document.querySelector(".eu-check")).toBeNull();
 await click(button("应用"));expect(run).toHaveBeenCalledWith(expect.objectContaining({template:"spin",picks:[1]}));
 await click(button("淡入淡出"));expect(button("应用").disabled).toBe(true);
 expect(ui(".eu-hint").textContent).toContain("已有表达式");
});
