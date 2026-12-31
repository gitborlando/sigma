const selection = (): HTMLElement[] => S.selection()
const editable = (nodes: HTMLElement[]) => {
  const current = selection()
  return (
    nodes.length &&
    !S.readonly &&
    nodes.length === current.length &&
    nodes.every((node, i) => node === current[i] && !S.locked(node))
  )
}
const mixed = (paints: Paint[], kind: Section) =>
  paints.some(
    (paint, i) =>
      i && JSON.stringify(paint[kind]) !== JSON.stringify(paints[0][kind]),
  )
const canSaveStyle = (entry: Entry | undefined) => {
  if (!entry || !('type' in entry)) return false
  if ('stops' in entry) return entry.type === 'solid'
  return !entry.spread && (entry.type === 'outer' || entry.type === 'inner')
}
const save = (
  nodes: HTMLElement[],
  paints: Paint[],
  kind: Section,
  name: string,
  commit = true,
) => {
  if (!editable(nodes)) return
  nodes.forEach((node, i) => {
    const paint = paints[i]
    if (paint.vector) applyVector(node, paint)
    else if (kind === 'fill') applyFill(node, paint.fill)
    if (paint.vector || kind !== 'fill') applyEffects(node, paint)
    paint.solid = solidColor(node)
    paint.shadow = node.style.boxShadow
    node.dataset.paint = JSON.stringify(paint)
  })
  if (commit) S.commit(name)
}

const button = (action: string, label: string, content: string, css = '') =>
  `<button type="button" class="sp-btn ${css}" data-sp-action="${action}" data-tip="${label}" aria-label="${label}">${content}</button>`
const eye = (hidden: boolean, label: string) =>
  button(
    'toggle',
    (hidden ? '显示' : '隐藏') + label,
    icons.eye,
    hidden ? 'sp-off' : '',
  )
const number = (
  key: string,
  label: string,
  value: number | '',
  min = 0,
  max = 100,
) =>
  `<input type="number" data-sp-key="${key}" aria-label="${label}" data-tip="${label}" value="${S.esc(value)}" placeholder="混合" min="${min}" max="${max}" step="any">`
const select = (
  key: string,
  label: string,
  value: string,
  choices: Record<string, string>,
) =>
  `<sg-select data-sp-key="${key}" name="${key}" aria-label="${label}" data-tip="${label}" value="${S.esc(value)}">${Object.entries(
    choices,
  )
    .map(([code, name]) => `<sg-option value="${code}">${name}</sg-option>`)
    .join('')}</sg-select>`
const hex = (color: string) =>
  `<input type="text" data-sp-key="hex" aria-label="十六进制颜色" data-tip="十六进制颜色" spellcheck="false" maxlength="9" value="${S.esc(color.slice(1).toUpperCase())}">`
const colorEditor = (entry: Layer | Stop) =>
  `<sg-color inline data-sp-key="color" aria-label="选择颜色" value="${S.esc(entry.color)}" alpha="${S.esc(entry.alpha)}"></sg-color>`
const percent = (alpha: number | '', label: string) =>
  `<span class="sp-pct">${number('alpha', label, alpha)}%</span>`
const swatch = (background: string) =>
  `<span class="sp-preview" style="background:${S.esc(background)}"></span>`

const renderAppearance = (nodes: HTMLElement[]) => {
  const styles = nodes.map((node) => getComputedStyle(node))
  const blend = styles.every((css) => css.mixBlendMode === styles[0].mixBlendMode)
    ? styles[0].mixBlendMode
    : 'mixed'
  const opacity = styles.every((css) => css.opacity === styles[0].opacity)
    ? Math.round(Number(styles[0].opacity) * 100)
    : ''
  const visibility = nodes.some((node) => node.hidden !== nodes[0].hidden)
    ? '<small>混合</small>'
    : ''
  appearance.innerHTML = `<h3>外观<span class="grow"></span>${visibility}${eye(
    nodes.every((node) => node.hidden),
    '图层',
  )}</h3>
    <div class="style-row"><div class="field sp-blend">${icons.blend}${select('blend', '混合模式', blend, blend === 'mixed' ? { mixed: '混合', ...blends } : blends)}</div>
    <div class="field">${percent(opacity, '图层不透明度')}${button('opacity', '不透明度预设', icons.down)}</div></div>`
}

