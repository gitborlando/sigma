import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from '#server/db/schema/index'

export const createDatabase = (databaseUrl: string) => {
  const pool = new Pool({ connectionString: databaseUrl })
  const db = drizzle(pool, { schema })
  return { pool, db, close: () => pool.end() }
}

export type Database = ReturnType<typeof createDatabase>['db']
