const favorites = [
  'ffffff',
  'e4e6ed',
  'a2a7b5',
  '727782',
  '343644',
  '20212b',
  '000000',
  '514bfa',
  '8781ff',
  'af56ee',
  'ef477e',
  'f94144',
  'ff8534',
  'ffca3a',
  '9acb3c',
  '25b572',
  '15b9aa',
  '1cbde4',
  '3884ff',
  '2651d9',
].map((hex) => '#' + hex)
const clamp = (n: number, max = 100) => Math.min(max, Math.max(0, n))
const byte = (n: number) => Math.round(n).toString(16).padStart(2, '0')
const parseHex = (text: string) => {
  let digits = text.trim().replace(/^#/, '').toLowerCase()
  if (!/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(digits)) return
  if (digits.length <= 4) digits = [...digits].map((d) => d + d).join('')
  const alpha =
    digits.length === 8
      ? Math.round((parseInt(digits.slice(6), 16) * 100) / 255)
      : undefined
  return { color: '#' + digits.slice(0, 6), alpha }
}

class HSV {
  hue = 0
  saturation = 0
  brightness = 0

  read = (hex: string) => {
    const [r, g, b] = hex
      .slice(1)
      .match(/../g)!
      .map((pair) => parseInt(pair, 16))
    const peak = Math.max(r, g, b),
      range = peak - Math.min(r, g, b)
    this.brightness = (peak * 100) / 255
    this.saturation = peak ? (range * 100) / peak : 0
    // Grays have no intrinsic hue. Retain the last one for the next drag.
    if (!range) return
    let sector = 4 + (r - g) / range
    if (peak === r) sector = (g - b) / range
    else if (peak === g) sector = 2 + (b - r) / range
    this.hue = (sector * 60 + 360) % 360
  }

  get hex() {
    const channel = (offset: number) => {
      const k = (offset + this.hue / 60) % 6
      return byte(
        ((255 * this.brightness) / 100) *
          (1 - (this.saturation / 100) * clamp(Math.min(k, 4 - k), 1)),
      )
    }
    return '#' + channel(5) + channel(3) + channel(1)
  }
}

const documentColors = () => {
  const colors = new Set<string>()
  for (const node of S.nodes()) {
    const css = getComputedStyle(node)
    const paints = [
      css.backgroundColor,
      css.backgroundImage.includes('gradient(') ? css.backgroundImage : '',
      css.boxShadow,
    ]
    if (node.dataset.kind === 'text') paints.push(css.color)
    if (css.borderStyle !== 'none') paints.push(css.borderColor)
    for (const paint of paints) {
      for (const match of paint.matchAll(
        /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/g,
      )) {
        if (match[4] === '0') continue
        colors.add(
          '#' +
            match
              .slice(1, 4)
              .map((n) => byte(+n))
              .join(''),
        )
      }
    }
  }
  return [...colors]
}

const pipette =
  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6 3-3a2.83 2.83 0 1 1 4 4l-3 3m-6-6 8 8m-3-1-9 9-5 1 1-5 9-9"/></svg>'
const controls = `
  <div class="sc-plane" tabindex="0" role="slider" aria-label="饱和度与明度" data-channel="sv">
    <canvas width="540" height="280"></canvas><span class="sc-knob"></span>
  </div>
  <div class="sc-mix">
    <div class="sc-checker sc-preview"></div>
    <div class="sc-tracks">
      <div class="sc-hue" role="slider" tabindex="0" aria-label="色相" aria-valuemax="360" data-channel="hue"><span class="sc-knob"></span></div>
      <div class="sc-alpha" role="slider" tabindex="0" aria-label="不透明度" data-channel="alpha"><span class="sc-knob"></span></div>
    </div>
    <button class="sc-drop" type="button" aria-label="吸管取色" data-tip="吸管取色">${pipette}</button>
  </div>
  <div class="sc-fields">
    <label><span>HEX</span><input type="text" spellcheck="false" autocomplete="off" aria-label="十六进制颜色" maxlength="9"></label>
    <label><input type="number" min="0" max="100" aria-label="颜色不透明度"><span>%</span></label>
  </div>
  <div class="sc-palettes"><button type="button" aria-pressed="true">常用色</button><button type="button" aria-pressed="false">文档颜色</button></div>
  <div class="sc-colors"></div>`

const paintPlane = (canvas: HTMLCanvasElement, hue: number) => {
  const ctx = canvas.getContext('2d')!
  const { width, height } = canvas
  const saturation = ctx.createLinearGradient(0, 0, width, 0)
  saturation.addColorStop(0, '#fff')
  saturation.addColorStop(1, `hsl(${hue} 100% 50%)`)
  ctx.fillStyle = saturation
  ctx.fillRect(0, 0, width, height)
  const darkness = ctx.createLinearGradient(0, 0, 0, height)
  darkness.addColorStop(0, '#0000')
  darkness.addColorStop(1, '#000')
  ctx.fillStyle = darkness
  ctx.fillRect(0, 0, width, height)
}

type Channel = 'sv' | 'hue' | 'alpha'
const noop = () => {}
S.dismissColor = noop

class SigmaColor extends HTMLElement {
  static observedAttributes = ['value', 'alpha', 'disabled', 'inline']
  private hsv = new HSV()
  private panel?: HTMLElement
  private trigger?: HTMLButtonElement
  private lifetime?: AbortController
  private reflecting = false
  private dragging?: number
  private paintedHue?: number

  get value() {
    return this.hsv.hex
  }
  set value(hex: string) {
    const parsed = parseHex(hex)
    if (!parsed) return
    this.setAttribute('value', parsed.color)
    if (parsed.alpha !== undefined) this.alpha = parsed.alpha
  }
  get alpha() {
    return clamp(Number(this.getAttribute('alpha') ?? 100))
  }
  set alpha(percent: number) {
    this.setAttribute('alpha', String(clamp(percent)))
  }
  get disabled() {
    return this.hasAttribute('disabled')
  }
  set disabled(disabled: boolean) {
    this.toggleAttribute('disabled', disabled)
  }
  private get inline() {
    return this.hasAttribute('inline')
  }
  private get blocked() {
    return this.disabled || S.readonly
  }

  connectedCallback() {
    if (this.inline) return this.open()
    const trigger = document.createElement('button')
    trigger.type = 'button'
    trigger.className = 'sc-trigger sc-checker'
    trigger.ariaLabel = this.ariaLabel || '选择颜色'
    trigger.setAttribute('aria-haspopup', 'dialog')
    trigger.ariaExpanded = 'false'
    trigger.onclick = () => (this.panel ? this.dismiss() : this.open())
    this.trigger = trigger
    this.replaceChildren(trigger)
    this.render()
  }

  disconnectedCallback() {
    this.dismiss()
    this.trigger = undefined
  }

  attributeChangedCallback(
    name: string,
    previous: string | null,
    next: string | null,
  ) {
    if (this.reflecting || previous === next) return
    if (name === 'value') this.hsv.read(parseHex(next ?? '')?.color ?? '#000000')
    if (!this.isConnected) return
    if (name === 'inline' && (this.trigger || this.panel)) {
      this.disconnectedCallback()
      this.replaceChildren()
      this.connectedCallback()
      return
    }
    if (name === 'disabled' && this.disabled && this.trigger) this.dismiss()
    this.render()
  }

  private dismiss = () => {
    this.lifetime?.abort()
    this.panel?.remove()
    this.panel = undefined
    this.dragging = undefined
    this.paintedHue = undefined
    if (this.trigger) this.trigger.ariaExpanded = 'false'
    if (S.dismissColor === this.dismiss) S.dismissColor = noop
  }

  private open = () => {
    const panel = document.createElement('div')
    panel.className = 'sc-picker'
    this.panel = panel
    this.lifetime = new AbortController()
    panel.innerHTML = controls
    panel.oninput = panel.onchange = (e) => e.stopPropagation()
    panel.onkeydown = (e) => {
      if (e.key !== 'Escape') e.stopPropagation()
    }
    panel.onclick = (e) => e.stopPropagation()
    for (const track of panel.querySelectorAll<HTMLElement>('[data-channel]'))
      this.bindTrack(track)
    this.bindFields(panel)
    panel.querySelector<HTMLButtonElement>('.sc-drop')!.onclick = this.sample
    panel
      .querySelectorAll<HTMLButtonElement>('.sc-palettes button')
      .forEach((button, i) => (button.onclick = () => this.showColors(i)))
    this.showColors(0)
    if (this.inline) this.replaceChildren(panel)
    else this.float(panel)
    this.render()
  }

  private float = (panel: HTMLElement) => {
    S.dismissColor()
    S.dismissColor = this.dismiss
    panel.classList.add('sg-floating')
    panel.setAttribute('role', 'dialog')
    panel.ariaLabel = '选择颜色'
    this.trigger!.ariaExpanded = 'true'
    const signal = this.lifetime!.signal
    const closePicker = () => {
      this.dismiss()
      this.trigger?.focus({ preventScroll: true })
    }
    const mask = createMask(closePicker)
    mask.classList.add('sg-color-mask')
    signal.addEventListener('abort', () => mask.remove(), { once: true })
    panel.prepend(panelHeading('选择颜色', closePicker))
    document.body.append(mask, panel)
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          e.key !== 'Escape' ||
          e.isComposing ||
          document.querySelector('.sc-sample-layer')
        )
          return
        e.preventDefault()
        e.stopImmediatePropagation()
        closePicker()
      },
      { capture: true, signal },
    )
    window.addEventListener('resize', this.position, { signal })
    window.addEventListener('scroll', this.position, { capture: true, signal })
    this.position()
    panel.querySelector<HTMLElement>('.sc-plane')!.focus({ preventScroll: true })
  }

  private position = () => {
    const { left, right, top, bottom } = this.trigger!.getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h, style } = this.panel!
    let x = (left + right - w) / 2,
      y = bottom + 8
    if (left > w + 16 || right + w + 16 < innerWidth) {
      x = left > w + 16 ? left - w - 8 : right + 8
      y = (top + bottom - h) / 2
    } else if (y + h > innerHeight - 8) y = top - h - 8
    style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'
    style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px'
  }

  private showColors = (index: number) => {
    const panel = this.panel!
    panel
      .querySelectorAll<HTMLButtonElement>('.sc-palettes button')
      .forEach((button, i) => (button.ariaPressed = String(i === index)))
    const grid = panel.querySelector<HTMLElement>('.sc-colors')!
    grid.replaceChildren()
    const colors = index ? documentColors() : favorites
    for (const hex of colors) {
      const swatch = document.createElement('button')
      swatch.type = 'button'
      swatch.ariaLabel = swatch.dataset.tip = hex.toUpperCase()
      swatch.style.backgroundColor = hex
      swatch.dataset.hex = hex
      swatch.ariaPressed = String(hex === this.value)
      swatch.onclick = () => this.apply(hex)
      grid.append(swatch)
    }
    if (!colors.length) grid.textContent = '当前画板暂无颜色'
  }

  private sample = () => {
    if (this.blocked) return
    const layer = document.createElement('div')
    layer.className = 'sc-sample-layer sg-floating'
    layer.innerHTML = '<div><i></i><span>点击画面取色 · Esc 退出</span></div>'
    document.body.append(layer)
    const lifetime = new AbortController(),
      signal = lifetime.signal
    const finish = () => {
      layer.remove()
      lifetime.abort()
    }
    this.lifetime!.signal.addEventListener('abort', finish, { once: true, signal })
    const sampleAt = (e: PointerEvent) => {
      const elements = document.elementsFromPoint(e.clientX, e.clientY)
      for (const el of elements) {
        if (layer.contains(el)) continue
        const css = getComputedStyle(el)
        const source = el instanceof SVGElement ? css.fill : css.backgroundColor
        const rgb = source.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/)
        if (rgb && rgb[4] !== '0')
          return (
            '#' +
            rgb
              .slice(1, 4)
              .map((channel) => byte(Number(channel)))
              .join('')
          )
        if (el.matches('[data-kind=text],button,span,h1,p')) {
          const color = css.color.match(/\d+/g)
          if (color)
            return (
              '#' +
              color
                .slice(0, 3)
                .map((channel) => byte(Number(channel)))
                .join('')
            )
        }
      }
      return '#f1f3f8'
    }
    const chip = layer.firstElementChild as HTMLElement
    layer.onpointermove = (e) => {
      const hex = sampleAt(e)
      chip.style.left = Math.min(innerWidth - 159, e.clientX + 14) + 'px'
      chip.style.top = Math.min(innerHeight - 46, e.clientY + 14) + 'px'
      chip.querySelector('i')!.style.background = hex
      chip.querySelector('span')!.textContent = hex.toUpperCase() + ' · Esc'
    }
    layer.onclick = (e) => {
      const hex = sampleAt(e)
      finish()
      this.apply(hex)
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopImmediatePropagation()
          finish()
        }
      },
      { capture: true, signal },
    )
  }

  private bindFields = (panel: HTMLElement) => {
    const [hex, alpha] = panel.querySelectorAll<HTMLInputElement>('.sc-fields input')
    for (const field of [hex, alpha]) {
      field.onfocus = () => field.select()
      field.onkeydown = (e) => {
        if (e.key !== 'Enter' || e.isComposing) return
        e.preventDefault()
        field.blur()
      }
    }
    hex.onchange = () => this.apply(hex.value)
    alpha.oninput = () => {
      if (!alpha.value || !alpha.validity.valid || this.blocked) return
      this.alpha = alpha.valueAsNumber
      this.emit('input')
    }
    alpha.onchange = () => {
      if (!alpha.value || this.blocked) return this.render()
      const percent = clamp(Math.round(alpha.valueAsNumber))
      const changed = this.alpha !== percent
      this.alpha = percent
      alpha.value = String(percent)
      if (changed) this.emit('input')
      this.emit('change')
    }
  }

  private apply = (text: string) => {
    if (this.blocked) return this.render()
    const parsed = parseHex(text)
    if (!parsed) {
      S.toast('请输入 3、4、6 或 8 位十六进制颜色')
      return this.render()
    }
    this.value = text
    this.render()
    this.emit('input')
    this.emit('change')
  }

  private emit = (type: string) =>
    this.dispatchEvent(new Event(type, { bubbles: true }))

  private bindTrack = (track: HTMLElement) => {
    const channel = track.dataset.channel as Channel
    const move = (e: PointerEvent) => {
      if (this.dragging !== e.pointerId || this.blocked) return
      const rect = track.getBoundingClientRect()
      this.adjust(
        channel,
        ((e.clientX - rect.left) * 100) / rect.width,
        100 - ((e.clientY - rect.top) * 100) / rect.height,
      )
    }
    track.onpointerdown = (e) => {
      if (e.button !== 0 || this.dragging !== undefined || this.blocked) return
      track.setPointerCapture(e.pointerId)
      this.dragging = e.pointerId
      move(e)
    }
    track.onpointermove = move
    track.onlostpointercapture = (e) => {
      if (this.dragging !== e.pointerId) return
      this.dragging = undefined
      if (!this.blocked) this.emit('change')
    }
    track.onkeydown = (e) => this.nudge(channel, e)
  }

  private nudge = (channel: Channel, e: KeyboardEvent) => {
    if (
      !['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key) ||
      this.blocked
    )
      return
    e.preventDefault()
    const step =
      (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1) * (e.shiftKey ? 10 : 1)
    const { saturation, brightness, hue } = this.hsv
    const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp'
    if (channel === 'sv')
      this.adjust(
        channel,
        vertical ? saturation : saturation + step,
        vertical ? brightness + step : brightness,
      )
    else
      this.adjust(
        channel,
        channel === 'alpha' ? this.alpha + step : (hue + step) / 3.6,
        0,
      )
    this.emit('change')
  }

  private adjust = (channel: Channel, x: number, y: number) => {
    if (channel === 'alpha') this.alpha = Math.round(x)
    else {
      if (channel === 'hue') this.hsv.hue = Math.round(clamp(x) * 3.6)
      else {
        this.hsv.saturation = clamp(x)
        this.hsv.brightness = clamp(y)
      }
      this.reflecting = true
      this.setAttribute('value', this.value)
      this.reflecting = false
      this.render()
    }
    this.emit('input')
  }

  private render = () => {
    const hex = this.value,
      alpha = this.alpha
    if (this.trigger) {
      this.trigger.disabled = this.disabled
      this.trigger.dataset.tip = `${hex.toUpperCase()} · ${alpha}%`
      this.trigger.style.setProperty('--sc-sample', hex + byte((alpha * 255) / 100))
    }
    const panel = this.panel
    if (!panel) return
    panel.inert = this.disabled
    const { hue, saturation, brightness } = this.hsv
    if (this.paintedHue !== hue) {
      paintPlane(panel.querySelector('canvas')!, hue)
      this.paintedHue = hue
    }
    panel.style.setProperty('--sc-color', hex)
    panel.style.setProperty('--sc-sample', hex + byte((alpha * 255) / 100))
    panel.style.setProperty('--sc-hue', String(hue))
    panel.style.setProperty('--sc-alpha', alpha + '%')
    const [plane, spectrum, opacity] =
      panel.querySelectorAll<HTMLElement>('[data-channel]')
    plane.style.setProperty('--sc-x', saturation + '%')
    plane.style.setProperty('--sc-y', 100 - brightness + '%')
    plane.ariaValueNow = String(Math.round(saturation))
    plane.ariaValueText = `饱和度 ${Math.round(saturation)}%，明度 ${Math.round(brightness)}%`
    spectrum.ariaValueNow = String(Math.round(hue))
    opacity.ariaValueNow = String(alpha)
    const [code, percent] =
      panel.querySelectorAll<HTMLInputElement>('.sc-fields input')
    code.value = hex.slice(1).toUpperCase()
    percent.value = String(alpha)
    for (const chip of panel.querySelectorAll<HTMLButtonElement>('[data-hex]'))
      chip.ariaPressed = String(chip.dataset.hex === hex)
  }
}

customElements.define('sg-color', SigmaColor)
