import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useRef, useState } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { useEditorServices } from 'src/view/hooks/use-services'
import { LayerPageListHeaderComp } from 'src/view/editor/layer/page-list/header'
import { LayerPageListItemComp } from 'src/view/editor/layer/page-list/item'

export const LayerPageListComp: FC<{}> = observer(({}) => {
  const { yDoc } = useEditorServices()
  const [expandedHeight, setExpandedHeight] = useState(200)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const pageIds = yDoc.observedMeta('pageIds')
  const resizeOrigin = useRef(0)

  return (
    <G
      vertical='auto 1fr auto'
      className={cls()}
      style={{ height: isCollapsed ? 'auto' : expandedHeight }}>
      <LayerPageListHeaderComp
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
      />
      {!isCollapsed && (
        <>
          <ScrollArea>
            {pageIds.map((id) => (
              <LayerPageListItemComp key={id} id={id} />
            ))}
          </ScrollArea>
          <G
            className={cls('resize')}
            onPointerDown={(event) => {
              resizeOrigin.current = event.clientY - expandedHeight
              event.currentTarget.setPointerCapture(event.pointerId)
            }}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
              const height = event.clientY - resizeOrigin.current
              if (height > 69 && height < 800) setExpandedHeight(height)
            }}
          />
        </>
      )}
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    width: 100%;
    border-bottom: var(--border-width) solid var(--border-color);
    &-resize {
      height: var(--space-xs);
      touch-action: none;
      cursor: ns-resize;
    }
  }
`)
