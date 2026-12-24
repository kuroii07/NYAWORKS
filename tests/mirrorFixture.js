export function installMirrorFixture(comp,layers,fault="") {
  const effects=[],transforms=new Map();
  comp.width=300;comp.height=200;
  function prop(value,keys=0) {
    return {value,numKeys:keys,expressionEnabled:false,canSetExpression:true,
      valueAtTime(){return this.value;},
      setValue(next){if(fault==="write")throw Error("write");this.value=Array.isArray(next)?next.slice():next;},
      set expression(next){this._expression=next;this.expressionEnabled=!!next;this.expressionError=next && fault==="expression"?"invalid":"";},
      get expression(){return this._expression;}
    };
  }
  function attach(layer,animated=false,separated=false) {
    layer.matchName="ADBE AV Layer";layer.hasVideo=true;layer.hasAudio=false;layer.enabled=true;
    const position=prop([layer.index*10,layer.index*5,0],animated?2:0);
    const x=prop(position.value[0]),y=prop(position.value[1]);
    const transform={
      "ADBE Anchor Point":prop([0,0,0]),"ADBE Position":position,
      "ADBE Scale":prop([100,100,100]),"ADBE Rotate Z":prop(0),"ADBE Opacity":prop(100)
    };
    position.dimensionsSeparated=separated;
    position.getSeparationFollower=i=>i===0?x:y;
    transforms.set(layer,transform);
    layer.property=function(key){
      if(key==="ADBE Transform Group")return {property:name=>transforms.get(this)?.[name]};
      if(key==="ADBE Effect Parade") {
        const current=this;
        return {property:name=>effects.find(e=>e.layer===current&&e.name===name),
        addProperty(name){
          if(fault==="control")throw Error("control");
          const effect={layer:current,name,remove(){effects.splice(effects.indexOf(this),1);},property:()=>({setValue:index=>{
            if(index<1||index>layers.length)throw Error("index");
            effect.source=layers[index-1];
          }})};
          effects.push(effect);return effect;
        }};
      }
      return null;
    };
    layer.duplicate=function(){
      const original=this,index=layers.indexOf(original);
      const copy={...original,name:original.name+" copy",selected:true,parent:original.parent,
        remove(){const i=layers.indexOf(this);if(i>=0)layers.splice(i,1);},
        setParentWithJump(parent){this.parent=parent;}
      };
      attach(copy,transforms.get(original)["ADBE Position"].numKeys>0,transforms.get(original)["ADBE Position"].dimensionsSeparated);
      for(const [name,p] of Object.entries(transforms.get(original))) {
        if(name==="ADBE Position")p.value.slice(0);
        const target=transforms.get(copy)[name];
        target.value=Array.isArray(p.value)?p.value.slice():p.value;
      }
      layers.splice(index,0,copy);
      return copy;
    };
    layer.setParentWithJump=function(parent){this.parent=parent;};
  }
  const originals=layers.slice();
  originals.forEach(layer=>attach(layer,layer.name==="B",layer.name==="D"));
  comp.layers={addShape(){
    if(fault==="helper")throw Error("helper");
    const layer={name:"shape",enabled:true,selected:false,parent:null,shy:false,
      setParentWithJump(parent){this.parent=parent;}};
    const helperTransform={};
    layer.property=function(key){
      if(key==="ADBE Effect Parade")return {property:name=>effects.find(e=>e.layer===layer&&e.name===name),
        addProperty(name){
          if(fault==="control")throw Error("control");
          const effect={layer,name,property:()=>({setValue:index=>{effect.source=layers[index-1];}})};
          effects.push(effect);return effect;
        }};
      if(key==="ADBE Transform Group"){
        return {property:name=>{
          if(!helperTransform[name])helperTransform[name]=prop(name==="ADBE Scale"?[100,100,100]:[0,0,0]);
          return helperTransform[name];
        }};
      }
      return null;
    };
    layer.remove=()=>{const i=layers.indexOf(layer);if(i>=0)layers.splice(i,1);};
    layers.unshift(layer);return layer;
  }};
  return {effects,transforms};
}
