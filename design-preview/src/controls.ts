// The exported player embeds this function verbatim, without the editor runtime.
const registerControls = () => {
  const emit = (control: HTMLElement, type: 'input' | 'change') =>
    control.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
  const consume = (event: Event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value))
  const decimal = (number: number) => Number(number.toPrecision(14))
  const place = (popup: HTMLElement, anchor: Element) => {
    const rect = anchor.getBoundingClientRect()
    const below = innerHeight - rect.bottom - 14
    const above = rect.top - 14
    const flip = popup.offsetHeight > below && above > below
    popup.style.maxHeight = `${clamp(flip ? above : below, 0, popup.offsetHeight)}px`
    const left = rect.left + (rect.width - popup.offsetWidth) / 2
    popup.style.left = `${clamp(left, 8, innerWidth - popup.offsetWidth - 8)}px`
    popup.style.top = `${flip ? rect.top - popup.offsetHeight - 6 : rect.bottom + 6}px`
  }

  let tipTimer: number
  let tipAnchor: Element | null = null
  const tip = document.createElement('div')
  tip.className = 'sg-tooltip sg-floating'
  tip.role = 'tooltip'
  const hideTip = () => {
    clearTimeout(tipTimer)
    tip.remove()
    tipAnchor = null
  }
  const showTip = (anchor: Element) => {
    const text = anchor.getAttribute('data-tip')?.trim()
    if (!text || !anchor.getClientRects().length) return

    const match = text.match(
      /(?:^|\s+)[（(]?((?:(?:Ctrl|Alt|Shift|Cmd|Meta|⌘|⇧|⌥)[+ /]*)*(?:[A-Z0-9]|F\d+|Esc|Del|Space|Enter|Tab|[+\-=]))[）)]?$/,
    )
    const keys = anchor.getAttribute('data-shortcut') || match?.[1]
    tip.textContent = match ? text.slice(0, match.index) : text
    if (keys) {
      const badge = document.createElement('kbd')
      badge.textContent = keys
      tip.append(badge)
    }
    tip.style.maxHeight = ''
    document.body.append(tip)
    place(tip, anchor)
  }
  const queueTip = (event: Event) => {
    const anchor = (event.target as Element).closest('[data-tip]')
    if (tipAnchor === anchor) return
    hideTip()
    if (!anchor || drag || activeSelect) return
    tipAnchor = anchor
    tipTimer = window.setTimeout(() => showTip(anchor), 450)
  }

  let activeSelect: SelectControl | null = null
  const list = document.createElement('div')
  list.className = 'sg-dropdown sg-floating'
  list.role = 'listbox'
  list.id = 'sg-choice-list'
  const dismiss = () => {
    hideTip()
    if (!activeSelect) return
    activeSelect.ariaExpanded = 'false'
    activeSelect.removeAttribute('aria-controls')
    activeSelect.removeAttribute('aria-activedescendant')
    activeSelect = null
    mask.remove()
    list.remove()
    list.replaceChildren()
  }
  const mask = createMask(dismiss)
  mask.classList.add('sg-select-mask')
  mask.onpointerdown = (event) => event.preventDefault()

  abstract class FormControl extends HTMLElement {
    static formAssociated = true
    internals = this.attachInternals()
    get name() {
      return this.getAttribute('name') || ''
    }
    set name(name: string) {
      this.setAttribute('name', name)
    }
    get disabled() {
      return this.matches(':disabled')
    }
    set disabled(disabled: boolean) {
      this.toggleAttribute('disabled', disabled)
    }
    formDisabledCallback(disabled: boolean) {
      this.tabIndex = disabled ? -1 : 0
      if (disabled && this.isSameNode(activeSelect)) dismiss()
    }
    connectedCallback() {
      this.tabIndex = this.disabled ? -1 : 0
      this.render()
    }
    attributeChangedCallback() {
      if (this.isConnected) this.render()
    }
    abstract render(): void
  }

  const optionValue = (option: Element) =>
    option.getAttribute('value') ?? option.textContent.trim()
  class SelectControl extends FormControl {
    static observedAttributes = ['value']
    observer = new MutationObserver(() => this.render())
    cursor = -1
    get options() {
      return Array.from(this.querySelectorAll('sg-option,option'))
    }
    get selected() {
      const options = this.options
      return (
        options.find(
          (option) => optionValue(option) === this.getAttribute('value'),
        ) ??
        options.find((option) => option.hasAttribute('selected')) ??
        options[0]
      )
    }
    get value() {
      const selected = this.selected
      return selected ? optionValue(selected) : ''
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
    get innerHTML() {
      return super.innerHTML
    }
    set innerHTML(markup: string) {
      super.innerHTML = markup
      this.observer.takeRecords()
      this.render()
    }
    constructor() {
      super()
      this.addEventListener('click', () => {
        if (activeSelect === this) dismiss()
        else this.open()
      })
    }
    connectedCallback() {
      this.role = 'combobox'
      this.ariaHasPopup = 'listbox'
      this.ariaExpanded = 'false'
      this.observer.observe(this, {
        childList: true,
        subtree: true,
        characterData: true,
        attributeFilter: ['selected', 'disabled'],
      })
      super.connectedCallback()
    }
    disconnectedCallback() {
      if (activeSelect === this) dismiss()
      this.observer.disconnect()
    }
    render() {
      if (activeSelect === this) dismiss()
      const selected = this.selected
      const caption =
        selected?.textContent.trim() ?? this.getAttribute('placeholder') ?? ''
      this.dataset.caption = this.hasAttribute('data-names')
        ? caption
        : (window.localized?.(caption) ?? caption)
      if (this.name === 'fontWeight')
        this.dataset.short = this.dataset.caption.replace(/ (.+) \/ /, ' ')
      this.internals.setFormValue(selected ? optionValue(selected) : null)
    }
    open() {
      if (this.disabled || !this.options.length) return
      dismiss()
      this.focus({ preventScroll: true })
      activeSelect = this
      this.ariaExpanded = 'true'
      this.setAttribute('aria-controls', list.id)
      const selected = this.selected
      this.options.forEach((option, index) => {
        const row = document.createElement('div')
        row.id = `sg-choice-${index}`
        row.role = 'option'
        row.ariaSelected = String(option === selected)
        row.ariaDisabled = String(option.hasAttribute('disabled'))
        const label = option.textContent.trim()
        row.textContent = this.hasAttribute('data-names')
          ? label
          : (window.localized?.(label) ?? label)
        row.onpointermove = () => this.highlight(index)
        row.onclick = () => this.choose(index)
        list.append(row)
      })
      list.style.maxHeight = ''
      list.style.minWidth = `${Math.min(innerWidth - 16, Math.max(124, this.getBoundingClientRect().width))}px`
      document.body.append(mask, list)
      place(list, this)
      this.cursor = -1
      this.highlight(this.options.indexOf(selected))
      if (this.cursor < 0) this.move(0, 1)
    }
    highlight(index: number) {
      const row = list.children[index]
      if (row.ariaDisabled === 'true' || index === this.cursor) return
      list.children[this.cursor]?.classList.remove('sg-current')
      this.cursor = index
      row.classList.add('sg-current')
      this.setAttribute('aria-activedescendant', row.id)
      row.scrollIntoView({ block: 'nearest' })
    }
    move(index: number, direction: number) {
      while (list.children[index]?.ariaDisabled === 'true') index += direction
      if (list.children[index]) this.highlight(index)
    }
    choose(index: number) {
      if (list.children[index]?.ariaDisabled !== 'false') return
      const value = optionValue(this.options[index])
      const owner = this.closest('section,.sg-body')
      const field = this.getAttribute('aria-label')
      const peers = () =>
        Array.from(owner?.querySelectorAll('sg-select') || []).filter(
          (node) => node.getAttribute('aria-label') === field,
        )
      const position = peers().indexOf(this)
      dismiss()
      if (value === this.value) return
      this.value = value
      emit(this, 'input')
      emit(this, 'change')
      if (!this.isConnected && owner?.isConnected)
        peers()[position]?.focus({ preventScroll: true })
    }
    key(event: KeyboardEvent) {
      const key = event.key
      if (key === 'Tab') return dismiss()
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(key))
        return
      consume(event)
      if (!activeSelect) {
        this.open()
        if (key !== 'Home' && key !== 'End') return
      }
      if (key === 'Home') this.move(0, 1)
      else if (key === 'End') this.move(list.children.length - 1, -1)
      else if (key === 'ArrowDown') this.move(this.cursor + 1, 1)
      else if (key === 'ArrowUp') this.move(this.cursor - 1, -1)
      else this.choose(this.cursor)
    }
  }
  list.onpointerdown = (event) => event.preventDefault()

  class SwitchControl extends FormControl {
    static observedAttributes = ['checked', 'value']
    get checked() {
      return this.hasAttribute('checked')
    }
    set checked(checked: boolean) {
      this.toggleAttribute('checked', checked)
    }
    get value() {
      return this.getAttribute('value') ?? 'on'
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
    constructor() {
      super()
      this.addEventListener('click', () => {
        if (this.disabled) return
        this.checked = !this.checked
        emit(this, 'input')
        emit(this, 'change')
      })
    }
    render() {
      this.role = 'switch'
      this.ariaChecked = String(this.checked)
      this.internals.setFormValue(this.checked ? this.value : null)
    }
  }

  type Drag = {
    pointer: number
    move: (event: PointerEvent) => void
    end: (cancel: boolean) => void
  }
  let drag: Drag | null = null
  const finish = (cancel: boolean) => {
    const current = drag
    drag = null
    current?.end(cancel)
  }
  class SliderControl extends FormControl {
    static observedAttributes = ['value', 'min', 'max', 'step']
    get min() {
      return Number(this.getAttribute('min') ?? 0)
    }
    get max() {
      return Number(this.getAttribute('max') ?? 100)
    }
    get step() {
      return Number(this.getAttribute('step')) || 1
    }
    get value() {
      const raw = Number(this.getAttribute('value') ?? (this.max + this.min) / 2)
      const snapped = this.min + Math.round((raw - this.min) / this.step) * this.step
      return String(clamp(decimal(snapped), this.min, this.max))
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
    render() {
      this.role = 'slider'
      this.ariaValueMin = String(this.min)
      this.ariaValueMax = String(this.max)
      this.ariaValueNow = this.value
      this.internals.setFormValue(this.value)
      const percent =
        ((Number(this.value) - this.min) / (this.max - this.min || 1)) * 100
      this.style.setProperty('--sg-progress', `${percent}%`)
    }
    adjust(value: number) {
      const previous = this.value
      this.value = String(value)
      if (previous === this.value) return false
      emit(this, 'input')
      return true
    }
    start(event: PointerEvent) {
      event.preventDefault()
      this.focus({ preventScroll: true })
      this.setPointerCapture(event.pointerId)
      const rect = this.getBoundingClientRect()
      const before = this.value
      const move = (pointer: PointerEvent) => {
        const ratio = clamp((pointer.clientX - rect.left) / rect.width, 0, 1)
        this.adjust(this.min + (this.max - this.min) * ratio)
      }
      drag = {
        pointer: event.pointerId,
        move,
        end: (cancel) => {
          if (cancel) this.adjust(Number(before))
          else if (this.value !== before) emit(this, 'change')
        },
      }
      move(event)
    }
    key(event: KeyboardEvent) {
      const step = this.step * (event.shiftKey ? 10 : 1)
      const current = Number(this.value)
      const values: Record<string, number> = {
        Home: this.min,
        End: this.max,
        ArrowUp: current + step,
        ArrowRight: current + step,
        ArrowDown: current - step,
        ArrowLeft: current - step,
        PageUp: current + this.step * 10,
        PageDown: current - this.step * 10,
      }
      if (!Object.hasOwn(values, event.key)) return
      consume(event)
      if (this.adjust(values[event.key])) emit(this, 'change')
    }
  }

  const isNumber = (field: EventTarget | null): field is HTMLInputElement =>
    field instanceof HTMLInputElement &&
    field.type === 'number' &&
    !field.readOnly &&
    !field.disabled
  const originals = new WeakMap<HTMLInputElement, string>()
  const restore = (field: HTMLInputElement) => {
    const before = originals.get(field) ?? field.defaultValue
    const changed = field.value !== before || field.validity.badInput
    field.value = before
    if (changed) emit(field, 'input')
  }
  const stepNumber = (field: HTMLInputElement, start: string, steps: number) => {
    const value = Number(start) + steps * (Number(field.step) || 1)
    const next = String(
      clamp(
        decimal(value),
        Number(field.min || -Infinity),
        Number(field.max || Infinity),
      ),
    )
    if (next === field.value) return false
    field.value = next
    emit(field, 'input')
    return true
  }
  const numberKey = (field: HTMLInputElement, event: KeyboardEvent) => {
    if (!['Enter', 'Escape', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    consume(event)
    if (event.key === 'Escape') restore(field)
    if (event.key === 'Enter' || event.key === 'Escape') return field.blur()
    const steps = (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1)
    if (stepNumber(field, field.value, steps)) emit(field, 'change')
  }
  const scrub = (event: PointerEvent, source: Element) => {
    if (source.closest('input,textarea,button,a,sg-switch,sg-select,sg-slider'))
      return
    const label = source.closest('label,.sp-pct,.field,.sv-field,[data-scrub]')
    if (!label) return
    const field =
      label instanceof HTMLLabelElement
        ? label.control
        : label.querySelector('input[type=number]')
    if (!isNumber(field)) return

    label.setPointerCapture(event.pointerId)
    const before = field.value
    let moved = false
    drag = {
      pointer: event.pointerId,
      move: (pointer) => {
        const distance = Math.round(pointer.clientX - event.clientX)
        if (!moved && Math.abs(distance) < 3) return
        moved = true
        document.documentElement.classList.add('sg-scrubbing')
        stepNumber(field, before, distance * (pointer.shiftKey ? 10 : 1))
      },
      end: (cancel) => {
        if (!moved) return
        document.documentElement.classList.remove('sg-scrubbing')
        field.dispatchEvent(new Event('scrubend'))
        if (cancel) {
          field.value = before
          emit(field, 'input')
        } else if (field.value !== before) emit(field, 'change')
      },
    }
  }

  window.addEventListener(
    'keydown',
    (event) => {
      hideTip()
      if (event.isComposing) return
      if (event.key === 'Escape' && (drag || activeSelect)) {
        consume(event)
        finish(true)
        dismiss()
        return
      }
      const field = event.target
      if (activeSelect) return activeSelect.key(event)
      if (
        event.key === 'Escape' &&
        field instanceof Element &&
        field.closest('.sc-picker.sg-floating')
      )
        return
      if (isNumber(field)) return numberKey(field, event)
      if (!(field instanceof FormControl) || field.disabled) return
      if (field instanceof SelectControl || field instanceof SliderControl)
        field.key(event)
      else if (event.key === ' ' || event.key === 'Enter') {
        consume(event)
        if (!event.repeat) field.click()
      }
    },
    true,
  )
  document.addEventListener(
    'focusin',
    (event) => {
      const field = event.target as Element
      if (activeSelect && field !== activeSelect) dismiss()
      if (isNumber(field)) originals.set(field, field.value)
      if (field.matches(':focus-visible')) queueTip(event)
    },
    true,
  )
  document.addEventListener(
    'change',
    (event) => {
      const field = event.target
      if (!isNumber(field)) return
      if (field.value && field.validity.valid) originals.set(field, field.value)
      else {
        consume(event)
        restore(field)
      }
    },
    true,
  )
  document.addEventListener(
    'blur',
    (event) => {
      const field = event.target
      if (isNumber(field) && (!field.value || !field.validity.valid)) restore(field)
      hideTip()
    },
    true,
  )
  document.addEventListener(
    'pointerdown',
    (event) => {
      hideTip()
      const source = event.target as Element
      if (list.contains(source) || source === mask) return
      if (event.button !== 0 || drag) return
      if (source instanceof SliderControl && !source.disabled) source.start(event)
      else scrub(event, source)
    },
    true,
  )
  window.addEventListener(
    'pointermove',
    (event) => {
      if (drag?.pointer === event.pointerId) drag.move(event)
    },
    true,
  )
  window.addEventListener(
    'pointerup',
    (event) => {
      if (drag?.pointer === event.pointerId) finish(false)
    },
    true,
  )
  window.addEventListener(
    'pointercancel',
    (event) => {
      if (drag?.pointer === event.pointerId) finish(true)
    },
    true,
  )
  document.addEventListener(
    'pointerover',
    (event) => {
      if (!event.buttons && event.pointerType !== 'touch') queueTip(event)
    },
    true,
  )
  document.addEventListener(
    'pointerout',
    (event) => {
      if (
        !(event.relatedTarget instanceof Node) ||
        !tipAnchor?.contains(event.relatedTarget)
      )
        hideTip()
    },
    true,
  )
  window.addEventListener(
    'scroll',
    (event) => {
      if (event.target === list) return
      hideTip()
      if (!activeSelect) return
      const scroller = event.target
      if (!(scroller instanceof Element) || !scroller.contains(activeSelect)) return
      const bounds = scroller.getBoundingClientRect(),
        anchor = activeSelect.getBoundingClientRect()
      if (
        anchor.bottom <= bounds.top ||
        anchor.top >= bounds.bottom ||
        anchor.right <= bounds.left ||
        anchor.left >= bounds.right
      )
        return dismiss()
      list.style.maxHeight = ''
      place(list, activeSelect)
    },
    true,
  )
  window.addEventListener('resize', dismiss)
  window.addEventListener('blur', () => {
    finish(true)
    dismiss()
  })
  customElements.define('sg-select', SelectControl)
  customElements.define('sg-switch', SwitchControl)
  customElements.define('sg-slider', SliderControl)
  return dismiss
}

S.dismissControls = registerControls()
