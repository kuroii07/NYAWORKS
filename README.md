<p align="center">
  <img src="public/assets/brand/nyaworks-cat-final.svg" width="88" alt="NYAWORKS logo">
</p>

<h1 align="center">NYAWORKS / 喵创</h1>

<p align="center">为 Adobe After Effects 打造的高频创作工具合集。</p>

> 当前版本：`0.1.10` · 开发预览；本 README 不提供面向普通用户的正式安装入口。

在「图层 → 属性操作」选一个二维源层，点击「复制属性」勾选当前帧的锚点、位置、缩放、旋转或不透明度。再选目标层，点击「粘贴属性」写入复制时的数值，或在同一合成点击「链接属性」跟随源层。目标属性带关键帧或表达式时会整批停止。[使用范围与测试记录](planning/07-layer-tools.md)

「空间排列」包含空间分布、网格排列和环形排列。「变换与关系」包含动态图层连线和图层镜像。空间分布可将至少三层等距排列，或为两层及以上指定像素间距。点击水平或垂直即可执行。连线可按顺序、放射或闭合跟随锚点。镜像可在合成中心或参考层锚点创建独立或联动副本。

Windows 上的 AE 2023 可使用同一开发目录。旧版若已黑屏，关闭 NYAWORKS 面板后从「窗口 → 扩展」重新打开。

### 版本规则

每轮功能使用三段版本号。交付测试后的修复和优化追加第四段，用户确认通过后才进入下一轮。旧的 alpha 版本保留原编号和更新说明。

| 本次交付 | 发布命令 | 示例 |
| --- | --- | --- |
| 新侧边栏功能页首次交付 | `npm run release:page -- work/notes.json` | `0.1.3 → 0.2.0` |
| 本轮测试修订 | `npm run release:revision -- work/notes.json` | `0.1.9 → 0.1.9.1 → 0.1.9.2` |
| 用户确认通过后新增一轮功能 | `npm run release:next -- work/notes.json` | `0.1.9.2 → 0.1.10` |

每次交付只选一条命令，传入本次的五语言更新说明。版本按整个扩展递增，回到已有页面继续开发时沿用当前版本序列。脚本会同步更新弹窗、包版本、Host、CEP 清单及 README。使用 `npm run release:check` 核对一致性。修订版的界面、历史、Host 与 README 显示四段号，npm 包使用构建标识（如 `0.1.9+rev.1`），CEP 清单保留本轮三段号。刷新面板和普通构建不会递增版本。

<p align="center">
  <img src="docs/screenshots/home-obsidian-cyan.png" width="76%" alt="NYAWORKS 极夜青主题首页的早期界面截图">
</p>

<p align="center"><sub>界面预览拍摄于 2026 年 9 月；工具布局和操作以当前开发扩展及下文状态为准。</sub></p>

## 当前状态

在图层页右键「添加标记」可编辑、批量添加或删除当前帧标记。单击保留已有标记，Shift、Alt、Ctrl 分别对应编辑、批量和删除。「图层排序」支持按名称、入点、出点、标签色、图层类型或随机排列，只交换选中层的位置。

图层页「时间控制」集中提供入点修剪、出点修剪、匹配工作区、图层时长、分割图层及图层偏移。出点修剪保留当前帧，分割时当前帧归后半段。图层时长可输入帧数或秒数，按 Enter 应用到所选图层。

「图层管理」可定位所选图层的项目源或打开源文件夹。「排列顺序 → 移动到指定层」支持按名称或层号查找目标，将所选层依原顺序整体放到目标上方或下方。

在图层页点击分类标题可收起或展开，拖动标题可调整顺序。右键工具选择「添加到首页」，即可在当前布局的「我的常用」中直接调用。详见[图层工具与快捷操作](planning/07-layer-tools.md)。

NYAWORKS 是一个 After Effects CEP 面板：首页和全局搜索共享工具执行链，资源库可调用本地 AE 脚本、预设与表达式。项目处于持续开发阶段，已接入的功能与完成真实 AE 验收的范围并不完全相同。

