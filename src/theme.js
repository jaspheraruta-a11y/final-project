export const THEME_STORAGE_KEY = 'app_theme_preference'
export const THEME_OPTIONS = ['system', 'dark', 'light']

export function getStoredTheme() {
  if (typeof window === 'undefined') return 'system'
  const value = window.localStorage.getItem(THEME_STORAGE_KEY)
  return THEME_OPTIONS.includes(value) ? value : 'system'
}

export function resolveTheme(theme) {
  if (theme === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches) {
      return 'light'
    }
    return 'dark'
  }
  return theme
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return resolveTheme(theme)
  const resolved = resolveTheme(theme)
  document.documentElement.dataset.theme = resolved
  document.documentElement.style.colorScheme = resolved
  return resolved
}

export function saveTheme(theme) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(THEME_STORAGE_KEY, theme)
}
