import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { classes } from 'src/view/styles/classes'
import { type IXY, XY, twoDecimal } from '@gitborlando/geo'
import { isLeftMouse, stopPropagation } from '@gitborlando/utils/browser'
import hotkeys from 'hotkeys-js'
import { comparer, computed } from 'mobx'
import { type MouseEvent, useLayoutEffect, useMemo } from 'react'
import { Matrix, type MRect } from 'src/editor/geometry'
import type { TRBL } from 'src/editor/utils'
import { Text } from 'src/view/component/primitive/text'
import { getUprightLabelMatrix } from 'src/view/editor/stage/label-matrix'
import { useEditorServices } from 'src/view/hooks/use-services'

const sides: TRBL[] = ['top', 'right', 'bottom', 'left']
const corners: TRBL[][] = [
  ['top', 'left'],
  ['top', 'right'],
  ['bottom', 'right'],
  ['bottom', 'left'],
]
const cornerSigns = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]

const useSelectionAncestors = () => {
  const { docIndex, select, yDoc } = useEditorServices()
  const ancestors = useMemo(() => {
    const collectAncestors = () => {
      const parents = new Map<ID, S.Graph>()
      for (const node of select.observedSelectedNodes) {
        let parentId = docIndex.parentOf(node.id)
        while (parentId && !parents.has(parentId)) {
          if (yDoc.doc.graphs[parentId]?.type !== 'node') break
          parents.set(parentId, yDoc.observedGraph(parentId))
          parentId = docIndex.parentOf(parentId)
        }
      }
      return [...parents.values()]
    }
    return computed(collectAncestors, { equals: comparer.shallow })
  }, [docIndex, select, yDoc])
  return ancestors.get()
}

export const StageTransformComp = observer(() => {
  const {
    select,
    stageEvent,
    stageInteract,
    stagePen,
    stageTextEditor,
    stageTransformer,
    stageViewport,
    yDoc,
  } = useEditorServices()
  const selectNodes = select.observedSelectedNodes
  const ancestors = useSelectionAncestors()
  const { isSelectOneLine, isMoving, isResizing, isRotating, mrect } =
    stageTransformer
  const { sceneMatrix, zoom } = stageViewport

  useLayoutEffect(() => {
    stageTransformer.setup(selectNodes)
  }, [stageTransformer, selectNodes, ancestors])

  if (
    !selectNodes.length ||
    isMoving ||
    stageTextEditor.editingNodeId ||
    stagePen.editingNodeId
  )
    return null

  const screenMatrix = Matrix.of(sceneMatrix).append(mrect.matrix)
  const vertices = mrect.vertices.map((vertex) => sceneMatrix.applyXY(vertex))
  const handles = isSelectOneLine ? vertices.slice(0, 2) : vertices
  const interactive =
    !yDoc.readOnly &&
    stageEvent.canInteract &&
    stageInteract.interaction === 'select' &&
    !isResizing &&
    !isRotating

  return (
    <>
      <svg
        className={transformCls()}
        data-interactive={interactive || undefined}
        aria-hidden='true'>
        {sides.slice(0, isSelectOneLine ? 1 : 4).map((side, index) => (
          <TransformEdge
            key={side}
            side={side}
            from={vertices[index]}
            to={vertices[(index + 1) % 4]}
          />
        ))}
        {!yDoc.readOnly &&
          !isSelectOneLine &&
          handles.map((_, index) => (
            <RotateHandle
              key={index}
              index={index}
              screenMatrix={screenMatrix}
              mrect={mrect}
              zoom={zoom}
            />
          ))}
        {!yDoc.readOnly &&
          handles.map((vertex, index) => (
            <VertexHandle
              key={index}
              index={index}
              vertex={vertex}
              rotation={mrect.rotation}
            />
          ))}
      </svg>
      {!isSelectOneLine && (
        <SizeLabel screenMatrix={screenMatrix} zoom={zoom} mrect={mrect} />
      )}
    </>
  )
})

const TransformEdge = observer(
  ({ side, from, to }: { side: TRBL; from: IXY; to: IXY }) => {
    const { stageTransformer, stageCursor, stageEvent, stageViewport } =
      useEditorServices()
    const { isSelectOneLine, mrect } = stageTransformer
    const edge = { x1: from.x, y1: from.y, x2: to.x, y2: to.y }

    const onMouseDown = stopPropagation((event: MouseEvent<SVGLineElement>) => {
      const hostEvent = event.nativeEvent
      if (!stageEvent.canInteract || !isLeftMouse(hostEvent)) return

      if (isSelectOneLine) {
        stageTransformer.onMove({
          hostEvent,
          globalXY: stageViewport.toSceneXY(XY.client(event)),
        })
        return
      }
      stageCursor.lock().upReset()
      stageTransformer.onResize([side], { e: hostEvent, shiftKey: hotkeys.shift })
    })

    return (
      <>
        <line {...edge} className={visibleEdgeCls()} />
        <line
          {...edge}
          className={edgeHitCls()}
          data-stage-overlay=''
          onMouseDown={onMouseDown}
          onMouseMove={stopPropagation()}
          onMouseEnter={() => {
            stageEvent.hoverId = undefined
            if (isSelectOneLine) return
            const extraRotation = side === 'top' || side === 'bottom' ? 90 : 0
            stageCursor.setCursor('resize', mrect.rotation + extraRotation)
          }}
          onMouseLeave={() => stageCursor.setCursor('select')}
        />
      </>
    )
  },
)

