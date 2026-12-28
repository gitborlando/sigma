import { ChevronDown, Plus } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useSelectPage } from 'src/view/hooks/use-doc'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LayerPageListHeaderComp: FC<{}> = observer(({}) => {
  const { pageAction, layerPageList } = useEditorServices()
  const { isCollapsed } = layerPageList
  const selectPage = useSelectPage()
  const addPage = () => {
    layerPageList.isCollapsed = false
    pageAction.addPage()
  }

  return (
    <G center horizontal='1fr auto auto' gap={4} className={cls()}>
      <G center horizontal className={cls('title')}>
        {selectPage.name}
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
  padding-inline: 12px 6px;
  height: 32px;
  &-title {
    font-size: var(--font-size-sm);
    color: gray;
  }
`)
