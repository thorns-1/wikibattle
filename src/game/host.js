import { MSG, HINT_MS, BACKLINKS_MS } from './protocol.js'
import { send, onMessage } from '../peer/connection.js'
import { getPage, linksTo, getHint, getBacklinks, normalizeTitle, clearPageCache } from '../wiki/api.js'
import { randomPair, loadPages } from '../wiki/pages.js'

/**
 * Host-authoritative game over a PeerJS DataConnection.
 */
export function createHostGame (conn, { hostPeerId, guestPeerId, onEvent }) {
  /** @type {null | { origin: string, goal: string, startedAt: number, paths: Record<string, { page: string, time: number }[]>, over: boolean }} */
  let round = null
  let hintTimer = null
  let backlinksTimer = null

  const emitLocal = (message) => onEvent(message)

  const broadcast = (message) => {
    send(conn, message)
    emitLocal(message)
  }

  function currentPage (playerId) {
    const path = round?.paths[playerId]
    if (!path || path.length === 0) return null
    return path[path.length - 1].page
  }

  function clearTimers () {
    if (hintTimer) clearTimeout(hintTimer)
    if (backlinksTimer) clearTimeout(backlinksTimer)
    hintTimer = null
    backlinksTimer = null
  }

  async function startRound (pair) {
    clearTimers()
    clearPageCache()
    await loadPages()
    const [origin, goal] = pair || randomPair()

    round = {
      origin,
      goal,
      startedAt: Date.now(),
      paths: {
        [hostPeerId]: [],
        [guestPeerId]: []
      },
      over: false
    }

    const startMsg = {
      type: MSG.START,
      origin,
      goal,
      hostId: hostPeerId,
      guestId: guestPeerId,
      startedAt: round.startedAt
    }
    broadcast(startMsg)

    await navigatePlayer(hostPeerId, origin, { force: true })
    await navigatePlayer(guestPeerId, origin, { force: true })

    hintTimer = setTimeout(async () => {
      if (!round || round.over) return
      try {
        const text = await getHint(round.goal)
        broadcast({ type: MSG.HINT, text })
      } catch (err) {
        console.warn('hint failed', err)
      }
    }, HINT_MS)

    backlinksTimer = setTimeout(async () => {
      if (!round || round.over) return
      try {
        const titles = await getBacklinks(round.goal)
        broadcast({ type: MSG.BACKLINKS, titles })
      } catch (err) {
        console.warn('backlinks failed', err)
      }
    }, BACKLINKS_MS)
  }

  async function navigatePlayer (playerId, to, { force = false } = {}) {
    if (!round || round.over) return
    const title = to == null ? null : normalizeTitle(to)

    if (!force && title != null) {
      const from = currentPage(playerId)
      if (!from) return
      try {
        const page = await getPage(from)
        if (!linksTo(page, title)) {
          return
        }
      } catch (err) {
        console.warn('navigate validation failed', err)
        return
      }
    }

    if (title == null) {
      round.paths[playerId] = []
    } else {
      round.paths[playerId].push({ page: title, time: Date.now() })
    }

    broadcast({ type: MSG.NAVIGATED, playerId, title })

    if (title != null && normalizeTitle(title) === normalizeTitle(round.goal)) {
      endRound(playerId)
    }
  }

  function endRound (winnerId) {
    if (!round || round.over) return
    round.over = true
    clearTimers()
    broadcast({
      type: MSG.GAME_OVER,
      winnerId,
      paths: round.paths
    })
  }

  function handleMessage (message) {
    if (!round || round.over) {
      if (message.type === MSG.NAVIGATE) return
    }

    switch (message.type) {
      case MSG.NAVIGATE:
        navigatePlayer(guestPeerId, message.title)
        break
      case MSG.SCROLL:
        emitLocal({ ...message, playerId: guestPeerId })
        // host does not need to echo scroll back to guest about themselves
        break
      default:
        break
    }
  }

  onMessage(conn, handleMessage)

  conn.on('close', () => {
    if (round && !round.over) {
      endRound(hostPeerId)
    }
    clearTimers()
  })

  return {
    startRound,
    /** Local player (host) requested a navigation */
    requestNavigate (title) {
      return navigatePlayer(hostPeerId, title)
    },
    /** Host scroll → send to guest */
    sendScroll (top, width) {
      send(conn, { type: MSG.SCROLL, playerId: hostPeerId, top, width })
    },
    destroy () {
      clearTimers()
    }
  }
}
