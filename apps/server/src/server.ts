import { createServer } from 'node:http'
import { getRequestListener } from '@hono/node-server'
import { createApplication } from '#server/app'
import type { ObjectStorage } from '#server/assets/storage'
import { mountUpgrade } from '#server/collab/upgrade'
import type { Config } from '#server/config'
import type { createDatabase } from '#server/db/client'
import type { PersistenceOptions } from '#server/documents/document-persistence'

type Dependencies = {
  database: ReturnType<typeof createDatabase>
  config: Config
  storage: ObjectStorage
  persistence?: PersistenceOptions
}

export const createServerRuntime = ({
  database,
  config,
  storage,
  persistence,
}: Dependencies) => {
  const services = createApplication({
    db: database.db,
    config,
    storage,
    persistence,
  })
  const server = createServer(getRequestListener(services.app.fetch))
  const sockets = mountUpgrade(server, services.collab, config.publicOrigin)

  const close = async () => {
    sockets.stop()
    const stopped = server[Symbol.asyncDispose]()

    await using resources = new AsyncDisposableStack()
    resources.defer(database.close)
    resources.defer(() => storage.dispose())
    resources.defer(() => stopped)
    resources.defer(sockets.close)

    await services.collab.destroy()
  }

  return { ...services, server, close }
}
