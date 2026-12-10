---
name: sigma-project-scaffold
description: 从空目录初始化采用 Sigma 工程约定的 TypeScript 项目。用户要求创建新项目、项目模板或复用 Sigma 风格时使用；先完成需求询问并确认，再创建文件。
---

# Sigma 项目初始化 Skill

从空文件夹构建具备 Sigma 工程特点的项目。本文是可直接放入 Skill 目录的操作规范；将下文的「你」理解为执行初始化的 AI。

## 适用场景与触发时机

- 用户要求从空目录创建 Web 应用、工程模板或 Sigma 风格项目时触发。
- 已有工程的局部功能开发不触发；先确认目标目录确为空或明确用户允许初始化。
- 必须先按「初始化询问」逐项收集并复述选择，得到用户确认后才能生成、安装或改写文件。不得先生成后补问。

## 初始化询问（AI 必做）

一次分组询问；明确标注推荐默认值，允许用户回答「按默认」。问清必问项及全部可选项，未选择项采用所列默认值。不可从项目名或语境擅自推断。

### 必问项

| 项目       | 确认内容                             | 推荐默认值                             |
| ---------- | ------------------------------------ | -------------------------------------- |
| 项目身份   | 项目名称、包名 scope、用途、目标目录 | 用户指定；无则先询问，不猜             |
| 产品形态   | 核心用途、主要页面/核心任务          | Web SPA；React Router v7；最小空白首页 |
| 语言与文案 | UI 默认语言及是否需要国际化          | 中文；i18n 关闭                        |

默认初始化 Git 并配置 `simple-git-hooks`。仅需确认命令执行授权；默认允许执行 `pnpm install`、`pnpm typecheck`、`pnpm build`。

### 核心可选项

| 选项                    | 推荐默认值                                                         |
| ----------------------- | ------------------------------------------------------------------ |
| 状态管理与 DI           | 开启 MobX v6 + `first-di` 服务容器（默认单容器，按需扩展父子容器） |
| API 契约/后端适配器解耦 | 关闭；需要多后端或隔离契约时开启                                   |
| UI 组件深度             | 最小骨架；完整工具型 UI Kit 关闭                                   |
| 工作台视觉规范 `ui.md`  | 关闭；专业工具工作台项目开启                                       |
| 运行时主题色注入        | 关闭，使用静态 `tokens.css`                                        |
| i18n                    | 关闭                                                               |
| 嵌套静态资源索引插件    | 开启；用户明确不需要时可关闭                                       |
| Vitest                  | 关闭                                                               |
| VSCode snippets         | 按已选技术裁剪；默认仅通用 React/样式片段                          |

### 特定领域/低频可选项

| 选项                                                                   | 推荐默认值                             |
| ---------------------------------------------------------------------- | -------------------------------------- |
| 图形几何/交互：`@gitborlando/geo`、`@gitborlando/signal`、`hotkeys-js` | 关闭；仅画布、几何或快捷键密集应用开启 |
| 协同编辑与离线持久化：Yjs、`y-indexeddb`、`@gitborlando/y-plain`       | 关闭；仅明确需要协同/离线编辑时开启    |

固定采用 pnpm Monorepo 与 React Router v7，不作为询问项。用户确认后，复述项目身份/用途、语言、状态/DI、API、UI 深度、视觉规范、主题、i18n、资源插件、测试及领域能力；注明 Git 与嵌套静态资源插件默认开启。确认无误才进入流水线。

## 固定底座（默认必带）

### 包管理与质量工具

- 全部使用 pnpm；默认初始化 Git 并配置 hooks。根 `package.json` 固定 `packageManager` 为实际使用版本，并提供 `re-i`：清理项目 `node_modules` 后安装。避免跨平台 shell 不兼容，清理命令按目标平台实现。
- 禁止手动编辑或单独更新 `pnpm-lock.yaml`。依赖变化由 pnpm install 维护锁文件。
- 根 `package.json` 用 `prettier` 字段配置：`printWidth: 85`、`endOfLine: "lf"`、`useTabs: false`、`tabWidth: 2`、`semi: false`、`objectWrap: "collapse"`、`singleQuote: true`、`bracketSameLine: true`（与旧 `jsxBracketSameLine: true` 等效）、`jsxSingleQuote: true`。添加 `.prettierignore` 排除依赖、构建产物、生成代码及锁文件。
- 配置 `simple-git-hooks`，pre-commit 执行 `pnpm exec pretty-quick --staged`；安装后运行项目的 prepare 脚本。

