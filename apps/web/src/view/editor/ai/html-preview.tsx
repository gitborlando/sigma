import { css } from '@emotion/css'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  createSandboxDocumentHtml,
  sandboxHeight,
  sandboxWidth,
  updateSandboxDocument,
} from 'src/editor/ai/html-sandbox'
import { classes } from 'src/view/styles/classes'

const sandboxDocument = createSandboxDocumentHtml()

export const AiHtmlPreview = ({
  html,
  bound,
}: {
  html: string
  bound: { left: number; top: number; width: number; height: number }
}) => {
  const iframe = useRef<HTMLIFrameElement>(null)
  const [board, setBoard] = useState({ x: 0, y: 0, width: 0, height: 0 })
  const refresh = () => {
    const doc = iframe.current?.contentDocument
    if (!doc) return
    const root = updateSandboxDocument(doc, html)
    const bounds = root?.firstElementChild?.getBoundingClientRect()
    if (bounds?.width && bounds.height) {
      const { x, y, width, height } = bounds
      setBoard({ x, y, width, height })
    }
  }
  useLayoutEffect(refresh, [html])

  const { width, height } = bound
  const scale = board.width
    ? Math.min(width / (board.width * 1.12), height / (board.height * 1.12))
    : 0
  const left = (width - board.width * scale) / 2 - board.x * scale
  const top = (height - board.height * scale) / 2 - board.y * scale
  return (
    <div
      className={cls()}
      style={{ left: bound.left, top: bound.top, width, height }}>
      <iframe
        ref={iframe}
        title='AI HTML preview'
        tabIndex={-1}
        aria-hidden='true'
        sandbox='allow-same-origin'
        srcDoc={sandboxDocument}
        onLoad={refresh}
        style={{
          width: sandboxWidth,
          height: sandboxHeight,
          left,
          top,
          transform: `scale(${scale})`,
        }}
      />
    </div>
  )
}

const cls = classes(css`
  @layer local-components {
    position: fixed;
    pointer-events: none;
    overflow: hidden;
    background: var(--bg-subtle);
    > iframe {
      position: absolute;
      border: 0;
      transform-origin: top left;
    }
  }
`)
