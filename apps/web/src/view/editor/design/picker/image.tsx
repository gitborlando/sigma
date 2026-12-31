import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { type FC, useEffect, useState } from 'react'
import type { PaintChannel } from 'src/editor/action/style'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { DEFAULT_FILL_IMAGE } from 'src/shared/assets'
import { useUpload } from 'src/view/hooks/feature/use-upload'
import { useEditorServices, useGlobalServices } from 'src/view/hooks/use-services'

export const PickerImageComp: FC<{
  fill: S.FillImage
  index: number
  channel: PaintChannel
}> = observer(({ fill, index, channel }) => {
  const { styleAction, yDoc } = useEditorServices()
  const handleUpload = useUpload()

  const uploadImage = async () => {
    const snapshot = styleAction.captureImageTarget(channel, index)
    const ref = await handleUpload()
    if (ref) styleAction.setFillImage(snapshot, ref)
  }

  return (
    <G vertical center className={cls()}>
      <G center className={cls('content')}>
        {!yDoc.readOnly && (
          <G center className={cls('mask')}>
            <G center className={cls('mask-change')} onClick={uploadImage}>
              {t('replace image')}
            </G>
          </G>
        )}
        <ImgComp key={fill.url} id={fill.url || DEFAULT_FILL_IMAGE} />
      </G>
    </G>
  )
})

const ImgComp: FC<{ id: string }> = observer(({ id }) => {
  const { imageMgr } = useGlobalServices()
  const [url, setUrl] = useState(() => imageMgr.getImage(id)?.image.src)
  useEffect(() => {
    if (url) return
    void imageMgr.getImageAsync(id).then((image) => setUrl(image?.image.src))
  }, [id, imageMgr, url])
  return (
    <img src={url} style={{ width: 216, height: 184, objectFit: 'contain' }}></img>
  )
})

const cls = classes(css`
  @layer local-components {
    &:hover &-mask {
      display: grid;
    }
    &-content {
      width: 216px;
      height: 184px;
      overflow: hidden;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md);
    }
    &-mask {
      position: absolute;
      background-color: rgba(0, 0, 0, 0.4);
      display: none;
      &-change {
        width: 80px;
        height: 32px;
        border-radius: 5px;
        border: 1px solid white;
        color: white;
        font-size: var(--font-size-sm);
        cursor: pointer;
      }
    }
  }
`)