根配置关键锚点（补齐实际包名、pnpm 版本和清理命令）：

```json
{
  "private": true,
  "packageManager": "pnpm@9.12.2",
  "type": "module",
  "scripts": {
    "i": "pnpm i",
    "prepare": "simple-git-hooks",
    "re-i": "清理 node_modules 后执行 pnpm i",
    "typecheck": "pnpm -r --if-present typecheck"
  },
  "simple-git-hooks": { "pre-commit": "pnpm exec pretty-quick --staged" },
  "prettier": {
    "printWidth": 85,
    "endOfLine": "lf",
    "useTabs": false,
    "tabWidth": 2,
    "semi": false,
    "objectWrap": "collapse",
    "singleQuote": true,
    "bracketSameLine": true,
    "jsxSingleQuote": true
  }
}
```

### TypeScript 与 workspace

- 提供根 `tsconfig.base.json`，严格模式、ESNext、`moduleResolution: "bundler"`、`isolatedModules: true`、`skipLibCheck: true`、`forceConsistentCasingInFileNames: true`。
- 应用 `tsconfig.json` 继承底座并声明 `src/*`、`types/*` paths；Vite alias 与 TS paths 必须一致。只在 Monorepo 需要共享全局类型时创建根 `types/`。
- 固定采用 pnpm Monorepo：workspace 使用 `apps/*`、`packages/*`、`adapters/*`，共享类型目录为 `types/`。内部 workspace 包默认私有、ESM、显式 exports、提供 typecheck。契约为源码直出：不要求先编译发布再供应用消费；包保持不依赖应用层，除非它明确是运行时适配器。
- 项目内导入使用路径别名；第三方包和 workspace 包保留包名导入。

```json
// tsconfig.base.json
{
  "compilerOptions": {
    "target": "ESNext",
    "useDefineForClassFields": true,
    "skipLibCheck": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "module": "ESNext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true
  }
}
```

```json
// apps/web/tsconfig.json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["DOM", "DOM.Iterable", "ESNext"],
    "allowJs": false,
    "allowImportingTsExtensions": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "paths": { "src/*": ["./src/*"], "types/*": ["../../types/*"] }
  }
}
```

仅 first-di 使用 `@reflection` 自动注入时，在应用 `compilerOptions` 加 `"experimentalDecorators": true` 与 `"emitDecoratorMetadata": true`。

### 工具库铁律

- `@gitborlando/utils` 与 `es-toolkit` 必须安装。
- 写任何工具、数据处理或 DOM 逻辑之前，**必须前置思考**：检查项目内已有实现，以及 `@gitborlando/utils`、`es-toolkit` 是否已有现成函数；存在可用实现时必须复用，禁止重复造轮子。

### 前端基础栈

- 固定 React 18、Vite、TypeScript、React Router v7、`@emotion/css`。
- 样式通过 `classes()` 命名，必要时使用 `withCssVars()`，CSS 放在 `@layer local-components`；全局层顺序在 `app.css` 声明，`app.css` 引入唯一设计变量源 `tokens.css`。设计值统一从 tokens 读取。
- 提供 `Grid`/`G` 布局原语。自动导入使用 `unplugin-auto-import`，按所选依赖动态配置；`view/component/` 内严禁 auto-import，每个组件显式导入全部依赖。
- 建立 `view/component/README.md`。默认包含组件选择/复用、目录及 kebab-case 与精确路径导入、样式层和 token、data 属性状态、显式导入/禁 auto-import、组件不含业务状态与持久化、forwardRef 与原生属性透传、受控组件 onChange/onCommit、交互优先 Ark UI 等八条硬约束。新增 UI 前先读此文档。

