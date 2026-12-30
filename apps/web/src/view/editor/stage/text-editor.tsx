import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { classes } from 'src/view/styles/classes'
import type { KeyboardEvent } from 'react'
import { Matrix } from 'src/editor/geometry'
import { useEditorServices } from 'src/view/hooks/use-services'

export const StageTextEditorComp = observer(() => {
  const { stageTextEditor, stageViewport, docHelper, yDoc, nodeAction } =
    useEditorServices()
  const { editingNodeId, draftContent, cancel, updateDraft } = stageTextEditor
  const node = editingNodeId && yDoc.observedGraph(editingNodeId)
  if (!node || node.type !== 'node' || node.variant !== 'text') return null

  // Observe ancestor patches as well as the edited text's own geometry.
  let ancestorId = node.belong.parentId
  while (ancestorId) {
    const ancestor = yDoc.observedGraph(ancestorId)
    if (ancestor?.type !== 'node') break
    ancestorId = ancestor.belong.parentId
  }

  const matrix = Matrix.of(stageViewport.sceneMatrix).append(
    docHelper.getWorldRenderMatrix(node),
  )
  const {
    fontSize,
    lineHeight,
    fontFamily,
    fontWeight,
    fontStyle,
    letterSpacing,
    align,
  } = node.style
  const fill = node.fills.find((fill) => fill.visible && fill.type === 'color')
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Escape') cancel()
    else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey))
      nodeAction.commitTextEdit()
    else return

    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <textarea
      key={editingNodeId}
      autoFocus
      data-stage-overlay=''
      aria-label={t('edit text')}
      className={editorCls()}
      style={{
        transform: `matrix(${matrix.tuple().join(',')})`,
        width: node.width,
        minHeight: Math.max(node.height, lineHeight),
        fontSize,
        lineHeight: `${lineHeight}px`,
        fontFamily: fontFamily.toString(),
        fontWeight,
        fontStyle,
        letterSpacing,
        textAlign: align,
        color: fill?.type === 'color' ? fill.color : undefined,
        opacity: node.opacity * (fill?.alpha ?? 1),
      }}
      value={draftContent}
      onChange={(event) => updateDraft(event.currentTarget.value)}
      onKeyDown={onKeyDown}
      onBlur={nodeAction.commitTextEdit}
    />
  )
})

const editorCls = classes(css`
  @layer local-components {
    position: absolute;
    inset: 0 auto auto 0;
    transform-origin: 0 0;
    pointer-events: auto;
    field-sizing: content;
    resize: none;
    overflow-wrap: anywhere;
    border: none;
    padding: 0;
    margin: 0;
    outline: var(--border-width) dashed var(--color);
    color: var(--text-primary);
    background: transparent;
  }
`)
