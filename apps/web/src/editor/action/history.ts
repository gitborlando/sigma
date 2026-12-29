import { Service, inject } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import { runInAction } from 'mobx'
import { Undo } from 'src/editor/action/undo'
import { type IMatrix, Matrix } from 'src/editor/geometry'
import { EditorProjection } from 'src/editor/projection/sync'
import { RenderTree } from 'src/editor/render/tree'
import { Select, type SelectState } from 'src/editor/select'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageViewport } from 'src/editor/stage/viewport'
import { YDoc } from 'src/editor/y-adapter/y-doc'

export class HistoryAction extends Service {
  constructor(
    private readonly history = inject(Undo),
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
    private readonly stageTextEditor = inject(StageTextEditor),
    private readonly stagePen = inject(StagePen),
    private readonly stageGuides = inject(StageGuides),
    private readonly stageViewport = inject(StageViewport),
    private readonly editorProjection = inject(EditorProjection),
    private readonly yDoc = inject(YDoc),
  ) {
    super()
    autoBind(this)
  }

  undo() {
    this.replay('undo')
  }

  redo() {
    this.replay('redo')
  }

  restoreSnapshot(snapshot: {
    doc: S.Doc
    select?: SelectState
    sceneMatrix: IMatrix
  }) {
    const selection = snapshot.select ?? this.select.getSnapshot()
    return runInAction(() => {
      let replaced = false
      this.history.untrack(() => {
        replaced = this.yDoc.plain.setState(snapshot.doc)
      })
      if (!replaced) return false

      this.select.restoreSnapshot(selection)
      this.history.setup()
      this.stageViewport.cancelAnimation()
      if (snapshot.sceneMatrix)
        this.stageViewport.sceneMatrix = Matrix.of(snapshot.sceneMatrix)
      this.editorProjection.showPage()
      return true
    })
  }

  private replay(direction: 'undo' | 'redo') {
    this.stageTextEditor.commit()
    this.stagePen.commitActiveEdit()
    const prevPageId = this.select.selectPageId
    this.history[direction]()

    const pageId = this.select.selectPageId
    if (pageId === prevPageId) return

    this.stageGuides.clearMoveGuides()
    this.stageViewport.switchToPage(pageId, { animate: true })
    if (this.renderTree.pageId !== pageId) this.editorProjection.showPage()
  }
}
