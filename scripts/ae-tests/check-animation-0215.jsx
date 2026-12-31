(function(){
 var folder=new Folder(new File($.fileName).parent.parent.parent.fullName+"/work");
 if(!folder.exists && !folder.create())return;
 var report=new File(folder.fullName+"/ae24-0215-result.txt"),comp=null,failures=0,verified=false;
 report.encoding="UTF-8";report.open("w");report.close();
 function log(s){report.open("a");report.writeln(s);report.close();}
 function assert(ok,name){log((ok?"PASS ":"FAIL ")+name);if(!ok)failures++;}
 function near(a,b){return Math.abs(a-b)<.001;}
 try{
   log("start "+app.version+" "+app.isoLanguage);
   if(parseInt(app.version,10)!==24 || (app.project && (app.project.dirty || app.project.file || app.project.numItems)))throw Error("Independent empty AE24 project required");
   verified=true;
   app.beginSuppressDialogs();
   $.evalFile(new File(Folder.userData.fsName+"/Adobe/CEP/extensions/com.kuroii.nyaworks.panel/host/index.jsx"));
   var h=$.global.NYAWORKS;
   log("host "+h.version);
   comp=app.project.items.addComp("NYAWORKS 0.2.15 independent checks",640,360,1,4,25);comp.openInViewer();
   var a=comp.layers.addNull(),b=comp.layers.addNull(),text=comp.layers.addText("Score 0");a.name="A 2D";b.name="B 3D";b.threeDLayer=true;
   function clear(){
     for(var n=1;n<=comp.numLayers;n++){
       var l=comp.layer(n),ps=l.selectedProperties;
       for(var m=ps.length-1;m>=0;m--)try{ps[m].selected=false;}catch(ignore){}
       l.selected=false;
     }
   }
   function select(l,p){clear();l.selected=true;var ps=l.selectedProperties;for(var z=ps.length-1;z>=0;z--)ps[z].selected=false;p.selected=true;}
   function call(key,r){var raw=r?h.runLayerTool(key,JSON.stringify(r)):h.runLayerTool(key);var out=JSON.parse(raw);log(key+" "+(r?r.op:"read")+" "+raw.slice(0,800));return out;}
   function scan(key){return call(key,{op:"scan"});}
   function apply(key,r,extra){extra.token=r.token;return call(key,extra);}
   var p=a.property("ADBE Transform Group").property("ADBE Opacity"),q=b.property("ADBE Transform Group").property("ADBE Position");
   p.expression="value + 2; // "+new Array(901).join("x");select(a,p);
   var r=scan("expressionLibrary");assert(r.ok && r.rows[0].code.length>900,"full expression source");
   r=apply("expressionLibrary",r,{op:"apply",picks:[0],code:"value*0.5"});assert(!r.ok && r.reason==="protected","overwrite protection");
   var ids=["cycle","pingpong","offset","wiggle","random","sine","breath","spin","delay","step","fade","counter"],id,prop,l,expected,fx;
   for(var i=0;i<ids.length;i++){
     id=ids[i];l=a;
     if(id==="counter") l=text;
     else if(id==="breath"||id==="random"||id==="sine"||id==="delay") l=b;
     if(id==="counter")prop=text.property("ADBE Text Properties").property("ADBE Text Document");
     else {
       var target="ADBE Opacity";
       if(id==="breath")target="ADBE Scale";
       else if(id==="spin")target="ADBE Rotate Z";
       else if(l===b)target="ADBE Position";
       prop=l.property("ADBE Transform Group").property(target);
       assert(prop.matchName===target,"target "+target);
     }
     prop.expression="";
     while(prop.numKeys)prop.removeKey(prop.numKeys);
     if(id==="cycle"||id==="pingpong"||id==="offset"){prop.setValueAtTime(0,0);prop.setValueAtTime(1,50);}
     select(l,prop);r=scan("expressionLibrary");
     var wanted=prop.matchName,pick=-1;
     for(var ri=0;ri<r.rows.length;ri++)if(r.rows[ri].matchName===wanted)pick=ri;
     log("template target "+id+" "+wanted+" selected="+r.rows.length+" pick="+pick);
     r=apply("expressionLibrary",r,{op:"apply",picks:[pick],template:id,language:"zh-CN"});
     assert(r.ok && prop.expressionEnabled && !prop.expressionError,"builtin "+id);
     if(!r.ok)log("ERROR "+prop.expressionError+" code "+prop.expression);
     if(id==="spin" && r.ok){
       var spinGroup=l.property("ADBE Effect Parade"),initial=prop.valueAtTime(.5,false);
       for(var si=spinGroup.numProperties;si>0;si--){
         var ctrl=spinGroup.property(si);log("spin fx "+ctrl.name+" "+ctrl.property(1).value);
         if(ctrl.matchName==="ADBE Slider Control"){ctrl.property(1).setValue(237);break;}
       }
       log("spin values "+initial+" "+prop.valueAtTime(.5,false));
       assert(!near(initial,prop.valueAtTime(.5,false)),"spin control changes value");
     }
     if(id==="delay" && r.ok){
       var effects=l.property("ADBE Effect Parade");
       fx=effects.property(effects.numProperties-1);fx.property(1).setValue(a.index);
       a.threeDLayer=true;
       var posA=a.property("ADBE Transform Group").property("ADBE Position");
       posA.expression="[100+time*10,200,300]";
       var followed=prop.valueAtTime(.4,false);log("delay assigned error "+prop.expressionError);
       assert(!prop.expressionError,"delay reference evaluates");
       fx.property(1).setValue(l.index);posA.expression="";a.threeDLayer=false;
     }
   }
   // Genuine syntax errors are inserted under suppressed dialogs.
   select(a,p);p.expression="value；";
   r=scan("repairExpressions");assert(r.ok && r.rows.length===1 && r.rows[0].candidate==="value;","repair candidate");
   if(r.ok && r.rows.length){r=apply("repairExpressions",r,{op:"repair",picks:[0]});assert(r.ok && r.rows[0].status==="repaired" && p.expression==="value;","repair applied");}
   p.expression="value； + missingVariable";r=scan("repairExpressions");var before=p.expression;
   assert(r.ok && r.rows.length===1,"scan invalid arithmetic");if(r.ok && r.rows.length){r=apply("repairExpressions",r,{op:"repair",picks:[0]});assert(r.ok && r.rows[0].status==="failed" && p.expression===before,"failed repair rollback");}
   p.expression="missingVariable";r=scan("locateExpressions");assert(r.ok && r.rows.length===1,"error locator");
   if(r.ok)assert(apply("locateExpressions",r,{op:"locate",picks:[0]}).ok && p.selected,"navigate property");
   // A localized control name can be corrected only with a verified unique effect.
   fx=a.property("ADBE Effect Parade").addProperty("ADBE Slider Control");fx.name="Unique test";fx.property(1).setValue(44);
   log("Control properties "+fx.numProperties+" "+fx.property(1).matchName);
   p.expression='effect("Unique test")("Slider")';select(a,p);r=scan("repairExpressions");
   if(r.ok && r.rows.length){r=apply("repairExpressions",r,{op:"repair",picks:[0]});assert(r.ok && r.rows[0].status==="repaired" && near(p.valueAtTime(0,false),44),"localized control reference");}else log("INFO localized reference already valid in this AE");
   p.expression="";while(p.numKeys)p.removeKey(p.numKeys);p.setValueAtTime(0,10);p.setValueAtTime(3,80);p.expression="value + time*2";
   q.expression="value + [time*2,time*3,time*4]";select(a,p);b.selected=true;q.selected=true;
   var pv=p.valueAtTime(.4,false),qv=q.valueAtTime(.4,false),oldP=p.expression,oldQ=q.expression;
   r=scan("bakeExpressions");r=apply("bakeExpressions",r,{op:"bake",picks:[0,1],start:0,end:10,step:1});
   assert(r.ok && r.recoverable===2 && !p.expressionEnabled && !q.expressionEnabled,"bake scalar and 3D");
   assert(near(p.valueAtTime(.4,false),pv) && near(q.valueAtTime(.4,false)[2],qv[2]) && p.expression===oldP && q.expression===oldQ,"bake sampled values and preserved code");
   if(r.ok){r=apply("bakeExpressions",r,{op:"restore"});assert(r.ok && p.numKeys===2 && q.numKeys===0 && p.expressionEnabled && q.expressionEnabled,"restore source and keys");}
   // Text and shape are sampled through their native property types.
   prop=text.property("ADBE Text Properties").property("ADBE Text Document");prop.expression='"Frame "+Math.floor(time*25)';select(text,prop);
   r=scan("bakeExpressions");r=apply("bakeExpressions",r,{op:"bake",picks:[0],start:0,end:5,step:2});assert(r.ok && prop.numKeys===4,"bake source text");if(r.ok)assert(apply("bakeExpressions",r,{op:"restore"}).ok,"restore source text");
   function checkNative(layer,field,code,label){
     field.expression=code;select(layer,field);
     var result=scan("bakeExpressions"),idx=-1;
     for(var n=0;n<result.rows.length;n++)if(result.rows[n].matchName===field.matchName)idx=n;
     result=apply("bakeExpressions",result,{op:"bake",picks:[idx],start:0,end:5,step:2});
     assert(result.ok && !field.expressionEnabled && field.numKeys===4,"bake "+label);
     if(result.ok)assert(apply("bakeExpressions",result,{op:"restore"}).ok && field.expressionEnabled && field.numKeys===0,"restore "+label);
   }
   var testLayer=comp.layers.addShape();
   var shapeGroup=testLayer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Shape - Group");
   var path=shapeGroup.property("ADBE Vector Shape"),shape=new Shape();shape.vertices=[[0,0],[100,0],[0,100]];shape.closed=true;path.setValue(shape);
   checkNative(testLayer,path,"value","shape path");
   var testFx=testLayer.property("ADBE Effect Parade");
   checkNative(testLayer,testFx.addProperty("ADBE Color Control").property(1),"[time/4,0.25,0.5,1]","effect color");
   checkNative(testLayer,testFx.addProperty("ADBE Slider Control").property(1),"time*10","effect slider");
   q.expression="";select(a,p);b.selected=true;q.selected=true;var eyes=[a.enabled,b.enabled,a.solo,b.solo];
   r=call("isolatePaths");assert(r.ok && !a.selected && b.selected && q.selected,"path focus");r=call("isolatePaths");assert(r.ok && a.selected && b.selected && p.selected && q.selected,"path restore");assert(eyes.join(",")===[a.enabled,b.enabled,a.solo,b.solo].join(","),"render state unchanged");
   p.expression="value";select(a,p);r=scan("expressionLibrary");p.expression="value+1";assert(apply("expressionLibrary",r,{op:"apply",picks:[0],code:"value+2",overwrite:true}).reason==="stale","stale protection");
   log("FINISHED failures="+failures);
 }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
 finally{
   try{if(comp)comp.remove();if(verified && app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
   try{app.endSuppressDialogs(false);}catch(ignoreDialogs){}
   report.close();
 }
})();
