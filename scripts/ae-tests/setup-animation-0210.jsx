// Creates one test composition with three explicitly selected properties. Does not save.
(function(){
  if(!app.project){alert("请先打开测试项目。");return;}
  app.beginUndoGroup("NYAWORKS 0.2.10");
  try{
    var comp=app.project.items.addComp("NYAWORKS 0.2.10 · 表达式动画",1280,720,1,5,25);
    var a=comp.layers.addText("A · 2D 位置");
    var b=comp.layers.addText("B · 3D 位置");
    var c=comp.layers.addText("C · 旋转");
    b.threeDLayer=true;
    var x=a.property("ADBE Transform Group").property("ADBE Position");
    var y=b.property("ADBE Transform Group").property("ADBE Position");
    var z=c.property("ADBE Transform Group").property("ADBE Rotate Z");
    c.property("ADBE Transform Group").property("ADBE Position").setValue([540,500]);
    x.setValueAtTime(0,[200,140]);
    x.setValueAtTime(1,[700,140]);
    y.setValueAtTime(0,[200,330,0]);
    y.setValueAtTime(1,[700,330,150]);
    z.setValueAtTime(0,0);
    z.setValueAtTime(1,90);
    comp.openInViewer();
    var props=comp.selectedProperties;
    for(var i=props.length-1;i>=0;i--)props[i].selected=false;
    for(i=1;i<=3;i++)comp.layer(i).selected=true;
    x.selected=y.selected=z.selected=true;
    comp.time=0;
  }catch(e){alert("创建测试合成失败，可撤销本次操作。\n"+String(e));}
  finally{app.endUndoGroup();}
})();
