import { type ErrorHandler, Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import { HTTPException } from 'hono/http-exception'
import { AssetService } from '#server/assets/asset-service'
import { createAssetRoutes } from '#server/assets/routes'
import type { ObjectStorage } from '#server/assets/storage'
import {
  AuthSessionService,
  DevAuthService,
  createAuth,
  createDevAuthRoutes,
  createSessionRoutes,
} from '#server/auth/index'
import type { Config } from '#server/config'
import { CollabServer } from '#server/collab/server'
import type { PersistenceOptions } from '#server/documents/document-persistence'
import { DocumentService } from '#server/documents/document-service'
import { DocumentStore } from '#server/documents/document-store'
import type { Database } from '#server/db/client'
import { FileAccess } from '#server/files/file-access'
import { FileService } from '#server/files/file-service'
import { createFileRoutes } from '#server/files/routes'
import { HttpError } from '#server/shared/errors'

export type HealthDto = { ok: boolean }

export const createHealthRoutes = () =>
  new Hono().get('/health', (context) => context.json<HealthDto>({ ok: true }))

type AppDependencies = {
  db: Database
  config: Config
  storage: ObjectStorage
  persistence?: PersistenceOptions
}

export const createApiRoutes = (
  config: Config,
  sessions: AuthSessionService,
  files: FileService,
  assets: AssetService,
) => {
  return createHealthRoutes()
    .route('/session', createSessionRoutes(sessions, config))
    .route('/files', createFileRoutes(files, sessions))
    .route('/', createAssetRoutes(assets, sessions))
}

export const createApplication = ({
  db,
  config,
  storage,
  persistence,
}: AppDependencies) => {
  const auth = createAuth(db, config)
  const sessions = new AuthSessionService(auth)
  const access = new FileAccess(db)
  const collab = new CollabServer(
    sessions,
    access,
    new DocumentStore(db),
    persistence,
  )
  const documents = new DocumentService(access, collab)
  const files = new FileService(db, access, storage, collab, documents)
  const assets = new AssetService(db, access, storage)

  const app = new Hono().route(
    '/api',
    createApiRoutes(config, sessions, files, assets),
  )
  app.on(['GET', 'POST'], '/api/auth/*', (context) => auth.handler(context.req.raw))
  if (DevAuthService.enabled(config)) {
    app.route('/api/dev-auth', createDevAuthRoutes(auth))
  }

  if (config.webDistPath) app.route('/', createWebRoutes(config.webDistPath))
  app.notFound((context) =>
    context.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404),
  )
  app.onError(handleError)

  return { app, documents, collab }
}

const createWebRoutes = (root: string) =>
  new Hono().get(
    '*',
    (context, next) => {
      const path = context.req.path
      if (path === '/api' || path.startsWith('/api/') || path === '/collab')
        return context.notFound()

      return next()
    },
    serveStatic({ root }),
    serveStatic({ root, path: 'index.html' }),
  )

const handleError: ErrorHandler = (error, context) => {
  if (error instanceof HttpError) {
    const { status, code, message, details } = error
    return context.json({ error: { code, message, details } }, status)
  }

  if (error instanceof HTTPException) {
    return context.json(
      { error: { code: 'HTTP_ERROR', message: error.message } },
      error.status,
    )
  }

  console.error(error)
  return context.json(
    { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
    500,
  )
}

export const createApp = (deps: AppDependencies) => createApplication(deps).app
