// Keep the thumbs outside the scrollable DOM so menus and trees retain their children.
const root = document.documentElement
const makeThumb = (vertical: boolean) => {
  const thumb = document.createElement('div')
  thumb.className = 'sg-thumb'
  thumb.hidden = true
  document.body.append(thumb)
  return { thumb, vertical, scale: 0 }
}
const bars = [makeThumb(true), makeThumb(false)]
const lifetime = new AbortController()
const { signal } = lifetime
let viewport: HTMLElement | null = null
let dragging = false

const findViewport = (source: Element | null) => {
  for (let box = source; box; box = box.parentElement) {
    if (box === document.body || box === root) return root
    if (!(box instanceof HTMLElement)) continue

    const { overflowY, overflowX } = getComputedStyle(box)
    if (overflowY === 'auto' || overflowY === 'scroll') return box
    if (overflowX === 'auto' || overflowX === 'scroll') return box
  }
  return null
}

type Scrollbar = (typeof bars)[number]
const draw = (box: HTMLElement, bar: Scrollbar) => {
  const { thumb, vertical } = bar
  const size = vertical ? box.clientHeight : box.clientWidth
  const total = vertical ? box.scrollHeight : box.scrollWidth
  const inset =
    vertical && box.matches('.inspector')
      ? parseFloat(getComputedStyle(box).scrollPaddingTop)
      : 6
  const track = size - inset - 6
  const range = total - size
  thumb.hidden = range <= 0 || track <= 12
  if (thumb.hidden) return

  const proportional = (track * track) / (track + range)
  const length = Math.min(track - 12, Math.max(28, proportional))
  bar.scale = range / (track - length)
  const offset = inset + (vertical ? box.scrollTop : box.scrollLeft) / bar.scale

  const bounds = box.getBoundingClientRect()
  const x = box === root ? 0 : bounds.left + box.clientLeft
  const y = box === root ? 0 : bounds.top + box.clientTop
  thumb.style.width = vertical ? '4px' : `${length}px`
  thumb.style.height = vertical ? `${length}px` : '4px'
  thumb.style.left = `${x + (vertical ? box.clientWidth - 6 : offset)}px`
  thumb.style.top = `${y + (vertical ? offset : box.clientHeight - 6)}px`
}

const refresh = () => {
  for (const bar of bars) {
    if (viewport?.isConnected) draw(viewport, bar)
    else bar.thumb.hidden = true
  }
}
const resize = new ResizeObserver(refresh)
const show = (box: HTMLElement | null) => {
  if (dragging) return
  if (viewport !== box) {
    resize.disconnect()
    viewport = box
    if (box) resize.observe(box)
  }
  refresh()
}
const drag = (event: PointerEvent, box: HTMLElement, bar: Scrollbar) => {
  const { thumb, vertical, scale } = bar
  const start = vertical ? box.scrollTop : box.scrollLeft
  event.preventDefault()
  event.stopImmediatePropagation()
  thumb.setPointerCapture(event.pointerId)
  dragging = true
  thumb.classList.add('active')
  thumb.onpointermove = (move) => {
    if (vertical) box.scrollTop = start + (move.clientY - event.clientY) * scale
    else box.scrollLeft = start + (move.clientX - event.clientX) * scale
  }
  thumb.onlostpointercapture = (end) => {
    thumb.onpointermove = thumb.onlostpointercapture = null
    thumb.classList.remove('active')
    dragging = false
    show(findViewport(document.elementFromPoint(end.clientX, end.clientY)))
  }
}

// Let wheels hit the native scroll area. Capture only a press near a visible thumb.
const startDrag = (event: PointerEvent) => {
  if (!viewport || event.button !== 0 || dragging) return
  for (const bar of bars) {
    if (bar.thumb.hidden) continue
    const rect = bar.thumb.getBoundingClientRect()
    if (event.clientX < rect.left - 3 || event.clientX > rect.right + 3) continue
    if (event.clientY < rect.top - 3 || event.clientY > rect.bottom + 3) continue
    return drag(event, viewport, bar)
  }
}

window.addEventListener(
  'pointerover',
  (event) => {
    if (event.target instanceof Element) show(findViewport(event.target))
  },
  { signal },
)
window.addEventListener(
  'pointerout',
  (event) => {
    if (!event.relatedTarget) show(null)
  },
  { signal },
)
window.addEventListener('pointerdown', startDrag, { capture: true, signal })
window.addEventListener('scroll', refresh, { capture: true, signal })
window.addEventListener('resize', refresh, { signal })
document.addEventListener('input', refresh, { signal })
window.addEventListener(
  'pagehide',
  (event) => {
    if (event.persisted) return
    lifetime.abort()
    resize.disconnect()
    for (const { thumb } of bars) thumb.remove()
  },
  { signal },
)
