let pages = null
let loadPromise = null

export async function loadPages () {
  if (pages) return pages
  if (!loadPromise) {
    loadPromise = fetch('./pages.json')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load pages.json')
        return res.json()
      })
      .then((list) => {
        if (!Array.isArray(list) || list.length < 2) {
          throw new Error('pages.json must be an array of at least 2 titles')
        }
        pages = list
        return pages
      })
  }
  return loadPromise
}

export function randomPair (list = pages) {
  if (!list || list.length < 2) {
    throw new Error('Article pool not loaded')
  }
  const one = list[Math.floor(Math.random() * list.length)]
  let two = list[Math.floor(Math.random() * list.length)]
  while (two === one) {
    two = list[Math.floor(Math.random() * list.length)]
  }
  return [one, two]
}
