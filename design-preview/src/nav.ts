const nav = document.querySelector<HTMLElement>('.navigator')!
const part = (selector: string) => nav.querySelector<HTMLElement>(selector)!
const docBar = part('.document'),
  docName = part('.document strong'),
  pagesBar = part('.page-select')
const tabs = part('.tabs'),
  panel = part('.lucide-panel-left')
part('.lucide-chevrons-down-up').remove()
const filter = part('.filter'),
  funnel = part('.lucide-list-filter'),
  list = part('.layer-list')
const original = Array.from(list.querySelectorAll('.layer'))
const symbols = original.map((row) => row.querySelector(':scope > svg')!.outerHTML)
const firstIcons = new Map<string, string>(
  symbols.map((icon, index) => [String(index + 1), icon]),
)
const arrow = part('.fold svg').outerHTML,
  eye = part('.lucide-eye').outerHTML,
  lock = part('.lucide-lock-keyhole').outerHTML
const kindIcons = {
  frame: 0,
  group: 1,
  component: 2,
  text: 3,
  image: 11,
  vector: 15,
  rectangle: 16,
}
const kinds = {
  frame: '画框',
  group: '组',
  component: '组件',
  text: '文本',
  image: '图片',
  vector: '矢量',
  rectangle: '矩形',
  ellipse: '椭圆',
  line: '线条',
}
Object.assign(kinds, {
  rect: '矩形',
  round: '圆角矩形',
  circle: '椭圆',
  diamond: '菱形',
  pen: '钢笔路径',
  pencil: '铅笔路径',
  triangle: '三角形',
  star: '星形',
})
const bind = (control: Element, label: string, run: () => void) => {
  control.setAttribute('data-tip', label)
  control.setAttribute('aria-label', label)
  control.setAttribute('role', 'button')
  control.setAttribute('tabindex', '0')
  control.addEventListener('click', (event) => {
    event.stopPropagation()
    run()
  })
  control.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.target !== control || !['Enter', ' '].includes(event.key)) return
    event.preventDefault()
    event.stopPropagation()
    run()
  })
}
type Choice = [string, () => void, string?, string?] | null
const menu = (anchor: Element, title: string, choices: Choice[]) => {
  const body = S.pop(anchor, title, '', 252)
  body.dataset.menu = ''
  for (const choice of choices) {
    if (!choice) {
      body.append(document.createElement('hr'))
      continue
    }
    const [label, run, hint, icon] = choice
    const button = document.createElement('button')
    button.className = 'sg-action nv-option'
    button.innerHTML = `${icon ? S.icon(icon, 16) : ''}<span>${S.esc(label)}</span><small>${S.esc(hint || '')}</small>`
    button.onclick = () => {
      S.close()
      run()
    }
    body.append(button)
  }
  return body
}
const blocked = (node?: HTMLElement) => {
  if (!S.readonly && (!node || !S.locked(node))) return false
  S.toast(S.readonly ? '当前文档只读' : '请先解锁图层')
  return true
}
const rename = (title: string, before: string, apply: (name: string) => void) => {
  if (blocked()) return
  const body = S.modal(
    title,
    `<form class="nv-name" novalidate><input aria-label="${S.esc(title)}" maxlength="100"><button class="sg-primary">确定</button></form>`,
    340,
  )
  const input = body.querySelector('input')
  input.value = before
  input.select()
  body.querySelector('form').onsubmit = (event) => {
    event.preventDefault()
    if (!input.value.trim()) return input.focus()
    S.close()
    if (!blocked()) apply(input.value.trim())
  }
}

type Page = { id: string; name: string }
let pages: Page[] = [
  { id: '1', name: 'Page 1' },
  { id: '2', name: 'Pricing' },
  { id: '3', name: 'Style guide' },
]
let active = pages[0],
  serial = pages.length,
  library = false,
  category = ''
