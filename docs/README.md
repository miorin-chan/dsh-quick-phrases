# 项目文档

- [产品设计](../DESIGN.md)：目标体验、职责边界与可观察验收标准。
- [开发约定](../AGENTS.md)：本仓库开发、测试与发版规则。
- [中文说明](../README.zh.md) · [English README](../README.md)
- [版本记录](../CHANGELOG.md)

## 实现与宿主接口

本插件包含轻量的 Host 配置声明与完整的 Client 交互层：

- **Host（`src/host/index.ts`）**：
  通过 `@deepseek-ai/schemastery` 声明易失 `Config`（全局 `phrases` 列表含 `id`/`icon`/`label`/`text`、
  `appearance` 外观枚举 `'subtle' | 'luminous'` 默认 `'subtle'`，以及 `handoffToWhalePost` 开关），
并通过 `settings.configure({ auto: false }, ctx.fiber)` 停用自动表单。
- **内置图标集（`src/client/icons.ts`）**：内置 12 枚统一 `16×16` 描边开发语境 SVG 路径，
  新增附言时自动挑选未使用的图标；路径数组直接随 `quickPhrases` v1 协议暴露，供伴生呈现插件零拷贝复用。
- **Client 插槽**：
  - `conversation.input.overlay`：
    贴合 `--dsw-radius-panel` 渲染右上圆角弧线与 `24×24px` 极小圆角热区（按 `data-appearance="subtle" | "luminous"`
    切换暗淡中性默认外观或原有微光外观，左键切换展开/收起，右键直达管理弹窗，
    打开 `/` 或 `@` 补全菜单时自动隐藏）；配置就绪但列表为空时带 `data-empty`，悬停用原生 `Tooltip` 提示右键打开设置，
    左右键都打开管理弹窗；独立模式下移入即弹出前 1–4 枚圆形图标气泡，展开期间监听指针坐标并用纯几何函数
    `pointInCornerExitZone()`（`corner-spray.ts`）判定退出范围（覆盖圆角入口外扩与圆角到本次展开峰值扇面外扩 `12px`，
    不放指针拦截遮罩），移出退出范围或窗口即自动收起，左键点击按纯二态切换开/关（悬停刚展开的 `350ms`
    内不误关，触屏与键盘支持点击、外部点击与 `Esc` 切换）。
    若队列已收起时撤销已追加的附言，先展开剩余 `N - 1` 枚气泡，待 `240ms` 后再让复原气泡冒出，
    指针未进入退出范围则在短暂停留（`1500ms`）后自动收起，指针进入退出范围则无缝切回常规退出控制。
    收起时气泡先带 `data-retracting` 滑回弧心再卸载（正在破泡的圆泡留在原位完成破泡）；期间与草稿不可读时（输入法组字、
    发送中）沿用上一次的已生效集合，已点破的气泡不会闪回。
    气泡角度由纯函数 `cornerSpray()`（`corner-spray.ts`）按数量与右侧空位计算；
    空位取输入卡片右缘到视口或最近裁切祖先的距离，弹出前测量一次，气泡浮留期间随面板与窗口尺寸更新。
  - `shell.overlay`：挂载共享的 DSH 原生 `Modal` 管理弹窗，支持选图标、增删改、拖拽与方向键排序，
    并轻标示前 4 条角落项；附言编辑框贴合原生 `Input` 视觉并随内容自动增高（禁用手动拖拽缩放），
    内容为空时按 `Tab`（或点击提示胶囊）直接补全所选图标对应的推荐附言与标签，并支持 `⌘Enter` / `Ctrl+Enter` 快速保存。
  - `plugins.bundle.config`（`view === 'page'`）：使用 `@miorin/dsh-plugin-knobs-ui` 展示已存条数、管理/添加入口、
    「外观」分段切换（低调 / 微光）与「交由浮鲸传信呈现」开关。
- **草稿编辑与撤销复原**
  - 以 `sessionId` 区分角落组件，切换会话时销毁旧组件。
    独立气泡只向自身挂载的输入框写入，卸载后忽略迟到的点击。
  - 只读投影 `[data-composer-input]` DOM 为 detect 坐标，通过 `inputActions.insertText` 单步追加附言，
    保留 `@` 引用、引用块与附件。
    草稿内容决定当前已用的附言 `appliedIds`。
  - 在当前输入卡片监听 `⌘Z`、`Ctrl+Z` 和系统菜单的 `beforeinput`（`historyUndo`）。
    只有撤销确实移除了附言才主动展开气泡。
    手动删除时，已展开的气泡随草稿内容更新。
  - 宿主离开 `sending` / `submitting` 且草稿和附件均已清空时收起气泡。
    ACP 等发送方可直接在 `plain` 阶段清空草稿，未伴随撤销或删除操作的清空也会收起气泡。
- **弱耦合服务协议（`quickPhrases` v1）**：
  通过 `ctx.provide('quickPhrases', service)` 暴露只读配置快照（含 `iconPaths`）、当前活跃输入框快照、`applyPhrase`、
  `openManager` 与 `registerPresenter`（`onSummon()` 可返回 `false` 指示当前无法承接，由发光圆角临时回落独立气泡；
  可选的 `onDismiss()` 收起角落唤出的内容，返回 `false` 表示没有可收起的，左键随即改为唤出）。
  悬停角落唤出伴生插件前，先将该输入框设为活跃目标，即使焦点仍在另一个输入框。
  外部伴生插件（如 `@miorin/dsh-whale-post`）通过 `ctx.inject(['quickPhrases'], ...)` 弱连接即可承接呈现，
  卸载后自动回落为独立圆形气泡。

## 验证命令

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm run check
pnpm pack --dry-run --json
```

在工作区根目录执行骨架与注入校验：

```sh
node tools/new-dsh-plugin/cli.mts --check plugins/dsh-quick-phrases
node tools/dsh-plugin-ts/check-inject.mts plugins/dsh-quick-phrases
```
