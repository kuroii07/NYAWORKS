(function(){
  var p=app.project;
  if(parseInt(app.version,10)!==24 || !p || p.file || p.dirty || p.numItems)return;
  var dir=new File($.fileName).parent.parent.parent.fsName,log=new File(dir+"/work/ae24-033.txt"),errors=0;
  log.encoding="UTF-8";log.open("w");log.close();
  function trace(s){log.open("a");log.writeln(s);log.close();}
  function check(test,s){trace((test?"PASS ":"FAIL ")+s);if(!test)errors++;}
  function call(k,r){return JSON.parse($.global.NYAWORKS.runComposition(k,JSON.stringify(r||{})));}
  function select(c){var a=p.selection;for(var i=0;i<a.length;i++)a[i].selected=false;c.selected=true;}
  function rate(r,n,sync){return call("compFps",{op:"fps",amount:n,token:r.token,sync:!!sync});}
  function near(a,b){return Math.abs(a-b)<.0001;}
  try{
    app.beginSuppressDialogs();
    $.evalFile(new File(dir+"/dev-extension/host/index.jsx"));
    check($.global.NYAWORKS.version==="0.3.3",app.version+" 0.3.3");
    var src=p.items.addComp("Shot",1920,1080,1,501/25,25),sub=p.items.addComp("Title",300,300,1,6,25);
    var other=p.items.addComp("Other",400,400,1,10,25),leaf=p.items.addComp("Leaf",300,300,1,3,24);
    sub.layers.add(leaf);other.layers.add(sub);src.layers.add(sub);src.layers.add(sub);src.openInViewer();select(src);
    var initial=call("compFps"),first=rate(initial,30);
    trace(JSON.stringify(first));trace("duration="+src.duration+" fps="+src.frameRate+" work="+src.workAreaDuration);
    check(first.ok && near(src.frameRate,30) && near(src.duration,20.04) && sub.frameRate===25,"30 fps keeps seconds, child unchanged");
    check(rate(initial,24).reason==="stale","stale request");
    var r=call("compFps"),tree=call("compFps",{op:"nested",token:r.token});
    check(tree.shared===1 && tree.rows.length===2,"nested and shared source counts");
    var a=rate(r,23.976,true);
    trace(JSON.stringify(a));trace("duration="+src.duration+" fps="+src.frameRate+" work="+src.workAreaDuration);
    check(a.count===3 && near(leaf.frameRate,23.976) && other.frameRate===25,"fractional fps sync");
    r=call("compDuration");
    var d=call("compDuration",{op:"apply",token:r.token,mode:"set",unit:"frames",amount:50});
    check(d.ok && d.next && near(src.duration/src.frameDuration,50) && near(sub.duration,6),"50 frames only on parent");
    r=call("compSize");
    var copy=call("compSize",{op:"resize",token:r.token,mode:"fit",anchor:4,original:false,sizes:[{label:"Square",width:1080,height:1080}]});
    check(copy.next && copy.next.rows[0].id===src.id && p.selection[0].width===1080,"keeps source after copy");
    var target=p.selection[0];
    r=copy.next;tree=call("compDuration",{op:"nested",token:r.token});
    d=call("compDuration",{op:"apply",token:r.token,mode:"add",unit:"frames",amount:12,sync:true});
    check(d.count===3 && near(src.duration/src.frameDuration,62) && near(target.duration/target.frameDuration,50),"nested increment once, copy untouched");
    select(other);
    check(rate(d.next,25).reason==="stale","changed selection blocked");
    trace("FINISHED failures="+errors);
  }catch(e){trace("FATAL "+String(e)+" line "+e.line);}
  finally{if(app.project===p && !p.file)p.close(CloseOptions.DO_NOT_SAVE_CHANGES);app.endSuppressDialogs(false);}
})();
