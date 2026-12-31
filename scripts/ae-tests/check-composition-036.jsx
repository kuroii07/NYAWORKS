// Only run in an independent AE 2024 -m -noui process.
(function(){
  var folder=new Folder(new File($.fileName).parent.parent.parent.fsName+"/work");
  if(!folder.exists && !folder.create())return;
  var report=new File(folder.fsName+"/ae24-036-result.txt");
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
    assert(/^0\.3\.6(\.|$)/.test(h.version),"host "+h.version);
    function run(key,req){
      var r=JSON.parse(h.runComposition(key,JSON.stringify(req||{})));
      log(key+" "+JSON.stringify(r).slice(0,450));return r;
    }
    function selection(items){
      var a=pr.selection,i;
      for(i=0;i<a.length;i++)a[i].selected=false;
      for(i=0;i<items.length;i++)items[i].selected=true;
    }
    var main=pr.items.addComp("Main",640,360,1,10,25),child=pr.items.addComp("Child",640,360,1,6,25);
    var other=pr.items.addComp("Other",640,360,1,6,25);
    var a=main.layers.add(child),b=main.layers.add(child),locked=main.layers.add(child),unrelated=main.layers.add(other);
    a.name="Title";b.name="Other";unrelated.name="Title";locked.locked=true;
    selection([child,other]);
    var review=run("compUsage"),row=review.rows[0].id===child.id?review.rows[0]:review.rows[1];
    assert(review.rows.length===2 && row.options.length===3,"batch with repeated uses");
    var request={op:"visit",selection:review.selection,childId:child.id,parentId:main.id,layerId:a.id,index:a.index};
    selection([other]);assert(run("compUsage",request).reason==="stale","selection changed");
    selection([child,other]);assert(run("compUsage",request).ok && a.selected && pr.activeItem===main,"open and select");
    selection([]);main.openInViewer();a.selected=true;b.selected=false;unrelated.selected=false;
    assert(run("sameSourceLayers").count===2 && b.selected && !unrelated.selected && !locked.selected,"same source and locks");
    b.selected=false;
    var prop=a.property("ADBE Transform Group").property("ADBE Opacity");
    prop.setValueAtTime(2,20);prop.setValueAtTime(4,80);
    prop.selected=true;prop.setSelectedAtKey(1,true);prop.setSelectedAtKey(2,false);
    main.time=3;
    assert(run("workFromKeys").ok && near(main.workAreaStart,2) && near(main.workAreaDuration,.04),"one frame");
    prop.setSelectedAtKey(2,true);
    assert(run("workFromKeys").ok && near(main.workAreaDuration,2.04),"inclusive last frame");
    assert(run("workFromKeys",{op:"padding",before:5,after:10}).ok && near(main.workAreaStart,1.8) && near(main.workAreaDuration,2.64),"handles");
    assert(main.time===3 && main.duration===10 && prop.numKeys===2,"preserve edit");
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
