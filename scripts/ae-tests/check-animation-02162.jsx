// Run only with a separate AE 2024 -m -noui instance and an empty project.
(function(){
  var report=new File(new File($.fileName).parent.parent.parent.fsName+"/work/ae24-02162-result.txt");
  var comp,failures=0,verified=false;
  report.encoding="UTF-8";report.open("w");report.close();
  function log(s){report.open("a");report.writeln(s);report.close();}
  function assert(ok,name){log((ok?"PASS ":"FAIL ")+name);if(!ok)failures++;}
  try{
    log("start "+app.version+" "+app.isoLanguage);
    if(parseInt(app.version,10)!==24 || !app.project || app.project.dirty || app.project.file || app.project.numItems)throw Error("Independent empty AE24 project required");
    verified=true;
    app.beginSuppressDialogs();
    $.evalFile(new File(Folder.userData.fsName+"/Adobe/CEP/extensions/com.kuroii.nyaworks.panel/host/index.jsx"));
    var h=$.global.NYAWORKS;
    log("host "+h.version);
    comp=app.project.items.addComp("Library targets",640,360,1,5,25);comp.openInViewer();
    var a=comp.layers.addText("23"),b=comp.layers.addNull();b.threeDLayer=true;
    var pos=a.property("ADBE Transform Group").property("ADBE Position"),op=b.property("ADBE Transform Group").property("ADBE Opacity");
    function call(o){var r=JSON.parse(h.runLayerTool("expressionLibrary",JSON.stringify(o)));log(o.op+" "+JSON.stringify(r).slice(0,350));return r;}
    function sync(r){return call({op:"sync",token:r.token});}
    function select(layer,p){
      for(var i=1;i<=comp.numLayers;i++){
        var l=comp.layer(i),ps=l.selectedProperties;
        for(var j=ps.length-1;j>=0;j--)try{ps[j].selected=false;}catch(ignoreProp){}
        l.selected=false;
      }
      if(layer)layer.selected=true;
      if(p)p.selected=true;
    }
    select(null);
    var r=call({op:"scan"});
    assert(r.ok && !r.rows.length,"empty selection");
    select(a,pos);r=sync(r);
    assert(r.rows.length===1 && r.rows[0].matchName==="ADBE Position" && !r.rows[0].keys,"position on text layer");
    assert(sync(r).unchanged,"unchanged poll");
    pos.setValueAtTime(0,[0,0]);pos.setValueAtTime(1,[100,50]);
    var s=sync(r);
    assert(s.token!==r.token && s.rows[0].keys===2,"key count change on same property");
    select(b,op);
    var stale=call({op:"apply",token:s.token,picks:[0],template:"cycle"});
    assert(stale.reason==="stale" && !pos.expression && !op.expression,"selection change before apply");
    select(a,pos);s=call({op:"scan"});
    r=call({op:"apply",token:s.token,picks:[0],template:"cycle"});
    assert(r.ok && pos.expressionEnabled && !pos.expressionError,"cycle applied");
    assert(Math.abs(pos.valueAtTime(1.5,false)[0]-50)<0.1,"cycle after last key");
    var ids=["breath","spin","fade","counter"],counts=[2,2,2,1];
    for(var k=0;k<ids.length;k++){
      select(a);b.selected=true;
      r=call({op:"scan"});var picks=[];
      for(var z=0;z<r.rows.length;z++)if(r.rows[z].autoFor===ids[k])picks.push(z);
      assert(r.layerOnly && picks.length===counts[k],"layer auto "+ids[k]);
      if(k===0)assert(call({op:"apply",token:r.token,picks:picks,template:"wiggle"}).reason==="protected","reject ambiguous auto write");
      s=call({op:"apply",token:r.token,picks:picks,template:ids[k]});
      assert(s.ok && s.notice==="applied","apply "+ids[k]);
      var match=["ADBE Scale","ADBE Rotate Z","ADBE Opacity","ADBE Text Document"][k];
      for(var n=0;n<counts[k];n++){
        var prop=(n?b:a).property(k===3?"ADBE Text Properties":"ADBE Transform Group").property(match);
        assert(prop.expressionEnabled && !prop.expressionError,"verified "+ids[k]+" "+n);
      }
    }
    select(a,pos);b.selected=true;r=call({op:"scan"});
    assert(r.rows.length===1 && !r.layerOnly && !r.rows[0].autoFor,"explicit property wins over second layer");
    assert(call({op:"apply",token:r.token,picks:[0],template:"wiggle"}).reason==="protected","overwrite protection");
    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(comp)comp.remove();if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
