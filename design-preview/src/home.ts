const zh = (cn: string, en: string) => (S.lang === 'en' ? en : cn)
const esc = S.esc,
  titleBar = document.querySelector<HTMLElement>('.document strong')!
const logo = document
  .querySelector('.document > svg')!
  .outerHTML.replace(/ (?:title|data-tip|role|tabindex|aria-label)="[^"]*"/g, '')
  .replace(/id="/g, 'id="wh-')
  .replaceAll('url(#', 'url(#wh-')
const orbit = S.board.cloneNode(true)
orbit
  .querySelectorAll('[data-id]')
  .forEach((node) => node.removeAttribute('data-id'))
const root = document.createElement('div')
root.className = 'wh'
root.hidden = true
document.body.append(root)
const icons = {
  plus: 'M12 5v14M5 12h14',
  search: 'M21 21l-5-5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  lab: 'M9 3h6m-5 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15q3-2 5 0t5 0',
  globe:
    'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  right: 'm9 6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
  arrow: 'M6 18 18 6M6 6h12v12',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  file: 'M14 2H5v20h14V7zM14 2v6h5M9 13h6M9 17h4',
  dots: 'M5 12h.1M12 12h.1M19 12h.1',
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  close: 'M6 6l12 12M6 18 18 6',
  recover: 'M3 4v6h6M3 10a9 9 0 1 1 1 7',
  history: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2',
  save: 'M4 3h13l4 4v14H3V3zM8 3v6h8V3M8 21v-7h8v7',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  rename: 'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7h.01',
  pages: 'M8 3h12v14H8zM4 7v14h12',
  import: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  export: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  expand: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  down: 'm6 9 6 6 6-6',
}
const icon = (id: keyof typeof icons, size = 17) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${id === 'dots' ? 3.7 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[id]}"/></svg>`
S.icon = icon
type Layer = [string, string, string, string?]
type Art = { w: number; h: number; bg: string; layers: Layer[] }
const rect = (
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  r = 0,
  extra = '',
  kind = 'rectangle',
): Layer => [
  kind,
  name,
  `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px;background:${fill};${extra}`,
]
const label = (
  text: string,
  x: number,
  y: number,
  size: number,
  color = '#161822',
  weight = 600,
  extra = '',
): Layer => [
  'text',
  text.split('\n')[0],
  `left:${x}px;top:${y}px;font:${weight} ${size}px/1.12 DM,sans-serif;color:${color};letter-spacing:${-size * 0.045}px;${extra}`,
  text,
]
const mint: Art = {
  w: 390,
  h: 800,
  bg: '#f6faf7',
  layers: [
    label('mint.', 24, 26, 34, '#104335', 850),
    label('◯   •••', 297, 37, 18),
    rect(
      'Cash card',
      20,
      92,
      350,
      207,
      'linear-gradient(135deg,#0e4338,#0c231b)',
      27,
    ),
    rect(
      'Mint orb',
      262,
      107,
      85,
      85,
      'linear-gradient(130deg,#efffcc,#8ef3ad)',
      60,
      '',
      'ellipse',
    ),
    rect(
      'Glass orb',
      229,
      135,
      75,
      75,
      '#beffd525',
      60,
      'backdrop-filter:blur(8px);border:1px solid #ffffff88',
      'ellipse',
    ),
    label('Total balance', 42, 118, 15, '#bcddcf'),
    label('$8,240.50', 40, 151, 44, 'white'),
    label('••••   2042', 42, 248, 19, 'white'),
    label('VISA', 299, 248, 19, 'white', 800),
    ...['↑  Send', '↓  Request', '+  Add'].flatMap((text, i) => [
      rect(text, 20 + i * 120, 316, 110, 50, i ? '#e7f0e9' : '#bbff96', 25),
      label(
        text,
        20 + i * 120,
        332,
        16,
        '#153728',
        650,
        'width:110px;text-align:center',
      ),
    ]),
    label('Transactions', 23, 404, 25),
    label('View all', 303, 411, 15, '#477061'),
    ...['Green Market', 'Paycheck', 'Apple Music', 'Coffee Lab'].flatMap(
      (name, i) => [
        rect(
          name,
          23,
          462 + i * 68,
          48,
          48,
          ['#caf197', '#beddfc', '#ffcdab', '#ddd3ff'][i],
          26,
        ),
        label(name[0], 39, 475 + i * 68, 19),
        label(name, 87, 464 + i * 68, 17),
        label(i < 2 ? 'Today' : 'Yesterday', 87, 490 + i * 68, 13, '#778e84'),
        label(
          ['−$24.50', '+$3,200', '−$10.99', '−$4.50'][i],
          266,
          476 + i * 68,
          16,
          i === 1 ? '#148a51' : '#13362c',
          700,
          'width:98px;text-align:right',
        ),
      ],
    ),
    rect('Home indicator', 132, 775, 126, 5, '#16382e', 4),
  ],
}
const forma: Art = {
  w: 960,
  h: 570,
  bg: '#f2f0e9',
  layers: [
    label('Forma®', 43, 18, 119, '#20211f', 700),
    label('Visual Identity\nGuidelines   v.01', 698, 51, 26),
    rect('Accent', 40, 192, 430, 338, '#ff5726', 18),
    ...Array.from({ length: 6 }, (_, i) =>
      rect(
        'Petal ' + (i + 1),
        199,
        215,
        112,
        292,
        '#1e1f1d',
        70,
        `transform:rotate(${30 * i}deg)`,
      ),
    ),
    rect('Center', 220, 326, 70, 70, '#ff5726', 40, '', 'ellipse'),
    rect('Type', 490, 192, 430, 210, '#242621', 18),
    label('Aa', 515, 201, 153, '#f7f5ed', 530),
    label('DM Sans\nMedium', 766, 300, 28, '#f7f5ed'),
    ...['#ff5726', '#c3c8ff', '#d9f780', '#242621'].map((fill, i) =>
      rect(fill, 490 + i * 110, 420, 100, 110, fill, 16),
    ),
  ],
}
const poster: Art = {
  w: 680,
  h: 850,
  bg: '#12112c',
  layers: [
    rect(
      'Night sky',
      0,
      0,
      680,
      850,
      'radial-gradient(ellipse at 66% 53%,#fc695c,#9a3cdc 32%,#362094 57%,#100c2b 80%)',
    ),
    label('SOUND    /    LIGHT', 35, 31, 20, 'white'),
    label('19—21   JUL', 529, 31, 20, 'white'),
    ...Array.from({ length: 19 }, (_, i) =>
      rect(
        'Wave ' + (i + 1),
        174 - i * 5,
        185 + i * 11,
        380 + i * 7,
        180 + i * 10,
        'transparent',
        400,
        `transform:rotate(${i * 5 - 68}deg);border:4px solid ${i < 10 ? '#ffecb9' : '#ffd0d6'};border-radius:50%`,
        'ellipse',
      ),
    ),
    label('Afterlight', 24, 619, 145, '#fff4df', 600, 'letter-spacing:-10px'),
    label('OPEN AIR FESTIVAL', 35, 794, 20, '#fff4df'),
    label('SHANGHAI    ↗', 505, 794, 20, '#fff4df'),
  ],
}
const shapes: Art = {
  w: 960,
  h: 570,
  bg: '#fff',
  layers: [
    label('Shape studies.', 48, 29, 52),
    ...[
      'rectangle',
      'round',
      'ellipse',
      'triangle',
      'diamond',
      'star',
      'line',
      'vector',
    ].map((kind, i) =>
      rect(
        kind,
        61 + (i % 4) * 232,
        132 + Math.floor(i / 4) * 220,
        146,
        146,
        ['#695dfa', '#b9b3ff', '#fd9367', '#9ae9bc'][i % 4],
        i === 1 ? 34 : 0,
        [
          '',
          '',
          'border-radius:50%',
          'clip-path:polygon(50% 0,100% 100%,0 100%)',
          'clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)',
          'clip-path:polygon(50% 0,62% 36%,100% 38%,70% 60%,81% 98%,50% 76%,19% 98%,30% 60%,0 38%,38% 36%)',
          'height:8px;transform:translateY(70px) rotate(-45deg)',
          'clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)',
        ][i],
        kind,
      ),
    ),
  ],
}
const dockIcons = Array.from(
  document.querySelectorAll<SVGElement>('footer .st-tool:not(.st-arrow) svg'),
  (icon, index) => {
    const color = index ? '#414656' : '#4941d9'
    const svg = icon.cloneNode(true) as SVGElement
    svg.setAttribute('stroke', color)
    if (!index) svg.setAttribute('fill', color)

    const src = encodeURIComponent(svg.outerHTML)
      .replaceAll('(', '%28')
      .replaceAll(')', '%29')
    const name = icon.classList[1].slice(7).replaceAll('-', ' ')
    const background = `url(data:image/svg+xml,${src}) center/contain no-repeat`
    return rect(name, 413 + index * 43, 631, 24, 24, background, 0, '', 'vector')
  },
)
const self: Art = {
  w: 1152,
  h: 700,
  bg: '#eef0f6',
  layers: [
    rect('Canvas', 0, 0, 1152, 700, '#f1f2f4'),
    rect(
      'Layers panel',
      14,
      14,
      218,
      672,
      'white',
      18,
      'box-shadow:0 4px 16px #20243c0c',
    ),
    label('Sigma ∞', 32, 37, 22, '#25283a', 650),
    rect('Selection', 24, 185, 198, 39, '#eeedff', 8),
    label(
      'Layers      Assets\n\nPage 01   ⌄          +\n\n#   Canvas\n\n    ◇   Artwork\n\n    T    Sigma ∞\n\n    ○   Ribbon\n\n    □   Poster',
      32,
      89,
      17,
      '#414656',
      550,
      'line-height:26px',
    ),
    rect('Layers divider', 32, 451, 166, 1, '#e3e5ee'),
    label('Styles', 32, 480, 18),
    ...['#171731', '#5046e5', '#908af5', '#83d8f9'].map((color, index) =>
      rect(`Palette ${index + 1}`, 32 + index * 44, 523, 34, 34, color, 5),
    ),
    rect(
      'Inspector',
      920,
      14,
      218,
      672,
      'white',
      18,
      'box-shadow:0 4px 16px #20243c0c',
    ),
    [
      'component',
      'Share',
      'left:982px;top:34px;width:130px;height:50px;display:flex;align-items:center;justify-content:center;background:#5046e5;border-radius:8px;color:white;font:600 21px Inter,sans-serif',
      'Share',
    ],
    rect('Properties', 922, 102, 230, 568, 'transparent'),
    label('Design', 938, 116, 17),
    rect('Panel divider', 938, 154, 178, 1, '#e3e5ee'),
    label('Layout', 938, 180, 18),
    ...['X   982', 'Y    34', 'W  130', 'H    50'].map(
      (text, index): Layer => [
        'component',
        text,
        `left:${938 + (index % 2) * 92}px;top:${219 + Math.floor(index / 2) * 47}px;width:84px;height:38px;border-radius:9px;background:#f2f3f8;display:flex;align-items:center;padding-left:10px;font:500 15px Inter;color:#42475e`,
        text,
      ],
    ),
    label('Appearance', 938, 341, 18),
    label('Opacity        100 %', 938, 387, 17, '#53596a', 500),
    label('Fill                      +', 938, 448, 18),
    rect('Color field', 938, 487, 178, 42, '#f2f3f8', 8),
    rect('Swatch', 948, 496, 24, 24, '#5046e5', 6),
    label('5046E5     100%', 982, 500, 15, '#36384b', 550),
    label('Stroke               +\n\nEffects              +', 938, 565, 18),
    rect(
      'Poster',
      263,
      98,
      626,
      476,
      'linear-gradient(135deg,#22203e,#0d0e1d 75%)',
      4,
      'box-shadow:0 4px 12px #19194014',
    ),
    label('SIGMA   /   04', 300, 135, 17, '#e9edff', 650, 'letter-spacing:3px'),
    label('A study in motion', 299, 489, 33, '#f5f6ff', 640),
    label('∞', 783, 440, 89, '#c5c3ff', 500),
    ...Array.from({ length: 16 }, (_, index) =>
      rect(
        `Ribbon ${index + 1}`,
        373 + index * 17,
        193 - Math.sin(index * 0.42) * 38,
        150,
        245,
        `linear-gradient(${110 + index * 6}deg,#ddfbff,#918bff 31%,#5745f4 60%,#211760)`,
        150,
        `rotate:${index * 6 - 48}deg;box-shadow:inset 2px 2px 3px #fff9, -6px 7px 14px #07093559`,
        'ellipse',
      ),
    ),
    rect(
      'Toolbar',
      395,
      614,
      362,
      59,
      'white',
      18,
      'box-shadow:0 2px 8px #17203920',
    ),
    rect('Tool', 403, 622, 44, 43, '#eeedff', 6),
    ...dockIcons,
  ],
}
const designs = {
  orbit: { w: 960, h: 570, bg: '#fff', layers: [] },
  mint,
  forma,
  poster,
  shapes,
  self,
  blank: { w: 960, h: 570, bg: '#fff', layers: [] },
}
type Design = keyof typeof designs
const seed = (kind: Design) =>
  kind === 'orbit'
    ? 'orbit'
    : () => {
        const { w, h, bg, layers } = designs[kind]
        S.board.style.width = w + 'px'
        S.board.style.height = h + 'px'
        S.board.style.background = bg
        S.board.dataset.name = {
          mint: 'Mint / Overview',
          forma: 'Forma / Identity',
          poster: 'Afterlight / Poster',
          self: 'Sigma ∞',
          shapes: 'Shape studies',
          blank: zh('画框', 'Frame'),
        }[kind]
        if (kind === 'self') return S.seedShowcase(layers)
        for (const [type, name, css, text] of layers) S.add(type, name, css, text)
      }
let previewID = 0
const preview = (kind: Design, large = false) => {
  const { w, h, bg, layers } = designs[kind],
    prefix = `wh${++previewID}-`
  const markup =
    kind === 'orbit'
      ? orbit.innerHTML
          .replaceAll('id="', `id="${prefix}`)
          .replaceAll('url(#', `url(#${prefix}`)
      : layers
          .map(([, , css, text]) => `<div style="${css}">${esc(text || '')}</div>`)
          .join('')
  return `<div class="wh-preview wh-${kind}${large ? ' wh-large' : ''}" aria-hidden="true" inert><div class="wh-art" style="width:${w}px;height:${h}px;background:${bg};--scale:min(100cqw / ${w}px,100cqh / ${h}px)">${markup}</div></div>`
}
const templates = () =>
  [
    ['orbit', 'Orbit', zh('SaaS 官网首屏', 'SaaS landing page')],
    ['mint', 'Mint', zh('移动金融', 'Mobile banking')],
    ['forma', 'Forma', zh('品牌设计系统', 'Brand system')],
    ['poster', 'Afterlight', zh('活动海报', 'Event poster')],
  ] as const
type FileEntry = {
  key: string
  name: string
  kind: Design
  time: number
  trashed?: boolean
  loaded?: boolean
}
const start = Date.now()
const library: FileEntry[] = [
  [titleBar.textContent, 'orbit'],
  ['Mint · Banking App', 'mint'],
  ['Forma · Identity', 'forma'],
  ['Afterlight 2026', 'poster'],
  ['Shape exploration', 'shapes'],
  ['Sigma ∞', 'self'],
  ['Website · V2', 'orbit'],
  ['City lights', 'poster'],
  ['Palette studies', 'forma'],
  ['Design lab', 'shapes'],
  ['Mobile finance', 'mint'],
  ['Studio · Desktop', 'self'],
  ['Music festival', 'poster'],
].map(([name, kind], i) => ({
  name,
  key: i ? 'demo-' + i : 'orbit',
  kind: kind as Design,
  time:
    start -
    [0, 12, 35, 111, 235, 660, 1900, 2700, 4300, 6100, 8200, 9300, 11300][i] * 60000,
  loaded: !i,
}))
const guestFiles: FileEntry[] = []
let guest = false,
  account = 'Yang',
  view = 'files',
  state = 'normal',
  sort = 'latest',
  term = '',
  page = 1,
  labIndex = 0,
  serial = 0
const files = () => (guest ? guestFiles : library)
const currentFile = () =>
  [...library, ...guestFiles].find((file) => file.key === S.documentKey())
const syncName = () => {
  const current = currentFile()
  if (current && titleBar.textContent) current.name = titleBar.textContent
}
const leave = () => {
  S.close()
  root.hidden = true
  root.replaceChildren()
  document.body.classList.remove('sg-workspace')
  document.querySelector<HTMLElement>('.surface')!.inert = false
}
const open = (file: FileEntry) => {
  if (root.hidden) syncName()
  leave()
  file.time = Date.now()
  S.openDocument(file.key, file.name, seed(file.kind))
  file.loaded = true
}
const reset = () => {
  page = 1
  term = ''
  state = 'normal'
  view = 'files'
  sort = 'latest'
}
const create = (kind: Design, name: string, source?: FileEntry) => {
  const file: FileEntry = {
    name,
    key: `wh-file-${++serial}`,
    kind,
    time: Date.now(),
  }
  if (source?.loaded) {
    S.copyDocument(source.key, file.key)
    file.loaded = true
  }
  files().unshift(file)
  reset()
  if (source) return render()
  open(file)
}
const form = (
  title: string,
  initial: string,
  action: string,
  apply: (name: string) => void,
  note = '',
) => {
  const body = S.modal(
    title,
    `<form class="wh-form" novalidate>${note}<input aria-label="${title}" maxlength="100" autocomplete="off" value="${esc(initial)}"><small hidden>${zh('请输入名称', 'Enter a name')}</small><button class="sg-primary">${action}</button></form>`,
    368,
  )
  const input = body.querySelector('input')
  input.select()
  body.querySelector('form').onsubmit = (event) => {
    event.preventDefault()
    if (!input.value.trim()) {
      body.querySelector('small').hidden = false
      return input.focus()
    }
    S.close()
    apply(input.value.trim())
  }
}
const newFile = () =>
  form(
    zh('新建设计文件', 'New design file'),
    zh('未命名设计', 'Untitled design'),
    zh('创建并打开', 'Create & open'),
    (name) => create('blank', name),
  )
const browse = (kind: Design, name: string) => {
  const { w, h } = designs[kind]
  const body = S.modal(
    name,
    `${preview(kind, true)}<div class="wh-use"><span>${w} × ${h} px</span><button class="sg-primary">${zh('使用模板', 'Use template')} ${icon('arrow')}</button></div>`,
    760,
  )
  body.querySelector('button').onclick = () => create(kind, name)
}
const removeFile = (file: FileEntry) => {
  file.trashed = true
  render()
  S.toast(zh('已移至回收站', 'Moved to trash'), () => restore(file))
}
const menu = (
  anchor: Element,
  title: string,
  choices: ([string, () => void] | null)[],
) =>
  actions(
    S.pop(anchor, title, '', 214),
    choices.map((choice) => choice && [choice[0], '', choice[1]]),
  )
const restore = (file: FileEntry) => {
  file.trashed = false
  file.time = Date.now()
  if (!root.hidden) render()
  S.toast(zh('已恢复至我的文件', 'Restored to my files'))
}
const fileMenu = (anchor: Element, file: FileEntry) =>
  menu(
    anchor,
    file.name,
    file.trashed
      ? [[zh('恢复', 'Restore'), () => restore(file)]]
      : [
          [zh('打开', 'Open'), () => open(file)],
          [
            zh('重命名', 'Rename'),
            () =>
              form(zh('重命名', 'Rename'), file.name, zh('确定', 'Save'), (name) => {
                file.name = name
                file.time = Date.now()
                if (file === currentFile()) titleBar.textContent = name
                render()
              }),
          ],
          [
            zh('复制', 'Duplicate'),
            () => create(file.kind, file.name + zh(' 副本', ' copy'), file),
          ],
          null,
          [zh('删除', 'Delete'), () => removeFile(file)],
        ],
  )
const setAccount = (isGuest: boolean) => {
  guest = isGuest
  reset()
  render()
}
const login = () =>
  form(
    zh('登录 Sigma', 'Sign in to Sigma'),
    account,
    zh('登录', 'Sign in'),
    (name) => {
      account = name
      setAccount(false)
    },
    `<p>${zh('本地演示账号 · 输入显示名称', 'Local demo account · Display name')}</p>`,
  )
const modes = () => [
  ['normal', zh('正常', 'Normal')],
  ['guest', zh('游客未登录', 'Guest')],
  ['empty', zh('空列表', 'Empty')],
  ['loading', zh('加载中', 'Loading')],
]
const select = (id: string, value: string, label: string, choices: string[][]) =>
  `<sg-select class="wh-${id}" name="${id}" aria-label="${label}" value="${value}">${choices.map(([key, text]) => `<sg-option value="${key}">${text}</sg-option>`).join('')}</sg-select>`
const top = () => `<div class="wh-top"><div class="wh-bar">
  <button class="wh-brand" data-go="files">${logo}Sigma</button><i></i>
  <button class="wh-link" data-go="files" aria-pressed="${view !== 'lab'}">${icon('home')}${zh('工作台', 'Workspace')}</button>
  <button class="wh-link" data-go="lab" aria-pressed="${view === 'lab'}">${icon('lab')}${zh('实验室', 'Labs')}</button>
  <div class="grow"></div>
  <button class="wh-link wh-editor" data-go="back">${icon('back')}${zh('返回编辑器', 'Back to editor')}</button>
  <button class="wh-link" data-go="lang" aria-label="${zh('切换语言', 'Change language')}">${icon('globe')}${zh('中文', 'EN')} ${icon('down', 13)}</button><i></i>
  ${guest ? `<button class="wh-link" data-go="login">${zh('游客 · 登录', 'Guest · Sign in')}</button>` : `<button class="wh-account" data-go="account" aria-label="${zh('账号', 'Account')}" data-tip="${esc(account)}">${esc(Array.from(account)[0].toUpperCase())}</button>`}
</div></div>`
const homePage =
  () => `<div class="wh-head"><h2>${zh('从模板开始', 'Start from a template')}</h2><div class="grow"></div>
  <button class="wh-add" data-go="new">${icon('plus', 19)}${zh('新建文件', 'New file')}</button></div>
  <div class="wh-grid">${templates()
    .map(
      ([kind, name, description]) =>
        `<button class="wh-tpl" data-tpl="${kind}">${preview(kind)}<span><strong>${name}</strong>${description}${icon('arrow', 16)}</span></button>`,
    )
    .join('')}</div>
  <div class="wh-divider"></div><div class="wh-head wh-filters">
  <button data-go="files" aria-pressed="${view === 'files'}">${zh('我的文件', 'My files')}</button><button data-go="trash" aria-pressed="${view === 'trash'}">${icon('trash', 16)}${zh('回收站', 'Trash')}</button>
  <div class="grow"></div><label class="wh-search">${icon('search')}<input placeholder="${view === 'trash' ? zh('搜索回收站', 'Search trash') : zh('搜索文件', 'Search files')}" aria-label="${zh('搜索文件', 'Search files')}" value="${esc(term)}"><button data-go="clear" aria-label="${zh('清空搜索', 'Clear search')}" ${term ? '' : 'hidden'}>${icon('close', 15)}</button></label>
  ${select('sort', sort, zh('排序', 'Sort'), [
    ['latest', zh('最近修改', 'Last modified')],
    ['oldest', zh('最早修改', 'Oldest first')],
    ['name', zh('文件名 A–Z', 'Name A–Z')],
  ])}
  ${select(
    'mode',
    guest ? 'guest' : state,
    zh('演示状态', 'Demo state'),
    modes().map(([key, name]) => [key, zh('演示 · ', 'Demo · ') + name]),
  )}</div>
  <div class="wh-results"></div>`
const timeLabel = (time: number) => {
  const minutes = Math.floor((Date.now() - time) / 60000)
  if (minutes < 1) return zh('刚刚', 'Just now')
  if (minutes < 60) return zh(`${minutes} 分钟前`, `${minutes}m ago`)
  if (minutes < 1440)
    return zh(
      `${Math.floor(minutes / 60)} 小时前`,
      `${Math.floor(minutes / 60)}h ago`,
    )
  return zh(
    `${Math.floor(minutes / 1440)} 天前`,
    `${Math.floor(minutes / 1440)}d ago`,
  )
}
const fileCard = (file: FileEntry) => `<div class="wh-card" data-file="${file.key}">
  <button class="wh-open" data-go="open">${preview(file.kind)}<span>${icon('file', 16)}<strong data-tip="${esc(file.name)}">${esc(file.name)}</strong></span><small>${timeLabel(file.time)}</small></button>
  <button class="wh-more" data-go="${file.trashed ? 'restore' : 'more'}" aria-label="${zh(file.trashed ? '恢复' : '更多', file.trashed ? 'Restore' : 'More')}">${icon(file.trashed ? 'recover' : 'dots', 18)}</button></div>`
const empty = () => {
  let text = zh('还没有文件', 'No files yet'),
    action = 'new',
    label = zh('新建文件', 'New file')
  if (guest) {
    text = zh(
      '游客模式 · 登录查看我的文件',
      'Guest mode · Sign in to see your files',
    )
    action = 'login'
    label = zh('登录', 'Sign in')
  }
  if (view === 'trash') {
    text = zh('回收站为空', 'Trash is empty')
    action = 'files'
    label = zh('我的文件', 'My files')
  }
  if (term.trim()) {
    text = zh('没有匹配的文件', 'No matching files')
    action = 'clear'
    label = zh('清空搜索', 'Clear search')
  }
  return `<div class="wh-empty">${icon(view === 'trash' ? 'trash' : 'file', 34)}${text}<button data-go="${action}">${label}</button></div>`
}
const results = () => {
  const area = root.querySelector('.wh-results')!
  if (state === 'loading') {
    area.innerHTML = `<div class="wh-grid" aria-busy="true">${'<div class="wh-skeleton"></div>'.repeat(8)}</div>`
    return
  }
  const matched = files().filter(
    (file) =>
      Boolean(file.trashed) === (view === 'trash') &&
      file.name.toLowerCase().includes(term.trim().toLowerCase()),
  )
  if (!matched.length || state === 'empty') {
    area.innerHTML = empty()
    return
  }
  matched.sort((a, b) =>
    sort === 'name'
      ? a.name.localeCompare(b.name)
      : (b.time - a.time) * (sort === 'latest' ? 1 : -1),
  )
  const pages = Math.ceil(matched.length / 8)
  page = Math.min(page, pages)
  area.innerHTML = `<div class="wh-grid">${matched
    .slice((page - 1) * 8, page * 8)
    .map(fileCard)
    .join('')}</div>
    <div class="wh-pages"><span>${zh(`共 ${matched.length} 个文件`, `${matched.length} files`)}</span><div class="grow"></div>
    <button data-page="${page - 1}" aria-label="${zh('上一页', 'Previous')}" ${page === 1 ? 'disabled' : ''}>${icon('right', 15)}</button>
    ${Array.from({ length: pages }, (_, i) => `<button data-page="${i + 1}" aria-pressed="${page === i + 1}">${i + 1}</button>`).join('')}
    <button data-page="${page + 1}" aria-label="${zh('下一页', 'Next')}" ${page === pages ? 'disabled' : ''}>${icon('right', 15)}</button></div>`
}
const labs = () => [
  [
    zh('渲染与命中实验室', 'Rendering & hit testing'),
    zh(
      '切换命中规则，点击图形检查命中层。',
      'Switch rules and select a shape to inspect the hit.',
    ),
  ],
  [
    zh('大画板压测', 'Large board benchmark'),
    zh(
      '性能对比 · 同一视口，全量绘制与可视区裁剪。',
      'Compare all objects against viewport culling.',
    ),
  ],
  [
    zh('基础形状', 'Basic shapes'),
    zh(
      '打开 8 个可编辑形状，试试多选、对齐与编组。',
      'Explore eight editable shapes. Select, align and group them.',
    ),
  ],
  [
    zh('Sigma ∞ 自编辑画布', 'Sigma ∞ self-editing canvas'),
    zh(
      '在 Sigma 里重新设计 Sigma：编辑面板、工具栏和画板。',
      'Redesign Sigma inside Sigma. Edit panels, toolbar and artboard.',
    ),
  ],
]
const labPage = () => {
  const scenes = labs(),
    [name, description] = scenes[labIndex]
  return `<div class="wh-head"><h2>Sigma ${zh('实验室', 'Labs')}</h2></div>
  <div class="wh-labs"><div class="wh-scenes">${scenes.map(([title], index) => `<button data-scene="${index}" aria-pressed="${index === labIndex}"><small>0${index + 1}</small>${title}</button>`).join('')}<button data-go="states"><small>05</small>${zh('状态演示', 'States')}</button></div>
  <div class="wh-demo"><h2>${name}</h2><p>${description}</p><div class="wh-test"></div></div></div>`
}
const hitTest = (area: HTMLElement) => {
  area.innerHTML = `<div class="wh-options">${select(
    'hit',
    'path',
    zh('命中规则', 'Hit test'),
    [
      ['path', zh('精确路径', 'Exact path')],
      ['bounds', zh('包围盒', 'Bounding box')],
    ],
  )}
    <label><sg-switch checked aria-label="${zh('显示边界', 'Show bounds')}"></sg-switch>${zh('显示边界', 'Show bounds')}</label><output></output></div>
    <canvas width="900" height="432" aria-label="${zh('图形命中测试', 'Hit test surface')}"></canvas>`
  const canvas = area.querySelector('canvas')!,
    ctx = canvas.getContext('2d')!
  const shapes = [
    {
      name: zh('矩形', 'Rectangle'),
      path: new Path2D('M103 93H453V350H103Z'),
      bounds: [103, 93, 350, 257],
      fill: '#6560ff',
    },
    {
      name: zh('圆形', 'Circle'),
      path: new Path2D('M290 209a155 155 0 1 0 310 0a155 155 0 1 0 -310 0'),
      bounds: [290, 54, 310, 310],
      fill: '#ff845f',
    },
    {
      name: zh('三角形', 'Triangle'),
      path: new Path2D('M624 72 802 352H446Z'),
      bounds: [446, 72, 356, 280],
      fill: '#40cdb4',
    },
  ]
  let x = 445,
    y = 209
  const draw = () => {
    const precise = area.querySelector('sg-select').value === 'path'
    const hit = shapes.findLast(({ path, bounds: [l, t, w, h] }) =>
      precise
        ? ctx.isPointInPath(path, x, y)
        : x >= l && x <= l + w && y >= t && y <= t + h,
    )
    ctx.clearRect(0, 0, 900, 432)
    for (const { path, fill } of shapes) {
      ctx.fillStyle = fill + 'df'
      ctx.fill(path)
    }
    if (area.querySelector('sg-switch').checked) {
      ctx.setLineDash([6, 5])
      ctx.lineWidth = 1
      ctx.strokeStyle = '#24254388'
      for (const {
        bounds: [l, t, w, h],
      } of shapes)
        ctx.strokeRect(l, t, w, h)
    }
    ctx.setLineDash([])
    ctx.strokeStyle = '#232137'
    ctx.lineWidth = 4
    if (hit) ctx.stroke(hit.path)
    ctx.beginPath()
    ctx.arc(x, y, 6, 0, Math.PI * 2)
    ctx.fillStyle = 'white'
    ctx.fill()
    ctx.stroke()
    area.querySelector('output')!.textContent =
      `X ${x}  Y ${y}   ·   ${hit?.name || zh('未命中', 'Miss')}`
  }
  canvas.onpointerdown = (event) => {
    x = Math.round((event.offsetX * 900) / canvas.clientWidth)
    y = Math.round((event.offsetY * 432) / canvas.clientHeight)
    draw()
  }
  area.onchange = draw
  draw()
}
const benchmark = (area: HTMLElement) => {
  area.innerHTML = `<div class="wh-options">${select(
    'count',
    '20000',
    zh('对象数量', 'Objects'),
    ['5000', '20000', '100000'].map((n) => [
      n,
      Number(n).toLocaleString() + zh(' 个对象', ' objects'),
    ]),
  )}
  <button class="wh-add">${zh('重新压测', 'Run again')}</button></div><div class="wh-compare">${[zh('全量绘制', 'Full scene'), zh('可视区裁剪', 'Viewport culling')].map((name) => `<div><canvas width="480" height="320"></canvas><b>${name}</b><output></output></div>`).join('')}</div>
  <p>${zh('显示 3 次 Canvas 2D 绘制的耗时中位数（含像素读取），以及实际提交的矩形数。', 'Median of 3 Canvas 2D draws with pixel readback, and rectangles submitted.')}</p><div class="wh-check"></div>`
  const run = () => {
    const count = Number(area.querySelector('sg-select').value),
      columns = Math.ceil(Math.sqrt(count))
    const canvases = area.querySelectorAll<HTMLCanvasElement>('.wh-compare canvas')
    canvases.forEach((canvas, culled) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!,
        colors = ['#b9b6ff', '#514bfa', '#9be1d1', '#ffa283', '#e1d2fe']
      const samples: number[] = []
      let submitted = 0
      for (let i = 0; i < 3; i++) {
        const start = performance.now()
        ctx.clearRect(0, 0, 480, 320)
        submitted = 0
        for (let n = 0; n < count; n++) {
          const x = (n % columns) * 14,
            y = Math.floor(n / columns) * 14
          if (culled && (x >= 480 || y >= 320)) continue
          ctx.fillStyle = colors[(n * n + Math.floor(n / columns) * 7) % 5]
          ctx.fillRect(x, y, 11, 11)
          submitted++
        }
        ctx.getImageData(0, 0, 1, 1)
        samples.push(performance.now() - start)
      }
      const median = samples.sort((a, b) => a - b)[1]
      canvas.parentElement.querySelector('output').textContent =
        `${median < 0.1 ? '< 0.1' : median.toFixed(1)} ms   ·   ${submitted.toLocaleString()} ${zh('个矩形', 'rects')}`
    })
    comparePixels(area, canvases)
  }
  area.querySelector('button')!.onclick = run
  area.onchange = run
  run()
}
const comparePixels = (
  area: HTMLElement,
  canvases: NodeListOf<HTMLCanvasElement>,
) => {
  const { width, height } = canvases[0]
  const [before, after] = Array.from(
    canvases,
    (canvas) =>
      new Uint32Array(
        canvas.getContext('2d')!.getImageData(0, 0, width, height).data.buffer,
      ),
  )
  const pixels = new ImageData(width, height)
  let count = 0
  for (let index = 0; index < before.length; index++) {
    if (before[index] === after[index]) continue
    pixels.data.set([245, 48, 105, 255], index * 4)
    count++
  }
  const check = area.querySelector('.wh-check')!
  check.textContent = `${width} × ${height} · ${zh('差异像素', 'Different pixels')}: ${count}`
  if (!count) return
  const diff = document.createElement('canvas')
  diff.width = width
  diff.height = height
  diff.getContext('2d')!.putImageData(pixels, 0, 0)
  check.append(diff)
}
const render = () => {
  const lab = view === 'lab'
  root.innerHTML =
    top() + `<div class="wh-main">${lab ? labPage() : homePage()}</div>`
  if (!lab) return results()
  const area = root.querySelector<HTMLElement>('.wh-test')!
  if (labIndex === 0) return hitTest(area)
  if (labIndex === 1) return benchmark(area)
  const kind = labIndex === 2 ? 'shapes' : 'self'
  area.innerHTML = `${preview(kind, true)}<div class="wh-options"><button class="wh-add" data-go="experiment">${zh('在编辑器中体验', 'Open in editor')} ${icon('arrow')}</button></div>`
}
const show = (next: string) => {
  S.close()
  if (root.hidden) {
    syncName()
    document.querySelector<HTMLElement>('.surface')!.inert = true
  }
  document.body.classList.add('sg-workspace')
  root.hidden = false
  root.scrollTop = 0
  page = 1
  term = ''
  view = next
  render()
}
const lookup = (node: Element) =>
  files().find(
    (file) => file.key === node.closest<HTMLElement>('[data-file]')?.dataset.file,
  )
