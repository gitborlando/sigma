import { randomUUID } from 'node:crypto'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEmptyDoc, YDocCodec } from '@sigma/doc-core'
import { eq } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { createTestDatabase } from './test-database.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { createApp } from '#server/app'
import { LocalObjectStorage } from '#server/assets/local-store'
import { loadConfig } from '#server/config'
import { createDatabase, type Database } from '#server/db/client'
import { assets } from '#server/db/schema/index'
import { DocumentStore } from '#server/documents/document-store'

const requestClient = (
  app: ReturnType<typeof createApp>,
  origin: string,
  cookie = '',
) => {
  const request = async (path: string, method = 'GET', body?: unknown) => {
    const headers = new Headers({ origin })
    if (cookie) headers.set('cookie', cookie)
    if (body !== undefined) headers.set('content-type', 'application/json')
    return app.request(new URL(path, origin).href, {
      method,
      headers,
      body: JSON.stringify(body),
    })
  }
  const json = async (path: string, method = 'GET', body?: unknown) => {
    const response = await request(path, method, body)
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true)
    return JSON.parse(await response.text())
  }
  return { request, json, cookie }
}

const login = async (
  app: ReturnType<typeof createApp>,
  origin: string,
  account: 'alice' | 'bob',
) => {
  const guest = requestClient(app, origin)
  const response = await guest.request('/api/dev-auth/login', 'POST', { account })
  expect(response.ok).toBe(true)
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(';')[0])
    .join('; ')
  expect(cookie).not.toBe('')
  return requestClient(app, origin, cookie)
}

const files = '/api/files'
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)
const image = { kind: 'image', mimeType: 'image/png', size: png.length }