const VertexHandle = observer(
  ({
    index,
    vertex,
    rotation,
  }: {
    index: number
    vertex: IXY
    rotation: number
  }) => {
    const { stageTransformer, stageEvent, stageCursor } = useEditorServices()

    const onMouseDown = stopPropagation((event: MouseEvent<SVGRectElement>) => {
      if (!stageEvent.canInteract || !isLeftMouse(event.nativeEvent)) return

      stageCursor.lock().upReset()
      stageTransformer.onResize(corners[index], {
        e: event.nativeEvent,
        shiftKey: hotkeys.shift,
      })
    })

    return (
      <g transform={`translate(${vertex.x} ${vertex.y}) rotate(${rotation})`}>
        <rect
          className={vertexCls()}
          data-stage-overlay=''
          onMouseDown={onMouseDown}
          onMouseMove={stopPropagation()}
          onMouseEnter={() => {
            stageEvent.hoverId = undefined
            if (stageTransformer.isSelectOneLine)
              return stageCursor.setCursor('move')
            stageCursor.setCursor('resize', rotation + (index % 2 === 0 ? 45 : -45))
          }}
          onMouseLeave={() => stageCursor.setCursor('select')}
        />
      </g>
    )
  },
)

const RotateHandle = observer(
  ({
    index,
    screenMatrix,
    mrect,
    zoom,
  }: {
    index: number
    screenMatrix: Matrix
    mrect: MRect
    zoom: number
  }) => {
    const { stageTransformer, stageEvent, stageCursor } = useEditorServices()
    const [xSign, ySign] = cornerSigns[index]
    const gap = 10 / zoom
    const center = screenMatrix.applyXY({
      x: (xSign > 0 ? mrect.width : 0) + xSign * gap,
      y: (ySign > 0 ? mrect.height : 0) + ySign * gap,
    })

    return (
      <circle
        cx={center.x}
        cy={center.y}
        className={rotateCls()}
        data-stage-overlay=''
        onMouseDown={stopPropagation((event: MouseEvent<SVGCircleElement>) => {
          if (!stageEvent.canInteract || !isLeftMouse(event.nativeEvent)) return
          stageCursor.setCursor('rotate').lock().upReset()
          stageTransformer.onRotate(event.nativeEvent)
        })}
        onMouseMove={stopPropagation()}
        onMouseEnter={() => {
          stageEvent.hoverId = undefined
          stageCursor.setCursor('rotate')
        }}
        onMouseLeave={() => stageCursor.setCursor('select')}
      />
    )
  },
)

const SizeLabel = ({
  screenMatrix,
  zoom,
  mrect,
}: {
  screenMatrix: Matrix
  zoom: number
  mrect: MRect
}) => {
  const { width, height } = mrect
  const gap = 4 / zoom
  const transform = getUprightLabelMatrix(screenMatrix, zoom, height, [
    { x: width / 2, y: height + gap },
    { x: -gap, y: height / 2 },
    { x: width / 2, y: -gap },
    { x: width + gap, y: height / 2 },
  ])
  if (!transform) return null

  return (
    <div className={sizeLabelCls()} style={{ transform }}>
      <Text>
        {twoDecimal(width)} × {twoDecimal(height)}
      </Text>
    </div>
  )
}

const transformCls = classes(css`
  @layer local-components {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    &[data-interactive] [data-stage-overlay] {
      pointer-events: auto;
    }
    &[data-interactive] line[data-stage-overlay] {
      pointer-events: stroke;
    }
  }
`)

const visibleEdgeCls = classes(css`
  @layer local-components {
    stroke: var(--accent);
    stroke-width: var(--border-width);
  }
`)

const edgeHitCls = classes(css`
  @layer local-components {
    stroke: transparent;
    stroke-width: var(--space-sm);
  }
`)

const vertexCls = classes(css`
  @layer local-components {
    x: calc(-1 * var(--space-xs));
    y: calc(-1 * var(--space-xs));
    width: var(--space-md);
    height: var(--space-md);
    rx: var(--radius-sm);
    fill: var(--bg-surface);
    stroke: var(--accent);
    stroke-width: var(--border-width);
  }
`)

const rotateCls = classes(css`
  @layer local-components {
    r: var(--space-sm);
    fill: transparent;
  }
`)

const sizeLabelCls = classes(css`
  @layer local-components {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: top left;
    white-space: nowrap;
    > span[data-tone] {
      display: inline-block;
      transform: translateX(-50%);
      font-size: var(--font-size-xs);
      padding: var(--border-width) var(--space-xs);
      border-radius: var(--radius-sm);
      background: var(--accent);
      color: var(--bg-surface);
    }
  }
`)
