type Snapshot = { markup: string; color: string; name: string }
type Version = Snapshot & {
  author: string
  time: string
  note: string
  user?: boolean
}
const cloud = document.querySelector<SVGElement>('.document .lucide-cloud-check')!
const canvas = document.querySelector<HTMLElement>('.surface')!
const text = (zh: string, en: string) => (S.lang === 'en' ? en : zh)
const escape = S.esc
const tabs = (labels: string[], active: number) =>
  `<div class="sv-tabs">${labels
    .map(
      (label, index) =>
        `<button aria-pressed="${index === active}" data-tab="${index}">${label}</button>`,
    )
    .join('')}</div>`
const switchField = (
  key: string,
  label: string,
  checked: boolean,
) => `<div class="sv-field"><span>${label}</span>
  <sg-switch aria-label="${label}" name="${key}" ${checked ? 'checked' : ''}></sg-switch></div>`
const selectField = (
  key: string,
  label: string,
  value: string,
  choices: string[][],
) => `<div class="sv-field"><span>${label}</span>
  <sg-select aria-label="${label}" name="${key}" value="${value}">${choices
    .map(([id, title]) => `<sg-option value="${id}">${title}</sg-option>`)
    .join('')}</sg-select></div>`
const approve = (
  title: string,
  description: string,
  label: string,
  run: () => void,
  cancel: () => void,
) => {
  const panel = S.modal(
    title,
    `<div class="sv-description">${escape(description)}</div><div class="sv-row">
    <button class="sv-sub">${text('取消', 'Cancel')}</button><button class="sg-primary">${label}</button></div>`,
    376,
  )
  panel.querySelector('.sv-sub').onclick = cancel
  panel.querySelector('.sg-primary').onclick = () => {
    S.close()
    if (!S.readonly) run()
  }
}