样式锚点：

```ts
// src/view/styles/classes.ts
import { CSSProperties } from 'react'

export function classes(base: string) {
  return (sub?: string) => (sub ? `${base}-${sub}` : base)
}

export function withCssVars(
  style: CSSProperties | undefined,
  props: Record<string, any>,
) {
  return { ...style, ...props } as CSSProperties
}
```

```css
/* app.css */
@layer floor, theme, base, components, local-components, utilities;
@import './styles/tokens.css';
```

`tokens.css` 至少维护字体、主题色、尺寸/间距、圆角、表面/边框/文字色及层级变量，例如：

```css
:root {
  --font-sans: system-ui, sans-serif;
  --color: hsl(280, 100%, 70%);
  --size-xs: 24px;
  --size-sm: 28px;
  --size-md: 32px;
  --size-lg: 36px;
  --space-xs: 4px;
  --space-sm: 6px;
  --space-md: 8px;
  --space-lg: 10px;
  --radius-sm: 3px;
  --radius-md: 6px;
  --bg-surface: #fff;
  --bg-subtle: #f2f3f4;
  --bg-hover: #e8eaed;
  --border-color: rgba(138, 138, 138, 0.15);
  --text-primary: rgba(0, 0, 0, 0.85);
  --text-secondary: rgba(0, 0, 0, 0.65);
  --text-muted: rgba(0, 0, 0, 0.45);
  --z-dropdown: 1000;
  --z-popover: 1100;
  --z-panel: 100;
  --z-tooltip: 1500;
}
```

提供 CSS Grid 布局原语，支持行列、gap、对齐和 div 原生属性，导出同一实现的 `Grid` 与 `G`。最小骨架的 `Btn` 直接使用原生 `button`（默认 `type="button"`、透传 props/className，样式放 `@layer local-components` 并使用 tokens）；不装 `@ark-ui/react`。只有完整工具型 UI Kit 才引入 `@ark-ui/react` 与 `lucide-react`。

```tsx
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { classes } from 'src/view/styles/classes'

const buttonClass = classes(css`
  @layer local-components {
    height: var(--size-md);
    color: var(--text-primary);
  }
`)

export const Btn = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<'button'>>(
  ({ className, type = 'button', ...props }, ref) => (
    <button
      {...props}
      ref={ref}
      type={type}
      className={cx(buttonClass(), className)}
    />
  ),
)
```

### Auto-import 配置锚点

基础模板只含基础项；组件目录 `view/component/` 禁用 auto-import，所有依赖显式导入。

```ts
import path from 'path'
import autoImportPlugin from 'unplugin-auto-import/vite'
import { fileURLToPath } from 'url'

const dirname = path.dirname(fileURLToPath(import.meta.url))
export const autoImportConfig = autoImportPlugin({
  dts: path.resolve(dirname, 'auto-imports.d.ts'),
  imports: [
    'react',
    'react-router',
    {
      '@emotion/css': ['css', 'cx'],
      'src/view/styles/classes': ['classes'],
      'src/view/component/primitive/grid': ['G', 'Grid'],
      'src/shared/common': ['isDEV'],
    },
    {
      from: 'react',
      imports: ['FC', 'ReactNode', 'ComponentPropsWithRef'],
      type: true,
    },
  ],
})
```

| 选项         | 追加项                                             |
| ------------ | -------------------------------------------------- |
| MobX         | `mobx`、`mobx-react-lite`                          |
| first-di     | `first-di` 的 `reflection`                         |
| i18n         | `react-i18next`、配置模块的 `t`                    |
| geo          | `@gitborlando/geo` 的 `AABB`、`OBB`、`XY`、`Angle` |
| Yjs          | `yjs` 的 `*` 映射为 `Y`                            |
| 嵌套静态资源 | 资源模块的 `Assets`                                |

嵌套静态资源索引默认开启，因此默认加入 `Assets` 导入；仅用户明确关闭时移除。

### Vite 配置锚点

