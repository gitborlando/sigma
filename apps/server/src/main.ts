import { serve } from '@hono/node-server'
import { app } from '#server/app'

serve({ fetch: app.fetch, port: Number(process.env.PORT ?? 3000) })
