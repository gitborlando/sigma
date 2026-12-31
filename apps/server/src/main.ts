import { serve } from '@hono/node-server'
import { once } from 'node:events'
import { createApp } from '#server/app'
import { LocalObjectStorage } from '#server/assets/local-store'
import { S3ObjectStorage } from '#server/assets/s3-store'
import { loadConfig } from '#server/config'
import { createDatabase } from '#server/db/client'

const main = async () => {
  const config = loadConfig()
  await using resources = new AsyncDisposableStack()
  const database = createDatabase(config.databaseUrl)
  resources.defer(() => database.close())
  const storage =
    config.storageDriver === 's3'
      ? new S3ObjectStorage(config)
      : new LocalObjectStorage(config.localStoragePath)
  resources.defer(() => storage.dispose())

  const app = createApp({ db: database.db, config, storage })
  const server = serve({ fetch: app.fetch, port: config.port })
  const shutdown = () => server.close()
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
  try {
    await once(server, 'close')
  } finally {
    process.off('SIGINT', shutdown)
    process.off('SIGTERM', shutdown)
  }
}

await main()
