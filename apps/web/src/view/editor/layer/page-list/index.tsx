import { Drag } from 'src/shared/drag'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { useDoc } from 'src/view/hooks/use-doc'
import { useEditorServices } from 'src/view/hooks/use-services'
import { LayerPageListHeaderComp } from 'src/view/editor/layer/page-list/header'
import { LayerPageListItemComp } from 'src/view/editor/layer/page-list/item'

export const LayerPageListComp: FC<{}> = observer(({}) => {
  const { docFinder, layerPageList } = useEditorServices()
  const { panelHeight, isCollapsed } = layerPageList
  const meta = useDoc((doc) => doc.meta)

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
              {meta.pageIds.map((id) => {
                const page = docFinder.findPage(id)
                return (
                  <LayerPageListItemComp
                    key={page.id}
                    name={page.name}
                    id={page.id}
                  />
                )
              })}
            </ScrollArea>
          </G>
          <G
            className={cls('resize')}
            onMouseDown={() => {
              let lastHeight = panelHeight
              Drag.onMove(({ shift }) => {
                let newHeight = lastHeight + shift.y
                if (newHeight <= 69 || newHeight >= 800) return
                layerPageList.panelHeight = newHeight
              }).start()
            }}></G>
        </>
      )}
    </G>
  )
})

const cls = classes(css`
  width: 240px;
  height: 100%;
  ${styles.borderBottom}
  &-content {
    overflow: hidden;
    align-content: start;
  }
  &-resize {
    cursor: ns-resize;
  }
`)
