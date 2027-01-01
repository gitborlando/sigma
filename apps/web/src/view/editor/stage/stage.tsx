import { css } from '@emotion/css'
import { XY } from '@gitborlando/geo'
import { observer } from 'mobx-react-lite'
import { type FC, useEffect, useState } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { Btn } from 'src/view/component/primitive/btn'
import { GraphicAsset } from 'src/editor/io/graphic-asset'
import { t } from 'src/shared/i18n'
import { StageCursorsComp } from 'src/view/editor/stage/cursor'
import { FPSComp } from 'src/view/editor/stage/fps'
import { StageFrameLabelComp } from 'src/view/editor/stage/frame-label'
import { StagePenOverlay } from 'src/view/editor/stage/pen-overlay'
import { StageTransformComp } from 'src/view/editor/stage/transform'
import { StageTextEditorComp } from 'src/view/editor/stage/text-editor'
import { useContextMenu } from 'src/view/features/context-menu'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes, withCssVars } from 'src/view/styles/classes'

const readOnlyNotices = {
  corrupted: 'read only notice',
  permission: 'read only share notice',
  deleted: 'read only deleted notice',
  'auth-expired': 'read only auth expired notice',
} as const

export const StageComp: FC<{}> = observer(({}) => {
  const { session, yDoc } = useEditorServices()
  const reason =
    yDoc.integrityReport?.status === 'corrupted' ? 'corrupted' : yDoc.readOnlyReason

  useEffect(() => {
    session.onCanvasInited()
  }, [session])

  return (
    <G className={stageCls()}>
      <SurfaceComp />
      <FPSComp />
      <CooperateObservingBorderComp />
      {reason && (
        <div role='status' className={readOnlyNoticeCls()}>
          {t(readOnlyNotices[reason])}
          {reason === 'corrupted' && session.mode === 'cloud' && (
            <Btn size='sm' onClick={session.reloadCloudFromServer}>
              {t('reload from cloud')}
            </Btn>
          )}
        </div>
      )}
    </G>
  )
})

const SurfaceComp: FC<{}> = observer(({}) => {
  const { command, renderSurface, select, yDoc } = useEditorServices()
  const [draggingImage, setDraggingImage] = useState(false)
  const page = yDoc.observedGraph(select.selectPageId)
  const background = page?.type === 'page' ? page.background : undefined
  const handleContextMenu = useSurfaceContextMenu()

  return (
    <G
      className={surfaceCls()}
      style={{ backgroundColor: background }}
      data-image-drop={(!yDoc.readOnly && draggingImage) || undefined}
      ref={renderSurface.setContainer}
      onContextMenu={handleContextMenu}
      onDragOver={(event) => {
        if (yDoc.readOnly) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'none'
          return
        }

        const entries = Array.from(event.dataTransfer.items)
        if (
          !entries.some(
            (entry) =>
              entry.kind === 'file' &&
              (!entry.type || GraphicAsset.isImageFile(entry)),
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
        if (yDoc.readOnly) return event.preventDefault()

        const files = Array.from(event.dataTransfer.files)
        if (!files.some(GraphicAsset.isImageFile)) return

        event.preventDefault()
        void command.importFiles(files, XY.client(event))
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
  const { docHelper, command, select, stageEvent, stageTransformer, stageViewport } =
    useEditorServices()

  const contextMenu = useContextMenu()

  return (e: React.MouseEvent) => {
    const { hoverId } = stageEvent
    const hoveredNodeId =
      hoverId && !docHelper.isRootFrame(hoverId) ? hoverId : undefined
    const baseMenus = [command.copyPasteGroup, command.undoRedoGroup]

    if (
      hoveredNodeId ||
      stageTransformer.isPointIn(stageViewport.toSceneXY(XY.client(e)))
    ) {
      const targetId = hoveredNodeId ?? select.selectIds[0]
      contextMenu.context = targetId ? { id: targetId } : {}
      contextMenu.menus = [
        ...baseMenus,
        command.nodeGroup,
        command.nodeReHierarchyGroup,
      ]
    } else {
      contextMenu.context = {}
      contextMenu.menus = baseMenus
    }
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
        '--selection': yAware.getClientColor(observingClientId),
      })}></G>
  )
})

const stageCls = classes(css`
  @layer local-components {
    && {
      position: absolute;
      inset: 0;
    }
  }
`)

const readOnlyNoticeCls = classes(css`
  @layer local-components {
    position: absolute;
    top: calc(var(--island-gap) + var(--toolbar-height) + var(--space-md));
    z-index: var(--z-banner);
    left: 50%;
    transform: translateX(-50%);
    width: max-content;
    max-width: calc(100% - 2 * var(--shell-side));
    padding: var(--space-md) var(--space-xl);
    border: var(--border-width) solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: var(--bg-surface);
    box-shadow: var(--shadow-popup);
    color: var(--text-primary);
    font-size: var(--font-size-md);
    text-align: center;
    pointer-events: none;
    & button {
      pointer-events: auto;
      margin-left: var(--space-md);
    }
  }
`)

const surfaceCls = classes(css`
  @layer local-components {
    background-color: var(--bg-canvas);
    &[data-image-drop]::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      border: calc(2 * var(--border-width)) dashed var(--selection);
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
    border: calc(2 * var(--border-width)) solid var(--selection);
  }
`)
