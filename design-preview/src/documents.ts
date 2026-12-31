const documents = new Map()
let documentKey = 'orbit',
  baseState = original
S.documentKey = () => documentKey
S.history = () => ({ steps: history, index })
S.jump = (next) => step(next - index)
S.batch = (name, callback) => {
  if (S.readonly && !seeding) return
  batching++
  try {
    callback()
  } finally {
    batching--
  }
  commit(name)
}
S.restoreVersion = (markup, color, name) => {
  if (S.readonly) return
  close()
  restore({ markup, color, selected: board.dataset.id }, false)
  setSelection([board])
  commit(name)
  fit()
}
S.setReadonly = (value) => {
  if (value) S.useTool?.('select')
  S.readonly = !!value
  surface.classList.toggle('sg-readonly', S.readonly)
  for (const button of all('footer .st-tool').slice(2)) button.disabled = S.readonly
  refresh()
}
function storedBoard(state) {
  const template = document.createElement('template')
  template.innerHTML = state.markup
  return template.content.firstElementChild
}
S.getBoard = (key) => {
  if (pageID === key) return board.cloneNode(true)
  const state = pages.get(key)?.saved
  return state ? storedBoard(state) : null
}
S.dropPage = (key) => {
  const removed = pages.get(key)
  pages.delete(key)
  if (removed)
    document.dispatchEvent(
      new CustomEvent('sigma:drop-page', {
        detail: { id: key, boardId: storedBoard(removed.saved).dataset.id },
      }),
    )
}
S.clonePage = (from, to) => {
  const copy = S.previewBoard(from)
  for (const layer of [copy, ...all('[data-id]', copy)]) layer.dataset.id = S.uid()
  const saved = {
    name: '复制页面',
    markup: copy.outerHTML,
    selected: copy.dataset.id,
    color: surface.style.backgroundColor,
  }
  pages.set(to, { saved, index: 0, history: [saved] })
}
function cacheDocument() {
  pages.set(pageID, { history, index, saved: snapshot() })
  documents.set(documentKey, {
    pages,
    list: structuredClone(S.pageList()),
    pageID,
    baseState,
    name: q('.document strong').textContent,
  })
}
S.copyDocument = (key, next) => {
  if (key === documentKey) cacheDocument()
  if (documents.has(key)) documents.set(next, structuredClone(documents.get(key)))
}
S.openDocument = (key, name, seed) => {
  close()
  S.useTool('select')
  S.cancelDrag()
  cacheDocument()
  S.setReadonly(false)
  documentKey = key
  const existing = documents.get(key)
  pages = existing?.pages || new Map()
  pageID = existing?.pageID || '1'
  q('.document strong').textContent = name
  if (existing) {
    const saved = pages.get(pageID)
    index = saved.index
    history = saved.history
    baseState = existing.baseState
    restore(saved.saved, false)
    S.setPages(structuredClone(existing.list), pageID)
  } else {
    history = []
    index = -1
    seeding = true
    try {
      if (seed === 'orbit') {
        restore(original, false)
        S.setPages(
          [
            { id: '1', name: 'Page 1' },
            { id: '2', name: 'Pricing' },
            { id: '3', name: 'Style guide' },
          ],
          '1',
        )
      } else {
        restore(
          {
            markup: `<article data-id="${S.uid()}" data-kind="frame" data-name="${esc(name)}"></article>`,
            color: '',
          },
          false,
        )
        S.resetPages()
        seed?.()
      }
    } finally {
      seeding = false
    }
    setSelection([board])
    baseState = snapshot()
    commit('新建文档')
  }
  document.dispatchEvent(new CustomEvent('sigma:document', { detail: key }))
  refresh()
  fit()
}
S.resetTemplate = () => {
  if (S.readonly) return
  if (pageID !== '1' && S.pageList().some((p) => p.id === '1')) S.openPage('1')
  close()
  restore(baseState, false)
  commit('重置模板')
  fit()
}
window.addEventListener(
  'keydown',
  (event) => {
    if (
      event.isComposing ||
      event.defaultPrevented ||
      !panel ||
      event.target.closest('.sg-floating')
    )
      return
    if (event.key === 'Tab' && overlay) {
      const focusable = all(
        'button,input,textarea,sg-select,sg-slider,sg-switch,[tabindex="0"]',
        panel,
      ).filter((el) => !el.disabled && el.getClientRects().length)
      const index = focusable.indexOf(document.activeElement)
      event.preventDefault()
      focusable[
        (index + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length
      ]?.focus()
      return
    }
    if (
      event.target.closest(
        'input,textarea,[contenteditable],sg-select,sg-slider,[role="slider"],sg-color',
      )
    )
      return
    const menu = panel.querySelector(
      '[data-menu],.nv-menu,.geom-menu,.st-menu,.sp-presets,.sv-scroll',
    )
    if (
      !menu ||
      !['ArrowUp', 'ArrowDown', 'Enter', 'Home', 'End'].includes(event.key)
    )
      return
    const items = all('button:not(:disabled)', menu).filter(
      (button) => button.getClientRects().length,
    )
    if (
      event.key === 'Enter' &&
      event.target.closest('button') &&
      !items.includes(event.target.closest('button'))
    )
      return
    if (!items.length) return
    const current = items.indexOf(document.activeElement)
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.key === 'Enter') return items[Math.max(0, current)].click()
    let next = current + (event.key === 'ArrowUp' ? -1 : 1)
    if (event.key === 'Home' || next >= items.length) next = 0
    if (event.key === 'End' || next < 0) next = items.length - 1
    items[next].focus()
  },
  true,
)
