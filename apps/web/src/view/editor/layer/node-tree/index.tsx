import { LayerNodeTreeHeaderComp } from 'src/view/editor/layer/node-tree/header'
import { LayerNodeTreeListComp } from 'src/view/editor/layer/node-tree/list'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LayerNodeTreeComp: FC<{}> = observer(({}) => {
  const { layerPageList } = useEditorServices()

  return (
    <G
      vertical='auto 1fr'
      className={cls()}
      style={{ height: innerHeight - 48 - layerPageList.panelHeight }}>
      <LayerNodeTreeHeaderComp />
      <LayerNodeTreeListComp />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    width: 100%;
    height: 100%;
    min-height: 0;
  }
`)