2026-10-19 状态同步：已交付基线为 `6f4c060`，用户于 10 月 18 日确认当前预合成和解预合成正常。四形状、摄像机及调整层原验收记录保留。本轮按批准的 **1–2 → 3–4 → 5–6 → 7** 顺序推进，先实现完整 2D 父子组操作；新候选待 AE 复测，3D 裁切仍未支持。当前边界见[支持清单](docs/testing/precompose-support-matrix.md)，操作见[第一批复测页](docs/testing/precompose-hierarchy-20261019.md)。

2026-12-23 已接入图层选择、自定义九宫格和 Banner 选择助手，待真实合成验收。见[选择工具使用与复测](docs/testing/selection-20261223.md)。

## 现在可以做什么

| 功能 | 当前范围 | 验证状态 |
| --- | --- | --- |
| 锚点九宫格 | 单选、多选分别调整各图层锚点并补偿画面位置。 | 基础场景有真实 AE 测试反馈；带关键帧/表达式的目标属性不做高级改写。[检查表](docs/testing/anchor-action-ae-test.md) |
| 对齐九宫格 | 单选默认对齐合成，多选默认对齐联合选区；多选 Alt/Option 或 Shift 强制合成。支持 2D/3D 路径与三个文字段落动作。 | 用户已测试常用 2D/3D、父子级及段落场景；完整逐项记录仍待补。[检查表](docs/testing/alignment-action-ae-test.md) |
| 新建图层九宫格 | 文字、纯色、形状、调整层、空对象、摄像机控制器、灯光、预合成、解预合成九个 Action。 | 文字编辑器、四形状、调整层和当前预合成/解预合成已有用户验收；空对象和摄像机当前正常。完整父子组裁切是本批候选；灯光与通用边界仍按[收尾清单](docs/testing/core-tools-closeout-20261016.md)补验。 |
| 圆角矩形伪效果 | 普通点击新建圆角矩形使用 `rounded-rectangle-zh-CN.ffx`；支持总圆角、四角分离、填充与描边样式控制。 | Windows AE 2025 已验证创建、调参、关键帧、效果重命名、Undo、复制及保存重开；其他 AE/系统版本仍待验证。[记录](docs/testing/rounded-rectangle-pseudo-effect-ae-test.md) |
| 圆形、三角形与星形 | Alt 圆形、Ctrl 三角形/多边形、Shift 星形，各自使用独立伪效果；四形状描边范围一致。 | 四形状创建、当前参数和五语言显示已获用户确认；日文/韩文形状使用本地化对象名与英文参数。[语言记录](docs/testing/layer-localization-ae-test.md) |
| 摄像机控制器 v3 | 35mm 摄像机与 3D 控制空对象；六组 15 项参数，包括零中心位置偏移、目标、自动移动、镜头、对焦和抖动。 | 简中、繁中、英文、日文当前使用正常，韩语创建及调参通过；韩语对象名配英文参数并明确提示。完整参数矩阵、关键帧、复制、Undo/Redo 和保存重开仍待专项确认。[记录](docs/testing/camera-controller-v3-korean.md) |
| 本地资源库 | 浏览当前 AE 内置来源及自定义目录；双击执行脚本、预设、表达式，支持筛选、收藏和最近使用。 | 相关目录扫描与执行路径有真实 AE 测试反馈，完整矩阵见[检查表](docs/testing/resource-command-ae-test.md)。 |

详细的首页、搜索、设置、资源命令和实验能力见[当前功能清单](docs/current-feature-inventory.md)。云端资源目录、AI 平台正式联网以及正式 Nya Pie UI 均未完成，不应视为可用功能。

## 主题与语言

提供极夜青（默认）、星云紫、熔金琥珀、翡翠深海、樱夜绯粉五套暗色主题，以及简体中文（默认）、繁體中文、English、日本語、한국어五种界面语言。首页布局可编辑，支持工具位调整与布局预设；常规设置包含界面密度、亮度、提示与启动页等选项。

## 界面截图

