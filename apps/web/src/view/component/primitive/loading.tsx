import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithRef } from 'react'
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
      <svg
        className={cls('svg')}
        viewBox='0 0 37 37'
        preserveAspectRatio='xMidYMid meet'
        aria-hidden='true'>
        <path
          className={cls('track')}
          fill='none'
          strokeWidth='5'
          pathLength='100'
          d='M0.37 18.5 C0.37 5.772 5.772 0.37 18.5 0.37 S36.63 5.772 36.63 18.5 S31.228 36.63 18.5 36.63 S0.37 31.228 0.37 18.5'
        />
        <path
          className={cls('car')}
          fill='none'
          strokeWidth='5'
          pathLength='100'
          d='M0.37 18.5 C0.37 5.772 5.772 0.37 18.5 0.37 S36.63 5.772 36.63 18.5 S31.228 36.63 18.5 36.63 S0.37 31.228 0.37 18.5'
        />
      </svg>
      {children}
    </div>
  ),
)

const cls = classes(css`
  @layer local-components {
    display: grid;
    place-content: center;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--color);
    &-svg {
      height: var(--uib-size, var(--size-lg));
      width: var(--uib-size, var(--size-lg));
      transform-origin: center;
      overflow: visible;
    }
    &-car,
    &-track {
      stroke: var(--uib-color, currentColor);
      transition: stroke 0.5s ease;
    }
    &-car {
      stroke-dasharray: 15, 85;
      stroke-dashoffset: 0;
      stroke-linecap: round;
      animation: loading-travel var(--uib-speed, 0.9s) linear infinite;
      will-change: stroke-dasharray, stroke-dashoffset;
    }
    &-track {
      opacity: var(--uib-bg-opacity, 0.1);
    }
    @keyframes loading-travel {
      to {
        stroke-dashoffset: -100;
      }
    }
  }
`)
