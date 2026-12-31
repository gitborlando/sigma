const appearance = document.querySelector<HTMLElement>('section.appearance')!
const panels = [
  document.querySelector<HTMLElement>('section.fill')!,
  ...document.querySelectorAll<HTMLElement>('section.collapsed'),
]
const icon = (name: string) => document.querySelector(`.lucide-${name}`)!.outerHTML
const icons = {
  plus: icon('plus'),
  minus: icon('minus'),
  eye: icon('eye'),
  blend: icon('blend'),
  down: icon('chevron-down'),
  style: icon('diamond'),
}
const blends = {
  normal: '正常',
  darken: '变暗',
  multiply: '正片叠底',
  'color-burn': '颜色加深',
  lighten: '变亮',
  screen: '滤色',
  'color-dodge': '颜色减淡',
  overlay: '叠加',
  'soft-light': '柔光',
  'hard-light': '强光',
  difference: '差值',
  exclusion: '排除',
  hue: '色相',
  saturation: '饱和度',
  color: '颜色',
  luminosity: '明度',
}
const fills = {
  solid: '纯色',
  linear: '线性渐变',
  radial: '径向渐变',
  conic: '角度渐变',
  image: '图像',
}
const sizes = { cover: '填充', contain: '适应', stretch: '拉伸', tile: '平铺' }
const effects = {
  outer: '投影',
  inner: '内阴影',
  blur: '图层模糊',
  backdrop: '背景模糊',
}
const sides = { inside: '内部', center: '居中', outside: '外部' }
const edges = {
  all: '全部边',
  top: '上边',
  right: '右边',
  bottom: '下边',
  left: '左边',
}
const patterns = { solid: '实线', dashed: '虚线' }
const caps = { butt: '平头', square: '方头', round: '圆头' }
const joins = { miter: '斜接', round: '圆角连接', bevel: '斜角' }
type Layer = { hidden: boolean; color: string; alpha: number }
type Stop = { color: string; offset: number; alpha: number }
type Fill = Layer & {
  type: keyof typeof fills
  stops: Stop[]
  angle: number
  size: keyof typeof sizes
  image: string
}
type Stroke = Layer & {
  width: number
  side: keyof typeof sides
  edge: keyof typeof edges
  pattern: keyof typeof patterns
  dash: number
  gap: number
  cap: keyof typeof caps
  join: keyof typeof joins
}
type Effect = Layer & {
  type: keyof typeof effects
  x: number
  y: number
  blur: number
  spread: number
}
type Paint = {
  fill: Fill[]
  stroke: Stroke[]
  effect: Effect[]
  filter: string
  backdrop: string
  solid: string
  shadow: string
  vector?: { viewBox: string; path: string }
}
type Entry = Fill | Stroke | Effect
type Control = HTMLInputElement & { alpha: number }
type Section = 'fill' | 'stroke' | 'effect'
const kinds: Section[] = ['fill', 'stroke', 'effect']
const titles = { fill: '填充', stroke: '描边', effect: '效果' }
const layer = (color: string, alpha = 100): Layer => ({
  color,
  alpha,
  hidden: false,
})
const fill = (color: string, alpha = 100): Fill => ({
  ...layer(color, alpha),
  type: 'solid',
  angle: 135,
  size: 'cover',
  image: '',
  stops: [],
})
const stroke = (): Stroke => ({
  ...layer('#20212b'),
  width: 1,
  side: 'inside',
  edge: 'all',
  pattern: 'solid',
  dash: 8,
  gap: 4,
  cap: 'butt',
  join: 'miter',
})
const rgba = (css: string) => {
  const [r, g, b, a = 1] = css.match(/[\d.]+/g)!.map(Number)
  return layer(
    '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join(''),
    Math.round(a * 100),
  )
}

const initialFills = (node: HTMLElement, css: CSSStyleDeclaration): Fill[] => {
  const text = node.dataset.kind === 'text'
  const { color, alpha } = rgba(text ? css.color : css.backgroundColor)
  const layers = alpha ? [fill(color, alpha)] : []
  if (text) return layers

  const orbit =
    node.matches('.sculpture') && node.querySelector(':scope > svg:not(.sp-outline)')
  let image =
    node instanceof HTMLImageElement ? `url("${node.src}")` : css.backgroundImage
  if (orbit)
    image = `url("data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(orbit))}")`
  if (image.startsWith('url(')) {
    const photo = fill('#ffffff')
    photo.type = 'image'
    photo.image = image
    if (css.backgroundSize === 'contain' || css.objectFit === 'contain')
      photo.size = 'contain'
    if (orbit || css.backgroundSize === '100% 100%') photo.size = 'stretch'
    layers.unshift(photo)
  } else if (image.includes('gradient(')) {
    const colors = [...image.matchAll(/(rgba?\([^)]+\))(?: ([\d.]+)%)?/g)]
    if (colors.length < 2) return layers
    const gradient = fill(rgba(colors[0][1]).color)
    gradient.type = 'linear'
    if (image.startsWith('radial')) gradient.type = 'radial'
    if (image.startsWith('conic')) gradient.type = 'conic'
    gradient.angle = Number(image.match(/(-?[\d.]+)deg/)?.[1] ?? 180)
    gradient.stops = colors.map(([, cssColor, offset], i) => ({
      ...rgba(cssColor),
      offset: Number(offset ?? Math.round((i * 100) / (colors.length - 1))),
    }))
    layers.unshift(gradient)
  }
  return layers
}

