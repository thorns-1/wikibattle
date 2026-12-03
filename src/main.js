import './style.css'
import { createHost, joinHost } from './peer/connection.js'
import { createHostGame } from './game/host.js'
import { createGuestGame } from './game/guest.js'
import { MSG } from './game/protocol.js'
import { getPage } from './wiki/api.js'
import { loadPages } from './wiki/pages.js'
import { mountArticle } from './wiki/render.js'
import { initTheme, toggleTheme, themeToggleLabel } from './theme.js'
import {
  renderHome,
  renderHostWaiting,
  renderJoin,
  renderGameShell,
  escapeHtml,
  inviteUrl
} from './ui/screens.js'

const app = document.querySelector('#app')

initTheme()
app.addEventListener('click', (event) => {
  if (event.target.closest('[data-theme-toggle]')) {
    toggleTheme()
  }
})

/** @type {import('peerjs').Peer | null} */
let peer = null
/** @type {ReturnType<typeof createHostGame> | ReturnType<typeof createGuestGame> | null} */
let game = null
/** @type {(() => void) | null} */
let unmountYou = null
/** @type {(() => void) | null} */
let unmountOpp = null

const state = {
  role: null,
  myId: null,
  oppId: null,
  origin: null,
  goal: null,
  myPath: [],
  oppPath: []
}

loadPages().catch((err) => console.warn('pages preload', err))

bootFromUrl()

function readJoinParam () {
  const params = new URLSearchParams(window.location.search)
  return (params.get('join') || '').trim()
}

function clearJoinParam () {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('join')) return
  url.searchParams.delete('join')
  const next = `${url.pathname}${url.search}${url.hash}`
  window.history.replaceState({}, '', next || url.pathname)
}

function bootFromUrl () {
  const joinId = readJoinParam()
  if (joinId) {
    showJoin(joinId)
    return
  }
  showHome()
}

async function copyText (text, fallbackLabel) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    window.prompt(fallbackLabel || 'Copy this:', text)
  }
}

function cleanupSession () {
  unmountYou?.()
  unmountOpp?.()
  unmountYou = null
  unmountOpp = null
  game?.destroy?.()
  game = null
  peer?.destroy()
  peer = null
  state.role = null
  state.myId = null
  state.oppId = null
  state.origin = null
  state.goal = null
  state.myPath = []
  state.oppPath = []
}

function showHome () {
  cleanupSession()
  clearJoinParam()
  renderHome(app, {
    onCreate: startHost,
    onJoin: () => showJoin(''),
    themeLabel: themeToggleLabel()
  })
}

function showJoin (hostId = '') {
  cleanupSession()
  renderJoin(app, {
    status: '',
    hostId,
    onConnect: startGuest,
    onCancel: showHome
  })
}

function startHost () {
  cleanupSession()
  clearJoinParam()
  state.role = 'host'

  renderHostWaiting(app, {
    peerId: null,
    status: 'Getting a Peer ID…',
    onCopyId: () => {},
    onCopyLink: () => {},
    onCancel: showHome
  })

  peer = createHost({
    onPeerId (id) {
      state.myId = id
      renderHostWaiting(app, {
        peerId: id,
        status: 'Waiting for a friend to connect…',
        onCopyId: () => copyText(id, 'Copy this Peer ID:'),
        onCopyLink: () => copyText(inviteUrl(id), 'Copy this invite link:'),
        onCancel: showHome
      })
    },
    onConnection (conn) {
      state.myId = state.myId || peer?.id
      state.oppId = conn.peer
      game = createHostGame(conn, {
        hostPeerId: state.myId,
        guestPeerId: state.oppId,
        onEvent: handleGameEvent
      })
      enterGame()
      game.startRound().catch((err) => {
        console.error(err)
        alert(`Failed to start round: ${err.message}`)
      })
    },
    onError (err) {
      console.error(err)
      alert(`Peer error: ${err.type || err.message || err}`)
      showHome()
    }
  })
}

function startGuest (hostId) {
  if (!hostId) return
  cleanupSession()
  state.role = 'guest'
  clearJoinParam()

  renderJoin(app, {
    status: 'Connecting…',
    hostId,
    onConnect: startGuest,
    onCancel: showHome
  })

  peer = joinHost(hostId, {
    onPeerId (id) {
      state.myId = id
    },
    onConnection (conn) {
      state.oppId = hostId
      game = createGuestGame(conn, { onEvent: handleGameEvent })
      enterGame()
    },
    onError (err) {
      console.error(err)
      alert(`Peer error: ${err.type || err.message || err}`)
      showHome()
    }
  })
}

/** @type {ReturnType<typeof renderGameShell> | null} */
let ui = null

function requestRematch () {
  if (state.role !== 'host' || !game?.startRound) return
  game.startRound().catch((err) => {
    console.error(err)
    alert(`Rematch failed: ${err.message}`)
  })
}

function requestForceAssist () {
  if (state.role !== 'host' || !game?.forceAssist) return
  game.forceAssist().catch((err) => {
    console.error(err)
    alert(`Force hint failed: ${err.message}`)
  })
}

function enterGame () {
  ui = renderGameShell(app, {
    showHostControls: state.role === 'host'
  })
  ui.youMask.hidden = false
  ui.youMask.className = 'mask loading'
  ui.youMask.textContent = 'Waiting for start…'
  ui.rematchInGame?.addEventListener('click', () => {
    ui.overlay.hidden = true
    requestRematch()
  })
  ui.forceHint?.addEventListener('click', () => {
    requestForceAssist()
  })
}

