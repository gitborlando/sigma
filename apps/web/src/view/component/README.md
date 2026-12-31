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
│   └── tooltip.tsx
├── pattern/
│   ├── field-row.tsx
│   ├── floating-panel.tsx
│   └── list-item.tsx
└── utils/
    ├── field-box.ts
    └── merge-refs.ts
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

| 类别     | Token                                      | 默认值 / 用途              |
| -------- | ------------------------------------------ | -------------------------- |
| 高度     | `--size-xs / sm / md / lg`                 | 24 / 28 / 32 / 36px        |
| 圆角     | `--radius-sm / md`                         | 3 / 6px                    |
| 阴影     | `--shadow-sm / md`                         | 细描边 / 浮层阴影          |
| 表面     | `--bg-surface / subtle / hover`            | 白底 / 浅底 / 悬停底       |
| 边框     | `--border-color`                           | 半透明灰色                 |
| 文字     | `--text-primary / secondary / muted`       | 主文字 / 次文字 / 弱化文字 |
| 强调     | `--color / color-danger`                   | 主题色 / 危险色            |
| 主题扩展 | `--hue / --color-bg / --color-bg-half`     | 定义在 `tokens.css` 中     |
| 层级     | `--z-dropdown / popover / panel / tooltip` | 1000 / 1100 / 100 / 1500   |

以下列出全部组件，关键 Props 为**当前**接口。工具文件 `utils/field-box.ts` 提供共享输入壳样式，`utils/merge-refs.ts` 合并 ref。

| 路径（相对本目录）           | 组件                        | 用途                     | 关键 Props                                                                                                                                               |
| ---------------------------- | --------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primitive/btn.tsx`          | Btn                         | 按钮（已迁移）           | variant（solid/outline/ghost/danger）、size（xs/sm/md/lg）、active、icon；默认 type=button                                                               |
| `control/input.tsx`          | Input                       | 文本输入                 | value/defaultValue、onChange（实时）、onCommit、variant、size、autoSelect、prefix/suffix                                                                 |
| `control/input-num.tsx`      | InputNum                    | 数值输入                 | value、onChange（实时）、onCommit、variant、size、autoSelect、controls、specialValue                                                                     |
| `control/select.tsx`         | Select                      | 下拉选择（已迁移）       | options、value/defaultValue、onChange、placeholder、disabled、size（xs/sm/md/lg）                                                                        |
| `control/segments.tsx`       | Segments                    | 分段选择（已迁移）       | options、value/defaultValue、onChange、size（xs/sm/md/lg）、variant、fullWidth、itemWidth                                                                |
| `control/dialog.tsx`         | Dialog                      | 模态对话框               | open/onOpenChange、title、initialFocusEl、lazyMount、unmountOnExit；ref 指向 content                                                                     |
| `control/menu.tsx`           | Menu / MenuPrimitives       | 菜单（已迁移）           | menus、context、triggerType、可选 children、triggerProps；无触发器时用 open 和 positioning 定位                                                          |
| `control/editable-text.tsx`  | EditableText                | 就地编辑                 | editing、value、onCommit、onCancel、onDoubleClick                                                                                                        |
| `primitive/kbd.tsx`          | Kbd                         | 快捷键提示（已迁移）     | keys、separator、size（xs/sm/md/lg，默认 xs）                                                                                                            |
| `primitive/svg-icon.tsx`     | Icon                        | SVG 图标（已迁移）       | src、strokeWidth、preserveColor（默认 false）；按需解析缓存                                                                                              |
| `primitive/divider.tsx`      | Divider                     | 分隔线（已迁移）         | 原生 hr 属性、orientation、space、length                                                                                                                 |
| `primitive/text.tsx`         | Text                        | 文字（已迁移）           | 原生 span 属性、variant、tone、truncate                                                                                                                  |
| `primitive/grid.tsx`         | Grid / G                    | 布局（已迁移）           | horizontal、vertical、gap、center、fit、jc/ji/ac/ai                                                                                                      |
| `pattern/field-row.tsx`      | FieldRow                    | 双侧内容行（已迁移）     | label/left、right/children、variant（default/header）、size（默认 md）                                                                                   |
| `pattern/list-item.tsx`      | ListItem                    | 可点击列表项（已迁移）   | label、icon、checked/onChecked、disabled、hoverable、reserveIconSpace、trailing/children                                                                 |
| `control/scroll-area.tsx`    | ScrollArea                  | 滚动容器（已迁移）       | 原生 div 属性与根节点 ref、viewportRef、orientation（vertical/horizontal/both）                                                                          |
| `pattern/floating-panel.tsx` | FloatingPanel               | 纯 UI 拖拽浮窗（已迁移） | open/onOpenChange、title、position/defaultPosition、onPositionChange/onPositionCommit、center、headerSlot/headerActions、clickAwayClose、portalContainer |
| `primitive/lucide.tsx`       | Lucide                      | Lucide 图标（已迁移）    | icon（按需导入）、active、原生 SVG 属性与 ref                                                                                                            |
| `primitive/loading.tsx`      | Loading                     | 加载动画（已迁移）       | 原生 div 属性与 ref、size（数字）、className/style；color 或 --uib-color 覆盖颜色                                                                        |
| `control/tooltip.tsx`        | Tooltip                     | 提示浮层                 | content、shortcut（Kbd）、placement、openDelay（400）、closeDelay（0）、disabled；ref 指向 trigger                                                       |
| `control/popover.tsx`        | Popover / PopoverPrimitives | 交互浮层                 | trigger、open/defaultOpen、onOpenChange、placement、gutter（6）；ref 指向 content                                                                        |
| `control/slider.tsx`         | Slider                      | 单值滑块                 | value/defaultValue、min/max/step、size、disabled、onChange（实时）、onCommit（结束）、aria-label                                                         |
| `control/switch.tsx`         | Switch                      | 开关                     | checked/defaultChecked、onChange、label、size、disabled；ref 指向 label 根节点                                                                           |
| `control/checkbox.tsx`       | Checkbox                    | 勾选框                   | checked（boolean/indeterminate）、defaultChecked、onChange、label、size、disabled；ref 指向 label 根节点                                                 |
| `control/tabs.tsx`           | Tabs / TabsPrimitives       | 页签与内容               | items、value/defaultValue、onChange、size；含底部选中指示条                                                                                              |

补充基础 Token：`--space-xs/sm/md/lg/xl/2xl`、`--font-size-xs/sm/md/lg/xl`、
`--icon-size-sm`、`--line-height-head`、`--border-width`、`--divider-width`、`--menu-width`（180px）、`--floating-panel-width`（240px）、`--font-weight-heading`（600）。

浮窗层级从 `--z-panel`（100）起按交互顺序排列，并限制在 `--z-dropdown` 下；下拉菜单默认通过 Portal 展示。`Popover` 内嵌 `Select` 时设 `portalled={false}`，让选项留在浮层内。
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

运行 Web 开发服务器后访问 /ui-kit，查看 Primitive / Control / Pattern 的尺寸、禁用态、选中态及交互回显。
路由仅在 import.meta.env.DEV 下通过 React.lazy 加载；生产构建不注册路由，也不包含展示页模块。
