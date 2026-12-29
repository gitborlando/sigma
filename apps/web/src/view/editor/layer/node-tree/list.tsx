import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useRef } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { useVirtualizer } from '@tanstack/react-virtual'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { LayerNodeTreeItemComp } from 'src/view/editor/layer/node-tree/item'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LayerNodeTreeListComp: FC<{}> = observer(({}) => {
  const { layerNodeTree } = useEditorServices()
  const { nodeInfoList } = layerNodeTree
  const scrollRef = useRef<HTMLDivElement>(null)

  const virtualizer = useVirtualizer({
    count: nodeInfoList.length,
    overscan: 8,
    estimateSize: () => 32,
    getItemKey: (index) => nodeInfoList[index].id,
    getScrollElement: () => scrollRef.current,
  })

  return (
    <ScrollArea viewportRef={scrollRef} className={cls()}>
      <G style={{ height: nodeInfoList.length * 32 }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const nodeInfo = nodeInfoList[virtualItem.index]
          return (
            <G
              className={cls('item')}
              key={virtualItem.key}
              data-index={virtualItem.index}
              style={{ transform: `translateY(${virtualItem.start}px)` }}>
              <LayerNodeTreeItemComp nodeInfo={nodeInfo} />
            </G>
          )
        })}
      </G>
    </ScrollArea>
  )
})

const cls = classes(css`
  @layer local-components {
    &-item {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 32px;
    }
  }
`)
