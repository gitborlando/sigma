import { IRect, type IXY, XY } from '@gitborlando/geo'

export type TRBL = 'top' | 'right' | 'bottom' | 'left'

export const snapGridRound = (value: number, snapToGrid: boolean) =>
  snapToGrid ? Math.round(value) : value

export const snapGridRoundXY = (xy: IXY, snapToGrid: boolean) =>
  XY.$(snapGridRound(xy.x, snapToGrid), snapGridRound(xy.y, snapToGrid))

export const snapGridRoundRect = (rect: IRect, snapToGrid: boolean): IRect => {
  const { x, y, width, height } = rect
  const snapStart = snapGridRoundXY(XY.$(x, y), snapToGrid)
  const snapEnd = snapGridRoundXY(XY.$(x + width, y + height), snapToGrid)
  return {
    ...snapStart,
    width: snapEnd.x - snapStart.x,
    height: snapEnd.y - snapStart.y,
  }
}

export const snapHalfPixel = (position: number) => Math.floor(position) + 0.5
