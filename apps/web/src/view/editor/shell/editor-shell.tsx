import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isEditableElement } from 'src/shared/dom'
import { Island } from 'src/view/component/pattern/island'
import { DesignPanelComp } from 'src/view/editor/design'
import { ZoomPill } from 'src/view/editor/header/zoom'
import { LayerPanelComp } from 'src/view/editor/layer'
import { CollabHeader } from 'src/view/editor/shell/collab-header'
import { DocumentHeader } from 'src/view/editor/shell/document-header'
import { desktopQuery, shell } from 'src/view/editor/shell/layout'
import { ToolbarIsland } from 'src/view/editor/shell/toolbar-island'
import { StageComp } from 'src/view/editor/stage/stage'
import { useEditorServices } from 'src/view/hooks/use-services'

export const EditorShell = () => {
  const { stageViewport } = useEditorServices()
  const root = useRef<HTMLDivElement>(null)
  const [panelsVisible, setPanelsVisible] = useState(
    () => matchMedia(desktopQuery).matches,
  )
  const toggle = () => setPanelsVisible((visible) => !visible)

  useEffect(() => {
    const desktop = matchMedia(desktopQuery)
    const onChange = () => setPanelsVisible(desktop.matches)
    const onKey = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key !== '\\' ||
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        isEditableElement(document.activeElement)
      )
        return

      event.preventDefault()
      toggle()
    }
    desktop.addEventListener('change', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      desktop.removeEventListener('change', onChange)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // The first template fit runs in StageComp's passive mount effect.
  useLayoutEffect(() => {
    const container = root.current!
    const bounds = (region: string) =>
      container.getElementsByClassName(shell(region))[0].getBoundingClientRect()
    const sync = () => {
      const left = panelsVisible ? bounds('left') : undefined
      const right = panelsVisible ? bounds('right') : undefined
      const stacked = left && right && left.bottom <= right.top
      if (stacked) {
        stageViewport.setSafeInsets({
          left: 0,
          right: 0,
          top: left.bottom,
          bottom: window.innerHeight - right.top,
        })
        return
      }
      stageViewport.setSafeInsets({
        left: left?.right ?? 0,
        right: right ? window.innerWidth - right.left : 0,
        top: 0,
        bottom:
          window.innerHeight - Math.min(bounds('tools').top, bounds('zoom').top),
      })
    }
    sync()
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener('resize', sync)
      stageViewport.setSafeInsets({ left: 0, top: 0, right: 0, bottom: 0 })
    }
  }, [panelsVisible, stageViewport])

  return (
    <div ref={root} className={shell()} data-panels={panelsVisible}>
      <StageComp />
      {panelsVisible && (
        <Island variant='rail' className={shell('left')} header={<DocumentHeader />}>
          <LayerPanelComp />
        </Island>
      )}
      {panelsVisible && (
        <Island variant='rail' className={shell('right')} header={<CollabHeader />}>
          <DesignPanelComp />
        </Island>
      )}
      <ToolbarIsland />
      <ZoomPill togglePanels={toggle} />
    </div>
  )
}