const parseBoard = (snapshot: Snapshot) => {
  const template = document.createElement('template')
  template.innerHTML = snapshot.markup
  return template.content.firstElementChild as HTMLElement
}
const versions = new WeakMap<Snapshot[], Version[]>()
const seedVersions = (initial: Snapshot) => {
  const base = parseBoard(initial)
  const list: Version[] = [
    {
      ...initial,
      name: '初始画布',
      time: '昨天 09:16',
      author: '我',
      note: '创建页面与初始图层',
    },
  ]
  const call = base.querySelector<HTMLElement>('.hero-copy b')
  const tag = base.querySelector<HTMLElement>('.beta')
  const card = base.querySelector<HTMLElement>('.activity')
  if (!call || !tag || !card) return list

  const save = (name: string, time: string, author: string, note: string) => {
    list.unshift({
      name,
      time,
      author,
      note,
      markup: base.outerHTML,
      color: initial.color,
    })
  }
  call.style.cssText += ';background:#514bfa;border-radius:12px'
  save(
    '首屏提案 · 紫色主按钮',
    '昨天 11:25',
    '林夏',
    '调整主按钮配色与圆角，突出行动入口',
  )
  tag.style.cssText += ';background:#cef8ea;color:#167855'
  card.style.transform = 'translate(-24px, -20px)'
  save(
    '视觉走查 · 第二轮',
    '昨天 15:42',
    '陈屿',
    '更新状态标签色彩，调整活动卡片位置',
  )
  card.style.boxShadow = '0 18px 45px #4632a244'
  call.style.borderRadius = '26px'
  save('首页评审稿', '今天 09:08', '我', '强化悬浮卡片层次，统一按钮圆角')
  return list
}
const layerIndex = (snapshot: Snapshot) => {
  const root = parseBoard(snapshot)
  const layers = new Map<string, { name: string; content: string }>()
  for (const layer of [
    root,
    ...root.querySelectorAll<HTMLElement>('[data-id]'),
  ].reverse()) {
    layers.set(layer.dataset.id!, {
      name: layer.dataset.name!,
      content: layer.outerHTML,
    })
    layer.replaceWith(`@${layer.dataset.id}`)
  }
  return layers
}
const differences = (before: Snapshot, after: Snapshot) => {
  const oldLayers = layerIndex(before),
    currentLayers = layerIndex(after)
  const changes: { id: string; label: string }[] = []
  if (before.color !== after.color)
    changes.push({ id: S.board.dataset.id, label: '修改 · 画布颜色' })
  for (const [id, layer] of currentLayers) {
    const previous = oldLayers.get(id)
    if (!previous) changes.push({ id, label: `新增 · ${layer.name}` })
    else if (previous.content !== layer.content)
      changes.push({ id, label: `修改 · ${layer.name}` })
  }
  for (const [id, layer] of oldLayers)
    if (!currentLayers.has(id)) changes.push({ id, label: `删除 · ${layer.name}` })
  return changes
}
const compare = (version: Version, current: Snapshot) => {
  const changes = differences(version, current)
  const body = S.modal(
    '对比版本',
    `<div class="sv-previews"><div><strong ${version.user ? 'data-user' : ''}>${escape(version.name)}</strong><div></div></div>
    <div><strong>当前画布</strong><div></div></div></div><div class="sv-diff">${changes.map(({ label }) => `<button aria-pressed="false">${escape(label)}</button>`).join('') || '两个版本内容相同'}</div>
    <button class="sv-sub">返回命名版本</button>`,
    700,
  )
  body
    .querySelectorAll('.sv-previews > div > div')
    .forEach((frame: HTMLElement, index: number) => {
      const snapshot = index === 0 ? version : current
      const preview = parseBoard(snapshot)
      frame.inert = true
      frame.style.backgroundColor = snapshot.color
      frame.append(preview)
      preview.style.transform = `scale(${Math.min(frame.clientWidth / preview.offsetWidth, frame.clientHeight / preview.offsetHeight)})`
    })
  const buttons = body.querySelectorAll('.sv-diff button')
  buttons.forEach((button: HTMLButtonElement, index: number) => {
    button.onclick = () => {
      buttons.forEach((entry) => (entry.ariaPressed = String(entry === button)))
      const id = changes[index].id
      for (const layer of body.querySelectorAll('.sv-previews [data-id]'))
        layer.classList.toggle('sv-match', layer.dataset.id === id)
    }
  })
  body.querySelector('.sv-sub').onclick = () => timeline(1)
}
const copyDescription = async (description: string) => {
  try {
    await navigator.clipboard.writeText(description)
    S.toast('已复制操作描述')
  } catch {
    const body = S.modal(
      '复制操作描述',
      '<textarea class="sv-copy-text" readonly></textarea>',
      340,
    )
    const field = body.querySelector('textarea')
    field.value = description
    field.select()
  }
}
const operations = (body: HTMLElement, steps: Snapshot[], index: number) => {
  const list = body.querySelector<HTMLElement>('.sv-scroll')!
  list.innerHTML = steps
    .map(
      (
        step,
        position,
      ) => `<div class="sv-operation ${position > index ? 'sv-future' : ''}" aria-current="${position === index}">
    <button class="sv-jump" ${S.readonly ? 'disabled' : ''} data-position="${position}"><small>${String(position + 1).padStart(2, '0')}</small>
    <span>${escape(step.name)}</span>${position === index ? '<b>当前</b>' : ''}</button>
    <button class="sv-copy" aria-label="复制描述" data-tip="复制描述" data-copy="${position}"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/></svg></button></div>`,
    )
    .reverse()
    .join('')
  list.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' })
  list.onclick = (event) => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    if (button.dataset.copy)
      return copyDescription(
        window.localized(steps[Number(button.dataset.copy)].name),
      )
    if (S.readonly) return
    S.jump(Number(button.dataset.position))
    timeline(0)
  }
}
const saveVersion = (snapshot: Snapshot, name: string, note: string): Version => ({
  markup: snapshot.markup,
  color: snapshot.color,
  name,
  author: '我',
  note,
  user: true,
  time: new Date().toLocaleString(document.documentElement.lang, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }),
})
const versionForm = (list: Version[], current: Snapshot, version?: Version) => {
  const title = version ? '重命名版本' : '保存命名版本'
  const body = S.modal(
    title,
    `<form novalidate class="sv-form"><input maxlength="64" aria-label="版本名称" placeholder="版本名称">
    <textarea maxlength="256" aria-label="变更摘要" placeholder="变更摘要（可选）"></textarea>
    <div class="sv-row"><button type="button" class="sv-sub">取消</button><button class="sg-primary">保存</button></div></form>`,
    380,
  )
  const field = body.querySelector('input'),
    note = body.querySelector('textarea')
  field.value = version?.user ? version.name : window.localized(version?.name || '')
  note.value = version?.user
    ? version.note
    : window.localized(version?.note ?? current.name)
  field.select()
  field.focus()
  body.querySelector('.sv-sub').onclick = () => timeline(1)
  body.querySelector('form').onsubmit = (event) => {
    event.preventDefault()
    if (S.readonly) return
    const name = field.value.trim()
    if (!name) {
      field.focus()
      return S.toast('请输入版本名称')
    }
    if (version)
      Object.assign(version, { name, note: note.value.trim(), user: true })
    else list.unshift(saveVersion(current, name, note.value.trim()))
    timeline(1)
  }
}
const versionsFor = (steps: Snapshot[]) => {
  if (!versions.has(steps)) versions.set(steps, seedVersions(steps[0]))
  return versions.get(steps)!
}
const namedVersions = (body: HTMLElement, steps: Snapshot[], current: Snapshot) => {
  const list = versionsFor(steps)
  const disabled = S.readonly ? 'disabled' : ''
  const scroll = body.querySelector<HTMLElement>('.sv-scroll')!
  scroll.innerHTML =
    list
      .map(
        (
          version,
          index,
        ) => `<div class="sv-version" data-index="${index}"><strong ${version.user ? 'data-user' : ''}>${escape(version.name)}</strong>
    <small>${escape(version.author)} · ${escape(version.time)}</small><p ${version.user ? 'data-user' : ''}>${escape(version.note)}</p><div class="sv-actions">
    <button>对比</button><button ${disabled}>重命名</button><button ${disabled}>删除</button><button ${disabled}>恢复</button></div></div>`,
      )
      .join('') || '<p class="sv-description">暂无命名版本</p>'
  const create = document.createElement('button')
  create.className = 'sg-primary'
  create.textContent = '＋ 保存命名版本'
  create.disabled = S.readonly
  create.onclick = () => versionForm(list, current)
  scroll.after(create)
  scroll.onclick = (event) => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    const index = Number(button.closest<HTMLElement>('.sv-version')!.dataset.index)
    const version = list[index]
    const back = () => timeline(1)
    const action = [...button.parentElement!.children].indexOf(button)
    if (action === 0) return compare(version, current)
    if (S.readonly) return
    if (action === 1) return versionForm(list, current, version)
    if (action === 2)
      return approve(
        '删除命名版本',
        `删除「${version.name}」？删除后无法找回此版本。`,
        '删除',
        () => {
          list.splice(index, 1)
          back()
        },
        back,
      )
    approve(
      '恢复命名版本',
      `将当前页面恢复至「${version.name}」？恢复前的画布将另存为命名版本。`,
      '确认恢复',
      () => {
        list.unshift(
          saveVersion(
            current,
            window.localized('恢复前的版本'),
            window.localized(current.name),
          ),
        )
        S.restoreVersion(version.markup, version.color, version.name)
        S.toast(`已恢复「${version.name}」`)
      },
      back,
    )
  }
}
const timeline = (tab: number) => {
  const { steps, index } = S.history()
  const panel = S.pop(
    cloud,
    '历史记录',
    `${tabs(['操作记录', '命名版本'], tab)}
    <div class="sv-meta">${escape(S.board.dataset.name)} · ${tab ? '版本仅保留在本次会话' : `共 ${steps.length} 步`}</div>
    <div class="sv-scroll"></div>`,
    348,
  )
  panel
    .querySelectorAll('[data-tab]')
    .forEach(
      (button) => (button.onclick = () => timeline(Number(button.dataset.tab))),
    )
  if (tab) namedVersions(panel, steps, steps[index])
  else operations(panel, steps, index)
}