const pageLabel = document.createElement('span')
pageLabel.dataset.user = ''
pagesBar.firstElementChild!.nextSibling!.replaceWith(pageLabel)
pageLabel.textContent = pageLabel.dataset.tip = active.name
const assets = [
  [
    '按钮',
    'Start building  →',
    'width:166px;height:46px;border-radius:28px;background:#171727;color:white;font:600 15px/46px Inter;text-align:center',
  ],
  [
    '主按钮',
    'Get started',
    'width:146px;height:44px;border-radius:11px;background:#514bfa;color:white;font:600 15px/44px Inter;text-align:center',
  ],
  [
    '状态标签',
    '●  In progress',
    'width:116px;height:30px;border-radius:20px;background:#ecebff;color:#5044de;font:600 13px/30px Inter;text-align:center',
  ],
  [
    '数据卡片',
    'Weekly activity\n24.8k  ↗',
    'width:190px;height:108px;padding:18px;border-radius:18px;background:#fff;color:#202338;font:650 18px/34px Inter;box-shadow:0 4px 22px #1d1d481c;border:1px solid #ecedf6',
  ],
  [
    '品牌标志',
    '◉ Orbit',
    'width:150px;font:800 34px/44px Inter;letter-spacing:-2px;color:#282657',
  ],
  [
    '渐变圆球',
    '',
    'width:122px;height:122px;border-radius:50%;background:radial-gradient(circle at 32% 25%,#efffff,#968bff 44%,#4731e4 75%,#28189e)',
  ],
  [
    '搜索框',
    '⌕   Search…',
    'width:228px;height:40px;padding-left:14px;font:500 14px/38px Inter;color:#73788c;background:white;border:1px solid #dddfea;border-radius:10px',
  ],
  [
    '用户头像',
    'AM',
    'width:64px;height:64px;text-align:center;border-radius:50%;background:#d4f9eb;color:#126b52;font:700 22px/64px Inter',
  ],
  [
    '导航栏',
    'Home      Projects      Team',
    'width:258px;height:44px;background:#23243d;color:white;text-align:center;font:500 14px/44px Inter;border-radius:12px',
  ],
  [
    '提示消息',
    '✓   Changes saved',
    'width:184px;height:42px;text-align:center;border-radius:9px;background:#d4f9eb;color:#126b52;font:600 15px/42px Inter',
  ],
  [
    '价格卡片',
    'Pro\n$18 / month',
    'width:188px;height:112px;padding:20px;background:linear-gradient(135deg,#7772ff,#514bfa);color:white;font:650 21px/34px Inter;border-radius:16px',
  ],
  [
    '进度条',
    '',
    'width:196px;height:12px;border-radius:8px;background:linear-gradient(90deg,#514bfa 68%,#e1dcff 68%)',
  ],
]
const palette = [
  ['品牌紫', '#514bfa'],
  ['薄荷绿', '#16b680'],
  ['暮蓝', '#23243d'],
  ['珊瑚', '#ff906e'],
  ['薰衣草', '#e1dcff'],
  ['云白', '#f5f6fb'],
  ['晴空', '#3399ff'],
  ['琥珀', '#ffb232'],
  ['玫瑰', '#e54d78'],
  ['墨黑', '#171727'],
  ['石灰', '#818598'],
  ['纯白', '#ffffff'],
]
const seed = (page: Page, board: HTMLElement) => {
  board.dataset.name = page.name
  const add = (kind: string, name: string, css: string, text = '') => {
    name = window.localized(name)
    if (board === S.board) return S.add(kind, name, css, text)
    const layer = document.createElement('div')
    layer.className = 'sg-node'
    Object.assign(layer.dataset, {
      kind,
      name,
      id: `preview-${page.id}-${board.childElementCount}`,
    })
    layer.style.cssText = `position:absolute;z-index:${board.childElementCount + 4};white-space:pre-wrap;${css}`
    layer.textContent = text
    board.append(layer)
    return layer
  }
  if (page.id === '2') {
    add(
      'text',
      'Pricing',
      'left:60px;top:60px;font:750 56px Inter;letter-spacing:-3px',
      'Simple pricing.',
    )
    ;['Starter\n$0', 'Pro\n$18', 'Business\n$49'].forEach((label, index) => {
      const colors =
        index === 1
          ? 'background:#514bfa;color:white'
          : 'background:#f5f6fb;color:#202138'
      add(
        'component',
        label.split('\n')[0],
        `left:${60 + index * 280}px;top:190px;width:250px;height:236px;border-radius:24px;padding:32px;font:650 30px/2 Inter;${colors}`,
        label,
      )
    })
    add(
      'component',
      '返回首页',
      'left:60px;top:470px;width:140px;height:44px;border-radius:22px;background:#171727;color:white;font:600 15px/44px Inter;text-align:center',
      '←  Back home',
    )
  }
  if (page.id === '3') {
    add(
      'text',
      '品牌色',
      'left:60px;top:65px;font:750 48px Inter',
      'Orbit  /  Colors',
    )
    palette
      .slice(0, 6)
      .forEach(([name, color], index) =>
        add(
          'rectangle',
          name,
          `left:${60 + index * 135}px;top:180px;width:116px;height:116px;border-radius:22px;background:${color}`,
        ),
      )
    assets
      .slice(0, 3)
      .forEach(([name, text, css], index) =>
        add('component', name, `left:${60 + index * 202}px;top:360px;${css}`, text),
      )
  }
}
S.previewBoard = (id: string) => {
  const page = pages.find((page) => page.id === id)
  if (!page) return null
  const saved = S.getBoard(id)
  if (saved) return saved
  const board = document.createElement('article')
  Object.assign(board.dataset, { kind: 'frame', id: `preview-${id}` })
  seed(page, board)
  return board
}
const activate = (page: Page) => {
  active = page
  pageLabel.textContent = pageLabel.dataset.tip = page.name
  setTab(false)
}
const switchPage = (page: Page, initialize?: () => void) => {
  activate(page)
  S.page(page.id, () => {
    seed(page, S.board)
    if (initialize) initialize()
    else S.select(S.board)
  })
}
S.pageList = () => pages.map(({ id, name }) => ({ id, name }))
S.setPages = (saved: Page[], activeId: string) => {
  docName.dataset.tip = docName.textContent!
  pages = saved.map(({ id, name }) => ({ id, name }))
  serial = Math.max(
    3,
    ...pages.map(({ id }) => Number(id)).filter(Number.isSafeInteger),
  )
  folded.clear()
  activate(pages.find((page) => page.id === activeId)!)
}
S.resetPages = (name = window.localized('页面 1')) =>
  S.setPages([{ id: '1', name }], '1')
