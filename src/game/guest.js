import { MSG } from './protocol.js'
import { send, onMessage } from '../peer/connection.js'

/**
 * Guest side: forward inputs to host, relay host events to the UI.
 */
export function createGuestGame (conn, { onEvent }) {
  onMessage(conn, (message) => onEvent(message))

  conn.on('close', () => {
    onEvent({ type: 'disconnect' })
  })

  return {
    requestNavigate (title) {
      send(conn, { type: MSG.NAVIGATE, title })
    },
    sendScroll (top, width) {
      send(conn, { type: MSG.SCROLL, top, width })
    },
    destroy () {}
  }
}
