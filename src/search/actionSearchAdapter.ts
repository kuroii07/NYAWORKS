import type { ActionRegistry } from "../actions/registry";
import type { LocalizedActionText } from "../actions/types";
import type { GlobalSearchItem } from "./types";

type SearchLanguage = keyof LocalizedActionText;

const LAYER_ALIASES: Record<string, string[]> = {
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
