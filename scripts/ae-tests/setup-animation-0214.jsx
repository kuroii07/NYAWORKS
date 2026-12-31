// Optional manual fixture. Adds only a new comp to the current project.
(function(){
  if(!app.project)return;
  app.beginUndoGroup("NYAWORKS 0.2.14");
  try{
    var comp=app.project.items.addComp("NYAWORKS 0.2.14",1280,720,1,6,25);
    comp.bgColor=[0.015,0.04,0.06];
    function card(name,text,y,depth){
      var layer=comp.layers.addText(text);
      layer.name=name;layer.threeDLayer=depth;
      var source=layer.property("ADBE Text Properties").property("ADBE Text Document");
      var doc=source.value;
      doc.fontSize=52;doc.applyFill=true;doc.fillColor=[0.3,0.96,0.96];
      source.setValue(doc);
      layer.property("ADBE Transform Group").property("ADBE Position").setValue([180,y,0]);
      layer.selected=false;
      return layer;
    }
    function opacity(l){return l.property("ADBE Transform Group").property("ADBE Opacity");}
    var c=card("C · Target","PASTE HERE",490,false);
    var b=card("B · 3D","DISABLED",320,true);
    var a=card("A · 2D","PULSE",150,false);
    opacity(a).expression="60 + 35 * Math.sin(time * 5)";
    opacity(b).expression="value * 0.5";
    opacity(b).expressionEnabled=false;
    opacity(c).setValueAtTime(0,90);opacity(c).setValueAtTime(3,30);
    comp.openInViewer();comp.time=0;
    var layers=[a,b,c];
    for(var i=0;i<3;i++){layers[i].selected=true;opacity(layers[i]).selected=true;}
  }finally{app.endUndoGroup();}
})();
