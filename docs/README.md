# 项目文档

- [产品设计](../DESIGN.md)：目标体验、职责边界与可观察验收标准。
- [开发约定](../AGENTS.local.md)：本仓库开发、测试与发版规则。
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
    若队列已收起时经 `⌘Z` 撤销已追加附言，先展开剩余 `N - 1` 枚气泡，待 `240ms` 后再让复原气泡冒出，
    指针未进入退出范围则在短暂停留（`1500ms`）后自动收起，指针进入退出范围则无缝切回常规退出控制。
    发送以输入框 `phase` 判定：离开 `sending` / `submitting` 时草稿与附件均已清空才算宿主已接受，
    发送清空或切换会话不会误触发撤销复原展示。
    收起时气泡先带 `data-retracting` 滑回弧心再卸载（正在破泡的圆泡留在原位完成破泡）；期间与草稿不可读时（输入法组字、
    发送中）沿用上一次的已生效集合，已点破的气泡不会闪回。
    气泡角度由纯函数 `cornerSpray()`（`corner-spray.ts`）按数量与右侧空位计算；
    空位取输入卡片右缘到视口或最近裁切祖先的距离，弹出前测量一次，气泡浮留期间随面板与窗口尺寸更新。
  - `shell.overlay`：挂载共享的 DSH 原生 `Modal` 管理弹窗，支持选图标、增删改、拖拽与方向键排序，
    并轻标示前 4 条角落项；附言编辑框贴合原生 `Input` 视觉并随内容自动增高（禁用手动拖拽缩放），
    内容为空时按 `Tab`（或点击提示胶囊）直接补全所选图标对应的推荐附言与标签，并支持 `⌘Enter` / `Ctrl+Enter` 快速保存。
  - `plugins.bundle.config`（`view === 'page'`）：使用 `@miorin/dsh-plugin-knobs-ui` 展示已存条数、管理/添加入口、
    「外观」分段切换（低调 / 微光）与「交由浮鲸传信呈现」开关。
- **草稿编辑与撤销复原**：只读投影 `[data-composer-input]` DOM 为 detect 坐标（与 `dsh-draft-glossary` 同源策略），
  通过 `inputActions.insertText` 单步追加附言以保留 `@` 引用、引用块与 `⌘Z` 撤销；
  已破泡状态直接由草稿 `appliedIds` 派生，按 `⌘Z` 撤销后对应圆泡零额外状态自然复原。
- **弱耦合服务协议（`quickPhrases` v1）**：
  通过 `ctx.provide('quickPhrases', service)` 暴露只读配置快照（含 `iconPaths`）、当前活跃输入框快照、`applyPhrase`、
  `openManager` 与 `registerPresenter`（`onSummon()` 可返回 `false` 指示当前无法承接，由发光圆角临时回落独立气泡；
  可选的 `onDismiss()` 收起角落唤出的内容，返回 `false` 表示没有可收起的，左键随即改为唤出）。
  外部伴生插件（如 `@miorin/dsh-whale-post`）通过 `ctx.inject(['quickPhrases'], ...)` 弱连接即可承接呈现，
  卸载后自动回落为独立圆形气泡。

## 验证命令

```sh
pnpm install --frozen-lockfile
npm test
npm run check
npm pack --dry-run --json
```

在工作区根目录执行骨架与注入校验：

```sh
node tools/new-dsh-plugin/cli.mts --check plugins/dsh-quick-phrases
node tools/dsh-plugin-ts/check-inject.mts plugins/dsh-quick-phrases
```
