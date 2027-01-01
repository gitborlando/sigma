# UI 组件开发指南

开发或修改 UI 组件、页面前必须阅读本文件。先按下表选现有组件，再看下方组件清单及源码确认 Props。已有组件能满足时直接复用，不要另造一份或绕过封装直接用 Ark UI。

## 按场景选组件

| 要做什么                               | 优先用                                                                                                                                                                                                             | 怎么区分                                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 按钮、文字、图标、快捷键、分隔线、加载 | [Btn](primitive/btn.tsx)、[Text](primitive/text.tsx)、[Lucide](primitive/lucide.tsx)、[Icon](primitive/svg-icon.tsx)、[Kbd](primitive/kbd.tsx)、[Divider](primitive/divider.tsx)、[Loading](primitive/loading.tsx) | Lucide 接收按需导入的图标；项目自有 SVG 素材用 Icon。                                                                                                         |
| 行列布局、左右两栏、可点列表项         | [Grid](primitive/grid.tsx)、[FieldRow](pattern/field-row.tsx)、[ListItem](pattern/list-item.tsx)                                                                                                                   | 通用行列用 Grid；左标签右控件用 FieldRow；整行可点击或勾选用 ListItem。                                                                                       |
| 输文字、输数值、就地改名               | [Input](control/input.tsx)、[InputNum](control/input-num.tsx)、[EditableText](control/editable-text.tsx)                                                                                                           | 精确数值、单位格式化用 InputNum；展示态切到编辑态用 EditableText。实时预览接 onChange，最终保存接 onCommit（以组件支持为准）。                                |
| 下拉选值、切模式、切页面内容           | [Select](control/select.tsx)、[Segments](control/segments.tsx)、[Tabs](control/tabs.tsx)                                                                                                                           | 下拉选一个值用 Select；少量常驻可见的同组模式用 Segments；切换不同内容区用 Tabs。                                                                             |
| 执行命令或打开右键菜单                 | [Menu](control/menu.tsx)                                                                                                                                                                                           | 菜单项在执行动作，而不是给表单选值；选值用 Select。                                                                                                           |
| 调范围值、开关设置、勾选列表           | [Slider](control/slider.tsx)、[Switch](control/switch.tsx)、[Checkbox](control/checkbox.tsx)                                                                                                                       | 拖动选范围值用 Slider；立即开关一项功能用 Switch；勾选、批量选择或半选用 Checkbox。                                                                           |
| 悬浮提示、可交互小浮层、可拖动面板     | [Tooltip](control/tooltip.tsx)、[Popover](control/popover.tsx)、[FloatingPanel](pattern/floating-panel.tsx)                                                                                                        | 纯提示用 Tooltip；需要点按钮或填表单用 Popover；可拖动用 FloatingPanel，编辑器里需要记住位置或自动弹出时用 [EditorPanel](../editor/common/editor-panel.tsx)。 |
| 模态对话框                             | [Dialog](control/dialog.tsx)                                                                                                                                                                                       | 需要聚焦并阻止背景交互时使用。                                                                                                                                |
| 让区域独立滚动                         | [ScrollArea](control/scroll-area.tsx)                                                                                                                                                                              | 用 orientation 设滚动方向，外层先给出可用尺寸。                                                                                                               |
| 品牌、成员、颜色                       | [BrandMark](primitive/brand-mark.tsx)、[Avatar / AvatarStack](primitive/avatar.tsx)、[ColorSwatch](primitive/color-swatch.tsx)                                                                                     | 头像和色块默认展示，有 onClick 时使用按钮。                                                                                                                   |
| 悬浮岛、面板区块                       | [Island](pattern/island.tsx)、[PanelSection](pattern/panel-section.tsx)                                                                                                                                            | 静态容器与可折叠分组。                                                                                                                                        |
| 短消息                                 | [toast](control/toast.tsx)                                                                                                                                                                                         | AppToaster 已挂在应用根节点。                                                                                                                                 |

