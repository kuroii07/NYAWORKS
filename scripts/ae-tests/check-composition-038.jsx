// Only run in an independent AE 2024 -m -noui process.
(function(){
  var folder=new Folder(new File($.fileName).parent.parent.parent.fsName+"/work");
  if(!folder.exists && !folder.create())return;
  var report=new File(folder.fsName+"/ae24-038-result.txt");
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
    assert(/^0\.3\.8(\.|$)/.test(h.version),"host "+h.version);
    function run(key,req){
      var r=JSON.parse(h.runComposition(key,JSON.stringify(req||{})));
      log(key+" "+JSON.stringify(r).slice(0,450));return r;
    }
    var c=pr.items.addComp("Shot",640,360,1,10,25),child=pr.items.addComp("Child",640,360,1,10,25);
    var d=pr.items.addComp("Other",640,360,1,8,30);
    var deep=pr.items.addComp("Deep",640,360,1,6,25);
    child.layers.add(deep);d.layers.add(child);
    var l=c.layers.add(child);
    l.motionBlur=false;l.locked=true;
    c.bgColor=[0,0,0];d.bgColor=[1,1,1];c.motionBlur=false;d.motionBlur=true;
    child.motionBlur=false;deep.motionBlur=true;child.frameBlending=false;deep.frameBlending=false;d.shutterAngle=120;c.shutterAngle=180;
    var selection=pr.selection,i;
    for(i=0;i<selection.length;i++)selection[i].selected=false;
    c.selected=d.selected=true;
    var key="compOptions",review=run(key);
    function apply(r,changes){return run(key,{op:"options",token:r.token,changes:changes});}
    assert(review.rows.length===2 && review.rows[0].options && review.rows[1].options,"two targets");
    assert(run(key,{op:"selection"}).selection===review.selection,"stable selection");
    assert(apply(review,{shutterAngle:721}).reason==="invalid","range");
    d.selected=false;
    assert(apply(review,{motionBlur:true}).reason==="stale" && !c.motionBlur,"stale selection");
    d.selected=true;
    function inspect(){log("child "+child.motionBlur+" lock "+l.locked+" blur "+l.motionBlur+" comp "+c.motionBlur+" blend "+l.frameBlendingType);}
    inspect();
    var result=apply(run("compSize"),{motionBlur:true});
    inspect();
    assert(result.count===1 && c.motionBlur && d.motionBlur,"only one change");
    assert(c.shutterAngle===180 && d.shutterAngle===120 && c.bgColor[0]===0 && d.bgColor[0]===1,"untouched fields");
    assert(!child.motionBlur && l.locked && !l.motionBlur,"child and layer unchanged");
    var patch={shutterPhase:-60,shutterAngle:240,bgColor:[25/255,37/255,54/255],frameBlending:true,preserveNestedFrameRate:true,preserveNestedResolution:true};
    var result2=apply(result.next,patch);
    inspect();
    assert(!child.motionBlur && deep.motionBlur && !child.frameBlending && !deep.frameBlending,"nested and shared");
    assert(result2.count===2 && result2.next.rows.length===2,"batch");
    assert(c.frameBlending && d.frameBlending && c.preserveNestedResolution && d.preserveNestedFrameRate,"switches");
    assert(c.shutterPhase===-60 && d.shutterAngle===240 && near(c.bgColor[1],37/255) && near(d.bgColor[2],54/255),"shutter and color");
    assert(apply(result2.next,patch).reason==="same","no change");
    assert(near(c.duration,10) && near(d.duration,8) && near(c.frameRate,25) && near(d.frameRate,30),"timing intact");
    child.selected=true;d.selected=false;
    var result3=apply(run(key),{motionBlur:false,frameBlending:true});
    assert(result3.count===2 && !c.motionBlur && !child.motionBlur && child.frameBlending && deep.motionBlur && !deep.frameBlending,"selected parent and child");
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
