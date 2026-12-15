import { memoize } from 'es-toolkit'

const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' })
const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const trailingPunctuation = /^[\p{Pe}\p{Pf},.!?:;…。！？、，：；％%]+$/u
const space = ' '
const ellipsis = '…'

export type ISplitText = {
  width: number
  text: string
  start: number
  ellipsisDelta?: number
}

type TextFont = {
  fontFamily: string | string[]
  fontWeight: string | number
  fontStyle?: string
  fontSize: number
}

export function getCanvasFont({
  fontFamily,
  fontSize,
  fontStyle = 'normal',
  fontWeight,
}: TextFont) {
  return `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`
}

function* wordChunks(paragraph: string) {
  let chunk = ''
  for (const { segment } of wordSegmenter.segment(paragraph)) {
    if (chunk && chunk !== space && trailingPunctuation.test(segment)) {
      chunk += segment
      continue
    }
    if (chunk) yield chunk
    chunk = segment
  }
  if (chunk) yield chunk
}

export class TextBreaker {
  private createMeasureText = memoize((fontStyle: string) => {
    const canvas = new OffscreenCanvas(100, 100)
    const ctx = canvas.getContext('2d', { alpha: false })!

    ctx.font = fontStyle
    return memoize((string: string) => ctx.measureText(string))
  })

  measureText(text: string, fontStyle: string) {
    const measureText = this.createMeasureText(fontStyle)
    return measureText(text)
  }

  measureWidth(text: string, fontStyle: string) {
    const measureText = this.createMeasureText(fontStyle)
    return measureText(text).width
  }

  breakText(
    text: string,
    maxWidth: number,
    style: TextFont & { letterSpacing: number; align: 'left' | 'center' | 'right' },
    maxLines?: number,
  ): ISplitText[] {
    text = (text || '').trim().replace(/ +/g, space)
    if (!text) return []

    const { letterSpacing, align } = style
    const measureText = this.createMeasureText(getCanvasFont(style))
    const measure = (grapheme: string) => measureText(grapheme).width + letterSpacing
    const spaceWidth = measure(space)
    const splitText: ISplitText[] = []
    let line: string[] = []
    let width = 0
    let leadingSpace = false
    let truncated = false

    const addLine = () => {
      if (maxLines && splitText.length >= maxLines) {
        truncated = true
        return false
      }

      splitText.push({ text: line.join(''), width, start: 0 })
      line = []
      width = 0
      leadingSpace = false
      return true
    }

    paragraphs: for (const paragraph of text.split(/\r\n|\r|\n/)) {
      for (const chunk of wordChunks(paragraph.trim())) {
        if (chunk === space) {
          leadingSpace = line.length > 0
          continue
        }

        const graphemes = Array.from(
          graphemeSegmenter.segment(chunk),
          ({ segment }) => ({ segment, width: measure(segment) }),
        )
        const chunkWidth = graphemes.reduce(
          (sum, grapheme) => sum + grapheme.width,
          0,
        )
        if (
          line.length &&
          width + chunkWidth + (leadingSpace ? spaceWidth : 0) > maxWidth
        ) {
          if (!addLine()) break paragraphs
        }
        if (leadingSpace) {
          line.push(space)
          width += spaceWidth
          leadingSpace = false
        }
        for (const grapheme of graphemes) {
          if (
            line.length &&
            chunkWidth > maxWidth &&
            width + grapheme.width > maxWidth
          ) {
            if (!addLine()) break paragraphs
          }
          line.push(grapheme.segment)
          width += grapheme.width
        }
      }
      if (!addLine()) break
    }

    if (truncated) {
      const last = splitText[splitText.length - 1]
      const originalWidth = last.width
      const ellipsisWidth = measure(ellipsis)
      const graphemes = Array.from(graphemeSegmenter.segment(last.text))
      while (graphemes.length) {
        const tail = graphemes[graphemes.length - 1].segment
        if (last.width + ellipsisWidth <= maxWidth && tail !== space) break
        last.width -= measure(tail)
        graphemes.pop()
      }
      last.text = graphemes.map(({ segment }) => segment).join('') + ellipsis
      last.width += ellipsisWidth
      last.ellipsisDelta = last.width - originalWidth
    }

    for (const line of splitText) {
      if (align === 'center') line.start = (maxWidth - line.width) / 2
      if (align === 'right') line.start = maxWidth - line.width
    }
    return splitText
  }
}
