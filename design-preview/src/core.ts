const q = (selector: string, parent = document) => parent.querySelector(selector)
const templateDocument = document.documentElement.cloneNode(true)
const all = (selector: string, parent = document) =>
  Array.from(parent.querySelectorAll(selector))
const surface = q('.surface'),
  main = q('main'),
  board = q('article'),
  inspector = q('.inspector')
const make = (parent, cls, html = '', tag = 'div') => {
  const el = document.createElement(tag)
  el.className = cls
  el.innerHTML = html
  parent.append(el)
  return el
}
const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const notice = make(document.body, 'sg-toast')
notice.hidden = true
let timer, panel, overlay, observer
function toast(message, undoAction?: () => void) {
  notice.textContent = message
  if (undoAction) {
    const undo = make(notice, 'sg-toast-undo', '撤销', 'button')
    undo.onclick = undoAction
  }
  notice.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (notice.hidden = true), undoAction ? 6000 : 2200)
}
let returnFocus, focusFallback
function close() {
  S.dismissControls?.()
  S.dismissColor?.()
  observer?.disconnect()
  const hadPanel = panel
  overlay?.remove()
  panel?.remove()
  overlay = panel = null
  if (hadPanel) {
    const origin = returnFocus?.isConnected ? returnFocus : focusFallback?.()
    origin?.focus({ preventScroll: true })
  }
  returnFocus = focusFallback = null
}
const panelOrigin = (anchorBounds: DOMRect | undefined, sidePanel: boolean) => {
  const { offsetWidth: width, offsetHeight: height } = panel
  if (!anchorBounds) {
    const fullScreen =
      document.body.classList.contains('sg-workspace') ||
      surface.classList.contains('sg-clean')
    const left = fullScreen ? 0 : q('.navigator').getBoundingClientRect().right
    const right = fullScreen ? innerWidth : inspector.getBoundingClientRect().left
    return { x: (left + right - width) / 2, y: (innerHeight - height) / 2 }
  }

  const { left, top, bottom } = anchorBounds
  if (sidePanel)
    return {
      x: inspector.getBoundingClientRect().left - width - 8,
      y: (top + bottom - height) / 2,
    }

  const above = top > innerHeight - bottom && bottom + height + 18 > innerHeight
  return {
    x: anchorBounds.width ? left + (anchorBounds.width - width) / 2 : left,
    y: above ? top - height - 8 : bottom + 8,
  }
}
const positionPaintEditor = (x: number, y: number) => {
  if (panel.dataset.moved)
    return positionPanel(panel, panel.offsetLeft, panel.offsetTop)

  const { offsetWidth: width, offsetHeight: height } = panel
  y = Math.max(10, Math.min(y, innerHeight - height - 80))
  const area = bounds.getBoundingClientRect()
  if (
    !bounds.hidden &&
    area.width < innerWidth * 0.66 &&
    x < area.right + 12 &&
    x + width > area.left - 12 &&
    y < area.bottom + 12 &&
    y + height > area.top - 12
  ) {
    const left = area.left - width - 18
    const right = area.right + 18
    if (left >= 10) x = left
    else if (right + width <= innerWidth - 10) x = right
  }
  positionPanel(panel, x, y)
}
function open(anchor, title, html, width) {
  close()
  returnFocus = anchor?.focus ? anchor : document.activeElement
  if (anchor?.closest) {
    const section = anchor.closest('.inspector>section'),
      label = anchor.ariaLabel
    if (section && label) {
      const selector = `[aria-label="${CSS.escape(label)}"]`,
        index = all(selector, section).indexOf(anchor)
      focusFallback = () => all(selector, section)[index]
    }
  }
  if (
    returnFocus &&
    returnFocus !== document.body &&
    !returnFocus.hasAttribute('tabindex') &&
    returnFocus.tabIndex < 0
  )
    returnFocus.tabIndex = -1
  overlay = createMask(close)
  overlay.classList.toggle('sg-overlay', !anchor)
  document.body.append(overlay)
  panel = make(document.body, 'sg-panel')
  panel.classList.toggle('sg-modal', !anchor)
  panel.style.width = width + 'px'
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', title)
  const body = make(panel, 'sg-body', html)
  const editor = !!q('.sp-editor', body)
  if (html && !q('.st-menu,.geom-menu,.sv-skeleton,.sv-error', body)) {
    const heading = panelHeading(title, close)
    panel.prepend(heading)
    if (editor) dragPanel(panel, heading)
  }
  const anchorBounds = anchor?.getBoundingClientRect()
  const keyboardOrigin = document.activeElement
  queueMicrotask(() => {
    if (!body.isConnected || body.contains(document.activeElement)) return
    if (
      body.matches('[data-menu]') ||
      body.querySelector('[data-menu]') ||
      !anchor ||
      keyboardOrigin === anchor
    ) {
      body.tabIndex = -1
      body.focus({ preventScroll: true })
    }
  })
  const sidePanel = !!anchor?.closest?.('.inspector > section')
  const position = () => {
    if (!body.isConnected) return
    const { x, y } = panelOrigin(anchorBounds, sidePanel)
    if (editor) return positionPaintEditor(x, y)
    positionPanel(panel, x, y)
  }
  observer = new ResizeObserver(position)
  observer.observe(panel)
  if (!anchor) observer.observe(surface)
  position()
  return body
}
function positionPanel(sheet: HTMLElement, x: number, y: number) {
  sheet.style.left =
    Math.max(10, Math.min(innerWidth - sheet.offsetWidth - 10, x)) + 'px'
  sheet.style.top =
    Math.max(10, Math.min(innerHeight - sheet.offsetHeight - 10, y)) + 'px'
}
function dragPanel(sheet: HTMLElement, grip: HTMLElement) {
  grip.classList.add('sg-grip')
  grip.onpointerdown = (event) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return
    const dx = event.clientX - sheet.offsetLeft,
      dy = event.clientY - sheet.offsetTop
    grip.setPointerCapture(event.pointerId)
    grip.onpointermove = (pointer) => {
      sheet.dataset.moved = 'true'
      positionPanel(sheet, pointer.clientX - dx, pointer.clientY - dy)
    }
    grip.onlostpointercapture = () => (grip.onpointermove = null)
  }
}
const pop = (anchor, title, html, width = 260) => open(anchor, title, html, width)
const modal = (title, html, width = 420) => open(null, title, html, width)
function actions(root, entries) {
  root.dataset.menu = ''
  for (const entry of entries) {
    if (!entry) {
      root.append(document.createElement('hr'))
      continue
    }
    const [name, shortcut, run, userName] = entry
    const button = make(
      root,
      'sg-action',
      `${esc(name)}<small>${esc(shortcut)}</small>`,
      'button',
    )
    if (userName) button.dataset.user = ''
    button.disabled = !run
    button.onclick = () => {
      close()
      run()
    }
  }
}
let id = 0
function wrap(elements, css = '') {
  const wrapper = document.createElement('div')
  wrapper.style.cssText = css
  elements[0].before(wrapper)
  wrapper.append(...elements)
  return wrapper
}
const menu = wrap(
  all('nav p'),
  'display:flex;gap:31px;margin:0;font:inherit;letter-spacing:inherit',
)
const visual = wrap(
  [q('.sculpture'), q('.activity')],
  'position:absolute;right:0;top:0;width:500px;height:100%',
)
const graph = wrap([q('.activity>svg')])
const background = make(board, 'sg-bg')
background.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:none'
const initial = [
  board,
  q('nav'),
  q('nav div'),
  menu,
  q('nav b'),
  q('.hero-copy'),
  q('.beta'),
  q('h1'),
  q('.hero-copy p'),
  q('.hero-copy b'),
  visual,
  q('.sculpture'),
  q('.activity'),
  q('.caption'),
  q('.number'),
  graph,
  background,
]
const kinds =
  'frame group component group text group component text text component group image group text text vector rectangle'.split(
    ' ',
  )
