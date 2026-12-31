import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import {
  HocuspocusProvider,
  MessageType,
  type onMessageParameters,
} from '@hocuspocus/provider'
import { DOC_MAP_KEY, YDocCodec } from '@sigma/doc-core'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import * as Y from 'yjs'
import { LocalObjectStorage } from '#server/assets/local-store'
import type { Actor } from '#server/auth/index'
import { loadConfig, type Config } from '#server/config'
import { createDatabase } from '#server/db/client'
import { DocumentStore } from '#server/documents/document-store'
import { createServerRuntime } from '#server/server'
import { createTestDatabase } from './test-database.js'

const cleanup = new AsyncDisposableStack()
const clients = new Set<HocuspocusProvider>()
let config: Config
let runtime: ReturnType<typeof createServerRuntime>
let store: DocumentStore
let database: ReturnType<typeof createDatabase>
let host: string
let owner: Actor
let cookie = ''

const start = async () => {
  database = createDatabase(config.databaseUrl)
  runtime = createServerRuntime({
    database,
    config,
    storage: new LocalObjectStorage(config.localStoragePath),
    persistence: {
      debounceMs: 500,
      maxWaitMs: 1500,
      compactAfterUpdates: 2,
      retryBaseMs: 50,
      retryMaxMs: 200,
    },
  })
  store = new DocumentStore(database.db)
  runtime.server.listen(0, '127.0.0.1')
  await once(runtime.server, 'listening')
  const address = runtime.server.address()
  if (!address || typeof address === 'string') throw new Error('Expected TCP')
  host = `127.0.0.1:${address.port}`
}