const protection = document.createElement('div')
protection.className = 'sv-protection'
protection.hidden = true
protection.innerHTML = '<span>只读保护中 · 仅可查看</span><button>退出只读</button>'
protection.querySelector('button')!.onclick = () => S.setReadonly(false)
canvas.append(protection)
const syncNames = {
  saved: '已保存',
  syncing: '同步中',
  waiting: '等待同步',
  failed: '同步失败',
}
type SyncState = keyof typeof syncNames
type DocumentStatus = { state: SyncState; local: boolean; timeout?: number }
const statuses = new Map<string, DocumentStatus>()
const currentStatus = (): DocumentStatus => {
  const key = S.documentKey()
  if (!statuses.has(key)) statuses.set(key, { state: 'saved', local: false })
  return statuses.get(key)!
}
const options = {
  auto: true,
  theme: 'light',
  dev: false,
  fps: true,
  dirty: false,
  tiles: false,
  optimized: true,
  skip: false,
  undo: false,
}
const paintStatus = () => {
  const { state, local } = currentStatus()
  const summary =
    local || state === 'saved' ? '仅本次会话' : `仅本次会话 · ${syncNames[state]}`
  cloud.dataset.state = state
  cloud.dataset.tip = `保存与版本 · ${summary}`
  protection.hidden = !S.readonly
  const panel = document.querySelector<HTMLElement>('.sv-status')
  if (!panel) return
  panel.dataset.state = state
  panel.querySelector('strong')!.textContent = syncNames[state]
  panel.querySelector('small')!.textContent = local
    ? '修改保留在本次浏览器会话'
    : '仅保留在本次会话'
  const sync = panel.querySelector('button')!
  sync.hidden = state === 'saved' || state === 'syncing'
  sync.textContent = state === 'failed' ? '重试' : '立即同步'
}
const syncState = (state: SyncState) => {
  const status = currentStatus()
  clearTimeout(status.timeout)
  status.state = state
  if (state === 'syncing')
    status.timeout = window.setTimeout(() => {
      status.state = 'saved'
      if (currentStatus() === status) paintStatus()
    }, 1400)
  paintStatus()
}
const loadScreen = (failure: boolean) => {
  const body = S.modal(
    failure ? '加载失败' : '正在加载',
    failure
      ? `<div class="sv-error"><b>!</b><strong>文档加载失败</strong>
    <p>暂时无法打开文档，请检查网络连接。</p><div class="sv-row"><button class="sv-sub">返回首页</button>
    <button class="sg-primary">重试</button></div></div>`
      : `<div class="sv-skeleton" role="status" aria-label="正在加载文档">
    <div></div><div></div><div></div></div>`,
    innerWidth,
  )
  body.classList.add('sv-loading')
  if (failure) {
    body.querySelector('.sv-sub').onclick = () => {
      S.close()
      S.home()
    }
    body.querySelector('.sg-primary').onclick = () => loadScreen(false)
    return
  }
  window.setTimeout(() => {
    if (body.isConnected) S.close()
  }, 1700)
}
S.stateDemo = () => {
  const body = S.modal(
    '状态演示',
    `${selectField('sync', '同步状态', currentStatus().state, Object.entries(syncNames))}
    <div class="sv-row"><button class="sv-sub">骨架加载</button><button class="sv-sub">加载失败</button></div>`,
    340,
  )
  body
    .querySelectorAll('.sv-row button')
    .forEach((button, index) => (button.onclick = () => loadScreen(index === 1)))
  body.querySelector('[name=sync]').onchange = (event) => {
    syncState(event.currentTarget.value)
    S.close()
  }
}
S.docStatus = () => {
  const body = S.pop(
    cloud,
    '保存与版本',
    `<div class="sv-status" role="status"><i></i><div><strong></strong><small></small></div><button></button></div>
    <div data-menu><hr>
    <button class="sg-action" data-history>${S.icon('history', 16)}<span>版本历史</span>${S.icon('right', 14)}</button>
    <button class="sg-action" data-version ${S.readonly ? 'disabled' : ''}>${S.icon('plus', 16)}<span>保存命名版本</span></button><hr>
    <button class="sg-action" data-save>${S.icon('save', 16)}<span>保存本地副本</span><small>Ctrl S</small></button>
    <button class="sg-action" data-sync>${S.icon('settings', 16)}<span>同步设置</span>${S.icon('right', 14)}</button></div>`,
    276,
  )
  paintStatus()
  body.querySelector('.sv-status button').onclick = () => syncState('syncing')
  body.querySelector('[data-history]').onclick = () => timeline(1)
  body.querySelector('[data-version]').onclick = () => {
    const { steps, index } = S.history()
    versionForm(versionsFor(steps), steps[index])
  }
  body.querySelector('[data-save]').onclick = () => {
    S.close()
    S.savePage()
  }
  body.querySelector('[data-sync]').onclick = syncSettings
}
const syncSettings = () => {
  const status = currentStatus()
  const body = S.pop(
    cloud,
    '同步设置',
    `${switchField('auto', '自动保存', options.auto)}${switchField('local', '本地草稿', status.local)}<hr>${switchField('readonly', '只读保护', S.readonly)}`,
    310,
  )
  body.querySelector('[name=auto]').onchange = (event) => {
    options.auto = event.currentTarget.checked
    if (options.auto && !status.local && status.state === 'waiting')
      syncState('syncing')
  }
  body.querySelector('[name=local]').onchange = (event) => {
    status.local = event.currentTarget.checked
    if (!status.local && options.auto && status.state === 'waiting')
      syncState('syncing')
    paintStatus()
  }
  body.querySelector('[name=readonly]').onchange = (event) => {
    S.close()
    S.setReadonly(event.currentTarget.checked)
  }
}

