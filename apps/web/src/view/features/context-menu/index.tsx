import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { Menu } from 'src/view/component/control/menu'
import { ContextMenuState } from 'src/view/features/context-menu/state'
import { createViewState } from 'src/view/hooks/use-view-state'

export const [ContextMenuProvider, useContextMenu] = createViewState(
  'ContextMenu',
  () => new ContextMenuState(),
)

export const ContextMenuComp: FC<{}> = observer(({}) => {
  const contextMenu = useContextMenu()

  return (
    <Menu
      triggerType='context'
      positioning={{ placement: 'bottom-start' }}
      menus={contextMenu.menus}>
      <div style={{ position: 'fixed' }} ref={contextMenu.setRef} />
    </Menu>
  )
})
