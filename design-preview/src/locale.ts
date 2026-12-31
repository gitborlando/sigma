const editor = document.querySelector('.surface')
const locale = document.createElement('button')
locale.className = 'locale'
locale.type = 'button'
if (!editor) document.querySelector('.index')!.append(locale)
const attributes = ['aria-label', 'data-tip', 'placeholder', 'aria-valuetext']
const ignore =
  'article,script,style,svg *,[contenteditable],.nv-label,.document strong,.tm-badge,.ag-prompt,.wh,.frame-name,.sg-grid,.sg-ruler,.locale,[data-user],.wh-delete,.tm-conflict strong,.sg-tooltip,[role=option]'
const originals = new WeakMap<
  Node,
  Map<string, { source: string; result: string }>
>()
S.sourceLabel = (control: Element) =>
  originals.get(control)?.get('aria-label')?.source ?? control.ariaLabel
const localize = (node: Node, field: string, raw: string) => {
  const previous = originals.get(node)?.get(field)
  const source = previous?.result === raw ? previous.source : raw
  if (!/[\u4e00-\u9fff]/.test(source)) return
  const result = source.replace(source.trim(), () => window.localized(source.trim()))
  if (raw === result) return
  if (!originals.has(node)) originals.set(node, new Map())
  originals.get(node)!.set(field, { source, result })
  if (field) (node as Element).setAttribute(field, result)
  else node.nodeValue = result
}
const translate = (node: Node) => {
  if (node instanceof Text) {
    if (node.parentElement?.matches('sg-option,textarea')) return
    localize(node, '', node.data)
    return
  }
  if (!(node instanceof Element) || node.matches(ignore)) return
  for (const field of attributes) {
    const label = node.getAttribute(field)
    if (!label || node.matches('.layer,[data-named-panel]')) continue
    localize(node, field, label)
  }
  if (node.matches('sg-select,svg')) return
  for (const child of node.childNodes) translate(child)
}
const observer = new MutationObserver((changes) => {
  for (const change of changes) {
    const owner =
      change.target instanceof Element ? change.target : change.target.parentElement
    if (!owner?.isConnected || owner.closest(ignore)) continue
    if (change.type === 'childList') {
      for (const added of change.addedNodes) if (added.isConnected) translate(added)
    } else if (change.attributeName) {
      const label = owner.getAttribute(change.attributeName)
      if (label && !owner.matches('.layer,[data-named-panel]'))
        localize(owner, change.attributeName, label)
    } else translate(change.target)
  }
})
S.setLanguage = (lang: string) => {
  S.lang = lang
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
  if (editor)
    document.title = lang === 'en' ? 'Sigma ∞ · Editor' : 'Sigma ∞ · 编辑器'
  locale.textContent = lang === 'en' ? 'EN' : '中'
  locale.ariaLabel = locale.dataset.tip =
    lang === 'en' ? 'Switch to Chinese · 简体中文' : '切换至英语 · English'
  S.dismissControls()
  document.dispatchEvent(new CustomEvent('sigma:language', { detail: lang }))
  translate(document.body)
  for (const control of document.querySelectorAll('sg-select')) control.render()
  const search = document.querySelector<HTMLInputElement>(
    '.navigator input[type=search]',
  )
  if (search) {
    const hint = document.querySelector('.nv-assets') ? '搜索资源' : '搜索图层'
    search.placeholder = search.ariaLabel =
      lang === 'en' ? window.english(hint) : hint
  }
  const link = document.querySelector<HTMLAnchorElement>('.editor-link')
  if (link) link.search = '?lang=' + lang
}
locale.onclick = () => S.setLanguage(S.lang === 'en' ? 'zh' : 'en')
S.setLanguage(
  new URLSearchParams(location.search).get('lang') === 'zh' ? 'zh' : 'en',
)
observer.observe(document.body, {
  childList: true,
  characterData: true,
  subtree: true,
  attributeFilter: attributes,
})
