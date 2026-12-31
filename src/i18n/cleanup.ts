import type { LocalizedActionText } from "../actions/types";
import type { CleanupKey } from "../actions/cleanup";
const t=(zhCN:string,zhTW:string,en:string,ja:string,ko:string):LocalizedActionText=>({zhCN,zhTW,en,ja,ko});
export const cleanupLabels={
  removeEffects:t("删除效果","刪除效果","Remove effects","エフェクト削除","효과 삭제"),
  removeKeys:t("删除关键帧","刪除關鍵影格","Remove keys","キー削除","키프레임 삭제"),
  removeMasks:t("删除蒙版","刪除遮色片","Remove masks","マスク削除","마스크 삭제"),
  removeMarkers:t("删除标记","刪除標記","Remove markers","マーカー削除","마커 삭제"),
  resetTransforms:t("重置变换","重設變形","Reset transforms","変形をリセット","변형 재설정"),
  batchCleanup:t("批量清理","批次清理","Batch cleanup","一括整理","일괄 정리")
} satisfies Record<CleanupKey,LocalizedActionText>;
export const cleanupHints={
  removeEffects:t("直接移除所选图层的全部效果及内部动画，引用它们的表达式可能失效。","移除所選圖層的所有效果，保留已安裝的外掛。","Remove all effects on selected layers. Installed plug-ins stay intact.","選択レイヤーの全エフェクトを削除。プラグインは残ります。","선택한 레이어의 모든 효과를 제거합니다. 플러그인은 유지됩니다."),
  removeKeys:t("直接删除所选图层全部支持的关键帧，保留当前帧的表达式前数值。Shift + 单击可指定范围。","直接刪除所選圖層支援的所有關鍵影格，保留目前影格套用運算式前的值。Shift + 按一下可選範圍。","Remove all supported keys on selected layers and keep current pre-expression values. Shift+click for scope.","選択レイヤーの対応キーを全削除。現在の式適用前の値を保持。Shift＋クリックで範囲指定。","선택 레이어에서 지원하는 모든 키를 삭제하고 현재 표현식 적용 전 값을 유지합니다. Shift+클릭으로 범위를 선택합니다."),
  removeMasks:t("直接删除所选图层的全部未锁定蒙版，包含内部动画。","直接刪除所選圖層所有未鎖定的遮色片及內部動畫。","Remove all unlocked masks and their animation on selected layers.","選択レイヤーのロックされていない全マスクと内部のアニメーションを削除。","선택한 레이어에서 잠기지 않은 모든 마스크와 내부 애니메이션을 삭제합니다."),
  removeMarkers:t("仅删除所选图层的标记，保留合成标记。","僅刪除所選圖層的標記，保留合成標記。","Remove layer markers only. Composition markers stay intact.","レイヤーマーカーのみ削除。コンポマーカーは保持。","레이어 마커만 삭제합니다. 컴포지션 마커는 유지됩니다."),
  resetTransforms:t("仅重置二维图层的静态变换，跳过带键、表达式或分离的位置。","僅重設二維圖層的靜態變形，略過關鍵影格、運算式及已分離的位置。","Static 2D transforms only. Skips keyed properties, expressions and separated position.","2D の静的な変形のみ。キー、式、次元を分割した位置は除外。","2D의 정적 변형만 재설정합니다. 키, 표현식, 분리된 위치는 제외합니다."),
  batchCleanup:t("按类别清理所选图层，保留图层和素材。","按類別清理所選圖層，保留圖層與素材。","Clean selected layers by category. Layers and footage stay intact.","選択レイヤーを項目別に整理。レイヤーと素材は保持。","항목별로 정리합니다. 레이어와 소스는 유지됩니다.")
} satisfies Record<CleanupKey,LocalizedActionText>;
export const categories=[
  t("效果","效果","Effects","エフェクト","효과"),t("关键帧","關鍵影格","Keys","キー","키프레임"),
  t("蒙版","遮色片","Masks","マスク","마스크"),t("图层标记","圖層標記","Layer markers","マーカー","레이어 마커"),
  t("变换复位","重設變形","Reset transforms","変形リセット","변형 재설정"),t("表达式","運算式","Expressions","式","표현식")
];
export const cleanupText={
  selected:t("仅选中的键","僅所選影格","Selected keys","選択キー","선택한 키"),
  whole:t("所选属性全部键","所選屬性全部影格","All on selected properties","選択プロパティの全キー","선택한 속성의 모든 키"),
  locked:t("已锁定","已鎖定","Locked","ロック中","잠김"),
  skipped:t("跳过 {n} 项","略過 {n} 項","Skipped {n}","{n} 件除外","{n}개 제외"),
  empty:t("无可清理项","無可清理項","Nothing to change","対象なし","대상 없음"),
  choose:t("选择上方类别，逐层预览清理范围。","選擇上方類別，逐層預覽清理範圍。","Choose categories to preview each layer.","項目を選択してレイヤーごとに確認。","항목을 선택해 레이어별로 미리 보세요."),
  affected:t("影响 {n} 项","影響 {n} 項","{n} changes","対象 {n} 件","대상 {n}개"),
  shortcut:t("单击直接处理所选图层 · Shift + 单击预览","按一下直接處理所選圖層 · Shift + 按一下預覽","Click to act on selected layers · Shift+click to preview","選択レイヤーに即実行 · Shift＋クリックでプレビュー","선택 레이어에 바로 적용 · Shift+클릭으로 미리 보기"),
  layers:t("所选图层全部键","所選圖層全部影格","All on selected layers","選択レイヤーの全キー","선택 레이어의 모든 키"),
  keyNote:t("删完某个属性的键后，保留当前帧应用表达式前的值。","刪完某個屬性的影格後，保留目前影格套用運算式前的值。","Removing the last key keeps the current pre-expression value.","全キーの削除後は、現在の式適用前の値を保持します。","마지막 키를 삭제하면 현재 표현식 적용 전 값이 유지됩니다."),
  apply:t("执行清理","執行清理","Clean up","実行","정리"),
  done:t("已处理 {n} 项，可在 AE 中撤销","已處理 {n} 項，可在 AE 復原","{n} changes. Undo in AE.","{n} 件を処理。AE で取り消せます。","{n}개 처리됨. AE에서 실행 취소할 수 있습니다."),
  warning:t("效果或蒙版内的动画会一并删除，引用它们的表达式可能失效。","效果或遮色片內的動畫會一併刪除，相關運算式可能失效。","Nested animation is removed too. Expressions referencing these items may break.","内部のアニメーションも削除され、参照する式が無効になる場合があります。","내부 애니메이션도 삭제되며 참조하는 표현식이 손상될 수 있습니다."),
  allKeys:t("清除所选图层全部支持的键，保留当前帧的表达式前数值。","清除所選圖層支援的所有影格，保留目前影格套用運算式前的值。","All supported keys on selected layers. Keeps the current pre-expression value.","選択レイヤーの対応キーを全削除。現在の式適用前の値を保持。","선택한 레이어에서 지원하는 모든 키를 삭제하고 현재 표현식 적용 전 값을 유지합니다."),
  failed:t("无法完整读取清理范围，未作修改","無法完整讀取清理範圍，未修改","Preview failed. Nothing changed.","プレビュー失敗。変更はありません。","미리 보기 실패. 변경 사항이 없습니다.")
};