const viewButton = canvas.querySelector<SVGElement>('.inspector .tabs > svg')!
canvas.querySelector('.inspector .tabs > span')!.remove()
S.viewSettings = (anchor: Element) => {
  const { grid, rulers } = S.canvasSettings()
  const body = S.pop(
    anchor,
    '显示设置',
    switchField('rulers', '显示标尺', rulers) +
      switchField('grid', '像素网格', grid) +
      '<hr>' +
      switchField('dots', '画布点阵', canvas.classList.contains('sv-dots')) +
      switchField(
        'labels',
        '画框名称与尺寸',
        !canvas.classList.contains('sv-no-labels'),
      ),
  )
  body.onchange = (event) => {
    const control = event.target
    const key = control.name
    if (key === 'dots') return canvas.classList.toggle('sv-dots', control.checked)
    if (key === 'labels')
      return canvas.classList.toggle('sv-no-labels', !control.checked)
    S.configureCanvas({ [key]: control.checked })
  }
}
bind(viewButton, '显示设置', () => S.viewSettings(viewButton))

const monitor = document.createElement('div')
monitor.className = 'sv-monitor'
monitor.innerHTML =
  '<div class="sv-fps"></div><div class="sv-tiles"></div><div class="sv-log"></div>'
const dirtyRect = document.createElement('div')
dirtyRect.className = 'sv-dirty'
canvas.append(monitor, dirtyRect)
const fps = monitor.querySelector<HTMLElement>('.sv-fps')!
const tiles = monitor.querySelector<HTMLElement>('.sv-tiles')!
const log = monitor.querySelector<HTMLElement>('.sv-log')!
let animation: number,
  frames = 0,
  sampleStart = 0
