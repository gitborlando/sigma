# UI 组件开发指南

开发或修改 UI 组件、页面前必须阅读本文件。以下是新建与逐步迁移的目标规范；
现有平铺组件尚未全部达标，不要为了套用规范顺手重构无关代码。

## 1. 目录与导入

- `primitive/`：按钮、文字、图标、分隔线等原子展示组件。
- `control/`：基于 Ark UI 的输入、选择、菜单等交互控件。
- `pattern/`：不含业务逻辑的组合布局、浮层与容器。
- `utils/`：组件库内部工具，例如 `merge-refs.ts`。
- 文件与目录使用 kebab-case；禁止新增 barrel `index.ts`。
- 按单文件路径精确导入，如 `src/view/component/utils/merge-refs`。
- 旧组件迁移前继续使用当前路径；下表不是已完成迁移的声明。

## 2. 八条硬约束

1. 样式使用 `@emotion/css` 的 `css`、`cx` 与 `classes()`，必须放在
   `@layer local-components` 内，避免污染全局样式。
2. 颜色、圆角、阴影、尺寸、z-index 一律使用 `styles/tokens.css` 变量；
   不硬编码设计值，不再新增 `${styles.*}` 样式包装；缺失 Token 先补唯一源。
3. 状态使用 `data-*` 驱动样式，例如 `data-active`、`data-size`；
   Ark UI 自带的 `data-state`、`data-disabled` 等保持原契约。
4. 组件目录内显式 import 所有依赖（包括 React、类型、样式工具）；不依赖 auto-import。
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
`styles/color.ts` 将运行时主题变量写入 `document.documentElement`。

| 类别     | Token                                         | 默认值 / 用途                              |
| -------- | --------------------------------------------- | ------------------------------------------ |
| 高度     | `--size-xs / sm / md / lg`                    | 24 / 28 / 32 / 36px                        |
| 圆角     | `--radius-sm / md`                            | 3 / 6px                                    |
| 阴影     | `--shadow-sm / md`                            | 细描边 / 浮层阴影                          |
| 表面     | `--bg-surface / subtle / hover`               | 白底 / 浅底 / 悬停底                       |
| 边框     | `--border-color`                              | 半透明灰色                                 |
| 文字     | `--text-primary / secondary / muted`          | 主文字 / 次文字 / 弱化文字                 |
| 强调     | `--color / color-danger`                      | 主题色 / 危险色                            |
| 主题扩展 | `--color-light / color-bg / color-bg-half`    | 由 `color.ts` 注入                         |
| 层级     | `--z-dropdown / popover / panel / tooltip`    | 1000 / 1100 / 1200 / 1500                  |
| 兼容别名 | `--gray-bg / gray-border`                     | 指向 `--bg-subtle / border-color`          |
| 兼容别名 | `--border-radius / border-radius-sm / shadow` | 指向 `--radius-md / radius-sm / shadow-md` |

以下列出已迁移的原子组件及其余待迁组件，关键 Props 为**当前**接口。

| 路径（相对本目录）       | 组件                                                | 用途                     | 关键 Props                                                                                 |
| ------------------------ | --------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| `primitive/btn.tsx`      | Btn                                                 | 按钮（已迁移）           | variant（solid/outline/ghost/danger）、size（xs/sm/md/lg）、active、icon；默认 type=button |
| `input.tsx`              | Input                                               | 文本输入                 | value、onChange、onEnd（待改 onCommit）、prefix、suffix                                    |
| `input-num.tsx`          | InputNum                                            | 数值输入                 | value、onChange、onEnd（待改 onCommit）、specialValue                                      |
| `select-option.tsx`      | SelectOption                                        | 下拉选择                 | options、value、onChange、placeholder                                                      |
| `segments.tsx`           | Segments                                            | 分段选择                 | options、value、onChange、size                                                             |
| `menu.tsx`               | Menu                                                | 菜单                     | menus、triggerType、children                                                               |
| `editable-text.tsx`      | EditableText                                        | 就地编辑                 | canEdit、value、onEnd（待改 onCommit）                                                     |
| `primitive/kbd.tsx`      | Kbd                                                 | 快捷键提示（已迁移）     | keys、separator、size（xs/sm/md/lg，默认 xs）                                              |
| `primitive/svg-icon.tsx` | Icon                                                | SVG 图标（已迁移）       | src、strokeWidth、preserveColor（默认 false）；按需解析缓存                                |
| `primitive/divider.tsx`  | Divider                                             | 分隔线（已迁移）         | 原生 hr 属性、orientation、space、length                                                   |
| `primitive/text.tsx`     | Text                                                | 文字（已迁移）           | 原生 span 属性、variant、tone、truncate                                                    |
| `primitive/grid.tsx`     | Grid / G                                            | 布局（已迁移）           | horizontal、vertical、gap、center、fit、jc/ji/ac/ai                                        |
| `balance-item.tsx`       | BalanceItem / CommonBalanceItem / OptionBalanceItem | 双侧内容行               | left/right、label、checked                                                                 |
| `popover-card.tsx`       | PopoverCard                                         | 浮层卡片                 | 原生 div 属性                                                                              |
| `scroll-area.tsx`        | ScrollArea                                          | 滚动容器                 | className、style、children、viewportRef                                                    |
| `drag-panel.tsx`         | DragPanel                                           | 拖拽面板（待剥离持久化） | show、onShow、xy、onMove                                                                   |
| `primitive/lucide.tsx`   | Lucide                                              | Lucide 图标（已迁移）    | icon（按需导入）、active、原生 SVG 属性与 ref                                              |
| `primitive/loading.tsx`  | Loading                                             | 加载动画（已迁移）       | 原生 div 属性与 ref、size（数字）、className/style；color 或 --uib-color 覆盖颜色          |

补充基础 Token：`--space-xs/sm/md/lg/xl/2xl`、`--font-size-xs/sm/md/lg/xl`、
`--icon-size-sm`、`--line-height-head`、`--border-width`、`--divider-width`。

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
