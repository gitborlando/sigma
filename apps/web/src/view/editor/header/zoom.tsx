import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { t } from 'src/shared/i18n'
import { Island } from 'src/view/component/pattern/island'
import { Btn } from 'src/view/component/primitive/btn'
import { shell } from 'src/view/editor/shell/layout'
import { classes } from 'src/view/styles/classes'
import { ChevronDown, Minus, Plus } from 'lucide-react'
import { ListItem } from 'src/view/component/pattern/list-item'
import { InputNum } from 'src/view/component/control/input-num'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Menu, MenuItem } from 'src/view/component/control/menu'
import { useEditorServices } from 'src/view/hooks/use-services'

type ZoomProps = { togglePanels: () => void }

export const ZoomPill = observer(({ togglePanels }: ZoomProps) => {
  const { stageViewport } = useEditorServices()
  return (
    <Island variant='bar' className={shell('zoom')}>
      <Btn
        size='sm'
        aria-label={t('zoom out')}
        icon={<Lucide icon={Minus} />}
        onClick={() => stageViewport.updateZoom(stageViewport.zoom / 1.2)}
      />
      <EditorHeaderZoomComp togglePanels={togglePanels} />
      <Btn
        size='sm'
        aria-label={t('zoom in')}
        icon={<Lucide icon={Plus} />}
        onClick={() => stageViewport.updateZoom(stageViewport.zoom * 1.2)}
      />
    </Island>
  )
})

const EditorHeaderZoomComp = observer(({ togglePanels }: ZoomProps) => {
  const { stageViewport } = useEditorServices()
  const zoom = ~~((stageViewport.zoom || 0) * 100)

  const menus: MenuItem[][] = [
    [{ name: 'input zoom', render: () => <InputZoomComp /> }],
    [{ name: 'zooming options', render: () => <ZoomingOptionsComp /> }],
    [{ name: 'other options', render: () => <OtherOptionsComp /> }],
    [{ name: t('toggle panels'), shortcut: 'ctrl+\\', callback: togglePanels }],
  ]

  return (
    <Menu positioning={{ placement: 'top' }} menus={menus}>
      <Btn size='sm' className={zoomCls()}>
        {zoom}%
        <Lucide icon={ChevronDown} size={16} />
      </Btn>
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
    &[data-size] {
      min-width: var(--zoom-label-width);
      padding-inline: 5px;
      font-variant-numeric: tabular-nums;
      font-size: var(--font-size-control);
      font-weight: 550;
      gap: var(--space-xs);
    }
  }
`)

const inputZoomCls = css`
  @layer local-components {
    width: 100%;
    border-radius: var(--radius-sm);
  }
`
