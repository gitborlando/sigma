import { css, keyframes } from '@emotion/css'
import type { FC } from 'react'
import { classes } from 'src/view/styles/classes'

const pulseBar = keyframes`
  0%, 100% { opacity: 0.65; }
  50% { opacity: 0.3; }
`

const pulseLogo = keyframes`
  0%, 100% { opacity: 0.25; transform: scale(0.95); }
  50% { opacity: 0.85; transform: scale(1.03); }
`

const leftLayers = [112, 88, 130, 98]

export const SkeletonLoading: FC = () => (
  <div className={cls()} role='status' aria-label='Loading editor'>
    <div className={cls('header')}>
      <div className={cls('header-bars')}>
        <div className={cls('bar')} style={{ width: 232, height: 12 }} />
        <div className={cls('bar')} style={{ width: 282, height: 12 }} />
      </div>
    </div>

    <div className={cls('body')}>
      <div className={cls('left')}>
        <div className={cls('left-group')}>
          <div className={cls('bar')} style={{ width: 190, height: 10 }} />
          <div className={cls('row')}>
            <div className={cls('bar')} style={{ width: 16, height: 16 }} />
            <div className={cls('bar')} style={{ width: 86, height: 10 }} />
          </div>
        </div>
        <div className={cls('divider')} />
        <div className={cls('left-group')}>
          <div className={cls('bar')} style={{ width: 56, height: 10 }} />
          <div className={cls('layer-list')}>
            {leftLayers.map((width, index) => (
              <div className={cls('row')} key={index}>
                <div className={cls('bar')} style={{ width: 14, height: 14 }} />
                <div className={cls('bar')} style={{ width, height: 10 }} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={cls('stage')}>
        <svg
          className={cls('logo')}
          viewBox='281 246 399 468'
          width='56'
          height='56'
          aria-hidden='true'>
          <path d='M281.0,246.0 L287.0,256.0 L301.0,274.0 L317.0,298.0 L326.0,309.0 L330.0,316.0 L356.0,351.0 L367.0,368.0 L379.0,383.0 L383.0,390.0 L389.0,397.0 L398.0,411.0 L404.0,418.0 L406.0,422.0 L412.0,429.0 L432.0,458.0 L438.0,465.0 L455.0,490.0 L462.0,498.0 L459.0,507.0 L452.0,522.0 L452.0,524.0 L449.0,529.0 L448.0,534.0 L445.0,539.0 L444.0,544.0 L437.0,560.0 L438.0,560.0 L453.0,541.0 L459.0,535.0 L467.0,524.0 L472.0,519.0 L475.0,514.0 L481.0,508.0 L493.0,492.0 L498.0,487.0 L513.0,467.0 L511.0,463.0 L480.0,422.0 L478.0,418.0 L440.0,367.0 L423.0,342.0 L393.0,302.0 L374.0,274.0 L375.0,273.0 L479.0,273.0 L479.0,272.0 L446.0,261.0 L443.0,261.0 L415.0,251.0 L412.0,251.0 L409.0,249.0 L400.0,246.0 L329.0,246.0 L328.0,247.0 L327.0,246.0 L325.0,247.0 L324.0,246.0 Z' />
          <path d='M466.0,246.0 L466.0,247.0 L484.0,253.0 L487.0,253.0 L500.0,258.0 L510.0,260.0 L529.0,267.0 L532.0,267.0 L556.0,275.0 L575.0,284.0 L584.0,290.0 L600.0,304.0 L614.0,322.0 L623.0,339.0 L623.0,341.0 L627.0,349.0 L631.0,361.0 L632.0,368.0 L646.0,368.0 L646.0,361.0 L645.0,360.0 L645.0,353.0 L644.0,352.0 L644.0,344.0 L643.0,343.0 L643.0,335.0 L642.0,334.0 L642.0,326.0 L641.0,325.0 L640.0,309.0 L639.0,308.0 L639.0,299.0 L638.0,298.0 L638.0,291.0 L637.0,290.0 L637.0,281.0 L636.0,280.0 L634.0,255.0 L633.0,254.0 L633.0,248.0 L632.0,246.0 L630.0,247.0 Z' />
          <path d='M282.0,713.0 L282.0,714.0 L640.0,714.0 L640.0,711.0 L643.0,704.0 L645.0,693.0 L648.0,686.0 L649.0,679.0 L652.0,672.0 L654.0,661.0 L658.0,650.0 L659.0,643.0 L665.0,625.0 L667.0,614.0 L674.0,593.0 L674.0,590.0 L678.0,578.0 L678.0,575.0 L680.0,571.0 L680.0,568.0 L668.0,568.0 L650.0,603.0 L634.0,626.0 L624.0,637.0 L613.0,646.0 L608.0,648.0 L604.0,651.0 L602.0,651.0 L596.0,654.0 L586.0,655.0 L585.0,656.0 L368.0,656.0 L367.0,655.0 L382.0,625.0 L384.0,623.0 L384.0,621.0 L413.0,564.0 L414.0,560.0 L416.0,558.0 L416.0,557.0 L415.0,557.0 L409.0,563.0 L395.0,581.0 L382.0,595.0 L360.0,622.0 L352.0,630.0 L352.0,631.0 L328.0,658.0 L324.0,664.0 L317.0,671.0 L308.0,683.0 Z' />
        </svg>
      </div>

      <div className={cls('right')}>
        <div className={cls('right-group')}>
          <div className={cls('tabs')}>
            <div className={cls('bar')} style={{ width: 46, height: 12 }} />
            <div className={cls('bar')} style={{ width: 46, height: 12 }} />
            <div className={cls('bar')} style={{ width: 46, height: 12 }} />
            <div className={cls('bar')} style={{ width: 46, height: 12 }} />
          </div>
          <div className={cls('section')}>
            <div className={cls('bar')} style={{ width: 62, height: 10 }} />
            <div className={cls('inputs')}>
              <div className={cls('bar')} style={{ width: 96, height: 28 }} />
              <div className={cls('bar')} style={{ width: 100, height: 28 }} />
            </div>
            <div className={cls('bar')} style={{ width: 180, height: 9 }} />
          </div>
          <div className={cls('section')}>
            <div className={cls('bar')} style={{ width: 62, height: 10 }} />
            <div className={cls('inputs')}>
              <div className={cls('bar')} style={{ width: 96, height: 28 }} />
              <div className={cls('bar')} style={{ width: 100, height: 28 }} />
            </div>
            <div className={cls('bar')} style={{ width: 180, height: 9 }} />
          </div>
        </div>
      </div>
    </div>
  </div>
)

const cls = classes(css`
  @layer local-components {
    display: grid;
    grid-template-rows: 48px 1fr;
    width: 100vw;
    height: 100vh;
    overflow: hidden;
    background: var(--bg-subtle);

    &-header {
      display: flex;
      align-items: center;
      padding: 0 16px;
      background: var(--bg-surface);
      border-bottom: var(--border-width) solid var(--border-color);
    }

    &-header-bars {
      display: flex;
      align-items: center;
      gap: 16px;
      will-change: opacity;
      animation: ${pulseBar} 1.8s ease-in-out 0.08s infinite;
    }

    &-body {
      display: grid;
      grid-template-columns: var(--floating-panel-width) 1fr var(
          --floating-panel-width
        );
      min-height: 0;
    }

    &-left,
    &-right {
      background: var(--bg-surface);
    }

    &-left {
      border-right: var(--border-width) solid var(--border-color);
    }

    &-right {
      border-left: var(--border-width) solid var(--border-color);
    }

    &-left-group {
      display: flex;
      flex-direction: column;
      gap: 18px;
      padding: 16px;
      will-change: opacity;
      animation: ${pulseBar} 1.8s ease-in-out infinite;
    }

    &-right-group {
      display: flex;
      flex-direction: column;
      gap: 32px;
      padding: 16px;
      will-change: opacity;
      animation: ${pulseBar} 1.8s ease-in-out 0.2s infinite;
    }

    &-divider {
      height: var(--border-width);
      margin-top: 106px;
      background: var(--border-color);
    }

    &-layer-list {
      display: flex;
      flex-direction: column;
      gap: 18px;
      padding-left: 12px;
    }

    &-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    &-tabs {
      display: flex;
      gap: 8px;
    }

    &-section {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    &-inputs {
      display: flex;
      gap: 12px;
    }

    &-bar {
      border-radius: var(--radius-sm);
      background: var(--bg-hover);
    }

    &-stage {
      display: grid;
      place-items: center;
      background: var(--bg-subtle);
    }

    &-logo {
      fill: var(--text-primary);
      will-change: opacity, transform;
      animation: ${pulseLogo} 1.8s ease-in-out infinite;
    }
  }
`)
