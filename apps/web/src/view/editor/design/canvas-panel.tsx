import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { useState } from 'react'
import { t } from 'src/shared/i18n'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import Color from 'color'
import { Input } from 'src/view/component/control/input'
import { Btn } from 'src/view/component/primitive/btn'
import { Text } from 'src/view/component/primitive/text'
import {
  DesignFieldComp,
  DesignFieldContentComp,
  DesignFieldHeaderComp,
} from 'src/view/editor/design/share/field'
import { useEditorServices } from 'src/view/hooks/use-services'
import { GRAPHS } from 'src/shared/constant'

const canvasColors = ['#F5F5F5', '#FFFFFF', '#F8F7F4', '#242424', '#121212']
const isHex = (color: string) => /^#[\da-f]{6}$/i.test(color.trim())

export const DesignCanvasPanelComp = observer(() => {
  const { select, undo, yDoc } = useEditorServices()
  const page = yDoc.observedGraph(select.selectPageId)
  if (page?.type !== 'page') return null

  const changeBackground = (color: string) => {
    const background = color.trim().toUpperCase()
    if (background === page.background) return

    yDoc.transact(() =>
      yDoc.set<S.Page>([GRAPHS, page.id, 'background'], background),
    )
    undo.track('state', t('change canvas background'))
  }
  const color = page.background ?? ''
  const defaultColor = Color(
    getComputedStyle(document.documentElement)
      .getPropertyValue('--bg-subtle')
      .trim(),
  ).hex()

  return (
    <DesignFieldComp>
      <DesignFieldHeaderComp title={t('canvas background')} headerSlot={null} />
      <DesignFieldContentComp>
        <G horizontal='auto minmax(0, 1fr)' gap='var(--space-md)'>
          <input
            aria-label={t('canvas background')}
            className={colorInputCls()}
            type='color'
            value={(isHex(color) ? color.trim() : defaultColor).toLowerCase()}
            onChange={(event) => changeBackground(event.currentTarget.value)}
          />
          <Input
            aria-label='Hex'
            value={color}
            placeholder={defaultColor}
            validate={isHex}
            onCommit={changeBackground}
          />
        </G>
        <div className={presetsCls()}>
          {canvasColors.map((preset) => (
            <Btn
              key={preset}
              className={presetCls()}
              size='xs'
              variant='outline'
              aria-label={preset}
              title={preset}
              aria-pressed={color.toUpperCase() === preset}
              style={{ backgroundColor: preset }}
              onClick={() => changeBackground(preset)}
            />
          ))}
        </div>
      </DesignFieldContentComp>
    </DesignFieldComp>
  )
})

export const DesignExportPanelComp = observer(() => {
  const { select, docExporter } = useEditorServices()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const exportFile = async (run: () => void | Promise<void>) => {
    setError(false)
    setBusy(true)
    try {
      await run()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <DesignFieldComp>
      <DesignFieldHeaderComp
        title={t(
          select.selectIds.length ? 'export selection' : 'export current page',
        )}
        headerSlot={null}
      />
      <DesignFieldContentComp>
        <div className={exportsCls()}>
          <Btn
            size='xs'
            disabled={busy}
            onClick={() => void exportFile(() => docExporter.exportPng(1))}>
            PNG 1x
          </Btn>
          <Btn
            size='xs'
            disabled={busy}
            onClick={() => void exportFile(() => docExporter.exportPng(2))}>
            PNG 2x
          </Btn>
          <Btn
            size='xs'
            disabled={busy}
            onClick={() => void exportFile(docExporter.exportSvg)}>
            SVG
          </Btn>
          <Btn
            size='xs'
            disabled={busy}
            onClick={() => void exportFile(docExporter.exportJson)}>
            JSON
          </Btn>
        </div>
        {error && <Text role='alert'>{t('could not export file')}</Text>}
      </DesignFieldContentComp>
    </DesignFieldComp>
  )
})

const colorInputCls = classes(css`
  @layer local-components {
    width: var(--size-sm);
    height: var(--size-sm);
    padding: 0;
    background: none;
    border: none;
    cursor: pointer;
  }
`)

const presetsCls = classes(css`
  @layer local-components {
    display: flex;
    gap: var(--space-xs);
  }
`)

const presetCls = classes(css`
  @layer local-components {
    width: var(--size-xs);
    &[aria-pressed='true'] {
      outline: var(--border-width) solid var(--color);
    }
  }
`)

const exportsCls = classes(css`
  @layer local-components {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-xs);
  }
`)
