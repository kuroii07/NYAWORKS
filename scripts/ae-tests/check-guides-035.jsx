// Only run in a new, empty AE session.
(function(){
  var dir=new File($.fileName).parent.parent.parent,p=app.project;
  if(!p || p.file || p.numItems || p.dirty!==false)return;
  var root=new Folder(dir.fullName+"/work/guides-"+new Date().getTime());
  if(root.exists||!root.create())return;
  var f=new File(root.fullName+"/results.txt"),file=new File(root.fullName+"/guide.aep");
  function log(s){f.encoding="UTF-8";f.open("a");f.writeln(s);f.close();}
  function check(v,msg){if(!v)throw Error(msg);log("PASS "+msg);}
  function call(r){
    var raw=$.global.NYAWORKS.runComposition("compGuides",JSON.stringify(r||{})),res=JSON.parse(raw);
    if(!res.ok){log("failed "+raw);throw Error(raw);}
    return res;
  }
  function use(op,value){return call({op:op,token:call().token,value:value,label:op,control:"Completion"});}
  app.beginSuppressDialogs();
  try{
    log(app.version+" "+app.isoLanguage);
    $.evalFile(new File(dir.fullName+"/public/host/index.jsx"));log("loaded");
    var c=p.items.addComp("Guides",640,480,1,5,25),cid=c.id;
    c.selected=true;c.comment="Keep";c.addGuide(0,70);
    log("active "+p.activeItem+" selection "+p.selection.length);var before=call();check(before.lines.length===1 && !before.lines[0].owned,"manual");
    var req={op:"lines",token:before.token,lines:[{axis:1,pos:320},{axis:0,pos:240},{axis:0,pos:70}]};
    var a=call(req);check(a.count===2 && a.lines[1].owned && c.comment.indexOf("Keep")===0,"native");
    req.token=a.token;check(call(req).count===0,"duplicates");
    c.setGuide(241,2);
    check(!call().lines[2].owned,"moved");
    c.layers.addCamera("Camera",[320,240]);
    check(use("plane",1).count===1 && c.layer(1).threeDLayer && c.layer(1).guideLayer,"3D under camera");
    check(use("plane",1).count===0,"same plane");
    check(use("spiral",3).count===1 && c.layer(1).guideLayer,"spiral");
    var bad=JSON.parse($.global.NYAWORKS.runComposition("compGuides",JSON.stringify({op:"perspective",token:call().token,value:13,label:"test",control:"test"})));
    check(!bad.ok && bad.reason==="invalid","depth rejected");
    check(use("perspective",6).count===1 && c.layer(1).guideLayer && !c.layer(1).threeDLayer,"screen perspective");
    var paths=c.layer(1).property("ADBE Root Vectors Group");
    var frame=paths.property(7).property("ADBE Vector Shape").value;
    check(paths.numProperties===32 && frame.closed && Math.abs(frame.vertices[0][0]+320/(1+6*.68))<.01,"7 frames + 24 rays");
    for(var j=8;j<=31;j++){
      var ray=paths.property(j).property("ADBE Vector Shape").value;
      if(ray.closed || ray.vertices[1][0]!==0 || ray.vertices[1][1]!==0)throw Error("ray "+j);
    }
    check(use("perspective",6).count===0,"same perspective");
    check(use("perspective",12).layers[0].value===12,"two digit depth");
    check(use("film",1).count===1,"film");
    var l=c.layer(1),pre=l.source,prop=l.essentialProperty.property(1);
    check(!l.guideLayer && prop.value===75 && !prop.numKeys,"essential");
    var rect=pre.layer(1).property("ADBE Root Vectors Group").property(1).property("ADBE Vector Rect Size");
    log(rect.value+" "+rect.expressionError);
    check(!rect.expressionError && Math.abs(rect.value[1]-60)<.1,"75 percent open");
    var vals=[0,12,40,50,75,100,101,125,150,200,352],expected=[0,12,40,50,75,100,99,75,50,0,0];
    var ctrl=pre.layer(1).property("ADBE Effect Parade").property(1).property(1);
    for(j=0;j<vals.length;j++){
      ctrl.setValue(vals[j]);
      for(var b=1;b<=2;b++){
        var group=pre.layer(1).property("ADBE Root Vectors Group").property(b);
        var size=group.property("ADBE Vector Rect Size"),pos=group.property("ADBE Vector Rect Position");
        var bh=size.value[1],py=pos.value[1];
        check(!size.expressionError && !pos.expressionError && Math.abs(Math.min(240,bh)-240*(1-expected[j]/100))<.01 && Math.abs(py-(b===1?-1:1)*(480-bh)/2)<.01,"bar "+b+" at "+vals[j]);
      }
    }
    ctrl.setValue(75);
    prop=c.layer(1).essentialProperty.property(1);prop.setValue(125);check(prop.value===125 && call().layers[0].completion===125,"editable");
    l.comment="NYAWORKS-G1:"+c.id+":"+l.id+":film:0";
    check(use("film",1).count===1 && l.essentialProperty.property(1).value===125 && call().layers[1].value===0,"legacy layer preserved");
    var newProp=c.layer(1).essentialProperty.property(1);
    newProp.setValueAtTime(0,75);newProp.setValueAtTime(1,150);
    check(newProp.numKeys===2,"manual keys");
    p.save(file);p.close(CloseOptions.DO_NOT_SAVE_CHANGES);app.open(file);p=app.project;c=p.itemByID(cid);c.selected=true;
    log("restored "+c.comment+" "+c.numLayers);a=call();log(JSON.stringify(a));check(a.layers.length===6 && a.layers[2].value===12 && c.layer(1).essentialProperty.property(1).numKeys===2 && a.lines[1].owned,"reopen");
    a=call({op:"toggle",token:a.token,layer:true,index:a.layers[0].id});
    check(!a.layers[0].enabled,"toggle");
    a=call({op:"clearGuides",token:a.token,index:0,layer:false});
    check(a.count===7 && c.numLayers===1 && a.lines.length===2 && a.lines[0].pos===70 && a.lines[1].pos===241 && c.comment==="Keep","selective clear");
    var beforeSwitch=call(),other=p.items.addComp("Other",321,401,1,2,25);
    c.selected=false;other.selected=true;
    var stale=JSON.parse($.global.NYAWORKS.runComposition("compGuides",JSON.stringify({op:"lines",token:beforeSwitch.token,lines:[{axis:1,pos:40}]})));
    check(!stale.ok && stale.reason==="stale" && !other.guides.length,"switch protected");
    var fresh=call();
    var many=[];
    for(var n=1;n<99;n++)many.push({axis:1,pos:Math.round(321*n/99)});
    a=call({op:"lines",lines:many,token:fresh.token});check(a.count===98 && a.lines[97].owned,"99 parts");
    a=call({op:"remove",token:a.token,index:45,layer:false});check(a.count===1 && a.lines.length===97 && a.lines[96].owned,"remove one");
    other.selected=false;
    var probe=p.items.addComp("Render test",910,512,1,5,25);
    probe.selected=true;
    probe.layers.addSolid([1,1,1],"White",910,512,1);
    check(use("film",1).count===1,"render probe");
    var animated=probe.layer(1).essentialProperty.property(1);
    for(j=0;j<vals.length;j++)animated.setValueAtTime(j/25,vals[j]);
    for(j=0;j<vals.length;j++)probe.saveFrameToPng(j/25,new File(root.fullName+"/matte-"+vals[j]+".png"));
    $.sleep(1200);
    log("FINISHED");
  }catch(e){log("ERROR line "+e.line+" "+String(e));}
  finally{app.endSuppressDialogs(false);}
})();