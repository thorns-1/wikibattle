import { MSG } from './game/protocol.js'

export const DEBUG_STORAGE_KEY = 'wikibattle-debug'

/**
 * @returns {null | '1' | 'verbose'}
 */
export function getDebugLevel () {
  try {
    const value = localStorage.getItem(DEBUG_STORAGE_KEY)
    if (value === 'verbose') return 'verbose'
    if (value === '1' || value === 'true') return '1'
  } catch {
    // ignore
  }
  return null
}

export function shouldLogProtocol (type) {
  const level = getDebugLevel()
  if (!level) return false
  if (type === MSG.SCROLL) return level === 'verbose'
  return true
}

/**
 * @param {'out' | 'in'} direction
 * @param {object} message
 */
export function debugProtocol (direction, message) {
  if (!message || !shouldLogProtocol(message.type)) return
  console.log(`[wikibattle:debug] ${direction}`, message)
}
