import { css } from '@emotion/css'
import { Search, X } from 'lucide-react'
import { observer } from 'mobx-react-lite'
import { t } from 'src/shared/i18n'
import { Input } from 'src/view/component/control/input'
import { Btn } from 'src/view/component/primitive/btn'
import { G } from 'src/view/component/primitive/grid'
import { Lucide } from 'src/view/component/primitive/lucide'
import { LayerNodeTreeListComp } from 'src/view/editor/layer/node-tree/list'
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

export const LayerNodeTreeComp = observer(() => {
  const { layerNodeTree } = useEditorServices()
  const { searchQuery } = layerNodeTree

  return (
    <G vertical='auto minmax(0, 1fr)' className={cls()}>
      <div className={cls('search')}>
        <Input
          size='sm'
          prefix={<Lucide icon={Search} />}
          placeholder={t('search layer')}
          aria-label={t('search layer')}
          autoSelect={false}
          value={searchQuery}
          onChange={(query) => layerNodeTree.setSearchQuery(query)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
            event.preventDefault()
            event.currentTarget.blur()
            layerNodeTree.setSearchQuery('')
          }}
          suffix={
            searchQuery && (
              <Btn
                aria-label={t('clear search')}
                icon={<Lucide icon={X} />}
                onClick={() => layerNodeTree.setSearchQuery('')}
              />
            )
          }
        />
      </div>
      <LayerNodeTreeListComp />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    min-height: 0;
    min-width: 0;
    &-search {
      margin: 0 12px var(--space-lg);
      & > [data-size] {
        padding-inline: 9px;
        gap: var(--space-md);
      }
      & input {
        font-size: var(--font-size-sm);
        font-weight: 440;
      }
    }
  }
`)
