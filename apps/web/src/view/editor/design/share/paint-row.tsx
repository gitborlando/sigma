import { css } from '@emotion/css'
import Color from 'color'
import { Eye, EyeOff, Minus } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import type { PaintChannel } from 'src/editor/action/style'
import { makeLinearGradientCss, rgbToRgba } from 'src/shared/color'
import { t } from 'src/shared/i18n'
import { Input } from 'src/view/component/control/input'
import { InputNum } from 'src/view/component/control/input-num'
import { Btn } from 'src/view/component/primitive/btn'
import { ColorSwatch } from 'src/view/component/primitive/color-swatch'
import { Divider } from 'src/view/component/primitive/divider'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useDesignPicker } from 'src/view/editor/design/picker/state'
import { usePaintImage } from 'src/view/editor/design/share/use-paint-image'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

type PaintProps = { fill: S.Fill; index: number; channel: PaintChannel }

export const PaintRow = observer(({ fill, index, channel }: PaintProps) => {
  const { selectionProjection, styleAction } = useEditorServices()
  const picker = useDesignPicker()
  const imageSrc = usePaintImage(fill)
  const solid = fill.type === 'color'
  const label = fill.type === 'linear' ? t('linear gradient fill') : t('image fill')

  return (
    <div className={cls()}>
      <div className={cls('slot')} data-visible={fill.visible}>
        <ColorSwatch
          size='swatch'
          aria-label={t('color picker')}
          color={solid ? rgbToRgba(fill.color, fill.alpha) : undefined}
          gradient={fill.type === 'linear' ? makeLinearGradientCss(fill) : undefined}
          imageSrc={imageSrc}
          onClick={(event) =>
            picker.open(
              channel,
              index,
              event.currentTarget,
              selectionProjection.selectionKey,
              selectionProjection.getFillCount(channel),
            )
          }
        />
        <Input
          className={cls('hex')}
          variant='plain'
          aria-label={solid ? 'Hex' : label}
          readOnly={!solid}
          value={solid ? Color(fill.color).hex().slice(1) : label}
          validate={(hex) => /^(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex)}
          onCommit={(hex) => styleAction.setFillHex(channel, index, hex)}
        />
        <Divider orientation='vertical' length='var(--space-xl)' space={0} />
        <InputNum<never>
          className={cls('alpha')}
          variant='plain'
          aria-label={t('opacity')}
          value={Math.round(fill.alpha * 100)}
          min={0}
          max={100}
          formatter={(value, { userTyping, input }) =>
            userTyping ? input : `${Math.round(Number(value))}%`
          }
          parser={(value) => Number(value?.replace(/%/g, ''))}
          onCommit={(value) =>
            styleAction.setFillAlpha(channel, index, (value ?? 0) / 100)
          }
        />
      </div>
      <Btn
        size='sm'
        title={t(fill.visible ? 'hide paint' : 'show paint')}
        icon={<Lucide icon={fill.visible ? Eye : EyeOff} />}
        onClick={() => styleAction.toggleFillVisible(channel, index)}
      />
      <Btn
        size='sm'
        title={t(channel === 'fill' ? 'delete fill' : 'delete stroke fill')}
        icon={<Lucide icon={Minus} />}
        onClick={() => styleAction.deleteFill(channel, index)}
      />
    </div>
  )
})

const cls = classes(css`
  @layer local-components {
    &,
    &-slot {
      display: flex;
      align-items: center;
      gap: var(--space-xs);
      min-width: 0;
    }
    & + & {
      margin-top: 7px;
    }
    & > button {
      width: var(--size-sm);
    }
    &-slot {
      flex: 1;
      height: var(--size-sm);
      padding: 0 var(--space-md) 0 var(--space-sm);
      gap: var(--space-sm);
      background: var(--bg-subtle);
      border-radius: var(--radius-md);
      &[data-visible='false'] {
        opacity: 0.52;
      }
      &:hover {
        background: var(--bg-hover);
      }
      &:focus-within {
        background: var(--bg-surface);
        box-shadow: var(--focus-ring);
      }
    }
    &-slot > &-hex,
    &-slot > &-alpha {
      min-width: 0;
      padding: 0;
      font-size: var(--font-size-sm);
      font-weight: var(--font-weight-medium);
      font-variant-numeric: tabular-nums;
    }
    &-hex {
      flex: 1;
    }
    &-alpha {
      flex: 0 0 5ch;
    }
    &-alpha input {
      text-align: right;
    }
  }
`)
