import { MousePointer2 } from 'lucide-react'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Text } from 'src/view/component/primitive/text'
import { useEditorServices } from 'src/view/hooks/use-services'

export const StageCursorsComp = observer(() => {
  const { yAware, stageViewport, select } = useEditorServices()

  return (
    <>
      {Object.entries(yAware.others).map(([clientId, other]) => {
        if (!other.cursor || other.selectPageId !== select.selectPageId) return null

        const { x, y } = stageViewport.sceneXYToCanvasXY(other.cursor)
        const color = yAware.getClientColor(clientId)
        return (
          <div
            key={clientId}
            className={cursorCls()}
            style={{ left: x, top: y, color }}>
            <Lucide icon={MousePointer2} aria-hidden='true' />
            <span className={pillCls()}>
              <Text>{other.userName}</Text>
            </span>
          </div>
        )
      })}
    </>
  )
})

const cursorCls = classes(css`
  @layer local-components {
    position: absolute;
    white-space: nowrap;
    > svg {
      fill: currentColor;
      stroke: var(--bg-surface);
    }
  }
`)

const pillCls = classes(css`
  @layer local-components {
    display: inline-block;
    margin-top: var(--space-md);
    vertical-align: top;
    background: currentColor;
    padding: var(--border-width) var(--space-sm);
    border-radius: var(--radius-md);
    > span[data-tone] {
      color: var(--bg-surface);
    }
  }
`)
