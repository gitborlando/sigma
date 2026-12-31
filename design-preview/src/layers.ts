const visibleLayers = (parent) => [...parent.children].filter((el) => el.dataset.id)
const selectable = (el) => !el.hidden && !locked(el) && el.getClientRects().length
S.allLayers = () =>
  selectMany(
    visibleLayers(S.sceneFrame() || board).filter(
      (el) =>
        el.getClientRects().length &&
        !el.hasAttribute('hidden') &&
        !el.closest('[data-locked=true]'),
    ),
  )
const extent = (list) => {
  const x = Math.min(...list.map((b) => b.x)),
    y = Math.min(...list.map((b) => b.y))
  return {
    x,
    y,
    w: Math.max(...list.map((b) => b.x + b.w)) - x,
    h: Math.max(...list.map((b) => b.y + b.h)) - y,
  }
}
function reorder(parent) {
  visibleLayers(parent).forEach((node, i) => {
    if (node.classList.contains('sg-bg')) return
    if (getComputedStyle(node).position === 'static')
      node.style.position = 'relative'
    node.style.zIndex = String(i + 1)
  })
}
function positionInside(el, parent, rect, before = null) {
  const base = parent === board ? { x: 0, y: 0 } : box(parent)
  parent.insertBefore(el, before)
  Object.assign(el.style, {
    position: 'absolute',
    left: px(rect.x - base.x),
    top: px(rect.y - base.y),
    width: px(rect.w),
    height: px(rect.h),
    margin: '0',
    right: 'auto',
    bottom: 'auto',
  })
}
S.moveLayer = (el, parent, before = null) => {
  if (
    !el ||
    el === board ||
    locked(el) ||
    locked(parent) ||
    el.contains(parent) ||
    before === el
  )
    return
  const old = el.parentElement
  if (old === parent) parent.insertBefore(el, before)
  else positionInside(el, parent, box(el), before)
  reorder(old)
  reorder(parent)
  setSelection([el])
  commit('调整图层顺序')
}
S.group = (kind = 'group') => {
  if (blocked() || !selected.length || selected.includes(board)) return
  const name = kind === 'frame' ? '画板' : '编组',
    rects = selected.map(box),
    rect = extent(rects)
  let parent = selected[0].parentElement
  if (!selected.every((node) => node.parentElement === parent)) parent = board
  const group = make(parent, 'sg-node')
  Object.assign(group.dataset, { id: S.uid(), name: window.localized(name), kind })
  positionInside(group, parent, rect)
  if (kind === 'frame') group.style.overflow = 'hidden'
  selected.forEach((node, i) => positionInside(node, group, rects[i]))
  reorder(group)
  reorder(parent)
  setSelection([group])
  commit('创建' + name)
}
S.ungroup = () => {
  if (blocked()) return
  const groups = selected.filter(
    (group) => group !== board && visibleLayers(group).length,
  )
  const children = []
  for (const group of groups) {
    const parent = group.parentElement,
      list = visibleLayers(group),
      rects = list.map(box)
    list.forEach((node, i) => positionInside(node, parent, rects[i], group))
    group.remove()
    reorder(parent)
    children.push(...list)
  }
  if (children.length) {
    setSelection(children)
    commit('取消编组')
  }
}
S.align = (code) => {
  if (blocked() || selected.length < 2) return
  const boxes = selected.map((el) => ({ el, ...box(el) })),
    rect = extent(boxes)
  const horizontal = code < 3 || code === 6,
    axis = horizontal ? 'x' : 'y',
    size = horizontal ? 'w' : 'h'
  S.batch(code >= 6 ? '等距分布' : '对齐图层', () => {
    if (code < 6) {
      for (const b of boxes)
        setBox(b.el, {
          [axis]: Math.round(rect[axis] + ((rect[size] - b[size]) * (code % 3)) / 2),
        })
      return
    }
    boxes.sort((a, b) => a[axis] - b[axis])
    let cursor = rect[axis]
    const gap =
      (rect[size] - boxes.reduce((sum, b) => sum + b[size], 0)) / (boxes.length - 1)
    for (const b of boxes) {
      setBox(b.el, { [axis]: Math.round(cursor) })
      cursor += gap + b[size]
    }
  })
}
let copied = [],
  styleCopy = null