initial.forEach((el, i) =>
  Object.assign(el.dataset, {
    id: String(++id),
    kind: kinds[i],
    name: all('.layer')[i].textContent.trim(),
  }),
)
background.dataset.locked = 'true'
const nodes = () => [board, ...all('[data-id]', board)]
let selected = []
const snapshot = () => ({
  markup: board.outerHTML.replace(/ data-draw-tool="[^"]*"/, ''),
  selected: S.current?.dataset.id,
  ids: selected.map((el) => el.dataset.id),
  color: surface.style.backgroundColor,
})
let history = [],
  index = -1,
  pageID = '1',
  seeding = false
let pages = new Map()
const S = (window.S = {
  board,
  nodes,
  current: board,
  zoom: 0.9,
  space: false,
  tool: 'select',
  esc,
  pop,
  modal,
  close,
  toast,
  select,
  add,
  remove,
  duplicate,
  commit,
  page,
  box,
  setBox,
  edit,
  refresh,
  command,
  immersive,
  fit,
  focusLayers,
  readonly: false,
  lang: document.documentElement.lang,
  uid: () => String(++id),
  pageID: () => pageID,
  selection: () => [...selected],
  locked,
  selectMany,
  choose,
})
selected = [board]
function locked(el) {
  return S.readonly || !!el?.closest('[data-locked=true]')
}
function blocked() {
  return S.readonly || selected.some(locked)
}
function setSelection(elements) {
  const clean = [...new Set(elements.filter((el) => el && board.contains(el)))]
  selected = clean.filter(
    (el) => !clean.some((other) => other !== el && el.contains(other)),
  )
  S.current = selected.at(-1) || null
}
function selectMany(elements) {
  if (!panel?.classList.contains('sg-modal')) close()
  setSelection(elements)
  if (!seeding) refresh()
}
function choose(el, event) {
  if (!event?.shiftKey && !event?.ctrlKey && !event?.metaKey) return select(el)
  selectMany(
    selected.includes(el)
      ? selected.filter((node) => node !== el)
      : [...selected, el],
  )
}
function restore(state, notify = true) {
  const template = document.createElement('template')
  template.innerHTML = state.markup
  const saved = template.content.firstElementChild
  for (const attr of [...board.attributes]) board.removeAttribute(attr.name)
  for (const attr of saved.attributes) board.setAttribute(attr.name, attr.value)
  board.replaceChildren(...saved.childNodes)
  board.dataset.drawTool = S.tool
  surface.style.backgroundColor = state.color
  const byID = new Map(nodes().map((el) => [el.dataset.id, el]))
  setSelection((state.ids || [state.selected]).map((key) => byID.get(key)))
  if (notify) refresh()
}
let batching = 0
function commit(name = '修改图层') {
  if (seeding || batching) return
  if (S.readonly && history[index]) {
    restore(history[index])
    return
  }
  if (S.current !== selected.at(-1) && !(S.current === null && !selected.length))
    setSelection([S.current])
  const state = snapshot()
  state.name = index < 0 ? '初始画布' : typeof name === 'string' ? name : '修改图层'
  if (
    history[index]?.markup !== state.markup ||
    history[index]?.color !== state.color
  ) {
    history.splice(++index)
    history.push(state)
    if (history.length > 80) {
      history.shift()
      index--
    }
  }
  refresh()
}
function step(offset) {
  if (S.readonly) return
  close()
  if (history[index + offset]) restore(history[(index += offset)])
}
function page(next, seed) {
  if (next === pageID) return
  close()
  S.useTool?.('select')
  S.cancelDrag?.()
  pages.set(pageID, { history, index, saved: snapshot() })
  pageID = next
  const existing = pages.get(next)
  if (existing) {
    history = existing.history
    index = existing.index
    restore(existing.saved)
  } else {
    history = []
    index = -1
    seeding = true
    restore(
      {
        markup: `<article data-id="${++id}" data-kind="frame" data-name="画框"></article>`,
        color: '',
      },
      false,
    )
    setSelection([board])
    try {
      seed?.()
    } finally {
      seeding = false
    }
    commit()
  }
  fit()
}
function select(el) {
  selectMany([el])
}
function add(kind, name, cssText, text = '') {
  if (!seeding && S.readonly) return
  if (!panel?.classList.contains('sg-modal')) close()
  const el = make(board, 'sg-node')
  Object.assign(el.dataset, { id: String(++id), kind, name })
  el.style.cssText =
    'position:absolute;z-index:' +
    (board.children.length + 4) +
    ';white-space:pre-wrap;' +
    cssText
  el.textContent = text
  const inner = !seeding && S.sceneFrame?.()
  if (inner) {
    positionInside(el, inner, box(el))
    reorder(inner)
  }
  setSelection([el])
  commit('添加 ' + name)
  return el
}
function remove(el) {
  if (!el || el === board) return toast('请先选择画框内的图层')
  const list = selected.includes(el) ? selected : [el]
  if (list.some(locked)) return
  close()
  list.forEach((node) => node.remove())
  setSelection([board])
  commit('删除图层')
}
function duplicate(el) {
  if (!el || locked(el)) return
  if (el === board) {
    toast('请在页面菜单中新增页面')
    return
  }
  return S.duplicateLayers(el)
}
function box(el) {
  const rect = el.getBoundingClientRect(),
    base = board.getBoundingClientRect(),
    root = el === board
  const x = root ? Number(board.dataset.x || 0) : (rect.left - base.left) / S.zoom
  const y = root ? Number(board.dataset.y || 0) : (rect.top - base.top) / S.zoom
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: el.offsetWidth,
    h: el.offsetHeight,
  }
}
function setBox(el, changes) {
  if (locked(el)) return
  const before = box(el)
  for (const [axis, key] of [
    ['x', 'left'],
    ['y', 'top'],
  ]) {
    if (changes[axis] === undefined) continue
    if (el === board) {
      el.dataset[axis] = changes[axis]
      continue
    }
    const computed = getComputedStyle(el)
    if (computed.position === 'static') el.style.position = 'relative'
    const offset = Number.parseFloat(computed[key]) || 0
    el.style[key] = offset + changes[axis] - before[axis] + 'px'
  }
  if (changes.w != null) el.style.width = Math.max(1, changes.w) + 'px'
  if (changes.h != null) el.style.height = Math.max(1, changes.h) + 'px'
  if (!batching) draw()
}
function edit(el) {
  if (!el || el === board || locked(el) || el.querySelector('[contenteditable]'))
    return
  const textNodes = [...el.childNodes].filter(
    (n) => (n.nodeType === 3 && n.textContent.trim()) || n.nodeName === 'BR',
  )
  const field = document.createElement('span')
  field.style.whiteSpace = 'pre-wrap'
  if (textNodes.length) textNodes[0].before(field)
  else el.append(field)
  field.append(...textNodes)
  const old = field.innerHTML
  field.contentEditable = 'plaintext-only'
  field.focus()
  const range = document.createRange()
  range.selectNodeContents(field)
  getSelection().removeAllRanges()
  getSelection().addRange(range)
  field.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Escape') {
      field.innerHTML = old
      field.blur()
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      field.blur()
    }
  }
  field.onblur = () => {
    for (const node of [...field.childNodes]) {
      if (node.nodeType !== 3 || !node.textContent.includes('\n')) continue
      const fragments = node.textContent
        .split('\n')
        .flatMap((line, i) => (i ? [document.createElement('br'), line] : [line]))
      node.replaceWith(...fragments)
    }
    field.replaceWith(...field.childNodes)
    commit('编辑文本')
  }
  S.conflict?.(field)
}
const bounds = make(
  surface,
  'sg-bounds',
  ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
    .map((key) => `<s class="${key}"></s>`)
    .join('') + '<b class="rotate" data-tip="拖动旋转"></b>',
)
const outlines = make(surface, 'sg-outlines')
const ruler = make(main, 'sg-ruler'),
  grid = make(main, 'sg-grid'),
  zoomButton = q('.history b')
