import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { createDatabase } from '#server/db/client'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const { db, close } = createDatabase(databaseUrl)
try {
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../drizzle/', import.meta.url)),
  })
} finally {
  await close()
}
