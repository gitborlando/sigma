import { readFileSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { Worker, isMainThread, workerData } from 'node:worker_threads'

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const editor = [
  'core',
  'documents',
  'layers',
  'stage',
  'controls',
  'color',
  'export',
  'geom',
  'tools',
  'paint',
  'status',
  'nav',
  'team',
  'agent',
  'home',
  'scene',
]
const shared = new Set([
  'panels',
  'core',
  'documents',
  'layers',
  'stage',
  'export',
  'kit-host',
])
const compile = (name: string) => {
  const source =
    (name === 'paint' ? read('paint-engine.ts') + '\n' : '') + read(`${name}.ts`)
  const js = stripTypeScriptTypes(source).replace(/[ \t]+$/gm, '')
  return shared.has(name) ? js : `;(()=>{\n${js}\n})();`
}

const render = (kit: boolean) => {
  const fonts = read('fonts.css')
  const logo = read('../press.svg').trim()
  const styles = kit
    ? ['controls', 'color', 'system', 'kit', 'locale']
    : [
        'base',
        ...editor.filter((name) => !['documents', 'layers'].includes(name)),
        'system',
        'workspace',
        'locale',
      ]
  const css = styles.map((name) => read(`${name}.css`)).join('\n')
  const title = kit ? 'Sigma · UI Kit' : 'Sigma ∞ · Editor'
  const body = read(kit ? 'kit.html' : 'editor.html').replace('<!-- logo -->', logo)
  const scripts = kit ? ['kit-host', 'controls', 'color', 'kit'] : editor
  const code = ['english', 'panels', ...scripts, 'locale', 'scrollbars']
    .map(compile)
    .join('\n')
    .replaceAll(/<\/script/gi, '<\\/script')
  const notices = read('notices.txt')
  const ready = kit ? '' : 'S.refresh()\ndocument.body.dataset.ready = "true"'
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${fonts}${css}</style></head><body>${body}<script>\n(()=>{\n${code}\n${ready}\n})()</script></body></html>${notices}`
  if (kit) {
    writeFileSync(new URL('../ui-kit.html', import.meta.url), page)
    return
  }

  const motion = read('logo-motion.css')
  const loader = `<span role="status" aria-label="正在加载" class="sigma-loader">${`<span>${logo}</span>`.repeat(5)}</span>`
  writeFileSync(
    new URL('../loading.html', import.meta.url),
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sigma · Shift Light</title><style>body{margin:0;display:grid;place-items:center;height:100dvh;background:white}${motion}</style>${loader}`,
  )
  const shell = read('skeleton.html')
    .replace(
      '<!-- logo -->',
      logo.replace('width="96" height="96"', 'width="26" height="26"'),
    )
    .replace('<!-- loader -->', loader)
    .replace(
      '<!-- styles -->',
      () =>
        `<style>${fonts}${read('system.css')}${read('workspace.css')}${motion}${read('skeleton.css')}</style>`,
    )
    .replace(
      '<!-- scripts -->',
      () =>
        `<script>const editorPage = ${JSON.stringify(page).replaceAll('<', '\\u003c')};\n${compile('skeleton')}</script>`,
    )
  writeFileSync(new URL('../index.html', import.meta.url), shell + notices)
}

if (isMainThread) {
  for (const kit of [false, true])
    new Worker(new URL(import.meta.url), { workerData: kit })
} else render(workerData)
