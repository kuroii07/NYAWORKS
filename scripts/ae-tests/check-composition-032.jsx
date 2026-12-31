(function(){
  var p=app.project;
  if(parseInt(app.version,10)!==24 || !p || p.file || p.dirty || p.numItems)return;
  var dir=new File($.fileName).parent.parent.parent.fsName,log=new File(dir+"/work/ae24-032.txt"),errors=0;
  log.encoding="UTF-8";log.open("w");log.close();
  function trace(s){log.open("a");log.writeln(s);log.close();}
  function check(test,s){trace((test?"PASS ":"FAIL ")+s);if(!test)errors++;}
  function select(c){var a=p.selection;for(var i=0;i<a.length;i++)a[i].selected=false;c.selected=true;}
  function call(r){return JSON.parse($.global.NYAWORKS.runComposition("compSize",JSON.stringify(r||{})));}
  function resize(sizes,mode,anchor,original){
    var state=call();trace(JSON.stringify(state));
    var res=call({op:"resize",sizes:sizes,mode:mode,anchor:anchor,original:original,token:state.token});
    trace(JSON.stringify(res));return res;
  }
  try{
    app.beginSuppressDialogs();
    $.evalFile(new File(dir+"/public/host/index.jsx"));
    check($.global.NYAWORKS.version==="0.3.2",app.version+" 0.3.2");
    var source=p.items.addComp("Scene",1920,1080,1,6,25),child=p.items.addComp("Title",600,300,1,6,25);
    child.layers.addText("Title");
    var a=source.layers.add(child),b=source.layers.add(child),t=source.layers.addText("Label");
    t.parent=a;
    a.position.setValueAtTime(0,[100,100]);a.position.setValueAtTime(2,[600,400]);
    b.locked=true;source.workAreaDuration=2;
    var outer=p.items.addComp("Outer",1920,1080,1,6,25);outer.layers.add(source);
    source.openInViewer();select(source);
    var portrait={width:1080,height:1920,label:"Portrait"},square={width:1080,height:1080,label:"Square"};
    check(call().rows[0].refs===1 && source.pixelAspect===1,"reference count");
    var inspect=call(),frame=call({op:"sizeFrame",index:0,token:inspect.token});
    check(frame.ok && new File(frame.path).exists,"current frame");
    check(call({op:"clear"}).ok && !new File(frame.path).exists,"frame cleanup");
    var result=call({op:"resize",token:inspect.token,sizes:[portrait,square],mode:"fit",anchor:4,original:false});trace(JSON.stringify(result));
    check(result.ok && result.count===2,"create two");
    if(!result.ok)throw Error("failed");
    var v=p.selection[0],q=p.selection[1];if(v.height===1080){v=p.selection[1];q=p.selection[0];}
    var rig=v.layer(4);
    check(v.width===1080 && v.height===1920 && q.width===1080 && q.height===1080,"dimensions");
    check(v.numLayers===4 && rig.guideLayer && v.layer(1).parent===v.layer(3) && v.layer(3).parent===rig,"hierarchy");
    check(v.layer(2).locked && v.layer(2).parent===rig,"locked");
    check(v.layer(3).position.keyValue(2)[0]===600 && v.layer(3).position.numKeys===2,"keys");
    check(rig.scale.value[0]===56.25 && rig.position.value[1]===656.25,"fit centered");
    check(v.layer(2).source===v.layer(3).source && v.layer(3).source!==q.layer(3).source && v.layer(3).source!==child,"deep isolation");
    check(v.layer(3).source.width===600 && v.workAreaDuration===2 && v.duration===6 && v.frameRate===25,"timing + nested size");
    check(source.width===1920 && source.numLayers===3 && !a.parent && t.parent===a,"original untouched");
    select(source);resize([portrait],"fill",5,false);v=p.selection[0];rig=v.layer(4);
    check(Math.abs(rig.scale.value[0]-177.77778)<0.001 && Math.abs(rig.position.value[0]+2333.333)<0.01,"fill right");
    check(v.name==="Scene_Portrait_1080x1920_2","collision");
    select(source);var state=call();select(child);
    check(call({op:"resize",token:state.token,original:true,mode:"fit",anchor:4,sizes:[portrait]}).reason==="stale","stale");
    select(source);t.threeDLayer=true;check(call().rows[0].blocked==="size3d","3D block");t.threeDLayer=false;
    t.position.expression="[thisComp.width/2,100]";check(call().rows[0].blocked==="sizeExpression","expression block");t.position.expression="";
    result=resize([square],"canvas",4,true);
    trace("canvas "+source.width+"x"+source.height+" n "+source.numLayers);
    var pos=source.layer(4).property("ADBE Transform Group").property("ADBE Position").value;
    trace("pos x "+pos[0]);trace("pos y "+pos[1]);trace("scale x "+source.layer(4).scale.value[0]);
    check(result.ok && source.width===1080 && source.layer(4).position.value[0]===-420 && source.layer(4).scale.value[0]===100,"canvas only");
    select(child);source.selected=true;check(resize([portrait,square],"fit",4,false).count===4,"multi source");
    var saved=new File(dir+"/work/size032-"+new Date().getTime()+".aep");
    if(saved.exists)throw Error("collision");
    p.save(saved);p.close(CloseOptions.DO_NOT_SAVE_CHANGES);p=app.open(saved);
    for(var i=1;i<=p.numItems;i++)if(p.item(i).name==="Scene_Portrait_1080x1920")break;
    v=p.item(i);check(v.width===1080 && v.height===1920 && v.layer(3).parent===v.layer(4) && v.layer(3).position.numKeys===2,"save and reopen");
    trace("FINISHED failures="+errors);
  }catch(e){trace("FATAL "+String(e)+" line "+e.line);}
  finally{p.close(CloseOptions.DO_NOT_SAVE_CHANGES);app.endSuppressDialogs(false);}
})();
