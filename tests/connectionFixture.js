export function installShapeFixture(comp,layers,fault="") {
  const effects=[],paths=[],values={};
  const leaf=k=>({setValue(value){values[k]=value;}});
  const dashes={addProperty(k){if (fault==="dash") throw Error();this[k]=leaf(k);},property(k){return this[k];}};
  const contents={
    property(i){return paths[i-1];},
    addProperty(k){
      if(k==="ADBE Vector Graphic - Stroke") return {property:name=>name==="ADBE Vector Stroke Dashes"?dashes:leaf(name)};
      if(k!=="ADBE Vector Shape - Group") throw Error(k);
      const path={expressionEnabled:true,expressionError:fault==="expression"?"error":""};
      paths.push({property:()=>path,propertyIndex:paths.length+1});
      return paths.at(-1);
    }
  };
  const parade={addProperty(k){
    if(k!=="ADBE Layer Control" || fault==="binding") throw Error(k);
    const control={property:()=>({setValue:i=>{control.source=comp.layer(i);}})};
    effects.push(control);return control;
  }};
  const root={addProperty:k=>k==="ADBE Vector Group"?{property:()=>contents}:null};
  const shape={selected:true,get index(){return layers.indexOf(this)+1;},
    remove(){layers.splice(this.index-1,1);},
    property:k=>k==="ADBE Root Vectors Group"?root:k==="ADBE Effect Parade"?parade:null};
  comp.layers={addShape(){layers.forEach(l=>l.selected=false); layers.unshift(shape);return shape;}};
  return {effects,paths,values,shape};
}
