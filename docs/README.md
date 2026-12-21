# 项目文档

- [产品设计](../DESIGN.md)：目标体验、职责边界与可观察验收标准。
- [开发约定](../AGENTS.local.md)：本仓库开发、测试与发版规则。
- [中文说明](../README.zh.md) · [English README](../README.md)
- [版本记录](../CHANGELOG.md)

## 实现与宿主接口

本插件包含轻量的 Host 配置声明与完整的 Client 交互层：

- **Host（`src/host/index.ts`）**：
  通过 `@deepseek-ai/schemastery` 声明易失 `Config`（全局 `phrases` 列表与 `handoffToWhalePost` 开关），
  并通过 `settings.configure({ auto: false }, ctx.fiber)` 停用自动表单，交由详情页与共享弹窗维护。
- **Client 插槽**：
  - `conversation.input.overlay`：挂载右上沿极淡小水滴驻点与独立模式下的简洁浮层；
    通过 `MutationObserver` 监听 `[data-trigger-menu]`，在 `/` 或 `@` 补全菜单展开时自动隐藏。
  - `shell.overlay`：挂载共享的 DSH 原生 `Modal` 管理弹窗，支持增删改、拖拽与方向键排序。
  - `plugins.bundle.config`（`view === 'page'`）：使用 `@miorin/dsh-plugin-knobs-ui` 展示已存条数、
    管理/添加入口与「交由浮鲸传信呈现」开关。
- **草稿编辑与撤销**：只读投影 `[data-composer-input]` DOM 为 detect 坐标（与 `dsh-draft-glossary` 同源策略），
  统一通过 `inputActions.insertText` 完成追加与撤回，保留 `@` 引用与引用块并维持单步 `⌘Z` 撤销。
- **弱耦合服务协议（`quickPhrases` v1）**：通过 `ctx.provide('quickPhrases', service)` 暴露只读配置快照、
  当前活跃输入框快照、`togglePhrase`、`openManager` 与 `registerPresenter`。
  外部伴生插件（如 `@miorin/dsh-whale-post`）通过 `ctx.inject(['quickPhrases'], ...)` 弱连接即可承接呈现，
  卸载后自动回落为独立浮层。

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
