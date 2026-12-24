// @vitest-environment jsdom
import {act} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
import {LanguageProvider} from "../src/i18n/LanguageProvider";
import {LayerOffsetDialog} from "../src/components/LayerOffsetDialog";

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});

it("runs compact offset buttons immediately with no preview or confirmation",()=>{
  const root=createRoot(document.createElement("div"));
  const onRun=vi.fn(), onClose=vi.fn();
  const review={key:"offset" as const,token:"1-1",compName:"Test",timing:{playhead:16,end:100,display:0},
    rows:[10,20,30].map((inFrame,i)=>({name:String(i),index:i+1,inFrame,outFrame:inFrame+8}))};
  try {
    act(()=>root.render(<LanguageProvider><LayerOffsetDialog review={review} pending={false}
      onRun={onRun} onClose={onClose}/></LanguageProvider>));
    const popup=document.querySelector<HTMLElement>(".offset-popup")!;
    const inputs=popup.querySelectorAll("input");
    const buttons=popup.querySelectorAll("button");
    expect(inputs).toHaveLength(2);
    expect(buttons).toHaveLength(6);
    expect(popup.textContent).not.toMatch(/预览|应用|确认/);
    const set=(index:number,value:string)=>act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(inputs[index],value);
      inputs[index].dispatchEvent(new Event("input",{bubbles:true}));
    });
    set(0,"3");set(1,"0");
    expect(buttons[2].disabled).toBe(true);
    set(1,"2");
    expect(onRun).not.toHaveBeenCalled();
    const click=(index:number,keys:MouseEventInit={})=>act(()=>{
      buttons[index].dispatchEvent(new MouseEvent("click",{bubbles:true,...keys}));
    });
    click(2);
    expect(onRun).toHaveBeenCalledExactlyOnceWith({token:"1-1",deltas:[0,-10,-17],playhead:false});
    click(2,{shiftKey:true});
    expect(onRun).toHaveBeenLastCalledWith({token:"1-1",deltas:[0,0,3],playhead:false});
    click(0,{altKey:true});
    expect(onRun).toHaveBeenLastCalledWith({token:"1-1",deltas:[-10,-20,-30],playhead:false});
    click(1,{shiftKey:true});
    expect(onRun).toHaveBeenLastCalledWith({token:"1-1",deltas:[20,10,0],playhead:false});
    click(0);
    expect(onRun).toHaveBeenLastCalledWith({token:"1-1",deltas:[6,-4,-14],playhead:true});
    act(()=>{document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}));});
    expect(onClose).toHaveBeenCalledOnce();
  } finally { act(()=>root.unmount()); }
});
