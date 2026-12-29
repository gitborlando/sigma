import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { useEditorServices } from 'src/view/hooks/use-services'
import { DesignPanelComp } from 'src/view/editor/design'

export const RightPanelComp: FC<{}> = observer(({}) => {
  const { stageViewport } = useEditorServices()
  return (
    <G className={cls()} style={{ width: stageViewport.bound.right }}>
      <DesignPanelComp />
    </G>
  )
})

const cls = classes(css`
  @layer local-components {
    border-left: 1px solid var(--border-color);
    min-height: 0;
    overflow: hidden;
  }
`)
