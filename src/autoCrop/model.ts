export type Options={scope:"auto"|"source"|"selected"|"all";range:"frame"|"work"|"full";shared:boolean};
export type Rect={x:number;y:number;width:number;height:number};
export type Row={id:number;name:string;width:number;height:number;frames:number;staticContent?:boolean;blocked:string;refs:number;instances:number;copy:boolean};
export type Snapshot={selection?:string;kind:"crop";token:string;rows:Row[];layers:number;nested:number;project:boolean;scope:Options["scope"];reason:string};
export type CropRequest={op:"clear"} | Options & (
  {op:"inspect"} | {op:"render";index:number;frame:number;token:string} |
  {op:"crop";token:string;rects:(Rect|null)[]});
export type Measurement={box:Rect|null;thumb?:string;error?:string};

export function alphaBounds(rgba:Uint8ClampedArray,w:number,h:number):Rect|null{
  if(rgba.length!==w*h*4)throw Error("render");
  let left=w,right=-1,top=h,bottom=-1;
  for(let y=0;y<h;y++){
    const base=y*w*4+3;
    let x=0;
    while(x<w && !rgba[base+4*x])x++;
    if(x===w)continue;
    left=Math.min(left,x);top=Math.min(top,y);bottom=y;
    x=w-1;
    while(x>right && !rgba[base+4*x])x--;
    right=Math.max(right,x);
  }
  return right<0?null:{x:left,y:top,width:right-left+1,height:bottom-top+1};
}
export function union(a:Rect|null,b:Rect|null){
  if(!a || !b)return a||b;
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
  return {x,y,width:Math.max(a.x+a.width,b.x+b.width)-x,height:Math.max(a.y+a.height,b.y+b.height)-y};
}
export function padded(box:Rect,pad:number[]):Rect{
  const [top,right,bottom,left]=pad;
  return {x:box.x-left,y:box.y-top,width:Math.max(4,box.width+left+right),height:Math.max(4,box.height+top+bottom)};
}
export async function loadPreviewFrame(path:string){
  const img=new Image();
  const cep=(window as unknown as {cep?:{fs?:{readFile:(p:string,encoding:string)=>{err:number;data:string}}}}).cep;
  if(cep?.fs && /nyaworks-crop-\d+-\d+-\d+\.png$/.test(path)){
    const file=cep.fs.readFile(path,"Base64");
    if(file.err===0 && file.data)path="data:image/png;base64,"+file.data;
  }
  await new Promise<void>((resolve,reject)=>{
    img.onload=()=>resolve();img.onerror=()=>reject(Error("render"));
    img.src=path.startsWith("data:image/png;")?path:"file://"+(path.startsWith("/")?"":"/")+encodeURI(path.replace(/\\/g,"/")).replace(/#/g,"%23").replace(/\?/g,"%3F");
  });
  return img;
}
export function cropReader(row:Row){
  const canvas=document.createElement("canvas"),small=document.createElement("canvas");
  const ctx=canvas.getContext("2d")!,preview=small.getContext("2d")!;
  canvas.width=row.width;canvas.height=row.height;
  const ratio=Math.min(1,640/Math.max(row.width,row.height));
  small.width=Math.max(1,Math.round(row.width*ratio));small.height=Math.max(1,Math.round(row.height*ratio));
  const result:Measurement={box:null};
  return async(path:string)=>{
    const img=await loadPreviewFrame(path);
    if(img.naturalWidth!==row.width || img.naturalHeight!==row.height)throw Error("render");
    ctx.clearRect(0,0,row.width,row.height);ctx.drawImage(img,0,0);
    const frame=alphaBounds(ctx.getImageData(0,0,row.width,row.height).data,row.width,row.height);
    result.box=union(result.box,frame);
    if(frame && !result.thumb){
      preview.drawImage(img,0,0,small.width,small.height);result.thumb=small.toDataURL();
    }
    return {...result};
  };
}
