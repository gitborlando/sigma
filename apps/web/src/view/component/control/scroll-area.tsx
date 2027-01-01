import { ScrollArea as ArkScrollArea } from '@ark-ui/react/scroll-area'
import { css, cx } from '@emotion/css'
import { forwardRef, type ComponentPropsWithoutRef, type Ref } from 'react'
import { classes } from 'src/view/styles/classes'

export type ScrollAreaProps = ComponentPropsWithoutRef<'div'> & {
  viewportRef?: Ref<HTMLDivElement>
  orientation?: 'vertical' | 'horizontal' | 'both'
}

export const ScrollArea = forwardRef<HTMLDivElement, ScrollAreaProps>(
  ({ className, children, viewportRef, orientation = 'vertical', ...rest }, ref) => (
    <ArkScrollArea.Root
      {...rest}
      ref={ref}
      className={cx(cls(), className)}
      data-orientation={orientation}>
      <ArkScrollArea.Viewport
        ref={viewportRef}
        className={cls('viewport')}
        style={{
          overflowX: orientation === 'vertical' ? 'hidden' : 'auto',
          overflowY: orientation === 'horizontal' ? 'hidden' : 'auto',
        }}>
        <ArkScrollArea.Content
          className={cls('content')}
          style={{ minWidth: orientation === 'vertical' ? 0 : '100%' }}>
          {children}
        </ArkScrollArea.Content>
      </ArkScrollArea.Viewport>
      {orientation !== 'horizontal' && (
        <ArkScrollArea.Scrollbar orientation='vertical' className={cls('scrollbar')}>
          <ArkScrollArea.Thumb className={cls('thumb')} />
        </ArkScrollArea.Scrollbar>
      )}
      {orientation !== 'vertical' && (
        <ArkScrollArea.Scrollbar
          orientation='horizontal'
          className={cls('scrollbar')}>
          <ArkScrollArea.Thumb className={cls('thumb')} />
        </ArkScrollArea.Scrollbar>
      )}
      {orientation === 'both' && <ArkScrollArea.Corner />}
    </ArkScrollArea.Root>
  ),
)

const cls = classes(css`
  @layer local-components {
    & {
      position: relative;
      width: 100%;
      height: 100%;
      min-height: 0;
      min-width: 0;
      overflow: hidden;
    }
    &-viewport {
      overscroll-behavior: contain;
      width: 100%;
      height: 100%;
      scrollbar-width: none;
      &::-webkit-scrollbar {
        display: none;
      }
    }
    &-content {
      min-width: 0;
      width: 100%;
    }
    &[data-orientation='horizontal'] &-content,
    &[data-orientation='both'] &-content {
      min-width: 100%;
      width: max-content;
    }
    &-scrollbar {
      position: absolute;
      right: 0;
      bottom: 0;
      padding: calc(var(--space-xs) / 2);
      opacity: 0;
      transition: opacity 150ms;
      &[data-orientation='vertical'] {
        top: 0;
        width: var(--space-lg);
      }
      &[data-orientation='horizontal'] {
        left: 0;
        height: var(--space-lg);
      }
      &[data-orientation='vertical']:not([data-overflow-y]),
      &[data-orientation='horizontal']:not([data-overflow-x]) {
        display: none;
      }
      &[data-hover],
      &[data-scrolling],
      &[data-dragging] {
        opacity: 1;
      }
    }
    &-thumb {
      border-radius: var(--radius-md);
      background: var(--scrollbar-thumb);
      &[data-orientation='vertical'] {
        width: 100%;
      }
      &[data-orientation='horizontal'] {
        height: 100%;
      }
      &:hover,
      &[data-dragging] {
        background: var(--scrollbar-thumb-active);
      }
    }
  }
`)
