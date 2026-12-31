const board: HTMLElement = S.board
const footer = document.querySelector('footer')!
const labels = {
  select: '选择',
  hand: '抓手',
  frame: '画框',
  rect: '矩形',
  circle: '椭圆',
  line: '直线',
  pen: '钢笔',
  text: '文字',
  image: '插入图片',
  ai: 'AI 设计助手',
  pencil: '铅笔',
  triangle: '三角形',
  polygon: '多边形',
  star: '星形',
  diamond: '菱形',
  round: '圆角矩形',
}
type Tool = keyof typeof labels
type Point = { x: number; y: number }
const keys: Partial<Record<Tool, string>> = {
  select: 'V',
  hand: 'H',
  frame: 'F',
  rect: 'R',
  circle: 'O',
  line: 'L',
  pen: 'P',
  text: 'T',
  image: 'I',
  pencil: 'B',
}
const menus: Partial<Record<Tool, Tool[]>> = {
  frame: ['frame'],
  rect: [
    'rect',
    'round',
    'circle',
    'line',
    'triangle',
    'polygon',
    'diamond',
    'star',
  ],
  pen: ['pen', 'pencil'],
}
const presets = [
  [390, 844],
  [768, 1024],
  [1440, 900],
  [320, 180],
]
const buttons = new Map<Tool, HTMLButtonElement>()
const hint = (tool: Tool) => labels[tool] + (keys[tool] ? ` (${keys[tool]})` : '')
const position = (x: number, y: number, w: number, h: number) =>
  `left:${x}px;top:${y}px;width:${w}px;height:${h}px;`
const centered = (w: number, h: number) =>
  position((board.clientWidth - w) / 2, (board.clientHeight - h) / 2, w, h)
const point = (event: MouseEvent) => {
  const bounds = board.getBoundingClientRect()
  return {
    x: Math.round(
      ((event.clientX - bounds.left) * board.clientWidth) / bounds.width,
    ),
    y: Math.round(
      ((event.clientY - bounds.top) * board.clientHeight) / bounds.height,
    ),
  }
}
const fill = 'background:#a6a4ff;'
const shapes: Partial<Record<Tool, string>> = {
  frame: 'background:white;box-shadow:inset 0 0 0 1px #b7bccb;',
  rect: fill,
  circle: fill + 'border-radius:50%;',
  round: fill + 'border-radius:16px;',
  triangle: fill + 'clip-path:polygon(50% 0,100% 100%,0 100%);',
  polygon:
    fill +
    'clip-path:polygon(50% 0,93.3% 25%,93.3% 75%,50% 100%,6.7% 75%,6.7% 25%);',
  diamond: fill + 'clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);',
  star:
    fill +
    'clip-path:polygon(50% 0,62% 36%,100% 38%,70% 60%,81% 98%,50% 76%,19% 98%,30% 60%,0 38%,38% 36%);',
  text: 'font:500 24px/1.3 DM,sans-serif;color:#1d1e2b;white-space:pre-wrap;',
}
const box = (tool: Tool, start: Point, end: Point, square: boolean) => {
  let dx = end.x - start.x,
    dy = end.y - start.y
  if (Math.hypot(dx, dy) < 4) {
    dx = 120
    dy = 120
    if (tool === 'frame') {
      dx = 320
      dy = 180
    }
    if (tool === 'text') {
      dx = 180
      dy = 34
    }
  } else if (square) {
    const side = Math.max(Math.abs(dx), Math.abs(dy))
    dx = dx < 0 ? -side : side
    dy = dy < 0 ? -side : side
  }
  const width = Math.max(2, Math.abs(dx)),
    height = Math.max(tool === 'text' ? 32 : 2, Math.abs(dy))
  return (
    position(start.x + Math.min(dx, 0), start.y + Math.min(dy, 0), width, height) +
    shapes[tool]
  )
}

