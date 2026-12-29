import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { ChevronDown, Plus } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LayerPageListHeaderComp: FC<{}> = observer(({}) => {
  const { pageAction, layerPageList, select, yDoc } = useEditorServices()
  const { isCollapsed } = layerPageList
  const pageId = select.selectPageId
  const pageName = pageId && yDoc.observedGraphField<S.Page, 'name'>(pageId, 'name')
  const addPage = () => {
    layerPageList.isCollapsed = false
    pageAction.addPage()
  }

  return (
    <G center horizontal='1fr auto auto' gap={4} className={cls()}>
      <G center horizontal className={cls('title')}>
        {pageName}
      </G>
      <Btn onClick={addPage} icon={<Lucide icon={Plus} />} />
      <Btn
        onClick={() => (layerPageList.isCollapsed = !isCollapsed)}
        icon={
          <Lucide
            icon={ChevronDown}
            style={{ rotate: isCollapsed ? '180deg' : '0deg' }}
          />
        }
      />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    padding-inline: 12px 6px;
    height: 32px;
    &-title {
      font-size: var(--font-size-sm);
      color: gray;
    }
  }
`)
