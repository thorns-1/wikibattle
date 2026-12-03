/**
 * Escape text for safe HTML insertion.
 * @param {string} value
 */
export function escapeHtml (value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function inviteUrl (peerId) {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('join', peerId)
  return url.toString()
}

function flashCopied (button, ms = 1600) {
  if (!button) return
  if (button.dataset.copiedTimer) {
    window.clearTimeout(Number(button.dataset.copiedTimer))
  }
  const original = button.dataset.copiedLabel || button.textContent
  button.dataset.copiedLabel = original
  button.textContent = 'Copied!'
  button.dataset.copiedTimer = String(window.setTimeout(() => {
    button.textContent = original
    delete button.dataset.copiedTimer
    delete button.dataset.copiedLabel
  }, ms))
}

export function renderHome (root, { onCreate, onJoin, themeLabel = 'Light' }) {
  root.innerHTML = `
    <header class="topbar">
      <h1 class="brand">WikiBattle</h1>
    </header>
    <main class="home">
      <section class="rules">
        <h2>How It Works</h2>
        <ul class="wb-instructions">
          <li>The goal of WikiBattle is to reach a randomly selected article.</li>
          <li>Create a battle and share the link (or Peer ID) with a friend to play.</li>
          <li>You and your opponent will be dropped into a Wikipedia article which will show up in this area.
              Articles are randomly selected from the top 5000 most popular articles of the previous week,
              compiled by <a href="https://en.wikipedia.org/wiki/Wikipedia:Top_5000_pages">Andrew G. West</a> (for now it's trimmed down to top 1000).</li>
          <li>Your Mission&trade;: to reach the target article (then shown in the top bar) <i>before</i> your opponent does.
              You can only use the links in the articles, and you cannot use the Back button if you misclick.
              Your opponent will see your progress, and you will see theirs.</li>
          <li><strong>Rarely, articles may include NSFW/NSFL content (eg. ones about biology or diseases).</strong> Consider this a mild general content warning.</li>
          <li>Some articles are pretty hard to find. If you haven't reached the goal in 40 seconds,
              a hint will show up in the top right. After another 50 seconds (90 total), you will also
              get a list of 25 articles that link to the target article.</li>
        </ul>

        <div class="wb-game-start-options">
          <div class="wb-game-start">
            <h3>Ready?!</h3>
            <p>Host a battle, then share the invite link with your friend.</p>
            <p><button type="button" class="btn primary" data-action="create">Create battle</button></p>
          </div>
          <div class="wb-game-start">
            <h3>Want to battle a friend?</h3>
            <p>Paste their Peer ID, or open the invite link they sent you.</p>
            <p><button type="button" class="btn" data-action="join">Join battle</button></p>
          </div>
        </div>

        <h3>Like WikiBattle?</h3>
        <p>
          Based on the original <a href="https://github.com/goto-bus-stop/WikiBattle">WikiBattle on Github</a>.
          Also, consider <a href="https://donate.wikimedia.org/wiki/Special:FundraiserRedirector">donating to Wikipedia</a> :)
        </p>
      </section>
    </main>
    <button type="button" class="btn theme-toggle" data-theme-toggle>${escapeHtml(themeLabel)}</button>
  `

  root.querySelector('[data-action="create"]').addEventListener('click', onCreate)
  root.querySelector('[data-action="join"]').addEventListener('click', onJoin)
}

export function renderHostWaiting (root, { peerId, status, onCopyId, onCopyLink, onCancel }) {
  root.innerHTML = `
    <header class="topbar">
      <h1 class="brand">WikiBattle</h1>
    </header>
    <main class="connect">
      <h2>Waiting for opponent</h2>
      <p>Share this invite link with your friend:</p>
      <div class="id-row">
        <code class="peer-id peer-link">${peerId ? escapeHtml(inviteUrl(peerId)) : 'Connecting…'}</code>
        <button type="button" class="btn primary" data-action="copy-link" ${peerId ? '' : 'disabled'}>Copy link</button>
      </div>
      <p class="muted-label">Or share the Peer ID:</p>
      <div class="id-row">
        <code class="peer-id">${peerId ? escapeHtml(peerId) : 'Connecting…'}</code>
        <button type="button" class="btn" data-action="copy-id" ${peerId ? '' : 'disabled'}>Copy ID</button>
      </div>
      <p class="status">${escapeHtml(status || '')}</p>
      <button type="button" class="btn linkish" data-action="cancel">Cancel</button>
    </main>
  `

  root.querySelector('[data-action="copy-link"]')?.addEventListener('click', async (event) => {
    const button = event.currentTarget
    await onCopyLink?.()
    flashCopied(button)
  })
  root.querySelector('[data-action="copy-id"]')?.addEventListener('click', async (event) => {
    const button = event.currentTarget
    await onCopyId?.()
    flashCopied(button)
  })
  root.querySelector('[data-action="cancel"]').addEventListener('click', onCancel)
}

export function renderJoin (root, { status, hostId = '', onConnect, onCancel }) {
  root.innerHTML = `
    <header class="topbar">
      <h1 class="brand">WikiBattle</h1>
    </header>
    <main class="connect">
      <h2>Join a battle</h2>
      <p>Paste your friend's Peer ID (filled automatically from an invite link):</p>
      <form class="join-form" data-form="join">
        <input type="text" name="hostId" placeholder="Peer ID" autocomplete="off" required value="${escapeHtml(hostId)}" />
        <button type="submit" class="btn primary">Connect</button>
      </form>
      <p class="status">${escapeHtml(status || '')}</p>
      <button type="button" class="btn linkish" data-action="cancel">Cancel</button>
    </main>
  `

  root.querySelector('[data-form="join"]').addEventListener('submit', (event) => {
    event.preventDefault()
    const id = new FormData(event.currentTarget).get('hostId')
    onConnect(String(id || '').trim())
  })
  root.querySelector('[data-action="cancel"]').addEventListener('click', onCancel)
}

/**
 * Build the in-game shell once; update via returned helpers.
 */
export function renderGameShell (root, { showHostControls = false } = {}) {
  root.innerHTML = `
    <header class="topbar game-top">
      <div class="goal-wrap">
        <span class="goal-label">Target</span>
        <h1 class="goal-title" data-goal>…</h1>
      </div>
      <div class="game-top-actions">
        <button type="button" class="btn" data-rematch-ingame ${showHostControls ? '' : 'hidden'}>Rematch</button>
        <button type="button" class="btn" data-force-hint ${showHostControls ? '' : 'hidden'}>Force hint</button>
        <div class="hint-wrap" data-hint hidden></div>
      </div>
    </header>
    <div class="players">
      <section class="player you">
        <div class="player-head">
          <h2 data-you-title>Your article</h2>
          <span class="steps" data-you-steps></span>
        </div>
        <div class="article-scroll mw-body" data-you-article></div>
        <div class="mask" data-you-mask hidden></div>
      </section>
      <section class="player opponent">
        <div class="player-head">
          <h2 data-opp-title>Opponent</h2>
          <span class="steps" data-opp-steps></span>
        </div>
        <div class="article-scroll mw-body" data-opp-article></div>
        <div class="mask" data-opp-mask hidden></div>
      </section>
    </div>
    <aside class="backlinks" data-backlinks hidden>
      <h3>Links to the target</h3>
      <ul data-backlinks-list></ul>
    </aside>
    <div class="overlay" data-overlay hidden>
      <div class="overlay-card" data-overlay-body></div>
    </div>
  `

  return {
    goal: root.querySelector('[data-goal]'),
    hint: root.querySelector('[data-hint]'),
    rematchInGame: root.querySelector('[data-rematch-ingame]'),
    forceHint: root.querySelector('[data-force-hint]'),
    youTitle: root.querySelector('[data-you-title]'),
    youSteps: root.querySelector('[data-you-steps]'),
    youArticle: root.querySelector('[data-you-article]'),
    youMask: root.querySelector('[data-you-mask]'),
    oppTitle: root.querySelector('[data-opp-title]'),
    oppSteps: root.querySelector('[data-opp-steps]'),
    oppArticle: root.querySelector('[data-opp-article]'),
    oppMask: root.querySelector('[data-opp-mask]'),
    backlinks: root.querySelector('[data-backlinks]'),
    backlinksList: root.querySelector('[data-backlinks-list]'),
    overlay: root.querySelector('[data-overlay]'),
    overlayBody: root.querySelector('[data-overlay-body]')
  }
}