const zoomBar = q('.history')
zoomBar.className = 'sg-zoom'
zoomBar.replaceChildren(zoomButton, q('.lucide-scan', zoomBar))
q('header').replaceWith(zoomBar)
let panX = 0,
  panY = 0,
  rulers = false,
  gridOn = false,
  autoFit = true
const px = (n) => Math.round(n * 100) / 100 + 'px'
function fit() {
  if (S.sceneFrame?.()) return focusLayers([S.sceneFrame()], 1)
  autoFit = true
  panX = panY = 0
  const margin = surface.classList.contains('sg-clean')
    ? 52
    : inspector.getBoundingClientRect().width + 58
  S.zoom = Math.max(
    0.05,
    Math.min(
      1,
      (surface.clientWidth - 2 * margin) / (board.offsetWidth || 960),
      (surface.clientHeight - 242) / (board.offsetHeight || 570),
    ),
  )
  panX = -Number(board.dataset.x || 0) * S.zoom
  panY = -Number(board.dataset.y || 0) * S.zoom
  draw()
}
function fitScale(w: number, h: number, limit: number) {
  const margin = surface.classList.contains('sg-clean')
    ? 42
    : inspector.offsetWidth + 46
  const width = surface.clientWidth - margin * 2
  const height = surface.clientHeight - 216
  return Math.max(0.05, Math.min(limit, width / w, height / h))
}
function focusLayers(layers = selected, limit = 16) {
  const rects = layers
    .filter((layer) => layer.getClientRects().length)
    .map((layer) => layer.getBoundingClientRect())
  if (!rects.length) return

  const left = Math.min(...rects.map((rect) => rect.left))
  const top = Math.min(...rects.map((rect) => rect.top))
  const w = Math.max(...rects.map((rect) => rect.right)) - left
  const h = Math.max(...rects.map((rect) => rect.bottom)) - top
  const scale = fitScale(w / S.zoom, h / S.zoom, limit)
  const base = board.getBoundingClientRect()
  panX =
    ((base.x - left - w / 2) / S.zoom +
      board.offsetWidth / 2 -
      Number(board.dataset.x || 0)) *
    scale
  panY =
    ((base.y - top - h / 2) / S.zoom +
      board.offsetHeight / 2 -
      Number(board.dataset.y || 0)) *
    scale
  S.zoom = scale
  autoFit = limit === 1
  draw()
}
function zoom(value) {
  if (S.zoomScene(value)) return
  autoFit = false
  S.zoom = Math.min(16, Math.max(0.05, value))
  draw()
}
function draw() {
  const z = S.zoom,
    w = board.offsetWidth * z,
    h = board.offsetHeight * z
  const x = (surface.clientWidth - w) / 2 + panX + Number(board.dataset.x || 0) * z,
    y = (surface.clientHeight - h) / 2 - 32 + panY + Number(board.dataset.y || 0) * z
  surface.style.setProperty('--zoom', z)
  surface.style.setProperty('--x', px(x))
  surface.style.setProperty('--y', px(y))
  main.style.width = px(w)
  main.style.height = px(h)
  const activeFrame = S.sceneFrame?.() || board
  const frameX = activeFrame === board ? 0 : activeFrame.offsetLeft * z
  const frameY = activeFrame === board ? 0 : activeFrame.offsetTop * z
  const frameWidth = activeFrame.offsetWidth * z
  const frameHeight = activeFrame.offsetHeight * z
  const frameLabel = q('.frame-name'),
    sizeLabel = q('.size')
  frameLabel.lastChild.textContent = ' ' + activeFrame.dataset.name
  sizeLabel.textContent = `${activeFrame.offsetWidth} × ${activeFrame.offsetHeight} px`
  frameLabel.style.left = px(frameX)
  sizeLabel.style.right = px(w - frameX - frameWidth)
  frameLabel.style.top = sizeLabel.style.top = px(frameY + frameHeight + 11)
  zoomButton.firstChild.textContent = Math.round(z * 100) + '% '
  const rects = selected
    .filter((el) => el.getClientRects().length)
    .map((el) => el.getBoundingClientRect())
  bounds.hidden = !rects.length
  bounds.classList.toggle('frozen', blocked())
  outlines.replaceChildren()
  if (rects.length) {
    const left = Math.min(...rects.map((r) => r.left)),
      top = Math.min(...rects.map((r) => r.top))
    Object.assign(bounds.style, {
      left: px(left + scrollX),
      top: px(top + scrollY),
      width: px(Math.max(...rects.map((r) => r.right)) - left),
      height: px(Math.max(...rects.map((r) => r.bottom)) - top),
    })
    if (rects.length > 1)
      for (const r of rects)
        make(outlines, 'sg-outline').style.cssText =
          `left:${px(r.left)};top:${px(r.top)};width:${px(r.width)};height:${px(r.height)}`
  }
  document.dispatchEvent(new CustomEvent('sigma:draw'))
  grid.hidden = !gridOn && z < 8
  grid.style.backgroundSize = px(z >= 8 ? z : 16 * z) + ' ' + px(z >= 8 ? z : 16 * z)
  ruler.hidden = !rulers
  const rulerKey = `${frameWidth},${frameHeight},${z},${x + frameX},${y + frameY},${frameX},${frameY}`
  if (!rulers || ruler.dataset.size === rulerKey) return
  ruler.dataset.size = rulerKey
  let ticks = ''
  const step =
    [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000].find((n) => n * z >= 7) || 10000
  for (const horizontal of [true, false]) {
    const length = horizontal ? frameWidth : frameHeight
    const start = horizontal ? x + frameX : y + frameY,
      view = horizontal ? innerWidth : innerHeight
    for (
      let i = Math.max(0, Math.floor(-start / (step * z)));
      i <= Math.min(length, view - start + 50) / (step * z);
      i++
    ) {
      const p = i * step * z,
        l = i % 10 === 0 ? 8 : i % 5 === 0 ? 5 : 3
      ticks += `<path d="${horizontal ? `M${p} -15v-${l}` : `M-15 ${p}h-${l}`}"/>`
      if (i % 10 === 0)
        ticks += `<text x="${horizontal ? p : -27}" y="${horizontal ? -27 : p + 3}" text-anchor="${horizontal ? 'middle' : 'end'}">${i * step}</text>`
    }
  }
  ruler.style.cssText = `left:${px(frameX)};top:${px(frameY)}`
  ruler.innerHTML = `<svg id="rulers" width="1" height="1" style="overflow:visible">${ticks}</svg>`
}
function refresh() {
  for (const section of all('.inspector>section:not(.export):not(.sg-canvas)'))
    section.hidden = !S.current
  document.dispatchEvent(new CustomEvent('sigma:refresh'))
  for (const section of all('.inspector>section:not(.export)')) {
    section.inert = blocked()
    section.classList.toggle('sg-disabled', blocked())
    for (const control of all('button,input,textarea', section)) {
      if (blocked() && !control.disabled) {
        control.disabled = true
        control.dataset.frozen = ''
      }
      if (!blocked() && control.hasAttribute('data-frozen')) {
        control.disabled = false
        delete control.dataset.frozen
      }
    }
  }
  draw()
}
function toggleRuler() {
  rulers = !rulers
  draw()
}
function bind(el, title, run) {
  el.dataset.tip = title
  el.ariaLabel = title
  el.onclick = run
  el.tabIndex = 0
  el.setAttribute('role', 'button')
  el.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      run(e)
    }
  }
}
bind(q('.sg-zoom .lucide-scan'), '适应窗口 Shift 1', fit)
bind(zoomButton, '缩放与视图', () => {
  const body = pop(
    zoomButton,
    '缩放与视图',
    `<label class="sg-row">缩放 <span class="sg-unit"><input type="number" min="5" max="1600" value="${Math.round(S.zoom * 100)}">%</span></label>`,
  )
  q('input', body).onchange = (e) => zoom(+e.target.value / 100)
  actions(body, [
    ['放大', '+', () => zoom(S.zoom * 1.25)],
    ['缩小', '−', () => zoom(S.zoom / 1.25)],
    ['实际大小', '100%', () => zoom(1)],
    null,
    ['适应窗口', 'Shift 1', fit],
    ['缩放到选区', 'Shift 2', selected.length && (() => focusLayers())],
    null,
    ['显示设置', '', () => S.viewSettings(zoomButton)],
    ['沉浸模式', 'Tab', immersive],
    ['命令面板', 'Ctrl K', command],
  ])
})
const back = make(surface, 'sg-back', '返回编辑 · Tab', 'button')
back.hidden = true
back.onclick = immersive
function immersive() {
  back.hidden = !surface.classList.toggle('sg-clean')
  fit()
}
function command() {
  const body = modal(
    '命令面板',
    '<input placeholder="搜索命令或图层…" style="width:100%;margin-bottom:10px"><div></div>',
    460,
  )
  const input = q('input', body),
    list = q('div', body)
  body.classList.add('sg-command')
  const tools = [
    ['选择', 'V', 'select'],
    ['抓手', 'H', 'hand'],
    ['画框', 'F', 'frame'],
    ['矩形', 'R', 'rect'],
    ['椭圆', 'O', 'circle'],
    ['直线', 'L', 'line'],
    ['钢笔', 'P', 'pen'],
    ['文字', 'T', 'text'],
    ['插入图片', 'I', 'image'],
    ['铅笔', 'B', 'pencil'],
  ]
  const groups = {
    视图: [
      ['适应窗口', 'Shift+1', fit],
      ['缩放到选区', 'Shift+2', () => focusLayers()],
      ['切换标尺', 'Shift+R', toggleRuler],
      ['检查重绘范围', '', S.showRedraw],
      ['沉浸模式', 'Tab', immersive],
    ],
    编辑: [
      ['撤销', 'Ctrl+Z', () => step(-1)],
      ['重做', 'Ctrl+Shift+Z', () => step(1)],
      ['全选', 'Ctrl+A', () => S.allLayers()],
      ['保存当前页副本', 'Ctrl+S', S.savePage],
      ['快捷导出', '', () => S.showExport()],
      ['AI 设计助手', '', () => S.agent()],
      ['编辑器偏好设置', '', S.preferences],
      ['工作台', '', S.home],
      ['性能实验室', '', S.lab],
    ],
    工具: tools.map(([name, key, tool]) => [name, key, () => S.useTool(tool)]),
    图层: nodes().map((el) => [el.dataset.name, '', () => select(el)]),
  }
  input.oninput = () => {
    list.replaceChildren()
    for (const [name, entries] of Object.entries(groups)) {
      const matches = entries.filter(([label, shortcut]) =>
        (
          name +
          label +
          ' ' +
          shortcut +
          ' ' +
          window.english(name) +
          ' ' +
          window.english(label)
        )
          .toLowerCase()
          .includes(input.value.trim().toLowerCase()),
      )
      if (!matches.length) continue
      make(list, 'sg-category', name)
      actions(
        list,
        name === '图层' ? matches.map((entry) => [...entry, true]) : matches,
      )
    }
    if (!list.children.length) list.textContent = '没有匹配的命令或图层'
  }
  let highlight = -1
  input.addEventListener('input', () => (highlight = -1))
  input.onkeydown = (e) => {
    if (e.isComposing) return
    const buttons = all('button', list)
    if (e.key === 'Enter') buttons[Math.max(0, highlight)]?.click()
    if (!buttons.length || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    highlight = Math.min(
      buttons.length - 1,
      Math.max(0, highlight + (e.key === 'ArrowUp' ? -1 : 1)),
    )
    buttons.forEach((button, i) =>
      button.classList.toggle('sg-highlight', i === highlight),
    )
    buttons[highlight].scrollIntoView({ block: 'nearest' })
  }
  input.oninput()
  input.focus()
}
const original = snapshot()
let snapToGrid = false,
  moveStep = 10
S.canvasSettings = () => ({ snap: snapToGrid, rulers, grid: gridOn, step: moveStep })
S.configureCanvas = (patch) => {
  if (patch.rulers != null && patch.rulers !== rulers) toggleRuler()
  gridOn = patch.grid ?? gridOn
  snapToGrid = patch.snap ?? snapToGrid
  moveStep = patch.step ?? moveStep
  draw()
}
const savedCopies = all(
  'meta[name=sigma-document],meta[name=sigma-saved]',
  templateDocument,
)
const savedCopy = savedCopies.at(-1)
savedCopies.forEach((meta) => meta.remove())
const snapshotMeta = document.createElement('meta')
snapshotMeta.name = 'sigma-document'
templateDocument.querySelector('head').append(snapshotMeta)
if (savedCopy) {
  const saved = JSON.parse(savedCopy.content)
  id = saved.id
  restore(saved.state, false)
  q('.document strong').textContent = saved.name
}
S.savePage = () => {
  const name = q('.document strong').textContent
  snapshotMeta.content = JSON.stringify({ state: snapshot(), id, name })
  const link = document.createElement('a')
  link.download = name + ' - ' + board.dataset.name + '.html'
  link.href = URL.createObjectURL(
    new Blob(['<!doctype html>' + templateDocument.outerHTML], {
      type: 'text/html;charset=utf-8',
    }),
  )
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
addEventListener('resize', () => {
  if (!panel?.classList.contains('sg-modal')) close()
  autoFit ? fit() : draw()
})
commit()
fit()
