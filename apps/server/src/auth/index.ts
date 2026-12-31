import type { Config } from '#server/config'
import type { Database } from '#server/db/client'
import * as schema from '#server/db/schema/index'
import { validateRequest } from '#server/shared/errors'
import { zValidator } from '@hono/zod-validator'
import { betterAuth, type User } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAuthEndpoint } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'
import { Hono } from 'hono'
import { z } from 'zod'

export type Actor = {
  id: string
  name: string
  email: string
  avatar: string | null
}

const toActor = ({ id, name, email, image }: User): Actor => ({
  id,
  name,
  email,
  avatar: image ?? null,
})

const loginBody = z.object({
  account: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{0,63}$/),
})

export class DevAuthService {
  static enabled = (config: Config) =>
    config.enableDevLogin && config.nodeEnv !== 'production'

  // A pathless endpoint is callable through auth.api only, never through /api/auth/*.
  static plugin = () => ({
    id: 'sigma-dev-login',
    endpoints: {
      devLogin: createAuthEndpoint(
        { method: 'POST', body: loginBody },
        async (context) => {
          const { internalAdapter } = context.context
          const { account } = context.body
          const email = `${account}@dev.sigma.invalid`

          const existing = await internalAdapter.findUserByEmail(email)
          const user =
            existing?.user ??
            (await internalAdapter.createUser(
              { name: account, email, emailVerified: false },
              { method: 'sigma-dev-login' },
            ))

          const session = await internalAdapter.createSession(user.id)
          await setSessionCookie(context, { session, user })
          return context.json({ user: toActor(user) })
        },
      ),
    },
  })
}

export const createAuth = (db: Database, config: Config) => {
  const { googleClientId, googleClientSecret } = config

  return betterAuth({
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    secret: config.betterAuthSecret,
    baseURL: config.publicOrigin,
    basePath: '/api/auth',
    trustedOrigins: [config.publicOrigin],
    emailAndPassword: { enabled: false },
    socialProviders:
      googleClientId && googleClientSecret
        ? { google: { clientId: googleClientId, clientSecret: googleClientSecret } }
        : {},
    plugins: DevAuthService.enabled(config) ? [DevAuthService.plugin()] : [],
  })
}

type Auth = ReturnType<typeof createAuth>

export class AuthSessionService {
  private readonly auth: Auth

  constructor(auth: Auth) {
    this.auth = auth
  }

  getActor = async (headers: Headers): Promise<Actor | null> => {
    const session = await this.auth.api.getSession({ headers })
    return session ? toActor(session.user) : null
  }
}

export const createSessionRoutes = (
  sessions: AuthSessionService,
  config: Config,
) => {
  return new Hono()
    .get('/capabilities', (context) =>
      context.json({
        googleEnabled: config.googleEnabled,
        devLoginEnabled: DevAuthService.enabled(config),
      }),
    )
    .get('/me', async (context) =>
      context.json({ user: await sessions.getActor(context.req.raw.headers) }),
    )
}

export const createDevAuthRoutes = (auth: Auth) =>
  new Hono().post(
    '/login',
    zValidator('json', loginBody, validateRequest),
    (context) => {
      return auth.api.devLogin({
        body: context.req.valid('json'),
        headers: context.req.raw.headers,
        asResponse: true,
      })
    },
  )
