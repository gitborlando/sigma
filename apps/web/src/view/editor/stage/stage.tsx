import { css } from '@emotion/css'
import { XY } from '@gitborlando/geo'
import { observer } from 'mobx-react-lite'
import { type FC, useEffect, useState } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { AiPreviewComp } from 'src/view/editor/ai/preview'
import { iife } from '@gitborlando/utils'
import { isImageFile } from 'src/editor/action/image-import'
import { StageCursorsComp } from 'src/view/editor/stage/cursor'
import { FPSComp } from 'src/view/editor/stage/fps'
import { StageFrameLabelComp } from 'src/view/editor/stage/frame-label'
import { StagePenOverlay } from 'src/view/editor/stage/pen-overlay'
import { StageTransformComp } from 'src/view/editor/stage/transform'
import { StageTextEditorComp } from 'src/view/editor/stage/text-editor'
import { useContextMenu } from 'src/view/features/context-menu'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes, withCssVars } from 'src/view/styles/classes'

export const StageComp: FC<{}> = observer(({}) => {
  const { session } = useEditorServices()

  useEffect(() => {
    session.onCanvasInited()
  }, [session])

  return (
    <G>
      <SurfaceComp />
      <AiPreviewComp />
      <FPSComp />
      <CooperateObservingBorderComp />
    </G>
  )
})

const SurfaceComp: FC<{}> = observer(({}) => {
  const { imageImport, renderSurface, select, yDoc } = useEditorServices()
  const [draggingImage, setDraggingImage] = useState(false)
  const page = yDoc.observedGraph(select.selectPageId)
  const background = page?.type === 'page' ? page.background : undefined
  const handleContextMenu = useSurfaceContextMenu()

  return (
    <G
      className={surfaceCls()}
      style={{ backgroundColor: background }}
      data-image-drop={draggingImage || undefined}
      ref={renderSurface.setContainer}
      onContextMenu={handleContextMenu}
      onDragOver={(event) => {
        const entries = Array.from(event.dataTransfer.items)
        if (
          !entries.some(
            (entry) => entry.kind === 'file' && (!entry.type || isImageFile(entry)),
          )
        )
          return

        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDraggingImage(true)
      }}
      onDragLeave={(event) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        )
          return
        setDraggingImage(false)
      }}
      onDrop={(event) => {
        setDraggingImage(false)
        const files = Array.from(event.dataTransfer.files)
        if (!files.some(isImageFile)) return

        event.preventDefault()
        void imageImport.importFiles(files, XY.client(event))
      }}>
      <canvas ref={renderSurface.setCanvas} />
      <canvas className={topCanvasCls()} ref={renderSurface.setTopCanvas} />
      <div className={overlayCls()}>
        <StageFrameLabelComp />
        <StageTransformComp />
        <StageCursorsComp />
        <StageTextEditorComp />
        <StagePenOverlay />
      </div>
    </G>
  )
})

const useSurfaceContextMenu = () => {
  const { docHelper, command, stageEvent, stageTransformer, stageViewport } =
    useEditorServices()

  const contextMenu = useContextMenu()

  return (e: React.MouseEvent) => {
    const menus = iife(() => {
      const { hoverId } = stageEvent
      const { copyPasteGroup, undoRedoGroup, nodeGroup, nodeReHierarchyGroup } =
        command
      const baseMenus = [copyPasteGroup, undoRedoGroup]

      if (
        (!hoverId || docHelper.isRootFrame(hoverId)) &&
        !stageTransformer.isPointIn(stageViewport.toSceneXY(XY.client(e)))
      ) {
        return baseMenus
      }
      return [...baseMenus, nodeGroup, nodeReHierarchyGroup]
    })

    contextMenu.menus = [...menus]
    contextMenu.open(e)
  }
}

const CooperateObservingBorderComp = observer<{}>(({}) => {
  const { yAware } = useEditorServices()
  const { observingClientId } = yAware
  if (observingClientId === undefined || !yAware.observingClient) return null

  return (
    <G
      className={observingBorderCls()}
      style={withCssVars(undefined, {
        '--color': yAware.getClientColor(observingClientId),
      })}></G>
  )
})

const surfaceCls = classes(css`
  @layer local-components {
    background-color: var(--bg-subtle);
    &[data-image-drop]::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      border: calc(2 * var(--border-width)) dashed var(--color);
    }
  }
`)

const topCanvasCls = classes(css`
  @layer local-components {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
`)

const overlayCls = classes(css`
  @layer local-components {
    pointer-events: none;
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
`)

const observingBorderCls = classes(css`
  @layer local-components {
    position: absolute;
    inset: 0;
    pointer-events: none;
    border: calc(2 * var(--border-width)) solid var(--color);
  }
`)