```ts
import react from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig } from 'vite'
import { autoImportConfig } from './auto-import'

export default defineConfig({
  plugins: [autoImportConfig, react()],
  resolve: {
    alias: {
      src: path.resolve(__dirname, 'src'),
      types: path.resolve(__dirname, '../../types'),
    },
  },
})
```

默认加入 `@gitborlando/vite-plugin-nested-assets` 并配置资源目录；用户明确关闭时移除。只有 first-di 的 `@reflection` 构造函数自动注入才在 React Babel 配置加入 `babel-plugin-transform-typescript-metadata`、`@babel/plugin-proposal-decorators`（`legacy: true`）、`@babel/plugin-proposal-class-properties`（`loose: true`）。

### AI 协作规范：生成 `agents.md`

将以下完整模板写入目标项目 `agents.md`，不依赖执行环境中的本地路径：

```md
# AGENTS 指南

## 语言与沟通

- 默认使用中文；回答简洁、可执行，避免空话。
- 不确定需求先澄清；大需求先给方案。

## 修改流程

- 修改前阅读上下文并遵循项目指示；变更尽量小步，避免无关重构。
- 完成后按需运行 lint/test/build；校验聚焦本次范围，未涉及部分不执行 typecheck。

## 安全与边界

- 不提交密钥、令牌、凭证；未明确要求不做破坏性操作。
- 不覆盖与任务无关的已有修改。

## 代码约定

- 所有代码使用 TypeScript，使用 pnpm；禁止手动编辑或单独更新 pnpm-lock.yaml。
- 使用 early exit；每个提前退出的 return/break/continue/throw 分支之后必须空一行。
- 禁止嵌套三元；优先职责单一的小函数，简单单行转发/包装逻辑内联。
- 项目内导入用路径别名；第三方和 workspace 包保留包名导入。
- React 大组件拆成同目录小组件；文件和目录 kebab-case；禁止无意义 barrel index.ts。
- 类型可推导时不显式标注；组件内函数使用箭头函数并适当简化。
- UI 样式使用 @emotion/css + classes()，置于 @layer local-components，设计值使用 tokens.css。
- 修改 UI 前阅读 view/component/README.md；优先复用项目实现与 @gitborlando/utils。
- 工具、数据处理、DOM 逻辑实现前检查项目及 @gitborlando/utils、es-toolkit；已有实现必须复用。

## 提交信息

- 使用英文祈使句、首字母大写且简洁，如 Add、Fix、Update、Refactor。
- 不默认使用 feat:/fix:/chore: 前缀；避免纯数字或临时占位信息。

<!-- 条件段落：仅启用工作台视觉规范时保留。 -->

## UI 视觉规范

- 按 ui.md 实现界面；未启用 ui.md 时删除本段。
```

early exit 空行规则（反例与正例）：

```ts
if (!value) return
next() // 反例：return 后缺空行
if (!value) return

next() // 正例
for (const item of items) {
  if (done(item)) break

  use(item)
  if (skip(item)) continue

  use(item)
  if (invalid(item)) throw new Error('invalid')

  save(item)
}
```

### VSCode

- 生成 `.vscode/settings.json`：保存格式化、粘贴格式化、显式 organize imports、TS 非相对导入偏好；可按项目语言裁剪拼写词典。
- 生成 `.vscode/snippets.code-snippets` 时按所选栈裁剪；不要放入未启用的 MobX/DI、Ark UI 或几何专用片段。组件目录仍显式 import，不可因 snippets 或自动导入破坏该约束。

## 可选装配清单

仅在用户勾选时加入对应依赖、配置、文件与初始化代码；不要为未选能力预埋空壳。

### 状态管理与 DI（三档，可降级）

