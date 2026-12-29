import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { LayerNodeTreeHeaderComp } from 'src/view/editor/layer/node-tree/header'
import { LayerNodeTreeListComp } from 'src/view/editor/layer/node-tree/list'

export const LayerNodeTreeComp: FC<{}> = observer(({}) => {
  return (
    <G vertical='auto 1fr' className={cls()}>
      <LayerNodeTreeHeaderComp />
      <LayerNodeTreeListComp />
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
