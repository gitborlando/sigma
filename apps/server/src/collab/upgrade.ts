import type { IncomingMessage, Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { fromNodeHeaders } from 'better-auth/node'
import { WebSocketServer } from 'ws'
import type { CollabServer } from '#server/collab/server'

export const mountUpgrade = (
  server: Server,
  collab: CollabServer,
  publicOrigin: string,
) => {
  const sockets = new WebSocketServer({ noServer: true })
  const upgrade = (incoming: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (incoming.url?.split('?')[0] !== '/collab') {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n')
      return
    }
    const { origin } = incoming.headers
    if (origin !== undefined && origin !== publicOrigin) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    const request = new Request(new URL(incoming.url, publicOrigin), {
      headers: fromNodeHeaders(incoming.headers),
    })
    sockets.handleUpgrade(incoming, socket, head, (ws) => {
      const connection = collab.hocuspocus.handleConnection(ws, request)
      ws.on('message', (frame, binary) => {
        if (binary && Buffer.isBuffer(frame)) connection.handleMessage(frame)
        else ws.close(1003)
      })
      ws.on('error', () => ws.terminate())
      ws.once('close', () => connection.handleClose())
    })
  }
  server.on('upgrade', upgrade)
  return {
    stop: () => server.off('upgrade', upgrade),
    close: async () => {
      for (const socket of sockets.clients) socket.terminate()
      await new Promise<void>((resolve) => sockets.close(() => resolve()))
    },
  }
}
