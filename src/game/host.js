import { MSG, HINT_MS, BACKLINKS_MS } from './protocol.js'
import { send, onMessage } from '../peer/connection.js'
import {
  getPage,
  linksTo,
  getHint,
  getBacklinks,
  normalizeTitle,
  sameTitle,
  clearPageCache
} from '../wiki/api.js'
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
    const [rawOrigin, rawGoal] = pair || randomPair()

    // Resolve redirects so the Target header and win check use canonical titles.
    const [originPage, goalPage] = await Promise.all([
      getPage(rawOrigin),
      getPage(rawGoal)
    ])
    const origin = originPage.title
    const goal = goalPage.title

    if (!sameTitle(rawOrigin, origin) || !sameTitle(rawGoal, goal)) {
      console.info('[wikibattle] canonicalized start pair', {
        origin: { from: rawOrigin, to: origin },
        goal: { from: rawGoal, to: goal }
      })
    }

    round = {
      origin,
      goal,
      startedAt: Date.now(),
      paths: {
        [hostPeerId]: [],
        [guestPeerId]: []
      },
      over: false,
      hintSent: false,
      backlinksSent: false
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

    hintTimer = setTimeout(() => { revealHint() }, HINT_MS)
    backlinksTimer = setTimeout(() => { revealBacklinks() }, BACKLINKS_MS)
  }

  async function revealHint () {
    if (!round || round.over || round.hintSent) return
    round.hintSent = true
    if (hintTimer) {
      clearTimeout(hintTimer)
      hintTimer = null
    }
    try {
      const text = await getHint(round.goal)
      if (!round || round.over) return
      broadcast({ type: MSG.HINT, text })
    } catch (err) {
      console.warn('hint failed', err)
      if (round) round.hintSent = false
    }
  }

  async function revealBacklinks () {
    if (!round || round.over || round.backlinksSent) return
    round.backlinksSent = true
    if (backlinksTimer) {
      clearTimeout(backlinksTimer)
      backlinksTimer = null
    }
    try {
      const titles = await getBacklinks(round.goal)
      if (!round || round.over) return
      broadcast({ type: MSG.BACKLINKS, titles })
    } catch (err) {
      console.warn('backlinks failed', err)
      if (round) round.backlinksSent = false
    }
  }

  /** First press: hint. Second press (hint already shown): backlinks. */
  async function forceAssist () {
    if (!round || round.over) return
    if (!round.hintSent) return revealHint()
    if (!round.backlinksSent) return revealBacklinks()
  }

  async function navigatePlayer (playerId, to, { force = false } = {}) {
    if (!round || round.over) return
    const requested = to == null ? null : normalizeTitle(to)

    if (!force && requested != null) {
      const from = currentPage(playerId)
      if (!from) {
        console.warn('[wikibattle] navigate rejected: no current page', { playerId, requested })
        return
      }
      try {
        const page = await getPage(from)
        if (!linksTo(page, requested)) {
          console.warn('[wikibattle] navigate rejected: page does not link to target', {
            playerId,
            from,
            requested
          })
          return
        }
      } catch (err) {
        console.warn('[wikibattle] navigate validation failed', { playerId, from, requested, err })
        return
      }
    }

    let title = requested
    if (requested != null) {
      try {
        const dest = await getPage(requested)
        title = dest.title
        if (!sameTitle(requested, title)) {
          console.info('[wikibattle] navigated via redirect', { requested, canonical: title })
        }
      } catch (err) {
        console.warn('[wikibattle] failed to resolve destination page', { requested, err })
        return
      }
    }

    if (title == null) {
      round.paths[playerId] = []
    } else {
      round.paths[playerId].push({ page: title, time: Date.now() })
    }

    broadcast({ type: MSG.NAVIGATED, playerId, title })

    if (title != null && sameTitle(title, round.goal)) {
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
      if (message.type === MSG.NAVIGATE) {
        console.warn('[wikibattle] navigate ignored: round not active', message.title)
        return
      }
    }

    switch (message.type) {
      case MSG.NAVIGATE:
        navigatePlayer(guestPeerId, message.title)
        break
      case MSG.SCROLL:
        emitLocal({ ...message, playerId: guestPeerId })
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
    forceAssist,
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