const stroke = (points: Point[], closed = false) => {
  let { x: left, y: top } = points[0],
    right = left,
    bottom = top
  for (const { x, y } of points) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  const w = right - left + 4,
    h = bottom - top + 4
  const path = points.map(({ x, y }) => `${x - left + 2},${y - top + 2}`).join(' ')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="M${path}${closed ? 'Z' : ''}" fill="${closed ? '#b8b6ff' : 'none'}" stroke="#343450" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>`
  return (
    position(left - 2, top - 2, w, h) +
    `background:url("data:image/svg+xml,${encodeURIComponent(svg)}") center/100% 100% no-repeat;`
  )
}
const preview = document.createElement('div')
preview.className = 'st-preview'
const show = (css: string) => {
  const bounds = board.getBoundingClientRect()
  preview.style.cssText =
    position(bounds.left, bounds.top, board.clientWidth, board.clientHeight) +
    `transform:scale(${bounds.width / board.clientWidth},${bounds.height / board.clientHeight});`
  preview.replaceChildren(document.createElement('div'))
  preview.firstElementChild!.setAttribute('style', css)
  if (!preview.isConnected) document.body.append(preview)
}
let anchors: Point[] = []
let drawing: AbortController | undefined
const blocked = () =>
  document.body.classList.contains('sg-workspace') ||
  !!document.querySelector(
    '.sg-panel,.sg-overlay,[role=dialog]:not([hidden]),[role=listbox]:not([hidden])',
  ) ||
  !!board.closest('[inert]')
const insert = (tool: Tool, css: string) => {
  S.useTool('select')
  if (S.locked(board)) return
  const name = window.localized(labels[tool])
  const layer = S.add(tool, name, css, tool === 'text' ? name : '')
  if (tool === 'text') S.edit(layer)
}
const finishPen = (closed = false) => {
  if (anchors.length >= 2) insert('pen', stroke(anchors, closed))
  else S.useTool('select')
}
const drawPath = (
  tool: Tool,
  start: Point,
  end: Point,
  samples: Point[],
  shift: boolean,
) => {
  if (tool === 'line') {
    const dx = end.x - start.x,
      dy = end.y - start.y
    if (Math.hypot(dx, dy) < 4) end = { x: start.x + 120, y: start.y }
    else if (shift) {
      const angle = (Math.round((Math.atan2(dy, dx) * 4) / Math.PI) * Math.PI) / 4
      end = {
        x: start.x + Math.round(Math.cos(angle) * Math.hypot(dx, dy)),
        y: start.y + Math.round(Math.sin(angle) * Math.hypot(dx, dy)),
      }
    }
    return stroke([start, end])
  }
  if (tool === 'pen' || tool === 'pencil')
    return stroke([...anchors, ...samples, end])
  return box(tool, start, end, shift)
}
const beginDrawing = (event: PointerEvent) => {
  const tool: Tool = S.tool
  if (
    S.space ||
    drawing ||
    event.button !== 0 ||
    tool === 'select' ||
    tool === 'hand' ||
    S.locked(board) ||
    blocked()
  )
    return
  event.preventDefault()
  event.stopPropagation()
  const start = point(event),
    samples = [start]
  drawing = new AbortController()
  const { signal } = drawing
  const update = (move: PointerEvent) => {
    if (move.pointerId !== event.pointerId) return
    if (S.locked(board) || blocked()) return cancelDrawing()
    const end = point(move),
      last = samples.at(-1)!
    if (
      (tool === 'pen' || tool === 'pencil') &&
      Math.hypot(end.x - last.x, end.y - last.y) > 2
    )
      samples.push(end)
    show(drawPath(tool, start, end, samples, move.shiftKey))
  }
  const complete = (up: PointerEvent) => {
    if (up.pointerId !== event.pointerId) return
    if (S.locked(board) || blocked()) return cancelDrawing()
    drawing?.abort()
    drawing = undefined
    const end = point(up)
    if (
      tool === 'pen' &&
      samples.length === 1 &&
      Math.hypot(start.x - end.x, start.y - end.y) < 4
    ) {
      const near = (p: Point) => Math.hypot(p.x - end.x, p.y - end.y) * S.zoom < 7
      if (anchors.length > 2 && near(anchors[0])) return finishPen(true)
      if (anchors.length && near(anchors.at(-1)!)) return finishPen()
      anchors.push(end)
      show(stroke([...anchors, end]))
      return
    }
    insert(tool, drawPath(tool, start, end, samples, up.shiftKey))
  }
  window.addEventListener('pointermove', update, { signal })
  window.addEventListener('pointerup', complete, { signal })
  window.addEventListener('pointercancel', () => S.useTool('select'), { signal })
  window.addEventListener('blur', () => S.useTool('select'), { signal })
}
board.addEventListener('pointerdown', beginDrawing, true)
board.addEventListener('pointermove', (event) => {
  if (!drawing && anchors.length && !S.space && !S.locked(board) && !blocked())
    show(stroke([...anchors, point(event)]))
})

const imageCss = (src: string) => `background:url("${src}") center/cover no-repeat;`
const loadImage = async (file: File) => {
  const type = /\.svg$/i.test(file.name) ? 'image/svg+xml' : file.type
  if (!/^image\/[a-z0-9.+-]+$/i.test(type)) throw new Error('Unsupported image type')
  const reader = new FileReader()
  const src = await new Promise<string>((resolve, reject) => {
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file.slice(0, file.size, type))
  })
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}
const importImages = async (files: File[], origin?: Point) => {
  if (S.locked(board)) return
  S.useTool('select')
  const page = board.dataset.id
  let offset = 0
  for (const file of files) {
    let image: HTMLImageElement
    try {
      image = await loadImage(file)
    } catch {
      S.toast('无法读取图片，请选择有效的图片文件')
      continue
    }
    if (S.locked(board) || page !== board.dataset.id || blocked()) return
    const scale = Math.min(
      1,
      (board.clientWidth * 0.65) / image.naturalWidth,
      (board.clientHeight * 0.65) / image.naturalHeight,
    )
    const w = Math.max(1, Math.round(image.naturalWidth * scale)),
      h = Math.max(1, Math.round(image.naturalHeight * scale))
    const x = origin?.x ?? board.clientWidth / 2,
      y = origin?.y ?? board.clientHeight / 2
    const left = Math.max(0, Math.min(board.clientWidth - w, x - w / 2 + offset))
    const top = Math.max(0, Math.min(board.clientHeight - h, y - h / 2 + offset))
    S.add('image', file.name, position(left, top, w, h) + imageCss(image.src))
    offset += 24
  }
}
const upload = document.createElement('input')
upload.type = 'file'
upload.multiple = true
upload.accept = 'image/*'
upload.onchange = () => {
  if (upload.files?.length) importImages(Array.from(upload.files))
  upload.value = ''
}
const editing = (event: Event) =>
  event.target instanceof Element &&
  event.target.closest(
    'input,textarea,select,sg-select,sg-color,sg-slider,sg-switch,[contenteditable=true],[contenteditable=""],[contenteditable=plaintext-only]',
  )
const pictures = (transfer: DataTransfer) =>
  Array.from(transfer.files).filter(
    (file) => file.type.startsWith('image/') || /\.svg$/i.test(file.name),
  )
document.addEventListener('paste', (event) => {
  if (!event.clipboardData || editing(event) || blocked() || S.locked(board)) return
  const files = pictures(event.clipboardData)
  if (!files.length) return
  event.preventDefault()
  importImages(files)
})
const dropGuide = document.createElement('div')
dropGuide.className = 'st-drop-guide'
dropGuide.innerHTML =
  '<div><strong>松开放置图片或 SVG</strong><span>拖到画框内指定位置，或松开放在画框中央</span></div>'
const showDrop = (event: DragEvent) => {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  if (blocked() || S.locked(board)) {
    event.dataTransfer.dropEffect = 'none'
    return dropGuide.remove()
  }
  event.dataTransfer.dropEffect = 'copy'
  if (!dropGuide.isConnected) document.body.append(dropGuide)
}
document.addEventListener('dragenter', showDrop)
document.addEventListener('dragover', showDrop)
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) dropGuide.remove()
})
window.addEventListener('blur', () => dropGuide.remove())
document.addEventListener('dragend', () => dropGuide.remove())
document.addEventListener('drop', (event) => {
  dropGuide.remove()
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  if (blocked() || S.locked(board)) return
  const files = pictures(event.dataTransfer)
  if (!files.length) return S.toast('请拖入图片文件')
  importImages(
    files,
    board.contains(event.target as Node) ? point(event) : undefined,
  )
})

S.insertSVG = () => {
  if (S.locked(board)) return
  S.useTool('select')
  const panel: HTMLElement = S.modal(
    '插入 SVG',
    `<form novalidate class="st-svg">
    <textarea aria-label="SVG 代码" placeholder="粘贴 SVG 代码…" spellcheck="false"></textarea>
    <button type="button" class="sg-action">选择 SVG 文件…</button>
    <button class="sg-primary" type="submit">作为图片插入</button></form>`,
  )
  const code = panel.querySelector('textarea')!
  const picker = document.createElement('input')
  picker.type = 'file'
  picker.accept = '.svg,image/svg+xml'
  picker.onchange = () => {
    if (picker.files?.length && panel.isConnected) importImages([picker.files[0]])
  }
  panel.querySelector('button')!.onclick = () => picker.click()
  code.focus()
  panel.querySelector('form')!.onsubmit = (event) => {
    event.preventDefault()
    const source = code.value.trim()
    if (!source) return code.focus()
    const svg = source.replace(
      /<svg\b(?![^>]*\sxmlns\s*=)/i,
      '<svg xmlns="http://www.w3.org/2000/svg"',
    )
    importImages([new File([svg], '图形.svg', { type: 'image/svg+xml' })])
  }
}

const openMenu = (tool: Tool, anchor: HTMLElement) => {
  const options = menus[tool]!.map(
    (name) =>
      `<button data-name="${name}">${labels[name]}<kbd>${keys[name] || ''}</kbd></button>`,
  )
  if (tool === 'frame') {
    options.push('<hr>')
    presets.forEach(([w, h], index) =>
      options.push(
        `<button data-size="${index}">${['手机', '平板', '桌面', '卡片'][index]}<kbd>${w} × ${h}</kbd></button>`,
      ),
    )
  }
  const panel: HTMLElement = S.pop(
    anchor,
    tool === 'rect' ? '形状' : labels[tool],
    `<div class="st-menu" data-menu>${options.join('')}</div>`,
    220,
  )
  panel.querySelectorAll<HTMLButtonElement>('.st-menu button').forEach((button) => {
    button.onclick = () => {
      if (button.dataset.name) return S.useTool(button.dataset.name)
      const [w, h] = presets[Number(button.dataset.size)]
      insert('frame', centered(w, h) + shapes.frame)
    }
  })
}
const wrap = (icon: SVGElement, title: string, action: () => void) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.tip = title
  button.className = 'st-tool'
  button.setAttribute('aria-label', title)
  icon.replaceWith(button)
  button.append(icon)
  button.onclick = action
  return button
}
const order: Tool[] = [
  'select',
  'hand',
  'frame',
  'rect',
  'circle',
  'line',
  'pen',
  'text',
  'image',
  'ai',
]
let lastShape: Tool = 'rect'
const shapeIcons = new Map<Tool, SVGElement>()
footer
  .querySelectorAll<SVGElement>('svg:not(.lucide-chevron-down)')
  .forEach((icon, index) => {
    const tool = order[index],
      parent = icon.parentElement!
    if (menus.rect!.includes(tool))
      shapeIcons.set(tool, icon.cloneNode(true) as SVGElement)
    if (tool === 'circle' || tool === 'line') return icon.remove()
    const button = wrap(icon, hint(tool), () =>
      S.useTool(tool === 'rect' ? lastShape : tool),
    )
    buttons.set(tool, button)
    if (tool === 'ai') button.classList.add('st-agent')
    if (!menus[tool]) return
    const arrow = wrap(
      parent.querySelector('svg.lucide-chevron-down')!,
      `${labels[tool]}选项`,
      () => openMenu(tool, arrow),
    )
    arrow.classList.add('st-arrow')
    arrow.setAttribute('aria-haspopup', 'true')
  })
const cancelDrawing = () => {
  drawing?.abort()
  drawing = undefined
  anchors = []
  preview.remove()
}
const edits = (tool: Tool) => tool !== 'select' && tool !== 'hand' && tool !== 'ai'
S.useTool = (tool: Tool) => {
  cancelDrawing()
  S.close()
  if (S.locked(board) && edits(tool)) tool = 'select'
  const active = tool === 'image' || tool === 'ai' ? 'select' : tool
  S.tool = active
  board.dataset.drawTool = active
  let highlighted = active
  if (menus.rect!.includes(active)) {
    lastShape = active
    const button = buttons.get('rect')!
    const svg = shapeIcons.get(active)
    if (svg) button.replaceChildren(svg)
    else if (active === 'round') {
      const round = shapeIcons.get('rect')!.cloneNode(true) as SVGElement
      round.querySelector('rect')!.setAttribute('rx', '6')
      button.replaceChildren(round)
    } else
      button.innerHTML = `<span class="st-shape" style="${shapes[active]}"></span>`
  }
  if (active === 'pencil') highlighted = 'pen'
  else if (!buttons.has(active)) highlighted = 'rect'
  for (const [name, button] of buttons) {
    button.setAttribute('aria-pressed', String(name === highlighted))
    const toolName = name === highlighted ? active : name
    button.dataset.tip = hint(name === 'rect' ? lastShape : toolName)
    button.ariaLabel = button.dataset.tip
  }
  if (tool === 'image') upload.click()
  if (tool === 'ai') S.agent()
  if (tool === 'pen') S.toast('点击添加锚点，双击或按 Enter 完成，点击起点闭合')
}
document.addEventListener('keydown', (event) => {
  if (
    event.defaultPrevented ||
    editing(event) ||
    event.isComposing ||
    event.repeat ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    S.space ||
    blocked()
  )
    return
  if (event.key === 'Enter' && anchors.length) {
    event.preventDefault()
    return finishPen()
  }
  if (event.key === 'Escape' && S.tool !== 'select') return S.useTool('select')
  if (event.shiftKey) return
  const tool = order
    .concat('pencil')
    .find((name) => keys[name] === event.key.toUpperCase())
  if (!tool || (edits(tool) && S.locked(board))) return
  event.preventDefault()
  S.useTool(tool)
})
const syncTools = () => {
  const locked = S.locked(board)
  if (locked) {
    dropGuide.remove()
    if (edits(S.tool)) S.useTool('select')
  }
  for (const [name, button] of buttons) button.disabled = locked && edits(name)
  footer
    .querySelectorAll<HTMLButtonElement>('.st-arrow')
    .forEach((button) => (button.disabled = locked))
}
document.addEventListener('sigma:refresh', syncTools)
S.useTool(S.tool)
syncTools()
