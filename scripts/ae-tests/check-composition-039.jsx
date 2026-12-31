// Only run in an independent AE 2024 -m -noui process.
(function(){
  var folder=new Folder(new File($.fileName).parent.parent.parent.fsName+"/work");
  if(!folder.exists && !folder.create())return;
  var report=new File(folder.fsName+"/ae24-039-result.txt");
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
    assert(/^0\.3\.9(\.|$)/.test(h.version),"host "+h.version);
    function run(key,req){
      var r=JSON.parse(h.runComposition(key,JSON.stringify(req||{})));
      log(key+" "+JSON.stringify(r).slice(0,450));return r;
    }
    var parent=pr.items.addComp("Scene",640,360,1,12,25);
    var source=parent.layers.addNull(8);
    source.startTime=1;
    var child=parent.layers.precompose([source.index],"Shot",true);
    var outer=parent.layer(1),inner=child.layer(1);
    var other=pr.items.addComp("Other",640,360,1,8,24000/1001);
    var pos=inner.property("ADBE Transform Group").property("ADBE Position");
    pos.setValueAtTime(2,[10,20]);pos.setValueAtTime(5,[60,40]);
    child.markerProperty.setValueAtTime(4,new MarkerValue("Cue"));
    child.workAreaDuration=5;child.workAreaStart=2;
    child.time=3;parent.time=4;other.time=2;
    child.displayStartFrame=125;parent.displayStartFrame=38;other.displayStartFrame=0;
    outer.locked=true;
    var selected=pr.selection,i;
    for(i=0;i<selected.length;i++)selected[i].selected=false;
    child.selected=true;
    function timeline(c,l){return [c.time,c.frameDuration,c.duration,c.workAreaStart,c.workAreaDuration,l.startTime,l.inPoint,l.outPoint,l.locked];}
    function snapshot(){return JSON.stringify([timeline(parent,outer),parent.displayStartFrame,timeline(child,inner),
      pos.numKeys,pos.keyTime(1),pos.keyTime(2),pos.keyValue(1),pos.keyValue(2),child.markerProperty.keyTime(1),
      child.markerProperty.keyValue(1).comment,other.time,other.duration,other.frameDuration]);}
    var original=snapshot(),key="compOptions";
    function apply(r,n){return run(key,{op:"options",token:r.token,changes:{displayStartFrame:n}});}
    var review=run(key);
    assert(review.rows.length===1 && review.rows[0].options.displayStartFrame===125,"precomp at 125");
    var reset=apply(review,0);
    assert(reset.count===1 && child.displayStartFrame===0 && child.displayStartTime===0,"zero");
    assert(snapshot()===original,"layers keys marker times and work areas preserved");
    assert(outer.source===child && outer.locked && pr.selection.length===1 && child.selected,"parent reference lock and target");
    assert(apply(reset.next,0).reason==="same","no-op");
    other.selected=true;
    assert(apply(reset.next,50).reason==="stale","selection change");
    var batch=run(key);
    assert(batch.rows.length===2 && near(other.frameRate,23.976),"two rates");
    assert(apply(batch,2.5).reason==="invalid","fraction");
    assert(apply(batch,-270000).reason==="invalid" && child.displayStartFrame===0 && other.displayStartFrame===0,"mixed lower bound");
    var custom=apply(batch,1001);
    assert(custom.count===2 && other.displayStartFrame===1001 && child.displayStartFrame===1001,"frame 1001");
    assert(near(other.displayStartTime,1001*other.frameDuration) && near(child.displayStartTime,40.04),"frame durations");
    assert(snapshot()===original,"custom preserves timing");
    var negative=apply(custom.next,-12);
    assert(negative.count===2 && child.displayStartFrame===-12 && other.displayStartFrame===-12,"negative");
    assert(apply(negative.next,0).count===2 && other.displayStartFrame===0 && child.displayStartFrame===0,"batch reset");
    assert(snapshot()===original && child.selected && other.selected && !parent.selected,"final timing and selection");
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
