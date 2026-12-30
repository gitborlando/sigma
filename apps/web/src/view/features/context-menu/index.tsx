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
  const { anchor, openSeq } = contextMenu

  return (
    <Menu
      key={openSeq}
      open={contextMenu.isOpen}
      onOpenChange={({ open }) => {
        if (!open) contextMenu.close()
      }}
      positioning={{
        placement: 'bottom-start',
        getAnchorRect: () => ({ ...anchor, width: 0, height: 0 }),
      }}
      menus={contextMenu.menus}
      context={contextMenu.context}
    />
  )
})