root.oncontextmenu = (event) => {
  const node = event.target as HTMLElement,
    file = lookup(node)
  if (!file) return
  event.preventDefault()
  fileMenu(node.closest('.wh-card')!.querySelector('.wh-more')!, file)
}
root.onclick = (event) => {
  const button = (event.target as Element).closest('button')
  if (!button) return
  const { go, tpl, scene, page: next } = button.dataset
  if (tpl) {
    const [kind, name, desc] = templates().find(([kind]) => kind === tpl)!
    return browse(kind, `${name} · ${desc}`)
  }
  if (scene) {
    labIndex = Number(scene)
    return render()
  }
  if (next) {
    page = Number(next)
    results()
    root.querySelector('.wh-filters')!.scrollIntoView({ block: 'nearest' })
    return
  }
  switch (go) {
    case 'states':
      return S.stateDemo()
    case 'back':
      return leave()
    case 'files':
    case 'trash':
    case 'lab':
      return show(go)
    case 'new':
      return newFile()
    case 'login':
      return login()
    case 'account':
      return menu(button, account, [
        [zh('切换账号', 'Switch account'), login],
        [zh('退出登录', 'Sign out'), () => setAccount(true)],
      ])
    case 'lang':
      return menu(button, zh('语言', 'Language'), [
        [
          '简体中文',
          () => {
            S.setLanguage('zh')
            render()
          },
        ],
        [
          'English',
          () => {
            S.setLanguage('en')
            render()
          },
        ],
      ])
    case 'clear': {
      const input = root.querySelector('input')!
      input.value = ''
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.focus()
      return
    }
    case 'more':
      return fileMenu(button, lookup(button)!)
    case 'open':
    case 'restore': {
      const file = lookup(button)!
      return file.trashed ? fileMenu(button, file) : open(file)
    }
    case 'experiment':
      return create(labIndex === 2 ? 'shapes' : 'self', labs()[labIndex][0])
  }
}
root.oninput = (event) => {
  const input = event.target as HTMLInputElement
  if (!input.matches('.wh-search input')) return
  term = input.value
  page = 1
  root.querySelector<HTMLElement>('[data-go="clear"]')!.hidden = !term
  results()
}
root.onchange = (event) => {
  const { name, value } = event.target as HTMLInputElement
  if (name === 'sort') {
    sort = value
    page = 1
    results()
  }
  if (name === 'mode') {
    guest = value === 'guest'
    reset()
    if (!guest) state = value
    render()
  }
}
Object.assign(S, { home: () => show('files'), lab: () => show('lab'), newFile })
S.openShowcase = () => open(library.find((file) => file.key === 'demo-5')!)
S.benchmark = () => {
  labIndex = 1
  show('lab')
}
