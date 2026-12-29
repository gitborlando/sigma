import { AABB } from '@gitborlando/geo'
import { Service, inject } from '@gitborlando/di-service'
import { getSet } from '@gitborlando/utils'
import { exportSvg } from 'src/editor/action/export-svg'
import { DocCreator } from 'src/editor/doc/creator'
import type { designTemplates } from 'src/editor/doc/templates'
import { Elem } from 'src/editor/render/elem/elem'
import { TextBreaker } from 'src/editor/render/text-break/text-breaker'
import { GraphIndex } from 'src/editor/doc/graph-index'
import { DocGuards } from 'src/editor/doc/guards'

function previewBranch(
  doc: S.Doc,
  graphIndex: GraphIndex,
  id: ID,
  context: Elem['context'],
): Elem[] {
  const node = doc.graphs[id]
  if (node?.type !== 'node' || !node.visible) return []

  const branch = new Elem(context, id)
  branch.node = node
  branch.clip = node.variant === 'frame'
  if (DocGuards.isParent(node)) {
    graphIndex
      .childIds(node.id)
      .flatMap((childId) => previewBranch(doc, graphIndex, childId, context))
      .forEach((child) => branch.addChild(child))
  }
  return [branch]
}

export function renderDocPreviewSvg(doc: S.Doc) {
  const page = doc.graphs[doc.meta.pageIds[0]]
  if (page?.type !== 'page') return ''

  const context = { collectDirty: () => {} }
  const graphIndex = GraphIndex.fromGraphs(doc.graphs)
  const roots = graphIndex
    .childIds(page.id)
    .flatMap((id) => previewBranch(doc, graphIndex, id, context))
  const scene = new Elem(context)
  roots.forEach((root) => scene.addChild(root))
  const bounds = roots.length
    ? AABB.rect(AABB.merge(roots.map((root) => root.aabb)))
    : { x: 0, y: 0, width: 1, height: 1 }

  return exportSvg({
    roots,
    bounds,
    background: page.background,
    textBreaker: new TextBreaker(),
    imageUrl: () => '',
  })
}

export class TemplatePreview extends Service {
  private readonly previews = new Map<string, string>()

  constructor(private readonly docCreator = inject(DocCreator)) {
    super()
  }

  get(template: (typeof designTemplates)[number]) {
    return getSet(this.previews, template.id, () => {
      const svg = renderDocPreviewSvg(template.create(this.docCreator))
      return `data:image/svg+xml,${encodeURIComponent(svg)}`
    })
  }
}
