const selection = document.querySelector<HTMLElement>('.inspector .selection')!
const layout = document.querySelector<HTMLElement>('.inspector .layout')!
const typography = document.createElement('section')
const shape = document.createElement('section')
shape.className = 'extra-geom geom-shape'
typography.className = 'extra-geom'
layout.after(shape, typography)

const icon = (name: string) => document.querySelector(`.lucide-${name}`)!.outerHTML
const frame = selection.querySelector('.lucide-frame')!.outerHTML
const corner = layout.querySelectorAll('.field em')[5].innerHTML
const button = (action: string, label: string, content: string) =>
  `<button type="button" class="geom-btn" data-geom="${action}" data-tip="${label}" aria-label="${label}">${content}</button>`
const field = (key: string, label: string, prefix: string, suffix = '') =>
  `<label class="field geom-field" data-tip="${label}"><em>${prefix}</em><input type="number" step="any" aria-label="${label}" data-geom-field="${key}">${suffix}</label>`
const dropdown = (key: string, label: string) =>
  `<sg-select class="geom-select" data-tip="${label}" name="${key}" data-geom-field="${key}" aria-label="${label}"></sg-select>`
const glyph = (path: string) =>
  `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
const alignNames = [
  '左对齐',
  '水平居中',
  '右对齐',
  '顶部对齐',
  '垂直居中',
  '底部对齐',
  '水平等距分布',
  '垂直等距分布',
]
const alignButtons = Array.from(
  selection.querySelectorAll('.alignment svg'),
  (svg, index) =>
    (index === 3 ? '<i></i>' : '') +
    button(`align-${index}`, alignNames[index], svg.outerHTML),
)
alignButtons.push(
  '<i></i>',
  button('align-6', alignNames[6], glyph('M2 2v12M14 2v12M6 4h4v8H6z')),
  button('align-7', alignNames[7], glyph('M2 2h12M2 14h12M4 6h8v4H4z')),
)
const labels: Record<string, string> = {
  frame: '画框',
  text: '文本',
  group: '编组',
  image: '图片',
  rectangle: '矩形',
  ellipse: '椭圆',
  circle: '圆形',
  line: '线条',
  path: '路径',
  vector: '矢量',
  component: '组件',
  star: '星形',
  polygon: '多边形',
  triangle: '三角形',
}

Object.assign(labels, {
  rect: '矩形',
  round: '圆角矩形',
  diamond: '菱形',
  pen: '钢笔路径',
  pencil: '铅笔路径',
  Mixed: '混合',
  component: '单个组件',
})
selection.innerHTML = `<h3>${button('layers', '选择图层', `<span class="geom-kind"></span>${icon('chevron-down')}`)}<span class="grow"></span>${button('more', '更多操作', icon('ellipsis'))}</h3>
  <div class="alignment">${alignButtons.join('')}</div>
  <div class="geom-groups">${button('group', '编组', '编组')}${button('frame', '创建画板', '创建画板')}${button('ungroup', '解组', '解组')}</div>`
layout.innerHTML = `<h3>布局<span class="grow"></span>${button('flip-x', '水平翻转', icon('flip-horizontal'))}${button('flip-y', '垂直翻转', icon('flip-vertical'))}</h3>
  <div class="matrix">${field('x', 'X 坐标', 'X')}${field('y', 'Y 坐标', 'Y')}
  <div class="geom-size">${field('w', '宽度', 'W')}${button('ratio', '锁定宽高比', icon('link-2'))}${field('h', '高度', 'H')}</div>
  ${field('rotate', '旋转角度', icon('rotate-cw'), '<small>°</small>')}
  <div class="geom-radius">${field('radius', '圆角', corner)}${button('corners', '独立圆角', icon('scan'))}</div></div>
  <div class="clipping"><sg-switch aria-label="裁剪内容" data-tip="裁剪内容"></sg-switch>裁剪内容<small hidden>混合</small></div>`
shape.innerHTML = `<h3></h3><div class="geom-params">
  ${field('startAngle', '起始角', '起始角', '<small>°</small>')}${field('sweepAngle', '扫描角', '扫描角', '<small>°</small>')}
  ${field('sides', '边数', '边数')}${field('innerRatio', '内径比', '内径比', '<small>%</small>')}</div>`

const textAlign = ['left', 'center', 'right', 'justify']
const alignPaths = [
  'M2 3h12M2 6.5h8M2 10h12M2 13.5h6',
  'M2 3h12M4 6.5h8M2 10h12M5 13.5h6',
  'M2 3h12M6 6.5h8M2 10h12M8 13.5h6',
  'M2 3h12M2 6.5h12M2 10h12M2 13.5h12',
]
const vertical = ['start', 'center', 'end']
const verticalPaths = [
  'M2 2h12M4 5h8M4 8h8',
  'M2 8h12M4 5h8M4 11h8',
  'M2 14h12M4 11h8M4 8h8',
]
typography.innerHTML = `<h3>文本<span class="grow"></span><button type="button" class="geom-btn" aria-label="更多排版" data-tip="更多排版" aria-expanded="false">${icon('ellipsis')}</button></h3><div class="geom-type">${dropdown('fontFamily', '字体')}
  ${dropdown('fontWeight', '字重')}${field('fontSize', '字号', 'T')}${dropdown('textTransform', '大小写')}
  ${field('letterSpacing', '字距 (px)', '↔')}<div class="geom-line">${field('lineHeight', '行高 (px)', glyph('M2 2h12M2 14h12M8 4v8M6 6l2-2 2 2M6 10l2 2 2-2'))}${button('auto-line', '自动行高', '自动')}</div>
  <div class="geom-strip">${textAlign.map((name, index) => button(name, ['文本左对齐', '文本居中', '文本右对齐', '两端对齐'][index], glyph(alignPaths[index]))).join('')}</div>
  <div class="geom-strip">${vertical.map((name, index) => button(`vertical-${name}`, alignNames[index + 3], glyph(verticalPaths[index]))).join('')}</div>
  <div class="geom-strip">${button('italic', '斜体', '<strong>I</strong>')}${button('underline', '下划线', '<u>U</u>')}${button('line-through', '删除线', '<del>S</del>')}</div></div>`

const expandText = typography.querySelector('button')!
const saveText = document.createElement('button')
saveText.className = 'geom-btn'
saveText.ariaLabel = saveText.dataset.tip = '保存样式'
saveText.innerHTML = icon('diamond')
saveText.onclick = () => S.saveTextStyle()
expandText.before(saveText)
expandText.classList.add('type-toggle')
expandText.onclick = () => {
  expandText.ariaExpanded = String(expandText.ariaExpanded !== 'true')
}
const panel = selection.closest('.inspector')!
const kind = selection.querySelector<HTMLElement>('.geom-kind')!
const clip = layout.querySelector<HTMLElement & { checked: boolean }>('sg-switch')!
type GeomInput = HTMLInputElement | (HTMLElement & { value: string })
const fields = Object.fromEntries(
  Array.from(panel.querySelectorAll<GeomInput>('[data-geom-field]'), (input) => [
    input.dataset.geomField!,
    input,
  ]),
)
const buttons = Object.fromEntries(
  Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-geom]'), (control) => [
    control.dataset.geom!,
    control,
  ]),
)
const common = <T>(values: T[]) =>
  values.every((value) => value === values[0]) ? values[0] : undefined
const active = (key: string, states: boolean[]) =>
  buttons[key].setAttribute('aria-pressed', String(common(states) ?? 'mixed'))
const editable = (layers: HTMLElement[]) =>
  layers.length > 0 && !S.readonly && !layers.some((layer) => S.locked(layer))
const display = (number: number) => String(Math.round(number * 100) / 100)
const radii = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
] as const
const fonts = {
  Inter: 'Inter',
  DM: 'DM Sans',
  'Microsoft YaHei': '微软雅黑',
  SimSun: '宋体',
  KaiTi: '楷体',
  Arial: 'Arial',
  Georgia: 'Georgia',
  'Times New Roman': 'Times New Roman',
  'Courier New': 'Courier New',
  'system-ui': '系统默认',
  monospace: '等宽字体',
}
const weightNames = [
  'Thin / 极细',
  'ExtraLight / 特细',
  'Light / 细体',
  'Regular / 常规',
  'Medium / 中等',
  'SemiBold / 半粗',
  'Bold / 粗体',
  'ExtraBold / 特粗',
  'Black / 黑体',
]
const weightLabel = (value: string) =>
  `${value} ${weightNames[Math.max(0, Math.min(8, Math.round(Number(value) / 100) - 1))]}`
const weights = Object.fromEntries(
  [100, 200, 300, 400, 500, 600, 700, 720, 745, 800, 900].map((weight) => [
    weight,
    weightLabel(String(weight)),
  ]),
)
const transforms = {
  none: '原始大小写',
  uppercase: '全部大写',
  lowercase: '全部小写',
  capitalize: '首字母大写',
}
const setOptions = (
  key: string,
  options: Record<string, string>,
  values: string[],
) => {
  const select = fields[key]
  const current = common(values) ?? 'Mixed'
  if (select.value === current && select.dataset.rendered === current) return
  const entries = Object.entries(options)
  if (!Object.hasOwn(options, current)) {
    const label =
      current !== 'Mixed' && key === 'fontWeight' ? weightLabel(current) : current
    entries.unshift([current, current === 'Mixed' ? '混合' : label])
  }
  select.innerHTML = entries
    .map(
      ([value, label]) =>
        `<sg-option value="${S.esc(value)}"${value === 'Mixed' ? ' disabled' : ''}>${S.esc(label)}</sg-option>`,
    )
    .join('')
  select.dataset.rendered = current
  select.value = current
}

const showNumbers = (input: GeomInput, values: string[]) => {
  const value = common(values)
  input.value = value ?? ''
  const placeholder = input.dataset.geomField === 'lineHeight' ? '自动' : ''
  input.setAttribute('placeholder', value === undefined ? '混合' : placeholder)
}
const refreshText = (styles: CSSStyleDeclaration[]) => {
  saveText.hidden = styles.length !== 1
  setOptions(
    'fontFamily',
    fonts,
    styles.map((style) => style.fontFamily.split(',')[0].trim().replaceAll('"', '')),
  )
  setOptions(
    'fontWeight',
    weights,
    styles.map((style) => style.fontWeight),
  )
  setOptions(
    'textTransform',
    transforms,
    styles.map((style) => style.textTransform),
  )
  showNumbers(
    fields.fontSize,
    styles.map((style) => display(parseFloat(style.fontSize))),
  )
  showNumbers(
    fields.lineHeight,
    styles.map((style) =>
      style.lineHeight === 'normal' ? '' : display(parseFloat(style.lineHeight)),
    ),
  )
  showNumbers(
    fields.letterSpacing,
    styles.map((style) =>
      style.letterSpacing === 'normal'
        ? '0'
        : display(parseFloat(style.letterSpacing)),
    ),
  )

  const horizontal = styles.map(
    (style) =>
      (({ start: 'left', end: 'right' }) as Record<string, string>)[
        style.textAlign
      ] || style.textAlign,
  )
  const positions = styles.map((style) => {
    const alignment = style.display.includes('flex')
      ? style.alignItems
      : style.alignContent
    return alignment === 'normal' ? 'start' : alignment.replace('flex-', '')
  })
  textAlign.forEach((name) =>
    active(
      name,
      horizontal.map((position) => position === name),
    ),
  )
  vertical.forEach((name) =>
    active(
      `vertical-${name}`,
      positions.map((position) => position === name),
    ),
  )
  active(
    'italic',
    styles.map((style) => style.fontStyle !== 'normal'),
  )
  active(
    'auto-line',
    styles.map((style) => style.lineHeight === 'normal'),
  )
  for (const line of ['underline', 'line-through'])
    active(
      line,
      styles.map((style) => style.textDecorationLine.includes(line)),
    )
}

const isEllipse = (el: HTMLElement) =>
  ['ellipse', 'circle'].includes(el.dataset.kind!)
const isPolygon = (el: HTMLElement) => ['star', 'polygon'].includes(el.dataset.kind!)
const shapeValue = (el: HTMLElement, key: string) => {
  const defaults: Record<string, number> = {
    startAngle: 0,
    sweepAngle: 360,
    sides: 5,
    innerRatio: 50,
  }
  if (isEllipse(el)) defaults.innerRatio = 0
  if (el.dataset.kind === 'polygon')
    Object.assign(defaults, { sides: 6, innerRatio: 100 })
  return Number(el.dataset[key] ?? defaults[key])
}
const point = (degrees: number, radius: number) => {
  const angle = (degrees * Math.PI) / 180
  return `${display(50 + radius * Math.cos(angle))}% ${display(50 + radius * Math.sin(angle))}%`
}
const ellipseClip = (el: HTMLElement, inner: number) => {
  const start = shapeValue(el, 'startAngle'),
    sweep = shapeValue(el, 'sweepAngle')
  const middle = start + sweep / 2,
    end = start + sweep
  const arc = (angle: number, radius: number, clockwise: boolean) =>
    `arc to ${point(angle, radius)} of ${radius}% ${radius}% ${clockwise ? 'cw' : 'ccw'}`
  const outer = [arc(middle, 50, sweep > 0), arc(end, 50, sweep > 0)]
  const hole = inner
    ? [
        `line to ${point(end, inner)}`,
        arc(middle, inner, sweep < 0),
        arc(start, inner, sweep < 0),
      ]
    : ['line to 50% 50%']
  return `shape(from ${point(start, 50)}, ${[...outer, ...hole, 'close'].join(', ')})`
}
const polygonClip = (el: HTMLElement, inner: number) => {
  const sides = shapeValue(el, 'sides')
  // A regular polygon's side midpoint lies on the apothem, not the circumcircle.
  const inset =
    el.dataset.kind === 'polygon' ? inner * Math.cos(Math.PI / sides) : inner
  const points = Array.from({ length: sides * 2 }, (_, index) =>
    point((index * 180) / sides - 90, index % 2 ? inset : 50),
  )
  return `polygon(${points.join(',')})`
}
const refreshShape = (layers: HTMLElement[]) => {
  const ellipse = layers.every(isEllipse)
  shape.hidden = !ellipse && !layers.every(isPolygon)
  if (shape.hidden) return
  const type = common(layers.map((layer) => layer.dataset.kind!))
  shape.querySelector('h3')!.textContent = type ? labels[type] : '图形'
  for (const key of ['startAngle', 'sweepAngle', 'sides', 'innerRatio']) {
    fields[key].parentElement!.hidden =
      key !== 'innerRatio' && (key === 'sides') === ellipse
    showNumbers(
      fields[key],
      layers.map((layer) => display(shapeValue(layer, key))),
    )
  }
}

const scales = (el: HTMLElement) => {
  if (!el.style.scale || el.style.scale === 'none') return [1, 1]
  const [x, y = x] = el.style.scale.split(' ').map(Number)
  return [x, y]
}
const rotation = (style: CSSStyleDeclaration) =>
  style.rotate === 'none' ? 0 : parseFloat(style.rotate)
const refreshAccess = (layers: HTMLElement[]) => {
  const disabled = !editable(layers)
  for (const section of [layout, typography, shape]) section.inert = disabled
  for (const control of [...Object.values(fields), clip])
    control.toggleAttribute('disabled', disabled)
  for (const [action, control] of Object.entries(buttons)) {
    control.disabled = disabled && !['layers', 'more'].includes(action)
  }
  buttons['align-6'].disabled = buttons['align-7'].disabled =
    disabled || layers.length < 3
  buttons['align-6'].hidden = buttons['align-7'].hidden = layers.length < 3
  buttons['align-6'].previousElementSibling!.toggleAttribute(
    'hidden',
    layers.length < 3,
  )
  for (let i = 0; i < 6; i++) {
    const reference = layers.length > 1 ? '选区' : '父级'
    buttons[`align-${i}`].dataset.tip = `${alignNames[i]} · ${reference}`
  }
  selection.querySelector<HTMLElement>('.geom-groups')!.hidden =
    layers.includes(S.board) || layers.length === 1
  layout.querySelector<HTMLElement>('.clipping')!.hidden = !layers.every((layer) =>
    ['frame', 'group', 'component'].includes(layer.dataset.kind!),
  )
  buttons.ungroup.hidden = !layers.some(
    (layer) =>
      ['frame', 'group'].includes(layer.dataset.kind!) &&
      layer.querySelector(':scope > [data-id]'),
  )
}
const refresh = () => {
  const layers: HTMLElement[] = S.selection()
  refreshAccess(layers)
  typography.hidden =
    !layers.length || !layers.every((layer) => layer.dataset.kind === 'text')
  shape.hidden = true
  if (!layers.length) return

  const type =
    common(layers.map((layer) => layer.dataset.kind || 'frame')) || 'Mixed'
  const symbol =
    type === 'frame'
      ? frame
      : glyph(
          (
            {
              text: 'M2 5V2h12v3M8 2v12M5 14h6',
              image: 'M2 2h12v12H2zM2 12l4-4 2 2 3-3 3 3M5 5h.5',
              group: 'M2 2h8v8H2zM6 10v4h8V6h-4',
            } as Record<string, string>
          )[type] || 'M2 2h12v12H2z',
        )
  const count = layers.length > 1 ? ` × ${layers.length}` : ''
  kind.innerHTML = symbol + S.esc(labels[type] || type) + count
  const boxes = layers.map((layer) => S.box(layer))
  for (const key of ['x', 'y', 'w', 'h'])
    showNumbers(
      fields[key],
      boxes.map((box) => display(box[key])),
    )
  const styles = layers.map((layer) => getComputedStyle(layer))
  showNumbers(
    fields.rotate,
    styles.map((style) => display(rotation(style))),
  )
  showNumbers(
    fields.radius,
    styles.flatMap((style) => radii.map((key) => display(parseFloat(style[key])))),
  )
  active(
    'corners',
    styles.map((style) =>
      radii.some((key) => style[key] !== style.borderTopLeftRadius),
    ),
  )
  active(
    'ratio',
    layers.map((layer) => layer.dataset.geomRatio === 'true'),
  )
  active(
    'flip-x',
    layers.map((layer) => scales(layer)[0] < 0),
  )
  active(
    'flip-y',
    layers.map((layer) => scales(layer)[1] < 0),
  )
  const clipped = common(
    styles.map((style) => ['hidden', 'clip'].includes(style.overflowX)),
  )
  clip.checked = clipped === true
  layout
    .querySelector('.clipping small')!
    .toggleAttribute('hidden', clipped !== undefined)
  refreshShape(layers)
  if (!typography.hidden) refreshText(styles)
}

const setNumber = (el: HTMLElement, key: string, number: number) => {
  if (['x', 'y', 'w', 'h'].includes(key)) {
    const patch = { [key]: number }
    if ((key === 'w' || key === 'h') && el.dataset.geomRatio === 'true') {
      const { w, h } = S.box(el)
      if (key === 'w' && w) patch.h = (number * h) / w
      if (key === 'h' && h) patch.w = (number * w) / h
    }
    S.setBox(el, patch)
  } else if (['sides', 'innerRatio', 'startAngle', 'sweepAngle'].includes(key)) {
    el.dataset[key] = String(number)
    const inner = shapeValue(el, 'innerRatio') / 2
    el.style.clipPath = isEllipse(el)
      ? ellipseClip(el, inner)
      : polygonClip(el, inner)
  } else if (key === 'rotate') el.style.rotate = `${number}deg`
  else if (key === 'radius') el.style.borderRadius = `${number}px`
  else
    el.style.setProperty(
      key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
      `${number}px`,
    )
}

const bindNumber = (
  input: HTMLInputElement,
  key: string,
  corners?: HTMLElement[],
) => {
  if (['w', 'h', 'fontSize', 'lineHeight'].includes(key)) input.min = '0.01'
  if (key === 'radius' || key.endsWith('Radius')) input.min = '0'
  if (key === 'sides') Object.assign(input, { min: '3', max: '100', step: '1' })
  if (key === 'innerRatio') Object.assign(input, { min: '0', max: '100' })
  if (key === 'sweepAngle') Object.assign(input, { min: '-360', max: '360' })
  if (['x', 'y', 'w', 'h', 'rotate', 'radius', ...radii].includes(key)) {
    let before: {
      layer: HTMLElement
      style: string | null
      x?: string
      y?: string
    }[] = []
    const resetPreview = () => {
      for (const { layer, style, x, y } of before) {
        if (style === null) layer.removeAttribute('style')
        else layer.setAttribute('style', style)
        if (layer !== S.board) continue
        if (x === undefined) delete layer.dataset.x
        else layer.dataset.x = x
        if (y === undefined) delete layer.dataset.y
        else layer.dataset.y = y
      }
    }
    input.oninput = () => {
      if (!document.documentElement.classList.contains('sg-scrubbing')) return
      const layers = S.selection()
      if (!editable(layers) || !input.validity.valid || !input.value) return
      if (!before.length)
        before = layers.map((layer) => ({
          layer,
          style: layer.getAttribute('style'),
          x: layer.dataset.x,
          y: layer.dataset.y,
        }))
      resetPreview()
      for (const { layer } of before) setNumber(layer, key, input.valueAsNumber)
      draw()
    }
    input.addEventListener('scrubend', () => {
      resetPreview()
      before = []
      draw()
    })
  }
  input.onchange = () => {
    const layers: HTMLElement[] = S.selection()
    if (
      corners &&
      (layers.length !== corners.length ||
        layers.some((layer) => !corners.includes(layer)))
    )
      return S.close()
    if (!editable(layers) || !input.validity.valid || !input.value) return refresh()
    for (const layer of layers) setNumber(layer, key, input.valueAsNumber)
    S.commit(`修改${S.sourceLabel(input)}`)
  }
}
for (const [key, control] of Object.entries(fields)) {
  if (control instanceof HTMLInputElement) bindNumber(control, key)
  else
    control.onchange = () => {
      const layers: HTMLElement[] = S.selection()
      if (!editable(layers) || control.value === 'Mixed') return refresh()
      for (const layer of layers)
        layer.style[key as 'fontWeight' | 'fontFamily' | 'textTransform'] =
          control.value
      S.commit(`修改${S.sourceLabel(control)}`)
    }
}
clip.onchange = () => {
  const layers: HTMLElement[] = S.selection()
  if (!editable(layers)) return refresh()
  for (const layer of layers)
    layer.style.overflow = clip.checked ? 'hidden' : 'visible'
  S.commit('裁剪内容')
}

const editCorners = (layers: HTMLElement[]) => {
  const names = ['左上', '右上', '左下', '右下']
  const html = radii
    .map((key, index) => field(key, names[index] + '圆角', names[index]))
    .join('')
  const content: HTMLElement = S.pop(
    buttons.corners,
    '独立圆角',
    `<div class="geom-corners">${html}</div>`,
  )
  content.querySelectorAll('input').forEach((input, index) => {
    const key = radii[index]
    showNumbers(
      input,
      layers.map((layer) => display(parseFloat(getComputedStyle(layer)[key]))),
    )
    bindNumber(input, key, layers)
  })
}

const chooseLayer = (selected: HTMLElement[]) => {
  const layers: HTMLElement[] = [S.board, ...S.board.querySelectorAll('[data-kind]')]
  const body = S.pop(
    buttons.layers,
    '选择图层',
    '<div class="geom-menu"></div>',
    230,
  )
  actions(
    body.firstElementChild,
    layers.map((layer) => {
      const name =
        layer.dataset.name ||
        labels[layer.dataset.kind || 'frame'] ||
        layer.dataset.kind!
      return [name, selected.includes(layer) ? '✓' : '', () => S.select(layer), true]
    }),
  )
}
const showMore = (layers: HTMLElement[]) => {
  const choices: ([string, string, () => void] | null)[] = []
  const canEdit = editable(layers)
  const canRemove = canEdit && !layers.includes(S.board)
  if (canEdit) {
    if (layers.length === 1 && canRemove) {
      choices.push(
        ['编组', '', () => S.group()],
        ['创建画板', '', () => S.group('frame')],
      )
      if (!buttons.ungroup.hidden) choices.push(['解组', '', S.ungroup])
    }
    if (canRemove)
      choices.push(['创建副本', 'Ctrl+D', () => S.duplicate(S.current)], null)
    choices.push(
      [
        '顺时针旋转 90°',
        '',
        () => {
          if (!editable(layers)) return
          for (const el of layers)
            el.style.rotate = `${rotation(getComputedStyle(el)) + 90}deg`
          S.commit('顺时针旋转 90°')
        },
      ],
      [
        '重置旋转与翻转',
        '',
        () => {
          if (!editable(layers)) return
          for (const el of layers) el.style.rotate = el.style.scale = 'none'
          S.commit('重置旋转与翻转')
        },
      ],
      null,
    )
  }
  choices.push(['取消选择', '', () => S.select(null)])
  if (canRemove) choices.push(null, ['删除图层', 'Del', () => S.remove(S.current)])
  actions(S.pop(buttons.more, '更多操作', '', 230), choices)
}

const align = (el: HTMLElement, index: number) => {
  const { x, y, w, h } = S.box(el)
  const parent = el.parentElement!.closest('[data-kind]') || S.board
  const bounds = S.box(parent)
  if (parent === S.board) bounds.x = bounds.y = 0
  if (el === S.board) {
    const surface = el.closest('.surface')!
    const viewport = surface.getBoundingClientRect()
    const board = el.parentElement!.getBoundingClientRect()
    const left = surface
      .querySelector('aside:not(.inspector)')!
      .getBoundingClientRect().right
    const right = panel.getBoundingClientRect().left
    bounds.x = x + ((left - board.left) * w) / board.width
    bounds.y = y + ((viewport.top - board.top) * h) / board.height
    bounds.w = ((right - left) * w) / board.width
    bounds.h = (viewport.height * h) / board.height
  }
  const factor = (index % 3) / 2
  S.setBox(
    el,
    index < 3
      ? { x: bounds.x + (bounds.w - w) * factor }
      : { y: bounds.y + (bounds.h - h) * factor },
  )
}
const toggleLayer = (el: HTMLElement, action: string, enabled: boolean) => {
  const style = getComputedStyle(el)
  if (action.startsWith('flip-')) {
    const factors = scales(el)
    const axis = action === 'flip-x' ? 0 : 1
    factors[axis] = Math.abs(factors[axis]) * (enabled ? -1 : 1)
    el.style.scale = factors.join(' ')
  } else if (action === 'ratio') el.dataset.geomRatio = String(enabled)
  else if (action === 'auto-line') el.style.lineHeight = 'normal'
  else if (textAlign.includes(action)) {
    el.style.textAlign = action
    if (style.display.includes('flex'))
      el.style.justifyContent = (
        {
          left: 'start',
          right: 'end',
          center: 'center',
          justify: 'space-between',
        } as Record<string, string>
      )[action]
  } else if (action.startsWith('vertical-')) {
    const position = action.slice(9)
    if (style.display.includes('flex')) el.style.alignItems = position
    else el.style.alignContent = position
  } else if (action === 'italic') el.style.fontStyle = enabled ? 'italic' : 'normal'
  else {
    const lines = new Set(style.textDecorationLine.split(' '))
    lines.delete('none')
    if (enabled) lines.add(action)
    else lines.delete(action)
    el.style.textDecorationLine = [...lines].join(' ') || 'none'
  }
}
const apply = (action: string) => {
  const layers: HTMLElement[] = S.selection()
  if (!layers.length) return
  if (action === 'layers') return chooseLayer(layers)
  if (action === 'more') return showMore(layers)
  if (!editable(layers)) return
  if (action === 'corners') return editCorners(layers)
  if (action === 'group' || action === 'frame') return S.group(action)
  if (action === 'ungroup') return S.ungroup()

  if (action.startsWith('align-')) {
    const index = Number(action.slice(6))
    if (layers.length > 1) return S.align(index)
    align(layers[0], index)
  } else {
    const enabled = buttons[action].ariaPressed !== 'true'
    for (const layer of layers) toggleLayer(layer, action, enabled)
  }
  S.commit(S.sourceLabel(buttons[action]))
}
for (const [action, control] of Object.entries(buttons))
  control.onclick = () => apply(action)
document.addEventListener('sigma:refresh', refresh)
refresh()