// Resource swatches can set a solid color directly, independently of the inspector.
const solidColor = (node: HTMLElement) =>
  node.dataset.kind === 'text' ? node.style.color : node.style.backgroundColor
const readVector = (node: HTMLElement, css: CSSStyleDeclaration, paint: Paint) => {
  if (!['line', 'pen', 'pencil'].includes(node.dataset.kind!)) return
  const source = css.backgroundImage.match(/^url\("data:image\/svg\+xml,([^"]+)"\)$/)
  if (!source) return
  const svg = new DOMParser().parseFromString(
    decodeURIComponent(source[1]),
    'image/svg+xml',
  )
  const path = svg.querySelector('path')
  if (!path) return
  paint.vector = {
    viewBox: svg.documentElement.getAttribute('viewBox')!,
    path: path.getAttribute('d')!,
  }
  const color = path.getAttribute('fill')
  paint.fill = color && color !== 'none' ? [fill(color)] : []
  const line = stroke()
  line.side = 'center'
  line.color = path.getAttribute('stroke') || '#343450'
  line.width = Number(path.getAttribute('stroke-width'))
  line.cap = path.getAttribute('stroke-linecap') as Stroke['cap']
  line.join = path.getAttribute('stroke-linejoin') as Stroke['join']
  paint.stroke.push(line)
}

const readShadows = (css: string, paint: Paint) => {
  for (const shadow of css.split(/,(?![^()]*\))/)) {
    const color = shadow.match(/rgba?\([^)]+\)/)?.[0]
    if (!color) continue
    const [x, y, blur, spread] = [...shadow.matchAll(/(-?[\d.]+)px/g)].map((match) =>
      Number(match[1]),
    )
    const inside = shadow.includes('inset')
    if (!x && !y && !blur && spread > 0) {
      paint.stroke.push({
        ...stroke(),
        ...rgba(color),
        width: spread,
        side: inside ? 'inside' : 'outside',
      })
    } else
      paint.effect.push({
        ...rgba(color),
        x,
        y,
        blur,
        spread,
        type: inside ? 'inner' : 'outer',
      })
  }
}

const readFilters = (css: string, type: 'blur' | 'backdrop', paint: Paint) => {
  if (css === 'none') return ''
  return css
    .replace(/blur\(([\d.]+)px\)/g, (_, radius) => {
      paint.effect.push({
        ...layer('#181a35', 25),
        type,
        x: 0,
        y: 4,
        blur: Number(radius),
        spread: 0,
      })
      return ''
    })
    .trim()
}

const readPaint = (node: HTMLElement): Paint => {
  const solid = solidColor(node)
  if (node.dataset.paint) {
    const paint: Paint = JSON.parse(node.dataset.paint)
    if (paint.solid !== solid)
      paint.fill = initialFills(node, getComputedStyle(node))
    if (paint.shadow !== node.style.boxShadow) {
      paint.effect = paint.effect.filter(
        (effect) => effect.type === 'blur' || effect.type === 'backdrop',
      )
      readShadows(getComputedStyle(node).boxShadow, paint)
    }
    return paint
  }
  const css = getComputedStyle(node)
  const paint: Paint = {
    fill: initialFills(node, css),
    stroke: [],
    effect: [],
    solid,
    shadow: node.style.boxShadow,
    filter: '',
    backdrop: '',
  }
  readVector(node, css, paint)
  const width = parseFloat(css.borderWidth)
  if (width && css.borderColor.startsWith('rgb'))
    paint.stroke.push({
      ...stroke(),
      ...rgba(css.borderColor),
      width,
      pattern: css.borderStyle === 'dashed' ? 'dashed' : 'solid',
    })
  readShadows(css.boxShadow, paint)
  paint.filter = readFilters(css.filter, 'blur', paint)
  paint.backdrop = readFilters(css.backdropFilter, 'backdrop', paint)
  return paint
}

