import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { ChevronsUp } from 'lucide-react'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LayerNodeTreeHeaderComp: FC<{}> = observer(({}) => {
  const { layerNodeTree } = useEditorServices()
  const { hasNodeExpanded, toggleAllNodeExpanded } = layerNodeTree
  const handleToggleExpand = () => {
    toggleAllNodeExpanded(!hasNodeExpanded)
  }

  return (
    <G ji='end' ai='center' className={cls()}>
      <Btn
        onClick={handleToggleExpand}
        icon={
          <Lucide
            icon={ChevronsUp}
            style={{
              transform: hasNodeExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
            }}
          />
        }
      />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    height: var(--size-md);
    min-height: var(--size-md);
    padding-inline: var(--space-sm);
  }
`)
