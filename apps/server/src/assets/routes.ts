import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'
import { type AssetService, createAssetBody } from '#server/assets/asset-service'
import type { AuthSessionService } from '#server/auth/index'
import { validateRequest } from '#server/shared/errors'

const idParam = zValidator(
  'param',
  z.object({ id: z.string().uuid() }),
  validateRequest,
)
const createBody = zValidator('json', createAssetBody, validateRequest)

export const createAssetRoutes = (
  service: AssetService,
  sessions: AuthSessionService,
) =>
  new Hono()
    .post('/files/:id/assets', idParam, createBody, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      const registration = await service.create(
        actor,
        context.req.valid('param').id,
        context.req.valid('json'),
      )

      return context.json(registration)
    })
    .put('/assets/:id/upload', idParam, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      await service.upload(
        actor,
        context.req.valid('param').id,
        context.req.raw.body,
      )

      return context.json({ ok: true })
    })
    .post('/assets/:id/complete', idParam, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      const asset = await service.complete(actor, context.req.valid('param').id)

      return context.json(asset)
    })
    .get('/assets/:id/content', idParam, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      const { body, mimeType } = await service.content(
        actor,
        context.req.valid('param').id,
      )

      return new Response(body, {
        headers: {
          'Content-Type': mimeType,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, max-age=3600',
        },
      })
    })