const strokeRow = (entry: Stroke, vector: boolean) => {
  const position = vector
    ? ''
    : `<div class="field">${select('side', '描边位置', entry.side, sides)}</div><div class="field">${select('edge', '描边边缘', entry.edge, edges)}</div>`
  return `<div class="style-row sp-stroke">${position}<label class="field">${number('width', '描边宽度', entry.width, 0, 1000)} px</label>${button('advanced', '高级描边设置', '•••')}</div>`
}
const renderRow = (entry: Entry, kind: Section, index: number, vector: boolean) => {
  const title = titles[kind]
  let field: string
  if ('blur' in entry)
    field = button(
      'edit',
      '效果设置',
      `${effects[entry.type]}${icons.down}`,
      'sp-name',
    )
  else {
    const sample = 'stops' in entry ? background(entry) : tint(entry)
    const name =
      'stops' in entry && entry.type !== 'solid'
        ? button('edit', '编辑填充', fills[entry.type], 'sp-name')
        : hex(entry.color)
    field = `${button('edit', '编辑' + title, swatch(sample), 'swatch')}${name}<i></i>${percent(entry.alpha, title + '不透明度')}`
  }
  const stroke = 'width' in entry ? strokeRow(entry, vector) : ''
  return `<div data-sp-index="${index}" class="${entry.hidden ? 'sp-muted' : ''}"><div class="colors"><div class="field">${field}</div>${eye(entry.hidden, title)}${button('remove', '删除' + title, icons.minus)}</div>${stroke}</div>`
}

// A change event fires before the next control receives focus. Keep both nodes mounted.
let editingField = false
const commitField = (name: string) => {
  editingField = true
  try {
    S.commit(name)
  } finally {
    editingField = false
  }
}
const render = () => {
  if (editingField) return
  const nodes = selection()
  if (!nodes.length) return
  const paints = nodes.map(readPaint)
  renderAppearance(nodes)
  panels.forEach((panel, index) => {
    const kind = kinds[index]
    const rows = mixed(paints, kind)
      ? `<div class="sp-mixed">混合值${button('replace', '全部替换', '全部替换')}</div>`
      : paints[0][kind]
          .map((entry, i) =>
            renderRow(
              entry,
              kind,
              i,
              paints.some((paint) => !!paint.vector),
            ),
          )
          .join('')
    const entries = paints[0][kind]
    const saveStyle =
      nodes.length === 1 && entries.length === 1 && canSaveStyle(entries[0])
        ? button('style', '保存样式', icons.style)
        : ''
    panel.innerHTML =
      `<h3>${titles[kind]}<span class="grow"></span>${saveStyle}${button('add', '添加' + titles[kind], icons.plus)}</h3>` +
      rows
  })
}

const ramp = (paint: Fill) =>
  background({ ...paint, type: 'linear', angle: 90, alpha: 100 })
const gradientEditor = (paint: Fill, selected: number) => {
  const angle =
    paint.type === 'radial'
      ? ''
      : `<label>角度 <span class="sg-unit">${number('angle', '角度', paint.angle, -360, 360)}°</span></label>`
  const pins = paint.stops.map(
    (stop, i) =>
      `<button type="button" data-sp-stop="${i}" aria-label="色标 ${i + 1}" aria-pressed="${selected === i}" style="left:${S.esc(stop.offset)}%;background:${S.esc(tint(stop))}"></button>`,
  )
  const stop = paint.stops[selected]
  return `<div class="sp-line">${angle}${button('reverse', '反转渐变', '反转')}${button('add-stop', '添加色标', '＋ 色标')}</div>
    <div class="sp-track" data-tip="点击添加色标，拖动调整位置" style="background:${S.esc(ramp(paint))}">${pins.join('')}</div>
    <div class="sp-line"><label>色标位置 <span class="sg-unit">${number('offset', '位置', stop.offset)}%</span></label>${paint.stops.length > 2 ? button('delete-stop', '删除色标', '删除色标') : ''}</div>${colorEditor(stop)}`
}

