import { css } from '@emotion/css'
import { observer } from 'mobx-react-lite'
import { type FC, useEffect, useRef } from 'react'
import { G } from 'src/view/component/primitive/grid'
import { classes } from 'src/view/styles/classes'
import { optionalSet } from '@gitborlando/utils'
import { useEditorServices } from 'src/view/hooks/use-services'

export const FPSComp: FC<{}> = observer(({}) => {
  const { setting } = useEditorServices()
  const { showFPS } = setting.values
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showFPS) return

    let prevTime = performance.now()
    let frames = 0

    let raf: number

    const loop = () => {
      raf = requestAnimationFrame(loop)
      frames++

      const time = performance.now()
      if (time > prevTime + 1000) {
        const text = `${Math.round(Math.max((frames * 1000) / (time - prevTime), 0))}fps`
        optionalSet(ref.current, 'innerText', text)
        prevTime = time
        frames = 0
      }
    }

    raf = requestAnimationFrame(loop)

    return () => cancelAnimationFrame(raf)
  }, [showFPS])

  return showFPS && <G ref={ref} center className={cls()}></G>
})

const cls = classes(css`
  @layer local-components {
    width: fit-content;
    height: fit-content;
    position: absolute;
    top: var(--island-gap);
    right: var(--shell-side);
    @media (width < 470px), (960px <= width < 1050px) {
      top: calc(var(--island-gap) + var(--toolbar-height));
    }
    font-size: var(--font-size-section);
    color: var(--text-primary);
    pointer-events: none;
  }
`)
