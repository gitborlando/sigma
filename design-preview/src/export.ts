;(() => {
  const output = q('.export'),
    downloadButton = q('b', output),
    options = all('.export-options span')
  const check = q('svg', options[0])
  let format = 0,
    transparent = false,
    fileName = ''
  const presets = ['#ffffff', '#f1f3f8', '#e2e5ee', '#343644', '#171821']
  const canvasPanel = make(
    inspector,
    'sg-canvas',
    `<h3>画布</h3>
  <div class="sg-row">背景色<sg-color value="#f1f3f8" aria-label="画布背景色"></sg-color>
  <label class="sg-canvas-hex">Hex<input aria-label="画布 Hex" maxlength="9" spellcheck="false"></label></div>
  <div class="sg-swatches">${presets.map((hex) => `<button style="background:${hex}" aria-label="${hex}" data-tip="${hex}"></button>`).join('')}</div>
  <label class="sg-row">显示网格<sg-switch aria-label="显示网格"></sg-switch></label>
  <button class="sg-action">恢复默认背景</button>`,
    'section',
  )
  output.before(canvasPanel)
  const color = q('sg-color', canvasPanel),
    hex = q('input', canvasPanel),
    pattern = q('sg-switch', canvasPanel)
  const swatches = all('.sg-swatches button', canvasPanel)
  const byte = (n: number) => Math.round(n).toString(16).padStart(2, '0')
  const syncColor = () => {
    hex.value = color.value.slice(1).toUpperCase()
    swatches.forEach(
      (button, i) =>
        (button.ariaPressed = String(
          presets[i] === color.value && color.alpha === 100,
        )),
    )
  }
  const setBackground = (css: string) => {
    if (S.readonly) return
    surface.style.backgroundColor = css
    surface.classList.toggle('sg-custom', !!css)
    S.commit('设置画布背景')
  }
  color.oninput = () => {
    if (S.readonly) return
    surface.style.backgroundColor = color.value + byte(color.alpha * 2.55)
    surface.classList.add('sg-custom')
    syncColor()
  }
  color.onchange = () => setBackground(color.value + byte(color.alpha * 2.55))
  hex.onchange = () => {
    const value = hex.value.trim().replace(/^#/, '')
    if (!/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) {
      syncColor()
      return S.toast('请输入有效的 Hex 颜色')
    }
    setBackground('#' + value)
  }
  hex.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) hex.blur()
  }
  swatches.forEach((button, i) => (button.onclick = () => setBackground(presets[i])))
  q('.sg-action', canvasPanel).onclick = () => setBackground('')
  pattern.onchange = () => {
    if (!S.readonly) S.configureCanvas({ grid: pattern.checked })
  }
  document.addEventListener('sigma:draw', () => {
    const { grid } = S.canvasSettings()
    if (grid !== pattern.checked) pattern.checked = grid
  })

  const scope = make(
    output,
    'sg-export-scope',
    '<button>所选图层</button><button>当前页</button>',
  )
  q('h3', output).after(scope)
  const [selectionButton, pageButton] = all('button', scope)
  const selection = () =>
    S.selection().filter((layer) => layer !== board) as HTMLElement[]
  const visibleSelection = () =>
    selection().filter(
      (layer) =>
        layer.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        layer.offsetWidth &&
        layer.offsetHeight,
    )
  const exportText = (cn: string, en: string) => (S.lang === 'en' ? en : cn)
  const settings = q('h3 svg', output)
  const summary = make(output, 'export-summary')
  summary.dataset.user = ''
  downloadButton.before(summary)
  const project = make(
    output,
    'export-project',
    '<span>工程文件</span><button>当前页 HTML</button>',
  )
  project.insertBefore(options[3], q('button', project))
  q('button', project).onclick = S.savePage
  summary.before(project)
  const disclosure = make(q('h3', output), 'export-toggle', '', 'button')
  disclosure.append(q('h3', output).firstChild)
  q('h3', output).prepend(disclosure)
  disclosure.ariaExpanded = 'false'
  S.showExport = () => {
    S.closeAgent()
    disclosure.ariaExpanded = 'true'
    updateExport()
    output.scrollIntoView({ block: 'nearest' })
  }
  disclosure.onclick = () => {
    if (disclosure.ariaExpanded !== 'true') return S.showExport()
    disclosure.ariaExpanded = 'false'
  }
  let useSelection = false,
    selectedIds = ''
  const updateExport = () => {
    const layers = selection(),
      ids = layers.map((el) => el.dataset.id).join(',')
    if (ids !== selectedIds) {
      selectedIds = ids
      useSelection = !!ids
    }
    selectionButton.disabled = !layers.length
    selectionButton.ariaPressed = String(useSelection)
    pageButton.ariaPressed = String(!useSelection)
    const count = visibleSelection().length
    selectionButton.textContent =
      exportText('所选图层', 'Selection') + (layers.length ? ` (${count})` : '')
    pageButton.textContent = exportText('当前页', 'Current page')
    settings.ariaLabel = settings.dataset.tip = exportText(
      '导出设置',
      'Export settings',
    )
    const label = useSelection
      ? `${exportText('导出所选', 'Export selection')} (${count})`
      : exportText('导出当前页', 'Export page')
    disclosure.dataset.format = options[format].textContent.trim()
    downloadButton.lastChild.textContent = ' ' + label
    downloadButton.ariaLabel = downloadButton.dataset.tip = label
    options.forEach((el, i) => {
      el.classList.toggle('active', i === format)
      el.ariaPressed = String(i === format)
    })
    options[format].prepend(check)
    if (disclosure.ariaExpanded !== 'true') return
    if (useSelection && !count) {
      summary.textContent = exportText('没有可见图层', 'No visible layers')
      return
    }
    const { width, height } = exportBounds(useSelection ? visibleSelection() : [])
    const scale = format === 1 ? 2 : 1
    const dimensions =
      format === 3 ? '' : ` · ${width * scale} × ${height * scale} px`
    const background =
      transparent && format !== 3 ? exportText(' · 透明背景', ' · Transparent') : ''
    summary.textContent = downloadName() + dimensions + background
  }
  selectionButton.onclick = () => {
    useSelection = true
    updateExport()
  }
  document.addEventListener('sigma:language', updateExport)
  pageButton.onclick = () => {
    useSelection = false
    updateExport()
  }
  options.forEach((el, i) =>
    bind(el, el.textContent.trim(), () => {
      format = i
      updateExport()
    }),
  )
  document.addEventListener('sigma:refresh', () => {
    canvasPanel.hidden = !!S.current
    surface.classList.toggle('sg-custom', !!surface.style.backgroundColor)
    const rgba = surface.style.backgroundColor.match(/[\d.]+/g)?.map(Number)
    color.value = rgba ? '#' + rgba.slice(0, 3).map(byte).join('') : '#f1f3f8'
    color.alpha = Math.round((rgba?.[3] ?? 1) * 100)
    syncColor()
    updateExport()
  })
  const defaultName = () => {
    const layers = visibleSelection()
    if (!useSelection) return board.dataset.name
    return layers.length === 1
      ? layers[0].dataset.name
      : board.dataset.name + ' - ' + exportText('所选图层', 'Selection')
  }
  const downloadName = () =>
    (fileName || defaultName()) +
    (format === 1 ? '@2x' : '') +
    '.' +
    ['png', 'png', 'svg', 'json'][format]
  bind(settings, '导出设置', (e) => {
    const backgroundLabel = exportText('透明背景', 'Transparent background')
    const body = S.pop(
      e.currentTarget,
      settings.ariaLabel,
      `<form novalidate><label class="sg-row">${exportText('文件名', 'File name')}<input placeholder="${S.esc(defaultName())}" value="${S.esc(fileName)}"></label>
    <label class="sg-row">${backgroundLabel}<sg-switch aria-label="${backgroundLabel}" ${transparent ? 'checked' : ''}></sg-switch></label></form>`,
    )
    body.oninput = () => {
      fileName = q('input', body).value.trim()
      transparent = q('sg-switch', body).checked
      updateExport()
    }
    q('form', body).onsubmit = (event) => {
      event.preventDefault()
      S.close()
    }
  })

  const exportBounds = (roots: HTMLElement[]) => {
    const base = board.getBoundingClientRect()
    const rects = roots.map((layer) => layer.getBoundingClientRect())
    const left = roots.length
      ? Math.min(...rects.map((rect) => rect.left))
      : base.left
    const top = roots.length ? Math.min(...rects.map((rect) => rect.top)) : base.top
    const width = roots.length
      ? Math.round((Math.max(...rects.map((rect) => rect.right)) - left) / S.zoom)
      : board.offsetWidth
    const height = roots.length
      ? Math.round((Math.max(...rects.map((rect) => rect.bottom)) - top) / S.zoom)
      : board.offsetHeight
    return { left, top, width, height, rects }
  }
  // Freeze the selected roots at board coordinates without cloning unrelated siblings.
  const exportBoard = (roots: HTMLElement[]) => {
    roots.sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
    const { left, top, width, height, rects } = exportBounds(roots)
    if (!width || !height) throw new Error('Empty bounds')
    const copy = roots.length
      ? document.createElement('article')
      : board.cloneNode(true)
    if (roots.length) {
      Object.assign(copy.dataset, {
        kind: 'frame',
        name: defaultName(),
        id: 'selection',
      })
      roots.forEach((layer, i) => {
        const clone = layer.cloneNode(true) as HTMLElement,
          css = getComputedStyle(layer)
        for (const key of [
          'display',
          'align-items',
          'justify-content',
          'gap',
          'padding',
          'font',
          'letter-spacing',
          'line-height',
          'color',
          'background',
          'border-radius',
          'box-shadow',
          'white-space',
        ]) {
          clone.style.setProperty(key, css.getPropertyValue(key))
        }
        const x =
          (rects[i].left - left + rects[i].width / 2) / S.zoom -
          layer.offsetWidth / 2
        const y =
          (rects[i].top - top + rects[i].height / 2) / S.zoom -
          layer.offsetHeight / 2
        Object.assign(clone.style, {
          position: 'absolute',
          margin: '0',
          inset: 'auto',
          left: px(x),
          top: px(y),
          width: px(layer.offsetWidth),
          height: px(layer.offsetHeight),
        })
        copy.append(clone)
      })
    }
    delete copy.dataset.drawTool
    Object.assign(copy.style, {
      transform: 'none',
      width: px(width),
      height: px(height),
    })
    return { copy, width, height }
  }
  type Snapshot = ReturnType<typeof exportBoard>
  const toSVG = ({ copy, width, height }: Snapshot) => {
    if (transparent) copy.style.background = 'transparent'
    const css = all('head style')
      .map((sheet) => sheet.textContent)
      .join('\n')
    const markup = new XMLSerializer().serializeToString(copy)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>${S.esc(css)}</style>${markup}</div></foreignObject></svg>`
  }
  const toPNG = async (snapshot: Snapshot, scale: number) => {
    const img = new Image()
    img.src =
      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(toSVG(snapshot))
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) =>
        blob ? resolve(blob) : reject(new Error('PNG encoding failed')),
      ),
    )
  }

  const toJSON = ({ copy, width, height }: Snapshot) => {
    const originals = new Map(S.nodes().map((layer) => [layer.dataset.id, layer]))
    const layers = [copy, ...all('[data-id]', copy)].map((layer) => {
      const original = originals.get(layer.dataset.id)
      const bounds =
        layer === copy ? { x: 0, y: 0, w: width, h: height } : S.box(original)
      const text = [...layer.childNodes]
        .map((node) => {
          if (node.nodeName === 'BR') return '\n'
          return node.nodeType === Node.TEXT_NODE ? node.textContent : ''
        })
        .join('')
      return {
        ...layer.dataset,
        ...bounds,
        style: layer.style.cssText,
        hidden: layer.hidden,
        parent: layer.parentElement?.dataset.id,
        text,
      }
    })
    return new Blob(
      [
        JSON.stringify(
          {
            name: copy.dataset.name,
            layers,
            html: copy.outerHTML,
            color: surface.style.backgroundColor,
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    )
  }
  S.exportAs = async (index: number) => {
    format = index
    updateExport()
    const roots = useSelection ? visibleSelection() : []
    if (useSelection && !roots.length)
      return S.toast(
        exportText(
          '所选图层均不可见，请先显示图层',
          'No visible layers selected. Show a layer first.',
        ),
      )
    const name = downloadName()
    try {
      const snapshot = exportBoard(roots)
      let blob: Blob
      if (index === 3) blob = toJSON(snapshot)
      else if (index === 2)
        blob = new Blob([toSVG(snapshot)], { type: 'image/svg+xml' })
      else blob = await toPNG(snapshot, index + 1)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    } catch (error) {
      console.error(error)
      S.toast(
        exportText(
          '无法导出，请检查图层是否可见和画框尺寸',
          'Unable to export. Check visibility and frame size.',
        ),
      )
    }
  }
  bind(downloadButton, '导出当前页', () => S.exportAs(format))

  type Layer = {
    id: string
    kind: string
    name: string
    style: string
    x: number
    y: number
    w: number
    h: number
    parent?: string
    text?: string
    locked?: string
    hidden?: boolean
    paint?: string
  }
  const kinds = new Set(
    'frame group component text image vector rectangle rect circle ellipse line pen pencil triangle polygon star diamond round'.split(
      ' ',
    ),
  )
  const safeStyle =
    /^(?:left|top|right|bottom|width|height|z-index|display|opacity|overflow-[xy]|transform|rotate|scale|transform-origin|mix-blend-mode|clip-path|box-shadow|filter|backdrop-filter|color|font-(?:family|size|weight|style)|line-height|letter-spacing|text-align|white-space(?:-collapse)?|text-wrap-mode|align-items|justify-content|row-gap|column-gap|(?:padding|margin)-(?:left|right|top|bottom)|border-(?:[a-z-]+-)?(?:radius|color|width|style)|background-(?:color|position-[xy]|repeat|size|clip|origin|image))$/
  const copyStyle = (layer: HTMLElement, css: string) => {
    const parsed = document.createElement('div').style
    parsed.cssText = css
    for (const key of parsed) {
      if (!safeStyle.test(key)) continue
      const value = parsed.getPropertyValue(key)
      if (/\\|var\(|attr\(|image-set\(|[<>]/i.test(value)) continue
      if (/url\(/i.test(value)) {
        if (
          key !== 'background-image' ||
          !/^url\("data:image\/[\w.+-]+(?:;base64)?,[\w%+./=!*'()~-]+"\)$/i.test(
            value,
          )
        )
          continue
        if (['pen', 'line', 'pencil'].includes(layer.dataset.kind!)) {
          const encoded = value.match(/^url\("data:image\/svg\+xml,([^"]+)"\)$/)?.[1]
          if (
            !encoded ||
            !/^<svg\b[^>]*><path [^<>]+\/><\/svg>$/.test(decodeURIComponent(encoded))
          )
            continue
        }
      }
      layer.style.setProperty(key, value)
    }
    if (parsed.position === 'absolute' || parsed.position === 'relative')
      layer.style.position = parsed.position
  }

  // Only use the legacy snapshot as a source of text, known template classes and inert images.
  // Never adopt its nodes, arbitrary attributes or event handlers into the editor.
  const legacyParts = (html: string) => {
    const parts = new Map<string, Element>()
    if (!html) return parts
    const svgTags =
      'svg path g circle defs linearGradient radialGradient ellipse stop rect line'.split(
        ' ',
      )
    const elements = [
      'html',
      'body',
      'article',
      'div',
      'nav',
      'h1',
      'p',
      'b',
      'span',
      's',
      'br',
      ...svgTags.map((name) => ({ name, namespace: 'http://www.w3.org/2000/svg' })),
    ]
    const attributes =
      'data-id class viewBox height width fill stroke stroke-width cx cy rx ry transform stroke-linecap stroke-linejoin d id x1 x2 y1 y2 offset stop-color stop-opacity opacity fill-rule fill-opacity stroke-opacity r preserveAspectRatio stroke-dasharray'.split(
        ' ',
      )
    const doc = Document.parseHTML(html, { sanitizer: { elements, attributes } })
    for (const part of doc.querySelectorAll('[data-id]'))
      parts.set(part.getAttribute('data-id')!, part)
    return parts
  }
  const copyText = (layer: HTMLElement, part: Element) => {
    for (const child of part.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) layer.append(child.textContent!)
      if (!(child instanceof Element) || child.hasAttribute('data-id')) continue
      if (child.localName === 'svg') {
        const image = document.createElement('span')
        const src = encodeURIComponent(new XMLSerializer().serializeToString(child))
        image.style.background = `url("data:image/svg+xml,${src}") center/contain no-repeat`
        image.style.display = 'inline-block'
        image.style.width =
          child.getAttribute('width') === '100%'
            ? '100%'
            : px(Number(child.getAttribute('width')))
        image.style.height =
          child.getAttribute('height') === '100%'
            ? '100%'
            : px(Number(child.getAttribute('height')))
        layer.append(image)
        continue
      }
      if (!['br', 'span', 's', 'p'].includes(child.localName)) continue
      const text = document.createElement(child.localName)
      copyText(text, child)
      layer.append(text)
    }
  }
  const makeLayer = (entry: Layer, part?: Element) => {
    const tag =
      part && ['nav', 'h1', 'b', 'p'].includes(part.localName)
        ? part.localName
        : 'div'
    const layer = document.createElement(tag)
    const template = [
      'hero-copy',
      'beta',
      'activity',
      'sculpture',
      'caption',
      'number',
      'sg-bg',
    ].find((name) => part?.classList.contains(name))
    layer.className = template || 'sg-node'
    Object.assign(layer.dataset, { id: S.uid(), name: entry.name, kind: entry.kind })
    if (entry.locked === 'true') layer.dataset.locked = 'true'
    layer.hidden = entry.hidden === true
    if (!part) {
      Object.assign(layer.style, {
        position: 'absolute',
        left: px(entry.x),
        top: px(entry.y),
        width: px(entry.w),
        height: px(entry.h),
        whiteSpace: 'pre-wrap',
      })
      layer.textContent = entry.text ?? ''
    } else if (entry.kind !== 'frame' || part.localName !== 'article')
      copyText(layer, part)
    copyStyle(layer, entry.style)
    if (entry.paint && ['line', 'pen', 'pencil'].includes(entry.kind))
      S.restoreVector(layer, entry.paint)
    return layer
  }
  const readProject = (source: string) => {
    const project = JSON.parse(source),
      layers: Layer[] = project.layers
    if (
      typeof project.name !== 'string' ||
      !Array.isArray(layers) ||
      layers[0]?.kind !== 'frame'
    )
      throw new Error('Invalid project')
    const first = layers[0]
    if (first.w <= 0 || first.h <= 0 || first.w > 32768 || first.h > 32768)
      throw new Error('Invalid dimensions')
    const parts = legacyParts(project.html)
    const byId = new Map<string, HTMLElement>()
    for (const entry of layers) {
      if (
        !kinds.has(entry.kind) ||
        typeof entry.name !== 'string' ||
        typeof entry.id !== 'string' ||
        byId.has(entry.id) ||
        typeof entry.style !== 'string'
      )
        throw new Error('Invalid layer')
      if (![entry.x, entry.y, entry.w, entry.h].every(Number.isFinite))
        throw new Error('Invalid geometry')
      const part = parts.get(entry.id)
      const layer = makeLayer(entry, part)
      if (entry !== first) {
        const parentId =
          entry.parent ??
          part?.parentElement?.closest('[data-id]')?.getAttribute('data-id') ??
          first.id
        const parent = byId.get(parentId)
        if (!parent) throw new Error('Invalid parent')
        parent.append(layer)
      }
      byId.set(entry.id, layer)
    }
    const root = byId.get(first.id)!
    return () =>
      S.newPage(project.name, () => {
        board.dataset.id = root.dataset.id
        board.style.cssText = root.style.cssText
        Object.assign(board.style, {
          position: 'relative',
          inset: 'auto',
          transform: '',
          width: px(first.w),
          height: px(first.h),
          overflow: 'hidden',
        })
        board.replaceChildren(...root.childNodes)
        if (typeof project.color === 'string')
          surface.style.backgroundColor = project.color
      })
  }
  S.importJSON = () => {
    if (S.readonly) return
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      let openProject
      try {
        openProject = readProject(await file.text())
      } catch {
        return S.toast('无法导入，请选择 Sigma 导出的工程 JSON')
      }
      if (S.readonly || document.body.classList.contains('sg-workspace')) return
      openProject()
      S.toast('已导入到新页面')
    }
    input.click()
  }
})()
