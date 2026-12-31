(function(){
  var p=app.project;
  if(parseInt(app.version,10)!==24 || !p || p.file || p.dirty || p.numItems)return;
  var dir=new File($.fileName).parent.parent.parent.fsName,log=new File(dir+"/work/ae24-0321.txt"),errors=0;
  log.encoding="UTF-8";log.open("w");log.close();
  function trace(s){log.open("a");log.writeln(s);log.close();}
  function check(test,s){trace((test?"PASS ":"FAIL ")+s);if(!test)errors++;}
  function call(r){return JSON.parse($.global.NYAWORKS.runComposition("compSize",JSON.stringify(r||{})));}
  try{
    app.beginSuppressDialogs();
    $.evalFile(new File(dir+"/dev-extension/host/index.jsx"));
    check($.global.NYAWORKS.version==="0.3.2.1",app.version+" 0.3.2.1");
    var src=p.items.addComp("Shot",1920,1080,1,6,25),sub=p.items.addComp("Label",300,300,1,6,25);
    sub.layers.addText("Title");src.layers.add(sub);src.openInViewer();
    var old=p.selection,i,k;
    for(i=0;i<old.length;i++)old[i].selected=false;
    src.selected=true;
    var sizes=[],shorts=[1080,1440,2160],w,h;
    for(i=0;i<shorts.length;i++){
      h=shorts[i];w=h*16/9;
      sizes.push({label:"Wide",width:w,height:h},{label:"Portrait",width:h,height:w},{label:"Square",width:h,height:h});
    }
    sizes.push({label:"Custom",width:1234,height:2222});
    var result=call({op:"resize",token:call().token,mode:"fit",anchor:4,original:false,sizes:sizes});
    trace(JSON.stringify(result));
    check(result.ok && result.count===10 && p.selection.length===10,"10 outputs");
    var roots=p.selection,seen={};
    for(i=0;i<sizes.length;i++){
      var s=sizes[i],found=false;
      for(k=0;k<roots.length;k++){
        var c=roots[k];
        if(c.width===s.width && c.height===s.height){
          var nested=c.layer(1).source;
          found=c!==src && nested!==sub && !seen[nested.id] && nested.width===300 && nested.height===300;
          seen[nested.id]=true;break;
        }
      }
      check(found,s.width+"x"+s.height+" independent");
    }
    check(src.width===1920 && src.height===1080 && src.numLayers===1 && src.layer(1).source===sub,"original intact");
    trace("FINISHED failures="+errors);
  }catch(e){trace("FATAL "+String(e)+" line "+e.line);}
  finally{p.close(CloseOptions.DO_NOT_SAVE_CHANGES);app.endSuppressDialogs(false);}
})();
