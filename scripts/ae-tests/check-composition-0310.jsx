// Only run in an independent AE 2024 -m -noui process.
(function(){
  var folder=new Folder(new File($.fileName).parent.parent.parent.fsName+"/work");
  if(!folder.exists && !folder.create())return;
  var report=new File(folder.fsName+"/ae24-0310-result.txt");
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
    assert(/^0\.3\.10(\.|$)/.test(h.version),"host "+h.version);
    function run(key,req){
      var r=JSON.parse(h.runComposition(key,JSON.stringify(req||{})));
      log(key+" "+JSON.stringify(r).slice(0,450));return r;
    }
    var src=pr.items.addComp("Source",1280,720,1,6,30);
    var target=pr.items.addComp("Target",640,360,1,10,25);
    var skip=pr.items.addComp("Target",720,480,1,8,25);
    var child=pr.items.addComp("Unselected",640,360,1,10,25);
    var layer=target.layers.add(child);
    layer.startTime=1;layer.locked=true;
    target.layers.add(src);
    target.workAreaStart=7;target.workAreaDuration=3;target.time=8;
    src.bgColor=[.2,.3,.4];target.bgColor=[0,0,0];skip.bgColor=[0,0,0];
    target.motionBlur=false;src.motionBlur=true;child.motionBlur=false;
    src.displayStartFrame=1001;target.displayStartFrame=125;
    var selected=pr.selection,i;
    for(i=0;i<selected.length;i++)selected[i].selected=false;
    src.selected=target.selected=skip.selected=true;
    var key="compOptions";
    function apply(r,targets,fields){return run(key,{op:"match",token:r.token,source:src.id,targets:targets,fields:fields});}
    var r=run(key);
    assert(r.rows.length===3,"three comps");
    assert(apply(r,[src.id],["rate"]).reason==="invalid","source excluded");
    assert(apply(r,[target.id],["layers"]).reason==="invalid","unknown field");
    skip.selected=false;
    assert(apply(r,[target.id],["rate"]).reason==="stale","selection");
    skip.selected=true;
    assert(near(target.workAreaStart,7) && near(target.workAreaDuration,3) && near(target.time,8),"initial range");
    var sourceGreen=src.bgColor[1];
    assert(near(sourceGreen,77/255),"source color");
    r=apply(run(key),[target.id],["rate","bgColor"]);
    assert(r.count===1 && near(target.frameRate,30) && near(target.bgColor[1],sourceGreen),"rate and color");
    assert(target.width===640 && target.height===360 && near(target.duration,10) && near(target.displayStartTime,5),"other fields");
    assert(near(target.workAreaStart,7) && near(target.workAreaDuration,3) && near(target.time,8),"work area and time");
    assert(skip.width===720 && skip.bgColor[0]===0 && near(skip.frameRate,25),"unchecked");
    assert(apply(r.next,[target.id],["rate","bgColor"]).reason==="same","no changes");
    r=apply(r.next,[target.id,skip.id],["sizeTab","duration","motionBlur","displayStartFrame"]);
    assert(r.count===2 && target.width===1280 && skip.height===720 && near(target.duration,6) && near(skip.duration,6),"batch");
    assert(target.motionBlur && skip.motionBlur && !child.motionBlur && src.motionBlur,"nested switches");
    assert(target.displayStartFrame===1001 && skip.displayStartFrame===1001,"start frames");
    assert(near(target.time,6-1/30) && near(target.workAreaStart,6-1/30) && near(target.workAreaDuration,1/30),"clamp to final frame");
    assert(layer.locked && near(layer.startTime,1) && layer.source===child && child.width===640,"layer layout");
    assert(src.displayStartFrame===1001 && src.width===1280 && near(src.duration,6) && near(src.frameRate,30),"source");
    skip.duration=501/25;src.frameRate=24000/1001;
    r=apply(run(key),[skip.id],["rate"]);
    assert(r.count===1 && near(skip.frameDuration,src.frameDuration) && near(skip.duration,Math.round(20.04/src.frameDuration)*src.frameDuration),"fractional rate");
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
