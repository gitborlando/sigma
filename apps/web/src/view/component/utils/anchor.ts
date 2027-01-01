import type { IXY } from '@gitborlando/geo'

type Size = Pick<DOMRectReadOnly, 'width' | 'height'>
type Bounds = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>

export const clampToViewport = (point: IXY, popup: Size, viewport: Size): IXY => ({
  x: Math.max(0, Math.min(point.x, viewport.width - popup.width)),
  y: Math.max(0, Math.min(point.y, viewport.height - popup.height)),
})

export const anchorToSide = (
  trigger: Bounds,
  popup: Size,
  viewport: Size,
  side: 'left' | 'right' | 'top' | 'bottom' = 'right',
  gap = 0,
): IXY => {
  const horizontal = side === 'left' || side === 'right'
  const before = horizontal ? trigger.left : trigger.top
  const end = horizontal ? trigger.right : trigger.bottom
  const after = (horizontal ? viewport.width : viewport.height) - end
  const extent = (horizontal ? popup.width : popup.height) + gap
  const preferBefore = side === 'left' || side === 'top'
  const useBefore = preferBefore
    ? before >= extent || before >= after
    : after < extent && before > after
  const offset = useBefore ? before - extent : end + gap
  const point = horizontal
    ? { x: offset, y: trigger.top }
    : { x: trigger.left, y: offset }
  return clampToViewport(point, popup, viewport)
}