describe('PostgreSQL and local storage', () => {
  const cleanup = new AsyncDisposableStack()
  let alice: ReturnType<typeof requestClient>
  let bob: typeof alice
  let guest: typeof alice
  let app: ReturnType<typeof createApp>
  let origin: string
  let production: typeof alice
  let store: DocumentStore
  let db: Database
  let storage: LocalObjectStorage

  beforeAll(async () => {
    const databaseUrl = await createTestDatabase(cleanup)
    const database = createDatabase(databaseUrl)
    db = database.db
    cleanup.defer(database.close)
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL('../drizzle/', import.meta.url)),
    })
    store = new DocumentStore(db)
    const directory = cleanup.use(
      await mkdtempDisposable(join(tmpdir(), 'sigma-assets-')),
    )
    storage = new LocalObjectStorage(directory.path)
    cleanup.defer(() => storage.dispose())
    const env = {
      DATABASE_URL: databaseUrl,
      BETTER_AUTH_SECRET: randomUUID(),
      LOCAL_STORAGE_PATH: directory.path,
    }
    const config = loadConfig({ ...env, NODE_ENV: 'test', ENABLE_DEV_LOGIN: 'true' })
    origin = config.publicOrigin
    app = createApp({ db, storage, config })
    production = requestClient(
      createApp({
        db,
        storage,
        config: loadConfig({ ...env, NODE_ENV: 'production' }),
      }),
      origin,
    )
    guest = requestClient(app, origin)
    alice = await login(app, origin, 'alice')
    bob = await login(app, origin, 'bob')
  })

  afterAll(() => cleanup.disposeAsync())

  it('does not expose development login in production', async () => {
    expect(await production.json('/api/session/capabilities')).toEqual({
      devLoginEnabled: false,
      googleEnabled: false,
    })
    expect(await guest.json('/api/session/capabilities')).toEqual({
      devLoginEnabled: true,
      googleEnabled: false,
    })
    const response = await production.request('/api/dev-auth/login', 'POST', {
      account: 'alice',
    })
    expect(response.status).toBe(404)
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('resolves the two development sessions from their cookies', async () => {
    const first = await alice.json('/api/session/me')
    const second = await bob.json('/api/session/me')
    for (const session of [first, second]) {
      expect(session.user).toMatchObject({
        id: expect.any(String),
        name: expect.any(String),
        email: expect.stringContaining('@'),
      })
      expect(session.user).toHaveProperty('avatar')
    }
    expect(first.user.id).not.toBe(second.user.id)
    const repeated = await login(app, origin, 'alice')
    expect(await repeated.json('/api/session/me')).toEqual(first)
    expect(await guest.json('/api/session/me')).toEqual({ user: null })
    expect((await guest.request(files)).status).toBe(401)
    expect((await guest.request(files, 'POST', {})).status).toBe(401)
  })

  it('reuses a client file ID only for its original owner', async () => {
    const id = randomUUID()
    const created = await alice.json(files, 'POST', { id, name: 'Original' })
    expect(await alice.json(files, 'POST', { id, name: 'Retry' })).toEqual(created)
    expect((await bob.request(files, 'POST', { id })).status).toBe(409)
  })

  it('paginates only matching files owned by this account', async () => {
    const q = randomUUID()
    const ids = [randomUUID(), randomUUID(), randomUUID()]
    for (const id of ids)
      await alice.json(files, 'POST', { id, name: `Design ${q}` })
    await alice.json(files, 'POST', { name: 'Unrelated' })
    await bob.json(files, 'POST', { name: q })

    const query = `${files}?scope=active&q=${q}&limit=2`
    const first = await alice.json(query)
    expect(first.items).toHaveLength(2)
    expect(first.nextCursor).toEqual(expect.any(String))
    const second = await alice.json(
      `${query}&cursor=${encodeURIComponent(first.nextCursor)}`,
    )
    expect(second.items).toHaveLength(1)
    expect(second.nextCursor).toBeNull()
    expect([...first.items, ...second.items].map((file) => file.id).sort()).toEqual(
      ids.sort(),
    )
  })

  it.each([
    { stage: 'schema', json: { meta: 1 } },
    { stage: 'integrity', json: { ...createEmptyDoc(), graphs: {} } },
  ])('rejects $stage errors without creating a file', async ({ stage, json }) => {
    const id = randomUUID()
    const response = await alice.request(files, 'POST', { id, json })
    expect(response.status).toBe(400)
    const { error } = JSON.parse(await response.text())
    expect(error.details.stage).toBe(stage)
    expect(error.details.issues.length).toBeGreaterThan(0)
    expect((await alice.request(`${files}/${id}`)).status).toBe(404)
  })

  it('moves files between active, trash, restored and permanently deleted states', async () => {
    const name = randomUUID()
    const { file } = await alice.json(files, 'POST', { name })
    const path = `${files}/${file.id}`
    await alice.json(path, 'PATCH', { visibility: 'link_edit' })
    expect((await alice.request(path, 'DELETE')).ok).toBe(true)
    expect((await alice.request(path)).status).toBe(410)
    expect((await bob.request(path)).status).toBe(404)
    expect((await guest.request(path)).status).toBe(404)
    expect((await alice.json(`${files}?scope=active&q=${name}`)).items).toEqual([])
    expect((await alice.json(`${files}?scope=trash&q=${name}`)).items).toMatchObject(
      [{ id: file.id }],
    )
    expect((await bob.json(`${files}?scope=trash&q=${name}`)).items).toEqual([])
    expect((await alice.json(`${path}/restore`, 'POST')).file.id).toBe(file.id)
    expect((await alice.json(path)).file.name).toBe(name)
    expect((await alice.request(path, 'DELETE')).ok).toBe(true)
    expect((await alice.request(`${path}/permanent`, 'DELETE')).ok).toBe(true)
    expect((await alice.request(path)).status).toBe(404)
    expect((await alice.json(`${files}?scope=trash&q=${name}`)).items).toEqual([])
  })

  it('rejects stale permanent deletion after restore without touching the document', async () => {
    const { file } = await alice.json(files, 'POST', { name: 'Keep me' })
    const path = `${files}/${file.id}`
    const document = await store.load(file.id)
    await alice.json(path, 'DELETE')
    const restored = await alice.json(`${path}/restore`, 'POST')

    const response = await alice.request(`${path}/permanent`, 'DELETE')
    expect(response.status).toBe(409)
    expect(await response.json()).toMatchObject({
      error: { code: 'FILE_STATE_CHANGED' },
    })
    expect((await alice.json(path)).file).toEqual(restored.file)
    expect(await store.load(file.id)).toEqual(document)
  })

  it('increments docEpoch only when restoring a trashed file', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const path = `${files}/${file.id}`
    expect(file.docEpoch).toBe(1)

    for (const epoch of [1, 2]) {
      const renamed = await alice.json(path, 'PATCH', { name: `Revision ${epoch}` })
      expect(renamed.file.docEpoch).toBe(epoch)
      const visibility = epoch === 1 ? 'link_view' : 'private'
      const shared = await alice.json(path, 'PATCH', { visibility })
      expect(shared.file.docEpoch).toBe(epoch)

      await alice.json(path, 'DELETE')
      const restored = await alice.json(`${path}/restore`, 'POST')
      expect(restored.file).toMatchObject({ docEpoch: epoch + 1, deletedAt: null })
      const repeated = await alice.json(`${path}/restore`, 'POST')
      expect(repeated.file.docEpoch).toBe(epoch + 1)
    }
  })

  it('preserves the edit timestamp when only sharing changes', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const path = `${files}/${file.id}`
    const shared = await alice.json(path, 'PATCH', { visibility: 'link_view' })
    expect(shared.file).toMatchObject({
      visibility: 'link_view',
      editedAt: file.editedAt,
    })
    expect((await alice.json(path)).file.editedAt).toBe(file.editedAt)
  })

  it('keeps private files private and limits link access to the shared role', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const path = `${files}/${file.id}`
    expect(await alice.json(path)).toMatchObject({
      file: { visibility: 'private' },
      role: 'owner',
    })
    for (const [client, status] of [
      [guest, 401],
      [bob, 403],
    ] as const) {
      expect((await client.request(path)).status).toBe(status)
      expect((await client.request(`${path}/assets`, 'POST', image)).status).toBe(
        status,
      )
    }

    await alice.json(path, 'PATCH', { visibility: 'link_view' })
    expect(await guest.json(path)).toMatchObject({
      file: { id: file.id },
      role: 'viewer',
    })
    expect([401, 403]).toContain(
      (await guest.request(`${path}/assets`, 'POST', image)).status,
    )
    expect((await bob.request(`${path}/assets`, 'POST', image)).status).toBe(403)
    await alice.json(path, 'PATCH', { visibility: 'link_edit' })
    expect(await guest.json(path)).toMatchObject({
      file: { id: file.id },
      role: 'editor',
    })
    await guest.json(`${path}/assets`, 'POST', image)
    for (const client of [guest, bob]) {
      expect([401, 403]).toContain(
        (await client.request(path, 'PATCH', { visibility: 'private' })).status,
      )
      expect([401, 403]).toContain((await client.request(path, 'DELETE')).status)
    }
  })

  const upload = async (fileId: string, coverSeq?: number) => {
    const assetId = randomUUID()
    const kind = coverSeq === undefined ? 'image' : 'thumbnail'
    const ticket = await alice.json(`${files}/${fileId}/assets`, 'POST', {
      ...image,
      assetId,
      kind,
      coverSeq,
    })
    expect(ticket).toMatchObject({
      status: 'pending',
      assetId,
      uploadMethod: 'PUT',
      uploadHeaders: expect.any(Object),
    })
    const url = new URL(ticket.uploadUrl, origin)
    expect(url.origin).toBe(origin)
    const headers = new Headers(ticket.uploadHeaders)
    headers.set('cookie', alice.cookie)
    headers.set('origin', origin)
    const response = await app.request(url.href, {
      method: ticket.uploadMethod,
      headers,
      body: png,
    })
    expect(response.ok).toBe(true)
    return assetId
  }

  it('reissues pending tickets, replaces pending bytes and skips ready uploads', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const assetId = await upload(file.id)
    const register = () =>
      alice.json(`${files}/${file.id}/assets`, 'POST', { ...image, assetId })
    const ticket = await register()
    const path = `/api/assets/${assetId}`
    expect(ticket).toMatchObject({
      status: 'pending',
      assetId,
      uploadMethod: 'PUT',
      uploadUrl: `${path}/upload`,
    })
    const replacement = Buffer.alloc(png.length, 1)
    const put = () =>
      app.request(new URL(ticket.uploadUrl, origin).href, {
        method: ticket.uploadMethod,
        headers: { ...ticket.uploadHeaders, cookie: alice.cookie, origin },
        body: replacement,
      })
    expect((await put()).ok).toBe(true)
    expect((await alice.request(`${path}/complete`, 'POST')).ok).toBe(true)
    expect(await register()).toEqual({ status: 'ready', assetId })
    expect((await put()).status).toBe(409)
    const content = await alice.request(`${path}/content`)
    expect(Buffer.from(await content.arrayBuffer())).toEqual(replacement)

    await storage.delete(`assets/${file.id}/${assetId}.png`)
    const missing = await alice.request(`${path}/content`)
    expect(missing.status).toBe(404)
    expect(await missing.json()).toMatchObject({
      error: { code: 'ASSET_NOT_FOUND' },
    })
  })

  it('rejects metadata changes when retrying a client asset ID', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const assetId = await upload(file.id)
    for (const change of [
      { kind: 'thumbnail' },
      { mimeType: 'image/jpeg' },
      { size: png.length + 1 },
    ]) {
      const conflict = await alice.request(`${files}/${file.id}/assets`, 'POST', {
        ...image,
        assetId,
        ...change,
      })
      expect(conflict.status).toBe(409)
      expect(await conflict.json()).toMatchObject({
        error: { code: 'ASSET_EXISTS' },
      })
    }
  })

  it('serves uploaded bytes under the source file permissions, not another shared file', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const shared = await bob.json(files, 'POST', {})
    await bob.json(`${files}/${shared.file.id}`, 'PATCH', {
      visibility: 'link_edit',
    })
    const assetId = await upload(file.id)
    const path = `/api/assets/${assetId}`
    expect((await alice.request(`${path}/complete`, 'POST')).ok).toBe(true)
    const content = await alice.request(`${path}/content`)
    expect(content.ok).toBe(true)
    expect(content.headers.get('content-type')).toContain('image/png')
    expect(content.headers.get('x-content-type-options')).toBe('nosniff')
    expect(content.headers.get('cache-control')).toBe('private, max-age=3600')
    expect(Buffer.from(await content.arrayBuffer())).toEqual(png)
    const conflict = await bob.request(`${files}/${shared.file.id}/assets`, 'POST', {
      ...image,
      assetId,
    })
    expect(conflict.status).toBe(409)
    expect(await conflict.json()).toMatchObject({ error: { code: 'ASSET_EXISTS' } })
    expect([401, 404]).toContain((await guest.request(`${path}/content`)).status)
    expect([403, 404]).toContain((await bob.request(`${path}/content`)).status)
    await alice.json(`${files}/${file.id}`, 'PATCH', { visibility: 'link_view' })
    const sharedContent = await guest.request(`${path}/content`)
    expect(sharedContent.ok).toBe(true)
    expect(Buffer.from(await sharedContent.arrayBuffer())).toEqual(png)
  })

  it('rejects SVG upload reservations', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const response = await alice.request(`${files}/${file.id}/assets`, 'POST', {
      ...image,
      mimeType: 'image/svg+xml',
    })
    expect([400, 415, 422]).toContain(response.status)
  })

  it('removes the replaced thumbnail record and local bytes', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const previous = await upload(file.id, 1)
    await alice.json(`/api/assets/${previous}/complete`, 'POST')
    const previousRows = () =>
      db.select().from(assets).where(eq(assets.id, previous))
    const [oldCover] = await previousRows()
    expect(await storage.size(oldCover.objectKey)).toBe(png.length)

    const current = await upload(file.id, 2)
    await alice.json(`/api/assets/${current}/complete`, 'POST')

    expect(await previousRows()).toEqual([])
    expect(await storage.size(oldCover.objectKey)).toBeNull()
    expect((await alice.json(`${files}/${file.id}`)).file.coverAssetId).toBe(current)
    expect((await alice.request(`/api/assets/${current}/content`)).ok).toBe(true)
  })

  it('keeps the newer thumbnail if an earlier upload finishes last', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const older = await upload(file.id, 1)
    const newer = await upload(file.id, 2)
    expect((await alice.request(`/api/assets/${newer}/complete`, 'POST')).ok).toBe(
      true,
    )
    expect((await alice.request(`/api/assets/${older}/complete`, 'POST')).ok).toBe(
      true,
    )
    const current = await alice.json(`${files}/${file.id}`)
    expect(current.file.coverAssetId).toBe(newer)
    expect(current.file.coverSeq).toBe(2)
  })

  it('persists a valid imported Yjs document including its custom page', async () => {
    const json = createEmptyDoc({ name: 'Imported', pageName: 'Custom page' })
    const { file } = await alice.json(files, 'POST', { json })
    const document = await store.load(file.id)
    expect(document).toMatchObject({ snapshotSeq: 0, headSeq: 0, updates: [] })
    const decoded = new Y.Doc()
    try {
      Y.applyUpdate(decoded, document.snapshot)
      expect(YDocCodec.readMetaName(decoded)).toBe('Imported')
      expect(YDocCodec.open(decoded).state.graphs).toEqual(json.graphs)
      expect(YDocCodec.inspectYDoc(decoded).status).toBe('healthy')
    } finally {
      decoded.destroy()
    }
  })

  it('commits ordered concurrent updates and rejects writes after deletion', async () => {
    const { file } = await alice.json(files, 'POST', {})
    const path = `${files}/${file.id}`
    const updates = ['first', 'second'].map((key) => {
      const doc = new Y.Doc()
      doc.getMap().set(key, true)
      const update = Y.encodeStateAsUpdate(doc)
      doc.destroy()
      return update
    })
    const writes = await Promise.all(
      updates.map((update) => store.appendUpdates(file.id, update)),
    )
    expect(writes.map(({ seq }) => seq).sort()).toEqual([1, 2])
    const committed = await store.load(file.id)
    expect(committed.headSeq).toBe(2)
    expect((await alice.json(path)).file.docEpoch).toBe(file.docEpoch)
    expect(committed.updates).toHaveLength(2)
    writes.forEach(({ seq }, index) =>
      expect(committed.updates[seq - 1]).toEqual(Buffer.from(updates[index])),
    )
    expect((await alice.request(path, 'DELETE')).ok).toBe(true)
    await expect(store.appendUpdates(file.id, updates[0])).rejects.toMatchObject({
      status: 410,
    })
    expect(await store.load(file.id)).toEqual(committed)
  })

  it('rolls back the update and head sequence when metadata cannot be persisted', async () => {
    const { file } = await alice.json(files, 'POST', { name: 'Before' })
    const before = await store.load(file.id)
    // PostgreSQL text cannot represent a NUL character.
    await expect(
      store.appendUpdates(file.id, before.snapshot, { name: 'invalid\0name' }),
    ).rejects.toThrow()
    expect(await store.load(file.id)).toEqual(before)
    expect((await alice.json(`${files}/${file.id}`)).file.name).toBe('Before')
  })

  it('compacts only the captured prefix and replays updates that arrived later', async () => {
    const { file } = await alice.json(files, 'POST', { name: 'Initial' })
    const initial = await store.load(file.id)
    const writer = new Y.Doc()
    const restored = new Y.Doc()
    try {
      Y.applyUpdate(writer, initial.snapshot)
      expect(YDocCodec.readMetaName(writer)).toBe('Initial')
      const rename = async (name: string) => {
        const vector = Y.encodeStateVector(writer)
        writer.getMap<Y.Map<string>>('doc').get('meta')!.set('name', name)
        return store.appendUpdates(file.id, Y.encodeStateAsUpdate(writer, vector), {
          name,
        })
      }
      const { seq } = await rename('Captured')
      const captured = Y.encodeStateAsUpdate(writer)
      const later = await rename('Latest')
      await store.compact(file.id, seq, captured)
      const document = await store.load(file.id)
      expect(document.snapshotSeq).toBe(seq)
      expect(document.headSeq).toBe(later.seq)
      expect(document.updates).toHaveLength(1)
      Y.applyUpdate(restored, document.snapshot)
      expect(YDocCodec.readMetaName(restored)).toBe('Captured')
      Y.applyUpdate(restored, document.updates[0])
      expect(YDocCodec.readMetaName(restored)).toBe('Latest')
      expect((await alice.json(`${files}/${file.id}`)).file.name).toBe('Latest')
    } finally {
      writer.destroy()
      restored.destroy()
    }
  })
})
