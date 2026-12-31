const surface = document.querySelector<HTMLElement>('.surface')!
const strip = surface.querySelector<HTMLElement>('.collaboration')!
const avatar = strip.querySelector<HTMLElement>('.avatar')!
strip.querySelectorAll(':scope > svg').forEach((icon) => icon.remove())
const lifetime = new AbortController()
const { signal } = lifetime
const attach = (
  anchor: HTMLElement | SVGElement,
  label: string,
  run: () => void,
) => {
  anchor.setAttribute('role', 'button')
  anchor.setAttribute('aria-label', label)
  anchor.dataset.tip = label
  anchor.tabIndex = 0
  anchor.addEventListener('click', run, { signal })
  anchor.addEventListener(
    'keydown',
    (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.stopPropagation()
      event.preventDefault()
      run()
    },
    { signal },
  )
}
const layer = (name: string, markup = '') => {
  const host = document.createElement('div')
  host.className = `tm-${name}`
  host.innerHTML = markup
  surface.append(host)
  return host
}
type Select = HTMLElement & { value: string }
const select = (
  name: string,
  label: string,
  choices: Record<string, string>,
  value: string,
) =>
  `<sg-select name="${name}" aria-label="${S.esc(label)}" value="${value}">${Object.entries(
    choices,
  )
    .map(([key, text]) => `<sg-option value="${key}">${text}</sg-option>`)
    .join('')}</sg-select>`

const peers = [
  { name: '陈曦', color: '#dd4b78', x: 0.76, y: 0.6, role: '产品' },
  { name: 'Lin', color: '#008878', x: 0.26, y: 0.39, role: '设计' },
  { name: 'Mia', color: '#9051d8', x: 0.55, y: 0.15, role: '品牌' },
  { name: 'Kai', color: '#367ada', x: 0.38, y: 0.81, role: '开发' },
  { name: '小鹿', color: '#c36a22', x: 0.86, y: 0.29, role: '设计' },
]
type Peer = (typeof peers)[number]
const initial = (name: string) => S.esc(Array.from(name)[0].toUpperCase())
const badge = (peer: Peer) =>
  `<span class="tm-badge" style="--peer:${peer.color}">${initial(peer.name)}</span>`
const presence = layer(
  'presence',
  peers
    .map(
      ({ name, color, x, y }, index) => `
  <div class="tm-cursor" style="left:${x * 100}%;top:${y * 100}%;--peer:${color};animation-delay:-${index * 2}s">
    <svg viewBox="0 0 24 24" width="21" height="21"><path d="M2 2L21 10L12 12L9 21Z" fill="currentColor" stroke="white" stroke-width="2" stroke-linejoin="round"/></svg>
    <span>${name}</span>
  </div>`,
    )
    .join(''),
)
presence.hidden = true
const frame = layer(
  'frame',
  '<div class="tm-bar"><span></span><button>退出跟随</button></div>',
)
frame.hidden = true
let following: Peer | null = null

// Reuse the stage's camera; move the view, never the board or its layers.
const centerOn = (x: number, y: number, centerX: number) => {
  const rect = S.board.getBoundingClientRect()
  autoFit = false
  panX += centerX - rect.left - x * S.zoom
  panY += innerHeight / 2 - rect.top - y * S.zoom
  draw()
}
const stopFollowing = () => {
  following = null
  frame.hidden = true
  strip
    .querySelector('[data-peer][aria-pressed=true]')
    ?.setAttribute('aria-pressed', 'false')
}
const follow = (peer: Peer) => {
  S.close()
  const same = following === peer
  stopFollowing()
  if (same) return

  following = peer
  frame.hidden = false
  frame.style.setProperty('--peer', peer.color)
  frame.querySelector('span')!.textContent = `正在跟随 ${peer.name} 的视角`
  const index = peers.indexOf(peer)
  strip
    .querySelector(`[data-peer="${Math.min(index, 2)}"]`)!
    .setAttribute('aria-pressed', 'true')
  S.fit()
  zoom(S.zoom * (1.45 + index * 0.12))
  centerOn(
    peer.x * S.board.offsetWidth,
    peer.y * S.board.offsetHeight,
    innerWidth / 2,
  )
}
frame.querySelector('button')!.onclick = stopFollowing
const cursorSwitch = () =>
  `<div class="tm-row">显示协作者光标<sg-switch aria-label="显示协作者光标" ${presence.hidden ? '' : 'checked'}></sg-switch></div>`
