import { BrandMark } from 'src/view/component/primitive/brand-mark'
import { ControlShowcase } from 'src/view/pages/ui-kit/control-showcase'
import { PatternShowcase } from 'src/view/pages/ui-kit/pattern-showcase'
import { PrimitiveShowcase } from 'src/view/pages/ui-kit/primitive-showcase'
import { showcaseCls as cls } from 'src/view/pages/ui-kit/showcase-styles'
import { withCssVars } from 'src/view/styles/classes'

const palette = {
  品牌: [
    'accent',
    'accent-strong',
    'accent-soft',
    'selection',
    'brand-ink',
    'brand-cyan',
    'brand-violet',
  ],
  表面: [
    'bg-canvas',
    'bg-surface',
    'bg-subtle',
    'bg-hover',
    'bg-scrim',
    'border-subtle',
    'border-strong',
  ],
  文字: [
    'text-primary',
    'text-body',
    'text-secondary',
    'text-muted',
    'selection-bg',
    'selection-text',
  ],
  状态: ['positive', 'danger', 'scrollbar-thumb', 'scrollbar-thumb-active'],
  深色工具条: [
    'bg-dock',
    'bg-dock-hover',
    'bg-dock-active',
    'text-on-dock',
    'text-on-dock-muted',
    'border-dock',
  ],
}

const Foundations = () => {
  const tokens = getComputedStyle(document.documentElement)
  return (
    <section id='palette'>
      <h2>界面色彩</h2>
      {Object.entries(palette).map(([group, names]) => (
        <div key={group}>
          <h3>{group}</h3>
          <div className={cls('palette')}>
            {names.map((name) => (
              <div key={name} className={cls('sample')}>
                <div className={cls('chip')} data-dock={name.includes('dock')}>
                  <span style={{ background: `var(--${name})` }} />
                </div>
                <code>--{name}</code>
                <small>{tokens.getPropertyValue(`--${name}`).trim()}</small>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}

const Scale = () => {
  const tokens = getComputedStyle(document.documentElement)
  return (
    <section className={cls('section')} id='scale'>
      <h2>圆角与间距</h2>
      {['radius', 'space'].map((scale) => (
        <div key={scale} className={cls('ruler')}>
          {(scale === 'radius'
            ? ['sm', 'md', 'lg', 'island']
            : ['xs', 'sm', 'md', 'lg', 'xl', '2xl']
          ).map((step) => {
            const token = `--${scale}-${step}`
            return (
              <div key={token} className={cls('sample')}>
                <div
                  className={cls('measure')}
                  data-scale={scale}
                  style={withCssVars(undefined, { '--measure': `var(${token})` })}
                />
                <code>{token}</code>
                <small>{tokens.getPropertyValue(token).trim()}</small>
              </div>
            )
          })}
        </div>
      ))}
    </section>
  )
}

export const UiKitPage = () => (
  <div className={cls()}>
    <nav className={cls('nav')} aria-label='设计系统'>
      <a href='#overview'>
        <BrandMark size={28} aria-hidden='true' />
        Sigma <span>UI Kit</span>
      </a>
      <div>基础</div>
      <a href='#palette'>界面色彩</a>
      <a href='#scale'>圆角与间距</a>
      <div>组件</div>
      <a href='#primitives'>标识与按钮</a>
      <a href='#fields'>输入与选择</a>
      <a href='#overlays'>菜单与反馈</a>
      <a href='#patterns'>悬浮岛与面板</a>
    </nav>
    <main className={cls('main')}>
      <header id='overview'>
        <strong>SIGMA 4.2 · DESIGN SYSTEM</strong>
        <h1>设计系统自检台</h1>
      </header>
      <Foundations />
      <Scale />
      <PrimitiveShowcase />
      <ControlShowcase />
      <PatternShowcase />
    </main>
  </div>
)

export default UiKitPage
