import { css } from '@emotion/css'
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
import { useEditorServices } from 'src/view/hooks/use-services'
import { classes } from 'src/view/styles/classes'

export const DesignPanelComp = observer(() => {
  const selectIds = useSelectIds()
  const { yDoc } = useEditorServices()
  const readOnly = yDoc.readOnly

  return (
    <ScrollArea className={cls()}>
      <fieldset
        className={cls('edits')}
        disabled={readOnly}
        data-read-only={readOnly || undefined}>
        {selectIds.length ? (
          <DesignPickerProvider>
            <DesignAlignComp />
            <DesignGeomComp />
            <DesignFillComp />
            <DesignStrokeComp />
            {!readOnly && <DesignPickerComp />}
          </DesignPickerProvider>
        ) : (
          <DesignCanvasPanelComp />
        )}
      </fieldset>
      <DesignExportPanelComp />
    </ScrollArea>
  )
})

const cls = classes(css`
  @layer local-components {
    & [data-part='content'][data-scope='scroll-area'] {
      min-height: 100%;
      display: flex;
      flex-direction: column;
      & > * {
        flex: none;
      }
    }
    &-edits {
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: none;

      &[data-read-only] {
        color: var(--text-secondary);
        opacity: 0.75;
        pointer-events: none;
      }
    }
  }
`)
