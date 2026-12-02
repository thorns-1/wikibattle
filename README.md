# WikiBattle (WebRTC / PeerJS)

1v1 races through Wikipedia article links — **no app server**. Friends connect by exchanging a short [PeerJS](https://peerjs.com/) ID; game state rides a WebRTC DataConnection. Each browser loads articles directly from the Wikipedia API.

This is a clean remake of the original Node/WebSocket [WikiBattle](../WikiBattle) idea. The old project is unchanged.

## Quick start

```bash
cd wikibattleWebRTC
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`). Use two browser tabs/windows: **Create battle** in one, copy the Peer ID, **Join battle** in the other.

### Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Static production build → `dist/` |
| `npm run preview` | Serve `dist/` locally |
| `npm run update:assets` | Refresh `public/pages.json` + `public/wiki.css` from Wikipedia |

## Theme

Dark is the default. On the home page, a fixed bottom-right **Light / Dark** toggle flips app chrome via CSS variables and Wikipedia Vector night mode (`skin-theme-clientpref-night` on `<html>`). Article styling comes from snapshotted `public/wiki.css`. Preference is stored in `localStorage`.

## Debug logs

Protocol messages over the DataConnection can be logged via `localStorage` (DevTools console):

```js
localStorage.setItem('wikibattle-debug', '1')       // all except scroll
localStorage.setItem('wikibattle-debug', 'verbose') // include scroll
localStorage.removeItem('wikibattle-debug')         // off
```

Reload after changing. Lines look like `[wikibattle:debug] in|out { type: 'navigated', ... }`.

## How connection works

1. Host creates a PeerJS peer and shares the ID.
2. Guest pastes that ID and connects.
3. Host picks origin/goal from `pages.json`, validates link navigations, runs hint/backlinks timers.
4. Signaling uses the public PeerJS broker; after that, traffic is peer-to-peer.

**Limits:** Some strict NATs fail without TURN (not configured in v1). The public PeerServer must be reachable for the handshake. This is a casual friend game — a modified client can cheat.

## Deploy

`npm run build` outputs static files in `dist/`. Host that folder on GitHub Pages, Vercel (static), Netlify, etc. No serverless functions required. `vite.config.js` uses `base: './'` for project-page paths.

## Design notes

See [PLAN.md](./PLAN.md).
