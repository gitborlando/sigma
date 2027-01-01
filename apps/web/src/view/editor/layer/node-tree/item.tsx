import { css } from '@emotion/css'
import { stopPropagation } from '@gitborlando/utils/browser'
import { DocGuards } from '@sigma/doc-core'
import {
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  Folder,
  Frame,
  Minus,
  Square,
  Type,
} from 'lucide-react'
import { observer } from 'mobx-react-lite'
import type { LayerNodeTreeInfo } from 'src/editor/projection/layer-tree'
import { t } from 'src/shared/i18n'
import { EditableText } from 'src/view/component/control/editable-text'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { LayerNodeTreePathIcon } from 'src/view/editor/layer/node-tree/path-icon'
import { useContextMenu } from 'src/view/features/context-menu'
import { useSelection } from 'src/view/hooks/use-selection'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes, withCssVars } from 'src/view/styles/classes'

type RowProps = { nodeInfo: LayerNodeTreeInfo }

export const LayerNodeTreeItemComp = observer(({ nodeInfo }: RowProps) => {
  const { yDoc, command, stageEvent, selectAction, nodeAction, viewportAction } =
    useEditorServices()
  const { id, indent, ancestorIds } = nodeInfo
  const contextMenu = useContextMenu()
  const selection = useSelection()
  const node = yDoc.doc.graphs[id]
  if (node?.type !== 'node') return null

  const name = yDoc.observedGraphField(id, 'name')
  const visible = yDoc.observedGraphField(id, 'visible')
  const editing = !yDoc.readOnly && nodeAction.renamingNodeId === id
  const handleOpenMenu = (event: React.MouseEvent) => {
    contextMenu.context = { id }
    contextMenu.menus = [command.nodeGroup, command.copyPasteGroup]
    contextMenu.open(event)
  }

  return (
    <div
      className={cls()}
      style={withCssVars(undefined, { '--indent': indent })}
      data-branch={DocGuards.isParent(node)}
      data-hidden={!visible}
      data-hover={stageEvent.hoverId === id}
      data-selected={selection[id]}
      data-sub-selected={ancestorIds.some((ancestor) => selection[ancestor])}
      onMouseDown={() => selectAction.onPanelSelect(id)}
      onDoubleClick={() => viewportAction.focusNode(id)}
      onContextMenu={handleOpenMenu}
      onMouseEnter={() => (stageEvent.hoverId = id)}
      onMouseLeave={() => (stageEvent.hoverId = undefined)}>
      <BranchControls nodeInfo={nodeInfo} />
      <LayerNodeIcon node={node} />
      <EditableText
        className={cls('name')}
        editing={editing}
        value={name || t('untitled')}
        onCommit={(name) => nodeAction.renameNode(id, name)}
        onCancel={() => (nodeAction.renamingNodeId = '')}
        onMouseDown={editing ? stopPropagation() : undefined}
        onDoubleClick={
          yDoc.readOnly
            ? undefined
            : stopPropagation(() => (nodeAction.renamingNodeId = id))
        }
      />
      {!editing && (
        <Btn
          className={cls('visibility')}
          disabled={yDoc.readOnly}
          aria-label={visible ? t('hide layer') : t('show layer')}
          icon={<Lucide icon={visible ? Eye : EyeOff} />}
          onMouseDown={stopPropagation()}
          onDoubleClick={stopPropagation()}
          onClick={() => nodeAction.toggleNodeVisible(id)}
        />
      )}
    </div>
  )
})

const BranchControls = observer(({ nodeInfo }: RowProps) => {
  const { layerNodeTree } = useEditorServices()
  const { id, guides, indent, isLast, hasChildren } = nodeInfo
  const filtering = !!layerNodeTree.searchQuery.trim()
  const expanded = hasChildren && (filtering || !!layerNodeTree.getNodeExpanded(id))

  return (
    <>
      {guides.map(
        (continues, level) =>
          continues &&
          level > 0 && (
            <span
              key={level}
              className={cls('guide')}
              style={withCssVars(undefined, { '--level': level })}
            />
          ),
      )}
      {indent > 0 && <span className={cls('elbow')} data-last={isLast} />}
      {expanded && <span className={cls('stem')} />}
      {hasChildren ? (
        <Btn
          className={cls('fold')}
          aria-label={expanded ? t('collapse layer') : t('expand layer')}
          aria-expanded={expanded}
          disabled={filtering}
          icon={<Lucide size={13} icon={ChevronRight} />}
          onMouseDown={stopPropagation()}
          onDoubleClick={stopPropagation()}
          onClick={() => layerNodeTree.toggleNodeExpanded(id, !expanded)}
        />
      ) : (
        <span />
      )}
    </>
  )
})

