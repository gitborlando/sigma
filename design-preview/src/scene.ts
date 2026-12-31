const frame = (): HTMLElement | null => board.querySelector('[data-infinity]')
const share = (): HTMLElement | null =>
  frame()?.querySelector('[data-share]') ?? null
S.isDemo = () => S.documentKey() === 'demo-5' && S.pageID() === '1'
let inside = true
const inspect = document.createElement('div')
inspect.className = 'scene-inspect island'
inspect.hidden = true
inspect.innerHTML =
  '<button aria-pressed="false">全量</button><button aria-pressed="true">分片</button><output></output><button data-tip="性能实验室" aria-label="性能实验室">↗</button><button aria-label="关闭">×</button>'
surface.append(inspect)
const [full, tiled, labs, dismiss] = inspect.querySelectorAll('button')
const renderMode = (enabled: boolean, optimized = true) => {
  inspect.hidden = !enabled
  full.ariaPressed = String(!optimized)
  tiled.ariaPressed = String(optimized)
  S.inspectRender(enabled, optimized, inspect.querySelector('output'))
}
full.onclick = () => renderMode(true, false)
tiled.onclick = () => renderMode(true)
labs.onclick = () => S.benchmark()
dismiss.onclick = () => renderMode(false)
S.showRedraw = () => {
  S.close()
  renderMode(true)
}

S.seedShowcase = (layers: [string, string, string, string?][]) => {
  Object.assign(board.style, {
    width: '1728px',
    height: '1100px',
    background: '#22213c',
  })
  board.dataset.name = 'Infinity / Stage'
  const editor = S.add(
    'frame',
    'Sigma ∞',
    'left:288px;top:200px;width:1152px;height:700px;background:#eef0f3;border-radius:22px;overflow:hidden;box-shadow:0 6px 24px #13192814',
  )
  editor.dataset.infinity = ''
  let parent = editor
  let originX = 0,
    originY = 0
  for (const [type, name, css, text] of layers) {
    const node = S.add(type, name, css, text)
    if (name === 'Share') node.dataset.share = ''
    const x = parseFloat(node.style.left),
      y = parseFloat(node.style.top)
    const section = ['Layers panel', 'Inspector', 'Poster', 'Toolbar'].includes(name)
    if (!section) {
      node.style.left = px(x - originX)
      node.style.top = px(y - originY)
    }
    const container = section ? editor : parent
    container.append(node)
    if (section || name === 'Properties') {
      parent = node
      node.dataset.kind = 'frame'
      originX = x
      originY = y
    }
  }
  for (const group of editor.querySelectorAll('[data-kind=frame]')) reorder(group)
  reorder(editor)
  S.add(
    'text',
    'Stage label',
    'left:288px;top:94px;font:600 34px Inter;color:#efedff',
    '01   /   Sigma ∞',
  ).dataset.outerLabel = ''
  S.add(
    'text',
    'Caption',
    'left:288px;top:970px;font:500 23px Inter;color:#bdbce1;letter-spacing:3px',
    'DESIGNED IN SIGMA     /     04',
  ).dataset.outerLabel = ''
}

const sync = () => {
  if (
    S.current === board ||
    S.current?.hasAttribute('data-outer-label') ||
    S.current?.hasAttribute('data-infinity')
  )
    inside = false
  else if (S.current?.closest('[data-infinity]')) inside = true
  surface.classList.toggle('scene-inside', !!S.sceneFrame())
}
const navigate = (inner: boolean) => {
  inside = inner
  S.useTool('select')
  S.select(inner ? share() : frame())
  S.fit()
}
S.sceneFrame = () => (inside ? frame() : null)
S.zoomScene = (next: number) => {
  const editor = S.sceneFrame()
  if (
    !editor ||
    next >= S.zoom ||
    next > 0.85 * fitScale(editor.offsetWidth, editor.offsetHeight, 1)
  )
    return false
  navigate(false)
  return true
}
S.sceneHit = (layer: HTMLElement | null) => {
  if (layer === board && S.sceneFrame()) return null
  if (inside || !layer) return layer
  return layer.closest('[data-infinity]') || layer
}
S.enterScene = (layer: HTMLElement | null) => {
  if (inside || !layer?.closest('[data-infinity]')) return false
  navigate(true)
  return true
}
S.restartDemo = () => {
  if (!S.isDemo() || S.readonly) return
  S.closeAgent()
  renderMode(false)
  S.resetTemplate()
  navigate(true)
}
document.addEventListener('sigma:document', () => {
  if (!inspect.hidden) renderMode(false)
  inside = true
  sync()
  if (frame() && S.current === board) S.select(share())
})
document.addEventListener('sigma:refresh', sync)
if (!savedCopy && new URLSearchParams(location.search).get('scene') !== 'orbit')
  S.openShowcase()
else {
  sync()
  if (frame()) S.fit()
}
