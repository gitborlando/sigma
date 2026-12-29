import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { LayerPanelComp } from 'src/view/editor/layer'
import { useEditorServices } from 'src/view/hooks/use-services'

export const LeftPanelComp: FC<{}> = observer(({}) => {
  const { stageViewport } = useEditorServices()

  return (
    <G
      horizontal='auto'
      style={{ width: stageViewport.bound.left }}
      className={cls()}>
      <LayerPanelComp />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    border-right: var(--border-width) solid var(--border-color);
    min-height: 0;
    overflow: hidden;
  }
`)
