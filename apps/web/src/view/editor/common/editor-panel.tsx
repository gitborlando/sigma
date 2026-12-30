import { createZodStorage } from '@gitborlando/toolkit'
import { type IXY } from '@gitborlando/geo'
import { EllipsisVertical } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { z } from 'zod'
import { Menu, type MenuItem } from 'src/view/component/control/menu'
import { FloatingPanel } from 'src/view/component/pattern/floating-panel'
import { Btn } from 'src/view/component/primitive/btn'
import { Lucide } from 'src/view/component/primitive/lucide'
import { t } from 'src/shared/i18n'
import { observer } from 'mobx-react-lite'

export type EditorPanelProps = {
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
  onMove?: (xy: IXY) => void
}

const dragPanelInfosStorage = createZodStorage(
  'dragPanelInfos',
  z.record(
    z.object({
      xy: z.object({ x: z.number(), y: z.number() }).optional(),
      autoPopup: z.boolean().optional(),
    }),
  ),
)

export const EditorPanel = observer(
  forwardRef<HTMLDivElement, EditorPanelProps>(
    (
      {
        id,
        show = true,
        title,
        children,
        xy,
        headerSlot,
        menuSlot,
        onShow,
        onMove,
        ...rest
      },
      ref,
    ) => {
      const [savedInfo] = useState(() =>
        id ? dragPanelInfosStorage.read()?.[id] : undefined,
      )
      const [autoPopup, setAutoPopup] = useState(savedInfo?.autoPopup ?? false)
      const [position, setPosition] = useState(xy ?? savedInfo?.xy)
      useLayoutEffect(() => {
        if (show && xy) setPosition(xy)
      }, [xy, show])
      const initialOnShow = useRef(onShow)

      useEffect(() => {
        if (savedInfo?.autoPopup) initialOnShow.current(true)
      }, [])

      const menus: MenuItem[][] = []
      if (id)
        menus.push([
          {
            name: t('auto popup'),
            checked: autoPopup,
            onChecked: (value) => {
              setAutoPopup(value)
              dragPanelInfosStorage.savePartial({ [id]: { autoPopup: value } })
            },
          },
        ])
      if (menuSlot) menus.push([{ name: 'slot', render: () => menuSlot }])

      return (
        <FloatingPanel
          {...rest}
          ref={ref}
          open={show}
          title={title}
          position={position}
          defaultPosition={savedInfo?.xy}
          onOpenChange={onShow}
          onPositionChange={(next) => {
            setPosition(next)
            onMove?.(next)
          }}
          onPositionCommit={(position) => {
            if (id) dragPanelInfosStorage.savePartial({ [id]: { xy: position } })
          }}
          closeLabel={t('close')}
          headerSlot={headerSlot}
          headerActions={
            menus.length > 0 && (
              <Menu menus={menus}>
                <Btn size='xs' icon={<Lucide icon={EllipsisVertical} />} />
              </Menu>
            )
          }>
          {children}
        </FloatingPanel>
      )
    },
  ),
)
