import type { LocalizedActionText } from "../actions/types";

function t(zhCN:string, zhTW:string, en:string, ja:string, ko:string):LocalizedActionText {
  return {zhCN, zhTW, en, ja, ko};
}

export const layerPageCopy = {
  drag:t("拖动排序 · 单击折叠或展开","拖曳排序 · 點擊收合或展開","Drag to reorder · Click to toggle","ドラッグで並べ替え · クリックで開閉","드래그하여 정렬 · 클릭하여 접기/펼치기"),
  pin:t("添加到首页","加入首頁","Add to Home","ホームに追加","홈에 추가"),
  unpin:t("从常用移除","從常用移除","Unpin from Home","お気に入りから削除","즐겨찾기에서 제거"),
  pinned:t("已添加到首页「我的常用」","已加入首頁「我的常用」","Added to Home favorites","ホームのお気に入りに追加しました","홈 즐겨찾기에 추가했습니다"),
  unpinned:t("已从首页常用移除","已從首頁常用移除","Removed from Home favorites","ホームのお気に入りから削除しました","홈 즐겨찾기에서 제거했습니다"),
  rename:t("批量重命名","批次重新命名","Batch rename","一括リネーム","일괄 이름 변경"),
  subtitle:t("图层改名、替换与编号","圖層改名、取代與編號","Rename and number layers","レイヤー名の置換と連番","레이어 이름 바꾸기 및 번호 매기기"),
  manage:t("图层管理","圖層管理","Manage layers","レイヤー管理","레이어 관리"),
  create:t("新建图层","新增圖層","Create layers","レイヤー作成","레이어 만들기"),
  spatial:t("锚点与对齐","錨點與對齊","Anchor & align","アンカーと整列","기준점 및 정렬"),
  selected:t("已选 {n} 层","已選 {n} 層","{n} selected","{n} 件選択","{n}개 선택"),
  empty:t("请在时间轴选择可编辑图层，再刷新。","請在時間軸選取可編輯圖層，再重新整理。","Select unlocked layers, then refresh.","編集可能なレイヤーを選択し、更新してください。","잠기지 않은 레이어를 선택하고 새로 고치세요."),
  refresh:t("刷新选区","重新整理選取範圍","Refresh selection","選択を更新","선택 새로 고침"),
  base:t("统一名称","統一名稱","Base name","共通名","공통 이름"),
  keep:t("留空保留原名","留空保留原名","Blank keeps original","空欄で元の名前を維持","비워 두면 원래 이름 유지"),
  prefix:t("前缀","前綴","Prefix","接頭辞","접두사"),
  suffix:t("后缀","後綴","Suffix","接尾辞","접미사"),
  find:t("查找","尋找","Find","検索","찾기"),
  replace:t("替换为","取代為","Replace with","置換後","바꿀 내용"),
  number:t("连续编号","連續編號","Numbering","連番","연속 번호"),
  start:t("起始","起始","Start","開始","시작"),
  step:t("步长","間隔","Step","増分","간격"),
  digits:t("位数","位數","Digits","桁数","자릿수"),
  reverse:t("从下往上","由下往上","Bottom up","下から上","아래에서 위로"),
  preview:t("原名 → 新名","原名 → 新名","Original → New","変更前 → 変更後","기존 → 변경"),
  apply:t("确认改名 · {n}","確認改名 · {n}","Rename · {n}","変更 · {n}","변경 · {n}"),
  invalid:t("请检查空名、控制字符或编号参数。","請檢查空白名稱、控制字元或編號。","Check empty names, control characters or numbering.","空の名前、制御文字、連番を確認してください。","빈 이름, 제어 문자 또는 번호를 확인하세요."),
  duplicate:t("存在重名，仍要继续","有重複名稱，仍要繼續","Allow duplicate names","同名を許可する","중복 이름 허용"),
  note:t("仅改图层名。按名称引用图层的表达式可能受影响。","只改圖層名。依名稱參照的運算式可能受影響。","Only layer names change. Check expressions that reference names.","レイヤー名のみ変更。名前を参照する式にご注意ください。","레이어 이름만 변경합니다. 이름을 참조하는 표현식을 확인하세요."),
  stale:t("时间轴已变，请刷新选区并重新核对。","時間軸已變，請重新整理後再核對。","Timeline changed. Refresh and review again.","タイムラインが変わりました。更新して再確認してください。","타임라인이 변경되었습니다. 새로 고쳐 다시 확인하세요."),
  failed:t("改名失败，请检查时间轴后刷新。","改名失敗，請檢查時間軸後重新整理。","Rename failed. Check the timeline and refresh.","変更失敗。タイムラインを確認して更新してください。","변경 실패. 타임라인을 확인하고 새로 고치세요."),
  partial:t("部分图层未能恢复，请立即在 AE 撤销。","部分圖層無法還原，請立即在 AE 復原。","Some names could not be restored. Undo in AE now.","一部復元できません。AE で取り消してください。","일부 이름 복원 실패. AE에서 즉시 실행 취소하세요."),
  success:t("已重命名 {n} 层","已重新命名 {n} 層","Renamed {n} layers","{n} 件を変更しました","레이어 {n}개 변경 완료")
};
