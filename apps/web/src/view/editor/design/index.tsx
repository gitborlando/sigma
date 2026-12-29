import { observer } from 'mobx-react-lite'
import { DesignAlignComp } from 'src/view/editor/design/align'
import {
  DesignCanvasPanelComp,
  DesignExportPanelComp,
} from 'src/view/editor/design/canvas-panel'
import { DesignFillComp } from 'src/view/editor/design/fill'
import { DesignPickerComp } from 'src/view/editor/design/picker'
import { DesignPickerProvider } from 'src/view/editor/design/picker/state'
import { DesignStrokeComp } from 'src/view/editor/design/stroke'
import { useSelectIds } from 'src/view/hooks/use-selection'
import { DesignGeomComp } from 'src/view/editor/design/geom'
import { ScrollArea } from 'src/view/component/control/scroll-area'

export const DesignPanelComp = observer(() => {
  const selectIds = useSelectIds()
  return (
    <ScrollArea>
      {selectIds.length ? (
        <DesignPickerProvider>
          <DesignAlignComp />
          <DesignGeomComp />
          <DesignFillComp />
          <DesignStrokeComp />
          <DesignPickerComp />
        </DesignPickerProvider>
      ) : (
        <DesignCanvasPanelComp />
      )}
      <DesignExportPanelComp />
    </ScrollArea>
  )
})
