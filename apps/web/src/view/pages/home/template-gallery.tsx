import { Link } from 'react-router'
import { designTemplates } from 'src/editor/doc/templates'
import { Text } from 'src/view/component/primitive/text'
import { useGlobalServices } from 'src/view/hooks/use-services'
import { cardCls, gridCls, sectionCls } from 'src/view/pages/home/gallery-styles'

export const TemplateGallery = () => {
  const { templatePreview } = useGlobalServices()

  return (
    <section className={sectionCls()} aria-labelledby='design-templates'>
      <h2 id='design-templates'>设计模板库</h2>
      <p>从可编辑的设计开始，无需登录。</p>
      <div className={gridCls()}>
        {designTemplates.map((template) => (
          <Link
            className={cardCls()}
            key={template.id}
            to={`/template/${template.id}`}>
            <div className={cardCls('cover')}>
              <img src={templatePreview.get(template)} alt='' draggable={false} />
            </div>
            <div className={cardCls('caption')}>
              <Text variant='head'>{template.title}</Text>
              <Text tone='muted'>{template.description}</Text>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
