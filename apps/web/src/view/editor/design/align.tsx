import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { Assets } from 'src/view/assets/assets'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { Btn } from 'src/view/component/primitive/btn'
import { Icon } from 'src/view/component/primitive/svg-icon'
import { useEditorServices } from 'src/view/hooks/use-services'

export const DesignAlignComp: FC<{}> = observer(({}) => {
  const { selectionProjection, geometryAction } = useEditorServices()
  const { alignTypes, canAlign } = selectionProjection

  return (
    <G center horizontal className={cls()}>
      {alignTypes.map((type) => (
        <Btn
          key={type}
          size='sm'
          disabled={!canAlign}
          onClick={() => geometryAction.alignSelected(type)}
          icon={<Icon src={Assets.editor.design.align[type]} />}
        />
      ))}
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    height: 40px;
    justify-items: center;
    border-bottom: var(--border-width) solid var(--border-color);
  }
`)