先在开发态 `/ui-kit` 看交互，再按组件文件路径显式导入。遇到新场景时，先确认能否用现有组件组合；确实缺失再新增组件，并同步更新本表和组件清单。

## 1. 目录与导入

- `primitive/`：按钮、文字、图标、分隔线等原子展示组件。
- `control/`：基于 Ark UI 的输入、选择、菜单等交互控件。
- `pattern/`：不含业务逻辑的组合布局、浮层与容器。
- `utils/`：组件库内部工具，例如 `merge-refs.ts`。
- 文件与目录使用 kebab-case；禁止新增 barrel `index.ts`。
- 按单文件路径精确导入，如 `src/view/component/utils/merge-refs`。
- 根目录不再保留平铺组件；业务包装位于 `view/editor/common/`。

```text
component/
├── README.md
├── primitive/
│   ├── btn.tsx
│   ├── avatar.tsx
│   ├── brand-mark.tsx
│   ├── color-swatch.tsx
│   ├── divider.tsx
│   ├── grid.tsx
│   ├── kbd.tsx
│   ├── loading.tsx
│   ├── lucide.tsx
│   ├── svg-icon.tsx
│   └── text.tsx
├── control/
│   ├── checkbox.tsx
│   ├── dialog.tsx
│   ├── editable-text.tsx
│   ├── input-num.tsx
│   ├── input.tsx
│   ├── menu.tsx
│   ├── popover.tsx
│   ├── scroll-area.tsx
│   ├── segments.tsx
│   ├── select.tsx
│   ├── slider.tsx
│   ├── switch.tsx
│   ├── tabs.tsx
│   ├── toast.tsx
│   └── tooltip.tsx
├── pattern/
│   ├── field-row.tsx
│   ├── floating-panel.tsx
│   ├── island.tsx
│   ├── list-item.tsx
│   └── panel-section.tsx
└── utils/
    ├── anchor.ts
    ├── dropdown-shield.tsx
    ├── field-box.ts
    ├── merge-refs.ts
    └── square.ts
```

## 2. 八条硬约束

1. 样式使用 `@emotion/css` 的 `css`、`cx` 与 `classes()`，必须放在
   `@layer local-components` 内，避免污染全局样式。
2. 颜色、圆角、阴影、尺寸、z-index 一律使用 `styles/tokens.css` 变量；
   不硬编码设计值，不再新增 `${styles.*}` 样式包装；缺失 Token 先补唯一源。
3. 状态使用 `data-*` 驱动样式，例如 `data-active`、`data-size`；
   Ark UI 自带的 `data-state`、`data-disabled` 等保持原契约。
4. 组件目录内显式 import 所有依赖（包括 React、类型、样式工具）。
5. 组件内部禁止 `observer`、Service、`t()`、`localStorage`；
   翻译、持久化、业务状态由调用方注入，基础组件只接收 Props。
6. 一律 `forwardRef`，ref 指向实际交互/根节点，透传原生属性并合并 `className`；
   `Btn` 默认 `type="button"`，允许调用方覆盖为 `submit` 或 `reset`。
7. 受控契约统一 `size?: 'xs' | 'sm' | 'md' | 'lg'`；
   `onChange` 表示实时变化，`onCommit` 表示提交。与原生属性冲突时用 `Omit`；
   不另造 `onEnd` 等同义接口，不在受控组件内复制一份业务值。
8. 交互原语优先 `@ark-ui/react`，复用其键盘、焦点与可访问性能力，
   不自造菜单、下拉、弹层等底层交互。

## 3. Token 速查与组件清单

唯一真相源：`src/view/styles/tokens.css`，在 `app.css` 中全局引入。

