import { normalizeTitle } from './api.js'

const reSimpleWiki = /^\/wiki\//
const reIndexWiki = /^\/w\/index\.php\?title=(.*?)(?:&|$)/
const reInvalidPages = /^(File|Template|Special|Help|Wikipedia|Portal|Draft|Category|User|Talk):/i

/**
 * Parse a clicked <a href> into an article title, or null if not a navigable wiki link.
 * @param {string | null} href
 * @returns {string | null}
 */
export function titleFromHref (href) {
  if (!href || href[0] === '#') return null

  let next = null
  if (reSimpleWiki.test(href)) {
    next = href.replace(reSimpleWiki, '')
  } else {
    const match = reIndexWiki.exec(href)
    if (match) next = match[1]
  }
  if (!next) return null

  next = normalizeTitle(next.replace(/#.*?$/, ''))
  if (reInvalidPages.test(next)) return null
  return next
}

/**
 * Render wiki HTML into a container and wire link clicks for the local player.
 * @param {HTMLElement} container
 * @param {string} html
 * @param {{ interactive?: boolean, onNavigate?: (title: string) => void, onScroll?: (top: number, width: number) => void }} options
 */
export function mountArticle (container, html, options = {}) {
  const { interactive = false, onNavigate, onScroll } = options

  container.innerHTML = html
  container.scrollTop = 0

  // Strip edit / external noise somewhat
  container.querySelectorAll('.mw-editsection, .navbox, .vertical-navbox').forEach((el) => el.remove())

  const clickHandler = (event) => {
    const anchor = event.target.closest?.('a, area')
    if (!anchor) return
    const href = anchor.getAttribute('href')
    if (href && href[0] === '#') return // allow in-page anchors visually but still prevent leaving
    event.preventDefault()
    if (!interactive) return
    const title = titleFromHref(href)
    if (title && onNavigate) onNavigate(title)
  }

  container.addEventListener('click', clickHandler)

  let scrollHandler = null
  if (interactive && onScroll) {
    let ticking = false
    scrollHandler = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        onScroll(container.scrollTop, container.offsetWidth)
      })
    }
    container.addEventListener('scroll', scrollHandler, { passive: true })
  } else {
    container.addEventListener('wheel', (e) => e.preventDefault(), { passive: false })
  }

  return () => {
    container.removeEventListener('click', clickHandler)
    if (scrollHandler) container.removeEventListener('scroll', scrollHandler)
  }
}