const tint = ({ color, alpha }: Pick<Layer, 'color' | 'alpha'>, factor = 100) =>
  color +
  Math.round((alpha * factor * 255) / 10000)
    .toString(16)
    .padStart(2, '0')
const background = (paint: Fill) => {
  if (paint.type === 'solid') return `linear-gradient(${tint(paint)},${tint(paint)})`
  if (paint.type === 'image') {
    if (!paint.image) return 'none'
    const sizing = {
      tile: 'center / auto repeat',
      stretch: 'center / 100% 100% no-repeat',
      contain: 'center / contain no-repeat',
      cover: 'center / cover no-repeat',
    }
    const faded = `-webkit-cross-fade(linear-gradient(transparent,transparent),${paint.image},${paint.alpha / 100})`
    const source =
      paint.alpha < 100 && CSS.supports('background-image', faded)
        ? faded
        : paint.image
    return `${source} ${sizing[paint.size]}`
  }

  const stops = [...paint.stops]
    .sort((a, b) => a.offset - b.offset)
    .map((stop) => `${tint(stop, paint.alpha)} ${stop.offset}%`)
    .join(',')
  if (paint.type === 'radial') return `radial-gradient(ellipse at center,${stops})`
  if (paint.type === 'conic')
    return `conic-gradient(from ${paint.angle}deg,${stops})`
  return `linear-gradient(${paint.angle}deg,${stops})`
}

const applyFill = (node: HTMLElement, layers: Fill[]) => {
  const visible = layers.filter(
    (paint) =>
      !paint.hidden && paint.alpha && (paint.type !== 'image' || paint.image),
  )
  const text = node.dataset.kind === 'text'
  const simple = visible.length === 1 && visible[0].type === 'solid'
  if (text && (!visible.length || simple)) {
    node.style.color = simple ? tint(visible[0]) : 'transparent'
    if (node.style.backgroundClip === 'text') node.style.background = ''
    return
  }

  if (node instanceof HTMLImageElement)
    node.style.objectPosition = '100000px 100000px'
  if (node.matches('.sculpture'))
    node.querySelector(':scope > svg:not(.sp-outline)')?.remove()
  node.style.background = simple
    ? tint(visible[0])
    : visible.map(background).join(',') || 'transparent'
  if (text) {
    node.style.backgroundClip = 'text'
    node.style.color = 'transparent'
  }
}

const strokes = (layers: Stroke[]) => {
  const shadows: string[] = []
  let inside = 0,
    outside = 0
  for (const stroke of layers) {
    if (stroke.hidden || !stroke.width || !stroke.alpha) continue
    const width = stroke.side === 'center' ? stroke.width / 2 : stroke.width
    if (stroke.side !== 'outside')
      shadows.push(`inset 0 0 0 ${(inside += width)}px ${tint(stroke)}`)
    if (stroke.side !== 'inside')
      shadows.push(`0 0 0 ${(outside += width)}px ${tint(stroke)}`)
  }
  return shadows
}

const svgNS = 'http://www.w3.org/2000/svg'
const drawStroke = (node: HTMLElement, line: Stroke, vector?: Paint['vector']) => {
  const svg = document.createElementNS(svgNS, 'svg')
  svg.classList.add('sp-outline')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('stroke', line.color)
  svg.setAttribute('stroke-opacity', String(line.alpha / 100))
  svg.setAttribute('stroke-width', String(line.width))
  svg.setAttribute('stroke-linecap', line.cap)
  svg.setAttribute('stroke-linejoin', line.join)
  if (line.pattern === 'dashed')
    svg.setAttribute('stroke-dasharray', `${line.dash} ${line.gap}`)
  if (vector) {
    svg.setAttribute('viewBox', vector.viewBox)
    svg.setAttribute('preserveAspectRatio', 'none')
    const path = document.createElementNS(svgNS, 'path')
    path.setAttribute('d', vector.path)
    svg.append(path)
  } else {
    const inset = ({ inside: 1, center: 0, outside: -1 }[line.side] * line.width) / 2
    svg.style.setProperty('--sp-inset', `${inset}px`)
    if (line.edge === 'all') {
      const rect = document.createElementNS(svgNS, 'rect')
      rect.setAttribute('width', '100%')
      rect.setAttribute('height', '100%')
      rect.setAttribute(
        'rx',
        getComputedStyle(node).borderTopLeftRadius.split(' ')[0],
      )
      svg.append(rect)
    } else {
      const edge = document.createElementNS(svgNS, 'line')
      if (line.edge === 'right') edge.setAttribute('x1', '100%')
      if (line.edge === 'bottom') edge.setAttribute('y1', '100%')
      if (line.edge !== 'left') edge.setAttribute('x2', '100%')
      if (line.edge !== 'top') edge.setAttribute('y2', '100%')
      svg.append(edge)
    }
  }
  node.append(svg)
}