| 类别       | Token                                                                                            | 默认值 / 用途                                                    |
| ---------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| 高度       | `--size-xs / sm / md / lg`，`--row-height`                                                       | 24 / 30 / 34 / 38px，行高 32px（视口高度 ≤ 660px 时为 28px）     |
| 间距       | `--space-xs / sm / md / lg / xl / 2xl`                                                           | 4 / 6 / 8 / 10 / 14 / 22px                                       |
| 悬浮岛     | `--island-width / gap / head-height`                                                             | 272 / 16 / 60px                                                  |
| 排版       | `--font-sans`、`--font-size-xs / sm / md / lg / xl / section`                                    | Inter 优先，11 / 12 / 13 / 14 / 15 / 22px；页面基准 13px / 1.45  |
| 圆角       | `--radius-sm / md / lg / island`                                                                 | 6 / 8 / 14 / 18px                                                |
| 阴影       | `--shadow-sm / raised / popup / island / dock`                                                   | 描边、抬升、浮层、悬浮岛、工具栏                                 |
| 表面       | `--bg-canvas / surface / subtle / hover / scrim`                                                 | 画布 / 白底 / 控件 / 悬停 / 遮罩                                 |
| 深色工具条 | `--bg-dock / dock-hover / dock-active`、`--text-on-dock / on-dock-muted`、`--border-dock`        | 底色、悬停、激活、两级文字与边框                                 |
| 边框       | `--border-subtle / strong`                                                                       | 分割、描边                                                       |
| 文字       | `--text-primary / body / secondary / muted`                                                      | 主文字 / 正文 / 次文字 / 弱化文字                                |
| 强调       | `--accent / accent-strong / accent-soft`，`--positive / danger`                                  | 品牌、状态                                                       |
| 品牌动效   | `--brand-ink / cyan / violet`                                                                    | 加载标志主色与分色层                                             |
| 焦点与选区 | `--focus-ring`、`--selection`、`--selection-bg / text`                                           | 聚焦阴影、选区随 `--accent`、文本选中背景 #dbd9ff 与文字 #201b63 |
| 画布覆层   | `--canvas-ruler`、`--canvas-grid`、`--canvas-guide`                                              | 标尺、像素网格、对齐辅助线与间距标签背景                         |
| 滚动条     | `--scrollbar-thumb / thumb-active`                                                               | rgba(137, 146, 170, 0.45) / rgba(105, 114, 136, 0.72)            |
| 层级       | `--z-stage / island / banner / floating (panel) / dialog / dropdown / popover / tooltip / toast` | 0 / 20 / 30 / 100 / 900 / 1000 / 1100 / 1500 / 1600              |

以下列出全部组件，关键 Props 为**当前**接口。工具文件 `utils/field-box.ts` 提供共享输入壳样式，`utils/merge-refs.ts` 合并 ref。