S.openPage = (id: string) => {
  const page = pages.find((page) => page.id === id)
  if (page) switchPage(page)
}
S.newPage = (name: string, initialize?: () => void) => {
  if (blocked()) return
  const page = { id: String(++serial), name }
  pages.push(page)
  switchPage(page, initialize)
  return page.id
}
const addPage = () => {
  let number = pages.length + 1
  const prefix = S.lang === 'en' ? 'Page' : '页面'
  while (pages.some((page) => page.name === `${prefix} ${number}`)) number++
  S.newPage(`${prefix} ${number}`)
}
const copyPage = (page: Page) => {
  if (blocked()) return
  const copy = {
    id: String(++serial),
    name: page.name + (S.lang === 'en' ? ' copy' : ' 副本'),
  }
  S.clonePage(page.id, copy.id)
  pages.splice(pages.indexOf(page) + 1, 0, copy)
  switchPage(copy)
}
const renamePage = (page: Page) =>
  rename('重命名页面', page.name, (name) => {
    page.name = name
    if (page === active) pageLabel.textContent = pageLabel.dataset.tip = name
  })
const deletePage = (page: Page) => {
  if (blocked()) return
  const body = S.modal(
    '删除页面',
    `<div class="nv-info">删除「${S.esc(page.name)}」及其中所有图层？此操作无法撤销。</div><button class="sg-primary">删除页面</button>`,
    330,
  )
  body.querySelector('button').onclick = () => {
    S.close()
    if (blocked()) return
    const index = pages.indexOf(page)
    pages.splice(index, 1)
    if (page === active) switchPage(pages[Math.min(index, pages.length - 1)])
    S.dropPage(page.id)
  }
}
const pageMenu = (anchor: Element, page: Page) => {
  const choices: Choice[] = [
    ['切换到此页面', () => switchPage(page), page === active ? '✓' : ''],
  ]
  if (!S.readonly) {
    choices.push(
      null,
      ['重命名页面', () => renamePage(page)],
      ['复制页面', () => copyPage(page)],
    )
    if (pages.length > 1) choices.push(null, ['删除页面', () => deletePage(page)])
  }
  const panel = menu(anchor, page.name, choices).parentElement!
  panel.dataset.namedPanel = ''
}
const showPages = () => {
  const choices: Choice[] = pages.map((page) => [
    page.name,
    () => switchPage(page),
    page === active ? '✓' : '',
  ])
  if (!S.readonly) {
    choices.push(
      null,
      ['新增页面', addPage, '＋'],
      ['重命名当前页面', () => renamePage(active)],
      ['复制当前页面', () => copyPage(active)],
    )
    if (pages.length > 1)
      choices.push(null, ['删除当前页面', () => deletePage(active)])
  }
  const body = menu(pagesBar, '页面', choices)
  pages.forEach((page, index) => {
    const button = body.children[index] as HTMLElement
    button.firstElementChild!.setAttribute('data-user', '')
    button.dataset.tip = '右键管理页面'
    button.oncontextmenu = (event) => {
      event.preventDefault()
      pageMenu(pagesBar, page)
    }
  })
}
const info = () =>
  S.modal(
    '文档信息',
    `<div class="nv-info"><span data-user>${S.esc(docName.textContent)}</span><br>${pages.length} 个页面 · 当前页 ${S.nodes().length} 个图层<br>修改保留在当前浏览器会话中。</div>`,
    340,
  )
const renameDoc = () =>
  rename('重命名文档', docName.textContent!, (name) => {
    docName.textContent = docName.dataset.tip = name
  })
const importMenu = () =>
  menu(docBar, '导入', [
    ['导入 JSON', () => !blocked() && S.importJSON()],
    null,
    ['插入图片', () => !blocked(S.board) && S.useTool('image')],
    ['插入 SVG', () => !blocked(S.board) && S.insertSVG()],
  ])
bind(docBar, '文档菜单', () => {
  const choices: Choice[] = [
    ['返回工作台', S.home, '', 'back'],
    null,
    ['新建文件', S.newFile, '', 'plus'],
    ['重命名文档', renameDoc, '', 'rename'],
    ['文档信息', info, '', 'info'],
    null,
    ['新增页面', addPage, '', 'file'],
    ['管理页面', showPages, '›', 'pages'],
    null,
    ['导入', importMenu, '›', 'import'],
    ['导出…', S.showExport, '', 'export'],
    ['保存当前页副本', S.savePage, 'Ctrl S', 'save'],
    null,
    ['偏好设置', S.preferences, '', 'settings'],
    ['命令面板', S.command, 'Ctrl K', 'search'],
    ['沉浸模式', S.immersive, 'Tab', 'expand'],
    null,
    ['实验室', S.lab, '', 'lab'],
  ]
  if (S.isDemo() && !S.readonly)
    choices.push(['重置演示', S.restartDemo, '', 'recover'])
  menu(docBar, '文档', choices)
})
const cloud = part('.lucide-cloud-check')
bind(cloud, '保存与版本', S.docStatus)
bind(pagesBar, '切换及管理页面', showPages)
pagesBar.oncontextmenu = (event) => {
  event.preventDefault()
  pageMenu(pagesBar, active)
}
bind(part('.lucide-plus'), '新增页面', addPage)

