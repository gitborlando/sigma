import { ArrowUpRight } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { Link } from 'react-router'
import { designTemplates } from 'src/editor/doc/templates'
import { Text } from 'src/view/component/primitive/text'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { cardCls, gridCls, sectionCls } from 'src/view/pages/home/gallery-styles'

export const TemplateGallery = observer(() => {
  const { templatePreview } = useGlobalServices()

  return (
    <section className={sectionCls()} aria-labelledby='design-templates'>
      <h2 id='design-templates'>{t('design templates')}</h2>
      <p>{t('design templates description')}</p>
      <div className={gridCls()}>
        {designTemplates.map((template) => (
          <Link
            className={cardCls()}
            key={template.id}
            to={`/template/${template.id}`}>
            <div className={cardCls('cover')}>
              <img src={templatePreview.get(template)} alt='' draggable={false} />
            </div>
            <div className={cardCls('template-caption')}>
              <div>
                <strong>{t(`${template.id} title`)}</strong>
                <Text tone='secondary'>{t(`${template.id} description`)}</Text>
              </div>
              <Lucide icon={ArrowUpRight} className={cardCls('arrow')} />
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
})
