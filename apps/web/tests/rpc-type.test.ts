import type { AppType } from '@sigma/server/rpc'
import { hc, type InferResponseType } from 'hono/client'
import { expectTypeOf, it } from 'vitest'

it('infers the health DTO from the server route', () => {
  const client = hc<AppType>('/api')
  type Health = InferResponseType<typeof client.health.$get>
  expectTypeOf<Health>().toEqualTypeOf<{ ok: boolean }>()
})