const applyVector = (node: HTMLElement, paint: Paint) => {
  node.style.background = 'none'
  node.querySelector(':scope > .sp-vector-fill')?.remove()
  if (!paint.fill.length) return
  const mask = document.createElementNS(svgNS, 'svg')
  mask.setAttribute('viewBox', paint.vector!.viewBox)
  mask.setAttribute('preserveAspectRatio', 'none')
  const path = document.createElementNS(svgNS, 'path')
  path.setAttribute('d', paint.vector!.path)
  mask.append(path)
  const shape = document.createElement('span')
  shape.className = 'sp-vector-fill'
  shape.style.mask = `url("data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(mask))}") center / 100% 100% no-repeat`
  applyFill(shape, paint.fill)
  node.prepend(shape)
}

const applyEffects = (node: HTMLElement, paint: Paint) => {
  if (parseFloat(getComputedStyle(node).borderWidth)) node.style.border = 'none'
  node.querySelectorAll(':scope > .sp-outline').forEach((svg) => svg.remove())
  const custom =
    paint.vector ||
    paint.stroke.some(
      (line) =>
        line.edge !== 'all' || line.pattern === 'dashed' || line.join !== 'miter',
    )
  const shadows = custom ? [] : strokes(paint.stroke)
  if (custom) {
    if (getComputedStyle(node).position === 'static')
      node.style.position = 'relative'
    for (const line of [...paint.stroke].reverse()) {
      if (!line.hidden && line.width && line.alpha)
        drawStroke(node, line, paint.vector)
    }
  }
  const filters: string[] = [],
    backdrops: string[] = []
  for (const effect of paint.effect) {
    if (effect.hidden) continue
    const { type, x, y, blur, spread } = effect
    if (type === 'blur') filters.push(`blur(${blur}px)`)
    else if (type === 'backdrop') backdrops.push(`blur(${blur}px)`)
    else
      shadows.push(
        `${type === 'inner' ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px ${tint(effect)}`,
      )
  }
  node.style.boxShadow = shadows.join(',') || 'none'
  node.style.filter = [...filters, paint.filter].filter(Boolean).join(' ') || 'none'
  node.style.backdropFilter =
    [...backdrops, paint.backdrop].filter(Boolean).join(' ') || 'none'
}

S.restoreVector = (node: HTMLElement, encoded: string) => {
  const source = JSON.parse(encoded)
  if (!source.vector) return
  const { viewBox, path } = source.vector
  if (
    typeof viewBox !== 'string' ||
    !/^0 0 [\d.]+ [\d.]+$/.test(viewBox) ||
    typeof path !== 'string' ||
    !/^M[\d., eE+-]+Z?$/.test(path)
  )
    throw new Error('无效的路径')
  const paint: Paint = {
    fill: [],
    stroke: [],
    effect: [],
    solid: '',
    shadow: '',
    filter: '',
    backdrop: '',
    vector: { viewBox, path },
  }
  const safeColor = (value: Layer) => {
    if (!/^#[0-9a-f]{6}$/i.test(value.color) || !Number.isFinite(value.alpha))
      throw new Error('无效的路径颜色')
    return {
      color: value.color,
      alpha: Math.min(100, Math.max(0, value.alpha)),
      hidden: !!value.hidden,
    }
  }
  for (const line of source.stroke) {
    if (
      ![line.width, line.dash, line.gap].every(Number.isFinite) ||
      !Object.hasOwn(caps, line.cap) ||
      !Object.hasOwn(joins, line.join)
    )
      throw new Error('无效的描边')
    paint.stroke.push({
      ...stroke(),
      ...safeColor(line),
      side: 'center',
      width: line.width,
      dash: line.dash,
      gap: line.gap,
      pattern: line.pattern === 'dashed' ? 'dashed' : 'solid',
      cap: line.cap,
      join: line.join,
    })
  }
  for (const entry of source.fill) {
    const restored = { ...fill('#ffffff'), ...safeColor(entry) }
    if (
      ['linear', 'radial', 'conic'].includes(entry.type) &&
      Number.isFinite(entry.angle)
    ) {
      restored.type = entry.type
      restored.angle = entry.angle
      restored.stops = entry.stops.map((stop) => ({
        ...safeColor(stop),
        offset: Number(stop.offset),
      }))
    }
    paint.fill.push(restored)
  }
  node.replaceChildren()
  applyVector(node, paint)
  applyEffects(node, paint)
  paint.solid = solidColor(node)
  paint.shadow = node.style.boxShadow
  node.dataset.paint = JSON.stringify(paint)
}
