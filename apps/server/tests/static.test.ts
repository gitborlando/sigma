import { mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { createApp } from '#server/app'
import { LocalObjectStorage } from '#server/assets/local-store'
import { loadConfig } from '#server/config'
import { createDatabase } from '#server/db/client'

it('serves static files and SPA routes without shadowing API or collaboration', async () => {
  await using dist = await mkdtempDisposable(join(tmpdir(), 'sigma-web-'))
  await writeFile(join(dist.path, 'index.html'), '<main>Sigma</main>')
  await writeFile(join(dist.path, 'app.js'), 'start()')
  const config = loadConfig({ WEB_DIST_PATH: dist.path })
  const { db, close } = createDatabase(config.databaseUrl)
  await using cleanup = new AsyncDisposableStack()
  cleanup.defer(close)
  const storage = new LocalObjectStorage(dist.path)
  const app = createApp({ db, config, storage })
  expect(await (await app.request('/app.js')).text()).toBe('start()')
  expect(await (await app.request('/draft/abc')).text()).toBe('<main>Sigma</main>')
  expect(await (await app.request('/api/health')).json()).toEqual({ ok: true })
  for (const path of ['/api', '/api/not-found', '/collab']) {
    const response = await app.request(path)
    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ error: { code: 'NOT_FOUND' } })
  }
  const api = createApp({ db, config: loadConfig({}), storage })
  expect((await api.request('/draft/abc')).status).toBe(404)
})
