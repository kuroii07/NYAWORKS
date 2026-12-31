// Optional fixture. Append a single comp without saving or closing the current project.
(function(){
  if(!app.project){alert("请先打开测试项目。");return;}
  app.beginUndoGroup("NYAWORKS 0.2.12");
  try{
    var comp=app.project.items.addComp("NYAWORKS 0.2.12",1280,720,1,7,25);
    function card(name,y,depth){
      var layer=comp.layers.addText(name);
      layer.threeDLayer=depth;
      var r=layer.sourceRectAtTime(0,false),tr=layer.property("ADBE Transform Group");
      tr.property("ADBE Anchor Point").setValue([r.left+r.width/2,r.top+r.height,0]);
      var p=tr.property("ADBE Position");
      for(var i=0;i<4;i++)p.setValueAtTime(i,[240+i*220,y,depth?40:0]);
      var markers=layer.property("ADBE Marker");
      markers.setValueAtTime(1,new MarkerValue("A"));
      markers.setValueAtTime(2,new MarkerValue("B"));
      return layer;
    }
    var b=card("B  3D",520,true),a=card("A  2D",240,false);
    var scale=b.property("ADBE Transform Group").property("ADBE Scale");
    scale.setValueAtTime(0,[50,50,50]);scale.setValueAtTime(1,[100,100,100]);
    comp.openInViewer();comp.time=0;b.selected=false;a.selected=true;
  }catch(e){alert("创建测试合成失败，可撤销本次操作。\n"+String(e));}
  finally{app.endUndoGroup();}
})();
