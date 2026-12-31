declare const editorPage: string

const skeleton = document.querySelector<HTMLElement>('.surface')!
const frame = document.querySelector('iframe')!

const rows = [
  [0, 94],
  [1, 66],
  [2, 58],
  [2, 87],
  [2, 71],
  [3, 45],
  [3, 76],
  [2, 55],
  [2, 63],
  [1, 86],
  [1, 58],
]
skeleton.querySelector('.tree')!.innerHTML = rows
  .map(
    ([level, width]) =>
      `<div class="line" style="--level:${level}"><b></b><i style="width:${width}px"></i></div>`,
  )
  .join('')

const openEditor = () => {
  frame.onload = () => {
    frame.onload = null
    skeleton.remove()
    if (!frame.contentDocument?.body.dataset.ready) {
      document.querySelector('output')!.hidden = false
      return
    }

    frame.inert = false
    frame.focus()
  }
  // srcdoc has no query string; forward just the two editor preview options.
  const query = new URLSearchParams(location.search)
  const options = new URLSearchParams()
  if (query.get('lang') === 'zh') options.set('lang', 'zh')
  if (query.get('scene') === 'orbit') options.set('scene', 'orbit')
  frame.srcdoc = editorPage.replaceAll(
    'new URLSearchParams(location.search)',
    `new URLSearchParams('${options}')`,
  )
}

// Commit the skeleton's first frame before starting the editor on the same thread.
requestAnimationFrame(() => requestAnimationFrame(openEditor))
