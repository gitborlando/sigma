type Layer = { name: string; kind: string; css: string; text: string }
type Patch = {
  node: HTMLElement
  name: string
  field: string
  before: string
  after: string
  write: () => void
}
type Phase = 'idle' | 'running' | 'review' | 'applied' | 'undone' | 'discarded'
const examples = [
  [
    ['产品首屏', '为「Forma」设计亮紫色产品官网，带主按钮和抽象图形'],
    ['数据仪表盘', '生成「Pulse」深色数据看板，展示本周营收趋势'],
    ['定价方案', '为「Forma」创建绿色定价页，突出 Pro 方案'],
  ],
  [
    ['统一配色', '改为珊瑚色 #F04F67'],
    ['柔和圆角', '把选中图层的圆角统一设为 24px'],
    ['降低透明度', '把所选图层的不透明度设为 65%'],
  ],
]
const tools = [
  ['document.read', '读取页面与画框'],
  ['selection.inspect', '检查选区与锁定状态'],
  ['html.render', '沙盒内生成 HTML'],
  ['layers.diff', '比较图层属性'],
  ['page.bake', '新建页面与图层'],
  ['layers.update', '批量写入选区'],
]
const colorFor = (prompt: string) => {
  const hex = prompt.match(/#(?:[\da-f]{6}|[\da-f]{3})\b/i)
  if (hex) return hex[0]
  const palette = [
    ['红|red', '#eb445e'],
    ['绿|green', '#048669'],
    ['蓝|blue', '#2563eb'],
    ['橙|orange', '#ed702d'],
    ['黑|black', '#191b24'],
    ['白|white', '#ffffff'],
    ['黄|yellow', '#ffcf4c'],
  ]
  return (
    palette.find(([pattern]) => new RegExp(pattern, 'i').test(prompt))?.[1] ??
    '#6554F5'
  )
}
const design = (prompt: string) => {
  const chart = /看板|数据|趋势|dashboard/i.test(prompt),
    pricing = /定价|套餐|pricing/i.test(prompt) && !chart
  const brand =
    prompt.match(/[「“"]([^」”"\n]{1,18})[」”"]/)?.[1] || (chart ? 'Pulse' : 'Forma')
  const dark = chart || /深色|暗色|dark/i.test(prompt),
    paper = dark ? '#131520' : '#fafafd'
  const ink = dark ? '#f6f7ff' : '#191a2b',
    muted = dark ? '#afb0c9' : '#64687e',
    card = dark ? '#222431' : '#ededf6'
  const accent = colorFor(prompt),
    levels = accent
      .slice(1)
      .match(accent.length === 4 ? /./g : /../g)!
      .map((hex) => parseInt(hex.padEnd(2, hex), 16))
  const contrast =
    levels[0] * 0.3 + levels[1] * 0.59 + levels[2] * 0.11 > 158 ? '#151627' : 'white'
  const layers: Layer[] = []
  const layer = (
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    style: string,
    text = '',
  ) =>
    layers.push({
      name: window.localized(name),
      kind: text ? 'text' : 'rectangle',
      text,
      css: `left:${x}px;top:${y}px;width:${w}px;height:${h}px;${style}`,
    })
  const label = (
    name: string,
    text: string,
    x: number,
    y: number,
    w: number,
    size: number,
    color = ink,
    weight = 600,
  ) =>
    layer(
      name,
      x,
      y,
      w,
      Math.ceil(size * 1.22 * text.split('\n').length),
      `font:${weight} ${size}px/1.22 Arial,sans-serif;color:${color};letter-spacing:-.035em;overflow:hidden`,
      text,
    )
  layer(
    '品牌标记',
    52,
    38,
    28,
    28,
    `background:${accent};border-radius:50% 50% 8% 50%`,
  )
  label('品牌名称', brand, 92, 35, 470, 28)
  label(
    '导航',
    chart
      ? 'Overview     Reports     Settings'
      : 'Product      Studio      Sign in    ↗',
    640,
    43,
    300,
    18,
    muted,
  )
  if (chart) {
    label('统计周期', 'WEEKLY REVENUE', 52, 136, 350, 17, muted)
    label('营收', '$84,629', 48, 164, 520, 66)
    label('增长率', '↗   18.4%    this week', 692, 202, 220, 20, '#83efc1')
    layer('图表容器', 52, 266, 856, 278, `background:${card};border-radius:28px`)
    ;[72, 135, 92, 160, 110, 187, 161].forEach((height, index) => {
      const day = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'][index],
        x = 98 + index * 117
      layer(
        day + ' · 营收',
        x,
        481 - height,
        60,
        height,
        `background:${index === 5 ? '#83efc1' : accent};border-radius:12px 12px 0 0`,
      )
      label(day, day, x + 10, 496, 56, 14, muted)
    })
  } else if (pricing) {
    label('页面标题', 'Choose your plan.', 52, 119, 850, 60)
    ;['Basic', 'Pro', 'Business'].forEach((plan, index) => {
      const x = 52 + index * 292,
        color = index === 1 ? contrast : ink
      layer(
        plan + ' · 卡片',
        x,
        237,
        272,
        302,
        `background:${index === 1 ? accent : card};border-radius:24px`,
      )
      label(plan, plan, x + 26, 267, 220, 24, color)
      label(
        plan + ' · 价格',
        ['$0', '$18', '$49'][index],
        x + 26,
        329,
        220,
        58,
        color,
      )
      label(plan + ' · 单位', 'per seat / month', x + 26, 407, 220, 18, color, 400)
      label(plan + ' · 按钮', 'Get started    ↗', x + 26, 480, 220, 20, color)
    })
  } else {
    label('主标题', 'Make ideas\ntake shape.', 48, 151, 491, 79)
    label(
      '副标题',
      'A flexible workspace for creative teams.',
      53,
      374,
      470,
      22,
      muted,
      400,
    )
    layer('按钮底色', 52, 445, 204, 60, `background:${accent};border-radius:32px`)
    label('按钮文案', 'Get started    ↗', 82, 462, 170, 21, contrast)
    for (let index = 0; index < 5; index++) {
      layer(
        `流光 · ${index + 1}`,
        548 + index * 31,
        115 + index * 31,
        240,
        320,
        `border-radius:50%;transform:rotate(29deg);background:linear-gradient(125deg,#d1f3ff,${accent} 47%,#28205f 80%);border:2px solid #ffffff75`,
      )
    }
  }
  const name = `${brand} · ${window.localized(examples[0][Number(chart) + Number(pricing) * 2][0])}`
  return { name, paper, layers }
}

const change = (node: HTMLElement, prompt: string): Patch => {
  const style = getComputedStyle(node),
    name = node.dataset.name!,
    amount = prompt.match(/\d+(?:\.\d+)?/)?.[0]
  if (/透明|opacity|%/i.test(prompt)) {
    const percent = Math.min(100, Number(amount ?? 65))
    return {
      node,
      name,
      field: '不透明度',
      before: `${Math.round(Number(style.opacity) * 100)}%`,
      after: `${percent}%`,
      write: () => (node.style.opacity = String(percent / 100)),
    }
  }
  if (/圆角|radius/i.test(prompt)) {
    const radius = `${Math.min(9999, Number(amount ?? 24))}px`
    return {
      node,
      name,
      field: '圆角',
      before: style.borderRadius,
      after: radius,
      write: () => (node.style.borderRadius = radius),
    }
  }
  const text = node.dataset.kind === 'text',
    field = text ? '文字颜色' : '填充色'
  const rgb = text ? style.color : style.backgroundColor,
    hex = colorFor(prompt).toUpperCase()
  const before = rgb.replace(
    /^rgb\((\d+), (\d+), (\d+)\)$/,
    (_, r, g, b) =>
      '#' +
      [r, g, b]
        .map((v) => Number(v).toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase(),
  )
  const gradient =
    (!text || style.backgroundClip === 'text') && style.backgroundImage !== 'none'
  return {
    node,
    name,
    field,
    before: gradient ? '图像 / 渐变' : before,
    after: hex,
    write: () => {
      if (!text) node.style.background = hex
      else {
        node.style.color = hex
        if (gradient) node.style.background = ''
      }
    },
  }
}

const { esc } = S
const panel = `
<div class="ag-compose">
  <div class="ag-modes"><button data-mode="0">新建页面</button><button data-mode="1">局部修改</button><button data-act="close" aria-label="关闭设计助手">×</button></div>
  <div class="ag-context"></div>
  <div class="ag-input">
    <textarea aria-label="设计提示词" placeholder="描述你想要的设计…" rows="4"></textarea>
    <div class="ag-line"><small>回放演示</small><button class="ag-primary" data-act="run" data-tip="Ctrl / ⌘ + Enter">运行 ↑</button></div>
  </div>
  <div class="ag-cards"></div>
</div>
<div class="ag-work">
  <div class="ag-tabs"><button data-tab="0">预览</button><button data-tab="1">变更</button><button data-tab="2">执行轨迹</button><button data-tab="3" data-tip="连接管理">MCP</button></div>
  <div class="ag-content"></div>
  <div class="ag-footer"><div class="ag-line ag-status" aria-live="polite"></div><div class="ag-line ag-actions"></div></div>
</div>`

class SigmaAgent extends HTMLElement {
  local = false
  tab = 0
  phase: Phase = 'idle'
  drafts = ['', '']
  plans = design('')
  patches: Patch[] = []
  selected: HTMLElement[] = []
  excluded = new Set<HTMLElement>()
  scope: number[] = []
  trace: string[] = []
  log: string[] = []
  prompt = ''
  context = ''
  elapsed = 0
  tokens = 0
  timer = 0
  page = ''
  origin = ''
  revision = -1
  connected = false
  client = 'Cursor'
  streaming = 0
  previewStyle = document.createElement('style')
  comparing = false
  get input() {
    return this.querySelector('textarea')!
  }
  get count() {
    return this.local ? this.patches.length : this.plans.layers.length
  }
  get busy() {
    return this.phase === 'running' || this.phase === 'review'
  }
  get editable() {
    return this.selected.filter(
      (node) => !this.excluded.has(node) && !S.locked(node),
    )
  }
  find(selector: string) {
    return this.querySelector<HTMLElement>(selector)!
  }

  connectedCallback() {
    if (this.childElementCount) return
    this.innerHTML = panel
    this.onclick = (event) =>
      this.clickControl((event.target as HTMLElement).closest('button'))
    this.input.oninput = () => this.updateRun()
    this.input.onkeydown = (event) => {
      if (
        !event.isComposing &&
        event.key === 'Enter' &&
        (event.ctrlKey || event.metaKey)
      ) {
        event.preventDefault()
        if (!this.busy) this.run()
      }
    }
    this.addEventListener('change', (event) => {
      const control = event.target as HTMLInputElement
      if (control.matches('.ag-content sg-select')) this.client = control.value
      if (control.matches('.ag-content sg-switch')) this.connect(control.checked)
    })
    this.record('MCP · 已启动本地模拟服务')
    this.setMode(this.closest('.ag-dock') !== null)
    this.input.focus({ preventScroll: true })
  }
  disconnectedCallback() {
    clearTimeout(this.timer)
    this.previewStyle.remove()
  }

  clickControl(button: HTMLButtonElement | null) {
    if (!button) return
    const { mode, tab, example, act } = button.dataset
    if (button.dataset.locate !== undefined) {
      const { node } = this.patches[Number(button.dataset.locate)]
      S.focusLayers([node])
      return
    }
    if (act === 'reload' || button.dataset.exclude !== undefined) {
      if (this.busy) return
      if (act === 'reload') this.excluded.clear()
      else this.excluded.add(this.selected[Number(button.dataset.exclude)])
      this.phase = 'idle'
      this.patches = []
      this.trace = []
      this.tab = 0
      this.showContext()
      this.render()
      return
    }
    if (tab !== undefined) {
      this.tab = Number(tab)
      this.render()
      return
    }
    if (mode !== undefined) {
      if (this.local === (mode === '1')) return
      this.drafts[Number(this.local)] = this.input.value
      openAgent(mode === '1', this.drafts)
      return
    }
    if (example !== undefined) {
      const prompt = examples[Number(this.local)][Number(example)][1]
      this.input.value = window.localized(prompt)
      this.run()
      return
    }
    if (act === 'run') this.run()
    if (act === 'compare') {
      this.comparing = !this.comparing
      button.ariaPressed = String(this.comparing)
      button.textContent = this.comparing ? '看方案' : '看原图'
      this.previewStyle.disabled = this.comparing
    }
    if (act === 'close') return this.local ? closeDock() : S.close()
    if (act === 'apply') this.apply()
    if (act === 'undo') this.undo()
    if (act === 'discard') {
      clearTimeout(this.timer)
      this.finish('discarded', '已丢弃草稿，画布未变更')
    }
    if (act === 'ping')
      this.record(
        `${this.connected ? this.client : 'Sigma'} → tools/list · ${tools.length} tools · 200 OK`,
      )
  }
  setMode(local: boolean) {
    this.local = local
    this.excluded.clear()
    this.find('[data-tab="1"]').hidden = local
    this.input.value = this.drafts[Number(local)]
    this.input.placeholder = local
      ? '试试：把选区改为蓝色 #2563EB…'
      : '描述页面，使用「」指定品牌名…'
    this.selected = S.selection()
    this.phase = 'idle'
    this.tab = 0
    this.trace = []
    this.patches = []
    this.plans = design('')
    this.querySelectorAll('button[data-mode]').forEach((button, index) =>
      button.setAttribute('aria-pressed', String(index === Number(local))),
    )
    this.find('.ag-cards').innerHTML = examples[Number(local)]
      .map(
        ([title, prompt], index) => `
      <button data-example="${index}"><div><strong>${title}</strong><small>${prompt}</small></div></button>`,
      )
      .join('')
    this.showContext()
    this.render()
  }
  showContext() {
    const current = S.pageList().find((page) => page.id === S.pageID())
    const tags = this.selected
      .map((node, index) =>
        this.excluded.has(node)
          ? ''
          : `<span class="${S.locked(node) ? 'ag-locked' : ''}"><span data-user>${esc(node.dataset.name)}</span>${S.locked(node) ? ' · 锁定' : `<button data-exclude="${index}" aria-label="从任务移除">×</button>`}</span>`,
      )
      .join('')
    const page = `<span data-user>${esc(current.name)}</span> · ${S.board.offsetWidth} × ${S.board.offsetHeight}`
    this.context = this.local
      ? `${page} · ${this.editable.length} 个图层<div class="ag-tags">${this.editable.map((node) => `<span data-user>${esc(S.layerPath(node))}</span>`).join('')}</div>`
      : `${page} → 独立新页面 · 960 × 600`
    this.find('.ag-context').innerHTML = this.local
      ? `<div class="ag-line">选区上下文 · ${this.selected.length}<small>${this.editable.length} 可编辑</small></div>
      ${this.excluded.size ? '<button data-act="reload">恢复选区</button>' : ''}
      <div class="ag-tags">${tags || '未选择图层'}</div>`
      : `<small>文档上下文</small><div>${page}</div>`
    if (S.readonly)
      this.find('.ag-context').insertAdjacentHTML(
        'beforeend',
        '<small>只读文档 · 仅可查看</small>',
      )
  }
  updateRun() {
    for (const control of this.querySelectorAll<HTMLButtonElement>(
      '[data-exclude],[data-act=reload]',
    ))
      control.disabled = this.busy
    const noSelection = this.local && !this.editable.length
    this.querySelectorAll<HTMLButtonElement>(
      '[data-example], [data-act="run"]',
    ).forEach((button) => {
      button.disabled =
        this.busy ||
        noSelection ||
        (button.dataset.act === 'run' && !this.input.value.trim())
    })
    this.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(
      (button) => (button.disabled = this.busy),
    )
    this.input.readOnly = this.busy
  }
  run() {
    const prompt = this.input.value.trim()
    if (!prompt || this.busy) return
    this.selected = S.selection()
    this.showContext()
    if (this.local && !this.editable.length) {
      this.render()
      return
    }
    this.origin = this.page = S.pageID()
    this.revision = S.history().index
    this.prompt = prompt
    this.tab = 0
    this.trace = []
    this.streaming = 0
    this.tokens = 0
    this.elapsed = 0
    if (this.local)
      this.patches = this.editable
        .map((node) => change(node, prompt))
        .filter((patch) => patch.before !== patch.after)
    else this.plans = design(prompt)
    this.phase = 'running'
    this.scope = []
    const started = performance.now()
    const stages = [
      [0, '读取页面结构'],
      [1, `已读取 ${this.editable.length} 个选中图层`],
      [this.local ? 3 : 2, this.local ? '计算属性差异' : '生成 HTML 结构'],
      [this.local ? 3 : 2, this.local ? '检查写入范围' : '渲染排版与颜色'],
      [3, `完成比对 · ${this.count} 个图层变更`],
    ] as const
    const tick = (index: number) => {
      const [tool, message] = stages[index]
      this.elapsed = (performance.now() - started) / 1000
      this.tokens += Math.round(43 + prompt.length / 2 + this.count * (index + 1))
      this.streaming = Math.ceil((this.count * Math.max(0, index - 1)) / 3)
      this.note(tools[tool][0], message)
      if (index === stages.length - 1) {
        this.phase = 'review'
        if (this.local) {
          const outside = this.outside().length
          const total = this.selected.length
          this.scope = [total, this.count, total - this.count + outside, outside]
        }
      } else this.timer = window.setTimeout(() => tick(index + 1), 460)
      this.render()
    }
    tick(0)
  }
  note(tool: string, message: string) {
    this.trace.push(
      `<div class="ag-step"><code>${esc(tool)}</code><small>${this.elapsed.toFixed(2)}s</small><div>${esc(message)}</div></div>`,
    )
    this.record(`${tool} · ${message}`)
  }
  record(message: string) {
    this.log.unshift(
      `${new Date().toLocaleTimeString('zh-CN', { hour12: false })}  ${message}`,
    )
    if (this.tab === 3) this.find('.ag-log').textContent = this.log.join('\n')
  }
  connect(connected: boolean) {
    this.connected = connected
    this.record(
      `${this.client} · ${connected ? 'initialize → tools/list · 已模拟连接' : 'disconnect · 已断开'}`,
    )
    this.showMcp()
  }
  showMcp() {
    const clients = ['Cursor', 'Claude Desktop', 'VS Code']
    this.find('.ag-content').innerHTML =
      `<div class="ag-line"><strong>Model Context Protocol</strong><span class="ag-online">模拟服务在线</span></div>
      <div class="ag-block"><div class="ag-line">外部 Agent · ${this.connected ? '已连接' : '未连接'}
        <div class="ag-line">${this.connected ? esc(this.client) : `<sg-select aria-label="外部 Agent" value="${esc(this.client)}">${clients.map((name) => `<sg-option value="${name}">${name}</sg-option>`).join('')}</sg-select>`}
        <sg-switch aria-label="模拟外部连接" ${this.connected ? 'checked' : ''}></sg-switch></div></div>
        <small>模拟连接 · 不启用真实端口，写入仍需手动应用</small></div>
      <div class="ag-line"><strong>工具清单 · ${tools.length}</strong><button class="ag-soft" data-act="ping">测试 tools/list</button></div>
      <div class="ag-block">${tools.map(([name, description]) => `<div class="ag-tool"><code>${name}</code><small>${description}</small></div>`).join('')}</div>
      <strong>实时日志 · 模拟</strong><pre class="ag-log">${esc(this.log.join('\n'))}</pre>`
  }
  render() {
    this.previewStyle.remove()
    this.comparing = false
    if (this.local && this.phase === 'review' && this.count && this.valid())
      this.previewOnBoard()
    this.dataset.phase = this.phase
    this.dataset.tab = String(this.tab)
    if (this.local) this.find('[data-tab="0"]').textContent = '变更'
    this.updateRun()
    this.querySelectorAll<HTMLElement>('[data-tab]').forEach((button) =>
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.tab) === this.tab),
      ),
    )
    this.find('[data-tab="1"]').textContent =
      `变更${this.phase === 'idle' ? '' : ' · ' + this.streaming}`
    const content = this.find('.ag-content')
    const idle = this.phase === 'idle'
    if (this.tab === 0) this.preview()
    if (this.tab === 1)
      content.innerHTML = idle
        ? '<div class="ag-empty">运行后在此逐层核对变更</div>'
        : this.diff()
    if (this.tab === 2)
      content.innerHTML =
        `<strong>上下文</strong><div class="ag-block">${this.context}</div>` +
        (idle
          ? '<small>暂无运行记录</small>'
          : `<strong>Prompt</strong><div class="ag-block ag-prompt">${esc(this.prompt)}</div>${this.trace.join('')}`)
    if (this.tab === 3 && !content.querySelector('.ag-log')) this.showMcp()
    this.footer()
  }
  previewOnBoard() {
    const properties = {
      文字颜色: 'color',
      填充色: 'background',
      圆角: 'border-radius',
      不透明度: 'opacity',
    }
    this.previewStyle.textContent = this.patches
      .map(({ node, field, after }) => {
        const property = properties[field]
        const selector = `.surface main [data-id="${CSS.escape(node.dataset.id!)}"]`
        const reset =
          field === '文字颜色' && getComputedStyle(node).backgroundClip === 'text'
            ? 'background:none!important;'
            : ''
        return `${selector}{${reset}${property}:${after}!important}`
      })
      .join('\n')
    this.append(this.previewStyle)
    this.previewStyle.disabled = false
  }
  preview() {
    const content = this.find('.ag-content'),
      idle = this.phase === 'idle'
    if (this.phase === 'discarded') {
      content.innerHTML = '<div class="ag-empty">草稿已丢弃，可重新运行</div>'
      return
    }
    if (this.local) {
      content.innerHTML = idle
        ? `<div class="ag-empty">${this.editable.length ? '运行后在此逐层核对变更' : '返回画布选择可编辑图层'}</div>`
        : this.scopeReport() + this.diff(true)
      return
    }
    const { name, layers, paper } = this.plans
    const count = idle ? layers.length : this.streaming
    content.innerHTML = `<div class="ag-line"><strong data-user>${esc(name)}</strong><small>${idle ? '示例 · ' : ''}960 × 600</small></div>
      <div class="ag-preview"><iframe sandbox="" tabindex="-1" aria-label="HTML 沙盒预览"></iframe></div>
      <div class="ag-line"><small>HTML 沙盒 · ${count} 个图层</small><small>${idle ? '运行后可烘焙' : '文字与形状独立可编辑'}</small></div>`
    const html = layers
      .slice(0, count)
      .map((layer) => `<div style="${esc(layer.css)}">${esc(layer.text)}</div>`)
      .join('')
    content.querySelector('iframe')!.srcdoc =
      `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{margin:0;overflow:hidden;background:${paper}}div{box-sizing:border-box;position:absolute;white-space:pre-wrap}</style>${html}`
  }
  outside() {
    const allowed = new Set(this.editable)
    return this.patches.filter(
      ({ node }) => !allowed.has(node) || !S.board.contains(node),
    )
  }
  scopeReport() {
    if (!this.scope.length) return ''
    const labels = ['选中', '变更', '跳过', '越界']
    return `<div class="ag-check" data-invalid="${!!this.scope[3]}">${labels.map((label, i) => `<span><strong>${this.scope[i]}</strong>${label}</span>`).join('')}</div>`
  }
  diff(visual = false) {
    const rows = this.local
      ? this.patches
      : this.plans.layers.map((layer) => ({
          name: layer.name,
          field: layer.kind === 'text' ? '文字' : '矩形',
          before: '—',
          after:
            layer.text ||
            layer.css
              .match(/width:(\d+)px;height:(\d+)px/)!
              .slice(1)
              .join(' × '),
        }))
    if (!this.streaming)
      return `<div class="ag-empty">${this.phase === 'running' ? '正在分析…' : '所选属性已符合要求，无需修改'}</div>`
    const swatch = (field: string, value: string) => {
      if (!visual) return ''
      let css = ''
      if (field === '圆角' && CSS.supports('border-radius', value))
        css = `border-radius:${value}`
      if (field === '不透明度') css = `opacity:${value}`
      if (CSS.supports('color', value)) css = `background:${value}`
      return `<span class="ag-swatch" style="${esc(css)}"></span>`
    }
    return (
      `<div class="ag-grid"><strong>图层 / 属性</strong><strong>变更前</strong><strong>变更后</strong></div>` +
      rows
        .slice(0, this.streaming)
        .map(
          (
            { name, field, before, after },
            index,
          ) => `<div class="ag-grid"><div>${this.local ? `<button class="ag-locate" data-locate="${index}" data-user>${esc(S.layerPath(this.patches[index].node))}</button>` : `<span data-user>${esc(name)}</span>`}<small>${field}</small></div>
        <div>${swatch(field, before)}${esc(before)}</div><div data-user>${swatch(field, after)}${esc(after)}</div></div>`,
        )
        .join('')
    )
  }
  footer() {
    const idle = this.phase === 'idle',
      running = this.phase === 'running',
      review = this.phase === 'review',
      applied = this.phase === 'applied'
    const labels = {
      idle: '等待输入',
      running: '回放中',
      review: '待确认',
      applied: '已应用',
      undone: '已撤销',
      discarded: '已丢弃',
    }
    const message = running ? this.trace.length + ' / 5' : labels[this.phase]
    this.find('.ag-status').innerHTML =
      `<strong>${running ? '回放中 · ' : ''}${message}</strong><small>${idle ? '仅在应用后写入画布' : `${this.tokens} tokens · ${this.elapsed.toFixed(2)} s · 模拟`}</small>`
    const button = (
      action: string,
      text: string,
      primary = false,
      disabled = false,
    ) =>
      `<button data-act="${action}" class="${primary ? 'ag-primary' : 'ag-soft'}" ${disabled ? 'disabled' : ''}>${text}</button>`
    const applyLabel = this.local ? `应用 ${this.count} 项修改` : '烘焙为可编辑图层'
    let actions = this.local ? '' : button('close', '返回画布')
    if (running) actions = button('discard', '停止并丢弃')
    if (review) {
      const compare = this.previewStyle.isConnected
        ? button('compare', this.comparing ? '看方案' : '看原图')
        : ''
      actions =
        compare +
        button('discard', '丢弃') +
        button('apply', applyLabel, true, !this.valid() || !this.count)
    }
    if (applied)
      actions =
        button('undo', '撤销应用', false, S.readonly) +
        button('close', '查看画布', true)
    this.find('.ag-actions').innerHTML = actions
  }
  finish(phase: Phase, description: string) {
    // Page switches and history jumps dismiss editor dialogs synchronously.
    if (!this.isConnected) S.modal('AI 设计助手', '', 972).append(this)
    this.phase = phase
    this.note('human.' + phase, description)
    this.render()
  }
  valid() {
    if (
      S.readonly ||
      this.page !== S.pageID() ||
      this.revision !== S.history().index
    )
      return false
    if (this.local && this.phase === 'review' && !this.sameSelection()) return false
    return !this.local || !this.outside().length
  }
  sameSelection() {
    const layers = S.selection()
    return (
      layers.length === this.selected.length &&
      this.selected.every((node, i) => node === layers[i])
    )
  }
  apply() {
    if (this.phase !== 'review' || !this.count) return
    if (this.local && this.outside().length) return S.toast('清除范围外修改后重试')
    if (!this.valid()) return S.toast('文档或权限已变化，请重新运行')
    if (this.local) {
      this.previewStyle.remove()
      const previous = S.history().steps[this.revision]
      S.batch('AI · 局部修改', () => this.patches.forEach((patch) => patch.write()))
      const { steps, index } = S.history()
      if (previous === steps[index]) return this.finish('discarded', '画布未变更')
    } else {
      const { name, paper, layers } = this.plans
      S.newPage(name, () => {
        S.board.dataset.name = name
        Object.assign(S.board.style, {
          width: '960px',
          height: '600px',
          background: paper,
        })
        layers.forEach((layer) =>
          S.add(layer.kind, layer.name, layer.css, layer.text),
        )
        S.select(S.board)
      })
    }
    this.page = S.pageID()
    this.revision = S.history().index
    this.note(tools[this.local ? 5 : 4][0], `${this.count} 个图层`)
    this.finish('applied', '已写入画布')
  }
  undo() {
    if (this.phase !== 'applied') return
    if (!this.valid()) return S.toast('文档或权限已变化，无法直接撤销')
    if (this.local) {
      const ids = new Set(this.selected.map((node) => node.dataset.id))
      const patches = this.patches
      const scope = this.scope
      const excluded = new Set(Array.from(this.excluded, (node) => node.dataset.id))
      S.jump(this.revision - 1)
      S.selectMany(S.nodes().filter((node) => ids.has(node.dataset.id)))
      this.excluded = new Set(
        this.selected.filter((node) => excluded.has(node.dataset.id)),
      )
      const restored = new Map(this.selected.map((node) => [node.dataset.id, node]))
      this.patches = patches.map((patch) => ({
        ...patch,
        node: restored.get(patch.node.dataset.id)!,
      }))
      this.scope = scope
      this.showContext()
    } else {
      S.openPage(this.origin)
      S.setPages(
        S.pageList().filter((page) => page.id !== this.page),
        this.origin,
      )
      S.dropPage(this.page)
    }
    this.finish('undone', '已恢复应用前状态')
  }
}
customElements.define('sigma-agent', SigmaAgent)
const dock = document.createElement('div')
dock.className = 'ag-dock island'
const closeDock = () => {
  dock.remove()
  dock.querySelector('sigma-agent')?.remove()
}
const openAgent = (local: boolean, drafts = ['', '']) => {
  closeDock()
  S.close()
  const assistant = new SigmaAgent()
  assistant.drafts = drafts
  if (!local) return S.modal('AI 设计助手', '', 972).append(assistant)
  document.querySelector('.surface')!.append(dock)
  dock.append(assistant)
}
document.addEventListener('sigma:refresh', () => {
  const assistant = dock.querySelector<SigmaAgent>('sigma-agent')
  if (!assistant) return
  if (!assistant.sameSelection()) {
    clearTimeout(assistant.timer)
    assistant.drafts[1] = assistant.input.value
    assistant.setMode(true)
  } else if (assistant.busy && !assistant.valid()) {
    clearTimeout(assistant.timer)
    assistant.finish('discarded', '画布已变化，重新运行以预览')
  } else {
    assistant.showContext()
    assistant.updateRun()
  }
})
document.addEventListener('sigma:document', closeDock)
document.addEventListener('keydown', (event) => {
  if (
    !dock.isConnected ||
    event.isComposing ||
    event.defaultPrevented ||
    event.key !== 'Escape' ||
    document.querySelector('.sg-panel,[contenteditable],.wh:not([hidden])')
  )
    return
  event.preventDefault()
  closeDock()
  document
    .querySelector<HTMLButtonElement>('footer .st-agent')!
    .focus({ preventScroll: true })
})
S.agent = () =>
  dock.isConnected
    ? closeDock()
    : openAgent(S.selection().some((node) => node !== S.board))
S.closeAgent = closeDock
