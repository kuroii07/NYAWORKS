# Precompose Hierarchy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 完成批准的第一批 1–2：建立当前支持清单，支持完整 2D 父子组的预合成、裁切和解开。

**Architecture:** 继续使用 UI → Action Service → Bridge → Host。Host 在移动图层前检查父子关联两端；裁切专用计算逐级叠加二维变换。沿用现有根层偏移和稳定 ID 解开路径，不拆分整个 Host 文件。

**Tech Stack:** React/TypeScript、ExtendScript ES3、Vitest、CEP。

**Spec:** `docs/superpowers/specs/2026-10-19-precompose-workflow.md`。用户已批准执行；采用当前会话直接实现，不重复请求计划批准。

## Global Constraints

- 本轮不启动或操作 AE，不执行原生或渲染探针，不保存或关闭用户工程。
- 保留四形状、摄像机 Catalog/FFX 及既定参数。
- 普通/Alt/Ctrl/Shift 含义不改变；3D 裁切留给第 3–4 批。
- 复用当前工作树和 CEP 安装链接；用户复测确认后提交推送。

## Review Focus

- 选中父层却漏选其子层：原合成不得留下断开的关联；Task 1 添加四种入口测试。
- 多级父层旋转和非均匀/负缩放：应保留完整二维坐标，不将每一级边界框提前合并；Task 2 测试已知角点。
- Null 在内容外、或时间范围与子层不同：只作为变换控制，不能扩大或漏算内容；Task 2 测试。
- 父子组裁切再解开：局部关键帧、父级、效果、堆叠和非零入点全部恢复；Task 2 往返测试。
- 自动朝向/变换表达式/失败中途：不得误算边界或留下临时层；Task 2 预拒绝与既有解开回滚测试。

### Task 1: 父子组预检与五语言反馈

**Files:** `public/host/index.jsx`、`src/actions/layerFeedback.ts`、`src/i18n/types.ts`、`src/i18n/translations.ts`、`tests/layerNativeSemantics.test.js`、`tests/layerFeedback.test.ts`。

**Interfaces:** 新增 `validatePrecomposeHierarchy(context, modifier)` 返回现有 `{ok, reason?, detail?}`；不完整组使用 `precomp-incomplete-parent-group`，Ctrl 沿用 `precomp-individual-dependency`。

- [x] 添加普通/Shift/Alt 漏选父层或子层的拒绝测试；断言 `comp.calls.length === 0`、图层/选择/父级不变；Ctrl 只选父层也拒绝。
- [x] 运行两个专项测试，记录预期失败。
- [x] 实现稳定 ID 的选择成员判断、祖先检查、未选子层反向检查，并接入五语言反馈。
- [x] 相同测试通过；记录结果，提交留到用户 AE 复测确认后。

### Task 2: 完整 2D 父子组裁切与往返

**Files:** `public/host/index.jsx`、`tests/layerNativeSemantics.test.js`、`src/dev/cepDevTools.ts`。

**Interfaces:** 裁切专用 `cropHierarchyCompPoints(layer, points, time)` 返回四个合成坐标点或 `null`；只供 `readCreationCompBounds(..., true)` 的父级路径调用。`selectionAnimationBounds(context)` 跳过 Null 几何，保留时间和 24000 次采样上限。

- [x] 添加多级父级、90° 旋转、负缩放、Null、分离 X/Y、父层动画超出自身入出点、普通/Shift/Alt 往返测试。
- [x] 用固定角点与原始关键帧快照验证：裁切尺寸正确，只有根层平移；解开后名字、顺序、局部属性、关键帧和父级恢复。
- [x] 运行专项测试看到旧实现拒绝完整父子组或算错 Null 边界。
- [x] 实现逐级锚点→缩放→旋转→位置变换；新增场景事前拒绝无法表示的朝向/表达式/锁定/遮罩；3D 限制不变。
- [x] 相关 Host、反馈、首页、Bridge、版本契约测试通过；版本更新为 `precompose-hierarchy-host-20261019-1`。

### Task 3: 清单、交付与第一批验收

**Files:** 新建 `docs/testing/precompose-support-matrix.md`、`docs/testing/precompose-hierarchy-20261019.md`；同步 README、功能清单、两份路线和收尾入口。

- [x] 区分 6f4c060 已验收范围、本次候选范围及 3–4/5–6/7 尚未开发内容，保留旧历史记录。
- [x] 运行类型/生产构建、23 项产物检查、开发构建；核对 18 份 Host/Catalog/FFX 在四处一致，Catalog/FFX 保持基线字节。
- [x] 检查本次全部差异与第一批规格，完成最终代码审查；修复重要问题并定向复测。
- [x] 更新既有扩展并提供短复测表：完整 Null 父子组、带动画父子组、多级变换组、漏选两端拒绝、解开与 Undo。

## 执行记录

记录保存在 `work/precompose-hierarchy-20261019/progress.md`，本地验证与用户 AE 验收分开。提交推送和下一批开始以第一批用户复测结果为依据。

本地完成记录（2026-10-19）：相关回归 13 文件 / 462 项通过；最终复核两处问题修复后 4 文件 / 112 项通过。两次构建及 23 项产物检查通过，18 文件四处一致，17 份资产保持基线；独立审查服务断流，作者复核已完成。上述勾选仅代表本地实现与交付完成，H01–H09 实机验收、提交推送及下一批仍待用户反馈。