function handleGameEvent (message) {
  switch (message.type) {
    case MSG.START:
      onStart(message)
      break
    case MSG.NAVIGATED:
      onNavigated(message)
      break
    case MSG.SCROLL:
      onScroll(message)
      break
    case MSG.HINT:
      if (ui) {
        ui.hint.hidden = false
        ui.hint.textContent = message.text
      }
      break
    case MSG.BACKLINKS:
      if (ui) {
        ui.backlinks.hidden = false
        ui.backlinksList.innerHTML = (message.titles || [])
          .map((t) => `<li>${escapeHtml(t)}</li>`)
          .join('')
      }
      break
    case MSG.GAME_OVER:
      onGameOver(message)
      break
    case 'disconnect':
      if (ui) {
        showOverlay(`
          <h2>Opponent disconnected</h2>
          <p>The connection closed.</p>
          <div class="overlay-actions">
            <button type="button" class="btn primary" data-home>Back home</button>
          </div>
        `)
        ui.overlayBody.querySelector('[data-home]')?.addEventListener('click', showHome)
      }
      break
    default:
      break
  }
}

function onStart (message) {
  state.origin = message.origin
  state.goal = message.goal
  state.myPath = []
  state.oppPath = []

  if (!ui) enterGame()

  ui.goal.textContent = message.goal
  ui.hint.hidden = true
  ui.hint.textContent = ''
  ui.backlinks.hidden = true
  ui.backlinksList.innerHTML = ''
  ui.overlay.hidden = true
  ui.youMask.hidden = true
  ui.oppMask.hidden = true
  ui.youMask.className = 'mask'
  ui.oppMask.className = 'mask'
  ui.youArticle.innerHTML = ''
  ui.oppArticle.innerHTML = ''
  ui.youTitle.textContent = 'Your article'
  ui.oppTitle.textContent = 'Opponent'
  ui.youSteps.textContent = ''
  ui.oppSteps.textContent = ''
}

async function onNavigated ({ playerId, title }) {
  if (!ui || title == null) return

  const isMe = playerId === state.myId
  const path = isMe ? state.myPath : state.oppPath
  path.push(title)

  const titleEl = isMe ? ui.youTitle : ui.oppTitle
  const stepsEl = isMe ? ui.youSteps : ui.oppSteps
  const articleEl = isMe ? ui.youArticle : ui.oppArticle
  const maskEl = isMe ? ui.youMask : ui.oppMask

  titleEl.textContent = title
  stepsEl.textContent = `${path.length} step${path.length === 1 ? '' : 's'}`
  maskEl.hidden = false
  maskEl.className = 'mask loading'
  maskEl.textContent = 'Loading…'

  try {
    const page = await getPage(title)
    if (isMe) {
      unmountYou?.()
      unmountYou = mountArticle(articleEl, page.content, {
        interactive: true,
        onNavigate: (next) => game?.requestNavigate(next),
        onScroll: (top, width) => game?.sendScroll(top, width)
      })
    } else {
      unmountOpp?.()
      unmountOpp = mountArticle(articleEl, page.content, { interactive: false })
    }
    maskEl.hidden = true
  } catch (err) {
    console.error(err)
    maskEl.className = 'mask'
    maskEl.textContent = `Failed to load: ${err.message}`
  }
}

function onScroll ({ playerId, top, width }) {
  if (!ui || playerId === state.myId) return
  const el = ui.oppArticle
  if (!el.offsetWidth || !width) return
  el.scrollTop = top * width / el.offsetWidth
}

function onGameOver ({ winnerId, paths }) {
  if (!ui) return

  const iWon = winnerId === state.myId
  ui.youMask.hidden = false
  ui.oppMask.hidden = false
  ui.youMask.className = `mask ${iWon ? 'won' : 'lost'}`
  ui.oppMask.className = `mask ${iWon ? 'lost' : 'won'}`
  ui.youMask.textContent = iWon ? 'You win' : 'You lose'
  ui.oppMask.textContent = iWon ? 'Opponent loses' : 'Opponent wins'

  const myPath = paths?.[state.myId]?.map((p) => p.page) || state.myPath
  const oppPath = paths?.[state.oppId]?.map((p) => p.page) || state.oppPath

  const pathHtml = (label, list) => `
    <div>
      <strong>${escapeHtml(label)}</strong>
      <ol>${list.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ol>
    </div>
  `

  const rematchBtn = state.role === 'host'
    ? '<button type="button" class="btn primary" data-rematch>Rematch</button>'
    : '<p class="status">Waiting for host to start a rematch…</p>'

  showOverlay(`
    <h2>${iWon ? 'You win!' : 'You lose'}</h2>
    <p>Target was <strong>${escapeHtml(state.goal || '')}</strong>.</p>
    <div class="paths">
      ${pathHtml('Your path', myPath)}
      ${pathHtml('Opponent path', oppPath)}
    </div>
    <div class="overlay-actions">
      ${rematchBtn}
      <button type="button" class="btn" data-home>Home</button>
    </div>
  `)

  ui.overlayBody.querySelector('[data-home]')?.addEventListener('click', showHome)
  ui.overlayBody.querySelector('[data-rematch]')?.addEventListener('click', () => {
    ui.overlay.hidden = true
    requestRematch()
  })
}

function showOverlay (html) {
  if (!ui) return
  ui.overlay.hidden = false
  ui.overlayBody.innerHTML = html
}
