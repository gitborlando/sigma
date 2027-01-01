import { css } from '@emotion/css'
import { Plus } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { PanelSection } from 'src/view/component/pattern/panel-section'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { PaintRow } from 'src/view/editor/design/share/paint-row'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

export const DesignFillComp = observer(() => {
  const { selectionProjection, styleAction } = useEditorServices()
  const { fills } = selectionProjection

  return (
    <PanelSection
      title={t('fill')}
      actions={
        <Btn
          className={headerAction()}
          size='xs'
          title={t('add fill')}
          icon={<Lucide icon={Plus} />}
          onClick={() => styleAction.addFill()}
        />
      }>
      {fills?.map((fill, index) => (
        <PaintRow key={index} fill={fill} index={index} channel='fill' />
      ))}
      {!fills && <Text tone='secondary'>{t('mixed fills')}</Text>}
    </PanelSection>
  )
})

const headerAction = classes(css`
  @layer local-components {
    margin-block: -1px;
    width: var(--size-sm);
  }
`)
