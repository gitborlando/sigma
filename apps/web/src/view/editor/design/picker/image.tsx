import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import type { FC } from 'react'
import type { PaintChannel } from 'src/editor/action/style'
import { t } from 'src/shared/i18n'
import { Btn } from 'src/view/component/primitive/btn'
import { usePaintImage } from 'src/view/editor/design/share/use-paint-image'
import { useUpload } from 'src/view/hooks/feature/use-upload'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

export const PickerImageComp: FC<{
  fill: S.FillImage
  index: number
  channel: PaintChannel
}> = observer(({ fill, index, channel }) => {
  const { styleAction, yDoc } = useEditorServices()
  const handleUpload = useUpload()
  const src = usePaintImage(fill)

  const uploadImage = async () => {
    const snapshot = styleAction.captureImageTarget(channel, index)
    const ref = await handleUpload()
    if (ref) styleAction.setFillImage(snapshot, ref)
  }

  return (
    <div className={cls()}>
      <img alt='' src={src} />
      <Btn
        variant='outline'
        size='sm'
        disabled={yDoc.readOnly}
        onClick={uploadImage}>
        {t('replace image')}
      </Btn>
    </div>
  )
})

const cls = classes(css`
  @layer local-components {
    display: grid;
    gap: var(--space-md);
    & img {
      width: 100%;
      aspect-ratio: 5 / 4;
      object-fit: contain;
      border: var(--border-width) solid var(--border-subtle);
      border-radius: var(--radius-md);
    }
  }
`)