1. **MobX v6 + `first-di` 服务容器（默认单容器，按需扩展父子容器）**：普通项目先用一个应用级容器。`Service` 管理服务生命周期/disposer；`ServiceContainer` 持有 services map 并暴露 `resolve(key)`；`Disposer` 注册、组合、执行清理；`useServiceState(ServiceClass)` 在组件挂载时创建 Service 实例，卸载时自动调用 `state.dispose()`；基于 `Proxy` 的服务访问 Hook 将属性读取转发为容器解析。仅项目明确存在多实例/独立作用域（如多文档编辑器、独立画布会话）时，才使用 `ScopedDI` 拆分父子容器及父容器委派；普通项目不要默认强造多层容器。
2. **纯 MobX v6（可降级）**：安装 `mobx`、`mobx-react-lite`。状态类使用 `makeAutoObservable(this)` 或 `makeObservable(this, { ... })`，初始化 `configure({ enforceActions: 'never' })`，需要时启用 `autoBind`。
3. **无/轻量 React State（可降级）**：使用组件 state/context 解决局部状态，不安装 MobX 或 DI。

MobX v6 本身不依赖装饰器，使用上述 observable API 即可。仅当 `first-di` 使用 `@reflection` 构造函数自动注入时，才启用 `reflect-metadata`、`experimentalDecorators`/`emitDecoratorMetadata` 与 Babel 插件组。非自动注入用法无需这些配置。

```ts
abstract class Service {
  dispose(): void
}
class ServiceContainer {
  resolve<K extends keyof Map>(key: K): Map[K]
}
class Disposer {
  register(...cleanup: Array<() => void>): void
  dispose(): void
}
const useServiceState = <T extends Service>(service: new () => T) => {
  const [state] = useState(() => new service())
  useEffect(() => () => state.dispose(), [])
  return state
}
const services = new Proxy({}, { get: (_, key) => container.resolve(key) })
// 多实例/独立作用域时才按需引入 ScopedDI；parent 委派可选。
class ScopedDI {
  constructor(services: ServiceMap, parent?: ScopedDI)
  resolve<T>(token: ServiceToken<T>): T
  dispose(): void
}
```

### API 契约与后端适配器解耦层

仅用户开启时采用：将 Zod schema、`abstract class *API` 契约和 `setupAPIImplements` 放在 `packages/api`，具体实现放在 `adapters/<provider>`。适配器保持后端无关，可对接 REST/HTTP、Supabase、Firebase、Mock 等，**不绑定 Supabase**；配套 `@tanstack/react-query`、`QUERY_KEY` 与 `invalidateQuery`，契约及适配器不依赖 UI。

### UI 组件深度

- **最小骨架（默认）**：`tokens.css`、`classes()`、`Grid/G`、`Btn` 与 `view/component/README.md` 八条硬约束。遵循固定底座的组件边界。
- **完整工具型 UI Kit**：按需扩展 `primitive/`、`control/`、`pattern/`、`utils/`；交互原语使用 `@ark-ui/react`，图标使用 `lucide-react`。补齐显式导入、ref、受控 API、token 约束及 README 组件清单。**不包含 `/ui-kit` 页面**。

### 视觉规范与主题

- 可选生成 `ui.md`，其中独立写明具体原则：整体极简、克制、专业，白/浅灰/中性灰为主，1px 细边框区分区域，以深/中灰建立文字层级，仅主操作少量使用强调色；采用全局导航、模块侧栏、顶部上下文、中央主工作区和辅助面板结构，视觉焦点必须在主任务区；高密度但可扫描，控件紧凑、小圆角、轻 hover，面板用细边框而非厚阴影。线性小图标、无衬线字体；避免营销官网、消费 App、彩色卡片、强渐变、发光、玻璃拟态和装饰性大留白。启用时 `agents.md` 引用 `ui.md`。
- 默认静态 `tokens.css`。只有用户开启运行时主题注入才生成 `color.ts`，在 `document.documentElement` 注入动态 HSL CSS 变量；不替代 tokens 唯一真相源。

### i18n、资源与测试

- i18n：用户开启后安装 `i18next`、`react-i18next`、`i18next-browser-languagedetector`，初始化检测器并提供全局 `t()` 封装；自动导入配置只在此时加入 `t`。
- 嵌套静态资源索引：默认安装并配置 `@gitborlando/vite-plugin-nested-assets`，设置实际资源目录并拼入 Vite plugins 与相关脚本；仅用户明确关闭时才移除。
- 测试：用户开启后安装 Vitest，提供 test 脚本和最小配置，不伪造测试覆盖。

