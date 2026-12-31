import { expect, it } from 'vitest'
import { loadConfig } from '#server/config'

it('accepts blank optional settings from the example and enables only complete Google credentials', () => {
  const local = loadConfig({
    BETTER_AUTH_SECRET: '',
    GOOGLE_CLIENT_ID: '',
    S3_ENDPOINT: '',
  })
  expect(local.betterAuthSecret.length).toBeGreaterThanOrEqual(32)
  expect(local).toMatchObject({
    googleEnabled: false,
    enableDevLogin: false,
    storageDriver: 'local',
  })
  expect(loadConfig({ GOOGLE_CLIENT_ID: 'client' }).googleEnabled).toBe(false)
  expect(
    loadConfig({ GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret' })
      .googleEnabled,
  ).toBe(true)
  expect(loadConfig({ ENABLE_DEV_LOGIN: 'true' }).enableDevLogin).toBe(true)
  expect(() => loadConfig({ ENABLE_DEV_LOGIN: 'yes' })).toThrow('ENABLE_DEV_LOGIN')
})

it('forbids dev login and short or missing session secrets in production', () => {
  const production = { NODE_ENV: 'production', BETTER_AUTH_SECRET: 'a'.repeat(32) }
  expect(loadConfig(production).enableDevLogin).toBe(false)
  expect(() => loadConfig({ ...production, ENABLE_DEV_LOGIN: 'true' })).toThrow(
    'ENABLE_DEV_LOGIN',
  )
  expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow('BETTER_AUTH_SECRET')
  expect(() =>
    loadConfig({ ...production, BETTER_AUTH_SECRET: 'a'.repeat(31) }),
  ).toThrow('BETTER_AUTH_SECRET')
})

it('requires all S3 credentials and parses optional endpoint and addressing mode', () => {
  const credentials = {
    S3_REGION: 'us-east-1',
    S3_BUCKET: 'sigma',
    S3_ACCESS_KEY_ID: 'key',
    S3_SECRET_ACCESS_KEY: 'secret',
  }
  const env = { STORAGE_DRIVER: 's3', ...credentials }
  for (const key of Object.keys(credentials)) {
    expect(() => loadConfig({ ...env, [key]: '' })).toThrow(key)
  }
  expect(loadConfig(env).s3ForcePathStyle).toBe(false)
  expect(
    loadConfig({
      ...env,
      S3_ENDPOINT: 'http://localhost:9000',
      S3_FORCE_PATH_STYLE: 'true',
    }),
  ).toMatchObject({ s3Endpoint: 'http://localhost:9000', s3ForcePathStyle: true })
})
