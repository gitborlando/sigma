import { randomUUID } from 'node:crypto'
import { Client } from 'pg'
import { expect } from 'vitest'

export const createTestDatabase = async (cleanup: AsyncDisposableStack) => {
  const url = new URL(
    process.env.DATABASE_URL ??
      `postgresql://sigma:sigma@localhost:${process.env.POSTGRES_PORT ?? 5432}/sigma`,
  )
  const admin = new Client({ connectionString: url.href })
  await admin.connect()
  cleanup.defer(() => admin.end())
  const version = await admin.query('SHOW server_version_num')
  expect(version.rows[0].server_version_num).toMatch(/^17\d{4}$/)

  const name = `sigma_test_${randomUUID().replaceAll('-', '')}`
  await admin.query(`CREATE DATABASE ${name}`)
  cleanup.defer(async () => {
    await admin.query(`DROP DATABASE ${name}`)
  })
  url.pathname = `/${name}`
  return url.href
}
