import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { t } from 'src/shared/i18n'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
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

  return (
    <ListItem
      label={t('snap to grid')}
      checked={setting.values.snapToGrid}
      onChecked={(value) => {
        setting.values.snapToGrid = value
      }}
    />
  )
})

const zoomCls = classes(css`
  @layer local-components {
    width: fit-content;
    height: 32px;
    padding: 8px;
    cursor: pointer;
    &:hover {
      background-color: var(--bg-subtle);
    }
    border-radius: var(--radius-md);
    font-size: var(--font-size-md);
  }
`)

const inputZoomCls = css`
  @layer local-components {
    width: 100%;
    border-radius: var(--radius-sm);
  }
`
