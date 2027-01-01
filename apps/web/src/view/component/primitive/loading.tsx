import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithRef } from 'react'
import { BrandMark } from 'src/view/component/primitive/brand-mark'
import { classes, withCssVars } from 'src/view/styles/classes'

export type LoadingProps = ComponentPropsWithRef<'div'> & { size?: number }

export const Loading = forwardRef<HTMLDivElement, LoadingProps>(
  ({ size, className, style, children, ...rest }, ref) => (
    <div
      {...rest}
      ref={ref}
      className={cx(cls(), className)}
      style={
        size === undefined
          ? style
          : withCssVars(style, { '--uib-size': `${size}px` })
      }>
      <span className={cls('mark')} aria-hidden='true'>
        {[0, 1, 2, 3, 4].map((layer) => (
          <BrandMark key={layer} size='100%' />
        ))}
      </span>
      {children}
    </div>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      display: grid;
      place-content: center;
      place-items: center;
      width: 100%;
      height: 100%;
      color: var(--brand-ink);
    }
    &-mark {
      position: relative;
      width: var(--uib-size, var(--size-lg));
      aspect-ratio: 1;
      color: var(--uib-color, currentColor);
    }
    &-mark > svg {
      position: absolute;
      inset: 0;
      animation: sigma-split var(--uib-speed, 1.8s) cubic-bezier(0.55, 0, 0.18, 1)
        infinite;
      &:first-child {
        color: var(--brand-cyan);
        --side: -1;
      }
      &:nth-child(2) {
        color: var(--brand-violet);
        --side: 1;
      }
      &:nth-child(n + 3) {
        animation-name: sigma-cut;
      }
      &:nth-child(3) {
        clip-path: inset(0 0 62%);
        --jump: -9%;
      }
      &:nth-child(4) {
        clip-path: inset(37.5% 0 43%);
        --jump: 19%;
      }
      &:nth-child(5) {
        clip-path: inset(56.5% 0 0);
        --jump: -4%;
      }
      @media (prefers-reduced-motion: reduce) {
        &:not(:last-child) {
          display: none;
        }
        &:last-child {
          animation: none;
          clip-path: none;
        }
      }
    }
    @keyframes sigma-split {
      0%,
      69%,
      100% {
        transform: translate(calc(var(--side) * 5%), calc(var(--side) * 4%));
      }
      18% {
        transform: translate(calc(var(--side) * 8%), calc(var(--side) * 6%));
      }
      24%,
      28% {
        transform: translateX(calc(var(--side) * 19%)) skewX(-5deg);
      }
      34% {
        transform: translateX(calc(var(--side) * -9%));
      }
      40%,
      47% {
        transform: none;
      }
      52% {
        transform: translate(calc(var(--side) * 11%), calc(var(--side) * 2%));
      }
    }
    @keyframes sigma-cut {
      0%,
      20%,
      39%,
      49%,
      59%,
      100% {
        transform: none;
      }
      23%,
      28% {
        transform: translateX(var(--jump));
      }
      32%,
      34% {
        transform: translateX(calc(var(--jump) * -0.65));
      }
      52%,
      54% {
        transform: translateX(calc(var(--jump) * 0.36));
      }
    }
  }
`)
