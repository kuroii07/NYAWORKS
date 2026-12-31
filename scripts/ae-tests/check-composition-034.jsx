// Run only in a fresh, empty AE session. All files stay in a new test directory.
(function(){
  var p=app.project,dir=new File($.fileName).parent.parent.parent,root=new Folder(dir.fullName+"/work/ae034-"+new Date().getTime());
  if(!p || p.file || p.numItems || p.dirty!==false || root.exists || !root.create())return;
  var log=new File(root.fullName+"/result.txt"),source=new File(root.fullName+"/Original.aep");
  function trace(s){log.encoding="UTF-8";log.open("a");log.writeln(s);log.close();}
  function check(ok,label){if(!ok)throw Error(label);trace("PASS "+label);}
  function call(r){var s=$.global.NYAWORKS.runComposition("compExport",JSON.stringify(r||{}));trace(s);return JSON.parse(s);}
  function choose(a,b){var selection=app.project.selection;for(var j=0;j<selection.length;j++)selection[j].selected=false;a.selected=true;b.selected=true;}
  function run(merge){
    var v=call(),r={op:"planExport",token:v.token,directory:root.fsName,ids:[v.rows[0].id,v.rows[1].id],
      collect:true,merge:merge,title:"Combined",prefix:"",suffix:"",version:true,sub:false,date:false};
    r.files=call(r).files;check(/_v001\.aep$/.test(r.files[0]),"numbered");r.op="writeExport";
    var done=call(r);
    check(done.ok && done.files.length===(merge?1:2),"export count");
    check(app.project.file.fsName===source.fsName && app.project.numItems===count && !app.project.dirty && source.length===bytes && source.modified.getTime()===stamp,"restored original");
    return done.files;
  }
  app.beginSuppressDialogs();
  try{
    trace(app.version+" "+app.isoLanguage);
    $.evalFile(new File(dir.fullName+"/dev-extension/host/index.jsx"));
    check($.global.NYAWORKS.version==="0.3.4.3","version");
    var a=p.items.addComp("Intro",300,300,1,2,25),b=p.items.addComp("Outro",300,300,1,2,25);
    var child=p.items.addComp("Shared",300,300,1,2,25),other=p.items.addComp("Unused",300,300,1,2,25);
    var still=new File(root.fullName+"/still.png");
    child.layers.addSolid([1,0,0],"Red",300,300,1);
    child.saveFrameToPng(0,still);
    for(var k=0;k<30 && !still.exists;k++)$.sleep(100);
    check(still.exists,"png");
    child.layers.add(p.importFile(new ImportOptions(still)));
    a.layers.add(child);b.layers.add(child);choose(a,b);
    check(!call().ready,"unsaved blocked");
    p.save(source);
    var count=p.numItems,bytes=source.length,stamp=source.modified.getTime(),ai=a.id,bi=b.id,ci=child.id,oi=other.id;
    var separate=run(false);
    choose(app.project.itemByID(ai),app.project.itemByID(bi));
    var merged=run(true),out=new File(root.fullName+"/"+merged[0]);
    check(!app.project.dirty && app.project.file.fsName===source.fsName,"clean");
    app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
    var moved=new Folder(root.fullName+"/Moved"),media=new Folder(root.fullName+"/Combined_v001_Footage");
    check(moved.create() && out.copy(new File(moved.fullName+"/"+merged[0])) && media.rename("Away"),"move originals");
    var relink=new Folder(moved.fullName+"/Combined_v001_Footage"),away=new Folder(root.fullName+"/Away");
    check(relink.create() && away.getFiles()[0].copy(new File(relink.fullName+"/"+away.getFiles()[0].name)),"copy media");
    out=new File(moved.fullName+"/"+merged[0]);
    trace("Opening "+out.fsName);app.open(out);trace("Opened");
    var unused=false;for(k=1;k<=app.project.numItems;k++)if(app.project.item(k).id===oi)unused=true;
    check(app.project.file.fsName===out.fsName && !unused,"reopen reduced project");
    check(app.project.itemByID(ai).layer(1).source.id===ci && app.project.itemByID(bi).layer(1).source.id===ci,"shared comp");
    check(app.project.itemByID(ci).layer(1).source.file.parent.fsName===relink.fsName && !app.project.itemByID(ci).layer(1).source.footageMissing,"relinked");
    app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
    if(!app.project)app.newProject();
    app.project.importFile(new ImportOptions(new File(root.fullName+"/"+separate[0])));
    check(app.project.numItems>1,"import isolated export");
    app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
    trace("FINISHED");
  }catch(e){trace("ERROR "+e+" line "+e.line);}
  finally{app.endSuppressDialogs(false);}
})();
