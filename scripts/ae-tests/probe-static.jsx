(function(){
var dir=new File($.fileName).parent.parent.parent.fsName+"/work",p=app.project,log=new File(dir+"/probe-static.txt"),errors=0;
if(parseInt(app.version,10)!==24||!p||p.dirty||p.file||p.numItems)return;
log.encoding="UTF-8";log.open("w");log.close();
function trace(s){log.open("a");log.writeln(s);log.close();}
function check(v,s){trace((v?"PASS ":"FAIL ")+s);if(!v)errors++;}
try{
app.beginSuppressDialogs();

var c=p.items.addComp("static",1920,1080,1,501/25,25),l=c.layers.addText("NYAWORKS");
function dump(prop,depth){
 if(!prop)return;
 var s=prop.matchName;
 try{s+=" enabled "+prop.enabled+" can "+prop.canSetEnabled+" size "+prop.numProperties;if(prop.propertyType==PropertyType.PROPERTY)s+=" varying "+prop.isTimeVarying+" keys "+prop.numKeys+" exp "+prop.expressionEnabled;}catch(e){s+="!!!"+e;}
 trace(s);
 if(depth)for(var i=1;i<=prop.numProperties;i++)dump(prop.property(i),depth-1);
}
trace(l.matchName+" "+l.inPoint+" "+l.outPoint+" "+l.hasTrackMatte+" "+l.isTrackMatte);
dump(l.property("ADBE Transform Group"),2);
dump(l.property("ADBE Text Properties"),2);
dump(l.property("ADBE Layer Styles"),1);
}catch(e){trace(String(e));}finally{p.close(CloseOptions.DO_NOT_SAVE_CHANGES);app.endSuppressDialogs(false);}
})();