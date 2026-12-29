import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, type ReactNode } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'

export const DesignFieldComp: FC<{ children: ReactNode }> = observer(
  ({ children }) => {
    return (
      <G vertical='auto 1fr' className={cls()}>
        {children}
      </G>
    )
  },
)

export const DesignFieldHeaderComp: FC<{ title: string; headerSlot: ReactNode }> =
  observer(({ title, headerSlot }) => {
    return (
      <G horizontal='auto 1fr' center className={cls('header')}>
        <h4 className={cls('header-title')}>{title}</h4>
        <G horizontal center className={cls('header-slot')}>
          {headerSlot}
        </G>
      </G>
    )
  })

export const DesignFieldContentComp: FC<{ children: ReactNode }> = observer(
  ({ children }) => {
    return (
      <G className={cls('content')} gap={8}>
        {children}
      </G>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    padding-inline: 12px 6px;
    padding-top: 6px;
    height: fit-content;
    border-bottom: var(--border-width) solid var(--border-color);
    &-header {
      height: 28px;
      margin-bottom: 6px;
      &-title {
        font-size: var(--font-size-sm);
        font-weight: var(--font-weight-heading);
        line-height: var(--line-height-head);
        color: #2e2e2e;
      }
      &-slot {
        justify-content: end;
      }
    }
    &-content {
      align-content: start;
      margin-bottom: 12px;
    }
  }
`)