以下为仓库保留的早期开发界面记录，不代表所有功能现已通过 AE 宿主验收；实际交互和验证边界见上表及[功能清单](docs/current-feature-inventory.md)。

<p align="center">
  <img src="docs/screenshots/settings-general-updates.png" width="48%" alt="NYAWORKS 常规设置与更新选项">
  <img src="docs/screenshots/settings-ai.png" width="48%" alt="NYAWORKS AI 设置页预览">
</p>

<p align="center">
  <img src="docs/screenshots/whats-new-dialog.png" width="48%" alt="NYAWORKS 本次更新窗口">
  <img src="docs/screenshots/update-available-dialog.png" width="48%" alt="NYAWORKS 发现新版本窗口">
</p>

AI 设置页可管理连接和生成偏好，但正式 CEP 安全存储与真实平台联网仍待接入和验收；更新窗口目前只引导至安全下载页，不会在扩展内自动安装。

## 开发路线

- 已接入锚点、对齐、新建图层、选择四套共享 Action 九宫格和本地资源库；继续逐项补齐真实 AE 宿主验收。
- 共享伪效果加载、四种形状和摄像机控制器已接入；已确认的参数、资源和创建行为作为稳定基线保留。下一步验证选择九宫格与已开发的新建功能，保留预合成专项计划。Nya Pie P0/P1 仍为技术验证，正式 Pie UI 与编辑器尚未开始。
- 后续功能与待验收条目分别记录在[核心工具优先路线](planning/05-core-tools-priority-roadmap.md)和[开发路线](planning/02-roadmap.md)，不以浏览器测试代替 AE 结果。

## 开发者快速开始

在 Windows 和项目根目录执行：

```powershell
npm ci
npm run setup:cep
npm run dev:cep
```

`setup:cep` 会将 `%APPDATA%\Adobe\CEP\extensions\com.kuroii.nyaworks.panel` 链接到本项目的 `dev-extension/`；如该位置已有真实文件夹，脚本会拒绝覆盖。`dev:cep` 持续构建开发扩展。前端改动可在 AE 面板内刷新；Host JSX 改动建议关闭并重开面板，manifest 或 CEP 权限改动需要重启 AE。完整步骤与浏览器预览区别见[CEP 开发模式](docs/testing/cep-development-mode.md)。

本地验证与生产构建：

```powershell
npm run verify
```

`verify` 会执行类型检查、自动化测试、生产构建与 `dist` 冒烟检查；这些结果不等于真实 AE 宿主验收。`dist/` 是构建产物，不是当前公开的正式安装包。日常功能只在同一个 NYAWORKS 开发扩展内测试，不为每项功能单独打包。

## 兼容与发布边界

当前有 Windows AE 2025 的局部宿主验证；其他 AE 版本、macOS、不同语言环境及复杂工程仍需按功能分别验证。CEP manifest 的宿主版本范围不代表所有版本都已经通过测试。重要工程请先使用副本测试，尤其是伪效果、预合成与解预合成。已创建的旧图层不会因扩展更新而自动迁移。

## 文档导航

- [当前功能与验证边界](docs/current-feature-inventory.md)：比首页更细的模块清单及状态。
- [本轮收尾清单](docs/testing/core-tools-closeout-20261016.md)：已通过范围、可复现的本地检查和剩余 AE 手动验收。
- [核心工具优先路线](planning/05-core-tools-priority-roadmap.md)与[开发路线](planning/02-roadmap.md)：下一步工作及待验收项目。
- [伪效果系统设计](docs/superpowers/specs/2026-10-08-pseudo-effect-system-design.md)：模板身份、生成、加载和兼容规则。
- [CEP 开发模式](docs/testing/cep-development-mode.md)：开发链接、刷新和构建。

项目源码位于 `src/`（React 面板）与 `public/host/`（AE ExtendScript）；`public/CSXS/` 为扩展清单，`tests/` 为自动化测试，`docs/` 为设计和 AE 验收记录。`release/` 的已有目录仅作为历史阶段快照，不代表当前正式发布。
