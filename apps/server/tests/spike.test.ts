import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import {
  HocuspocusProvider,
  MessageType,
  type onMessageParameters,
} from '@hocuspocus/provider'
import { Hocuspocus } from '@hocuspocus/server'
import { getRequestListener } from '@hono/node-server'
import { betterAuth } from 'better-auth'
import { fromNodeHeaders } from 'better-auth/node'
import { Client } from 'pg'
import { expect, it } from 'vitest'
import { WebSocket, WebSocketServer } from 'ws'
import * as Y from 'yjs'
import { Hono } from 'hono'
import { createHealthRoutes } from '#server/app'

const createAuth = () =>
  betterAuth({
    baseURL: 'http://localhost:3000',
    secret: randomUUID(),
    emailAndPassword: { enabled: true },
  })

const signUp = async (auth: ReturnType<typeof createAuth>, name: string) => {
  const response = await auth.api.signUpEmail({
    body: { name, email: `${name}@example.com`, password: randomUUID() },
    asResponse: true,
  })
  expect(response.status).toBe(200)
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

const createCollaboration = (auth: ReturnType<typeof createAuth>, db: Client) =>
  new Hocuspocus({
    debounce: 20,
    async onAuthenticate({ requestHeaders, connectionConfig }) {
      const session = await auth.api.getSession({ headers: requestHeaders })
      if (!session) throw new Error('Session required')
      connectionConfig.readOnly = session.user.email === 'reader@example.com'
    },
    async onStoreDocument({ document }) {
      // A single statement commits before pg resolves the query (autocommit).
      await db.query('INSERT INTO snapshots (snapshot) VALUES ($1)', [
        Buffer.from(Y.encodeStateAsUpdate(document)),
      ])
      document.broadcastStateless(JSON.stringify({ type: 'persisted' }))
    },
  })

const listen = async (collaboration: Hocuspocus) => {
  const app = new Hono().route('/api', createHealthRoutes())
  const server = createServer(getRequestListener(app.fetch))
  const sockets = new WebSocketServer({ server, path: '/collab' })
  sockets.on('connection', (socket, incoming) => {
    const request = new Request(`http://${incoming.headers.host}${incoming.url}`, {
      headers: fromNodeHeaders(incoming.headers),
    })
    const connection = collaboration.handleConnection(socket, request)
    socket.on('message', (frame) => {
      if (Buffer.isBuffer(frame)) connection.handleMessage(frame)
      else socket.close(1003)
    })
    socket.on('close', () => connection.handleClose())
  })

  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected TCP')
  return { server, sockets, host: `127.0.0.1:${address.port}` }
}

const connect = (host: string, cookie: string) => {
  const synced = Promise.withResolvers<void>()
  const persisted = Promise.withResolvers<string>()
  const rejected = Promise.withResolvers<void>()
  const provider = new HocuspocusProvider({
    name: 'spike',
    url: `ws://${host}/collab`,
    WebSocketPolyfill: class extends WebSocket {
      constructor(url: string) {
        super(url, { headers: { Cookie: cookie } })
      }
    },
    onSynced: ({ state }) => state && synced.resolve(),
    onAuthenticationFailed: ({ reason }) => synced.reject(new Error(reason)),
    onStateless: ({ payload }) => persisted.resolve(payload),
  })
  provider.on('message', ({ message }: onMessageParameters) => {
    message.readVarString() // document address
    if (message.readVarUint() === MessageType.SyncStatus && !message.readVarUint())
      rejected.resolve()
  })
  return { provider, synced, persisted, rejected }
}

const checkSnapshot = async (db: Client) => {
  const snapshot = new Y.Doc()
  try {
    const result = await db.query('SELECT snapshot FROM snapshots')
    expect(result.rows).toHaveLength(1)
    Y.applyUpdate(snapshot, result.rows[0].snapshot)
    expect(snapshot.getMap().get('client')).toBe('saved')
  } finally {
    snapshot.destroy()
  }
}

const checkDirectAndReadOnly = async (
  collaboration: Hocuspocus,
  writer: HocuspocusProvider,
  reader: ReturnType<typeof connect>,
) => {
  await reader.synced.promise
  expect(reader.provider.authorizedScope).toBe('readonly')
  const direct = await collaboration.openDirectConnection('spike')
  try {
    await direct.transact((doc) => doc.getMap().set('server', 'online'))
    await expect.poll(() => writer.document.getMap().get('server')).toBe('online')
    await expect
      .poll(() => reader.provider.document.getMap().get('server'))
      .toBe('online')

    reader.provider.document.getMap().set('forbidden', true)
    await reader.rejected.promise
    expect(direct.document?.getMap().toJSON()).toEqual({
      client: 'saved',
      server: 'online',
    })
    expect(writer.document.getMap().has('forbidden')).toBe(false)
  } finally {
    await direct.disconnect()
  }
}

it('shares HTTP and cookie-authenticated collaboration, commits and enforces read-only', async () => {
  const db = new Client({
    connectionString:
      process.env.DATABASE_URL ??
      `postgresql://sigma:sigma@localhost:${process.env.POSTGRES_PORT ?? 5432}/sigma`,
  })
  await db.connect()
  try {
    await db.query('CREATE TEMP TABLE snapshots (snapshot bytea NOT NULL)')
    const auth = createAuth()
    const collaboration = createCollaboration(auth, db)
    const { server, sockets, host } = await listen(collaboration)
    const clients: HocuspocusProvider[] = []
    try {
      const health = await fetch(`http://${host}/api/health`)
      expect(health.status).toBe(200)
      expect(await health.json()).toEqual({ ok: true })

      const writer = connect(host, await signUp(auth, 'writer'))
      clients.push(writer.provider)
      await writer.synced.promise
      expect(writer.provider.authorizedScope).toBe('read-write')
      writer.provider.document.getMap().set('client', 'saved')
      expect(JSON.parse(await writer.persisted.promise)).toEqual({
        type: 'persisted',
      })
      await checkSnapshot(db)

      const reader = connect(host, await signUp(auth, 'reader'))
      clients.push(reader.provider)
      await checkDirectAndReadOnly(collaboration, writer.provider, reader)
    } finally {
      for (const provider of clients) {
        provider.destroy()
        provider.document.destroy()
      }
      sockets.close()
      await collaboration.destroy()
      await server[Symbol.asyncDispose]()
    }
  } finally {
    await db.end() // PostgreSQL drops the session-local temporary table.
  }
})
