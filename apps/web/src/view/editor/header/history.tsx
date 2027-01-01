import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useLayoutEffect, useRef, useState } from 'react'
import { t } from 'src/shared/i18n'
import { classes } from 'src/view/styles/classes'
import { objectId } from '@gitborlando/utils'
import { Braces, Copy, History } from 'lucide-react'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import type { UndoInfo } from 'src/editor/action/undo'
import { FieldRow } from 'src/view/component/pattern/field-row'
import { ListItem } from 'src/view/component/pattern/list-item'
import { Btn } from 'src/view/component/primitive/btn'
import { EditorPanel } from 'src/view/editor/common/editor-panel'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { useEditorServices } from 'src/view/hooks/use-services'

export const EditorHeaderHistoryComp: FC<{}> = observer(({}) => {
  const { yDoc, undo, setting } = useEditorServices()
  const [showHistory, setShowHistory] = useState(false)
  const { next, stack } = undo
  return (
    <>
      <Btn
        size='md'
        icon={<Lucide icon={History} size={20} />}
        onClick={() => setShowHistory(!showHistory)}
      />
      <EditorPanel
        id='history'
        show={showHistory}
        center
        title={t('history')}
        onShow={setShowHistory}
        headerSlot={
          import.meta.env.DEV && (
            <Btn
              size='xs'
              title='Print current doc'
              icon={<Lucide icon={Braces} />}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => console.log(yDoc.doc)}
            />
          )
        }
        menuSlot={
          import.meta.env.DEV && (
            <ListItem
              label='Log undo/redo info'
              checked={setting.values.dev.logUndoRedoInfo}
              onChecked={(value) => {
                setting.values.dev.logUndoRedoInfo = value
              }}
            />
          )
        }
        height={innerHeight * 0.8}>
        <ScrollArea>
          {stack.map((info, i) => (
            <HistoryItemComp
              key={objectId(info)}
              info={info}
              active={next === i + 1}
            />
          ))}
        </ScrollArea>
      </EditorPanel>
    </>
  )
})

const HistoryItemComp: FC<{ info: UndoInfo; active: boolean }> = observer(
  ({ info, active }) => {
    const ref = useRef<HTMLDivElement>(null)

    useLayoutEffect(() => {
      if (!active) return
      ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, [active])

    const copyDescription = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      navigator.clipboard.writeText(info.description)
    }

    return (
      <FieldRow
        ref={ref}
        className={cls('item')}
        data-active={active}
        left={<Text>{info.description}</Text>}
        right={
          <Btn
            className={cls('copy')}
            size='xs'
            title={t('copy')}
            icon={<Lucide icon={Copy} size={14} />}
            onClick={copyDescription}
          />
        }
      />
    )
  },
)

const cls = classes(css`
  @layer local-components {
    &-item {
      width: 100%;
      height: 36px;
      padding-inline: 12px 8px;
      border-bottom: var(--border-width) solid var(--border-subtle);
      font-size: var(--font-size-sm);
      &[data-active='true'] {
        background-color: var(--accent-soft);
        color: var(--accent);
      }
    }
    &-copy {
      opacity: 0;
      pointer-events: none;
    }
    &-item:hover &-copy {
      opacity: 1;
      pointer-events: auto;
    }
  }
`)
