// Optional manual fixture. Adds only a new comp to the current project.
(function(){
  if(!app.project)return;
  app.beginUndoGroup("NYAWORKS 0.2.13");
  try{
    var comp=app.project.items.addComp("NYAWORKS 0.2.13",1280,720,1,6,25);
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
    card("E · Blink","● REC",610,false);
    var opacity=card("D · Fade","N Y A W O R K S",490,true).property("ADBE Transform Group").property("ADBE Opacity");
    opacity.setValueAtTime(0,80);opacity.setValueAtTime(6,50);
    card("C · Counter","SCORE 12,800.00 pts",370,false);
    card("B · Type","Hello, NYAWORKS!",250,true);
    var layer=comp.layers.addShape();
    layer.name="A · Arrow";
    layer.property("ADBE Transform Group").property("ADBE Position").setValue([180,110,0]);
    var path=layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape");
    var curve=new Shape();
    curve.vertices=[[0,0],[350,0],[750,0]];
    curve.inTangents=[[0,0],[-110,-90],[-120,90]];
    curve.outTangents=[[110,-90],[120,90],[0,0]];
    curve.closed=false;
    path.setValue(curve);
    comp.openInViewer();comp.time=0;layer.selected=true;path.selected=true;
  }finally{app.endUndoGroup();}
})();
