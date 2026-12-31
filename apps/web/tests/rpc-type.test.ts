import type { AppType } from '@sigma/server/rpc'
import { hc, type InferRequestType, type InferResponseType } from 'hono/client'
import { AuthAPI } from 'src/global/api/auth'
import { expect, expectTypeOf, it, vi } from 'vitest'

it.each([undefined, 'https://editor.example.org'])(
  'lets Better Auth parse error responses with location %s',
  async (origin) => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: 'SESSION_EXPIRED', message: 'Expired' },
          { status: 401 },
        ),
      )
    vi.stubGlobal('location', origin ? new URL(origin) : undefined)
    vi.stubGlobal('fetch', fetch)
    const auth = new AuthAPI()
    try {
      await expect(auth.signOut()).rejects.toMatchObject({
        status: 401,
        code: 'SESSION_EXPIRED',
        message: 'Expired',
      })
      expect(String(fetch.mock.calls[0][0])).toBe(
        `${origin ?? 'http://localhost:5173'}/api/auth/sign-out`,
      )
    } finally {
      auth.dispose()
      vi.unstubAllGlobals()
    }
  },
)

it('infers the health DTO from the server route', () => {
  const client = hc<AppType>('/api')
  type Health = InferResponseType<typeof client.health.$get>
  expectTypeOf<Health>().toEqualTypeOf<{ ok: boolean }>()
})

it('infers session and file DTOs without exposing database dates', () => {
  const client = hc<AppType>('/api')
  type Capabilities = InferResponseType<typeof client.session.capabilities.$get, 200>
  expectTypeOf<Capabilities>().toEqualTypeOf<{
    googleEnabled: boolean
    devLoginEnabled: boolean
  }>()
  type Me = InferResponseType<typeof client.session.me.$get, 200>
  expectTypeOf<Me>().toEqualTypeOf<{
    user: { id: string; name: string; email: string; avatar: string | null } | null
  }>()

  type Page = InferResponseType<typeof client.files.$get, 200>
  expectTypeOf<Page['nextCursor']>().toEqualTypeOf<string | null>()
  expectTypeOf<Page['items'][number]>().toMatchTypeOf<{
    id: string
    editedAt: string
  }>()
  const file = client.files[':id']
  type Detail = InferResponseType<typeof file.$get, 200>
  expectTypeOf<Detail['role']>().toEqualTypeOf<'owner' | 'editor' | 'viewer'>()
  expectTypeOf<Detail['file']['visibility']>().toEqualTypeOf<
    'private' | 'link_view' | 'link_edit'
  >()
})

it('infers asset registration, upload and completion routes', () => {
  const client = hc<AppType>('/api')
  const register = client.files[':id'].assets.$post
  type Registration = InferRequestType<typeof register>
  expectTypeOf<Registration['json']>().toMatchTypeOf<{
    kind: 'image' | 'thumbnail'
    mimeType: string
    size: number
  }>()
  type Upload = InferResponseType<typeof register>
  expectTypeOf<Upload['status']>().toEqualTypeOf<'pending' | 'ready'>()
  expectTypeOf<Extract<Upload, { status: 'ready' }>>().toEqualTypeOf<{
    status: 'ready'
    assetId: string
  }>()
  expectTypeOf<Extract<Upload, { status: 'pending' }>>().toMatchTypeOf<{
    assetId: string
    uploadUrl: string
    uploadMethod: 'PUT'
    uploadHeaders: Record<string, string>
  }>()
  const asset = client.assets[':id']
  expectTypeOf(asset.upload.$put).toBeFunction()
  expectTypeOf(asset.complete.$post).toBeFunction()
  expectTypeOf(asset.content.$get).toBeFunction()
})