const search = document.createElement('input')
search.type = 'search'
filter.replaceChildren(filter.firstElementChild!, search, funnel)
const folded = new Set<string>()
const groups = new Set<string>()
const sections = ['组件', '颜色', '文字样式', '效果样式'] as const
const query = () => search.value.trim().toLowerCase()
const match = (label: string) => label.toLowerCase().includes(query())
const reset = () => {
  category = ''
  search.value = ''
  list.scrollTop = 0
  render()
}
const setTab = (showAssets: boolean) => {
  library = showAssets
  tabs.classList.toggle('nv-assets', library)
  const placeholders =
    S.lang === 'en' ? ['Search layers', 'Search assets'] : ['搜索图层', '搜索资源']
  search.placeholder = placeholders[Number(library)]
  search.setAttribute('aria-label', search.placeholder)
  reset()
}
bind(tabs.children[0], '图层', () => setTab(false))
bind(tabs.children[1], '资源', () => setTab(true))
bind(panel, '收起或展开侧栏', () => nav.classList.toggle('nv-mini'))
const foldAll = () => {
  const parents = library
    ? sections
    : S.nodes()
        .filter((el) => el.querySelector('[data-id]'))
        .map((el) => el.dataset.id)
  const collection = library ? groups : folded
  const expand = parents.some((id) => collection.has(id))
  for (const id of parents) expand ? collection.delete(id) : collection.add(id)
  reset()
}
bind(funnel, '筛选', () => {
  const options: [string, string][] = [['', '全部']]
  if (library) sections.forEach((section) => options.push([section, section]))
  else {
    const used = new Set<string>(S.nodes().map((el) => el.dataset.kind))
    for (const kind of used) options.push([kind, kinds[kind] || kind])
    options.push(['hidden', '已隐藏'], ['locked', '已锁定'])
  }
  const choices: Choice[] = options.map(([key, name]) => [
    name,
    () => {
      category = key
      render()
    },
    category === key ? '✓' : '',
  ])
  if (!library) choices.splice(-2, 0, null)
  choices.push(null, ['折叠或展开全部', foldAll])
  menu(funnel, library ? '筛选资源' : '筛选图层', choices)
})
filter.onclick = () => search.focus()
search.oninput = () => render()
search.onkeydown = (event) => {
  if (event.isComposing) return
  if (event.key === 'Escape') {
    event.stopPropagation()
    reset()
    search.blur()
  }
  if (event.key === 'Enter')
    list.querySelector<HTMLElement>('.layer,.nv-tile')?.click()
}

type Section = (typeof sections)[number]
const font = (
  name: string,
  size: number,
  weight: number,
  line: number | 'normal',
  family = 'Inter',
) => ({ section: '文字样式' as const, name, size, weight, line, family })
const colorStyle = (name: string, color: string, alpha = 100) => ({
  section: '颜色' as const,
  name,
  color,
  alpha,
})
const shadow = (
  name: string,
  y: number,
  blur: number,
  alpha: number,
  color = '#161838',
  x = 0,
  inset = false,
) => ({ section: '效果样式' as const, name, x, y, blur, alpha, color, inset })
const styles = [
  ...palette.map(([name, color]) => colorStyle(name, color)),
  font('展示标题', 56, 800, 64),
  font('大标题', 36, 700, 44),
  font('小标题', 24, 600, 32),
  font('正文', 16, 400, 26),
  font('按钮文字', 14, 600, 20),
  font('辅助说明', 12, 400, 18),
  font('代码', 14, 500, 22, 'monospace'),
  shadow('轻投影', 2, 6, 12),
  shadow('悬浮卡片', 8, 22, 18),
  shadow('弹层阴影', 18, 42, 24),
  shadow('品牌光晕', 0, 20, 48, '#514bfa'),
  shadow('内凹', 2, 6, 22, '#161838', 0, true),
  shadow('硬阴影', 5, 0, 95, '#23243d', 5),
]
type Style = (typeof styles)[number]
const entries = [
  ...assets.map(([name, text, css]) => ({
    section: '组件' as const,
    name,
    text,
    css,
  })),
  ...styles,
]
type Resource = (typeof entries)[number]
const tint = (style: Exclude<Style, { section: '文字样式' }>) =>
  style.color +
  Math.round((style.alpha * 255) / 100)
    .toString(16)
    .padStart(2, '0')
const shadowCSS = (style: ReturnType<typeof shadow>) =>
  `${style.inset ? 'inset ' : ''}${style.x}px ${style.y}px ${style.blur}px ${tint(style)}`
const description = (entry: Resource) => {
  if (entry.section === '组件') return entry.text
  if (entry.section === '颜色')
    return entry.color + (entry.alpha < 100 ? ` · ${entry.alpha}%` : '')
  if (entry.section === '文字样式')
    return `${entry.family} · ${entry.weight} · ${entry.size}/${entry.line}`
  return `${entry.inset ? '内阴影' : '投影'} · ${entry.x}, ${entry.y} · ${entry.blur}px`
}
const numberField = (
  key: string,
  label: string,
  value: number,
  min = 1,
  max = 500,
) =>
  `<label class="sg-row">${label}<input type="number" step="any" name="${key}" min="${min}" max="${max}" value="${value}"></label>`
