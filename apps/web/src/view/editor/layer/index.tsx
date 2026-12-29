import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { LayerNodeTreeComp } from 'src/view/editor/layer/node-tree'
import { LayerPageListComp } from 'src/view/editor/layer/page-list'
import { classes } from 'src/view/styles/classes'

export const LayerPanelComp: FC<{}> = observer(({}) => {
  return (
    <G vertical='auto 1fr' center className={cls()}>
      <LayerPageListComp />
      <LayerNodeTreeComp />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    width: 100%;
    height: 100%;
    min-height: 0;
  }
`)
