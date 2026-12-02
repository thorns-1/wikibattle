const API = 'https://en.wikipedia.org/w/api.php'
const HINT_LENGTH = 200
const BACKLINKS_LIMIT = 25

const cache = new Map()

function apiUrl (params) {
  const query = new URLSearchParams({ format: 'json', origin: '*', ...params })
  return `${API}?${query}`
}

/**
 * Load a Wikipedia page (HTML + article links).
 * @param {string} title
 */
export async function getPage (title) {
  const key = normalizeTitle(title)
  if (cache.has(key)) return cache.get(key)

  const promise = (async () => {
    const response = await fetch(apiUrl({
      action: 'parse',
      page: key.replace(/ /g, '_'),
      prop: 'text|links',
      disableeditsection: '1',
      redirect: '1'
    }))
    if (!response.ok) throw new Error(`Wikipedia parse failed (${response.status})`)
    const data = await response.json()
    if (data.error) throw new Error(data.error.info || data.error.code)

    const parsed = data.parse
    const links = (parsed.links || [])
      .filter((link) => link.ns === 0 && 'exists' in link)
      .map((link) => link['*'])

    return {
      title: parsed.title,
      content: parsed.text['*'],
      links
    }
  })()

  cache.set(key, promise)
  try {
    return await promise
  } catch (err) {
    cache.delete(key)
    throw err
  }
}

/**
 * Compare article titles the way Wikipedia link lists do (space/underscore insensitive).
 * @param {string} a
 * @param {string} b
 */
export function sameTitle (a, b) {
  return normalizeTitle(a).replace(/ /g, '_').toLowerCase() ===
    normalizeTitle(b).replace(/ /g, '_').toLowerCase()
}

/**
 * @param {{ links: string[] }} page
 * @param {string} target
 */
export function linksTo (page, target) {
  return page.links.some((link) => sameTitle(link, target))
}

/**
 * Short plain-text hint for the goal article.
 * @param {string} title
 */
export async function getHint (title) {
  const response = await fetch(apiUrl({
    action: 'query',
    prop: 'extracts',
    titles: normalizeTitle(title),
    exchars: String(HINT_LENGTH),
    explaintext: '1',
    redirects: '1'
  }))
  if (!response.ok) throw new Error(`Wikipedia extracts failed (${response.status})`)
  const body = await response.json()
  const page = Object.values(body.query.pages)[0]
  const hint = page.extract || ''
  return hint.replace(/\[((Note )?\d+|\w)]/gmi, '')
}

/**
 * Titles that link to the goal article.
 * @param {string} title
 */
export async function getBacklinks (title) {
  const response = await fetch(apiUrl({
    action: 'query',
    list: 'backlinks',
    bltitle: normalizeTitle(title),
    blfilterredir: 'all',
    blnamespace: '0',
    bllimit: String(BACKLINKS_LIMIT)
  }))
  if (!response.ok) throw new Error(`Wikipedia backlinks failed (${response.status})`)
  const body = await response.json()
  return (body.query.backlinks || []).map((l) => l.title)
}

export function normalizeTitle (title) {
  return decodeURIComponent(String(title)).replace(/_/g, ' ').trim()
}

export function clearPageCache () {
  cache.clear()
}
