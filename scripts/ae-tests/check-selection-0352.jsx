// Only run in a new, empty AE session.
(function(){
  var dir=new File($.fileName).parent.parent.parent,p=app.project;
  if(!p || p.file || p.numItems || p.dirty!==false)return;
  var root=new Folder(dir.fullName+"/work/selection-"+new Date().getTime());
  if(root.exists||!root.create())return;
  var f=new File(root.fullName+"/results.txt"),file=new File(root.fullName+"/guide.aep");
  function log(s){f.encoding="UTF-8";f.open("a");f.writeln(s);f.close();}
  function check(v,msg){if(!v)throw Error(msg);log("PASS "+msg);}
  function call(key,r){return JSON.parse($.global.NYAWORKS.runComposition(key,JSON.stringify(r||{})));}
  function stamp(key){return call(key,{op:"selection"}).selection;}
  app.beginSuppressDialogs();
  try{
    log(app.version+" "+app.isoLanguage);
    $.evalFile(new File(dir.fullName+"/public/host/index.jsx"));
    var a=p.items.addComp("A",640,480,1,4,25),b=p.items.addComp("B",480,640,1,4,25);
    var tools=["compSize","compFps","compDuration","compExport","autoCrop","compGuides"];
    for(var i=0;i<tools.length;i++){
      var key=tools[i],req=key==="autoCrop"?{op:"inspect",scope:"auto",range:"frame"}:{};
      a.selected=true;b.selected=false;
      var one=call(key,req);
      check(one.ok && one.selection && one.selection===stamp(key) && one.selection===stamp(key),key+" stable");
      a.selected=false;b.selected=true;
      var two=call(key,req);
      check(two.selection!==one.selection && two.selection===stamp(key) && (two.targetId||two.rows[0].id)===b.id,key+" single");
      a.selected=true;
      var both=call(key,req);
      check(both.selection!==two.selection && both.selection===stamp(key) && (both.targets||both.rows).length===2,key+" multi");
    }
    var target=call("compGuides",{op:"guideTarget",targetId:b.id});
    var add={op:"lines",targetId:b.id,token:target.token,lines:[{axis:1,pos:50}]};
    check(call("compGuides",add).count===1 && !a.guides.length && b.guides.length===1,"one guide destination");
    add.token=call("compGuides",{op:"guideTarget",targetId:b.id}).token;
    a.selected=false;
    check(call("compGuides",add).reason==="stale","reject outdated multi");
    var before=call("compSize"),resize={op:"resize",token:before.token,sizes:[{width:300,height:300,label:"Square"}],anchor:4,mode:"fit",original:false};
    stamp("compSize");stamp("compSize");
    var result=call("compSize",resize);
    check(result.ok && result.next.rows[0].id===b.id && result.next.selection===stamp("compSize"),"pin original after copy");
    resize.token=result.next.token;
    a.selected=true;
    check(stamp("compSize")!==result.next.selection && call("compSize",resize).reason==="stale","user selection unpins");
    log("FINISHED");
  }catch(e){log("ERROR line "+e.line+" "+String(e));}
  finally{app.endSuppressDialogs(false);}
})();
