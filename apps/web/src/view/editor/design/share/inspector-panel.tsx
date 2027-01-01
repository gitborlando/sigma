import { css } from '@emotion/css'
import type { IXY } from '@gitborlando/geo'
import { useLayoutEffect, useRef, useState } from 'react'
import { anchorToSide, clampToViewport } from 'src/view/component/utils/anchor'
import {
  EditorPanel,
  type EditorPanelProps,
} from 'src/view/editor/common/editor-panel'
import { classes } from 'src/view/styles/classes'

type Props = Pick<EditorPanelProps, 'title' | 'onShow' | 'children'> & {
  trigger: HTMLElement
}

export const InspectorPanel = ({ trigger, ...props }: Props) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const moved = useRef<IXY>()
  const [position, setPosition] = useState<IXY>()

  useLayoutEffect(() => {
    const panel = panelRef.current!
    const rail = trigger.closest("[data-variant='rail']") ?? trigger
    moved.current = undefined
    const place = () => {
      const popup = panel.getBoundingClientRect()
      const viewport = { width: innerWidth, height: innerHeight }
      if (moved.current)
        return setPosition(clampToViewport(moved.current, popup, viewport))

      const { left, right } = rail.getBoundingClientRect()
      const { top, bottom } = trigger.getBoundingClientRect()
      const gap = parseFloat(getComputedStyle(panel).getPropertyValue('--space-md'))
      setPosition(
        anchorToSide({ left, right, top, bottom }, popup, viewport, 'left', gap),
      )
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(panel)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [trigger])

  return (
    <EditorPanel
      {...props}
      ref={panelRef}
      className={cls()}
      clickAwayClose
      xy={position}
      onMove={(point) => {
        moved.current = point
      }}
    />
  )
}

const cls = classes(css`
  @layer local-components {
    max-width: 100vw;
    max-height: 100vh;
    & > div:last-child {
      overflow-y: auto;
    }
  }
`)
