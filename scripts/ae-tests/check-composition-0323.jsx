(function(){
  var p=app.project;
  if(parseInt(app.version,10)!==24 || !p || p.file || p.dirty || p.numItems)return;
  var dir=new File($.fileName).parent.parent.parent.fsName,log=new File(dir+"/work/ae24-0323.txt"),errors=0;
  log.encoding="UTF-8";log.open("w");log.close();
  function trace(s){log.open("a");log.writeln(s);log.close();}
  function check(test,s){trace((test?"PASS ":"FAIL ")+s);if(!test)errors++;}
  function call(r){return JSON.parse($.global.NYAWORKS.runComposition("compSize",JSON.stringify(r||{})));}
  function select(c){var a=p.selection;for(var i=0;i<a.length;i++)a[i].selected=false;c.selected=true;}
  function resize(info,original,sizes){
    var result=call({op:"resize",token:info.token,original:original,mode:"fit",anchor:4,sizes:sizes});
    trace(JSON.stringify(result));return result;
  }
  try{
    app.beginSuppressDialogs();
    $.evalFile(new File(dir+"/dev-extension/host/index.jsx"));
    check($.global.NYAWORKS.version==="0.3.2.3",app.version+" 0.3.2.3");
    var src=p.items.addComp("Shot",1920,1080,1,6,25),sub=p.items.addComp("Title",300,300,1,6,25);
    sub.layers.addText("Title");src.layers.add(sub);src.openInViewer();select(src);
    var v={label:"Portrait",width:1080,height:1920},q={label:"Square",width:1080,height:1080};
    var initial=call(),first=resize(initial,false,[v,q]),copies=p.selection;
    check(first.count===2 && copies.length===2 && first.next.rows[0].id===src.id,"copies selected, source retained");
    check(resize(initial,false,[v]).reason==="stale","old token rejected");
    var second=resize(first.next,false,[v]),copy=p.selection[0];
    check(second.count===1 && copy.name==="Shot_Portrait_1080x1920_2" && copy.numLayers===2,"second copy from original");
    check(copy.layer(1).source!==sub && copy.layer(1).source!==copies[0].layer(1).source,"isolated nested copies");
    check(src.width===1920 && src.numLayers===1,"original intact");
    var edit=resize(second.next,true,[q]);
    check(src.width===1080 && src.height===1080 && copy.height===1920 && edit.next.rows[0].width===1080,"edit displayed source after copying");
    check(resize(edit.next,true,[q]).reason==="same","same size blocked");
    var again=resize(edit.next,true,[v]);
    check(src.height===1920 && again.next.rows[0].height===1920,"second in-place resize");
    select(sub);
    check(resize(again.next,true,[q]).reason==="stale" && sub.width===300,"selection changed");
    select(src);
    var direct=resize(call(),true,[q]);
    check(resize(direct.next,true,[v]).ok && src.height===1920,"two direct edits");
    sub.selected=true;
    var many=resize(call(),false,[v,q]);
    check(many.count===4 && many.next.rows.length===2 && resize(many.next,false,[q]).count===2,"repeat batch");
    trace("FINISHED failures="+errors);
  }catch(e){trace("FATAL "+String(e)+" line "+e.line);}
  finally{p.close(CloseOptions.DO_NOT_SAVE_CHANGES);app.endSuppressDialogs(false);}
})();
