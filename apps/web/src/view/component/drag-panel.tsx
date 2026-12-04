import { createZodStorage } from '@gitborlando/toolkit'
import { listen, stopPropagation } from '@gitborlando/utils/browser'
import { EllipsisVertical, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Drag } from 'src/shared/drag'
import { CommonBalanceItem } from 'src/view/component/balance-item'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { Menu } from 'src/view/component/menu'
import { z } from 'zod'

type DragPanelProps = {
  id?: string
  show?: boolean
  title: string
  children: ReactNode
  xy?: IXY
  headerSlot?: ReactNode
  menuSlot?: ReactNode
  width?: number
  height?: number
  center?: boolean
  className?: string
  clickAwayClose?: boolean
  onShow: (show: boolean) => void
  onMove?(newXY: IXY): void
}

let panelCount = 0
let maxZIndex = 0

const dragPanelInfoSchema = z.object({
  xy: z.object({ x: z.number(), y: z.number() }).optional(),
  autoPopup: z.boolean().optional(),
})

const dragPanelInfosKey = 'dragPanelInfos'
const dragPanelInfosSchema = z.record(dragPanelInfoSchema)
const dragPanelInfosStorage = createZodStorage(
  dragPanelInfosKey,
  dragPanelInfosSchema,
)

export const DragPanel: FC<DragPanelProps> = ({
  id,
  show = true,
  title,
  onShow,
  clickAwayClose,
  children,
  xy,
  headerSlot,
  menuSlot,
  width,
  height,
  center,
  className,
  onMove,
}) => {
  const ref = useRef<HTMLDivElement>(null)
  const isMouseDownInsideReactTreeRef = useRef(false)
  const dragPanelInfo = id ? dragPanelInfosStorage.read()?.[id] : undefined

  const [zIndex, setZIndex] = useState(maxZIndex)
  const [autoPopup, setAutoPopup] = useState(() => dragPanelInfo?.autoPopup ?? false)
  const [position, setPosition] = useState(
    () => dragPanelInfo?.xy || xy || XY.$(480, 240),
  )

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    const startXY = position
    Drag.onMove(({ shift }) => {
      const newPosition = XY.of(startXY).plus(shift)
      setPosition(newPosition)
      onMove?.(newPosition)
      if (!id) return
      dragPanelInfosStorage.savePartial({ [id]: { xy: newPosition } })
    }).start(e)
  }

  const handleAutoPopupChange = (value: boolean) => {
    setAutoPopup(value)
    if (!id) return
    dragPanelInfosStorage.savePartial({ [id]: { autoPopup: value } })
  }

  useLayoutEffect(() => {
    if (!show) return
    if (xy) setPosition(xy)
  }, [xy, show])

  useLayoutEffect(() => {
    if (!ref.current) return
    if (!center) return
    if (dragPanelInfo?.xy) return
    const bound = ref.current.getBoundingClientRect()
    setPosition(
      XY.$(innerWidth / 2 - bound.width / 2, innerHeight / 2 - bound.height / 2),
    )
  }, [center])

  useEffect(() => {
    panelCount++
    maxZIndex++
    return () => void panelCount--
  }, [])

  useEffect(() => {
    return listen('mousedown', { capture: true }, (e) => {
      const panel = ref.current
      const isInsidePanel = panel ? e.composedPath().includes(panel) : false
      setTimeout(() => {
        const isInsideReactTree = isMouseDownInsideReactTreeRef.current
        isMouseDownInsideReactTreeRef.current = false
        if (!show || !clickAwayClose) return
        if (isInsidePanel || isInsideReactTree) return
        onShow(false)
      }, 0)
    })
  }, [show, clickAwayClose, onShow])

  const isFirstShow = useRef(false)
  const needFirstPopup = autoPopup && !isFirstShow.current

  useEffect(() => {
    needFirstPopup && onShow(true)
    isFirstShow.current = true
  }, [])

  if (!show) return null

  const panel = (
    <G
      vertical='auto 1fr'
      className={cx(cls(), className)}
      ref={ref}
      style={{
        left: position.x,
        top: position.y,
        zIndex: zIndex,
        ...(width && { width }),
        ...(height && { height }),
      }}
      onMouseDown={stopPropagation()}
      onMouseDownCapture={() => {
        isMouseDownInsideReactTreeRef.current = true
        if (panelCount > 1) setZIndex(maxZIndex++)
      }}>
      <CommonBalanceItem
        isHeader
        label={title}
        className={cls('header')}
        onMouseDown={handleHeaderMouseDown}>
        <G horizontal center className={cls('header-actions')}>
          <G className={cls('header-slot')}>{headerSlot}</G>
          {(!!id || !!menuSlot) && (
            <Menu
              className={cls('menu')}
              menus={[
                [
                  {
                    name: t('auto popup'),
                    checked: autoPopup,
                    onChecked: handleAutoPopupChange,
                  },
                ],
                ...(menuSlot ? [[{ name: 'slot', render: () => menuSlot }]] : []),
              ]}>
              <Btn
                size='xs'
                icon={<Lucide icon={EllipsisVertical} />}
                onMouseDown={stopPropagation()}
              />
            </Menu>
          )}
          <Btn
            size='xs'
            icon={<Lucide icon={X} />}
            onMouseDown={stopPropagation()}
            onClick={() => onShow(false)}
          />
        </G>
      </CommonBalanceItem>
      <G className={cls('content')}>{children}</G>
    </G>
  )

  return createPortal(panel, document.querySelector('#drag-panel-portal')!)
}

const cls = classes(css`
  width: 240px;
  height: fit-content;
  background-color: white;
  position: fixed;
  overflow: hidden;
  ${styles.shadow}
  ${styles.borderRadius}
  &-header {
    gap: 8px;
    height: 36px;
    padding-inline: 12px 6px;
    ${styles.textHead}
    ${styles.borderBottom}
    &-title {
      padding-left: 4px;
      align-items: center;
    }
    &-slot {
      justify-content: end;
    }
    &-actions {
      align-items: center;
      gap: 2px;
      height: 24px;
    }
  }
  &-content {
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }
  &-menu {
    min-width: 160px;
    position: relative;
    z-index: 10000;
  }
`)
