import { Service, inject } from '@gitborlando/di-service'
import autoBind from 'auto-bind'
import { Undo } from 'src/editor/action/undo'
import { EditorProjection } from 'src/editor/projection/sync'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StagePen } from 'src/editor/stage/interact/pen'
import { NodeAction } from 'src/editor/action/node'
import { StageViewport } from 'src/editor/stage/viewport'

export class HistoryAction extends Service {
  constructor(
    private readonly history = inject(Undo),
    private readonly select = inject(Select),
    private readonly renderTree = inject(RenderTree),
    private readonly nodeAction = inject(NodeAction),
    private readonly stagePen = inject(StagePen),
    private readonly stageGuides = inject(StageGuides),
    private readonly stageViewport = inject(StageViewport),
    private readonly editorProjection = inject(EditorProjection),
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

  private replay(direction: 'undo' | 'redo') {
    this.nodeAction.commitTextEdit()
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
