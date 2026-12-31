import { Hono } from 'hono'

export type HealthDto = { ok: boolean }

export const apiRoutes = new Hono().get('/health', (context) =>
  context.json<HealthDto>({ ok: true }),
)

export const app = new Hono().route('/api', apiRoutes)
