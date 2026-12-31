import { Hono } from 'hono'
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
import type { Database } from '#server/db/client'
import { FileAccess } from '#server/files/file-access'
import { FileService } from '#server/files/file-service'
import { createFileRoutes } from '#server/files/routes'
import { HttpError } from '#server/shared/errors'

export type HealthDto = { ok: boolean }

export const createHealthRoutes = () =>
  new Hono().get('/health', (context) => context.json<HealthDto>({ ok: true }))

type AppDependencies = { db: Database; config: Config; storage: ObjectStorage }

export const createApiRoutes = (
  { db, config, storage }: AppDependencies,
  auth: ReturnType<typeof createAuth>,
) => {
  const sessions = new AuthSessionService(auth)
  const access = new FileAccess(db)
  const files = new FileService(db, access, storage)
  const assets = new AssetService(db, access, storage)

  return createHealthRoutes()
    .route('/session', createSessionRoutes(sessions, config))
    .route('/files', createFileRoutes(files, sessions))
    .route('/', createAssetRoutes(assets, sessions))
}

export const createApp = (deps: AppDependencies) => {
  const { db, config } = deps
  const auth = createAuth(db, config)
  const app = new Hono().route('/api', createApiRoutes(deps, auth))
  app.on(['GET', 'POST'], '/api/auth/*', (context) => auth.handler(context.req.raw))
  if (DevAuthService.enabled(config)) {
    app.route('/api/dev-auth', createDevAuthRoutes(auth))
  }

  app.onError((error, context) => {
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
  })
  return app
}
