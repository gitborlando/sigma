import { css } from '@emotion/css'
import { type IXY } from '@gitborlando/geo'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { classes } from 'src/view/styles/classes'
import type { StagePen } from 'src/editor/stage/interact/pen'
import { penAnchorHandles } from 'src/editor/stage/interact/pen-points'
import { mapVectorPoint, vectorPathToSvgD } from 'src/editor/geometry/path'
import { useEditorServices } from 'src/view/hooks/use-services'

export const StagePenOverlay = observer(() => {
  const { stagePen, stageInteract, stageViewport } = useEditorServices()
  const editing = !!stagePen.editingNodeId
  if (!stagePen.isActive || stageInteract.interaction === 'move') return null

  const toCanvas = stageViewport.sceneMatrix.applyXY
  const points = stagePen.draftPoints.map((anchor) =>
    mapVectorPoint(anchor, toCanvas),
  )
  const preview = stagePen.rubberBand.map((anchor) =>
    mapVectorPoint(anchor, toCanvas),
  )
  return (
    <svg
      className={overlayCls()}
      aria-hidden='true'
      data-pen-overlay={editing ? 'edit' : 'draw'}>
      <path d={vectorPathToSvgD(points)} />
      {!editing && <path d={vectorPathToSvgD(preview)} data-pen-preview />}
      {points.map((anchor, index) => {
        const handles = penAnchorHandles(points, index)
        if (!handles) return null

        const selected = index === stagePen.selectedPointIndex
        return (
          <g key={anchor.id}>
            {(!editing || selected) && (
              <>
                <PenHandle
                  anchor={anchor}
                  handle={handles.incoming}
                  stagePen={stagePen}
                  index={index}
                  side='in'
                />
                <PenHandle
                  anchor={anchor}
                  handle={handles.outgoing}
                  stagePen={stagePen}
                  index={index}
                  side='out'
                />
              </>
            )}
            {index === 0 && stagePen.snapToFirst && (
              <circle cx={anchor.x} cy={anchor.y} data-pen-snap />
            )}
            <circle
              cx={anchor.x}
              cy={anchor.y}
              data-pen-anchor={index}
              data-selected={selected || undefined}
              data-stage-overlay={editing || undefined}
              onMouseDown={
                editing
                  ? (event) => stagePen.dragEditPoint(event.nativeEvent, index)
                  : undefined
              }
            />
          </g>
        )
      })}
    </svg>
  )
})

const PenHandle: FC<{
  anchor: IXY
  handle?: IXY
  stagePen: StagePen
  index: number
  side: 'in' | 'out'
}> = ({ anchor, handle, stagePen, index, side }) => {
  if (!handle) return null

  const editing = !!stagePen.editingNodeId
  return (
    <>
      <line x1={anchor.x} y1={anchor.y} x2={handle.x} y2={handle.y} />
      <circle
        cx={handle.x}
        cy={handle.y}
        data-pen-handle={side}
        data-stage-overlay={editing || undefined}
        onMouseDown={
          editing
            ? (event) => stagePen.dragEditPoint(event.nativeEvent, index, side)
            : undefined
        }
      />
    </>
  )
}

const overlayCls = classes(css`
  @layer local-components {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    fill: none;
    stroke: var(--color);
    stroke-width: var(--border-width);

    [data-pen-anchor],
    [data-pen-handle] {
      r: var(--space-sm);
      fill: var(--bg-surface);
    }
    [data-pen-handle] {
      r: var(--space-xs);
    }
    [data-selected] {
      fill: var(--color);
    }
    [data-pen-snap] {
      r: var(--space-md);
    }
    [data-pen-preview] {
      stroke-dasharray: var(--space-xs);
    }
    [data-stage-overlay] {
      pointer-events: all;
      cursor: move;
    }
  }
`)
