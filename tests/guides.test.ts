import {describe,expect,it} from "vitest";
import {defaults,draft,scaled,unique,validGuide,spiral,matteHeight,perspective} from "../src/guides/model";
const size={width:1921,height:1080};
describe("Composition guides",()=>{
  it("rounds each internal position independently and skips collisions",()=>{
    const lines=draft("divide",{...defaults,parts:4},size)!;
    expect(lines.map(l=>l.pos)).toEqual([480,961,1441]);
    expect(unique(lines.concat(lines),[lines[0]],size)).toEqual(lines.slice(1));
    expect(draft("divide",{...defaults,axis:0,parts:99},size)).toHaveLength(98);
    expect(draft("grid",{...defaults,cols:32,rows:32},size)).toHaveLength(62);
    expect(draft("divide",{...defaults,parts:3.2},size)).toBeNull();
    expect(draft("divide",{...defaults,parts:100},size)).toBeNull();
  });
  it("rescales by orientation and ignores out of bounds and repeated pixels",()=>{
    const target={width:1080,height:1920};
    const lines=scaled([{axis:1,pos:960},{axis:0,pos:540},{axis:0,pos:-1}],{width:1920,height:1080},target);
    expect(unique(lines,[],target)).toEqual([{axis:1,pos:540},{axis:0,pos:960}]);
    expect(draft("divide",{...defaults,parts:99},{width:4,height:4})).toHaveLength(3);
  });
  it("applies independent pixel and percentage margins",()=>{
    expect(draft("margin",{...defaults,px:true,split:true,left:10,top:20,right:30,bottom:40},size)?.map(l=>l.pos)).toEqual([10,1891,20,1040]);
    expect(draft("margin",{...defaults,pad:10},size)?.map(l=>l.pos)).toEqual([192,1729,108,972]);
    expect(draft("margin",{...defaults,pad:50},size)).toBeNull();
    expect(draft("thirds",defaults,size)).toHaveLength(4);
    expect(draft("gold",defaults,size)).toHaveLength(4);
  });
  it("matches the approved 6 by 4 grid on the reported 910 by 512 frame",()=>{
    const grid=draft("grid",defaults,{width:910,height:512})!;
    expect(grid.filter(l=>l.axis===1).map(l=>l.pos)).toEqual([152,303,455,607,758]);
    expect(grid.filter(l=>l.axis===0).map(l=>l.pos)).toEqual([128,256,384]);
    expect(unique(grid,grid,size)).toEqual([]);
  });
  it("keeps the perspective frames centered and rays on all four edges",()=>{
    expect(defaults.depth).toBe(6);
    for(const [w,h] of [[910,512],[1080,1920],[1080,1080]]){
      for(const n of [2,6,12]){
        const {frames,rays}=perspective(w,h,n)!;
        expect(frames).toHaveLength(n+1);
        expect(frames[n].width).toBeCloseTo(w/(1+n*.68));
        expect(frames[n].height+2*frames[n].y).toBeCloseTo(h);
        expect(frames[n].width+2*frames[n].x).toBeCloseTo(w);
        expect(rays).toHaveLength(24);
        expect(rays.every(([x,y])=>x===0||x===w||y===0||y===h)).toBe(true);
      }
    }
    for(const depth of [1,13,4.5,NaN,Infinity]){
      expect(perspective(910,512,depth)).toBeNull();
      expect(draft("plane",{...defaults,depth},size)).toBeNull();
    }
  });
  it("opens to 100 then closes symmetrically without crossing",()=>{
    for(const [value,open] of [[-1,0],[0,0],[12,12],[40,40],[75,75],[100,100],[101,99],[125,75],[150,50],[200,0],[352,0]]){
      expect(513-2*matteHeight(513,value)).toBeCloseTo(513*open/100);
    }
  });
  it("mirrors the spiral around the selected frame",()=>{
    const a=spiral(1080,1920,0),b=spiral(1080,1920,2);
    expect(a[30][0]+b[30][0]).toBeCloseTo(1080);
    expect(a[0][1]+b[0][1]).toBeCloseTo(1920);
  });
  it("rejects incomplete host replies",()=>{
    expect(validGuide({ok:true,kind:"guides",lines:[]})).toBe(false);
    expect(validGuide({ok:true,kind:"guideFrame",path:""},"guideFrame")).toBe(false);
  });
});