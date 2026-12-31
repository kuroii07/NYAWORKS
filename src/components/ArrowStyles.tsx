import {SettingSelect} from "./SettingSelect";
import {motionText} from "../i18n/layerTools";

// The host stores dash lengths in stroke widths and tip coordinates in head lengths.
export const arrowLines=[
    [1,0,12,0],
    [1,0,1,1],
    [1,0,4,2],
    [1,0,8,2],
    [1,0,6,1.5,1,1.5],
    [1,0,6,1.5,1,1.5,1,1.5],
    [1,1,0.01,2],
    [1,1,0.01,1.45],
    [1,1,4,2],
    [1,1,4,2,0.01,2],
    [2.8,0,0.42,1],
    [1,0,1,5,0.22,5],
    [0.55,0,0.4,1.3,0.4,1.3,0.4,4]
  ];
export const arrowTips=[
    [[0,0],[-1,0.52],[-1,-0.52]],
    [[0,0],[-1,0.5],[-0.7,0],[-1,-0.5]],
    [[0,0],[-0.6,0.58],[-0.89,0.58],[-0.3,0],[-0.89,-0.58],[-0.6,-0.58]],
    [[0,0],[-0.6,0.5],[-0.94,0.5],[-0.34,0],[-0.94,-0.5],[-0.6,-0.5],[0,0],[-0.56,0],[-1.16,0.5],[-1.5,0.5],[-0.9,0],[-1.5,-0.5],[-1.16,-0.5],[-0.56,0]],
    [[0,0],[-0.55,0.42],[-1,0.42],[-1,-0.42],[-0.55,-0.42]],
    [[0,0],[-1,0.32],[-1,-0.32]],
    [[0.98,0],[0.971,0.094],[0.943,0.184],[0.899,0.267],[0.839,0.339],[0.767,0.399],[0.684,0.443],[0.594,0.471],[0.5,0.48],[0.406,0.471],[0.316,0.443],[0.233,0.399],[0.161,0.339],[0.101,0.267],[0.057,0.184],[0.029,0.094],[0.02,0],[0.029,-0.094],[0.057,-0.184],[0.101,-0.267],[0.161,-0.339],[0.233,-0.399],[0.316,-0.443],[0.406,-0.471],[0.5,-0.48],[0.594,-0.471],[0.684,-0.443],[0.767,-0.399],[0.839,-0.339],[0.899,-0.267],[0.943,-0.184],[0.971,-0.094]],
    [[0.98,0],[0.971,0.094],[0.943,0.184],[0.899,0.267],[0.839,0.339],[0.767,0.399],[0.684,0.443],[0.594,0.471],[0.5,0.48],[0.406,0.471],[0.316,0.443],[0.233,0.399],[0.161,0.339],[0.101,0.267],[0.057,0.184],[0.029,0.094],[0.02,0],[0.029,-0.094],[0.057,-0.184],[0.101,-0.267],[0.161,-0.339],[0.233,-0.399],[0.316,-0.443],[0.406,-0.471],[0.5,-0.48],[0.594,-0.471],[0.684,-0.443],[0.767,-0.399],[0.839,-0.339],[0.899,-0.267],[0.943,-0.184],[0.971,-0.094],[0.98,0],[0.81,0],[0.804,-0.06],[0.786,-0.119],[0.758,-0.172],[0.719,-0.219],[0.672,-0.258],[0.619,-0.286],[0.56,-0.304],[0.5,-0.31],[0.44,-0.304],[0.381,-0.286],[0.328,-0.258],[0.281,-0.219],[0.242,-0.172],[0.214,-0.119],[0.196,-0.06],[0.19,0],[0.196,0.06],[0.214,0.119],[0.242,0.172],[0.281,0.219],[0.328,0.258],[0.381,0.286],[0.44,0.304],[0.5,0.31],[0.56,0.304],[0.619,0.286],[0.672,0.258],[0.719,0.219],[0.758,0.172],[0.786,0.119],[0.804,0.06],[0.81,0]],
    [[0,0],[0.5,-0.5],[1,0],[0.5,0.5]],
    [[0,0],[0.5,-0.5],[1,0],[0.5,0.5],[0,0],[0.17,0],[0.5,0.33],[0.83,0],[0.5,-0.33],[0.17,0]],
    [[0,-0.42],[0.84,-0.42],[0.84,0.42],[0,0.42]],
    [[0,-0.6],[0.18,-0.6],[0.18,0.6],[0,0.6]],
    [[0,0],[0,0],[0,0]]
  ];

export function lineAttributes(index:number,width:number){
  const [weight,round,...pattern]=arrowLines[index]||arrowLines[0];
  return {strokeWidth:width*weight,strokeLinecap:round?"round" as const:"butt" as const,
    strokeDasharray:index?Array.from({length:6},(_,i)=>pattern[i%pattern.length]*width).join(" "):"none"};
}
export function tipPoints(index:number){
  return (arrowTips[index]||arrowTips[0]).map(point=>point.join(",")).join(" ");
}

type Props={locale:keyof typeof motionText.lineStyle;line:number;head:number;update:(index:number,value:string)=>void};
export function ArrowStyles({locale,line,head,update}:Props){
  function selector(isLine:boolean){
    const title=(isLine?motionText.lineStyle:motionText.tipStyle)[locale];
    const names=(isLine?motionText.lineNames:motionText.tipNames)[locale].split(" ");
    const selected=isLine?line:head;
    return <div><span>{title}</span>
      <SettingSelect ariaLabel={title} menuMinWidth={isLine?184:122} value={selected}
        options={names.map((name,value)=>({label:name,value}))}
        onChange={v=>update(isLine?4:5,String(v))}
        renderOption={({value})=><span className="arrow-swatch"><small>{value}</small>
          {isLine?<svg viewBox="0 0 112 20" aria-hidden="true">
            <path d="M3 10H109" fill="none" stroke="currentColor" {...lineAttributes(value,3.6)}/>
          </svg>:<svg viewBox="0 0 35 22" aria-hidden="true">
            {value===12?<path d="M9 11H26" stroke="currentColor" strokeWidth="2"/>:
              <polygon points={tipPoints(value)} fill="currentColor" fillRule="evenodd"
                transform={"translate("+(value<6?(value===3?29:25):value===11?16:10)+" 11) scale(15)"}/>}
          </svg>}
        </span>}/>
    </div>;
  }
  return <div className="arrow-styles">{selector(true)}{selector(false)}</div>;
}
