import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { t } from 'src/shared/i18n'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Check } from 'lucide-react'
import { Menu } from 'src/view/component/control/menu'
import { useContextMenu } from 'src/view/features/context-menu'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LayerPageListItemComp: FC<{ id: string }> = observer(({ id }) => {
  const { command, select, undo, yDoc } = useEditorServices()
  const contextMenu = useContextMenu()
  const name = yDoc.observedGraphField<S.Page, 'name'>(id, 'name')
  const selected = select.selectPageId === id

  const selectPage = () => {
    select.selectPage(id)
    undo.track('client', t('select page'))
  }
  const handleContextMenu = (e: React.MouseEvent) => {
    contextMenu.menus = [command.pageGroup]
    contextMenu.open(e)
  }

  return (
    <Menu menus={[command.pageGroup]} triggerType='context'>
      <G
        horizontal='1fr auto'
        center
        className={cls()}
        onClick={selectPage}
        onContextMenu={handleContextMenu}>
        <G horizontal center>
          {name}
        </G>
        {selected && <Check className={cls('check')} size={16} />}
      </G>
    </Menu>
  )
})

const cls = classes(css`
  @layer local-components {
    justify-content: space-between;
    width: 100%;
    height: 32px;
    cursor: pointer;
    border: 1px solid transparent;
    font-size: var(--font-size-sm);
    padding-inline: 12px;
    &:hover {
      border: 1px solid var(--color);
    }
    &-check {
      color: var(--color);
    }
  }
`)
