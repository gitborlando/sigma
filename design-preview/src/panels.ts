// Keep the mask in place through pointerup so the click can't reach the canvas.
const createMask = (dismiss: () => void) => {
  const mask = document.createElement('div')
  mask.className = 'sg-mask'
  mask.onclick = dismiss
  mask.oncontextmenu = (event) => {
    event.preventDefault()
    dismiss()
  }
  return mask
}

const panelClose = (dismiss: () => void) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'sg-close'
  button.ariaLabel = '关闭'
  button.onclick = dismiss
  return button
}

const panelHeading = (title: string, dismiss: () => void) => {
  const heading = document.createElement('div')
  heading.className = 'sg-heading'
  const caption = document.createElement('span')
  caption.textContent = title
  heading.append(caption, panelClose(dismiss))
  return heading
}
