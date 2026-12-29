# Sigma 仓库指南

## 架构红线

- 单向依赖：`packages/*` 不依赖 `apps/web`、React 或 DOM；`editor/` 不反向依赖 `view/`。
- 实例隔离：禁止新增模块级可变全局状态，服务挂在 DI / `Session` 下。
- 事件监听、Timer、Realtime 频道、ObjectURL 和 `iframe` 必须在 `dispose` 中成对释放。

**Action-Service 显式编排：代码调用顺序就是业务执行顺序。**

- `view/`：只收集输入、展示状态。严禁直接写 `Y.Doc`、调用 `undo.track` / `undo.untrack` 或拼接业务流程。
- `action/`：显式编排业务流程与撤销边界。文档状态以 `Yjs + y-plain` 为唯一事实来源，写入统一走 `Action -> DocMutator` 事务入口。
- `Service`：管理自身状态，提供细粒度原子能力，做完即止。
- 响应式与事件仅用于底层纯投影（MobX → React、Yjs patch → Canvas）和输入入口。
  严禁新增用 `reaction`、`autorun`、`intercept`、`settler$` 或 `.hook(` 隐式串联业务逻辑的代码。

## 仓库约定

- 核心逻辑面向对象：有状态或有生命周期的模块封装为类，编辑器与全局单例继承 `Service` 接入 DI。
  独立模型用普通类，无状态规则归拢为静态方法类（参考 `DocGuards`、`Matrix`）。
- 优先复用 `@gitborlando/utils` 和 `@gitborlando/geo`。文件与目录统一用 kebab-case。
- `view/component/` 按单文件路径导入，禁止新增 barrel `index.ts`。
- 改 UI 前先查 `apps/web/src/view/component/README.md`，复用现有封装，禁止绕过封装直接使用 Ark UI。
- 样式统一用 `@emotion/css` + `classes()`，在模块顶层声明，写入 `@layer local-components`，设计值用 `tokens.css` 变量。
- 依赖和锁文件由 pnpm 维护。纯逻辑单测统一放在 `apps/web/tests/`。
- 按改动范围执行 `pnpm typecheck:web`、`pnpm --filter @sigma/web test`、`pnpm build:web`，不对未涉及部分跑全仓 typecheck。
- 提交信息用英文祈使句，首字母大写（如 `Add ...`、`Fix ...`、`Update ...`、`Refactor ...`）。
  默认不用 `feat:`、`fix:`、`chore:` 前缀；仅临时实验用 `unimportant:`。

## 项目管理（Notion）

- [Sigma 项目管理（主页）](https://app.notion.com/p/43a0feb11a4a807697c7fd8bb8049252)
- [当前要做的事（底层地基 4 项）](https://app.notion.com/p/43a0feb11a4a811695a4f52027970534)
- [Sigma 任务库](https://app.notion.com/p/43a0feb11a4a817cb307d8e11fa8f3c4) · 数据源：`collection://43a0feb1-1a4a-8165-8f9b-000b30e58cad`

无 P0 强制排期。优先直接 `fetch` 页面或数据源，也可用 `mode: "view"` 按视图查询任务库。
