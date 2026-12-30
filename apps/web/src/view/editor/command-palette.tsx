import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { useEffect, useId, useRef, useState } from 'react'
import { classes } from 'src/view/styles/classes'
import { Dialog } from 'src/view/component/control/dialog'
import { t } from 'src/shared/i18n'
import { Search } from 'lucide-react'
import { formatShortcut, formatShortcutKeys, isMac } from 'src/shared/shortcut'
import { Input } from 'src/view/component/control/input'
import { ScrollArea } from 'src/view/component/control/scroll-area'
import { Btn } from 'src/view/component/primitive/btn'
import { Kbd } from 'src/view/component/primitive/kbd'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { useEditorServices } from 'src/view/hooks/use-services'

export const CommandPaletteButton = observer(() => {
  const { command } = useEditorServices()
  return (
    <Btn
      variant='ghost'
      aria-label={t('search commands')}
      onClick={command.openPalette}
      icon={<Lucide icon={Search} />}>
      <Kbd keys={formatShortcutKeys('ctrl+k')} separator={isMac ? '' : '+'} />
    </Btn>
  )
})

export const CommandPalette = observer(() => {
  const { command } = useEditorServices()
  const input = useRef<HTMLInputElement>(null)

  return (
    <Dialog
      className={paletteCls('content')}
      title={t('command palette')}
      open={command.paletteOpen}
      onOpenChange={(open) => {
        if (!open) command.closePalette()
      }}
      initialFocusEl={() => input.current}
      lazyMount
      unmountOnExit>
      {command.paletteOpen && <PaletteSearch input={input} />}
    </Dialog>
  )
})

const PaletteSearch = observer(
  ({ input }: { input: React.RefObject<HTMLInputElement> }) => {
    const { command } = useEditorServices()
    const [query, setQuery] = useState('')
    const [highlight, setHighlight] = useState(0)
    const listId = useId()
    const terms = query.toLowerCase().trim().split(/\s+/)
    const matches = command.paletteCommands.filter(
      ({ name, category, keywords, shortcut }) => {
        const keys = shortcut ? `${shortcut} ${formatShortcut(shortcut)}` : ''
        const searchable =
          `${name} ${category} ${keywords ?? ''} ${keys}`.toLowerCase()
        return terms.every((term) => searchable.includes(term))
      },
    )
    const index = Math.min(highlight, matches.length - 1)
    const activeId = index >= 0 ? `${listId}-${index}` : undefined

    useEffect(() => {
      if (activeId)
        document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
    }, [activeId])

    const run = (entry: (typeof matches)[number]) => {
      command.closePalette()
      void command.execute(entry.callback)
    }
    const handleKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.nativeEvent.isComposing || !matches.length) return
      if (event.key === 'Enter') run(matches[index])
      else if (event.key === 'ArrowDown') setHighlight((index + 1) % matches.length)
      else if (event.key === 'ArrowUp')
        setHighlight((index - 1 + matches.length) % matches.length)
      else return

      event.preventDefault()
    }

    return (
      <>
        <Input
          ref={input}
          size='lg'
          value={query}
          onChange={(value) => {
            setQuery(value)
            setHighlight(0)
          }}
          role='combobox'
          aria-label={t('search commands')}
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={activeId}
          placeholder={t('search commands placeholder')}
          onKeyDown={handleKey}
          prefix={<Lucide icon={Search} />}
        />
        <ScrollArea className={paletteCls('results')}>
          <div role='listbox' aria-label={t('search results')} id={listId}>
            {matches.map((entry, position) => (
              <Btn
                key={entry.name}
                id={`${listId}-${position}`}
                role='option'
                size='lg'
                className={paletteCls('option')}
                aria-selected={index === position}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => run(entry)}>
                <span>{entry.name}</span>
                <Text className={paletteCls('category')} tone='muted'>
                  {entry.category}
                </Text>
                {entry.shortcut && (
                  <Kbd
                    keys={formatShortcutKeys(entry.shortcut)}
                    separator={isMac ? '' : '+'}
                  />
                )}
              </Btn>
            ))}
          </div>
          {!matches.length && (
            <Text className={paletteCls('empty')} tone='muted'>
              {t('no matching commands')}
            </Text>
          )}
        </ScrollArea>
      </>
    )
  },
)

const paletteCls = classes(css`
  @layer local-components {
    &-content {
      width: min(100%, var(--palette-width));
    }
    &-results {
      max-height: min(var(--palette-height), 60vh);
    }
    &-option[data-size='lg'] {
      justify-content: flex-start;
      width: 100%;
      gap: var(--space-md);
      padding-inline: var(--space-md);
      border: 0;
      border-radius: var(--radius-sm);
      color: var(--text-primary);
      font-size: inherit;
      text-align: start;
      &[aria-selected='true'],
      &[aria-selected='true']:hover {
        background: var(--color-bg);
      }
    }
    &-category {
      margin-inline-start: auto;
    }
    &-empty {
      padding: var(--space-md);
    }
  }
`)
