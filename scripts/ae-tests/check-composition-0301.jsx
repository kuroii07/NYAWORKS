// Only run in an independent AE 2024 -m -noui process.
(function(){
  var report=new File(new File($.fileName).parent.parent.parent.fsName+"/work/ae24-0301-result.txt");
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
    assert(h.version==="0.3.0.1","host "+h.version);
    function run(key,req){
      var r=JSON.parse(h.runComposition(key,JSON.stringify(req||{})));
      log(key+" "+JSON.stringify(r).slice(0,450));return r;
    }
    function selection(items){
      var a=pr.selection,i;
      for(i=0;i<a.length;i++)a[i].selected=false;
      for(i=0;i<items.length;i++)items[i].selected=true;
    }
    function make(name){return pr.items.addComp(name,640,360,1,10,25);}
    function opacity(layer){return layer.property("ADBE Transform Group").property("ADBE Opacity");}
    function label(layer){return layer.property("ADBE Text Properties").property("ADBE Text Document");}
    function stage(name){log("stage "+name+" items="+pr.numItems);}
    var leaf=make("Leaf 01"),middle=make("Middle"),root=make("Root 01"),main=make("Main"),other=make("Other");
    var txt=leaf.layers.addText("Initial"),solid=leaf.layers.addSolid([1,0,0],"Media",64,64,1);
    var deep=middle.layers.add(leaf);deep.locked=true;
    var left=root.layers.add(middle),right=root.layers.add(middle),direct=root.layers.add(leaf);
    var code='comp("Leaf 01").layer(2).transform.opacity';
    opacity(left).expression=code;
    opacity(right).expression="comp('Leaf 01').layer(2).transform.opacity";opacity(right).expressionEnabled=false;
    opacity(direct).expression='thisComp.layer("Middle").transform.opacity';
    var old=main.layers.add(root),sibling=main.layers.add(root);
    other.layers.add(middle);
    old.startTime=1;old.inPoint=2;old.outPoint=7;old.name="Instance";
    main.openInViewer();selection([]);sibling.selected=false;old.selected=true;
    var count=pr.numItems,r=run("duplicateComp",{op:"targets"});
    assert(r.timeline && r.count===1 && pr.numItems===count,"read-only timeline target");
    r=run("duplicateComp");stage("timeline");
    assert(r.ok && r.count===1 && r.total===3 && !r.issues && pr.numItems===count+3,"timeline one independent tree");
    if(!r.ok)throw Error("timeline failed");
    var newLayer=main.selectedLayers[0],copy=newLayer.source,mid=copy.layer(2).source,nested=mid.layer(1).source;
    assert(main.numLayers===3 && main.selectedLayers.length===1 && newLayer.index===old.index-1 && old.source===root && sibling.source===root,"original instances unchanged");
    assert(near(newLayer.startTime,1) && near(newLayer.inPoint,2) && near(newLayer.outPoint,7),"timing");
    assert(copy!==root && mid!==middle && nested!==leaf,"all levels independent");
    assert(copy.layer(3).source===mid && copy.layer(1).source===nested,"repeated paths reuse copies");
    assert(mid.layer(1).locked && middle.layer(1).locked && other.layer(1).source===middle,"lock and external references");
    assert(nested.layer(1).source===solid.source,"footage reused");
    assert(copy.layer(2).name==="Middle" && !opacity(copy.layer(1)).expressionError,"layer lookup stable");
    log("expression "+opacity(copy.layer(3)).expression);
    assert(opacity(copy.layer(3)).expression.indexOf(nested.name)>=0 && opacity(left).expression===code,"literal comp expression relink");
    assert(!opacity(copy.layer(2)).expressionEnabled && opacity(copy.layer(2)).expression.indexOf(nested.name)>=0,"disabled expression relink");
    var doc=label(nested.layer(2)).value;doc.text="Independent";label(nested.layer(2)).setValue(doc);
    opacity(nested.layer(2)).setValue(32);
    assert(label(txt).value.text==="Initial" && label(nested.layer(2)).value.text==="Independent","edit deepest text");
    assert(near(opacity(copy.layer(3)).value,32) && near(opacity(left).value,100),"expression reads independent source");
    newLayer.selected=false;old.selected=true;sibling.selected=true;selection([]);
    r=run("duplicateComp");
    assert(r.ok && r.count===2 && r.total===6 && main.selectedLayers.length===2,"batch two timeline instances");
    assert(main.selectedLayers[0].source.layer(1).source!==main.selectedLayers[1].source.layer(1).source,"independent branches across variants");
    var sel=main.selectedLayers,j;for(j=sel.length-1;j>=0;j--)sel[j].selected=false;
    selection([root,other]);r=run("duplicateComp");
    assert(r.ok && r.count===2 && r.total===6 && pr.selection.length===2,"project selection batch");
    assert(root.layer(1).source===leaf && middle.layer(1).source===leaf && other.layer(1).source===middle,"original project tree intact");
    selection([]);root.openInViewer();sel=root.selectedLayers;for(j=sel.length-1;j>=0;j--)sel[j].selected=false;
    r=run("duplicateComp");
    assert(r.ok && r.count===1 && r.total===3,"active comp fallback");
    var dynamic=make("Dynamic");var d=dynamic.layers.add(leaf);
    opacity(d).expression='var x="Leaf 01"; comp(x).layer(2).transform.opacity';
    selection([dynamic]);r=run("duplicateComp");
    assert(r.ok && r.issues===1 && r.notice==="reviewLinks","dynamic warning");
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
