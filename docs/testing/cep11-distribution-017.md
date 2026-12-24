# NYAWORKS 0.1.7 验证记录

2026-12-24，Windows 中文环境。AE 2023 23.6 使用 CEP 11 和 Chromium 88，AE 2025 25.6 的本机运行库为 Chromium 99。

- 本机 .js 关联未提供 Content Type。使用独立 Chromium 88 以 file:// 加载 0.1.6，模块脚本因 MIME 为空被拒绝，根节点为空。CEP 日志本身没有提供脚本异常堆栈。
- 由 Vite 为四个入口分别生成独立的 defer 经典脚本。Chromium 88 中等待页面加载和 React 渲染后，主界面、文字编辑、批量重命名和 Nya Pie 均出现各自的根组件。构建检查会校验四个入口的脚本引用及经典脚本语法。
- AE 2023 通过窗口菜单打开 NYAWORKS，实机确认品牌区、搜索框、侧栏、Banner 和九宫格正常显示。未在用户工程执行图层写入。面板内刷新、其他三个窗口的真实宿主交互、AE 2025 新包、macOS 仍需复测。
- 空间分布的模拟宿主测试覆盖二维父级、分离维度、关键帧整体平移、写入失败恢复、选区与播放头校验。模拟面板检查了 240、340、420 px 宽度。真实图层验收步骤见 planning/07-layer-tools.md。
- 类型检查、生产构建、smoke:dist、release:check 通过。全量测试 1310 项通过，1 项失败，缺少独立启动器 outputs/nya-launcher-p1/NyaLauncher.exe。旧版同项也失败。
