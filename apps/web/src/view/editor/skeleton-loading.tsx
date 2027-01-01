import { css, keyframes } from '@emotion/css'
import { Fragment } from 'react'
import { t } from 'src/shared/i18n'
import { Island } from 'src/view/component/pattern/island'
import { BrandMark } from 'src/view/component/primitive/brand-mark'
import { Divider } from 'src/view/component/primitive/divider'
import { Loading } from 'src/view/component/primitive/loading'
import { shell } from 'src/view/editor/shell/layout'
import { classes } from 'src/view/styles/classes'

export const SkeletonLoading = () => (
  <div
    className={`${shell()} ${placeholder()}`}
    data-panels='true'
    role='status'
    aria-busy='true'
    aria-label={t('loading')}>
    <Island
      variant='rail'
      className={shell('left')}
      aria-hidden
      header={
        <>
          <BrandMark />
          <i />
          <b />
        </>
      }>
      <div className={placeholder('row')}>
        <i />
        <i />
        <b />
      </div>
      <div className={placeholder('row')}>
        <b />
        <i />
      </div>
      <div className={placeholder('fields')}>
        <u />
      </div>
      {Array.from({ length: 20 }, (_, index) => (
        <div key={index} className={placeholder('row')}>
          <b />
          <i />
        </div>
      ))}
    </Island>
    <Loading size={48} />
    <InspectorSkeleton />
    <Island variant='bar' className={shell('tools')} aria-hidden>
      {Array.from({ length: 8 }, (_, index) => (
        <Fragment key={index}>
          {(index === 2 || index === 7) && (
            <Divider orientation='vertical' length={20} space={3} />
          )}
          <i />
        </Fragment>
      ))}
    </Island>
    <Island variant='bar' className={shell('zoom')} aria-hidden>
      <em />
      <i />
      <em />
    </Island>
  </div>
)

const InspectorSkeleton = () => (
  <Island
    variant='rail'
    className={shell('right')}
    aria-hidden
    header={
      <>
        <em />
        <em />
        <em />
        <strong />
      </>
    }>
    <div className={placeholder('row')}>
      <i />
      <b />
    </div>
    {[6, 2, 1].map((count) => (
      <div key={count} className={placeholder('group')}>
        <div className={placeholder('row')}>
          <b />
          <i />
        </div>
        <div className={placeholder('fields')}>
          {Array.from({ length: count }, (_, index) => (
            <u key={index} />
          ))}
        </div>
        <div className={placeholder('row')}>
          <i />
          <b />
        </div>
      </div>
    ))}
  </Island>
)

const pulse = keyframes`50% { opacity: .45; }`
const placeholder = classes(css`
  @layer local-components {
    & [data-variant='rail'] > div:first-child,
    &-row {
      display: flex;
      align-items: center;
      gap: var(--space-lg);
      padding-inline: var(--space-xl);
    }
    &-row {
      height: var(--row-height);
    }
    &-row:nth-child(3n) {
      padding-left: var(--size-lg);
    }
    &-row:nth-child(even) i {
      width: 40%;
    }
    &-group {
      border-top: var(--border-width) solid var(--border-subtle);
      padding-block: var(--space-md);
    }
    &-fields {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-md);
      padding: var(--space-md) var(--space-xl);
    }
    & :is(b, i, em, strong, u) {
      display: block;
      background: var(--border-subtle);
      border-radius: var(--radius-sm);
      @media (prefers-reduced-motion: no-preference) {
        animation: ${pulse} 1.6s ease-in-out infinite;
      }
    }
    & i {
      width: var(--zoom-label-width);
      height: var(--space-lg);
    }
    & b {
      width: var(--space-xl);
      height: var(--space-xl);
    }
    & b:last-child,
    & strong {
      margin-left: auto;
    }
    & em {
      width: var(--size-sm);
      height: var(--size-sm);
      border-radius: 50%;
    }
    & strong {
      width: 30%;
      height: var(--size-md);
      background: var(--accent-soft);
    }
    & u {
      height: var(--size-sm);
    }
    & u:only-child {
      grid-column: 1 / -1;
    }
    & .${shell('tools')} i {
      width: var(--toolbar-button);
      height: var(--toolbar-button);
      border: var(--space-lg) solid var(--bg-surface);
    }
    & .${shell('zoom')} em {
      visibility: hidden;
    }
    @media (width < 960px) {
      & > [data-variant='rail'] {
        display: none;
      }
    }
  }
`)
