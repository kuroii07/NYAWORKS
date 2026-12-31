// Run only with a separate AE 2024 -m -noui instance and an empty project.
(function(){
  var report=new File(new File($.fileName).parent.parent.parent.fsName+"/work/ae24-02161-result.txt");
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
    comp=app.project.items.addComp("Cleanup",640,360,1,5,25);comp.openInViewer();
    var b=comp.layers.addNull(),a=comp.layers.addNull();a.name="A";b.name="B";b.threeDLayer=true;
    var t=a.property("ADBE Transform Group"),p=t.property("ADBE Opacity"),q=t.property("ADBE Rotate Z");
    var fx=a.property("ADBE Effect Parade"),m=a.property("ADBE Mask Parade"),mark=a.property("ADBE Marker");
    function call(key,options){
      var raw=h.runLayerTool(key,JSON.stringify(options));log(key+" "+options.op+" "+raw.slice(0,1400));return JSON.parse(raw);
    }
    function scan(key,mask,only,fields){return call(key,{op:"scan",mask:mask,fields:fields===undefined?31:fields,selectedOnly:!!only});}
    function apply(r){return call(r.key,{op:"apply",token:r.token,confirm:true,total:r.total});}
    function select(){
      b.selected=false;a.selected=true;
      var props=a.selectedProperties;
      for(var j=props.length-1;j>=0;j--)props[j].selected=false;
    }
    fx.addProperty("ADBE Slider Control").name="Lift";fx.addProperty("ADBE Angle Control").name="Turn";
    m.addProperty("ADBE Mask Atom").name="Oval";m.addProperty("ADBE Mask Atom").name="Keep";
    m.property(2).locked=true;
    mark.setValueAtTime(1,new MarkerValue("In"));mark.setValueAtTime(2,new MarkerValue("Out"));
    comp.markerProperty.setValueAtTime(0,new MarkerValue("Comp"));
    p.setValueAtTime(0,20);p.setValueAtTime(1,50);p.setValueAtTime(2,80);p.expression="value+3";
    q.setValue(45);comp.time=1;
    select();
    var r=scan("batchCleanup",0);
    assert(r.total===0 && !apply(r).ok,"empty default");
    r=scan("removeEffects",1);
    assert(r.total===2 && fx.numProperties===2,"preview read only");
    fx.property(1).name="Renamed";
    assert(apply(r).reason==="stale" && fx.numProperties===2,"stale effect name");
    r=scan("removeEffects",1);
    assert(apply(r).count===2 && fx.numProperties===0,"effects removed");
    assert(!apply(r).ok,"no replay");
    r=scan("removeMasks",4);
    assert(r.total===1 && r.rows[0].items[0].label==="Oval","mask names");
    assert(apply(r).count===1 && m.numProperties===1 && m.property(1).locked,"locked mask protected");
    r=scan("removeMarkers",8);
    assert(apply(r).count===2 && !mark.numKeys && comp.markerProperty.numKeys===1,"layer markers only");
    select();p.selected=true;p.setSelectedAtKey(1,false);p.setSelectedAtKey(3,false);p.setSelectedAtKey(2,true);
    assert(!p.keySelected(1) && p.keySelected(2) && !p.keySelected(3),'fixture has only middle key selected');
    r=scan("removeKeys",2,true);
    assert(r.total===1 && apply(r).count===1 && p.numKeys===2 && p.keyTime(2)===2,"one selected key");
    select();p.selected=true;
    r=scan("removeKeys",2);
    assert(r.total===2 && apply(r).count===2 && !p.numKeys,"whole property");
    assert(Math.abs(p.valueAtTime(1,true)-50)<.01 && p.expressionEnabled,"pre-expression sample and code retained");
    r=scan("resetTransforms",16,false,24);
    assert(r.total===1 && apply(r).count===1 && q.value===0 && p.expressionEnabled,"reset only static fields");
    fx.addProperty("ADBE Slider Control").property(1).setValueAtTime(1,8);
    q.setValueAtTime(0,12);q.setValueAtTime(2,28);
    mark.setValueAtTime(1,new MarkerValue("Batch"));
    b.property("ADBE Transform Group").property("ADBE Opacity").expression="value-10";
    select();b.selected=true;
    r=scan("batchCleanup",43);
    assert(r.total===6,"batch nested key counted once, two expressions");
    comp.time=2;
    assert(apply(r).reason==="stale" && q.numKeys===2,"stale time");
    r=scan("batchCleanup",43);
    assert(apply(r).count===6 && !p.expression && !q.numKeys && q.value===28 && !fx.numProperties && !mark.numKeys,"batch application");
    assert(b.property("ADBE Transform Group").property("ADBE Opacity").expression==="","3D expression");
    assert(comp.numLayers===2 && comp.markerProperty.numKeys===1 && m.numProperties===1,"layers and comp markers intact");
    select();
    q.setValueAtTime(0,10);q.setValueAtTime(2,30);
    r=scan("batchCleanup",2);
    b.selected=true;
    assert(apply(r).reason==="stale" && q.numKeys===2,"selection changed after preview");
    select();
    r=scan("batchCleanup",2);
    q.setValueAtKey(1,20);
    assert(apply(r).reason==="stale" && q.numKeys===2,"same count, key value changed");
    select();
    r=scan("batchCleanup",2);
    a.locked=true;
    assert(!apply(r).ok && q.numKeys===2,"lock after preview blocks writing");
    a.locked=false;
    select();
    var control=fx.addProperty("ADBE Slider Control").property(1);
    control.setValueAtTime(0,8);control.setValueAtTime(2,10);control.expression="value+1";
    r=scan("batchCleanup",34);
    assert(r.total===5 && apply(r).count===5 && !control.expression && !control.numKeys && control.value===10 && fx.numProperties===1,"effect retained while cleaning nested keys and code");
    select();r=scan("batchCleanup",63);
    assert(r.total===3 && apply(r).count===r.total && !fx.numProperties && m.numProperties===1 && !q.value,"all categories with locked mask");
    assert(scan("resetTransforms",16).total===0,"2D defaults omit hidden Z and produce no changes");
    function quick(key){return call(key,{op:"quick"});}
    select();
    comp.time=1;
    p.setValueAtTime(0,10);p.setValueAtTime(2,80);p.expression="value+2";
    q.setValueAtTime(0,10);q.setValueAtTime(2,50);
    var v=b.property("ADBE Transform Group").property("ADBE Position");
    v.setValueAtTime(0,[10,20,30]);v.setValueAtTime(2,[50,60,70]);
    mark.setValueAtTime(1,new MarkerValue("Stay"));
    var extra=comp.layers.addNull(),outside=extra.property("ADBE Transform Group").property("ADBE Rotate Z");
    outside.setValueAtTime(1,12);
    extra.selected=false;
    select();
    b.selected=true;
    var ps=b.selectedProperties;
    for(var l=ps.length-1;l>=0;l--)ps[l].selected=false;
    assert(a.selectedProperties.length===0 && b.selectedProperties.length===0 && comp.selectedLayers.length===2,"only layers selected, no properties");
    r=call("removeKeys",{op:"scan",mask:2,fields:31,propertiesOnly:false,selectedOnly:false});
    assert(r.total===6 && q.numKeys===2,"optional layer-scope preview");
    assert(!quick("batchCleanup").ok && p.numKeys===2,"batch cannot execute instantly");
    var before3D=v.valueAtTime(comp.time,true),changed=quick("removeKeys");
    assert(changed.count===6 && !p.numKeys && !q.numKeys && !v.numKeys,"one call removes all keys on both layers");
    assert(Math.abs(p.valueAtTime(1,true)-45)<.01 && p.expressionEnabled && Math.abs(q.value-30)<.01,"current value and expression retained");
    log("3D before="+JSON.stringify(before3D)+" after="+JSON.stringify(v.value));
    assert(Math.abs(v.value[0]-before3D[0])<.01 && Math.abs(v.value[1]-before3D[1])<.01 && Math.abs(v.value[2]-before3D[2])<.01 && outside.numKeys===1,"3D sample and unselected layer");
    assert(mark.numKeys===1 && comp.markerProperty.numKeys===1,"key cleanup preserves markers");
    assert(quick("removeKeys").count===0,"repeat click is empty");
    select();
    fx.addProperty("ADBE Fill");fx.addProperty("ADBE Slider Control");
    m.addProperty("ADBE Mask Atom").name="Remove me";
    select();
    assert(quick("removeEffects").count===2 && !fx.numProperties,"instant effects");
    assert(quick("removeMasks").count===1 && m.numProperties===1 && m.property(1).locked,"instant masks, keep locked");
    assert(quick("removeMarkers").count===1 && !mark.numKeys && comp.markerProperty.numKeys===1,"instant layer markers");
    assert(quick("resetTransforms").count===1 && !q.value && p.expressionEnabled,"instant static reset");
    a.selected=false;b.selected=false;
    assert(!quick("removeKeys").ok && outside.numKeys===1,"never expand empty selection");

    var slider=fx.addProperty("ADBE Slider Control").property(1);
    slider.expression="value+10";slider.expressionEnabled=false;
    q.setValueAtTime(0,5);q.setValueAtTime(2,15);q.expression="value*2";
    v.expression="value+[1,2,3]";outside.expression="value+8";
    select();b.selected=true;
    assert(!a.selectedProperties.length && !b.selectedProperties.length,"expression removal with layers alone");
    r=JSON.parse(h.runLayerTool("removeExpressions"));
    assert(r.ok && r.rows.length===4 && !!slider.expression,"optional expression preview includes disabled control code");
    changed=JSON.parse(h.runLayerTool("removeExpressions","quick"));
    log("expressions "+JSON.stringify(changed));
    assert(changed.count===4 && !slider.expression && !q.expression && !p.expression && !v.expression,"direct nested expression removal on two layers");
    assert(q.numKeys===2 && fx.numProperties===1 && !!outside.expression,"preserve keys, controls and unselected expressions");
    assert(JSON.parse(h.runLayerTool("removeExpressions","quick")).count===0,"repeat expression removal empty");
    select();p.expression="value+10";q.expression="value+1";
    r=JSON.parse(h.runLayerTool("removeExpressions"));
    assert(r.rows.length===2 && JSON.parse(h.runLayerTool("removeExpressions",r.token,"remove",[0])).count===1 && (!!p.expression!==!!q.expression),"optional individual removal");
    a.selected=false;b.selected=false;
    assert(!JSON.parse(h.runLayerTool("removeExpressions","quick")).ok && !!outside.expression,"expression removal never expands empty selection");

    log("FINISHED failures="+failures);
  }catch(e){log("FATAL "+e.toString()+" line "+e.line);}
  finally{
    if(verified){
      try{if(comp)comp.remove();if(app.project && !app.project.file)app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);}catch(clean){}
      try{app.endSuppressDialogs(false);}catch(ignore){}
    }
  }
})();