const icons = {
  frame: Frame,
  group: Folder,
  rect: Square,
  ellipse: Circle,
  line: Minus,
  text: Type,
}

const LayerNodeIcon = observer(({ node }: { node: S.Node }) => {
  const { yDoc } = useEditorServices()
  if (node.variant !== 'path') return <Lucide icon={icons[node.variant]} />

  const points = yDoc.observedGraphField<S.Path, 'points'>(node.id, 'points')
  return points && <LayerNodeTreePathIcon node={{ ...node, points }} />
})

const cls = classes(css`
  @layer local-components {
    --step: 17px;
    --start: calc(5px + var(--indent) * var(--step));
    --fold-width: 13px;
    --axis: calc(var(--start) + (var(--fold-width) - var(--border-width)) / 2);
    position: relative;
    display: grid;
    grid-template-columns:
      calc(var(--fold-width) - var(--space-xs)) var(--icon-size-sm)
      minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-md);
    height: var(--row-height);
    padding-inline: var(--start) 7px;
    border-radius: var(--radius-md);
    color: var(--text-body);
    font-size: var(--font-size-control);
    font-weight: 460;
    &[data-branch='true'] {
      color: var(--text-primary);
      font-weight: 550;
    }
    &:hover,
    &[data-hover='true'],
    &[data-sub-selected='true'] {
      background: var(--bg-subtle);
    }
    &[data-selected='true'] {
      background: var(--accent-soft);
      color: var(--accent-strong);
      font-weight: 590;
    }
    &[data-hidden='true'] {
      opacity: 0.55;
    }
    &:not(:hover, :focus-within, [data-hidden='true']) &-visibility {
      opacity: 0;
    }
    &-name {
      justify-self: start;
      max-width: 100%;
    }
    &-name:focus-within {
      justify-self: stretch;
      background: var(--bg-surface);
      box-shadow: var(--focus-ring);
      border-radius: var(--radius-sm);
    }
    &-name .div,
    &-name .input,
    &-name input {
      padding-inline: 0;
      font: inherit;
    }
    &-name .input[data-size] {
      height: calc(var(--row-height) - var(--space-md));
    }
    &-fold[data-icon-only] {
      justify-self: start;
      width: var(--fold-width);
      border: 0;
    }
    &-fold[aria-expanded='true'] svg {
      transform: rotate(90deg);
    }
    &-guide,
    &-elbow,
    &-stem {
      position: absolute;
      pointer-events: none;
      inset-block: 0;
      left: calc(var(--axis) - var(--step));
      border-left: var(--border-width) solid var(--border-subtle);
    }
    &-guide {
      left: calc(var(--axis) - (var(--indent) - var(--level) + 1) * var(--step));
    }
    &-stem {
      top: calc(50% + 9px);
      left: var(--axis);
    }
    &-elbow {
      border: none;
    }
    &-elbow::before {
      content: '';
      position: absolute;
      inset-block: 0;
      border-left: var(--border-width) solid var(--border-subtle);
    }
    &-elbow::after {
      content: '';
      position: absolute;
      left: 0;
      top: calc(var(--row-height) / 2 - var(--tree-branch-radius));
      width: calc(var(--step) + var(--border-width));
      height: var(--tree-branch-radius);
      border: solid var(--border-subtle);
      border-width: 0 0 var(--border-width) var(--border-width);
      border-bottom-left-radius: var(--tree-branch-radius);
    }
    &[data-branch='true'] &-elbow::after {
      width: var(--space-md);
    }
    &-elbow[data-last='true'] {
      bottom: calc(50% + var(--tree-branch-radius));
    }
  }
`)
