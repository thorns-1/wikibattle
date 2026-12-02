/**
 * Dev/CI helper: refresh public/pages.json and public/wiki.css from Wikipedia.
 * Not a runtime server — run via `npm run update:assets`.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')
const pagesPath = path.join(root, 'public', 'pages.json')
const cssPath = path.join(root, 'public', 'wiki.css')
const PAGE_LIMIT = 1000

function isWikiPageLink (el) {
  const href = (el.attribs.href || '').toLowerCase()
  // Wikipedia may emit relative `/wiki/...` or absolute `https://en.wikipedia.org/wiki/...`
  const path = href.replace(/^https?:\/\/en\.wikipedia\.org/i, '')
  return path !== '/wiki/main_page' && /^\/wiki\//.test(path)
}

function isFunPageName (name) {
  const notFunWords = [
    'ethnic slur',
    'death',
    'murder',
    'chronic',
    '\\brape\\b'
  ]
  const notFunArticles = ['-']
  const pattern = `(?:${notFunWords.join('|')})`
  return !new RegExp(pattern, 'i').test(name) && !notFunArticles.includes(name)
}

async function loadPages () {
  // Source list is Top 5000; we keep only the first PAGE_LIMIT after filtering.
  console.log(`Fetching Wikipedia:Top 5000 pages (keeping top ${PAGE_LIMIT})…`)
  const response = await fetch('https://en.wikipedia.org/wiki/Wikipedia:Top_5000_pages')
  if (!response.ok) throw new Error(`Top pages HTTP ${response.status}`)
  const body = await response.text()
  const $ = cheerio.load(body)

  return $('.wikitable td:nth-child(2) a')
    .toArray()
    .filter(isWikiPageLink)
    .map((el) => $(el).text().trim())
    .filter(isFunPageName)
    .slice(0, PAGE_LIMIT)
}

async function loadCss () {
  // Vector styles include night-mode rules keyed off html.skin-theme-clientpref-night.
  console.log('Fetching Wikipedia Vector CSS (incl. night mode)…')
  const modules = [
    'site.styles',
    'ext.cite.styles',
    'mediawiki.page.gallery.styles',
    'skins.vector.icons,styles',
    'skins.vector.search.codex.styles',
    'wikibase.client.init'
  ].join('|')

  const query = new URLSearchParams({
    debug: 'false',
    lang: 'en',
    modules,
    only: 'styles',
    skin: 'vector-2022'
  })

  const response = await fetch(`https://en.wikipedia.org/w/load.php?${query}`)
  if (!response.ok) throw new Error(`CSS HTTP ${response.status}`)
  return response.text()
}

await fs.mkdir(path.join(root, 'public'), { recursive: true })

const pages = await loadPages()
if (pages.length < 2) {
  throw new Error(`Expected many page titles, got ${pages.length}. Scraper selectors may be stale.`)
}
await fs.writeFile(pagesPath, JSON.stringify(pages, null, 0), 'utf8')
console.log(`Wrote ${pages.length} titles → public/pages.json`)

const css = await loadCss()
await fs.writeFile(cssPath, css, 'utf8')
console.log(`Wrote wiki CSS → public/wiki.css (${css.length} bytes)`)
