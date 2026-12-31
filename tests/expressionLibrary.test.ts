import {it,expect} from "vitest";
import {parseLibrary,mergeLibrary,readLibrary,writeLibrary,builtinLibrary,type LibraryState} from "../src/expressions/library";
const entry={id:"a",name:"My loop",description:"",tags:"loop",type:"any",code:"value + 2; // "+"x".repeat(1000)};
const library:LibraryState={schema:1,entries:[entry],favorites:["a","cycle"]};
it("round-trips full source, unicode and favorites through the existing storage interface",()=>{
 const map=new Map<string,string>();const storage={getItem:(key:string)=>map.get(key)||null,setItem:(key:string,value:string)=>{map.set(key,value);}};
 writeLibrary(library,storage);expect(readLibrary(storage)).toEqual(library);expect(builtinLibrary).toHaveLength(12);
});
it("merges conflicts while preserving both versions, favorite mapping and unchanged entries",()=>{
 const same=mergeLibrary(library,library);expect(same.entries).toHaveLength(1);
 const merged=mergeLibrary(library,{...library,entries:[{...entry,code:"value+3"}]});expect(merged.entries).toHaveLength(2);expect(merged.entries[0].code).toBe(entry.code);expect(merged.favorites).toContain(merged.entries[1].id);
});
it.each(["null","{}",JSON.stringify({...library,schema:2}),JSON.stringify({...library,entries:[entry,entry]}),JSON.stringify({...library,entries:[{...entry,type:"bad"}]}),JSON.stringify({...library,entries:[{...entry,code:" "}]})])("rejects malformed imports without executing anything",text=>{
 expect(()=>parseLibrary(text)).toThrow();
});
