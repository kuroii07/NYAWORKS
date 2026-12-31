import type { ActionRegistry } from "../actions/registry";
import type { LocalizedActionText } from "../actions/types";
import type { GlobalSearchItem } from "./types";

type SearchLanguage = keyof LocalizedActionText;

const LAYER_ALIASES: Record<string, string[]> = {
  "layer.precomposeSelected":["逐层预合成","裁切预合成","保留完整时长","打包"],
  "layer.unprecomposeSelected":["拆包","解除预合成"],
  "composition.compUsage":["查找引用","被谁使用","引用位置","used in","find uses"],
  "composition.sameSourceLayers":["同一预合成","选择实例","相同来源","same source"],
  "composition.compOptions":["同步设置","同步合成设置","复制合成参数","匹配规格","同步設定","sync settings","設定を同期","설정 동기화","起始时间码","起始帧","时间尺归零","起始時間碼","開始タイムコード","시작 시간 코드","start timecode","start frame","合成设置","批量参数","背景色","快门角度","快门相位","运动模糊","帧混合","保留帧率","保留分辨率","motion blur","frame blending","shutter"],
  "composition.trimWorkArea":["修剪合成","截取片段","只保留工作区","trim comp to work area"],
  "composition.endToLayers":["时长匹配选层","去尾","裁到出点","match duration to layers"],
  "composition.workFromKeys":["关键帧范围","预览动效","选关键帧设工作区","work area to keys"],
  "composition.compGuides":["中心线","九宫格","黄金分割","安全边距","等分线","3D透视","螺旋线","电影遮幅","guides","grid","safe","margins"],
  "composition.compExport":["合成转工程","导出合成","精简工程","收集素材","导出项目","AEP","collect files","export project","reduce project"],
  "composition.compFps":["FPS","帧速率","帧率","frame rate","framerate"],
  "composition.compSize":["横转竖","竖版","方版","画布大小","比例","直式","resize comp","comp size","portrait","square"],
  "composition.autoCrop":["自动裁切","去透明边","自动裁剪","自動裁切","auto crop","autocrop"],
  "composition.duplicateComp":["深度复制","独立复制","独立副本","深度複製","獨立複製","deep duplicate","independent copy"],
  "composition.compDuration":["批量改时长","增减帧"],
  "layer.tools.mirrorLayers": ["镜像轴偏移","鏡像軸偏移","mirror axis offset","ミラー軸","미러 축","镜像副本","联动镜像","左右镜像","上下镜像","對稱複製","連動鏡像","linked mirror","mirror layers","連動ミラー","연동 미러"],
  "layer.tools.connectLayers": ["动态连线","锚点连线","放射连线","闭合连线","連線設定","connect layers","radial lines","レイヤー接続","레이어 연결"],
  "layer.tools.offset": ["图层错帧", "图层错位", "圖層錯幀", "对齐开始", "对齐结束", "等距偏移", "随机偏移", "首尾接续", "stagger layers", "sequence layers"],
  "layer.tools.addMarker": ["图层标记", "圖層標記", "layer marker", "批量标记", "自动编号", "复制标记", "batch markers", "copy markers", "自動編號", "自動連番", "자동 번호"],
  "layer.tools.sortLayers": ["按编号排序","数字排序","按时长排序","按源名称排序","排序预览","依編號排序","依長度排序","來源名稱","sort by number","sort by duration","sort by source","番号順","長さ順","ソース名","번호순","길이순","소스 이름","按标签排序","按类型排序","随机排列","随机排序","按標籤排序","按類型排序","隨機排列","sort by label","sort by type","shuffle layers","シャッフル","무작위 정렬"],
  "layer.tools.randomLabel": ["随机标签颜色", "隨機標籤顏色", "random label colors"],
  "layer.tools.duplicateLayer": ["图层复制", "圖層複製"],
  "layer.tools.soloLayers": ["切换独显", "切換獨顯", "独显图层", "按标签色独显", "toggle solo"],
  "layer.tools.linkParent": ["父子级关系", "建立父子链接", "父子關係", "parenting"],
  "layer.tools.reverseOrder": ["图层顺序反转", "圖層順序反轉"],
  "layer.tools.toTop": ["图层移动到顶部", "置顶", "置頂"],
  "layer.tools.toBottom": ["图层移动到底部", "置底"]
};

const ANCHOR_TERMS: LocalizedActionText = {
  zhCN: "锚点",
  zhTW: "錨點",
  en: "anchor",
  ja: "アンカー",
  ko: "앵커"
};

export function buildActionSearchItems(
  registry: ActionRegistry,
  language: SearchLanguage
): GlobalSearchItem[] {
  return registry.list()
    .filter((definition) => !definition.id.startsWith("p0."))
    .map((definition, index) => {
    const title = definition.title[language];
    const description = definition.description?.[language] ?? "";
    const directionalAliases = definition.execute.command === "setAnchorPoint"
      ? (Object.keys(ANCHOR_TERMS) as SearchLanguage[]).map(
          (key) => `${ANCHOR_TERMS[key]} ${definition.title[key]}`
        )
      : [];
    const aliases = [
      definition.id,
      definition.execute.command,
      ...Object.values(definition.title),
      ...Object.values(definition.description ?? {}),
      ...(LAYER_ALIASES[definition.id] ?? []),
      ...directionalAliases
    ];
    return {
      id: `action:${definition.id}`,
      kind: "tool",
      name: title,
      aliases,
      searchableText: [definition.id, title, description, ...aliases].join(" "),
      iconKey: definition.icon,
      action: "execute-action",
      actionId: definition.id,
      requiresHost: definition.requirements.includes("host"),
      order: 500 + index,
      displaySuffix: description
    };
  });
}
