import type { HtmlSandbox } from 'src/editor/ai/html-sandbox'
import {
  readBackground,
  readBorders,
  readRadius,
  readShadow,
  readSolidFill,
  readTypography,
} from 'src/editor/ai/html-style'
import {
  aiOperationLimit,
  type AiCreate,
  type AiEditResult,
} from 'src/editor/ai/schema'

type BakeParent = { id: string; x: number; y: number; depth: number }
type BakeContext = { operations: AiEditResult['operations']; view: Window }
type Box = { x: number; y: number; width: number; height: number }

const invisibleStyle = (style: CSSStyleDeclaration) =>
  style.display === 'none' ||
  style.visibility !== 'visible' ||
  Number(style.opacity) === 0

const nameOf = (element: Element) => element.getAttribute('data-name')?.trim()

const emit = (context: BakeContext, parent: BakeParent, node: AiCreate['node']) => {
  if (
    context.operations.length >= aiOperationLimit ||
    node.width <= 0 ||
    node.height <= 0
  )
    return
  const id = `$html${context.operations.length}`
  context.operations.push({
    op: 'create',
    id,
    parentId: parent.id,
    node: {
      ...node,
      x: node.x - parent.x,
      y: node.y - parent.y,
      width: Math.min(node.width, 10000),
      height: Math.min(node.height, 10000),
    },
  })
  return id
}

const bakeText = (
  context: BakeContext,
  parent: BakeParent,
  textNode: Node,
  opacity: number,
) => {
  const element = textNode.parentElement
  if (!element || !textNode.textContent?.trim()) return
  const style = context.view.getComputedStyle(element)
  const fill = readSolidFill(style.color)
  if (!fill) return

  const range = element.ownerDocument.createRange()
  range.selectNodeContents(textNode)
  const bounds = range.getBoundingClientRect()
  if (bounds.width <= 0 || bounds.height <= 0) return
  const typography = readTypography(style)
  const content = (
    style.whiteSpace.startsWith('pre')
      ? textNode.textContent
      : textNode.textContent.replace(/\s+/g, ' ')
  )
    .trim()
    .slice(0, 500)
  const margin = Math.max(4, Math.ceil((typography.fontSize ?? 14) * 0.25))
  const toleranceOffset = { left: 0, center: margin / 2, right: margin }
  emit(context, parent, {
    type: 'text',
    name: nameOf(element) || content.slice(0, 12),
    opacity,
    fill,
    x: bounds.x - toleranceOffset[typography.align ?? 'left'],
    y: bounds.y,
    width: bounds.width + margin,
    height: bounds.height,
    text: { ...typography, content },
  })
}

const dividerBox = (
  side: 'top' | 'right' | 'bottom' | 'left',
  bounds: DOMRect,
  width: number,
): Box => {
  if (side === 'top' || side === 'bottom')
    return {
      x: bounds.x,
      y: side === 'top' ? bounds.top : bounds.bottom - width,
      width: bounds.width,
      height: width,
    }
  return {
    x: side === 'left' ? bounds.left : bounds.right - width,
    y: bounds.y,
    width,
    height: bounds.height,
  }
}

const visibleChildren = (element: Element, view: Window) =>
  [...element.childNodes].filter((child) => {
    if (child.nodeType === Node.TEXT_NODE) return !!child.textContent?.trim()
    if (child.nodeType !== Node.ELEMENT_NODE) return false
    const childElement = child as Element
    return (
      childElement.localName !== 'br' &&
      !invisibleStyle(view.getComputedStyle(childElement))
    )
  })

const elementPaint = (style: CSSStyleDeclaration, bounds: DOMRect) => {
  const radius = readRadius(style, bounds)
  const fill = readBackground(style)
  const { stroke, dividers } = readBorders(style)
  const shadow = readShadow(style.boxShadow)
  const clips =
    radius > 0 && style.overflowX === 'hidden' && style.overflowY === 'hidden'
  const visible = !!(
    fill ||
    stroke ||
    dividers.length ||
    shadow ||
    Number(style.opacity) < 1 ||
    clips
  )
  return { radius, fill, stroke, shadow, dividers, visible }
}

const shapeType = (
  parent: BakeParent,
  hasChildren: boolean,
  bounds: DOMRect,
  radius: number,
) => {
  if (parent.depth === 0 || (hasChildren && parent.depth < 7)) return 'frame'
  const circle =
    Math.abs(bounds.width - bounds.height) < 0.5 && radius >= bounds.width / 2 - 0.25
  return circle && !hasChildren ? 'ellipse' : 'rect'
}

const bakeElement = (
  context: BakeContext,
  parent: BakeParent,
  element: Element,
  inheritedOpacity: number,
) => {
  if (context.operations.length >= aiOperationLimit) return
  const style = context.view.getComputedStyle(element)
  if (invisibleStyle(style)) return
  const bounds = element.getBoundingClientRect()
  const children = visibleChildren(element, context.view)
  const opacity = inheritedOpacity * Number(style.opacity)
  const { visible, dividers, ...paint } = elementPaint(style, bounds)
  const type = shapeType(parent, children.length > 0, bounds, paint.radius)

  if (parent.depth === 0 || visible) {
    const { x, y, width, height } = bounds
    const fill =
      paint.fill ?? ({ type: 'solid', color: '#000000', alpha: 0 } as const)
    const id = emit(context, parent, {
      ...paint,
      type,
      fill,
      name: nameOf(element),
      x,
      y,
      width,
      height,
      opacity,
    })
    if (id && type === 'frame') parent = { id, x, y, depth: parent.depth + 1 }
  }
  for (const child of children) {
    if (child.nodeType === Node.TEXT_NODE) bakeText(context, parent, child, opacity)
    else bakeElement(context, parent, child as Element, opacity)
  }
  for (const { side, stroke: edge } of dividers)
    emit(context, parent, {
      ...dividerBox(side, bounds, edge.width),
      type: 'rect',
      name: '分割线',
      opacity,
      fill: { type: 'solid', color: edge.color, alpha: edge.alpha },
    })
}

export const bakeHtmlToAiEdit = (
  sandbox: HtmlSandbox,
  fallbackSummary = '',
): AiEditResult => {
  const operations: AiEditResult['operations'] = []
  const board = sandbox.root?.firstElementChild
  const view = board?.ownerDocument.defaultView
  if (!board || !view) return { summary: fallbackSummary.slice(0, 80), operations }

  const bounds = board.getBoundingClientRect()
  const summary =
    board.getAttribute('data-summary')?.trim() || nameOf(board) || fallbackSummary
  if (bounds.width > 0 && bounds.height > 0)
    bakeElement(
      { operations, view },
      { id: '@page', x: bounds.x, y: bounds.y, depth: 0 },
      board,
      1,
    )
  return { summary: summary.slice(0, 80), operations }
}
