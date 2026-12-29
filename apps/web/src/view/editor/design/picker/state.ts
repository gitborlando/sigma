import { type IXY, XY } from '@gitborlando/geo'
import { makeAutoObservable } from 'mobx'
import { useCallback, useLayoutEffect, useRef } from 'react'
import type { PaintChannel } from 'src/editor/action/style'
import { useEditorServices } from 'src/view/hooks/use-services'
import { createViewState } from 'src/view/hooks/use-view-state'

export class DesignPickerState {
  isOpen = false
  pos: IXY = XY.$(0, 0)
  channel: PaintChannel = 'fill'
  fillIndex = -1
  openedSelectionKey = ''
  openedFillCount = 0
  readonly fillCache = new Map<S.Fill['type'], S.Fill>()

  constructor() {
    makeAutoObservable(this, { fillCache: false })
  }

  open(
    channel: PaintChannel,
    index: number,
    pos: IXY,
    selectionKey: string,
    fillCount: number,
  ) {
    this.fillCache.clear()
    this.channel = channel
    this.fillIndex = index
    this.pos = pos
    this.openedSelectionKey = selectionKey
    this.openedFillCount = fillCount
    this.isOpen = true
  }

  close() {
    this.isOpen = false
    this.fillCache.clear()
  }

  isSessionValid(selectionKey: string, fillCount: number) {
    return (
      this.isOpen &&
      this.openedSelectionKey === selectionKey &&
      this.openedFillCount === fillCount &&
      Number.isInteger(this.fillIndex) &&
      this.fillIndex >= 0 &&
      this.fillIndex < fillCount
    )
  }
}

export const [DesignPickerProvider, useDesignPicker] = createViewState(
  'DesignPicker',
  () => new DesignPickerState(),
)

export const useFillEdit = (
  channel: PaintChannel,
  index: number,
  label?: string,
) => {
  const { styleAction } = useEditorServices()
  const gesture = useRef<ReturnType<typeof styleAction.startFillEdit>>()
  const edit = () => (gesture.current ??= styleAction.startFillEdit(channel, index))
  const commit = useCallback(() => {
    gesture.current?.commit(label)
    gesture.current = undefined
  }, [label])

  useLayoutEffect(() => commit, [commit, channel, index])
  return { edit, commit }
}
