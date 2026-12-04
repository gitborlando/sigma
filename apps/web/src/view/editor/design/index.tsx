import { withPrepare } from '@gitborlando/utils/react'
import { DesignAlignComp } from 'src/view/editor/design/align'
import { DesignFillComp } from 'src/view/editor/design/fill'
import { DesignPickerComp } from 'src/view/editor/design/picker'
import { DesignStrokeComp } from 'src/view/editor/design/stroke'
import { useSelectIds } from 'src/view/hooks/use-selection'
import { DesignGeomComp } from 'src/view/editor/design/geom'
import { ScrollArea } from 'src/view/component/control/scroll-area'

export const DesignPanelComp = observer(
  withPrepare(
    () => {
      const selectIds = useSelectIds()
      return selectIds.length ? { selectIds } : null
    },
    () => (
      <ScrollArea>
        <DesignAlignComp />
        <DesignGeomComp />
        <DesignFillComp />
        <DesignStrokeComp />
        <DesignPickerComp />
      </ScrollArea>
    ),
  ),
)