const connectSwitch = (panel: HTMLElement) => {
  const control = panel.querySelector<HTMLElement & { checked: boolean }>(
    'sg-switch',
  )!
  control.onchange = () => (presence.hidden = !control.checked)
}
let author = avatar.textContent!.trim()
attach(avatar, '个人资料', () => {
  const panel: HTMLElement = S.pop(
    avatar,
    '个人资料',
    `<div class="tm-box">
    <label class="tm-row">昵称<input maxlength="24" value="${S.esc(author)}"></label>
    <div class="tm-row">状态${select('status', '状态', { online: '在线', away: '离开', busy: '忙碌' }, avatar.dataset.status || 'online')}</div>
    ${cursorSwitch()}</div>`,
  )
  const input = panel.querySelector('input')!
  input.oninput = () => {
    const name = input.value.trim()
    if (!name) return
    author = name
    avatar.textContent = Array.from(name)[0].toUpperCase()
  }
  input.onblur = () => (input.value = author)
  const status = panel.querySelector<Select>('sg-select')!
  status.onchange = () => (avatar.dataset.status = status.value)
  connectSwitch(panel)
})
const showPeers = (anchor: HTMLElement) => {
  const panel: HTMLElement = S.pop(
    anchor,
    `在线协作者 · ${peers.length}`,
    `<div class="tm-box"><div data-menu>${peers
      .map(
        (peer) =>
          `<button class="sg-action">${badge(peer)}<span>${peer.name} · ${peer.role}</span><small>${following === peer ? '退出跟随' : '跟随视角'}</small></button>`,
      )
      .join('')}</div><hr>${cursorSwitch()}</div>`,
    280,
  )
  panel
    .querySelectorAll<HTMLButtonElement>('.sg-action')
    .forEach((button, index) => (button.onclick = () => follow(peers[index])))
  connectSwitch(panel)
}
const stack = document.createElement('div')
stack.className = 'tm-stack'
strip.querySelector('i')!.replaceWith(stack)
for (const [index, peer] of peers.slice(0, 3).entries()) {
  const button = document.createElement('button')
  button.dataset.peer = String(index)
  button.ariaPressed = 'false'
  button.dataset.tip = button.ariaLabel =
    index === 2 ? '所有在线协作者' : `跟随 ${peer.name} 的视角`
  button.innerHTML = index === 2 ? `+${peers.length - 2}` : badge(peer)
  button.onclick = () => (index === 2 ? showPeers(button) : follow(peer))
  stack.append(button)
}

let conflictSession: AbortController | undefined
S.conflict = (editable: HTMLElement) => {
  conflictSession?.abort()
  if (S.readonly) return

  const session = (conflictSession = new AbortController())
  const latest = `${editable.innerText.trim()} · ${peers[1].name}`
  const bar = layer(
    'conflict',
    `<span>Lin 更新了这段文字：<strong>${S.esc(latest)}</strong></span>
    <button data-accept>采用最新</button><button>保留我的</button>`,
  )
  bar.setAttribute('role', 'status')
  bar.onpointerdown = (event) => event.preventDefault()
  bar.onclick = (event) => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    if (button.hasAttribute('data-accept') && !S.readonly) {
      editable.textContent = latest
      getSelection()?.collapse(editable, editable.childNodes.length)
      editable.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          inputType: 'insertReplacementText',
        }),
      )
    }
    session.abort()
  }
  editable.addEventListener('blur', () => session.abort(), {
    signal: session.signal,
  })
  session.signal.onabort = () => {
    bar.remove()
    conflictSession = undefined
  }
}

