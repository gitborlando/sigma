import { css } from '@emotion/css'
import Color from 'color'
import { Download } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { useLayoutEffect, useState } from 'react'
import { t } from 'src/shared/i18n'
import { Input } from 'src/view/component/control/input'
import { Popover } from 'src/view/component/control/popover'
import { toast } from 'src/view/component/control/toast'
import { PanelSection } from 'src/view/component/pattern/panel-section'
import { Btn } from 'src/view/component/primitive/btn'
import { ColorSwatch } from 'src/view/component/primitive/color-swatch'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { ColorPicker } from 'src/view/editor/design/picker/color-picker'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

const isHex = (color: string) => /^#[\da-f]{6}$/i.test(color.trim())

export const DesignCanvasPanelComp = observer(() => {
  const { select, yDoc } = useEditorServices()
  const page = yDoc.observedGraph(select.selectPageId)
  if (page?.type !== 'page') return null

  return <CanvasBackground key={page.id} page={page} />
})

const CanvasBackground = observer(({ page }: { page: S.Page }) => {
  const { pageAction, renderSurface, yDoc } = useEditorServices()
  const [draft, setDraft] = useState<string>()
  const [open, setOpen] = useState(false)
  const [presets] = useState(() => {
    const theme = getComputedStyle(document.documentElement)
    return [
      '--bg-canvas',
      '--bg-surface',
      '--bg-subtle',
      '--text-body',
      '--text-primary',
    ].map((token) => Color(theme.getPropertyValue(token).trim()).hex())
  })
  const color = draft ?? page.background ?? presets[0]
  const changeBackground = (hex: string) =>
    pageAction.setPageBackground(page.id, hex)

  // Preview beneath the rendered pixels; pageAction records a single undo step on release.
  useLayoutEffect(() => {
    if (!draft || !open || yDoc.readOnly) return
    const canvasStyle = renderSurface.getCanvas()?.style
    if (!canvasStyle) return

    canvasStyle.backgroundColor = draft
    return () => {
      canvasStyle.removeProperty('background-color')
    }
  }, [draft, open, yDoc.readOnly, renderSurface])

  return (
    <PanelSection bordered={false} title={t('canvas background')}>
      <div className={cls('row')}>
        <Popover
          placement='left-start'
          className={cls('picker')}
          open={open && !yDoc.readOnly}
          onOpenChange={(next) => {
            setOpen(next)
            setDraft(undefined)
          }}
          trigger={
            <ColorSwatch
              interactive
              size='sm'
              color={color}
              aria-label={t('canvas background')}
            />
          }>
          <ColorPicker
            opaque
            color={isHex(color) ? color.trim() : presets[0]}
            onChange={({ r, g, b }) => setDraft(Color.rgb(r, g, b).hex())}
            onEnd={({ r, g, b }) => {
              changeBackground(Color.rgb(r, g, b).hex())
              setDraft(undefined)
            }}
          />
        </Popover>
        <Input
          size='sm'
          aria-label='Hex'
          value={color}
          validate={isHex}
          onCommit={changeBackground}
        />
      </div>
      <div className={cls('presets')}>
        {presets.map((preset) => (
          <ColorSwatch
            key={preset}
            title={preset}
            color={preset}
            active={color.toUpperCase() === preset}
            onClick={() => changeBackground(preset)}
          />
        ))}
      </div>
    </PanelSection>
  )
})

const imageFormats = ['PNG 1×', 'PNG 2×', 'SVG'] as const
type ExportFormat = (typeof imageFormats)[number] | 'JSON'

export const DesignExportPanelComp = observer(() => {
  const { select, docExporter } = useEditorServices()
  const [format, setFormat] = useState<ExportFormat>('PNG 1×')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const exports = {
    'PNG 1×': () => docExporter.exportPng(1),
    'PNG 2×': () => docExporter.exportPng(2),
    SVG: () => docExporter.exportSvg(),
    JSON: () => docExporter.exportJson(),
  }
  const scope = select.selectIds.length ? 'export selection' : 'export current page'
  const formatButton = (preset: ExportFormat) => (
    <Btn
      key={preset}
      size='xs'
      active={preset === format}
      aria-pressed={preset === format}
      disabled={busy}
      onClick={() => {
        setFormat(preset)
        setError(false)
      }}>
      {preset}
    </Btn>
  )
  const exportFile = async () => {
    setError(false)
    setBusy(true)
    try {
      await exports[format]()
    } catch {
      setError(true)
      toast.error(t('could not export file'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PanelSection
      className={cls('export')}
      title={
        <>
          {t('quick export')}
          <span className={cls('summary')}>{format}</span>
        </>
      }
      collapsible
      defaultOpen>
      <div className={cls('formats')}>{imageFormats.map(formatButton)}</div>
      <div className={cls('project')}>
        <span>{t('export project JSON')}</span>
        {formatButton('JSON')}
      </div>
      <Btn
        className={cls('download')}
        variant='solid'
        icon={<Lucide icon={Download} />}
        disabled={busy}
        onClick={exportFile}>
        {t(format === 'JSON' ? 'export project JSON' : scope)}
      </Btn>
      {error && (
        <Text role='alert' tone='danger'>
          {t('could not export file')}
        </Text>
      )}
    </PanelSection>
  )
})

const cls = classes(css`
  @layer local-components {
    &-row {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      & label {
        min-width: 0;
      }
    }
    &-presets {
      display: flex;
      margin-top: var(--space-lg);
      gap: 7px;
      & > button {
        flex: 1;
        height: 27px;
        border-radius: var(--radius-control-sm);
      }
      & > button[data-active='true'] {
        box-shadow: none;
        outline: 2px solid var(--accent);
        outline-offset: 1px;
      }
    }
    &-picker {
      width: min(100vw, var(--floating-panel-width));
    }
    &-export {
      margin-top: auto;
      & > [data-part='content']:not([hidden]) {
        display: flex;
        flex-direction: column;
        gap: var(--space-md);
      }
    }
    &-summary {
      margin-left: auto;
      font-size: var(--font-size-xs);
      font-weight: var(--font-weight-medium);
      color: var(--text-secondary);
    }
    &-export [aria-expanded='true'] &-summary {
      display: none;
    }
    &-formats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--space-xs);
      & button[data-size] {
        height: 28px;
        padding-inline: var(--space-xs);
        border-radius: var(--radius-sm);
        font-size: var(--font-size-xs);
        font-weight: 555;
        letter-spacing: -0.35px;
        white-space: nowrap;
        border: var(--border-width) solid #e2e4ec;
        color: var(--text-body);
      }
      & button[data-active='true'] {
        color: var(--accent-strong);
        background: var(--accent-soft);
        border-color: #c9c9fe;
        font-weight: 610;
      }
    }
    &-project {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-xs);
      font-size: var(--font-size-xs);
      color: var(--text-secondary);
      & button[data-size] {
        height: 27px;
        padding: 0 7px;
        border-radius: var(--radius-control-sm);
        background: var(--bg-subtle);
        color: var(--text-body);
      }
      & button:hover,
      & button[data-active='true'] {
        background: var(--accent-soft);
        color: var(--accent-strong);
      }
    }
    &-download {
      width: 100%;
      margin-top: 0;
    }
  }
`)
