(function(){
var dir=new File($.fileName).parent.parent.parent.fsName+"/work",p=app.project,log=new File(dir+"/ae24-0312-result.txt"),errors=0;
if(parseInt(app.version,10)!==24||!p||p.dirty||p.file||p.numItems)return;
log.encoding="UTF-8";log.open("w");log.close();
function trace(s){log.open("a");log.writeln(s);log.close();}
function check(v,s){trace((v?"PASS ":"FAIL ")+s);if(!v)errors++;}
try{
app.beginSuppressDialogs();
$.evalFile(new File(dir+"/../dev-extension/host/index.jsx"));
var host=$.global.NYAWORKS;
function run(op,s,extra){
 var r={op:op,scope:"auto",range:"full",index:0,frame:0,token:s&&s.token},k;
 for(k in extra)r[k]=extra[k];
 var res=JSON.parse(host.runComposition("autoCrop",JSON.stringify(r)));
 if(!res.ok)trace(JSON.stringify(res));return res;
}
function save(label,scope){
 var o={scope:scope},s=run("inspect",null,o),b=run("render",s,o),i;
 check(b.ok,label+" render");if(!b.ok)return s;
 for(i=0;i<b.paths.length;i++)new File(b.paths[i]).copy(dir+"/ac0312-"+label+i+".png");
 run("clear",null,{});check(!new File(b.paths[0]).exists,label+" cleanup");
 return b;
}
function make(n){return p.items.addComp(n,640,360,1,1,5);}
function clear(){var sel=p.selection;for(var i=0;i<sel.length;i++)sel[i].selected=false;}
check(host.version==="0.3.1.2",app.version+" "+host.version);
var c=make("Animated"),l=c.layers.addSolid([1,.5,0],"Block",80,60,1);
l.position.setValueAtTime(0,[100,100]);l.position.setValueAtTime(.4,[420,100]);l.position.setValueAtTime(.8,[100,100]);c.workAreaDuration=.4;
var main=make("Main"),other=make("Second"),second=other.layers.add(c),first=main.layers.add(c);
first.anchorPoint.setValueAtTime(0,[300,177]);first.anchorPoint.setValueAtTime(.8,[320,180]);first.scale.setValue([80,80]);first.rotation.setValue(15);
main.openInViewer();clear();first.selected=true;
var a=run("inspect",null,{}),b;
check(a.scope==="source"&&a.rows[0].copy&&a.rows[0].frames===5,"auto scope and isolation");
check(run("inspect",null,{range:"frame"}).rows[0].frames===1,"frame");
check(run("inspect",null,{range:"work"}).rows[0].frames===2,"work");
save("before","all");a=save("moving","auto");
b=run("crop",a,{rects:[{x:60,y:70,width:400,height:60}]});
check(b.ok&&first.source!==c&&first.source.width===400,"isolated crop");
check(second.source===c&&c.width===640,"other use intact");
check(first.anchorPoint.keyValue(1)[0]===240&&first.anchorPoint.keyValue(2)[1]===110,"anchor animation");
check(first.source.layer(1).position.keyValue(2)[0]===360&&l.position.keyValue(2)[0]===420,"motion keys");
save("after","all");
check(run("crop",a,{rects:[null]}).reason==="stale","stale token");
var sub=make("Subset"),bg=sub.layers.addSolid([1,0,0],"Background",640,360,1),fg=sub.layers.addSolid([0,1,0],"Detail",54,32,1);
sub.openInViewer();clear();bg.selected=false;fg.selected=true;
var n=p.numItems;
a=save("subset","auto");
check(bg.enabled&&n===p.numItems&&sub.selectedLayers[0]===fg,"switches and selection");
check(run("inspect",null,{}).token===a.token,"stable token");
b=run("crop",a,{rects:[{x:293,y:164,width:54,height:32}]});
check(b.ok&&sub.width===54&&fg.position.value[0]===27,"subset crop");
fg.threeDLayer=true;check(run("inspect",null,{}).rows[0].blocked==="unsupported","3d block");
fg.threeDLayer=false;fg.selected=false;bg.selected=false;clear();c.selected=true;sub.selected=true;
a=run("inspect",null,{});check(a.rows.length===2,"project batch");
b=run("crop",a,{rects:[{x:2,y:4,width:40,height:20},{x:1,y:3,width:36,height:18}]});
check(b.ok&&b.count===2&&c.width<640&&sub.width<54,"batch commit");
var pngFile=new File(dir+"/ac0312-moving0.png"),foot=p.importFile(new ImportOptions(pngFile)),pngComp=make("transparent"),image=pngComp.layers.add(foot);
pngComp.openInViewer();clear();image.selected=false;
check(run("inspect",null,{}).rows[0].frames===1,"still PNG");save("png","all");
var mask=image.property("ADBE Mask Parade").addProperty("ADBE Mask Atom"),shape=new Shape();
shape.vertices=[[75,80],[115,80],[115,110],[75,110]];shape.closed=true;
mask.property("ADBE Mask Shape").setValue(shape);
save("mask","all");
var blur=image.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2");
blur.property(1).setValue(12);
save("blur","all");
var title=p.items.addComp("Static title",1920,1080,1,501/25,25),txt=title.layers.addText("NYAWORKS"),doc=txt.property("ADBE Text Properties").property("ADBE Text Document"),style=doc.value;
style.fontSize=120;style.justification=ParagraphJustification.CENTER_JUSTIFY;doc.setValue(style);
var root=p.items.addComp("Parent",1920,1080,1,501/25,25),ref=root.layers.add(title);
root.openInViewer();clear();ref.selected=true;
var start=new Date().getTime();
a=run("inspect",null,{});trace(JSON.stringify(a.rows));
check(a.rows[0].staticContent&&a.rows[0].frames===1&&a.scope==="source","501 frames static -> 1");
b=run("render",a,{});
trace("inspect + render ms "+(new Date().getTime()-start));
check(b.ok&&b.paths.length===1,"one PNG only");
if(b.ok)new File(b.paths[0]).copy(dir+"/ac0312-title0.png");
run("clear",null,{});
check(!new File(b.paths[0]).exists,"title cleanup");
txt.inPoint=5;
a=run("inspect",null,{});
check(a.rows[0].first===125&&a.rows[0].frames===1,"late in-point");
check(run("inspect",null,{range:"frame"}).rows[0].first===0,"current frame remains exact");
title.workAreaStart=6;title.workAreaDuration=1;
check(run("inspect",null,{range:"work"}).rows[0].first===150&&run("inspect",null,{range:"work"}).rows[0].frames===1,"static work area");
txt.inPoint=0;
function dynamic(label){check(run("inspect",null,{}).rows[0].frames===501,label);}
txt.position.setValueAtTime(0,[100,200]);txt.position.setValueAtTime(8,[880,200]);dynamic("position keys");
txt.position.removeKey(2);txt.position.removeKey(1);
txt.opacity.expression="50+time";dynamic("expression");txt.opacity.expression="";
doc.setValueAtTime(0,style);style.text="New";doc.setValueAtTime(6,style);dynamic("source text keys");
doc.removeKey(2);doc.removeKey(1);
var animator=txt.property("ADBE Text Properties").property("ADBE Text Animators").addProperty("ADBE Text Animator");
dynamic("text animator");animator.remove();
var inner=title.layers.add(c);dynamic("nested animation");inner.remove();
var late=title.layers.addText("other");late.inPoint=3;dynamic("different in-points");late.remove();
var mixed=make("Mixed"),m1=mixed.layers.add(c),m2=mixed.layers.addText("Selected"),m3=mixed.layers.addText("Ignore");
mixed.openInViewer();clear();m1.selected=true;m2.selected=true;m3.selected=false;
a=run("inspect",null,{range:"frame"});
check(a.scope==="selected"&&a.rows.length===1&&a.rows[0].id===mixed.id&&!a.reason,"mixed -> active comp only");
var original=c.width;
a=save("mixed","auto");
b=run("crop",a,{rects:[{x:2,y:2,width:100,height:100}]});
check(b.ok&&c.width===original&&mixed.width===100,"mixed preserves precomp source");
trace("FINISHED failures="+errors);
}catch(e){trace("FATAL "+String(e)+" line "+e.line);}finally{p.close(CloseOptions.DO_NOT_SAVE_CHANGES);app.endSuppressDialogs(false);}
})();