import type * as S from '#doc-core/model'
import { DocGuards } from '#doc-core/guards'

export type DocIntegrityIssue = {
  severity: 'repairable' | 'fatal'
  code:
    | 'invalid-root'
    | 'no-pages'
    | 'id-mismatch'
    | 'invalid-graph'
    | 'invalid-belong'
    | 'missing-parent'
    | 'invalid-parent'
    | 'parent-cycle'
    | 'duplicate-page'
    | 'invalid-page'
    | 'unlisted-page'
  message: string
  ids: string[]
}

export type DocIntegrityReport = { issues: DocIntegrityIssue[] } & (
  | { status: 'healthy' | 'corrupted' }
  | { status: 'repairable'; repairedPageIds: string[] }
)

export class DocIntegrity {
  static inspect(doc: S.Doc | undefined): DocIntegrityReport {
    if (
      !Array.isArray(doc?.meta?.pageIds) ||
      !doc.graphs ||
      typeof doc.graphs !== 'object' ||
      Array.isArray(doc.graphs)
    ) {
      return {
        status: 'corrupted',
        issues: [
          {
            severity: 'fatal',
            code: 'invalid-root',
            message: 'Invalid document root',
            ids: [],
          },
        ],
      }
    }

    return this.inspectGraphs(doc)
  }

  private static inspectGraphs(doc: S.Doc): DocIntegrityReport {
    const issues: DocIntegrityIssue[] = []
    const pages = new Set<string>()
    const parents = new Map<string, string>()

    for (const [id, graph] of Object.entries(doc.graphs)) {
      if (!id || graph?.id !== id) {
        issues.push({
          severity: 'fatal',
          code: 'id-mismatch',
          message: 'Graph ID does not match its key',
          ids: [id],
        })
        continue
      }

      if (DocGuards.isPage(graph)) {
        pages.add(id)
      } else if (graph.type === 'node') {
        this.inspectNode(doc, graph, parents, issues)
      } else {
        issues.push({
          severity: 'fatal',
          code: 'invalid-graph',
          message: 'Unknown graph type',
          ids: [id],
        })
      }
    }

    this.inspectCycles(parents, issues)
    return this.pageReport(doc.meta.pageIds, pages, issues)
  }

  private static pageReport(
    pageIds: string[],
    pages: Set<string>,
    issues: DocIntegrityIssue[],
  ): DocIntegrityReport {
    if (!pages.size) {
      issues.push({
        severity: 'fatal',
        code: 'no-pages',
        message: 'Document has no valid page',
        ids: [],
      })
    }
    if (issues.length) return { status: 'corrupted', issues }

    const repairedPageIds = this.inspectPages(pageIds, pages, issues)
    if (issues.length) return { status: 'repairable', issues, repairedPageIds }

    return { status: 'healthy', issues }
  }

  static planSafePageIds(doc: S.Doc) {
    const report = this.inspect(doc)
    if (report.status === 'repairable') return report.repairedPageIds
  }

  static isValidBelong(belong: S.NodeBelong | undefined) {
    return (
      typeof belong?.parentId === 'string' &&
      belong.parentId.length > 0 &&
      typeof belong.index === 'string' &&
      belong.index.length > 0
    )
  }

  private static inspectCycles(
    parents: Map<string, string>,
    issues: DocIntegrityIssue[],
  ) {
    const visited = new Set<string>()

    for (const start of parents.keys()) {
      if (visited.has(start)) continue

      const path = new Set<string>()
      let id: string | undefined = start
      while (id && !visited.has(id)) {
        visited.add(id)
        path.add(id)
        id = parents.get(id)
      }

      if (!id || !path.has(id)) continue

      const chain = [...path]
      issues.push({
        severity: 'fatal',
        code: 'parent-cycle',
        message: 'Cycle in parent chain',
        ids: chain.slice(chain.indexOf(id)),
      })
    }
  }

  private static inspectNode(
    doc: S.Doc,
    { id, belong }: S.Node,
    parents: Map<string, string>,
    issues: DocIntegrityIssue[],
  ) {
    if (!this.isValidBelong(belong)) {
      issues.push({
        severity: 'fatal',
        code: 'invalid-belong',
        message: 'Invalid parent ID or order key',
        ids: [id],
      })
      return
    }

    const { parentId } = belong
    parents.set(id, parentId)

    const parent = doc.graphs[parentId]
    if (DocGuards.isParent(parent)) return

    issues.push({
      severity: 'fatal',
      code: parent ? 'invalid-parent' : 'missing-parent',
      message: parent ? 'Parent is not a container' : 'Parent does not exist',
      ids: [id, parentId],
    })
  }

  private static inspectPages(
    pageIds: string[],
    pages: Set<string>,
    issues: DocIntegrityIssue[],
  ) {
    const ordered = new Set<string>()
    for (const id of pageIds) {
      const duplicate = ordered.has(id)
      if (!duplicate && pages.has(id)) {
        ordered.add(id)
        continue
      }

      issues.push({
        severity: 'repairable',
        code: duplicate ? 'duplicate-page' : 'invalid-page',
        message: duplicate
          ? 'Page is listed more than once'
          : 'Page reference is invalid',
        ids: [String(id)],
      })
    }

    const missing = [...pages].filter((id) => !ordered.has(id)).sort()
    if (missing.length) {
      issues.push({
        severity: 'repairable',
        code: 'unlisted-page',
        message: 'Page is not listed',
        ids: missing,
      })
    }

    return [...ordered, ...missing]
  }
}
