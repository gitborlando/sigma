import { Service } from '@gitborlando/di-service'
import { createAuthClient } from 'better-auth/client'
import type { InferResponseType } from 'hono/client'
import { api, apiFetch } from 'src/global/api/client'

type Session = InferResponseType<typeof api.session.me.$get>
const createClient = () =>
  createAuthClient({
    baseURL:
      typeof location !== 'undefined' ? location.origin : 'http://localhost:5173',
    basePath: '/api/auth',
  })

export class AuthAPI extends Service {
  private client?: ReturnType<typeof createClient>
  private user: Session['user'] = null

  private get auth() {
    return (this.client ??= createClient())
  }

  getCapabilities = async () => (await api.session.capabilities.$get()).json()

  getUser = async () => {
    const { user } = await (await api.session.me.$get()).json()

    this.user = user
    return user
  }

  getCachedUser = () => this.user

  signInWithGoogle = async (callbackURL = '/') => {
    const { error } = await this.auth.signIn.social({
      provider: 'google',
      callbackURL,
    })
    if (error) throw error
  }

  signInDev = async (account: string) => {
    const response = await apiFetch('/api/dev-auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account }),
    })
    const { user }: Session = await response.json()

    this.user = user
    return user
  }

  signOut = async () => {
    const { error } = await this.auth.signOut()
    if (error) throw error

    this.user = null
  }
}
