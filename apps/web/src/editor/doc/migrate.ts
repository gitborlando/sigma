import { clone } from '@gitborlando/utils'
import { GraphTraverser, type GraphTraverseContext } from 'src/editor/doc/traverse'

type Migration = {
  version: number
  desc: string
  transform: (ctx: GraphTraverseContext) => void
}

export const migrateDoc = (doc: any) => {
  const version = doc?.meta?.version

  const newDoc = clone(doc) as S.Doc
  const migrations = migrationList.slice(version)

  const traverser = new GraphTraverser({
    getDoc: () => newDoc,
    enter: (ctx) => migrations.forEach((m) => m.transform(ctx)),
  })
  traverser.traverse(newDoc.meta.pageIds)

  newDoc.meta.version = migrationList.length
  return newDoc
}

export const migrationList = [] as Migration[]
