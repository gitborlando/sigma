import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import equal from 'fast-deep-equal'
import { action, computed, makeObservable, observable, runInAction } from 'mobx'
import { Select, type SelectState } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DOC_MAP_KEY, Y_STATE_LOCAL_ORIGIN } from 'src/shared/constant'
import * as Y from 'yjs'

const UNTRACKED_ORIGIN = Symbol('untracked')

export type UndoInfo = {
  type: 'state' | 'client' | 'all'
  description: string
  stepId?: number
  beforeSelect: SelectState
  afterSelect: SelectState
}

export class Undo extends Service {
  @observable.shallow stack: UndoInfo[] = []
  @observable next = 0
  private yUndo?: Y.UndoManager
  private lastSelect!: SelectState
  private docDepth = 0
  private stepSeq = 0
  private shouldTrack = true

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(() => this.yUndo?.destroy())
  }

  @computed get canUndo() {
    return this.next > 0
  }

  @computed get canRedo() {
    return this.next < this.stack.length
  }

  @action setup() {
    this.yUndo?.clear()
    this.yUndo?.destroy()
    this.yUndo = new Y.UndoManager(this.yDoc.yDoc.getMap(DOC_MAP_KEY), {
      trackedOrigins: new Set([null, Y_STATE_LOCAL_ORIGIN]),
      captureTimeout: Infinity,
    })
    this.stack = []
    this.next = 0
    this.docDepth = 0
    this.lastSelect = this.select.getSnapshot()
  }

  @action track(type: UndoInfo['type'], description: string) {
    const manager = this.yUndo
    if (!this.shouldTrack || !manager) return

    const beforeSelect = this.lastSelect
    const afterSelect = this.select.getSnapshot()
    const hasDocChange =
      type !== 'client' && manager.undoStack.length > this.docDepth
    if (!hasDocChange && (type === 'state' || equal(beforeSelect, afterSelect)))
      return

    let stepId: number | undefined
    if (hasDocChange) {
      stepId = ++this.stepSeq
      manager.undoStack.at(-1)?.meta.set('stepId', stepId)
      manager.stopCapturing()
      this.docDepth = manager.undoStack.length
    }
    if (this.canRedo) manager.clear(false, true)
    this.stack.splice(this.next, this.stack.length - this.next, {
      type,
      description,
      stepId,
      beforeSelect,
      afterSelect,
    })
    this.next = this.stack.length
    this.lastSelect = afterSelect
  }

  undo() {
    if (this.canUndo) this.replay('undo')
  }

  redo() {
    if (this.canRedo) this.replay('redo')
  }

  private replay(direction: 'undo' | 'redo') {
    const manager = this.yUndo
    if (!manager) return

    const undoing = direction === 'undo'
    this.yDoc.runBatch(() =>
      runInAction(() => {
        let index = undoing ? this.next - 1 : this.next
        if (this.stack[index].stepId !== undefined) {
          const popped = manager[direction]()
          this.docDepth = manager.undoStack.length
          const appliedId = popped?.meta.get('stepId')
          if (popped) {
            const opposite = undoing ? manager.redoStack : manager.undoStack
            opposite.at(-1)?.meta.set('stepId', appliedId)
          }

          // Yjs may skip several obsolete document steps in one call. Keep selection-only steps.
          while (index >= 0 && index < this.stack.length) {
            const id = this.stack[index].stepId
            if (id !== undefined && id === appliedId) break
            if (id !== undefined) {
              this.stack.splice(index, 1)
              if (undoing) this.next--
            } else if (!undoing) {
              index++
            }
            if (undoing) index--
          }
          if (!popped) index = undoing ? this.next - 1 : this.next
        }

        const item = this.stack[index]
        if (item) {
          this.select.restoreSnapshot(undoing ? item.beforeSelect : item.afterSelect)
          this.next = undoing ? index : index + 1
        }
        this.lastSelect = this.select.getSnapshot()
      }),
    )
  }

  untrack(callback: () => void) {
    const previous = this.shouldTrack
    this.shouldTrack = false
    try {
      this.yDoc.transact(callback, UNTRACKED_ORIGIN)
    } finally {
      this.shouldTrack = previous
    }
  }
}