const request = async (path: string, method = 'GET', body?: unknown) => {
  const response = await fetch(`http://${host}/api/${path}`, {
    method,
    headers: {
      cookie,
      origin: config.publicOrigin,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  expect(response.ok, `${path}: ${response.status}`).toBe(true)
  return response
}

const createFile = async (): Promise<string> => {
  const response = await request('files', 'POST', { name: 'Initial' })
  return JSON.parse(await response.text()).file.id
}

const connect = (name: string, session = cookie) => {
  const synced = Promise.withResolvers<void>()
  const closed = Promise.withResolvers<string>()
  const rejected = Promise.withResolvers<void>()
  const messages: unknown[] = []
  const provider = new HocuspocusProvider({
    name,
    url: `ws://${host}/collab`,
    WebSocketPolyfill: class extends WebSocket {
      constructor(url: string) {
        super(url, { headers: { cookie: session, origin: config.publicOrigin } })
      }
    },
    onSynced: ({ state }) => state && synced.resolve(),
    onAuthenticationFailed: ({ reason }) => synced.reject(new Error(reason)),
    onClose: ({ event }) => closed.resolve(event.reason),
    onStateless: ({ payload }) => messages.push(JSON.parse(payload)),
  })
  clients.add(provider)
  provider.on('message', ({ message }: onMessageParameters) => {
    message.readVarString()
    if (message.readVarUint() === MessageType.SyncStatus && !message.readVarUint())
      rejected.resolve()
  })
  const flush = (requestId: string) =>
    provider.sendStateless(JSON.stringify({ type: 'flush', requestId }))
  return {
    provider,
    doc: provider.document,
    synced: synced.promise,
    closed: closed.promise,
    rejected: rejected.promise,
    messages,
    flush,
  }
}

const disconnect = () => {
  for (const provider of clients) {
    provider.destroy()
    provider.document.destroy()
  }
  clients.clear()
}

const meta = (doc: Y.Doc) => doc.getMap<Y.Map<string>>(DOC_MAP_KEY).get('meta')!
const graphs = (doc: Y.Doc) =>
  doc.getMap<Y.Map<Y.Map<unknown>>>(DOC_MAP_KEY).get('graphs')!

beforeAll(async () => {
  config = loadConfig({
    DATABASE_URL: await createTestDatabase(cleanup),
    BETTER_AUTH_SECRET: randomUUID(),
    NODE_ENV: 'test',
    ENABLE_DEV_LOGIN: 'true',
  })
  await start()
  cleanup.defer(() => runtime.close())
  await migrate(database.db, {
    migrationsFolder: fileURLToPath(new URL('../drizzle/', import.meta.url)),
  })
  const login = await request('dev-auth/login', 'POST', { account: 'owner' })
  cookie = login.headers
    .getSetCookie()
    .map((header) => header.split(';')[0])
    .join('; ')
  owner = JSON.parse(await login.text()).user
})
afterEach(disconnect)
afterAll(() => cleanup.disposeAsync())

it('serves HTTP and WS on one port and rejects foreign origins', async () => {
  expect(await (await request('health')).json()).toEqual({ ok: true })
  const socket = new WebSocket(`ws://${host}/collab`, {
    origin: 'https://other.invalid',
  })
  const [, response] = await once(socket, 'unexpected-response')
  response.resume()
  expect(response.statusCode).toBe(403)
  const writer = connect(await createFile())
  await writer.synced
  expect(writer.provider.authorizedScope).toBe('read-write')
})

it('enforces private, link_view and link_edit and evicts only non-owners', async () => {
  const id = await createFile()
  const path = `files/${id}`
  await expect(connect(id, '').synced).rejects.toThrow()
  const writer = connect(id)
  await writer.synced
  await request(path, 'PATCH', { visibility: 'link_view' })
  const reader = connect(id, '')
  await reader.synced
  expect(reader.provider.authorizedScope).toBe('readonly')
  meta(reader.doc).set('name', 'Forbidden')
  await reader.rejected
  expect(YDocCodec.readMetaName(runtime.collab.hocuspocus.documents.get(id)!)).toBe(
    'Initial',
  )
  await request(path, 'PATCH', { visibility: 'link_edit' })
  await reader.closed
  const editor = connect(id, '')
  await editor.synced
  expect(editor.provider.authorizedScope).toBe('read-write')
  meta(editor.doc).set('name', 'Shared')
  await expect.poll(() => YDocCodec.readMetaName(writer.doc)).toBe('Shared')
  await request(path, 'PATCH', { visibility: 'private' })
  expect(await editor.closed).toBe('Sharing changed')
  await request(path, 'PATCH', { name: 'Renamed' })
  await expect.poll(() => YDocCodec.readMetaName(writer.doc)).toBe('Renamed')
  await expect(runtime.documents.mutate(null, id, () => {})).rejects.toMatchObject({
    status: 401,
  })
})

it('acknowledges committed increments, explicit saves and clean saves', async () => {
  const id = await createFile()
  const writer = connect(id)
  await writer.synced
  meta(writer.doc).set('name', 'Saved')
  await expect
    .poll(() => writer.messages[0])
    .toMatchObject({ type: 'persisted', seq: 1, editedAt: expect.any(String) })
  const loaded = await store.load(id)
  expect(loaded.updates).toHaveLength(1)
  expect(loaded.snapshotSeq).toBe(0)
  expect(await (await request(`files/${id}`)).json()).toMatchObject({
    file: { name: 'Saved' },
  })
  writer.flush('clean')
  await expect
    .poll(() => writer.messages[1])
    .toEqual({ type: 'persisted', seq: 1, requestId: 'clean' })
  const lock = await database.pool.connect()
  try {
    await lock.query('BEGIN')
    await lock.query('SELECT id FROM files WHERE id = $1 FOR UPDATE', [id])
    meta(writer.doc).set('name', 'Manual')
    writer.flush('manual')
    await expect
      .poll(async () => {
        const blocked = await database.pool.query(
          'SELECT pid FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))',
          [(await lock.query('SELECT pg_backend_pid() AS pid')).rows[0].pid],
        )
        return blocked.rowCount
      })
      .toBe(1)
    expect(writer.messages).toHaveLength(2)
    expect((await store.load(id)).headSeq).toBe(1)
  } finally {
    await lock.query('ROLLBACK')
    lock.release()
  }
  await expect
    .poll(() => writer.messages[2])
    .toMatchObject({
      type: 'persisted',
      seq: 2,
      requestId: 'manual',
      editedAt: expect.any(String),
    })
  expect((await store.load(id)).headSeq).toBe(2)
})

it('keeps a committed edit acknowledged when compaction fails', async () => {
  const id = await createFile()
  const writer = connect(id)
  await writer.synced
  await runtime.documents.rename(owner, id, 'First')

  const failure = new Error('Compaction failed')
  using compact = vi
    .spyOn(DocumentStore.prototype, 'compact')
    .mockRejectedValueOnce(failure)
  using log = vi.spyOn(console, 'error').mockImplementation(() => {})

  await expect(runtime.documents.rename(owner, id, 'Second')).resolves.toBe(2)
  expect(log).toHaveBeenCalledWith(failure)
  const loaded = await store.load(id)
  expect(loaded.snapshotSeq).toBe(0)
  expect(loaded.updates).toHaveLength(2)

  writer.flush('retry-compact')
  await expect
    .poll(() => writer.messages)
    .toMatchObject([
      { type: 'persisted', seq: 1 },
      { type: 'persisted', seq: 2 },
      { type: 'persisted', seq: 2, requestId: 'retry-compact' },
    ])
  await expect.poll(async () => (await store.load(id)).snapshotSeq).toBe(2)
  expect(compact).toHaveBeenCalledTimes(2)
})

it('retries a transient append failure without another edit or flush', async () => {
  const id = await createFile()
  const writer = connect(id)
  await writer.synced

  const failure = new Error('Append failed')
  using append = vi
    .spyOn(DocumentStore.prototype, 'appendUpdates')
    .mockRejectedValueOnce(failure)
  using log = vi.spyOn(console, 'error').mockImplementation(() => {})

  meta(writer.doc).set('name', 'Retried')
  writer.flush('first-attempt')
  await expect
    .poll(() => writer.messages)
    .toMatchObject([
      { type: 'persist-error', code: 'PERSIST_FAILED', requestId: 'first-attempt' },
      { type: 'persisted', seq: 1 },
    ])
  expect(log).toHaveBeenCalledWith(failure)
  expect(append).toHaveBeenCalledTimes(2)
  expect((await store.load(id)).headSeq).toBe(1)
  expect(await (await request(`files/${id}`)).json()).toMatchObject({
    file: { name: 'Retried' },
  })
})

it('persists a direct-only rename and drains pending edits during shutdown', async () => {
  const id = await createFile()
  await request(`files/${id}`, 'PATCH', { name: 'Direct' })
  expect((await store.load(id)).headSeq).toBe(1)
  expect(runtime.collab.hocuspocus.documents.has(id)).toBe(false)
  const writer = connect(id)
  await writer.synced
  expect(YDocCodec.readMetaName(writer.doc)).toBe('Direct')
  meta(writer.doc).set('name', 'Shutdown')
  await expect
    .poll(() => YDocCodec.readMetaName(runtime.collab.hocuspocus.documents.get(id)!))
    .toBe('Shutdown')
  await runtime.close()
  disconnect()
  await start()
  const restored = connect(id)
  await restored.synced
  expect(YDocCodec.readMetaName(restored.doc)).toBe('Shutdown')
})

it('compacts a direct layer edit and restores the room after restart', async () => {
  const id = await createFile()
  const writer = connect(id)
  await writer.synced
  meta(writer.doc).set('name', 'Restored')
  writer.flush('first')
  await expect.poll(() => writer.messages.length).toBe(1)
  const page = [...graphs(writer.doc).keys()][0]
  const seq = await runtime.documents.mutate(owner, id, (doc) => {
    graphs(doc).get(page)!.set('name', 'Agent page')
  })
  expect(seq).toBe(2)
  await expect
    .poll(() => graphs(writer.doc).get(page)?.get('name'))
    .toBe('Agent page')
  expect(await store.load(id)).toMatchObject({
    headSeq: 2,
    snapshotSeq: 2,
    updates: [],
  })
  disconnect()
  await runtime.close()
  await start()
  const restored = connect(id)
  await restored.synced
  expect(YDocCodec.readMetaName(restored.doc)).toBe('Restored')
  expect(graphs(restored.doc).get(page)?.get('name')).toBe('Agent page')
})

it('closes deleted rooms without persisting queued edits on restore', async () => {
  const id = await createFile()
  const writer = connect(id)
  await writer.synced
  meta(writer.doc).set('name', 'Pending')
  await expect
    .poll(() => YDocCodec.readMetaName(runtime.collab.hocuspocus.documents.get(id)!))
    .toBe('Pending')
  await request(`files/${id}`, 'DELETE')
  expect(await writer.closed).toBe('File deleted')
  await expect.poll(() => runtime.collab.hocuspocus.documents.has(id)).toBe(false)
  await request(`files/${id}/restore`, 'POST')
  expect((await store.load(id)).headSeq).toBe(0)
  const restored = connect(id)
  await restored.synced
  expect(YDocCodec.readMetaName(restored.doc)).toBe('Initial')
})

it('refuses to replace the last healthy state with a pageless document', async () => {
  const id = await createFile()
  const before = await store.load(id)
  const writer = connect(id)
  await writer.synced
  graphs(writer.doc).clear()
  writer.flush('invalid')
  await expect
    .poll(() => writer.messages[0])
    .toEqual({
      type: 'persist-error',
      code: 'DOCUMENT_CORRUPTED',
      requestId: 'invalid',
    })
  expect(await store.load(id)).toEqual(before)
})

it.each(['repairable', 'corrupted'])(
  'protects a %s document during hydration',
  async (status) => {
    const id = await createFile()
    const { snapshot } = await store.load(id)
    const seed = new Y.Doc()
    try {
      Y.applyUpdate(seed, snapshot)
      if (status === 'repairable') {
        const pageIds = seed
          .getMap<Y.Map<Y.Array<string>>>(DOC_MAP_KEY)
          .get('meta')!
          .get('pageIds')!
        pageIds.delete(0, pageIds.length)
      } else graphs(seed).clear()
      await store.compact(id, 0, Y.encodeStateAsUpdate(seed))
    } finally {
      seed.destroy()
    }
    const client = connect(id)
    await client.synced
    if (status === 'repairable') {
      expect(YDocCodec.inspectYDoc(client.doc).status).toBe('healthy')
      expect((await store.load(id)).headSeq).toBe(1)
      return
    }
    meta(client.doc).set('name', 'Forbidden')
    await client.rejected
    expect((await store.load(id)).headSeq).toBe(0)
  },
)