const selectField = (key: string, label: string, value: string, options: string[]) =>
  `<label class="sg-row">${label}<sg-select aria-label="${label}" name="${key}" value="${S.esc(value)}">${options.map((option) => `<sg-option value="${S.esc(option)}">${S.esc(option)}</sg-option>`).join('')}</sg-select></label>`
const styleFields = (style: Style) => {
  if (style.section === '文字样式')
    return (
      selectField('family', '字体', style.family, [
        ...new Set([style.family, 'Inter', 'DM', 'Arial', 'serif', 'monospace']),
      ]) +
      numberField('size', '字号', style.size) +
      (style.line === 'normal'
        ? '<div class="sg-row">行高<span>自动</span></div>'
        : numberField('line', '行高', style.line, 1, 1000)) +
      numberField('weight', '字重', style.weight, 100, 900)
    )
  const color = `<div class="sg-row">颜色<sg-color aria-label="颜色" value="${S.esc(style.color)}" alpha="${style.alpha}"></sg-color></div>`
  if (style.section === '颜色') return color
  return (
    color +
    numberField('x', '水平偏移', style.x, -500) +
    numberField('y', '垂直偏移', style.y, -500) +
    numberField('blur', '模糊', style.blur, 0) +
    `<div class="sg-row">内阴影<sg-switch aria-label="内阴影" ${style.inset ? 'checked' : ''}></sg-switch></div>`
  )
}
const readStyle = (
  form: HTMLFormElement,
  section: Style['section'],
  name: string,
) => {
  const number = (key: string) =>
    form.querySelector<HTMLInputElement>(`[name=${key}]`)!.valueAsNumber
  if (section === '文字样式')
    return font(
      name,
      number('size'),
      number('weight'),
      form.querySelector('[name=line]') ? number('line') : 'normal',
      form.querySelector('sg-select')!.value,
    )
  const color = form.querySelector('sg-color')!
  if (section === '颜色') return colorStyle(name, color.value, color.alpha)
  return shadow(
    name,
    number('y'),
    number('blur'),
    color.alpha,
    color.value,
    number('x'),
    form.querySelector('sg-switch')!.checked,
  )
}
const editStyle = (style: Style, create = false) => {
  if (blocked()) return
  const body = S.modal(
    (create ? '新建' : '编辑') + style.section,
    `<form class="nv-style" novalidate>
    <label class="sg-row">名称<input name="name" maxlength="80" value="${S.esc(create || styles.includes(style) ? window.localized(style.name) : style.name)}"></label>${styleFields(style)}
    <button class="sg-primary">保存样式</button></form>`,
    330,
  )
  const form: HTMLFormElement = body.querySelector('form')
  const input = form.querySelector('input')!
  input.select()
  form.onsubmit = (event) => {
    event.preventDefault()
    if (blocked()) return
    if (!input.value.trim()) return input.focus()
    for (const field of form.querySelectorAll<HTMLInputElement>(
      'input[type=number]',
    )) {
      if (field.value && field.validity.valid) continue
      S.toast(
        S.lang === 'en'
          ? `Enter a value from ${field.min} to ${field.max}`
          : `请输入 ${field.min} 到 ${field.max} 之间的数值`,
      )
      return field.focus()
    }
    const changed = readStyle(form, style.section, input.value.trim())
    if (create) entries.push(changed)
    else entries[entries.indexOf(style)] = changed
    groups.delete(style.section)
    search.value = ''
    S.close()
    if (library) render()
    else setTab(true)
    list
      .querySelector<HTMLElement>(`[data-resource="${entries.indexOf(changed)}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }
}
S.savePaintStyle = (entry) => {
  if (entry.type === 'solid')
    return editStyle(colorStyle('新颜色', entry.color, entry.alpha), true)
  editStyle(
    shadow(
      '新效果样式',
      entry.y,
      entry.blur,
      entry.alpha,
      entry.color,
      entry.x,
      entry.type === 'inner',
    ),
    true,
  )
}
S.saveTextStyle = () => {
  const css = getComputedStyle(S.current)
  const family = css.fontFamily.split(',')[0].trim().replaceAll('"', '')
  const size = parseFloat(css.fontSize)
  const line = css.lineHeight === 'normal' ? 'normal' : parseFloat(css.lineHeight)
  editStyle(font('新文字样式', size, Number(css.fontWeight), line, family), true)
}
const newStyle = (section: Section) => {
  if (section === '颜色') return editStyle(colorStyle('新颜色', '#514bfa'), true)
  if (section === '文字样式') return editStyle(font('新文字样式', 16, 400, 24), true)
  if (section === '效果样式') editStyle(shadow('新效果样式', 6, 16, 20), true)
}
const apply = (entry: Resource, drop?: DragEvent) => {
  if (entry.section === '组件') {
    if (blocked(S.board)) return
    const sample = list.querySelector<HTMLElement>(
      `[data-resource="${entries.indexOf(entry)}"]>span>span`,
    )!
    const rect = S.board.getBoundingClientRect()
    const left = drop
      ? (drop.clientX - rect.left) / S.zoom
      : (S.board.offsetWidth - sample.offsetWidth) / 2
    const top = drop
      ? (drop.clientY - rect.top) / S.zoom
      : (S.board.offsetHeight - sample.offsetHeight) / 2
    return S.add(
      'component',
      window.localized(entry.name),
      `left:${Math.max(0, Math.round(left))}px;top:${Math.max(0, Math.round(top))}px;${entry.css}`,
      entry.text,
    )
  }
  const nodes: HTMLElement[] = drop
    ? [(drop.target as Element).closest<HTMLElement>('[data-id]')!]
    : S.selection()
  if (!nodes.length) nodes.push(S.board)
  if (nodes.some((node) => blocked(node))) return
  const hasText = (node: HTMLElement) =>
    node.dataset.kind === 'text' ||
    Array.from(node.childNodes).some(
      (child) => child.nodeType === Node.TEXT_NODE && child.textContent?.trim(),
    )
  if (entry.section === '文字样式' && !nodes.some(hasText))
    return S.toast('请选择包含文字的图层')
  for (const node of nodes) {
    if (entry.section === '文字样式') {
      if (hasText(node))
        node.style.font = `${entry.weight} ${entry.size}px/${entry.line === 'normal' ? 'normal' : entry.line + 'px'} ${entry.family}`
    } else if (entry.section === '效果样式') node.style.boxShadow = shadowCSS(entry)
    else if (node.dataset.kind === 'text') {
      if (node.style.backgroundClip === 'text') node.style.background = ''
      node.style.color = tint(entry)
    } else node.style.background = tint(entry)
  }
  if (drop) S.select(nodes[0])
  S.commit(`应用${entry.section} · ${entry.name}`)
}
const assetType = 'application/x-sigma-asset'
const tile = (entry: Resource) => {
  const card = document.createElement('div'),
    button = document.createElement('button')
  card.className = 'nv-card'
  button.className = 'nv-tile'
  button.dataset.resource = String(entries.indexOf(entry))
  button.dataset.tip = `${entry.section === '组件' ? '插入' : '应用'}${entry.name}，或拖到画布`
  button.innerHTML = `<span></span><b>${S.esc(entry.name)}</b>`
  if (entry.section !== '组件' && !styles.includes(entry))
    button.querySelector('b')!.dataset.user = ''
  const preview = button.querySelector('span')!
  if (entry.section === '组件') {
    const sample = document.createElement('span')
    sample.style.cssText = entry.css
    sample.textContent = entry.text
    preview.append(sample)
  } else {
    const detail = document.createElement('small')
    detail.textContent = description(entry)
    button.append(detail)
    if (entry.section === '颜色') preview.style.background = tint(entry)
    if (entry.section === '文字样式') {
      preview.style.font = `${entry.weight} ${Math.min(30, entry.size)}px ${entry.family}`
      preview.textContent = 'Aa'
    }
    if (entry.section === '效果样式') preview.style.boxShadow = shadowCSS(entry)
    const edit = document.createElement('button')
    edit.className = 'nv-edit'
    edit.ariaLabel = edit.dataset.tip = `编辑${entry.name}`
    edit.textContent = '•••'
    edit.disabled = S.readonly
    edit.onclick = () => editStyle(entry)
    button.oncontextmenu = (event) => {
      event.preventDefault()
      editStyle(entry)
    }
    card.append(edit)
  }
  button.onclick = () => apply(entry)
  button.draggable = !S.readonly
  button.ondragstart = (event) =>
    event.dataTransfer!.setData(assetType, button.dataset.resource!)
  card.prepend(button)
  return card
}
const resources = () => {
  list.replaceChildren()
  for (const group of sections) {
    if (category && category !== group) continue
    const matches = entries.filter(
      (entry) =>
        entry.section === group &&
        match(
          `${entry.name} ${window.english(entry.name)} ${description(entry)} ${group} ${window.english(group)}`,
        ),
    )
    if (!matches.length) continue
    const header = document.createElement('div')
    header.className = 'nv-heading'
    const heading = document.createElement('button')
    const closed = !query() && groups.has(group)
    heading.className = 'nv-group'
    heading.innerHTML = `${arrow}${group === '颜色' ? '颜色样式' : group}<small>${matches.length}</small>`
    heading.setAttribute('aria-expanded', String(!closed))
    heading.onclick = () => {
      closed ? groups.delete(group) : groups.add(group)
      search.value = ''
      render()
    }
    header.append(heading)
    if (group !== '组件') {
      const plus = document.createElement('button')
      plus.className = 'nv-add'
      plus.ariaLabel = plus.dataset.tip = `新建${group}`
      plus.disabled = S.readonly
      plus.textContent = '＋'
      plus.onclick = () => newStyle(group)
      header.append(plus)
    }
    list.append(header)
    if (closed) continue
    const grid = document.createElement('div')
    grid.className = group === '组件' ? 'nv-grid' : 'nv-styles'
    grid.append(...matches.map(tile))
    list.append(grid)
  }
  for (const sample of list.querySelectorAll<HTMLElement>('.nv-tile>span>span')) {
    const preview = sample.parentElement!
    sample.style.transform = `scale(${Math.min(1, (preview.clientWidth - 14) / sample.offsetWidth, (preview.clientHeight - 14) / sample.offsetHeight)})`
  }
}
S.board.addEventListener('dragover', (event) => {
  if (event.dataTransfer.types.includes(assetType)) event.preventDefault()
})
S.board.addEventListener('drop', (event) => {
  const key = event.dataTransfer.getData(assetType)
  if (!key || !entries[Number(key)]) return
  event.preventDefault()
  event.stopPropagation()
  apply(entries[Number(key)], event)
})

const toggleLock = (node: HTMLElement) => {
  if (blocked(node.parentElement!.closest<HTMLElement>('[data-id]') ?? undefined))
    return
  if (node.dataset.locked === 'true') delete node.dataset.locked
  else node.dataset.locked = 'true'
  S.commit(node.dataset.locked ? '锁定图层' : '解锁图层')
}
const toggleHidden = (node: HTMLElement) => {
  if (blocked(node)) return
  node.toggleAttribute('hidden')
  S.commit(node.hidden ? '隐藏图层' : '显示图层')
}
const layerNameInput = (row: HTMLElement, name: string) => {
  const input = document.createElement('input')
  input.ariaLabel = window.localized('重命名图层')
  input.maxLength = 100
  input.value = name
  input.spellcheck = false
  for (const type of ['click', 'dblclick', 'contextmenu'])
    input.addEventListener(type, (event) => event.stopPropagation())
  input.onkeydown = (event) => {
    event.stopPropagation()
    if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Escape') input.value = ''
    row.focus({ preventScroll: true })
  }
  return input
}
const renameLayer = (node: HTMLElement) => {
  if (blocked(node)) return
  const row = rows.get(node)!
  const label = row.querySelector<HTMLElement>('.nv-label')!
  const input = layerNameInput(row, node.dataset.name!)
  const tip = row.dataset.tip!
  delete row.dataset.tip
  row.draggable = false
  label.replaceChildren(input, ...label.children)
  input.onblur = () => {
    const name = input.value.trim()
    input.replaceWith(node.dataset.name!)
    row.draggable = node !== S.board && !S.locked(node)
    row.dataset.tip = tip
    if (!name || name === node.dataset.name || blocked(node)) return
    node.dataset.name = name
    S.commit('重命名图层')
  }
  input.select()
}
const context = (event: MouseEvent, node: HTMLElement) => {
  event.preventDefault()
  event.stopPropagation()
  const choices: [string, string, () => void][] = []
  if (!S.locked(node))
    choices.push(
      ['重命名', 'F2', () => renameLayer(node)],
      [node.hidden ? '显示' : '隐藏', '', () => toggleHidden(node)],
    )
  const parent = node.parentElement!.closest('[data-id]')
  if (!S.readonly && (!parent || !S.locked(parent)))
    choices.push([
      node.dataset.locked === 'true' ? '解锁' : '锁定',
      '',
      () => toggleLock(node),
    ])
  S.layerMenu(node, event, choices)
}
const layerType = 'application/x-sigma-layer'
const reorder = (row: HTMLElement, node: HTMLElement) => {
  row.ondragstart = (event) => {
    if (node === S.board || blocked(node)) return event.preventDefault()
    event.dataTransfer!.setData(layerType, node.dataset.id!)
  }
  row.ondragover = (event) => {
    if (!event.dataTransfer!.types.includes(layerType)) return
    event.preventDefault()
    const rect = row.getBoundingClientRect()
    const fraction = (event.clientY - rect.top) / rect.height
    const container = ['frame', 'group', 'component'].includes(node.dataset.kind!)
    if (node === S.board || (container && fraction >= 0.25 && fraction <= 0.75))
      row.dataset.edge = 'inside'
    else row.dataset.edge = fraction < 0.5 ? 'top' : 'bottom'
  }
  row.ondragleave = (event) => {
    if (!row.contains(event.relatedTarget as Node)) delete row.dataset.edge
  }
  row.ondrop = (event) => {
    const id = event.dataTransfer!.getData(layerType)
    const edge = row.dataset.edge
    delete row.dataset.edge
    if (!id || !edge) return
    event.preventDefault()
    event.stopPropagation()
    const source = S.nodes().find((el) => el.dataset.id === id)
    const parent = edge === 'inside' ? node : node.parentElement!
    if (!source || source === S.board || source === node || source.contains(parent))
      return
    if (blocked(source) || blocked(parent)) return
    let before: Element | null = null
    if (edge === 'top') before = node
    if (edge === 'bottom') before = node.nextElementSibling
    folded.delete(parent.dataset.id!)
    S.moveLayer(source, parent, before)
  }
}
const makeRow = (node: HTMLElement) => {
  const row = document.createElement('div')
  row.innerHTML = `<span class="fold"></span>${firstIcons.get(node.dataset.id!) || symbols[kindIcons[node.dataset.kind!] ?? 16]}<span class="nv-label"></span><span class="layer-state"><button class="nv-lock">${lock}</button><button class="nv-eye">${eye}</button></span>`
  row.tabIndex = 0
  row.onclick = (event) => S.choose(node, event)
  row.ondblclick = (event) => {
    if (!(event.target as Element).closest('button,.fold')) renameLayer(node)
  }
  row.oncontextmenu = (event) => context(event, node)
  row.onkeydown = (event) => {
    if (event.target !== row) return
    if (event.key === 'F2') renameLayer(node)
    if (event.key === 'Enter') S.choose(node, event)
  }
  row.querySelector<HTMLElement>('.fold')!.onclick = (event) => {
    if (!row.classList.contains('branch')) return
    event.stopPropagation()
    const id = node.dataset.id!
    folded.has(id) ? folded.delete(id) : folded.add(id)
    render()
  }
  const controls = row.querySelectorAll('button')
  controls[0].onclick = (event) => {
    event.stopPropagation()
    toggleLock(node)
  }
  controls[1].onclick = (event) => {
    event.stopPropagation()
    toggleHidden(node)
  }
  reorder(row, node)
  return row
}
const rows = new WeakMap<HTMLElement, HTMLElement>()
S.layerPath = (layer: HTMLElement) => {
  const path = [layer.dataset.name]
  for (
    let parent = layer.parentElement?.closest<HTMLElement>('[data-id]');
    parent;
    parent = parent.parentElement?.closest<HTMLElement>('[data-id]')
  )
    path.unshift(parent.dataset.name)
  return path.join(' / ')
}
const layers = () => {
  const flat = !!category || !!query()
  const selection = new Set(S.selection())
  const parents = new Map<
    HTMLElement,
    { row: HTMLElement; depth: number; index: number }
  >()
  const visible: HTMLElement[] = []
  for (const node of S.nodes() as HTMLElement[]) {
    const { id, name, kind, locked } = node.dataset
    const invisible = node.hasAttribute('hidden')
    if (
      category &&
      category !== kind &&
      !(category === 'locked' && locked === 'true') &&
      !(category === 'hidden' && invisible)
    )
      continue
    if (
      !match(
        `${name} ${kinds[kind!] || kind} ${window.english(kinds[kind!] || kind)}`,
      )
    )
      continue
    const parent = node.parentElement!.closest<HTMLElement>('[data-id]')
    const ancestor = !flat && parent ? parents.get(parent) : undefined
    if (!flat && parent && !ancestor) continue
    const depth = ancestor ? ancestor.depth + 1 : 0
    const branch = !flat && !!node.querySelector('[data-id]')
    const closed = branch && folded.has(id!)
    const row = rows.get(node) || makeRow(node)
    rows.set(node, row)
    row.draggable = node !== S.board && !S.locked(node)
    row.className = `layer ${branch ? 'branch' : 'leaf'} ${depth ? 'child' : ''} ${kind === 'component' ? 'symbol' : ''} ${closed ? 'nv-folded' : ''}`
    row.classList.toggle('nv-selected', selection.has(node))
    row.classList.toggle('nv-hidden', invisible)
    row.classList.toggle('nv-locked', locked === 'true')
    row.style.setProperty('--depth', String(depth))
    if (ancestor)
      ancestor.row.style.setProperty(
        '--stem',
        `calc(${visible.length - ancestor.index} * var(--row))`,
      )
    if (branch && !closed) parents.set(node, { row, depth, index: visible.length })
    row.querySelector('.fold')!.innerHTML = branch ? arrow : ''
    row.querySelector('.nv-label')!.textContent = row.dataset.tip = name!
    if (flat && parent) {
      const path = document.createElement('small')
      path.textContent = S.layerPath(parent)
      row.querySelector('.nv-label')!.append(path)
      row.dataset.tip = S.layerPath(node)
    }
    const eyeButton = row.querySelector<HTMLButtonElement>('button.nv-eye')!
    const lockButton = row.querySelector<HTMLButtonElement>('button.nv-lock')!
    eyeButton.ariaLabel = eyeButton.dataset.tip = invisible ? '显示' : '隐藏'
    lockButton.ariaLabel = lockButton.dataset.tip =
      locked === 'true' ? '解锁' : '锁定'
    eyeButton.disabled = S.locked(node)
    lockButton.disabled = S.readonly || !!(parent && S.locked(parent))
    visible.push(row)
  }
  if (
    visible.length !== list.childElementCount ||
    visible.some((row, index) => list.children[index] !== row)
  )
    list.replaceChildren(...visible)
}
const render = () => {
  funnel.classList.toggle('nv-active', !!category)
  library ? resources() : layers()
  if (!list.children.length) {
    list.innerHTML = `<button class="nv-empty">没有匹配的${library ? '资源' : '图层'} · 清除筛选</button>`
    list.querySelector('button')!.onclick = reset
  }
}
let selected = S.current
let readonly = S.readonly
document.addEventListener('sigma:refresh', () => {
  const changed = selected !== S.current
  selected = S.current
  const protectionChanged = readonly !== S.readonly
  readonly = S.readonly
  if (library) {
    if (protectionChanged) render()
    return
  }
  if (changed && selected) {
    for (
      let ancestor = selected.parentElement;
      ancestor && ancestor.dataset.id;
      ancestor = ancestor.parentElement
    )
      folded.delete(ancestor.dataset.id)
  }
  render()
  if (changed && selected) rows.get(selected)?.scrollIntoView({ block: 'nearest' })
})
document.addEventListener('sigma:document', () => {
  for (const section of S.board.querySelectorAll(
    '[data-infinity] [data-kind=frame]',
  )) {
    if (!section.contains(S.current)) folded.add(section.dataset.id)
  }
  render()
})
setTab(false)
