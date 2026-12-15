import {
  RealtimeAPI,
  type RealtimeChannel,
  type RealtimePresenceMeta,
} from '@sigma/api'
import type { RealtimeChannel as SupabaseChannel } from '@supabase/supabase-js'
import { supabase } from '../client'

function isPresenceMeta(presence: unknown): presence is RealtimePresenceMeta {
  if (!presence || typeof presence !== 'object' || !('clientId' in presence))
    return false

  return (
    typeof presence.clientId === 'number' &&
    Number.isSafeInteger(presence.clientId) &&
    presence.clientId >= 0 &&
    (!('userId' in presence) ||
      presence.userId === undefined ||
      typeof presence.userId === 'string') &&
    (!('userName' in presence) ||
      presence.userName === undefined ||
      typeof presence.userName === 'string') &&
    (!('userAvatar' in presence) ||
      presence.userAvatar === undefined ||
      typeof presence.userAvatar === 'string')
  )
}

class SupabaseRealtimeChannel implements RealtimeChannel {
  private subscription?: Promise<void>
  private cancelSubscribe?: (error: Error) => void
  private closed = false

  constructor(private readonly channel: SupabaseChannel) {}

  private get connected() {
    return this.channel.state === 'joined' && supabase.realtime.isConnected()
  }

  send(event: string, payload: Record<string, unknown>) {
    if (this.closed || !this.connected) return
    this.channel.send({ type: 'broadcast', event, payload }).catch(() => {})
  }

  async track(presence: RealtimePresenceMeta) {
    if (this.closed || !this.connected) return
    const status = await this.channel.track(presence)
    if (status !== 'ok') throw new Error(`Realtime presence track failed: ${status}`)
  }

  onBroadcast(event: string, listener: (payload: unknown) => void) {
    this.channel.on('broadcast', { event }, ({ payload }) => listener(payload))
  }

  onPresenceLeave(listener: (presences: RealtimePresenceMeta[]) => void) {
    this.channel.on<RealtimePresenceMeta>(
      'presence',
      { event: 'leave' },
      ({ leftPresences }) => listener(leftPresences.filter(isPresenceMeta)),
    )
  }

  onPresenceSync(listener: (presences: RealtimePresenceMeta[]) => void) {
    this.channel.on('presence', { event: 'sync' }, () => {
      const presences: unknown[] = Object.values(this.channel.presenceState()).flat()
      listener(presences.filter(isPresenceMeta))
    })
  }

  subscribe(onReconnect?: () => void) {
    return (this.subscription ??= this.join(onReconnect))
  }

  private async join(onReconnect?: () => void) {
    const { data: auth, error } = await supabase.auth.getSession()
    if (error) throw error
    if (!auth.session) throw new Error('User not authenticated')
    if (this.closed) throw new Error('Realtime channel closed')

    await supabase.realtime.setAuth()
    if (this.closed) throw new Error('Realtime channel closed')

    return new Promise<void>((resolve, reject) => {
      let joined = false
      this.cancelSubscribe = reject
      this.channel.subscribe((status, error) => {
        if (this.closed) return
        if (status !== 'SUBSCRIBED') {
          reject(error ?? new Error(`Realtime subscription failed: ${status}`))
          return
        }
        if (joined) onReconnect?.()
        joined = true
        resolve()
      })
    }).finally(() => {
      this.cancelSubscribe = undefined
    })
  }

  async close() {
    if (this.closed) return
    this.closed = true
    this.cancelSubscribe?.(new Error('Realtime channel closed'))

    try {
      if (this.connected) await this.channel.untrack()
    } finally {
      await supabase.removeChannel(this.channel)
    }
  }
}

export class SupabaseRealtimeAPI extends RealtimeAPI {
  joinFileRoom(fileId: string, clientKey: string) {
    const channel = supabase.channel(`file:${fileId}`, {
      config: {
        private: true,
        broadcast: { self: false },
        presence: { key: clientKey },
      },
    })
    return new SupabaseRealtimeChannel(channel)
  }
}
