// Only run in an independent AE 2024 -m -noui process.
(function(){
  var folder=new Folder(new File($.fileName).parent.parent.parent.fsName+"/work");
  if(!folder.exists && !folder.create())return;
  var report=new File(folder.fsName+"/ae24-037-result.txt");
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
    assert(/^0\.3\.7(\.|$)/.test(h.version),"host "+h.version);
    function run(key,req){
      var r=JSON.parse(h.runComposition(key,JSON.stringify(req||{})));
      log(key+" "+JSON.stringify(r).slice(0,450));return r;
    }
    var c=pr.items.addComp("Shot",640,360,1,10,25),child=pr.items.addComp("Child",640,360,1,10,25);
    var parent=pr.items.addComp("Master",640,360,1,10,25);
    parent.layers.add(c);
    var a=c.layers.add(child),b=c.layers.addNull(10),m=c.markerProperty;
    c.openInViewer();c.displayStartTime=10;c.workAreaDuration=5;c.workAreaStart=2;c.workAreaDuration=3;c.time=3;
    a.inPoint=2;a.outPoint=8;b.selected=true;a.selected=true;
    var opacity=a.property("ADBE Transform Group").property("ADBE Opacity");
    opacity.setValueAtTime(0,10);opacity.setValueAtTime(2,77);opacity.setValueAtTime(3,40);
    m.setValueAtTime(1,new MarkerValue("outside"));m.setValueAtTime(3,new MarkerValue("inside"));
    function apply(review){return run(review.tool,{op:"trim",token:review.token});}
    assert(run("endToLayers").end===250,"latest of two out points");
    b.selected=false;b.locked=true;
    var r=run("endToLayers");
    assert(r.end===200 && r.parents===1 && r.affected.length===1 && c.duration===10,"end preview");
    a.outPoint=7;
    assert(apply(r).reason==="stale" && c.duration===10,"stale");
    a.outPoint=8;
    assert(apply(run("endToLayers")).count===1 && near(c.duration,8) && near(a.inPoint,2),"end exclusive");
    c.duration=10;c.workAreaStart=0;c.workAreaDuration=5;c.workAreaStart=2;c.workAreaDuration=3;
    var t=run("trimWorkArea");
    assert(t.start===50 && t.end===125 && t.removed===1,"work preview");
    assert(run("trimWorkArea",{op:"selection"}).selection===t.selection,"stable selection");
    assert(apply(t).count===1 && near(c.duration,3) && near(c.workAreaStart,0) && near(c.workAreaDuration,3),"duration and range");
    assert(near(a.startTime,-2) && near(a.inPoint,0) && near(opacity.keyTime(2),0) && near(opacity.valueAtTime(0,false),77),"first frame and keys");
    assert(b.locked && near(b.startTime,-2) && near(c.time,1) && near(c.displayStartTime,10),"lock, playhead, display start");
    assert(m.numKeys===1 && near(m.keyTime(1),1) && m.keyValue(1).comment==="inside","markers");
    assert(near(child.duration,10) && near(parent.duration,10) && c.numLayers===2,"scope");
    assert(apply(run("trimWorkArea")).count===0,"no change");
    // Verify Ctrl+Z interactively after the CEP call returns. AE -noui cannot run the Edit menu here.
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
