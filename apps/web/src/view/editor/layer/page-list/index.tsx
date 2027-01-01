import { css } from '@emotion/css'
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Plus } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { useState, type MouseEvent } from 'react'
import { t } from 'src/shared/i18n'
import { Popover } from 'src/view/component/control/popover'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { LayerPageListItemComp } from 'src/view/editor/layer/page-list/item'
import { useContextMenu } from 'src/view/features/context-menu'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

export const LayerPageListComp = observer(() => {
  const { command, layerNodeTree, pageAction, select, yDoc } = useEditorServices()
  const contextMenu = useContextMenu()
  const [open, setOpen] = useState(false)
  const { hasNodeExpanded, searchQuery } = layerNodeTree
  const pageId = select.selectPageId
  const pageName = pageId && yDoc.observedGraphField<S.Page, 'name'>(pageId, 'name')
  const pageIds = yDoc.observedMeta('pageIds')
  const toggleLabel = hasNodeExpanded
    ? t('collapse all layers')
    : t('expand all layers')

  const openMenu = (event: MouseEvent, id: string) => {
    const commands = command.pageGroup.filter((entry) => entry.when?.() !== false)
    if (!commands.length) return

    setOpen(false)
    contextMenu.context = { id }
    contextMenu.menus = [commands]
    contextMenu.open(event)
  }

  return (
    <div className={cls()}>
      <Popover
        open={open}
        onOpenChange={setOpen}
        placement='bottom-start'
        className={cls('popover')}
        aria-label={t('select page')}
        trigger={
          <Btn size='sm' className={cls('trigger')} title={t('select page')}>
            <Text truncate>{pageName}</Text>
            <Lucide icon={ChevronDown} />
          </Btn>
        }>
        <ScrollArea className={cls('pages')}>
          {open &&
            pageIds.map((id) => (
              <LayerPageListItemComp
                key={id}
                id={id}
                canDelete={pageIds.length > 1 && !yDoc.readOnly}
                onContextMenu={openMenu}
              />
            ))}
        </ScrollArea>
      </Popover>
      <Btn
        size='xs'
        aria-label={t('add page')}
        title={t('add page')}
        disabled={yDoc.readOnly}
        onClick={() => pageAction.addPage()}
        icon={<Lucide icon={Plus} />}
      />
      <Btn
        size='xs'
        aria-label={toggleLabel}
        title={toggleLabel}
        disabled={!!searchQuery.trim()}
        onClick={() => layerNodeTree.toggleAllNodeExpanded(!hasNodeExpanded)}
        icon={<Lucide icon={hasNodeExpanded ? ChevronsDownUp : ChevronsUpDown} />}
      />
    </div>
  )
})

const cls = classes(css`
  @layer local-components {
    display: flex;
    align-items: center;
    gap: 2px;
    height: calc(var(--size-md) + var(--space-md));
    min-width: 0;
    padding-inline: var(--space-xl);
    &-trigger[data-size] {
      min-width: 0;
      margin-inline-end: auto;
      border: 0;
      margin-inline-start: calc(-1 * var(--space-md));
      padding-inline: var(--space-md);
      font-size: var(--font-size-control);
      font-weight: 570;
    }
    &-trigger [data-truncate] {
      font-size: inherit;
    }
    &-trigger svg {
      flex-shrink: 0;
    }
    &-popover {
      width: min(var(--floating-panel-width), calc(100vw - 2 * var(--space-2xl)));
      padding: var(--space-sm);
    }
    &-pages {
      height: auto;
      max-height: min(50vh, calc(10 * var(--row-height)));
    }
    &-pages [data-part='viewport'] {
      max-height: inherit;
    }
  }
`)
