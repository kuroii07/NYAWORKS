<p align="center">
  <img src="public/assets/brand/nyaworks-cat-final.svg" width="88" alt="NYAWORKS logo">
</p>

<h1 align="center">NYAWORKS / 喵创</h1>

<p align="center">Adobe After Effects 的 CEP 工具面板，用于批量管理图层、排列画面元素、传递变换属性和调用本地资源。</p>

> 当前版本：`0.1.10` · Windows 开发预览 · 暂未提供正式安装包

[图层工具](planning/07-layer-tools.md) · [版本记录](src/updates/releases.json) · [CEP 开发配置](docs/testing/cep-development-mode.md) · [开发路线](planning/02-roadmap.md)

## 0.1.10 新增属性操作

例如，要让多行字幕使用相同的缩放和不透明度，同时保留各自的位置，可以只复制这两项属性。需要统一调整时，选择链接，之后只改源层即可。

<p align="center">
  <img src="docs/screenshots/layer-properties-0.1.10.png" width="786" alt="左侧为图层页的复制、粘贴和链接入口，右侧为带当前帧数值的属性选择窗口">
</p>

<p align="center"><sub>0.1.10 面板预览 · 图层和数值为模拟数据</sub></p>

1. 在时间轴选中一个未锁定的二维画面层，将播放头移到要取值的帧。
2. 打开 **图层 → 属性操作 → 复制属性**，勾选锚点、位置、缩放、旋转或不透明度，点击复制。面板会优先勾选时间轴上已选的可用属性。
3. 选中一个或多个目标层，按需要选择以下操作。

| 操作 | 写入内容 | 适用场景 |
| --- | --- | --- |
| **粘贴属性** | 写入复制时的数值，可跨合成使用。不会复制关键帧或表达式。 | 一次统一多个图层的样式，之后分别调整 |
| **链接属性** | 在同一合成内，通过图层控制效果和表达式跟随源层。源层改名、调整层序后仍可跟随。 | 由一层控制多层，目标层跟随源层动画 |

**写入前会检查整组选区。** 目标属性已有关键帧或表达式，或选区中有锁定层、三维层、摄像机或灯光时，整批停止。传递位置需先合并位置维度。位置使用图层本地坐标，父级不同的图层可能不会重合。

源属性已启用表达式时可粘贴当前值。建立链接后请保留 `Nya Property Source` 效果及其名称。删除源层后，目标属性会回到链接前的值。重新加载宿主脚本后需重新复制。[查看使用限制与实测记录](planning/07-layer-tools.md)

## 图层页

0.1.10 共 **9 个分类、67 个入口**，包括新建、锚点和对齐九宫格。点击分类标题可折叠，拖动标题可排序。右键工具可加入首页「我的常用」，也可按 `Ctrl / ⌘ + K` 搜索。

| 分类 | 入口数 | 常用操作 |
| --- | ---: | --- |
| 图层管理 | 8 | 批量重命名、高级选择、锁定与反选、定位图层源、打开源文件夹 |
| 标签与显示 | 6 | 设置或随机分配标签色、添加标记、复制图层、独显、显示与隐藏 |
| 排列顺序 | 7 | 上移、下移、反转层序、置顶、置底、按条件排序、移动到指定层 |
| 时间控制 | 6 | 修剪入点与出点、匹配工作区、设置时长、分割、偏移 |
| 变换与关系 | 7 | 指定、串联或解除父级，水平与垂直翻转、图层连线、图层镜像 |
| 空间排列 | 3 | 等距或固定间距分布、网格排列、整圆与圆弧排列 |
| 属性操作 | 3 | 复制、批量粘贴、动态链接 |
| 图层快控 · 新建 | 9 | 文字、纯色、形状、调整层、空对象、摄像机、灯光、预合成、解预合成 |
| 空间快控 | 18 | 锚点九宫格、对齐九宫格 |

### 常用技巧

- **标记**　单击保留当前帧已有标记。按住 Shift 编辑、Alt 批量添加、Ctrl 删除当前帧标记，也可右键选择操作。
- **层序与时间**　排序只交换所选层的位置。移动到指定层支持搜索名称或层号。出点修剪保留当前帧，分割时当前帧归后半段。
- **空间排列**　等距分布至少选择三层，固定间距、网格和环形排列至少选择两层。网格可固定首层或整组居中，环形可保持原朝向或朝外旋转。
- **形状**　单击新建圆角矩形，按住 Alt 创建圆形、Ctrl 创建三角形或多边形、Shift 创建星形。[形状参数与语言支持](docs/testing/layer-localization-ae-test.md)

## 首页、资源与设置

- **首页与搜索**　可编辑工具位、切换布局预设，通过全局搜索按名称、中文拼音或首字母查找工具。
- **本地资源库**　浏览 AE 内置来源和自定义目录，筛选、收藏或双击运行脚本、预设及表达式。[资源使用与测试](docs/testing/resource-command-ae-test.md)
- **界面**　提供极夜青、星云紫、熔金琥珀、翡翠深海、樱夜绯粉五套暗色主题，支持简体中文、繁體中文、English、日本語、한국어。可调节界面密度、亮度、提示与启动页。
- **版本更新**　点击顶部铃铛查看更新历史。下载和安装需手动完成。

