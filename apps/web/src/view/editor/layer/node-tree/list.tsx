import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { useLayoutEffect, useRef } from 'react'
import { t } from 'src/shared/i18n'
import { useCompactRowHeight } from 'src/view/hooks/use-compact-density'
import { classes, withCssVars } from 'src/view/styles/classes'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { LayerNodeTreeItemComp } from 'src/view/editor/layer/node-tree/item'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LayerNodeTreeListComp = observer(() => {
  const { layerNodeTree, nodeAction } = useEditorServices()
  const { nodeInfoList } = layerNodeTree
  const { renamingNodeId } = nodeAction
  const rowHeight = useCompactRowHeight()
  const scrollRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: nodeInfoList.length,
    overscan: 8,
    estimateSize: () => rowHeight,
    getScrollElement: () => scrollRef.current,
  })

  useLayoutEffect(() => virtualizer.measure(), [virtualizer, rowHeight])
  useLayoutEffect(() => {
    if (!renamingNodeId) return
    const index = nodeInfoList.findIndex(({ id }) => id === renamingNodeId)
    if (index >= 0) virtualizer.scrollToIndex(index, { align: 'auto' })
  }, [virtualizer, nodeInfoList, renamingNodeId])

  return (
    <ScrollArea viewportRef={scrollRef} className={cls()}>
      {!nodeInfoList.length && layerNodeTree.searchQuery.trim() && (
        <div className={cls('empty')}>{t('no matching layers')}</div>
      )}
      <div
        className={cls('rows')}
        style={withCssVars(
          { height: nodeInfoList.length * rowHeight },
          { '--row-height': `${rowHeight}px` },
        )}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const nodeInfo = nodeInfoList[virtualItem.index]
          return (
            <div
              className={cls('item')}
              key={nodeInfo.id}
              data-index={virtualItem.index}
              style={{ transform: `translateY(${virtualItem.start}px)` }}>
              <LayerNodeTreeItemComp nodeInfo={nodeInfo} />
            </div>
          )
        })}
      </div>
    </ScrollArea>
  )
})

const cls = classes(css`
  @layer local-components {
    & [data-part='content'] {
      padding-bottom: var(--space-lg);
    }
    &-empty {
      padding: var(--space-xl);
      text-align: center;
      color: var(--text-muted);
    }
    &-rows {
      position: relative;
      margin-inline: var(--space-md);
    }
    &-item {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: var(--row-height);
    }
  }
`)
