import { css, cx } from '@emotion/css'
import { XY, type IXY } from '@gitborlando/geo'
import { Dragger } from '@gitborlando/toolkit/browser'
import { X } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { FieldRow } from 'src/view/component/pattern/field-row'
import { Btn } from 'src/view/component/primitive/btn'
import { mergeRefs } from 'src/view/component/utils/merge-refs'
import { classes } from 'src/view/styles/classes'

export interface FloatingPanelProps extends Omit<
  ComponentPropsWithoutRef<'div'>,
  'title'
> {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onClose?: () => void
  title: ReactNode
  position?: IXY
  defaultPosition?: IXY
  onPositionChange?: (xy: IXY) => void
  onPositionCommit?: (xy: IXY) => void
  center?: boolean
  width?: number
  height?: number
  headerSlot?: ReactNode
  headerActions?: ReactNode
  clickAwayClose?: boolean
  portalContainer?: Element | null
  closeLabel?: string
}

const raisePanel = (panel: HTMLDivElement) => {
  const siblings = panel.parentElement!.querySelectorAll<HTMLElement>(
    ':scope > [data-floating-panel]',
  )
  const order = (node: HTMLElement) =>
    Number(node.style.getPropertyValue('--panel-order'))
  const panels = Array.from(siblings).filter((node) => node !== panel)
  panels.sort((a, b) => order(a) - order(b))
  panels.push(panel)
  panels.forEach((node, index) =>
    node.style.setProperty('--panel-order', `${index}`),
  )
}

export const FloatingPanel = forwardRef<HTMLDivElement, FloatingPanelProps>(
  (
    {
      open = true,
      onOpenChange,
      onClose,
      title,
      position,
      defaultPosition,
      onPositionChange,
      onPositionCommit,
      center,
      width,
      height,
      headerSlot,
      headerActions,
      clickAwayClose,
      portalContainer,
      closeLabel = 'Close',
      className,
      children,
      style,
      onMouseDown,
      onPointerDownCapture,
      ...rest
    },
    ref,
  ) => {
    const panelRef = useRef<HTMLDivElement>(null)
    const pendingOutsidePress = useRef<PointerEvent | null>(null)
    const [localPosition, setLocalPosition] = useState(
      defaultPosition ?? XY.$(480, 240),
    )
    const currentPosition = position ?? localPosition
    const close = () => {
      onOpenChange?.(false)
      onClose?.()
    }

    useLayoutEffect(() => {
      const panel = panelRef.current
      if (!open || !panel) return
      raisePanel(panel)
    }, [open, portalContainer])

    useLayoutEffect(() => {
      const panel = panelRef.current
      if (!open || !center || position || defaultPosition || !panel) return
      const bounds = panel.getBoundingClientRect()
      setLocalPosition(
        XY.$((innerWidth - bounds.width) / 2, (innerHeight - bounds.height) / 2),
      )
    }, [open, center, position, defaultPosition])

    useEffect(() => {
      if (!open || !clickAwayClose) return
      let timer: ReturnType<typeof setTimeout> | undefined
      const handlePointerDown = (event: PointerEvent) => {
        clearTimeout(timer)
        if (panelRef.current && event.composedPath().includes(panelRef.current))
          return
        pendingOutsidePress.current = event
        // React capture includes descendants rendered through Ark portals, even if
        // the popup unmounts before the corresponding mousedown.
        timer = setTimeout(() => {
          if (pendingOutsidePress.current === event) close()
          pendingOutsidePress.current = null
        }, 0)
      }
      document.addEventListener('pointerdown', handlePointerDown, true)
      return () => {
        document.removeEventListener('pointerdown', handlePointerDown, true)
        clearTimeout(timer)
        pendingOutsidePress.current = null
      }
    }, [open, clickAwayClose, onOpenChange, onClose])

    if (!open) return null

    return createPortal(
      <div
        {...rest}
        data-floating-panel=''
        ref={mergeRefs(ref, panelRef)}
        className={cx(cls(), className)}
        style={{
          ...style,
          left: currentPosition.x,
          top: currentPosition.y,
          ...(width !== undefined && { width }),
          ...(height !== undefined && { height }),
        }}
        onMouseDown={(event) => {
          onMouseDown?.(event)
          event.stopPropagation()
        }}
        onPointerDownCapture={(event) => {
          pendingOutsidePress.current = null
          if (panelRef.current) raisePanel(panelRef.current)
          onPointerDownCapture?.(event)
        }}>
        <FieldRow
          variant='header'
          size='lg'
          label={title}
          className={cls('header')}
          onMouseDown={(event) => {
            if (event.button !== 0) return
            event.preventDefault()
            const start = currentPosition
            let lastPosition = start
            new Dragger({ useRafThrottle: false })
              .onMove(({ shift }) => {
                lastPosition = XY.of(start).plus(shift).$()
                if (position === undefined) setLocalPosition(lastPosition)
                onPositionChange?.(lastPosition)
              })
              .onDestroy(({ moved }) => {
                if (moved) onPositionCommit?.(lastPosition)
              })
              .start(event)
          }}>
          <div
            className={cls('actions')}
            onMouseDown={(event) => event.stopPropagation()}>
            {headerSlot}
            {headerActions}
            <Btn
              size='xs'
              aria-label={closeLabel}
              icon={<X className={cls('close-icon')} />}
              onClick={close}
            />
          </div>
        </FieldRow>
        <div className={cls('content')}>{children}</div>
      </div>,
      portalContainer ??
        document.querySelector('#drag-panel-portal') ??
        document.body,
    )
  },
)

const cls = classes(css`
  @layer local-components {
    & {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      width: var(--floating-panel-width);
      height: fit-content;
      background: var(--bg-surface);
      color: var(--text-primary);
      position: fixed;
      overflow: hidden;
      box-shadow: var(--shadow-popup);
      border-radius: var(--radius-lg);
      z-index: min(
        calc(var(--z-panel) + var(--panel-order, 0)),
        calc(var(--z-dialog) - 1)
      );
    }
    &-header {
      gap: var(--space-md);
      padding-inline: var(--space-lg) var(--space-sm);
      border-bottom: var(--border-width) solid var(--border-subtle);
      cursor: move;
    }
    &-actions {
      display: flex;
      align-items: center;
      gap: var(--space-xs);
      cursor: default;
    }
    &-close-icon {
      width: var(--icon-size-sm);
      height: var(--icon-size-sm);
    }
    &-content {
      height: 100%;
      min-height: 0;
      overflow: hidden;
    }
  }
`)