| 路径（相对本目录）           | 组件                        | 用途                     | 关键 Props                                                                                                                                                             |
| ---------------------------- | --------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primitive/btn.tsx`          | Btn                         | 按钮                     | variant（solid/soft/outline/ghost/danger）、tone、size、active、icon；默认 type=button                                                                                 |
| `primitive/brand-mark.tsx`   | BrandMark                   | 铅字 Σ                   | size（number 或 string，默认 `var(--size-xs)`）、原生 SVG 属性；默认 currentColor，ref 指向 svg                                                                        |
| `primitive/avatar.tsx`       | Avatar / AvatarStack        | 头像、堆叠               | name 必填，src 失败回退 children 或姓名缩写；size 默认 sm、ringColor、online、active、interactive、disabled。Stack 传 children、max（默认全部可见）、size（仅 +N）     |
| `primitive/color-swatch.tsx` | ColorSwatch                 | 棋盘色块                 | color、gradient、imageSrc、size（默认 xs）、active、disabled、interactive；图像在渐变与底色之上                                                                        |
| `pattern/island.tsx`         | Island                      | 悬浮岛                   | variant 省略时宽 auto、纵向；rail 纵向定宽 `--island-width`，bar 横向居中、宽 fit-content。tone（light 默认 / dark）、elevation（island 默认 / popup）、header、footer |
| `pattern/panel-section.tsx`  | PanelSection                | 面板分组                 | title 必填，icon、actions、collapsible（默认 false）、defaultOpen（仅可折叠时生效，默认 true）、bordered（默认 true）                                                  |
| `control/toast.tsx`          | AppToaster / toast          | 消息                     | 根节点已挂载，closeLabel 默认 Close；`toast.info(message)` / `toast.success(message)` / `toast.error(message)` 接收字符串。底部居中，距底 96px，其他边距 16px          |
| `control/input.tsx`          | Input                       | 文本输入                 | value/defaultValue、onChange（实时）、onCommit、variant、size、autoSelect、prefix/suffix                                                                               |
| `control/input-num.tsx`      | InputNum                    | 数值输入                 | value、onChange（实时）、onCommit、variant、size、autoSelect、controls、specialValue                                                                                   |
| `control/select.tsx`         | Select                      | 下拉选择（已迁移）       | options、value/defaultValue、onChange、placeholder、disabled、size（xs/sm/md/lg）                                                                                      |
| `control/segments.tsx`       | Segments                    | 分段选择（已迁移）       | options、value/defaultValue、onChange、size（xs/sm/md/lg）、variant、fullWidth、itemWidth                                                                              |
| `control/dialog.tsx`         | Dialog                      | 模态对话框               | open/onOpenChange、title、closeLabel、initialFocusEl、lazyMount、unmountOnExit；ref 指向 content                                                                       |
| `control/menu.tsx`           | Menu / MenuPrimitives       | 菜单（已迁移）           | menus、context、triggerType、可选 children、triggerProps；无触发器时用 open 和 positioning 定位                                                                        |
| `control/editable-text.tsx`  | EditableText                | 就地编辑                 | editing、value、onCommit、onCancel、onDoubleClick                                                                                                                      |
| `primitive/kbd.tsx`          | Kbd                         | 快捷键提示（已迁移）     | keys、separator、size（xs/sm/md/lg，默认 xs）                                                                                                                          |
| `primitive/svg-icon.tsx`     | Icon                        | SVG 图标（已迁移）       | src、strokeWidth、preserveColor（默认 false）；按需解析缓存                                                                                                            |
| `primitive/divider.tsx`      | Divider                     | 分隔线（已迁移）         | 原生 hr 属性、orientation、space、length                                                                                                                               |
| `primitive/text.tsx`         | Text                        | 文字（已迁移）           | 原生 span 属性、variant、tone、truncate                                                                                                                                |
| `primitive/grid.tsx`         | Grid / G                    | 布局（已迁移）           | horizontal、vertical、gap、center、fit、jc/ji/ac/ai                                                                                                                    |
| `pattern/field-row.tsx`      | FieldRow                    | 双侧内容行               | label/left、right/children、variant（default/header）、size（省略时用 --row-height）                                                                                   |
| `pattern/list-item.tsx`      | ListItem                    | 可点击列表项（已迁移）   | label、icon、checked/onChecked、disabled、hoverable、reserveIconSpace、trailing/children                                                                               |
| `control/scroll-area.tsx`    | ScrollArea                  | 滚动容器（已迁移）       | 原生 div 属性与根节点 ref、viewportRef、orientation（vertical/horizontal/both）                                                                                        |
| `pattern/floating-panel.tsx` | FloatingPanel               | 纯 UI 拖拽浮窗（已迁移） | open/onOpenChange、title、position/defaultPosition、onPositionChange/onPositionCommit、center、headerSlot/headerActions、clickAwayClose、portalContainer               |
| `primitive/lucide.tsx`       | Lucide                      | Lucide 图标（已迁移）    | icon（按需导入）、active、原生 SVG 属性与 ref                                                                                                                          |
| `primitive/loading.tsx`      | Loading                     | 加载动画（已迁移）       | 原生 div 属性与 ref、size（数字）、className/style；color 或 --uib-color 覆盖颜色                                                                                      |
| `control/tooltip.tsx`        | Tooltip                     | 提示浮层                 | content、shortcut（Kbd）、placement、openDelay（400）、closeDelay（0）、disabled；ref 指向 trigger                                                                     |
| `control/popover.tsx`        | Popover / PopoverPrimitives | 交互浮层                 | trigger、open/defaultOpen、onOpenChange、placement、gutter（6）；ref 指向 content                                                                                      |
| `control/slider.tsx`         | Slider                      | 单值滑块                 | value/defaultValue、min/max/step、size、disabled、onChange（实时）、onCommit（结束）、aria-label                                                                       |
| `control/switch.tsx`         | Switch                      | 开关                     | checked/defaultChecked、onChange、label、size、disabled；ref 指向 label 根节点                                                                                         |
| `control/checkbox.tsx`       | Checkbox                    | 勾选框                   | checked（boolean/indeterminate）、defaultChecked、onChange、label、size、disabled；ref 指向 label 根节点                                                               |
| `control/tabs.tsx`           | Tabs / TabsPrimitives       | 页签与内容               | items、value/defaultValue、onChange、size；含底部选中指示条                                                                                                            |

Avatar 和 ColorSwatch 的 `interactive` 优先于 `onClick` 推断：交互时渲染 button，否则渲染 span，ref 指向对应元素。AvatarStack 的 ref 指向外层 span。

补充基础 Token：
`--icon-size-sm`、`--line-height-head`、`--border-width`、`--divider-width`、`--menu-width`（180px）、`--floating-panel-width`（240px）、`--font-weight-heading`（600）。

浮窗层级从 `--z-panel`（100）起按交互顺序排列，并限制在 `--z-dialog` 下；下拉菜单默认通过 Portal 展示。`Popover` 内嵌 `Select` 时设 `portalled={false}`，让选项留在浮层内。

`utils/anchor.ts` 是纯坐标计算，不读 DOM。`clampToViewport(point, popup, viewport)` 将 `{ x, y }` 限制在视口内，超出视口尺寸的轴返回 0。`anchorToSide(trigger, popup, viewport, side = 'right', gap = 0)` 接收 `{ left, right, top, bottom }` 和 `left | right | top | bottom`；首选侧放不下且对侧空间更大时翻转，再限制到视口。两个函数的 `popup`、`viewport` 均为 `{ width, height }`，返回左上角视口坐标 `{ x, y }`。

Input 与 InputNum 仅在 filled 下显示悬停底色和整框焦点环，plain 由外层提供视觉反馈。Select 与点击、右键 Menu 打开时遮罩拦截外部按下；hover 菜单不铺遮罩。MenuItem 可传 icon、danger。ListItem 和 Select 的选中项保留强调字色，背景仅用于悬停或键盘高亮。

业务包装 `src/view/editor/common/editor-panel.tsx` 兼容原面板 API，负责自动弹出菜单与持久化（坐标仅拖拽结束写入）；上传入口位于 `src/view/editor/common/uploader.tsx`。

## 4. 极简组件骨架

```tsx
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { classes } from 'src/view/styles/classes'