function capture(list) {
  return list.map((node) => ({ node: node.cloneNode(true), rect: box(node) }))
}
function insert(copies) {
  if (S.readonly || locked(board)) return
  if (!copies.length) return toast('请先复制图层')
  const pasted = copies.map(({ node, rect }) => {
    const copy = node.cloneNode(true)
    for (const layer of [copy, ...all('[data-id]', copy)]) layer.dataset.id = S.uid()
    copy.dataset.name += S.lang === 'en' ? ' copy' : ' 副本'
    positionInside(copy, board, { ...rect, x: rect.x + 16, y: rect.y + 16 })
    return copy
  })
  reorder(board)
  setSelection(pasted)
  commit('复制图层')
  return pasted.at(-1)
}
S.duplicateLayers = (el) => {
  if (!blocked()) return insert(capture(selected.includes(el) ? selected : [el]))
}
function copyLayers() {
  if (selected.length && !selected.includes(board)) {
    copied = capture(selected)
    toast(`已复制 ${copied.length} 个图层`)
  }
}
function pasteLayers() {
  insert(copied)
}
const paintKeys = [
  'color',
  'background',
  'borderRadius',
  'boxShadow',
  'filter',
  'backdropFilter',
  'mixBlendMode',
  'opacity',
  'font',
  'letterSpacing',
  'textAlign',
]
function copyStyle() {
  const style = getComputedStyle(S.current)
  styleCopy = {
    paint: S.current.dataset.paint,
    style: Object.fromEntries(paintKeys.map((key) => [key, style[key]])),
  }
  toast('已复制样式')
}
function pasteStyle() {
  if (!styleCopy || blocked()) return
  for (const el of selected) {
    Object.assign(el.style, styleCopy.style)
    if (styleCopy.paint) el.dataset.paint = styleCopy.paint
    else delete el.dataset.paint
  }
  commit('粘贴样式')
}
function atEvent(event) {
  return {
    getBoundingClientRect: () => new DOMRect(event.clientX, event.clientY, 0, 0),
  }
}
S.layerMenu = (el, event, extra = []) => {
  event.preventDefault()
  if (!selected.includes(el)) select(el)
  const options = [...extra]
  const body = pop(atEvent(event), el.dataset.name, '', 230)
  body.parentElement.dataset.namedPanel = ''
  if (el === board) {
    options.push(
      ['全选', 'Ctrl+A', S.allLayers],
      ['适应窗口', 'Shift+1', fit],
      ['导出当前页', '', () => S.exportAs(0)],
    )
    return actions(body, options)
  }
  if (!blocked()) {
    const parent = el.parentElement,
      siblings = visibleLayers(parent),
      n = siblings.indexOf(el)
    if (options.length) options.push(null)
    options.push(
      ['复制', 'Ctrl+C', copyLayers],
      ['粘贴', 'Ctrl+V', pasteLayers],
      ['创建副本', 'Ctrl+D', () => duplicate(el)],
      null,
      ['复制样式', 'Ctrl+Alt+C', copyStyle],
      ['粘贴样式', 'Ctrl+Alt+V', styleCopy && pasteStyle],
      null,
      ['编组', 'Ctrl+G', () => S.group()],
      ['创建画板', '', () => S.group('frame')],
    )
    if (visibleLayers(el).length)
      options.push(['取消编组', 'Ctrl+Shift+G', S.ungroup])
    options.push(
      null,
      ['上移', '', () => S.moveLayer(el, parent, siblings[n + 2] || null)],
      ['下移', '', () => S.moveLayer(el, parent, siblings[n - 1] || el)],
      ['置于顶层', '', () => S.moveLayer(el, parent)],
      ['置于底层', '', () => S.moveLayer(el, parent, siblings[0])],
      null,
      ['删除图层', 'Del', () => remove(el)],
    )
  } else if (!options.length)
    options.push(['复制样式', '', copyStyle], ['定位图层', '', () => select(el)])
  actions(body, options)
}
function canvasMenu(event) {
  const options = [
    ['粘贴', 'Ctrl+V', !S.readonly && pasteLayers],
    ['全选', 'Ctrl+A', S.allLayers],
    null,
    ['撤销', 'Ctrl+Z', !S.readonly && index > 0 && (() => step(-1))],
    [
      '重做',
      'Ctrl+Shift+Z',
      !S.readonly && index < history.length - 1 && (() => step(1)),
    ],
    null,
    ['显示网格', gridOn ? '✓' : '', () => S.configureCanvas({ grid: !gridOn })],
    ['显示标尺', rulers ? '✓' : '', toggleRuler],
    ['适应窗口', 'Shift+1', fit],
    null,
    ['命令面板', 'Ctrl+K', command],
  ]
  actions(pop(atEvent(event), '画布', '', 222), options)
}
