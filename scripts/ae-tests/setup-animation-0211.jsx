// Optional manual fixture. Adds one composition, never saves or closes the project.
(function(){
  if(!app.project){alert("请先打开测试项目。");return;}
  app.beginUndoGroup("NYAWORKS 0.2.11");
  try{
    var comp=app.project.items.addComp("NYAWORKS 0.2.11",1280,720,1,6,25);
    function label(name,x,y,depth){
      var layer=comp.layers.addText(name);
      layer.threeDLayer=depth;
      var r=layer.sourceRectAtTime(0,false),tr=layer.property("ADBE Transform Group");
      tr.property("ADBE Anchor Point").setValue([r.left+r.width/2,r.top+r.height/2,0]);
      tr.property("ADBE Position").setValue([x,y,depth?40:0]);
      return layer;
    }
    var c=label("C  2D",800,120,false);
    var b=label("B  3D",560,120,true);
    var a=label("A  2D",320,120,false);
    var p=a.property("ADBE Transform Group").property("ADBE Position");
    p.setValueAtTime(0,[320,120,0]);
    p.setValueAtTime(1,[320,520,0]);
    comp.openInViewer();
    a.selected=b.selected=c.selected=true;
    comp.time=0;
  }catch(e){alert("创建测试合成失败，可撤销本次操作。\n"+String(e));}
  finally{app.endUndoGroup();}
})();
