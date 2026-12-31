// Only run in an independent AE 2024 -m -noui process.
(function(){
  var report=new File(new File($.fileName).parent.parent.parent.fsName+"/work/ae24-030-result.txt");
  var failures=0,verified=false;
  report.encoding="UTF-8";report.open("w");report.close();
  function log(s){report.open("a");report.writeln(s);report.close();}
  function assert(ok,name){log((ok?"PASS ":"FAIL ")+name);if(!ok)failures++;}
  function near(a,b){return Math.abs(a-b)<.0001;}
  try{
    log("start "+app.version+" "+app.isoLanguage);
    var pr=app.project;
    if(parseInt(app.version,10)!==24 || !pr || pr.dirty || pr.file || pr.numItems)throw Error("Independent empty AE24 project required");
    verified=true;app.beginSuppressDialogs();
    $.evalFile(new File(Folder.userData.fsName+"/Adobe/CEP/extensions/com.kuroii.nyaworks.panel/host/index.jsx"));
    var h=$.global.NYAWORKS;
    assert(/^0\.3\.0(\.|$)/.test(h.version),"host "+h.version);
    function run(key,req){
      var r=JSON.parse(h.runComposition(key,JSON.stringify(req||{})));
      log(key+" "+JSON.stringify(r).slice(0,450));return r;
    }
    function selection(items){
      var a=pr.selection,i;
      for(i=0;i<a.length;i++)a[i].selected=false;
      for(i=0;i<items.length;i++)items[i].selected=true;
    }
    function apply(r,n,mode,unit){return run("compDuration",{op:"apply",token:r.token,amount:n,mode:mode,unit:unit});}
    function pack(action,modifier){
      var r=JSON.parse(h.runLayerAction(encodeURIComponent(JSON.stringify({action:action,modifier:modifier,languageId:"zh-CN"}))));
      log(action+" "+JSON.stringify(r));return r.ok;
    }
    assert(run("workFromLayers").reason==="noComp","empty project");
    var p=pr.items.addComp("Main 01",640,360,1,10,25), child=pr.items.addComp("Child",640,360,1,10,30);
    p.openInViewer();p.displayStartTime=10;
    var a=p.layers.add(child),b=p.layers.add(child);
    a.startTime=2;a.outPoint=5;b.startTime=4;b.outPoint=8;
    p.time=4.8;a.selected=true;b.selected=true;
    assert(run("workFromLayers").ok && near(p.workAreaStart,2) && near(p.workAreaDuration,6) && near(p.time,4.8),"range 2..8 with display offset");
    assert(run("resetWorkArea").ok && near(p.workAreaDuration,10) && near(a.inPoint,2),"reset preserves layers");
    b.selected=false;a.selected=true;
    assert(run("childComp").ok && pr.activeItem===child && near(child.time,2.8),"mapped child");
    assert(run("parentComp").ok && pr.activeItem===p && a.selected && !b.selected && near(p.time,4.8),"return to instance");
    child.openInViewer();
    var r=run("parentComp");
    assert(r.options && r.options.length===2,"parent alternatives");
    if(r.options){
      var o=r.options[0];o.op="choose";o.childId=child.id;
      assert(run("parentComp",o).ok && b.selected && !a.selected,"chosen instance");
    }
    p.openInViewer();
    assert(run("locateComp").ok && pr.selection.length===1 && pr.selection[0]===p,"project selection");
    a.selected=false;b.selected=false;selection([p]);
    assert(run("duplicateComp").name==="Main 02" && pr.numItems===4,"numbered duplicate");
    selection([p]);assert(run("duplicateComp").name==="Main 03","skip taken name");
    var shared=false;
    for(var k=1;k<=pr.numItems;k++)if(pr.item(k).name==="Main 02")shared=pr.item(k).layer(1).source===child;
    assert(!shared,"independent nested comp");
    selection([p,child]);r=run("compDuration");
    assert(r.rows && r.rows.length===2 && near(p.duration,10),"read only");
    selection([child]);assert(apply(r,5,"set","seconds").reason==="stale" && near(child.duration,10),"reject stale");
    selection([p,child]);r=run("compDuration");
    assert(apply(r,5,"set","seconds").count===2 && near(p.duration,5) && near(child.duration,5),"mixed fps set");
    r=run("compDuration");
    assert(apply(r,12,"add","frames").count===2 && near(p.duration,5.48) && near(child.duration,5.4),"mixed fps add");
    assert(near(p.workAreaDuration,p.duration) && near(child.workAreaDuration,child.duration),"full area follows extension");
    selection([p]);p.openInViewer();a.selected=false;b.selected=true;
    assert(run("workFromLayers").ok && near(p.workAreaStart,4),"late range from layers");
    p.workAreaDuration=1;
    assert(near(p.workAreaStart,4) && near(p.workAreaDuration,1),"initial late range");
    log("before "+JSON.stringify([p.duration,p.workAreaStart,p.workAreaDuration]));
    r=apply(run("compDuration"),2,"set","seconds");
    log("after "+JSON.stringify([p.duration,p.workAreaStart,p.workAreaDuration]));
    assert(r.ok && near(p.duration,2) && near(p.workAreaStart,1.96) && near(p.workAreaDuration,.04),"shrink past range");
    selection([]);
    var test=pr.items.addComp("Pack",640,360,1,10,25);test.openInViewer();
    var text=test.layers.addText("Test");text.inPoint=2;text.outPoint=7;text.selected=true;
    assert(pack("precompose-selected","none") && test.layer(1).source instanceof CompItem,"precompose");
    test.layer(1).selected=true;
    assert(pack("unprecompose-selected","none") && test.numLayers===1 && near(test.layer(1).inPoint,2),"unprecompose");
    var extra=test.layers.addText("Other");extra.selected=true;test.layer(2).selected=true;
    assert(pack("precompose-selected","ctrl") && test.numLayers===2 && test.layer(1).source!==test.layer(2).source && test.layer(2).source instanceof CompItem,"ctrl separate");
    var stage=pr.items.addComp("Modes",640,360,1,10,25);stage.openInViewer();
    text=stage.layers.addText("Title");text.inPoint=1;text.outPoint=3;text.selected=true;
    assert(pack("precompose-selected","shift") && near(stage.layer(1).source.duration,10),"shift full duration");
    stage.layer(1).selected=false;
    text=stage.layers.addText("Crop");text.inPoint=1;text.outPoint=3;text.selected=true;
    assert(pack("precompose-selected","alt") && stage.layer(1).source.width<640,"alt 2D crop");
    var nested=stage.layer(1);nested.selected=true;stage.layer(2).selected=false;
    nested.stretch=200;nested.startTime=1;stage.time=2;
    log("stretch "+JSON.stringify([nested.stretch,nested.startTime,stage.time,nested.source.frameDuration]));
    r=run("childComp");
    log("mapped "+pr.activeItem.time);
    assert(r.ok && Math.abs(pr.activeItem.time-.5)<=pr.activeItem.frameDuration/2+.00001,"stretch half frame");
    run("parentComp");stage.time=2.04;
    assert(run("childComp").ok && near(pr.activeItem.time,.52),"stretch exact frame");
    run("parentComp");
    stage.time=2;nested.timeRemapEnabled=true;
    nested.property("ADBE Time Remapping").setValueAtTime(2,1.2);
    assert(run("childComp").ok && near(pr.activeItem.time,1.2),"remap mapping");
    run("parentComp");nested.timeRemapEnabled=false;nested.stretch=-100;
    assert(run("childComp").notice==="timeSkipped","reverse skips unsupported time sync");
    assert(run("parentComp").ok && pr.activeItem===stage,"reverse keeps trail");
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
