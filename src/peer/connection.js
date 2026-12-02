import Peer from 'peerjs'
import { debugProtocol } from '../debug.js'

/**
 * Create a host peer that waits for one guest connection.
 * @param {{ onPeerId: (id: string) => void, onConnection: (conn: import('peerjs').DataConnection) => void, onError?: (err: Error) => void }} handlers
 */
export function createHost ({ onPeerId, onConnection, onError }) {
  const peer = new Peer()
  let accepted = false

  peer.on('open', (id) => onPeerId(id))

  peer.on('connection', (conn) => {
    if (accepted) {
      conn.on('open', () => conn.close())
      return
    }
    accepted = true
    conn.on('open', () => onConnection(conn))
  })

  peer.on('error', (err) => onError?.(err))
  return peer
}

/**
 * Join a host by PeerJS id.
 * @param {string} hostId
 * @param {{ onPeerId?: (id: string) => void, onConnection: (conn: import('peerjs').DataConnection) => void, onError?: (err: Error) => void }} handlers
 */
export function joinHost (hostId, { onPeerId, onConnection, onError }) {
  const peer = new Peer()

  peer.on('open', (id) => {
    onPeerId?.(id)
    const conn = peer.connect(hostId, { reliable: true })
    conn.on('open', () => onConnection(conn))
    conn.on('error', (err) => onError?.(err))
  })

  peer.on('error', (err) => onError?.(err))
  return peer
}

export function send (conn, message) {
  if (!conn || !conn.open) return
  debugProtocol('out', message)
  conn.send(message)
}

export function onMessage (conn, handler) {
  conn.on('data', (data) => {
    if (data && typeof data === 'object' && data.type) {
      debugProtocol('in', data)
      handler(data)
    }
  })
}