<details>
<summary>查看早期首页与设置截图</summary>

<p align="center">
  <img src="docs/screenshots/home-obsidian-cyan.png" width="76%" alt="极夜青主题首页">
</p>
<p align="center">
  <img src="docs/screenshots/settings-general-updates.png" width="48%" alt="常规设置与更新选项">
  <img src="docs/screenshots/whats-new-dialog.png" width="48%" alt="更新说明窗口">
</p>

</details>

## 验证与兼容性

| 验证范围 | 已验证内容 |
| --- | --- |
| 0.1.10 自动化检查 | 150 个测试文件、1,330 项测试通过。类型检查、生产构建、版本校验和 24 项构建产物检查通过。 |
| 浏览器预览 | 在 240、280、300、350、390、420 px 宽度下检查了属性窗口。浏览器预览使用模拟图层。 |
| Windows 中文 AE 2023 · 23.6x62 | 独立合成实测了五项属性复制、批量粘贴和链接、源层改名与换序、保护已有表达式及删除源层后的回退。 |
| Windows AE 2025 | 早期版本已验证部分形状、摄像机和预合成场景。0.1.10 属性操作仍待该版本复测。 |

属性操作的面板端撤销、保存重开及 macOS 兼容性仍待验证。预合成的完整二维父子组场景需专项复测，暂不支持三维裁切。重要工程请先使用副本测试。

[功能与验证清单](docs/current-feature-inventory.md) · [预合成支持范围](docs/testing/precompose-support-matrix.md) · [选择工具](docs/testing/selection-20261223.md) · [摄像机控制器](docs/testing/camera-controller-v3-korean.md) · [AE 2023 面板兼容记录](docs/testing/cep11-distribution-017.md)

## 开发者快速开始

在 Windows 项目根目录安装依赖。只预览界面时，运行以下命令并打开终端显示的本地地址。

```powershell
npm ci
npm run dev
```

需要操作真实合成时，在项目根目录启动 CEP 开发模式。

```powershell
npm run setup:cep
npm run dev:cep
```

开发脚本将 `%APPDATA%\Adobe\CEP\extensions\com.kuroii.nyaworks.panel` 链接到项目的 `dev-extension/`。如果目标位置已有真实文件夹，脚本会拒绝覆盖。启动 AE 后从「窗口 → 扩展」打开 NYAWORKS。

前端更新后点击面板刷新按钮。Host JSX 更新后关闭并重开面板。修改清单或 CEP 权限后重启 AE。[完整配置说明](docs/testing/cep-development-mode.md)

### 构建与测试

| 命令 | 用途 |
| --- | --- |
| `npm run release:check` | 核对版本、五语言更新说明和源码摘要 |
| `npm run build` | 类型检查并构建到 `dist/` |
| `npm run smoke:dist` | 验证构建产物与 CEP 入口 |
| `npm run verify` | 依次执行类型检查、自动化测试、生产构建和产物检查 |

全量测试包含 NyaLauncher 原生产物检查。首次检出仓库若缺少 `outputs/nya-launcher-p1/NyaLauncher.exe`，可先在 Windows PowerShell 中运行 [SDK 配置脚本](scripts/bootstrap-nya-launcher-sdk.ps1) 和 [Launcher 构建脚本](scripts/build-nya-launcher.ps1)。日常面板开发无需启动 Launcher。

### 版本规则

每次交付选用一条命令，传入包含五种语言的更新说明。版本脚本会同步包版本、更新历史、宿主脚本、CEP 清单与 README。普通构建和面板刷新不会递增版本。

| 交付类型 | 命令 | 示例 |
| --- | --- | --- |
| 测试后的修复或优化 | `npm run release:revision -- work/notes.json` | `0.1.10 → 0.1.10.1` |
| 用户确认通过后的下一轮功能 | `npm run release:next -- work/notes.json` | `0.1.10.1 → 0.1.11` |
| 新侧边栏功能页首次交付 | `npm run release:page -- work/notes.json` | `0.1.11 → 0.2.0` |

修订版在面板、历史记录、Host 和 README 中显示四段号。npm 包使用构建标识，例如 `0.1.10+rev.1`，CEP 清单沿用本轮三段号。

## 后续计划

0.1.9 空间排列已通过用户测试。0.1.10 属性操作正在测试，确认后计划在 0.1.11 增加解除链接、重置属性和交换属性。云端资源目录、AI 平台联网和正式 Nya Pie 菜单编辑器尚未交付。

[图层工具计划](planning/07-layer-tools.md) · [侧边栏功能页规划](planning/06-sidebar-feature-pages.md) · [项目路线](planning/02-roadmap.md)