const countFrame = (time: number) => {
  frames++
  if (time - sampleStart >= 500) {
    fps.textContent = `${Math.round((1000 * frames) / (time - sampleStart))} FPS · ${((time - sampleStart) / frames).toFixed(1)} ms/帧`
    frames = 0
    sampleStart = time
  }
  animation = requestAnimationFrame(countFrame)
}
const skipSheet = document.createElement('style')
document.head.append(skipSheet)
const skipTinyLayers = () => {
  const selectors: string[] = []
  for (const layer of S.nodes().slice(1)) {
    if (layer.querySelector('[data-id]')) continue
    const rect = layer.getBoundingClientRect()
    if (Math.max(rect.width, rect.height) < 1)
      selectors.push(`.surface main [data-id="${CSS.escape(layer.dataset.id)}"]`)
  }
  const rules = selectors.length
    ? `${selectors.join(',')}{visibility:hidden!important}`
    : ''
  if (skipSheet.textContent !== rules) skipSheet.textContent = rules
}
const selectionBox = document.querySelector<HTMLElement>('.sg-bounds')!
let previousBounds: DOMRect | undefined
const redrawRegion = () => {
  const rect = (selectionBox.hidden ? S.board : selectionBox).getBoundingClientRect()
  const previous = previousBounds ?? rect
  previousBounds = rect
  const x = Math.min(previous.left, rect.left),
    y = Math.min(previous.top, rect.top)
  return new DOMRect(
    x,
    y,
    Math.max(previous.right, rect.right) - x,
    Math.max(previous.bottom, rect.bottom) - y,
  )
}
const tileCount = (rect: DOMRect, board: DOMRect) => {
  const across = (start: number, end: number, length: number) =>
    Math.max(
      0,
      Math.ceil(Math.min(length, end) / 256) - Math.floor(Math.max(0, start) / 256),
    )
  return (
    across(rect.left - board.left, rect.right - board.left, board.width) *
    across(rect.top - board.top, rect.bottom - board.top, board.height)
  )
}
let sceneOutput: HTMLOutputElement | undefined
let sceneTiled = true
const updateOverlay = () => {
  const { dev, dirty, tiles: compareTiles, skip } = options
  dirtyRect.hidden = !sceneOutput && (!dev || !dirty)
  if (!dev && !sceneOutput) return
  if (dev && skip) skipTinyLayers()
  if (!sceneOutput && !dirty && !compareTiles) return
  const region = redrawRegion(),
    boardBounds = (S.sceneFrame?.() || S.board).getBoundingClientRect()
  const bounds = (sceneOutput ? sceneTiled : options.optimized)
    ? region
    : boardBounds
  if (sceneOutput || dirty)
    Object.assign(dirtyRect.style, {
      left: `${bounds.left}px`,
      top: `${bounds.top}px`,
      width: `${bounds.width}px`,
      height: `${bounds.height}px`,
    })
  if (sceneOutput || compareTiles) {
    const total = tileCount(boardBounds, boardBounds),
      partial = tileCount(region, boardBounds)
    const cost = (count: number) =>
      (
        0.48 +
        count * 0.34 +
        Math.min(1, count / Math.max(1, total)) * S.nodes().length * 0.052
      ).toFixed(2)
    if (sceneOutput) {
      const active = sceneTiled ? partial : total
      sceneOutput.textContent = `${active} / ${total} ${text('块', 'tiles')} · ${cost(active)} ms ${text('模拟', 'simulated')}`
    }
    if (dev && compareTiles)
      tiles.textContent = `模拟帧耗时 · ${options.optimized ? '分片' : '全量'}模式\n全量 ${total} 块  ${cost(total)} ms\n分片 ${partial} 块  ${cost(partial)} ms`
  }
}
S.inspectRender = (
  enabled: boolean,
  optimized: boolean,
  output: HTMLOutputElement,
) => {
  sceneOutput = enabled ? output : undefined
  sceneTiled = optimized
  previousBounds = undefined
  updateOverlay()
}
document.addEventListener('sigma:language', updateOverlay)
window.addEventListener('resize', () => {
  previousBounds = undefined
  updateOverlay()
})
const updateLog = () => {
  if (!options.dev || !options.undo) return
  const { steps, index } = S.history()
  const entries = steps.slice(Math.max(0, index - 2), index + 1).reverse()
  log.textContent = [
    `撤销栈  ${index + 1}/${steps.length}`,
    ...entries.map((step, i) => `${index + 1 - i} · ${step.name}`),
  ].join('\n')
}
const updateMonitor = () => {
  cancelAnimationFrame(animation)
  monitor.hidden = !options.dev
  fps.hidden = !options.fps
  tiles.hidden = !options.tiles
  log.hidden = !options.undo
  if (options.dev && options.fps) {
    fps.textContent = '— FPS'
    sampleStart = performance.now()
    frames = 0
    animation = requestAnimationFrame(countFrame)
  }
  if (!options.dev || !options.skip) skipSheet.textContent = ''
  if (!options.dev || (!options.dirty && !options.tiles)) previousBounds = undefined
  updateLog()
  updateOverlay()
}
const lastSteps = new WeakMap<Snapshot[], Snapshot>()
document.addEventListener('sigma:refresh', () => {
  const { steps, index } = S.history()
  const previous = lastSteps.get(steps)
  const current = steps[index]
  if (!current) return
  if (previous && previous !== current && currentStatus().state !== 'failed') {
    syncState(options.auto && !currentStatus().local ? 'syncing' : 'waiting')
  }
  lastSteps.set(steps, current)
  updateLog()
  paintStatus()
})
document.addEventListener('sigma:draw', updateOverlay)
updateMonitor()

