import autoBind from 'auto-bind'
import { Service, inject } from '@gitborlando/di-service'
import { action, computed, makeObservable, observable } from 'mobx'
import { Select, type SelectState } from 'src/editor/select'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { DOC_MAP_KEY, Y_STATE_LOCAL_ORIGIN } from 'src/shared/constant'
import * as Y from 'yjs'

const UNTRACKED_ORIGIN = Symbol('untracked')

export type UndoInfo = {
  description: string
  stepId: number
  beforeSelect: SelectState
  afterSelect: SelectState
}

type StepStart = Pick<UndoInfo, 'description' | 'beforeSelect'> & {
  beforeDocDepth: number
}

export class Undo extends Service {
  @observable.shallow stack: UndoInfo[] = []
  @observable next = 0
  private yUndo?: Y.UndoManager
  private stepSeq = 0
  private shouldTrack = true
  private activeGesture?: StepStart

  constructor(
    private readonly yDoc = inject(YDoc),
    private readonly select = inject(Select),
  ) {
    super()
    autoBind(makeObservable(this))
    this.effect(() => this.yUndo?.destroy())
  }

  get hasActiveGesture() {
    return !!this.activeGesture
  }

  @computed get canUndo() {
    return this.next > 0
  }

  @computed get canRedo() {
    return this.next < this.stack.length
  }

  @action setup() {
    this.activeGesture = undefined
    this.yUndo?.clear()
    this.yUndo?.destroy()
    this.yUndo = new Y.UndoManager(this.yDoc.yDoc.getMap(DOC_MAP_KEY), {
      trackedOrigins: new Set([null, Y_STATE_LOCAL_ORIGIN]),
      captureTimeout: Infinity,
    })

    this.stack = []
    this.next = 0
  }

  @action runStep<T>(description: string, fn: () => T): T {
    const manager = this.yUndo
    if (!this.shouldTrack || !manager) return fn()
    this.finishGesture()

    const step = this.startStep(manager, description)
    try {
      const result = fn()
      this.recordStep(manager, step)
      return result
    } catch (error) {
      this.discardFailedDocGroup(manager, step.beforeDocDepth)
      throw error
    }
  }

  @action beginGesture(description: string) {
    this.finishGesture()
    if (!this.shouldTrack || !this.yUndo) return

    this.activeGesture = this.startStep(this.yUndo, description)
  }

  @action finishGesture(overrideDescription?: string) {
    const gesture = this.activeGesture
    if (!gesture) return

    this.activeGesture = undefined
    if (!this.yUndo) return

    if (overrideDescription !== undefined) gesture.description = overrideDescription
    this.recordStep(this.yUndo, gesture)
  }

  undo() {
    this.finishGesture()
    if (this.canUndo) this.replay('undo')
  }

  redo() {
    this.finishGesture()
    if (this.canRedo) this.replay('redo')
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

  private startStep(manager: Y.UndoManager, description: string) {
    manager.stopCapturing()
    return {
      description,
      beforeSelect: this.select.getSnapshot(),
      beforeDocDepth: manager.undoStack.length,
    }
  }

  private discardFailedDocGroup(manager: Y.UndoManager, beforeDocDepth: number) {
    if (manager.undoStack.length <= beforeDocDepth) return

    manager.stopCapturing()
    // Yjs commits on throw. Never replay that group as an older step.
    manager.undoStack.splice(beforeDocDepth)
    this.stack.splice(this.next)
  }

  private stampDocStep(manager: Y.UndoManager) {
    const stepId = ++this.stepSeq
    manager.undoStack.at(-1)?.meta.set('stepId', stepId)
    manager.stopCapturing()
    return stepId
  }

  private recordStep(manager: Y.UndoManager, step: StepStart) {
    const { description, beforeSelect, beforeDocDepth } = step
    if (manager.undoStack.length <= beforeDocDepth) return

    const stepId = this.stampDocStep(manager)

    this.stack.splice(this.next, this.stack.length - this.next, {
      description,
      stepId,
      beforeSelect,
      afterSelect: this.select.getSnapshot(),
    })
    this.next = this.stack.length
  }

  private replay(direction: 'undo' | 'redo') {
    const manager = this.yUndo
    if (!manager) return

    const undoing = direction === 'undo'
    this.yDoc.runProjectionScope(() => {
      const step = this.replayDocStep(manager, direction)
      if (step) {
        this.select.restoreSnapshot(undoing ? step.beforeSelect : step.afterSelect)
        this.next += undoing ? -1 : 1
      }
    })
  }

  private replayDocStep(manager: Y.UndoManager, direction: 'undo' | 'redo') {
    const undoing = direction === 'undo'
    const popped = manager[direction]()
    const appliedId = popped?.meta.get('stepId')
    if (popped) {
      const opposite = undoing ? manager.redoStack : manager.undoStack
      opposite.at(-1)?.meta.set('stepId', appliedId)
    }

    // Yjs may skip several obsolete document steps in one call.
    while (undoing ? this.canUndo : this.canRedo) {
      const index = undoing ? this.next - 1 : this.next
      const step = this.stack[index]
      if (step.stepId === appliedId) return step

      this.stack.splice(index, 1)
      if (undoing) this.next--
    }
  }
}
