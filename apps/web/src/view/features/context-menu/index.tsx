import { observer } from 'mobx-react-lite'
import { type FC, createContext, useContext } from 'react'
import { Menu } from 'src/view/component/control/menu'
import { ContextMenuState } from 'src/view/features/context-menu/state'

export const ContextMenuComp: FC<{}> = observer(({}) => {
  const contextMenu = useContextMenu()

  return (
    <Menu
      triggerType='context'
      positioning={{ placement: 'bottom-start' }}
      menus={contextMenu?.menus || []}>
      <div style={{ position: 'fixed' }} ref={contextMenu?.setRef} />
    </Menu>
  )
})

export const ContextMenuContext = createContext<ContextMenuState>(null!)

export const useContextMenu = () => useContext(ContextMenuContext)