const generalFields = () =>
  selectField('language', text('界面语言', 'Language'), S.lang, [
    ['zh', '简体中文'],
    ['en', 'English'],
  ]) +
  switchField('auto', text('自动保存', 'Auto-save'), options.auto) +
  `<p class="sv-meta">${text('自动保存仅在本次浏览器会话中生效。', 'Auto-save applies only to this browser session.')}</p>`
const canvasFields = () => {
  const { snap, rulers, grid, step } = S.canvasSettings()
  return (
    selectField('theme', text('画布主题', 'Canvas theme'), options.theme, [
      ['light', text('浅色', 'Light')],
      ['dark', text('深色', 'Dark')],
      ['system', text('跟随系统', 'System')],
    ]) +
    switchField('snap', text('吸附至 8 px 网格', 'Snap to 8 px grid'), snap) +
    switchField('rulers', text('显示标尺', 'Show rulers'), rulers) +
    switchField('grid', text('像素网格', 'Pixel grid'), grid) +
    `<div class="sv-field"><span>${text('Shift 微移步长', 'Shift nudge')}</span>
    <label class="sg-unit"><input type="number" name="step" min="1" max="500" value="${step}" aria-label="${text('微移步长', 'Nudge distance')}">px</label></div>`
  )
}
const developerFields = () => {
  const main = switchField('dev', text('开发者模式', 'Developer mode'), options.dev)
  const redraw = `<button class="sg-action sv-redraw">${text('检查重绘范围', 'Inspect redraw')}<small>↗</small></button>`
  if (!options.dev) return redraw + main
  return (
    redraw +
    main +
    `<div class="sv-section">${text('渲染与诊断', 'Rendering and diagnostics')}</div>` +
    switchField('fps', text('FPS 浮窗', 'FPS counter'), options.fps) +
    switchField('dirty', text('脏矩形可视化', 'Dirty rectangles'), options.dirty) +
    switchField(
      'optimized',
      text('脏矩形分片优化', 'Tiled redraw'),
      options.optimized,
    ) +
    switchField(
      'tiles',
      text('全量 / 分片对比 HUD', 'Full / tiled HUD'),
      options.tiles,
    ) +
    switchField(
      'skip',
      text('跳过不可辨认节点', 'Skip subpixel nodes'),
      options.skip,
    ) +
    switchField('undo', text('撤销日志', 'Undo log'), options.undo)
  )
}
const preferences = (tab: number) => {
  const labels = [
    text('通用', 'General'),
    text('画布', 'Canvas'),
    text('开发者', 'Developer'),
  ]
  const fields = [generalFields, canvasFields, developerFields]
  const panel = S.modal(
    text('编辑器偏好设置', 'Editor preferences'),
    `${tabs(labels, tab)}<div class="sv-fields">${fields[tab]()}</div>`,
    434,
  )
  panel
    .querySelectorAll('[data-tab]')
    .forEach(
      (button) => (button.onclick = () => preferences(Number(button.dataset.tab))),
    )
  if (tab === 2) panel.querySelector('.sv-redraw').onclick = S.showRedraw
  panel.querySelector('.sv-fields').onchange = (event) => {
    const control = event.target.closest('[name]')
    const key = control.getAttribute('name')
    if (key === 'language') {
      S.setLanguage(control.value)
      return preferences(tab)
    }
    if (key === 'theme') {
      options.theme = canvas.dataset.svTheme = control.value
      return
    }
    if (key === 'step') {
      const step = Math.max(1, Math.min(500, Math.round(Number(control.value))))
      control.value = String(step)
      return S.configureCanvas({ step })
    }
    if (['snap', 'rulers', 'grid'].includes(key))
      return S.configureCanvas({ [key]: control.checked })
    options[key] = control.checked
    if (
      key === 'auto' &&
      options.auto &&
      !currentStatus().local &&
      currentStatus().state === 'waiting'
    )
      syncState('syncing')
    updateMonitor()
    if (key === 'dev') preferences(tab)
  }
}
S.preferences = () => preferences(0)
