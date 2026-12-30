import type { ISplitText } from 'src/editor/render/text-break/text-breaker'

export const getUnderlinePath = (
  { lineHeight, fontSize }: S.Text['style'],
  lines: ISplitText[],
) => {
  const path = new Path2D()
  lines.forEach(({ start, width }, index) => {
    const y = index * lineHeight + fontSize
    path.moveTo(start, y)
    path.lineTo(start + width, y)
  })
  return path
}

export const addRoundRect = (
  path: Path2D,
  { width, height, radius }: S.Frame | S.Rect,
) => {
  path.roundRect(0, 0, width, height, radius)
}
