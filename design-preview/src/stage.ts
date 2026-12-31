const stage = (el) => el === surface || el.closest('main,.sg-bounds')
const guide = make(surface, 'sg-guide'),
  measure = make(surface, 'sg-measure')
guide.hidden = measure.hidden = true
let drag
const marquee = make(surface, 'sg-marquee'),
  geometry = make(surface, 'sg-geometry')
marquee.hidden = geometry.hidden = true
function pointerDown(e) {
  if (!stage(e.target) || e.target.isContentEditable || e.button === 2) return
  const hand = S.space || S.tool === 'hand' || e.button === 1
  if (!hand && S.tool !== 'select') return
  const corner = e.target.closest('.sg-bounds :is(s,.rotate)')?.className
  let el = corner ? S.current : e.target.closest('[data-id]')
  if (!corner && el) el = S.sceneHit(el)
  if (e.target.closest('.frame-name,.size')) el = S.sceneFrame() || board
  const blank =
    !el || (el === board && !corner && !e.target.closest('.frame-name,.size'))
  const extend = e.shiftKey || e.metaKey || e.ctrlKey
  if (!hand && !corner && !blank) {
    if (extend) {
      choose(el, e)
      return
    }
    if (!selected.includes(el)) select(el)
    if (blocked()) return
  }
  if (!hand && corner && blocked()) return
  if (!hand && el === board && !blank && locked(el)) {
    select(board)
    return
  }
  e.preventDefault()
  measure.hidden = true
  const list = selected.map((node) => ({ node, ...box(node) }))
  if (!hand && el === board && !blank && !corner) {
    select(el)
    list.splice(0, list.length, { node: el, ...box(el) })
  }
  drag = {
    x: e.clientX,
    y: e.clientY,
    el,
    corner,
    hand,
    panX,
    panY,
    list,
    blank,
    previous: extend ? [...selected] : [],
    rect: list.length ? extent(list) : null,
    moved: false,
  }
  if (hand) surface.style.cursor = 'grabbing'
}
function pointerMove(e) {
  if (!drag) {
    const el = e.target.closest('[data-id]')
    measure.hidden = !(
      e.altKey &&
      el &&
      S.current &&
      el !== S.current &&
      stage(e.target)
    )
    if (!measure.hidden) {
      const a = S.current.getBoundingClientRect(),
        b = el.getBoundingClientRect()
      const gap = (a1, a2, b1, b2) =>
        Math.round(Math.max(0, b1 - a2, a1 - b2) / S.zoom)
      measure.textContent = `↔ ${gap(a.left, a.right, b.left, b.right)}   ↕ ${gap(a.top, a.bottom, b.top, b.bottom)} px`
      measure.style.left = px(e.clientX + 12)
      measure.style.top = px(e.clientY + 12)
    }
    return
  }
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y
  if (!drag.moved && Math.hypot(dx, dy) < 3) return
  drag.moved = true
  if (drag.hand) {
    panX = drag.panX + dx
    panY = drag.panY + dy
    autoFit = false
    draw()
    return
  }
  const { el, corner, rect } = drag
  if (drag.blank) {
    const left = Math.min(drag.x, e.clientX),
      top = Math.min(drag.y, e.clientY)
    marquee.hidden = false
    Object.assign(marquee.style, {
      left: px(left),
      top: px(top),
      width: px(Math.abs(dx)),
      height: px(Math.abs(dy)),
    })
    const hits = nodes()
      .slice(1)
      .filter((node) => {
        if (S.sceneHit(node) !== node) return false
        if (!selectable(node)) return false
        const b = node.getBoundingClientRect()
        return (
          b.right >= left &&
          b.left <= left + Math.abs(dx) &&
          b.bottom >= top &&
          b.top <= top + Math.abs(dy) &&
          (!node.querySelector('[data-id]') ||
            (b.left >= left &&
              b.right <= left + Math.abs(dx) &&
              b.top >= top &&
              b.bottom <= top + Math.abs(dy)))
        )
      })
    setSelection([
      ...drag.previous,
      ...hits.filter(
        (node) => !hits.some((other) => other !== node && other.contains(node)),
      ),
    ])
    draw()
    return
  }
  if (blocked()) return
  geometry.hidden = false
  geometry.style.left = px(Math.min(innerWidth - 195, e.clientX + 16))
  geometry.style.top = px(Math.min(innerHeight - 38, e.clientY + 16))
  let x = rect.x + Math.round(dx / S.zoom),
    y = rect.y + Math.round(dy / S.zoom)
  if (corner === 'rotate') {
    const r = bounds.getBoundingClientRect(),
      angle = Math.round(
        (Math.atan2(
          e.clientY - r.top - r.height / 2,
          e.clientX - r.left - r.width / 2,
        ) *
          180) /
          Math.PI +
          90,
      )
    for (const layer of drag.list) layer.node.style.rotate = angle + 'deg'
    geometry.textContent = `旋转 ${angle}°`
    draw()
    return
  }
  if (corner) {
    const west = corner.includes('w'),
      north = corner.includes('n')
    let w = Math.max(
      1,
      rect.w + Math.round(dx / S.zoom) * (west ? -1 : Number(corner.includes('e'))),
    )
    let h = Math.max(
      1,
      rect.h + Math.round(dy / S.zoom) * (north ? -1 : Number(corner.includes('s'))),
    )
    if (e.shiftKey || el.dataset.geomRatio === 'true') {
      if (
        corner === 'n' ||
        corner === 's' ||
        (corner.length === 2 && Math.abs(dy) > Math.abs(dx))
      )
        w = Math.max(1, Math.round((h * rect.w) / rect.h))
      else h = Math.max(1, Math.round((w * rect.h) / rect.w))
    }
    geometry.textContent = `W ${w}  ×  H ${h}`
    const ox = rect.x + (west ? rect.w - w : 0),
      oy = rect.y + (north ? rect.h - h : 0)
    for (const b of drag.list)
      setBox(b.node, {
        x: ox + ((b.x - rect.x) * w) / rect.w,
        y: oy + ((b.y - rect.y) * h) / rect.h,
        w: (b.w * w) / rect.w,
        h: (b.h * h) / rect.h,
      })
    return
  }
  guide.hidden = true
  if (snapToGrid && !e.altKey) {
    x = Math.round(x / 8) * 8
    y = Math.round(y / 8) * 8
  }
  if (el !== board && !e.altKey && !snapToGrid) {
    const cx = (board.offsetWidth - rect.w) / 2,
      cy = (board.offsetHeight - rect.h) / 2
    const snapX = Math.abs(x - cx) * S.zoom < 5,
      snapY = Math.abs(y - cy) * S.zoom < 5
    if (snapX) x = cx
    if (snapY) y = cy
    if (snapX || snapY) {
      const b = board.getBoundingClientRect()
      guide.hidden = false
      Object.assign(guide.style, {
        left: px(b.left + (snapX ? b.width / 2 : 0)),
        top: px(b.top + (snapY ? b.height / 2 : 0)),
        width: px(snapX ? 1 : b.width),
        height: px(snapY ? 1 : b.height),
      })
    }
  }
  geometry.textContent = `X ${Math.round(x)}   Y ${Math.round(y)}`
  for (const b of drag.list)
    setBox(b.node, { x: b.x + x - rect.x, y: b.y + y - rect.y })
}
function endDrag() {
  if (!drag) return
  if (!drag.hand) {
    if (!drag.moved && !drag.corner) select(drag.el)
    else if (drag.blank) refresh()
    else
      commit(
        drag.corner === 'rotate'
          ? '旋转节点'
          : drag.corner
            ? '缩放节点'
            : '移动节点',
      )
  }
  S.cancelDrag()
}
S.cancelDrag = () => {
  drag = null
  marquee.hidden = geometry.hidden = guide.hidden = true
  surface.style.cursor = ''
}
surface.addEventListener('pointerdown', pointerDown)
window.addEventListener('pointermove', pointerMove)
window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)
surface.addEventListener('dblclick', (e) => {
  if (S.tool !== 'select' || !stage(e.target)) return
  const el = e.target.closest('[data-id]')
  if (S.enterScene(el)) return
  if (el?.dataset.kind === 'text' && !el.isContentEditable) edit(el)
  else if (el?.dataset.kind === 'component' && el.textContent.trim()) edit(el)
})
surface.addEventListener('contextmenu', (e) => {
  if (!stage(e.target) || e.target.isContentEditable) return
  e.preventDefault()
  const el = S.sceneHit(e.target.closest('[data-id]'))
  if (!el || el === board) return canvasMenu(e)
  S.layerMenu(
    el,
    e,
    locked(el)
      ? []
      : [
          [
            '隐藏图层',
            '',
            () => {
              el.hidden = true
              commit('隐藏图层')
            },
          ],
        ],
  )
})
surface.addEventListener(
  'wheel',
  (e) => {
    if (!stage(e.target)) return
    e.preventDefault()
    autoFit = false
    if (e.ctrlKey || e.metaKey || e.altKey)
      zoom(S.zoom * Math.exp(-e.deltaY * 0.005))
    else {
      panX -= e.shiftKey ? e.deltaY : e.deltaX
      panY -= e.shiftKey ? 0 : e.deltaY
      draw()
    }
  },
  { passive: false },
)
window.addEventListener('keydown', (e) => {
  if (e.isComposing || e.defaultPrevented) return
  if (e.key === 'Escape' && panel) {
    close()
    return
  }
  if (document.body.classList.contains('sg-workspace') || overlay) return
  if (e.target.closest('.ag-dock')) return
  const mod = e.ctrlKey || e.metaKey,
    key = e.key.toLowerCase(),
    el = S.current
  if (e.target.closest('input,textarea,[contenteditable]')) return
  if (mod && ['z', 'y'].includes(key)) {
    e.preventDefault()
    step(key === 'y' || e.shiftKey ? 1 : -1)
    return
  }
  if (e.target.closest('sg-select[aria-expanded=true],sg-color,.sg-floating')) return
  const shortcuts = {
    k: command,
    d: () => duplicate(el),
    a: S.allLayers,
    c: e.altKey ? copyStyle : copyLayers,
    v: e.altKey ? pasteStyle : pasteLayers,
    g: () => (e.shiftKey ? S.ungroup() : S.group()),
    s: S.savePage,
    '0': fit,
    '=': () => zoom(S.zoom * 1.2),
    '-': () => zoom(S.zoom / 1.2),
  }
  if (key === 'v' && mod && !e.altKey && !copied.length) return
  if (mod && key === 'c' && !el) return
  if (mod && shortcuts[key]) {
    e.preventDefault()
    shortcuts[key]()
    return
  }
  if (mod || e.target.closest('.sg-panel,sg-slider,sg-switch')) return
  if (key === 'tab') {
    e.preventDefault()
    immersive()
  }
  if (key === 'escape') {
    if (!back.hidden) immersive()
    else {
      S.useTool('select')
      select(null)
    }
  }
  if (key === ' ') {
    e.preventDefault()
    S.space = true
    surface.style.cursor = 'grab'
  }
  if (e.shiftKey && e.code === 'Digit1') fit()
  if (e.shiftKey && e.code === 'Digit2') focusLayers()
  if (e.shiftKey && key === 'r') toggleRuler()
  if (key === '=' || key === '+') zoom(S.zoom * 1.2)
  if (key === '-') zoom(S.zoom / 1.2)
  if (!el || blocked()) return
  if (key === 'delete' || key === 'backspace') {
    e.preventDefault()
    remove(el)
  }
  if (key.startsWith('arrow')) {
    e.preventDefault()
    const n = e.shiftKey ? moveStep : 1
    S.batch('微移节点', () => {
      for (const node of selected) {
        const { x, y } = box(node)
        setBox(node, {
          x: x + n * (Number(key === 'arrowright') - Number(key === 'arrowleft')),
          y: y + n * (Number(key === 'arrowdown') - Number(key === 'arrowup')),
        })
      }
    })
  }
})
function release() {
  measure.hidden = true
  S.space = false
  surface.style.cursor = ''
}
window.addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'Alt') release()
})
window.addEventListener('blur', () => {
  endDrag()
  release()
})
