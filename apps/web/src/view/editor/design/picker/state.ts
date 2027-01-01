import { makeAutoObservable, observable } from 'mobx'
import { useCallback, useLayoutEffect, useRef } from 'react'
import type { PaintChannel } from 'src/editor/action/style'
import { useEditorServices } from 'src/view/hooks/use-services'
import { createViewState } from 'src/view/hooks/use-view-state'

export class DesignPickerState {
  trigger?: HTMLElement
  channel: PaintChannel = 'fill'
  fillIndex = -1
  openedSelectionKey = ''
  openedFillCount = 0
  readonly fillCache = new Map<S.Fill['type'], S.Fill>()

  constructor() {
    makeAutoObservable(this, { fillCache: false, trigger: observable.ref })
  }

  open(
    channel: PaintChannel,
    index: number,
    trigger: HTMLElement,
    selectionKey: string,
    fillCount: number,
  ) {
    this.fillCache.clear()
    this.channel = channel
    this.fillIndex = index
    this.trigger = trigger
    this.openedSelectionKey = selectionKey
    this.openedFillCount = fillCount
  }

  close() {
    this.trigger = undefined
    this.fillCache.clear()
  }

  isSessionValid(selectionKey: string, fillCount: number) {
    return (
      !!this.trigger &&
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
