import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useState } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Dragger } from '@gitborlando/toolkit/browser'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { useEditorServices } from 'src/view/hooks/use-services'
import { LayerPageListHeaderComp } from 'src/view/editor/layer/page-list/header'
import { LayerPageListItemComp } from 'src/view/editor/layer/page-list/item'

export const LayerPageListComp: FC<{}> = observer(({}) => {
  const { yDoc, layerPageList } = useEditorServices()
  const { panelHeight, isCollapsed } = layerPageList
  const pageIds = yDoc.observedMeta('pageIds')
  const [dragger] = useState(() => new Dragger())

  return (
    <G vertical className={cls()}>
      <LayerPageListHeaderComp />
      {!isCollapsed && (
        <>
          <G
            vertical
            className={cls('content')}
            style={{ height: panelHeight - 37 }}>
            <ScrollArea>
              {pageIds.map((id) => (
                <LayerPageListItemComp key={id} id={id} />
              ))}
            </ScrollArea>
          </G>
          <G
            className={cls('resize')}
            onMouseDown={() => {
              let lastHeight = panelHeight
              dragger
                .onMove(({ shift }) => {
                  let newHeight = lastHeight + shift.y
                  if (newHeight <= 69 || newHeight >= 800) return
                  layerPageList.panelHeight = newHeight
                })
                .start()
            }}></G>
        </>
      )}
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    width: 240px;
    height: 100%;
    border-bottom: var(--border-width) solid var(--border-color);
    &-content {
      overflow: hidden;
      align-content: start;
    }
    &-resize {
      cursor: ns-resize;
    }
  }
`)
