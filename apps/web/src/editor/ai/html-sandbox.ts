export const sandboxWidth = 1600
export const sandboxHeight = 2400
export const sandboxFont =
  "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"

const visualTags = new Set(
  'a article aside b blockquote br button code dd div dl dt em fieldset footer form h1 h2 h3 h4 h5 h6 header hr i input label legend li main nav ol p pre section small span strong table tbody td th thead tr ul'.split(
    ' ',
  ),
)

export const sanitizeSandboxHtml = (rawHtml: string) => {
  const fragment = document.createElement('template')
  fragment.innerHTML = rawHtml
  const styles = [...fragment.content.querySelectorAll('style')].map((style) => {
    style.remove()
    return style.textContent
  })

  for (const element of fragment.content.querySelectorAll('*')) {
    if (
      !visualTags.has(element.localName) ||
      element.namespaceURI !== 'http://www.w3.org/1999/xhtml'
    ) {
      element.remove()
      continue
    }
    for (const { name } of [...element.attributes])
      if (
        !/^(?:class|id|style|data-name|data-summary|dir|lang|colspan|rowspan|placeholder|value|type)$/.test(
          name,
        )
      )
        element.removeAttribute(name)
  }
  return { css: styles.join('\n'), html: fragment.innerHTML }
}

export const createSandboxDocumentHtml = () => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<style>
:root { --font-sans: ${sandboxFont}; font-family: var(--font-sans); }
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; overflow: hidden; }
button, input { font: inherit; }
</style><style id="sigma-ai-style"></style></head>
<body><div id="sigma-ai-root"></div></body></html>`

export const updateSandboxDocument = (doc: Document, rawHtml: string) => {
  const root = doc.getElementById('sigma-ai-root')
  const style = doc.getElementById('sigma-ai-style')
  if (!root || !style) return

  const sanitized = sanitizeSandboxHtml(rawHtml)
  style.textContent = sanitized.css
  root.innerHTML = sanitized.html
  return root
}

export class HtmlSandbox {
  private readonly iframe = document.createElement('iframe')
  readonly ready: Promise<void>
  private finishLoad?: () => void

  constructor() {
    const iframe = this.iframe
    iframe.setAttribute('sandbox', 'allow-same-origin')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.tabIndex = -1
    iframe.style.cssText = `position: fixed; left: -99999px; visibility: hidden;
      pointer-events: none; border: 0; width: ${sandboxWidth}px; height: ${sandboxHeight}px;`
    this.ready = new Promise((resolve) => {
      this.finishLoad = () => resolve()
      iframe.addEventListener('load', this.finishLoad, { once: true })
    })
    iframe.srcdoc = createSandboxDocumentHtml()
    document.body.append(iframe)
  }

  get root() {
    return this.iframe.contentDocument?.getElementById('sigma-ai-root')
  }

  render(html: string) {
    const doc = this.iframe.contentDocument
    if (!doc) return
    const root = updateSandboxDocument(doc, html)
    root?.getBoundingClientRect()
  }

  dispose() {
    if (this.finishLoad) this.iframe.removeEventListener('load', this.finishLoad)
    this.iframe.remove()
    this.finishLoad?.()
    this.finishLoad = undefined
  }
}
