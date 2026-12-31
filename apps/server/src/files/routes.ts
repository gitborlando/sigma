import { zValidator } from '@hono/zod-validator'
import { Hono } from 'hono'
import { z } from 'zod'
import type { AuthSessionService } from '#server/auth/index'
import type { FileService } from '#server/files/file-service'
import { validateRequest } from '#server/shared/errors'

const id = z.string().uuid()
const name = z.string().trim().min(1)
const fileParam = zValidator('param', z.object({ id }), validateRequest)
const listQuery = zValidator(
  'query',
  z.object({
    scope: z.enum(['active', 'trash']).optional(),
    q: z.string().trim().optional(),
    cursor: z.string().optional(),
    limit: z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(50))
      .optional(),
  }),
  validateRequest,
)
const createBody = zValidator(
  'json',
  z.object({
    id: id.optional(),
    name: name.optional(),
    json: z.unknown().optional(),
  }),
  validateRequest,
)
const patchBody = zValidator(
  'json',
  z
    .object({
      visibility: z.enum(['private', 'link_view', 'link_edit']).optional(),
      name: name.optional(),
    })
    .refine((patch) => patch.visibility !== undefined || patch.name !== undefined),
  validateRequest,
)

export const createFileRoutes = (
  service: FileService,
  sessions: AuthSessionService,
) =>
  new Hono()
    .get('/', listQuery, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      return context.json(await service.list(actor, context.req.valid('query')))
    })
    .post('/', createBody, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      return context.json(await service.create(actor, context.req.valid('json')))
    })
    .get('/:id', fileParam, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      return context.json(await service.get(actor, context.req.valid('param').id))
    })
    .patch('/:id', fileParam, patchBody, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      return context.json(
        await service.patch(
          actor,
          context.req.valid('param').id,
          context.req.valid('json'),
        ),
      )
    })
    .delete('/:id', fileParam, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      return context.json(
        await service.softDelete(actor, context.req.valid('param').id),
      )
    })
    .post('/:id/restore', fileParam, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      return context.json(
        await service.restore(actor, context.req.valid('param').id),
      )
    })
    .delete('/:id/permanent', fileParam, async (context) => {
      const actor = await sessions.getActor(context.req.raw.headers)
      return context.json(
        await service.permanentDelete(actor, context.req.valid('param').id),
      )
    })
