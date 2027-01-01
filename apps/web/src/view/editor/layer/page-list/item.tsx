import { css } from '@emotion/css'
import { Check, Pencil, Trash2 } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { useState, type MouseEvent } from 'react'
import { t } from 'src/shared/i18n'
import { EditableText } from 'src/view/component/control/editable-text'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

type PageRowProps = {
  id: string
  canDelete: boolean
  onContextMenu: (event: MouseEvent, id: string) => void
}

export const LayerPageListItemComp = observer(
  ({ id, canDelete, onContextMenu }: PageRowProps) => {
    const { select, pageAction, docFinder, yDoc } = useEditorServices()
    const [editing, setEditing] = useState(false)
    const name = yDoc.observedGraphField<S.Page, 'name'>(id, 'name')
    const selected = select.selectPageId === id

    return (
      <div
        className={cls()}
        data-active={selected}
        onContextMenu={(event) => onContextMenu(event, id)}>
        {editing && !yDoc.readOnly ? (
          <EditableText
            editing
            className={cls('name')}
            value={name ?? ''}
            onCancel={() => setEditing(false)}
            onCommit={(nextName) => {
              setEditing(false)
              pageAction.renamePage(id, nextName)
            }}
          />
        ) : (
          <Btn
            size='sm'
            className={cls('name')}
            aria-current={selected ? 'page' : undefined}
            onClick={(event) => {
              if (event.detail < 2)
                pageAction.switchPage(id, { animateViewport: true })
            }}
            onDoubleClick={() => !yDoc.readOnly && setEditing(true)}>
            <span className={cls('check')}>
              {selected && <Lucide icon={Check} size={14} />}
            </span>
            <span>{name}</span>
          </Btn>
        )}
        {!yDoc.readOnly && (
          <Btn
            className={cls('action')}
            aria-label={t('rename page')}
            title={t('rename page')}
            icon={<Lucide icon={Pencil} size={14} />}
            onClick={() => setEditing(true)}
          />
        )}
        {canDelete && (
          <Btn
            className={cls('action')}
            data-danger
            aria-label={t('delete page')}
            title={t('delete page')}
            icon={<Lucide icon={Trash2} size={14} />}
            onClick={() => pageAction.removePage(docFinder.findPage(id))}
          />
        )}
      </div>
    )
  },
)

const cls = classes(css`
  @layer local-components {
    display: flex;
    align-items: center;
    height: var(--row-height);
    padding-inline: var(--space-xs);
    gap: var(--space-2xs);
    border-radius: var(--radius-md);
    &:hover,
    &:focus-within {
      background: var(--bg-subtle);
    }
    &-check {
      display: grid;
      place-items: center;
      flex: 0 0 var(--icon-size-sm);
      color: var(--accent-strong);
    }
    &-name {
      flex: 1;
      min-width: 0;
    }
    &-name[data-size] {
      justify-content: flex-start;
      padding-inline: var(--space-sm);
      font-size: var(--font-size-control);
      &[aria-current='page'] {
        color: var(--accent-strong);
        font-weight: var(--font-weight-semibold);
      }
      &[data-variant]:hover {
        background: transparent;
      }
    }
    &-name span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    &-action {
      color: var(--text-secondary);
      &[data-variant]:hover {
        color: var(--text-primary);
        background: var(--bg-hover);
      }
      &[data-danger]:hover {
        color: var(--danger);
        background: var(--danger-soft);
      }
    }
    @media (hover: hover) and (pointer: fine) {
      &:not(:hover, :focus-within) &-action {
        opacity: 0;
      }
    }
  }
`)
