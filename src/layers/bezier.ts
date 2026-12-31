// Unit cubic with fixed endpoints (0, 0) and (1, 1). Solve x(t) before sampling y(t).
export function cubic(a:number,b:number,u:number){
  const v=1-u;
  return 3*v*v*u*a+3*v*u*u*b+u*u*u;
}
export function bezierAt(time:number,[x,y,z,w]:readonly number[]){
  if(time<=0 || time>=1) return time<=0?0:1;
  let lo=0,hi=1;
  for(let n=0;n<32;n++){
    const u=(lo+hi)/2;
    if(cubic(x,z,u)<time) lo=u;
    else hi=u;
  }
  return cubic(y,w,(lo+hi)/2);
}