const advanced = (line: Stroke) => {
  const dash =
    line.pattern === 'dashed'
      ? `<div class="sp-grid"><label>线段 ${number('dash', '线段长度', line.dash, 0.1, 1000)}</label><label>间隔 ${number('gap', '间隔长度', line.gap, 0, 1000)}</label></div>`
      : ''
  return `<label>样式 ${select('pattern', '描边样式', line.pattern, patterns)}</label>${dash}<label>端点 ${select('cap', '端点', line.cap, caps)}</label><label>连接 ${select('join', '连接', line.join, joins)}</label>`
}
const editor = (entry: Entry, selected: number) => {
  const color = colorEditor(entry)
  if ('width' in entry) return color
  if ('blur' in entry) {
    const type = select('type', '效果类型', entry.type, effects)
    const blur = `<label>模糊 ${number('blur', '模糊半径', entry.blur, 0, 1000)}</label>`
    if (entry.type === 'blur' || entry.type === 'backdrop') return type + blur
    return `${type}<div class="sp-grid"><label>X ${number('x', '水平偏移', entry.x, -10000, 10000)}</label><label>Y ${number('y', '垂直偏移', entry.y, -10000, 10000)}</label>${blur}<label>扩展 ${number('spread', '扩展', entry.spread, -1000, 1000)}</label></div>${color}`
  }

  const header = select('type', '填充类型', entry.type, fills)
  if (entry.type === 'solid') return header + color
  const alpha = `<label>不透明度 <span class="sg-unit">${number('alpha', '填充不透明度', entry.alpha)}%</span></label>`
  if (entry.type === 'image')
    return `${header}${swatch(background(entry))}<label class="sp-upload">${entry.image ? '替换图像' : '选择图像'}<input type="file" accept="image/*" data-sp-key="file"></label>${select('size', '图像缩放', entry.size, sizes)}${alpha}`
  return header + gradientEditor(entry, selected) + alpha
}

const parseNumber = (input: HTMLInputElement) =>
  Math.min(Number(input.max), Math.max(Number(input.min), input.valueAsNumber))