const roles = { view: '可查看', edit: '可编辑' }
const permissions = {
  invited: '仅受邀成员',
  view: '持链接可查看',
  edit: '持链接可编辑',
}
const shares = new Map<string, { access: string; members: Map<string, string> }>()
const copyLink = async (input: HTMLInputElement) => {
  try {
    await navigator.clipboard.writeText(input.value)
    S.toast('已复制模拟链接')
  } catch {
    input.select()
    S.toast('请按 Ctrl+C 复制模拟链接')
  }
}
const showShare = () => {
  const key = pageKey()
  if (!shares.has(key)) shares.set(key, { access: 'invited', members: new Map() })
  const share = shares.get(key)!
  const panel: HTMLElement = S.modal(
    '分享当前页面',
    `<div class="tm-box tm-share">
    <form novalidate class="tm-row"><input type="email" required aria-label="受邀邮箱" placeholder="输入邮箱地址" maxlength="254">
      ${select('invite', '邀请角色', roles, 'view')}<button class="sg-primary">邀请</button></form>
    <div class="tm-row"><strong>${S.esc(author)}（我）</strong><small>所有者</small></div>
    <div class="tm-members"></div>
    <div class="tm-row tm-line"><strong>链接权限</strong>${select('access', '链接权限', permissions, share.access)}</div>
    <div class="tm-row"><input aria-label="模拟链接" readonly><button data-copy>复制链接</button></div>
    <small>邀请和链接仅在本次会话中模拟，不发送邮件。</small></div>`,
    450,
  )
  const members = panel.querySelector<HTMLElement>('.tm-members')!
  const render = () => {
    members.replaceChildren()
    for (const [email, role] of share.members) {
      const row = document.createElement('div')
      row.className = 'tm-row'
      row.innerHTML = `<span>${S.esc(email)}</span>${select('member', email + ' 的角色', roles, role)}<button>移除</button>`
      const control = row.querySelector<Select>('sg-select')!
      control.onchange = () => {
        if (!S.readonly) share.members.set(email, control.value)
      }
      row.querySelector('button')!.onclick = () => {
        if (S.readonly) return
        share.members.delete(email)
        row.remove()
      }
      members.append(row)
    }
  }
  render()
  const email = panel.querySelector('input')!
  const invite = panel.querySelector<Select>('[name=invite]')!
  panel.querySelector('form')!.onsubmit = (event) => {
    event.preventDefault()
    if (S.readonly) return
    if (!email.validity.valid) {
      email.focus()
      return S.toast('请输入有效的邮箱地址')
    }
    const address = email.value.trim().toLowerCase()
    const existing = share.members.has(address)
    share.members.set(address, invite.value)
    email.value = ''
    render()
    members.scrollTop = members.scrollHeight
    S.toast(existing ? '已更新成员权限' : '已添加受邀成员')
  }
  const access = panel.querySelector<Select>('[name=access]')!
  const link = panel.querySelector<HTMLInputElement>('input[readonly]')!
  const path = [S.documentKey(), S.pageID()].map(encodeURIComponent).join('/')
  const updateLink = () =>
    (link.value = `https://sigma.example/share/${path}?access=${share.access}`)
  updateLink()
  access.onchange = () => {
    if (S.readonly) return
    share.access = access.value
    updateLink()
  }
  if (S.readonly)
    panel
      .querySelectorAll<HTMLElement>('form,.tm-members,sg-select')
      .forEach((control) => (control.inert = true))
  panel.querySelector<HTMLButtonElement>('[data-copy]')!.onclick = () =>
    copyLink(link)
}
attach(strip.querySelector<HTMLElement>('b')!, '分享', showShare)

const keyFor = (id: string) => JSON.stringify([S.documentKey(), id])
const pageKey = () => keyFor(S.pageID())
let currentKey = ''
const refreshPage = () => {
  const key = pageKey()
  if (key === currentKey) return
  if (document.querySelector('.tm-share')) S.close()
  stopFollowing()
  conflictSession?.abort()
  currentKey = key
}
document.addEventListener('sigma:refresh', refreshPage, { signal })
document.addEventListener(
  'sigma:drop-page',
  (event) => {
    const key = keyFor((event as CustomEvent).detail.id)
    shares.delete(key)
  },
  { signal },
)
const canvas = surface.querySelector('main')!
document.addEventListener(
  'sigma:draw',
  () => {
    presence.style.width = canvas.style.width
    presence.style.height = canvas.style.height
  },
  { signal },
)
refreshPage()
document.addEventListener(
  'pointerdown',
  (event) => {
    const clicked = event.target as Element
    if (following && (clicked === surface || clicked.closest('main,.sg-bounds')))
      stopFollowing()
  },
  { signal, capture: true },
)
document.addEventListener(
  'wheel',
  (event) => {
    const hovered = event.target as Element
    if (following && (hovered === surface || hovered.closest('main')))
      stopFollowing()
  },
  { signal, passive: true },
)
window.addEventListener(
  'keydown',
  (event) => {
    if (
      event.key !== 'Escape' ||
      event.isComposing ||
      document.querySelector('.sg-panel,[contenteditable]')
    )
      return
    if (!following) return
    stopFollowing()
    event.stopImmediatePropagation()
  },
  { signal, capture: true },
)
window.addEventListener(
  'pagehide',
  (event) => {
    if (event.persisted) return
    conflictSession?.abort()
    lifetime.abort()
  },
  { signal },
)
