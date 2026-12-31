import { once } from 'node:events'
import { LocalObjectStorage } from '#server/assets/local-store'
import { S3ObjectStorage } from '#server/assets/s3-store'
import { loadConfig } from '#server/config'
import { createDatabase } from '#server/db/client'
import { createServerRuntime } from '#server/server'

const config = loadConfig()
const storage =
  config.storageDriver === 's3'
    ? new S3ObjectStorage(config)
    : new LocalObjectStorage(config.localStoragePath)
const database = createDatabase(config.databaseUrl)
const runtime = createServerRuntime({ database, config, storage })

const shutdown = Promise.withResolvers<void>()
process.once('SIGINT', shutdown.resolve)
process.once('SIGTERM', shutdown.resolve)

try {
  runtime.server.listen(config.port)
  await once(runtime.server, 'listening')
  await shutdown.promise
} finally {
  process.off('SIGINT', shutdown.resolve)
  process.off('SIGTERM', shutdown.resolve)
  await runtime.close()
}
