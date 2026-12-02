const STORAGE_KEY = 'wikibattle-theme'
const NIGHT_CLASS = 'skin-theme-clientpref-night'

/** Dark is the default; only an explicit "light" preference opts out. */
export function getTheme () {
  return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
}

export function applyTheme (theme) {
  const dark = theme === 'dark'
  document.documentElement.classList.toggle(NIGHT_CLASS, dark)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light')
  syncThemeToggleLabels()
}

export function toggleTheme () {
  applyTheme(getTheme() === 'dark' ? 'light' : 'dark')
}

export function initTheme () {
  applyTheme(getTheme())
}

export function themeToggleLabel () {
  return getTheme() === 'dark' ? 'Light' : 'Dark'
}

function syncThemeToggleLabels () {
  const label = themeToggleLabel()
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.textContent = label
  })
}
