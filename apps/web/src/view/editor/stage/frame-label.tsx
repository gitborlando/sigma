import { css } from '@emotion/css'
import { AABB } from '@gitborlando/geo'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { classes } from 'src/view/styles/classes'
import { stopPropagation } from '@gitborlando/utils/browser'
import { Matrix, MRect } from 'src/editor/geometry'
import { Text } from 'src/view/component/primitive/text'
import { getUprightLabelMatrix } from 'src/view/editor/stage/label-matrix'
import { useSelection } from 'src/view/hooks/use-selection'
import { useEditorServices } from 'src/view/hooks/use-services'

export const StageFrameLabelComp = observer(() => {
  const { docIndex, select, yDoc } = useEditorServices()
  const pageId = select.selectPageId
  if (!pageId) return null

  const frameIds = docIndex.observedChildIds(pageId).filter((id) => {
    const graph = yDoc.doc.graphs[id]
    return graph?.type === 'node' && graph.variant === 'frame'
  })

  return (
    <>
      {frameIds.map((id) => (
        <FrameLabel key={id} id={id} />
      ))}
    </>
  )
})

const FrameLabel = observer(({ id }: { id: ID }) => {
  const {
    yDoc,
    docHelper,
    stageViewport,
    stageEvent,
    selectAction,
    stageInteract,
    stageTransformer,
  } = useEditorServices()
  const selected = useSelection()[id]
  const frame = yDoc.observedGraph(id)
  if (frame?.type !== 'node' || frame.variant !== 'frame') return null

  const { sceneAABB, sceneMatrix, zoom } = stageViewport
  const { width, height } = frame
  const worldMatrix = docHelper.getRootMatrix(frame)
  if (!AABB.collide(MRect.fromRect(frame, worldMatrix).aabb, sceneAABB)) return null

  const screenMatrix = Matrix.of(sceneMatrix).append(worldMatrix)
  const transform = getUprightLabelMatrix(screenMatrix, zoom, height, [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ])
  if (!transform) return null

  const { isMoving, isResizing, isRotating } = stageTransformer
  const interactive =
    stageEvent.canInteract &&
    stageInteract.interaction === 'select' &&
    !isMoving &&
    !isResizing &&
    !isRotating
  const onMouseDown = stopPropagation(() => {
    if (!stageEvent.canInteract) return
    selectAction.onPanelSelect(frame.id)
  })

  return (
    <Text
      className={labelCls()}
      style={{ transform: `${transform} translateY(-100%)` }}
      data-stage-overlay=''
      data-active={selected || stageEvent.hintId === frame.id || undefined}
      data-interactive={interactive || undefined}
      onMouseDown={onMouseDown}
      onMouseMove={stopPropagation()}
      onMouseEnter={() => {
        stageEvent.hoverId = undefined
        stageEvent.hintId = frame.id
      }}
      onMouseLeave={() => {
        if (!stageTransformer.isMoving && stageEvent.hintId === frame.id)
          stageEvent.hintId = undefined
      }}>
      {frame.name || t('untitled')}
    </Text>
  )
})

const labelCls = classes(css`
  @layer local-components {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: top left;
    white-space: nowrap;
    font: 500 var(--font-size-lg) / calc(var(--font-size-lg) + var(--space-xs))
      var(--font-sans);
    &[data-tone] {
      color: var(--text-muted);
    }
    &[data-interactive] {
      pointer-events: auto;
    }
    &[data-tone][data-active] {
      color: var(--accent);
    }
  }
`)