type SurfaceProps = ComponentPropsWithoutRef<'div'> & { active?: boolean }
export const Surface = forwardRef<HTMLDivElement, SurfaceProps>(
  ({ active = false, className, ...rest }, ref) => (
    <div {...rest} ref={ref} className={cx(cls(), className)} data-active={active} />
  ),
)

const cls = classes(css`
  @layer local-components {
    background: var(--bg-surface);
    color: var(--text-primary);
    border-radius: var(--radius-md);
    &[data-active='true'] {
      background: var(--bg-subtle);
    }
  }
`)
```

## 5. 开发态展示页

运行 `pnpm dev:web` 后访问 `/ui-kit`，通过导航对照语义色、圆角与间距标尺，以及组件尺寸、禁用态、选中态和交互回显。

- 输入与选择：比较 filled、plain 聚焦效果，检查带单位的输入框与列表选中、悬停状态。
- 菜单与反馈：打开下拉或点击菜单后按计数按钮，首次按下应只关闭浮层。另检查 hover 菜单、右键菜单、对话框关闭、三类消息与滚动条。
- 悬浮岛与面板：对照固定标题与折叠标题，切换工具条选中项；打开浮窗后操作 Select、Menu 和 Popover，浮窗应保持打开。

路由仅在 import.meta.env.DEV 下通过 React.lazy 加载；生产构建不注册路由，也不包含展示页模块。
