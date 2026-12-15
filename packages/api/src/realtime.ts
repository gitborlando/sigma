import { Service } from '@gitborlando/di-service'

export type RealtimePresenceMeta = {
  clientId: number
  userId?: string
  userName?: string
  userAvatar?: string
}

export interface RealtimeChannel {
  send(event: string, payload: Record<string, unknown>): void
  track(presence: RealtimePresenceMeta): Promise<void>
  onBroadcast(event: string, listener: (payload: unknown) => void): void
  onPresenceLeave(listener: (presences: RealtimePresenceMeta[]) => void): void
  onPresenceSync(listener: (presences: RealtimePresenceMeta[]) => void): void
  subscribe(onReconnect?: () => void): Promise<void>
  close(): Promise<void>
}

export abstract class RealtimeAPI extends Service {
  abstract joinFileRoom(fileId: string, clientKey: string): RealtimeChannel
}
