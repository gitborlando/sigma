import { ScrollArea as ArkScrollArea } from '@ark-ui/react/scroll-area'
import type { ComponentProps, Ref } from 'react'

type ScrollAreaProps = Pick<
  ComponentProps<'div'>,
  'className' | 'style' | 'children'
> & { viewportRef?: Ref<HTMLDivElement> }

export const ScrollArea = ({
  className,
  style,
  children,
  viewportRef,
}: ScrollAreaProps) => (
  <ArkScrollArea.Root className={cx(cls(), className)} style={style}>
    <ArkScrollArea.Viewport ref={viewportRef} className={cls('viewport')}>
      <ArkScrollArea.Content style={{ minWidth: 0, width: '100%' }}>
        {children}
      </ArkScrollArea.Content>
    </ArkScrollArea.Viewport>
    <ArkScrollArea.Scrollbar orientation='vertical' className={cls('scrollbar')}>
      <ArkScrollArea.Thumb className={cls('thumb')} />
    </ArkScrollArea.Scrollbar>
  </ArkScrollArea.Root>
)

const cls = classes(css`
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  &-viewport {
    width: 100%;
    height: 100%;
    scrollbar-width: none;
    &::-webkit-scrollbar {
      display: none;
    }
  }
  &-scrollbar {
    width: 10px;
    padding: 2px;
    opacity: 0;
    transition: opacity 150ms;
    &:not([data-overflow-y]) {
      display: none;
    }
    &[data-overflow-y] {
      &[data-hover],
      &[data-scrolling],
      &[data-dragging] {
        opacity: 1;
      }
    }
  }
  &-thumb {
    width: 100%;
    border-radius: 999px;
    background: rgba(0, 0, 0, 0.25);
    &:hover,
    &[data-dragging] {
      background: rgba(0, 0, 0, 0.4);
    }
  }
`)