const setColor = (entry: Layer | Stop, value: string) => {
  let code = value.trim().replace(/^#/, '').toLowerCase()
  if (!/^(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(code)) return false
  if (code.length <= 4) code = [...code].map((c) => c + c).join('')
  entry.color = '#' + code.slice(0, 6)
  if (code.length === 8)
    entry.alpha = Math.round((parseInt(code.slice(6), 16) * 100) / 255)
  return true
}

const changeValue = (entry: Layer | Stop, input: Control) => {
  const key = input.dataset.spKey!
  if (key === 'color') {
    entry.color = input.value
    entry.alpha = input.alpha
  } else if (key === 'hex') {
    if (!setColor(entry, input.value)) {
      S.toast('请输入 3、4、6 或 8 位十六进制颜色')
      input.value = entry.color.slice(1).toUpperCase()
      return false
    }
  } else if (input.matches('sg-select')) Object.assign(entry, { [key]: input.value })
  else {
    if (!Number.isFinite(input.valueAsNumber)) {
      input.value = String(Reflect.get(entry, key))
      return false
    }
    const value = parseNumber(input)
    Object.assign(entry, { [key]: value })
    input.value = String(value)
  }
  return true
}

const upload = (file: File, entry: Fill, done: () => void) => {
  const reader = new FileReader()
  reader.onerror = () => S.toast('无法读取图像')
  reader.onload = async () => {
    const image = new Image()
    image.src = String(reader.result)
    try {
      await image.decode()
    } catch {
      S.toast('无法识别图像格式')
      return
    }
    entry.image = `url("${image.src}")`
    done()
  }
  reader.readAsDataURL(file)
}

const addStop = (paint: Fill, position?: number) => {
  const ordered = [...paint.stops].sort((a, b) => a.offset - b.offset)
  const gaps = ordered.slice(1).map((stop, i) => stop.offset - ordered[i].offset)
  const widest = gaps.indexOf(Math.max(...gaps))
  const offset = position ?? ordered[widest].offset + gaps[widest] / 2
  const left = ordered.findLast((stop) => stop.offset <= offset) ?? ordered[0]
  const right = ordered.find((stop) => stop.offset >= offset) ?? ordered.at(-1)!
  const ratio =
    left.offset === right.offset
      ? 0
      : (offset - left.offset) / (right.offset - left.offset)
  const mix = (a: number, b: number) => Math.round(a + (b - a) * ratio)
  const channel = (stop: Stop, i: number) => parseInt(stop.color.slice(i, i + 2), 16)
  const color =
    '#' +
    [1, 3, 5]
      .map((i) =>
        mix(channel(left, i), channel(right, i)).toString(16).padStart(2, '0'),
      )
      .join('')
  return paint.stops.push({ color, alpha: mix(left.alpha, right.alpha), offset }) - 1
}

const bindTrack = (
  pop: HTMLElement,
  paint: Fill,
  selectStop: (index: number) => void,
  done: (name: string, commit?: boolean) => void,
) => {
  const track = pop.querySelector<HTMLElement>('.sp-track')!
  const position = (event: PointerEvent) => {
    const bounds = track.getBoundingClientRect()
    return Math.max(
      0,
      Math.min(
        100,
        Math.round(((event.clientX - bounds.left) * 100) / bounds.width),
      ),
    )
  }
  track.onpointerdown = (event) => {
    if (event.button !== 0) return
    const pin = (event.target as HTMLElement).closest<HTMLElement>('[data-sp-stop]')
    if (!pin) {
      selectStop(addStop(paint, position(event)))
      return done('添加色标')
    }
    const index = Number(pin.dataset.spStop)
    selectStop(index)
    const stop = paint.stops[index]
    const start = stop.offset
    pin.setPointerCapture(event.pointerId)
    pin.onpointermove = (move) => {
      if (move.pointerId !== event.pointerId) return
      stop.offset = position(move)
      pin.style.left = `${stop.offset}%`
      track.style.background = ramp(paint)
      pop.querySelector<HTMLInputElement>('[data-sp-key="offset"]')!.value = String(
        stop.offset,
      )
      done('移动色标', false)
    }
    pin.onlostpointercapture = () => {
      pin.onpointermove = null
      if (stop.offset !== start) done('移动色标')
      else selectStop(index)
    }
  }
}

const openEditor = (
  anchor: HTMLElement,
  nodes: HTMLElement[],
  kind: Section,
  index: number,
  paints: Paint[],
  settings = false,
) => {
  const entry = paints[0][kind][index]
  let selected = 0
  const content = () =>
    `<div class="sp-editor">${settings && 'width' in entry ? advanced(entry) : editor(entry, selected)}</div>`
  const pop: HTMLElement = S.pop(
    anchor,
    settings ? '高级描边设置' : titles[kind],
    content(),
    310,
  )
  const done = (name: string, commit = true) => {
    if (!pop.isConnected || !editable(nodes)) return
    for (const paint of paints) paint[kind][index] = entry
    save(nodes, paints, kind, name, commit)
  }
  const selectStop = (i: number) => {
    selected = i
    const stop = (entry as Fill).stops[i]
    pop
      .querySelectorAll<HTMLElement>('[data-sp-stop]')
      .forEach((pin, j) => (pin.ariaPressed = String(j === i)))
    const color = pop.querySelector<Control>('sg-color')!
    color.value = stop.color
    color.alpha = stop.alpha
    pop.querySelector<HTMLInputElement>('[data-sp-key="offset"]')!.value = String(
      stop.offset,
    )
  }
  const renderEditor = (initial = false) => {
    if (!initial) pop.innerHTML = content()
    if ('stops' in entry && pop.querySelector('.sp-track'))
      bindTrack(pop, entry, selectStop, (name, commit = true) => {
        done(name, commit)
        if (commit) renderEditor()
      })
  }
  renderEditor(true)
  pop.oninput = pop.onchange = (event) => {
    const input = event.target as Control
    const key = input.dataset.spKey
    if (!editable(nodes) || !key || (event.type === 'input' && key !== 'color'))
      return
    if ('stops' in entry && key === 'file') {
      if (input.files?.[0])
        upload(input.files[0], entry, () => {
          done('替换图像')
          renderEditor()
        })
      return
    }
    const gradient = 'stops' in entry && pop.querySelector<HTMLElement>('.sp-track')
    const subject =
      gradient && (key === 'color' || key === 'offset')
        ? entry.stops[selected]
        : entry
    if (!changeValue(subject, input)) return
    if (
      'stops' in entry &&
      !entry.stops.length &&
      entry.type !== 'solid' &&
      entry.type !== 'image'
    ) {
      entry.stops = [
        { color: entry.color, offset: 0, alpha: 100 },
        { color: '#625bff', offset: 100, alpha: 100 },
      ]
    }
    done('修改' + titles[kind], event.type === 'change')
    if (gradient && (key === 'color' || key === 'offset')) {
      gradient.style.background = ramp(entry)
      const pin = gradient.querySelectorAll<HTMLElement>('button')[selected]
      pin.style.background = tint(subject)
      pin.style.left = `${entry.stops[selected].offset}%`
    }
    if (key === 'alpha' && 'stops' in entry && entry.type === 'image')
      pop.querySelector<HTMLElement>('.sp-preview')!.style.background =
        background(entry)
    if (input.matches('sg-select')) renderEditor()
  }
  pop.onclick = (event) => {
    if (!('stops' in entry)) return
    const pin = (event.target as Element).closest<HTMLElement>('[data-sp-stop]')
    if (pin) return selectStop(Number(pin.dataset.spStop))
    const control = (event.target as Element).closest<HTMLElement>(
      '[data-sp-action]',
    )
    if (!control) return
    const action = control.dataset.spAction
    if (action === 'add-stop') selected = addStop(entry)
    if (action === 'delete-stop') {
      entry.stops.splice(selected, 1)
      selected = Math.min(selected, entry.stops.length - 1)
    }
    if (action === 'reverse')
      entry.stops.forEach((stop) => (stop.offset = 100 - stop.offset))
    done(S.sourceLabel(control))
    renderEditor()
  }
  pop.onkeydown = enterToBlur
}

const enterToBlur = (event: KeyboardEvent) => {
  if (
    !event.isComposing &&
    event.key === 'Enter' &&
    event.target instanceof HTMLInputElement
  )
    event.target.blur()
}

appearance.onclick = (event) => {
  const control = (event.target as Element).closest<HTMLElement>('[data-sp-action]')
  const nodes = selection()
  if (!control || !editable(nodes)) return
  if (control.dataset.spAction === 'opacity') {
    const presets = [100, 90, 75, 50, 25, 10, 0]
      .map((value) => button(String(value), `${value}%`, `${value}%`))
      .join('')
    const opacity = Math.round(Number(getComputedStyle(nodes[0]).opacity) * 100)
    const pop: HTMLElement = S.pop(
      control,
      '不透明度',
      `<div class="sg-row"><sg-slider aria-label="不透明度" min="0" max="100" value="${opacity}"></sg-slider><output>${opacity}%</output></div><div class="sp-presets">${presets}</div>`,
      220,
    )
    const slider = pop.querySelector<Control>('sg-slider')!
    slider.oninput = slider.onchange = (event) => {
      if (!pop.isConnected || !editable(nodes)) return
      nodes.forEach(
        (node) => (node.style.opacity = String(Number(slider.value) / 100)),
      )
      pop.querySelector('output')!.value = slider.value + '%'
      if (event.type === 'change') S.commit('调整不透明度')
    }
    pop.onclick = (click) => {
      const preset = (click.target as Element).closest<HTMLElement>(
        '[data-sp-action]',
      )
      if (!preset || !editable(nodes)) return
      nodes.forEach(
        (node) =>
          (node.style.opacity = String(Number(preset.dataset.spAction) / 100)),
      )
      S.close()
      S.commit('调整不透明度')
    }
    return
  }
  const hidden = !nodes.every((node) => node.hidden)
  nodes.forEach((node) => (node.hidden = hidden))
  S.commit(hidden ? '隐藏图层' : '显示图层')
}
appearance.onchange = (event) => {
  const input = event.target as Control
  const nodes = selection()
  if (!editable(nodes) || input.value === 'mixed') return
  const blend = input.dataset.spKey === 'blend'
  if (blend) {
    nodes.forEach((node) => (node.style.mixBlendMode = input.value))
    return S.commit('修改混合模式')
  }
  if (!Number.isFinite(input.valueAsNumber)) return renderAppearance(nodes)
  const opacity = parseNumber(input)
  input.value = String(Math.round(opacity))
  nodes.forEach((node) => (node.style.opacity = String(opacity / 100)))
  commitField('调整不透明度')
}
appearance.onkeydown = enterToBlur

const addLayer = (paint: Paint, kind: Section) => {
  if (kind === 'fill')
    paint.fill.unshift(fill('#514bfa', paint.fill.length ? 20 : 100))
  if (kind === 'stroke') paint.stroke.unshift(stroke())
  if (kind === 'effect')
    paint.effect.unshift({
      ...layer('#181a35', 25),
      type: 'outer',
      x: 0,
      y: 4,
      blur: 12,
      spread: 0,
    })
}
panels.forEach((panel, position) => {
  const kind = kinds[position]
  panel.onkeydown = enterToBlur
  panel.onclick = (event) => {
    const control = (event.target as Element).closest<HTMLElement>(
      '[data-sp-action]',
    )
    const nodes = selection()
    if (!control || !editable(nodes)) return
    const paints = nodes.map(readPaint)
    const index = Number(
      control.closest<HTMLElement>('[data-sp-index]')?.dataset.spIndex,
    )
    const action = control.dataset.spAction
    if (action === 'style') return S.savePaintStyle(paints[0][kind][0])
    if (action === 'edit' || action === 'advanced')
      return openEditor(control, nodes, kind, index, paints, action === 'advanced')
    const reset = action === 'replace'
    const adding = reset || action === 'add'
    const preserve = !reset && adding && mixed(paints, kind)
    for (const paint of paints) {
      if (reset) paint[kind] = []
      if (adding) addLayer(paint, kind)
      if (preserve && kind === 'fill') paint.fill[0].alpha = 20
      if (action === 'remove') paint[kind].splice(index, 1)
      if (action === 'toggle') paint[kind][index].hidden = !paint[kind][index].hidden
    }
    save(nodes, paints, kind, reset ? '重置' + titles[kind] : S.sourceLabel(control))
    if (adding)
      openEditor(
        panel.querySelector('[data-sp-action="add"]')!,
        nodes,
        kind,
        0,
        paints,
      )
  }
  panel.onchange = (event) => {
    const nodes = selection()
    const input = event.target as Control
    if (!input.dataset.spKey || !editable(nodes)) return
    const row = input.closest<HTMLElement>('[data-sp-index]')!
    const index = Number(row.dataset.spIndex)
    const paints = nodes.map(readPaint)
    if (!paints.every((paint) => changeValue(paint[kind][index], input))) return
    const name = '修改' + titles[kind]
    if (input.matches('sg-select')) return save(nodes, paints, kind, name)

    const entry = paints[0][kind][index]
    if (input.dataset.spKey === 'hex') {
      input.value = entry.color.slice(1).toUpperCase()
      const alpha = row.querySelector<HTMLInputElement>('[data-sp-key=alpha]')!
      alpha.value = String(entry.alpha)
    }
    row.querySelector<HTMLElement>('.sp-preview')!.style.background =
      'stops' in entry ? background(entry) : tint(entry)
    save(nodes, paints, kind, name, false)
    commitField(name)
  }
})
document.addEventListener('sigma:refresh', render)
render()
