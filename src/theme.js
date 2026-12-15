/**
 * 화면 테마 — 감성 도트(dot) / 깔끔 프로(clean)
 * 기본은 감성 도트. 고른 테마는 이 브라우저에 남는다(localStorage).
 * 테마는 <html data-theme="..."> 로만 바꾼다. 글·캠페인 데이터와는 아무 상관이 없다.
 */
export const THEME_KEY = 'review-studio:textheme'
export const THEMES = ['dot', 'clean']
export const DEFAULT_THEME = 'dot'

export function normalizeTheme(value) {
  return value === 'clean' ? 'clean' : 'dot'
}

export function readTheme() {
  try {
    return normalizeTheme(window.localStorage.getItem(THEME_KEY))
  } catch {
    return DEFAULT_THEME
  }
}

export function applyTheme(value) {
  const next = normalizeTheme(value)
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = next
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', next === 'dot' ? '#F6EFE2' : '#f7f8fa')
  }
  try {
    window.localStorage.setItem(THEME_KEY, next)
  } catch {
    /* 저장이 막혀도 화면은 그대로 바뀐다. */
  }
  return next
}
