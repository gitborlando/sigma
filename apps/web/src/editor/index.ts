import { ServiceContainer, ServiceInstances } from '@gitborlando/di-service'
import { Command } from 'src/editor/action/command'
import { GeometryAction } from 'src/editor/action/geometry'
import { HistoryAction } from 'src/editor/action/history'
import { NodeAction } from 'src/editor/action/node'
import { PageAction } from 'src/editor/action/page'
import { SelectAction } from 'src/editor/action/select'
import { StyleAction } from 'src/editor/action/style'
import { Undo } from 'src/editor/action/undo'
import { ViewportAction } from 'src/editor/action/viewport'
import { DocFinder } from 'src/editor/doc/finder'
import { DocHelper } from 'src/editor/doc/helper'
import { DocCreator } from 'src/editor/doc/creator'
import { DocMutator } from 'src/editor/doc/mutator'
import { DocIndex } from 'src/editor/doc/doc-index'
import { DocExporter } from 'src/editor/io/exporter'
import { GraphicImporter } from 'src/editor/io/graphic-importer'
import { SvgImporter } from 'src/editor/io/svg/svg-importer'
import { EditorProjection } from 'src/editor/projection/sync'
import { LayerNodeTree } from 'src/editor/projection/layer-tree'
import { SelectionProjection } from 'src/editor/projection/selection'
import { ElemDrawer } from 'src/editor/render/elem/drawer'
import { RenderPipeline } from 'src/editor/render/pipeline'
import { RenderSurface } from 'src/editor/render/surface'
import { TopOverlay } from 'src/editor/render/top-overlay'
import { RenderTree } from 'src/editor/render/tree'
import { Select } from 'src/editor/select'
import { Session } from 'src/editor/session'
import { Setting } from 'src/editor/setting'
import { StageCursor } from 'src/editor/stage/cursor'
import { StageEvent } from 'src/editor/stage/event'
import { StageGuides } from 'src/editor/stage/guide-state'
import { StageCreate } from 'src/editor/stage/interact/create'
import { StageInteract } from 'src/editor/stage/interact/interact'
import { StageMove } from 'src/editor/stage/interact/move'
import { StagePen } from 'src/editor/stage/interact/pen'
import { StageSelect } from 'src/editor/stage/interact/select'
import { StageTextEditor } from 'src/editor/stage/text-editor'
import { StageTransformer } from 'src/editor/stage/transformer'
import { StageViewport } from 'src/editor/stage/viewport'
import { YAware } from 'src/editor/y-adapter/y-aware'
import { YDoc } from 'src/editor/y-adapter/y-doc'
import { YSync } from 'src/editor/y-adapter/y-sync'

const editorServices = {
  /** action */
  undo: Undo,
  historyAction: HistoryAction,
  command: Command,
  nodeAction: NodeAction,
  pageAction: PageAction,
  selectAction: SelectAction,
  styleAction: StyleAction,
  geometryAction: GeometryAction,
  viewportAction: ViewportAction,

  /** io */
  docExporter: DocExporter,
  graphicImporter: GraphicImporter,
  svgImporter: SvgImporter,

  /** render */
  elemDrawer: ElemDrawer,
  renderTree: RenderTree,
  renderSurface: RenderSurface,
  renderPipeline: RenderPipeline,
  topOverlay: TopOverlay,

  /** doc */
  docFinder: DocFinder,
  docHelper: DocHelper,
  docCreator: DocCreator,
  docMutator: DocMutator,
  docIndex: DocIndex,

  /** stage */
  stageCreate: StageCreate,
  stageInteract: StageInteract,
  stageMove: StageMove,
  stagePen: StagePen,
  stageSelect: StageSelect,
  stageTextEditor: StageTextEditor,
  stageEvent: StageEvent,
  stageGuides: StageGuides,

  /** stage.tools */
  stageCursor: StageCursor,
  stageViewport: StageViewport,
  stageTransformer: StageTransformer,

  /** projection */
  editorProjection: EditorProjection,
  layerNodeTree: LayerNodeTree,
  selectionProjection: SelectionProjection,

  /** yjs */
  yAware: YAware,
  ySync: YSync,
  yDoc: YDoc,

  /** misc */
  session: Session,
  setting: Setting,
  select: Select,
}

export type EditorServices = ServiceInstances<typeof editorServices>
export type EditorServiceId = keyof EditorServices

export class Editor extends ServiceContainer<typeof editorServices> {
  constructor(global?: ServiceContainer) {
    super(editorServices, { parent: global })
  }
}
