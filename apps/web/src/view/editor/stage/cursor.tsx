import { css } from '@emotion/css'
import { type IXY, XY } from '@gitborlando/geo'
import { observer } from 'mobx-react-lite'
import { useLayoutEffect, useRef } from 'react'
import { classes } from 'src/view/styles/classes'
import { MousePointer2 } from 'lucide-react'
import type { Matrix } from 'src/editor/geometry'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { useEditorServices } from 'src/view/hooks/use-services'

export const StageCursorsComp = observer(() => {
  const { yAware, select } = useEditorServices()

  return (
    <>
      {Object.entries(yAware.others).map(([clientId, other]) => {
        if (!other.cursor || other.selectPageId !== select.selectPageId) return null

        return (
          <RemoteCursor
            key={clientId}
            clientId={clientId}
            x={other.cursor.x}
            y={other.cursor.y}
          />
        )
      })}
    </>
  )
})

const useSmoothedCursor = ({ x, y }: IXY, matrix: Matrix) => {
  const marker = useRef<HTMLDivElement>(null)
  const current = useRef({ x, y })

  useLayoutEffect(() => {
    const element = marker.current
    if (!element) return

    const goal = { x, y }
    let frame = 0
    let previous = performance.now()
    const render = (now: number) => {
      const point = current.current
      const arrived = XY.distance(point, goal) < 0.25
      const dt = (now - previous) / 1000
      const alpha = arrived ? 1 : 1 - Math.exp(-18 * dt)
      point.x += (x - point.x) * alpha
      point.y += (y - point.y) * alpha
      previous = now

      const canvas = matrix.applyXY(point)
      element.style.transform = `translate3d(${canvas.x}px, ${canvas.y}px, 0)`
      if (!arrived) frame = requestAnimationFrame(render)
    }
    render(previous)
    return () => cancelAnimationFrame(frame)
  }, [x, y, matrix])

  return marker
}

const RemoteCursor = observer(({ clientId, x, y }: IXY & { clientId: string }) => {
  const { yAware, stageViewport } = useEditorServices()
  const marker = useSmoothedCursor({ x, y }, stageViewport.sceneMatrix)

  return (
    <div
      ref={marker}
      className={cursorCls()}
      style={{ color: yAware.getClientColor(clientId) }}>
      <Lucide icon={MousePointer2} aria-hidden='true' />
      <span className={pillCls()}>
        <Text>{yAware.getClientName(clientId)}</Text>
      </span>
    </div>
  )
})

const cursorCls = classes(css`
  @layer local-components {
    position: absolute;
    inset: 0 auto auto 0;
    pointer-events: none;
    will-change: transform;
    white-space: nowrap;
    > svg {
      fill: currentColor;
      stroke: var(--bg-surface);
    }
  }
`)

const pillCls = classes(css`
  @layer local-components {
    display: inline-block;
    margin-top: var(--space-md);
    vertical-align: top;
    background: currentColor;
    padding: var(--border-width) var(--space-sm);
    border-radius: var(--radius-md);
    > span[data-tone] {
      color: var(--bg-surface);
    }
  }
`)
