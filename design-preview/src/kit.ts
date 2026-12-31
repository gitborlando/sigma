const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
const all = (selector: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector))
const icon = find('.spec-shape'),
  radius = find<HTMLInputElement>('.properties input')
const fill = find<HTMLElement & { value: string; alpha: number }>(
  '.paint-field sg-color',
)
const alpha = find<HTMLElement & { value: string }>('sg-slider')
const dots = find<HTMLElement & { checked: boolean }>('.properties sg-switch')
const update = () => {
  if (radius.value && radius.validity.valid)
    icon.style.borderRadius = radius.value + 'px'
  for (const mode of all('[data-shape]')) {
    const selected =
      mode.dataset.shape === radius.value ||
      (mode.dataset.shape === '36' &&
        radius.valueAsNumber > 0 &&
        radius.valueAsNumber < 84)
    mode.ariaPressed = String(selected)
  }
  icon.style.backgroundColor = fill.value
  icon.style.opacity = String(Number(alpha.value) / 100)
  find('.paint-field output').textContent = fill.value.slice(1).toUpperCase()
  find('.alpha output').textContent = alpha.value + '%'
  find('.sample-board').dataset.dots = String(dots.checked)
}
for (const mode of all('[data-shape]'))
  mode.onclick = () => {
    radius.value = mode.dataset.shape!
    update()
  }
find('.properties').oninput = (event) => {
  if (event.target === fill) alpha.value = String(fill.alpha)
  if (event.target === alpha) fill.alpha = Number(alpha.value)
  update()
}
find('.reset').onclick = () => {
  fill.value = '#554cf2'
  fill.alpha = 100
  alpha.value = '100'
  dots.checked = true
  radius.value = '36'
  update()
}
const tones = {
  blue: '品牌',
  active: '强调文字',
  tint: '选中背景',
  ink: '主文字',
  body: '正文',
  label: '辅助文字',
  paper: '面板',
  input: '输入背景',
  canvas: '画布',
  divider: '分隔线',
  positive: '成功',
  danger: '错误',
}
const tokens = getComputedStyle(document.documentElement)
for (const [name, label] of Object.entries(tones)) {
  const color = tokens
    .getPropertyValue('--' + name)
    .trim()
    .toUpperCase()
  const swatch = document.createElement('button')
  swatch.innerHTML = `<span class="tone" style="background:${color}"></span>${label}<code>${color}</code>`
  swatch.dataset.tip = '应用到图标'
  swatch.onclick = () => {
    fill.value = color
    update()
    find('#overview').scrollIntoView()
  }
  find('.swatches').append(swatch)
}
find('.rhythm').innerHTML = [4, 6, 8, 12, 14, 16, 24]
  .map((n) => `<span><i style="width:${n}px"></i>${n}</span>`)
  .join('')
find('.radii').innerHTML = ['small', 'field', 'popup', 'island']
  .map(
    (name) =>
      `<span><i style="border-radius:var(--r-${name})"></i>${parseInt(tokens.getPropertyValue('--r-' + name))}</span>`,
  )
  .join('')
const weight = find<HTMLElement & { value: string }>('[name=weight]')
weight.innerHTML = [
  'Thin',
  'Extra Light',
  'Light',
  'Regular',
  'Medium',
  'Semi Bold',
  'Bold',
  'Extra Bold',
  'Black',
]
  .map(
    (name, i) =>
      `<sg-option value="${100 * i + 100}">${100 * i + 100} ${name}</sg-option>`,
  )
  .join('')
weight.onchange = () => (find('.type-preview').style.fontWeight = weight.value)
const italic = find<HTMLElement & { checked: boolean }>('[aria-label=斜体]')
italic.onchange = () =>
  (find('.type-preview').style.fontStyle = italic.checked ? 'italic' : 'normal')
const dialog = find<HTMLDialogElement>('dialog')
dialog.prepend(panelClose(() => dialog.close()))
const confirmAction = (
  heading: string,
  description: string,
  confirm: string,
  feedback: string,
) => {
  find('dialog h3').textContent = heading
  find('dialog p').textContent = description
  find('dialog .primary').textContent = confirm
  dialog.returnValue = ''
  dialog.onclose = () => {
    if (dialog.returnValue === 'confirm') S.toast(feedback)
  }
  dialog.showModal()
}
for (const action of all('[data-feedback]'))
  action.onclick = () => (find('.response').textContent = action.dataset.feedback!)
find('.delete').onclick = () =>
  confirmAction('删除图层？', '这会从画框中移除当前图层。', '删除', '已删除示例图层')
find('#open-dialog').onclick = () =>
  confirmAction(
    '创建副本',
    '将在我的文件中保留一个独立副本。',
    '创建副本',
    '已创建示例副本',
  )
find('#tip').onclick = () => S.toast('适应窗口 · Shift 1')
const formats = all('[data-file]')
const selectAll = find('#all-files')
selectAll.onclick = () => {
  selectAll.ariaChecked = String(selectAll.ariaChecked !== 'true')
  for (const format of formats) format.ariaChecked = selectAll.ariaChecked
}
for (const format of formats)
  format.onclick = () => {
    format.ariaChecked = String(format.ariaChecked !== 'true')
    const uniform = formats.every(
      (button) => button.ariaChecked === format.ariaChecked,
    )
    selectAll.ariaChecked = uniform ? format.ariaChecked : 'mixed'
  }
find('#open-color').onclick = () => find('#overlays .sc-trigger').click()
for (const command of all('#commands button'))
  command.onclick = () => {
    find('#commands').hidePopover()
    S.toast(command.textContent!)
  }
const visible = find<HTMLElement & { checked: boolean }>('[aria-label=图层可见性]')
const lock = find<HTMLElement & { checked: boolean }>('[aria-label=锁定图层]')
let current: HTMLButtonElement
for (const name of [
  'Headline',
  'Description',
  'Pricing',
  'Sign in',
  'Weekly activity',
  '24.8k',
  'Design systems',
  'Features',
  'Contact',
  'Footer',
]) {
  const layer = document.createElement('button')
  layer.textContent = name
  layer.dataset.visible = 'true'
  layer.onclick = () => {
    if (current) current.ariaPressed = 'false'
    current = layer
    layer.ariaPressed = 'true'
    visible.checked = layer.dataset.visible === 'true'
    lock.checked = layer.dataset.locked === 'true'
    find('.layer-inspect').textContent = name
  }
  find('.tree').append(layer)
}
find('.tree button').click()
visible.onchange = () => (current.dataset.visible = String(visible.checked))
lock.onchange = () => (current.dataset.locked = String(lock.checked))
const links = all('nav a')
const mark = () => {
  const last = scrollY + innerHeight >= document.documentElement.scrollHeight - 1
  const section = all('section')
    .filter((section) => section.getBoundingClientRect().top <= 135)
    .at(-1)
  let active = links.find((link) => link.getAttribute('href') === '#' + section?.id)
  if (last) {
    const requested = links.find(
      (link) => link.getAttribute('href') === location.hash,
    )
    active = links.at(-1)
    if (requested && find(location.hash).getBoundingClientRect().top >= 0)
      active = requested
  }
  for (const link of links) {
    if (active === link) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll', mark)
window.addEventListener('hashchange', mark)
mark()
update()
