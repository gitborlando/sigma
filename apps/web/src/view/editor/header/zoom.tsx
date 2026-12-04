import { ChevronDown } from 'lucide-react'
import { ListItem } from 'src/view/component/pattern/list-item'
import { InputNum } from 'src/view/component/control/input-num'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Menu, MenuItem } from 'src/view/component/control/menu'
import { useEditorServices } from 'src/view/hooks/use-services'

export const EditorHeaderZoomComp: FC<{}> = observer(({}) => {
  const { stageViewport } = useEditorServices()
  const zoom = ~~((stageViewport.zoom || 0) * 100)

  const menus: MenuItem[][] = [
    [{ name: 'input zoom', render: () => <InputZoomComp /> }],
    [{ name: 'zooming options', render: () => <ZoomingOptionsComp /> }],
    [{ name: 'other options', render: () => <OtherOptionsComp /> }],
  ]

  return (
    <Menu positioning={{ placement: 'bottom' }} menus={menus}>
      <G center horizontal className={zoomCls()}>
        <G>{zoom}%</G>
        <Lucide icon={ChevronDown} size={16} />
      </G>
    </Menu>
  )
})

const InputZoomComp: FC<{}> = observer(({}) => {
  const { stageViewport } = useEditorServices()
  const { updateZoom } = stageViewport

  return (
    <InputNum
      className={inputZoomCls}
      value={~~((stageViewport.zoom || 0) * 100)}
      onCommit={(value) => updateZoom(((value as number) || 0) / 100)}
      formatter={(value) => `${value}%`}
      parser={(value) => Number(value?.replace('%', ''))}
      controls
    />
  )
})

const ZoomingOptionsComp: FC<{}> = observer(({}) => {
  const { stageViewport, viewportAction } = useEditorServices()
  const { zoomToFitAll, zoomToFitSelection } = viewportAction

  return (
    <>
      <ListItem
        label={t('zoom to 100')}
        onClick={() => stageViewport.updateZoom(1)}
      />
      <ListItem label={t('zoom to fit all')} onClick={zoomToFitAll} />
      <ListItem label={t('zoom to fit selection')} onClick={zoomToFitSelection} />
    </>
  )
})

const OtherOptionsComp: FC<{}> = observer(({}) => {
  const { setting } = useEditorServices()
  const settings = setting

  return (
    <ListItem
      label={t('snap to grid')}
      checked={settings.snapToGrid}
      onChecked={(value) => {
        settings.snapToGrid = value
      }}
    />
  )
})

const zoomCls = classes(css`
  width: fit-content;
  height: 32px;
  padding: 8px;
  cursor: pointer;
  ${styles.bgHoverGray}
  ${styles.borderRadius}
  ${styles.textCommon}
`)

const inputZoomCls = css`
  width: 100%;
  ${styles.borderRadiusSM}
`