### 特定领域与低频能力

- 图形几何/交互按需安装 `@gitborlando/geo`（AABB/OBB/XY/Angle 类型与运算）、`@gitborlando/signal`、`hotkeys-js`；仅在领域需要时加入 auto-import。
- 协同编辑/离线持久化仅在用户明确需要时安装 Yjs、`y-indexeddb`、`@gitborlando/y-plain`，定义共享文档与 IndexedDB 生命周期，不向普通应用预装。

## 明确排除项

- 不生成 DEV 懒加载的 `/ui-kit` 或 `/demo` 路由及页面。
- 不生成特定部署平台配置，包括 `edgeone.json`、GitHub Actions。
- 不默认生成历史废弃样式对象 `styles.ts`；统一以 `tokens.css` 为设计变量唯一真相源。
- 不生成未勾选能力的依赖、配置、空目录和示例业务页面。

## 标准执行流水线

1. 确认目标为空目录与用户对写入/命令执行的授权；默认允许写入、初始化 Git、安装依赖及运行 `pnpm install`、`pnpm typecheck`、`pnpm build`。按询问流程收集其余选择并复述，等待确认。
2. 建 Monorepo 根目录结构与 `pnpm-workspace.yaml`（`apps/*`、`packages/*`、`adapters/*`）、`types/`、`package.json`、`.gitignore`、Prettier 与 Git hooks；初始化 Git，配置 `re-i`。依赖版本选兼容版本。
3. 建 `tsconfig.base.json`、应用 tsconfig、`src/*`/`types/*` 路径别名；Vite alias 同步。默认启用 MobX + first-di；仅按 `@reflection` 自动注入情况决定装饰器 metadata 配置。
4. 建 React 入口、路由和最小页面；创建 `app.css`、`tokens.css`、`classes.ts`、`Grid/G`、`Btn` 与组件 README。
5. 按依赖选择动态拼接 `auto-import.ts`：加入基础 React/Router/Emotion/classes/Grid/isDEV 项，以及默认 MobX、first-di、嵌套资源的导入；Yjs、i18n、几何按选择追加。组件目录始终显式 import。
6. 动态拼接 `vite.config.ts`：始终使用 Vite + React，默认加入嵌套资源插件；Babel metadata/装饰器插件仅在 first-di `@reflection` 自动注入时加入。保证插件配置、依赖与 `tsconfig.json` 一致。
7. 生成 `agents.md` 并沿用上述协作约定；仅勾选视觉规范时创建 `ui.md` 并加引用。按已选项生成 VSCode 设置与 snippets。
8. 按需建立 API、adapters、MobX/DI、测试、i18n、主题及领域目录和实现；核对未选能力没有残留依赖或配置。
9. 执行 `pnpm install`，再运行 `pnpm typecheck`、`pnpm build`。修正本次引入的问题并复验；向用户报告实际运行命令和未运行项。

## 验收清单

- [ ] 已确认目标目录和项目用途；默认 Monorepo、React Router v7、Git、MobX + first-di 与嵌套资源插件已启用，其余选项完成询问、复述并获确认。
- [ ] pnpm、`re-i`、lockfile 规则、Prettier、`.prettierignore`、Git hook 齐备。
- [ ] tsconfig 继承关系、别名与 Vite alias 一致；装饰器配置与 DI 档位匹配。
- [ ] 工具库必装，自动导入只涵盖已选依赖；组件目录均显式 import。
- [ ] `app.css` 引入 `tokens.css`；`classes()`、`Grid/G`、`Btn` 和组件 README 存在。
- [ ] `agents.md` 含完整协作约定及 early exit 后空行规则；可选 `ui.md` 引用正确。
- [ ] 没有生成 `/ui-kit`、`/demo`、平台部署配置或默认 `styles.ts`。
- [ ] 根据授权执行并通过 `pnpm install`、`pnpm typecheck`、`pnpm build`；未验证项明确注明。
