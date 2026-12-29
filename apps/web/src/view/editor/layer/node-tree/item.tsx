import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { stopPropagation } from '@gitborlando/utils/browser'
import { ChevronRight } from 'lucide-react'
import { DocGuards } from 'src/editor/doc/guards'
import { LayerNodeTreeInfo } from 'src/editor/workbench/layer/node-tree'
import { EditableText } from 'src/view/component/control/editable-text'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { useContextMenu } from 'src/view/features/context-menu'
import { useSelection } from 'src/view/hooks/use-selection'
import { useEditorServices } from 'src/view/hooks/use-services'
import { LayerNodeTreePathIcon } from 'src/view/editor/layer/node-tree/path-icon'

export const LayerNodeTreeItemComp: FC<{ nodeInfo: LayerNodeTreeInfo }> = observer(
  ({ nodeInfo }) => {
    const {
      yDoc,
      docIndex,
      command,
      layerNodeTree,
      stageEvent,
      selectAction,
      nodeAction,
      viewportAction,
    } = useEditorServices()
    const { id, indent, ancestorIds } = nodeInfo
    const { toggleNodeExpanded, getNodeExpanded } = layerNodeTree
    const contextMenu = useContextMenu()
    const selection = useSelection()
    const node = yDoc.doc.graphs[id] as S.Node | undefined
    if (!node) return null

    const name = yDoc.observedGraphField(id, 'name')
    const isParent = DocGuards.isParent(node)
    const expanded = !!getNodeExpanded(id)

    const selected = selection[id]
    const subSelected = ancestorIds.some((ancestor) => selection[ancestor])

    const handleToggleExpand = stopPropagation(() => {
      toggleNodeExpanded(id, !expanded)
    })
    const focusNode = () => {
      selectAction.onPanelSelect(id)
      viewportAction.zoomToNode(id)
    }
    const handleOpenMenu = (e: React.MouseEvent) => {
      contextMenu.context = { id }
      contextMenu.menus = [command.nodeGroup, command.copyPasteGroup]
      contextMenu.open(e)
    }

    return (
      <G
        style={{ paddingLeft: 8 + indent * 16 }}
        gap={4}
        horizontal='auto auto 1fr auto'
        center
        data-hover={stageEvent.hoverId === id}
        data-selected={selected}
        data-sub-selected={subSelected}
        className={cls()}
        onMouseDown={() => selectAction.onPanelSelect(id)}
        onDoubleClick={focusNode}
        onContextMenu={handleOpenMenu}
        onMouseEnter={() => (stageEvent.hoverId = id)}
        onMouseLeave={() => (stageEvent.hoverId = undefined)}>
        {isParent && (
          <Lucide
            size={14}
            icon={ChevronRight}
            onClick={handleToggleExpand}
            onDoubleClick={stopPropagation()}
            onMouseDown={stopPropagation()}
            style={{
              visibility:
                isParent && docIndex.observedChildCount(node.id)
                  ? 'visible'
                  : 'hidden',
              transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s',
            }}
          />
        )}
        {!isParent && <G style={{ width: 12, height: 12 }} />}
        <LayerNodeIcon node={node} />
        <EditableText
          editing={nodeAction.renamingNodeId === id}
          value={name || '未命名'}
          onCommit={(name) => nodeAction.renameNode(id, name)}
          onCancel={() => (nodeAction.renamingNodeId = '')}
          onDoubleClick={() => (nodeAction.renamingNodeId = id)}
        />
      </G>
    )
  },
)

const LayerNodeIcon = observer(({ node }: { node: S.Node }) => {
  const { yDoc } = useEditorServices()
  if (node.variant === 'path') {
    const points = yDoc.observedGraphField<S.Path, 'points'>(node.id, 'points')
    if (!points) return null
    return <LayerNodeTreePathIcon node={{ ...node, points }} />
  }
  return (
    <Icon
      src={Assets.editor.node[node.variant as keyof typeof Assets.editor.node]}
    />
  )
})

const cls = classes(css`
  @layer local-components {
    width: 100%;
    height: var(--size-md);
    cursor: pointer;
    border: var(--border-width) solid transparent;
    font-size: var(--font-size-sm);
    &:hover,
    &[data-hover='true'] {
      border-color: var(--color);
    }
    &[data-selected='true'] {
      background-color: var(--color-bg);
    }
    &[data-sub-selected='true'] {
      background-color: var(--color-bg-half);
    }
  }
`)
