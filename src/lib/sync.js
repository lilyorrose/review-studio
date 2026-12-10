/**
 * 클라우드 자동 동기화 (앱 ↔ 써니랩 서버).
 *
 * 왜 서버가 필요한가: 이 앱은 GitHub Pages의 정적 사이트라 저장소가 브라우저(localStorage)뿐이다.
 * 그래서 폰·집 PC·원격 브라우저가 서로 다른 작업실이 됐다. 이제 써니랩 Vercel의
 * /api/review-sync 에 캠페인·저장 글·말투를 모아 두고, 앱을 열 때마다 자동으로 맞춘다.
 *
 * 안전장치
 *  - 서버에 이미 있는 진짜 캠페인을 빈 기본 상태(샘플 하나)가 덮어쓰지 않는다.
 *    → 샘플은 올리지 않고, 서버가 캠페인별 updatedAt을 비교해 합친다.
 *  - 개인 OpenAI·Claude API 키는 서버로 보내지 않는다. (이 기기에만)
 *  - 인터넷이 끊겨도 이 기기 저장(localStorage)은 그대로라 글을 계속 쓸 수 있다.
 */

import { applyRemoteDoc, hasNewer, isPristine, sanitizeDoc, stableStringify } from './syncMerge.js'

// 써니랩 Vercel의 동기화 API (CORS 열려 있음)
export const SYNC_API = 'https://sunnylab-site.vercel.app/api/review-sync'

// 작업공간 id — 이 값이 곧 이 작업실의 열쇠다. 앱 주소(?ws=...)로 바꿀 수 있다.
export const DEFAULT_WORKSPACE = 'ws_taey817kpujuu7pj11apc1x30u'
const WS_KEY = 'review-studio.ws'

export function workspaceId() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('ws')
    if (fromUrl && /^ws_[a-z0-9]{16,48}$/.test(fromUrl)) {
      localStorage.setItem(WS_KEY, fromUrl)
      return fromUrl
    }
    const saved = localStorage.getItem(WS_KEY)
    if (saved && /^ws_[a-z0-9]{16,48}$/.test(saved)) return saved
  } catch {
    /* 주소를 못 읽어도 기본 작업공간으로 간다 */
  }
  return DEFAULT_WORKSPACE
}

export const SYNC_PATH = '/api/review-sync'

const withTimeout = async (url, options = {}, ms = 15000) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

const friendly = (status, data, raw) => {
  if (status === 503) {
    return '동기화 서버가 아직 준비되지 않았어요. 이 기기에만 저장하고 있어요.'
  }
  if (status >= 500) return `동기화 서버에 문제가 생겼어요 (${status}). 이 기기에는 저장돼 있어요.`
  const detail = data?.error || (raw ? String(raw).slice(0, 120) : '')
  return `동기화하지 못했어요 (${status}). ${detail}`.trim()
}

/** 서버에서 작업공간을 읽는다. 없으면 { empty: true }. */
export async function pullWorkspace(ws = workspaceId()) {
  let res
  try {
    res = await withTimeout(`${SYNC_API}?ws=${encodeURIComponent(ws)}`)
  } catch (err) {
    const e = new Error('동기화 서버에 연결하지 못했어요. 인터넷을 확인해 주세요.')
    e.offline = true
    throw e
  }
  const raw = await res.text()
  let data = null
  try {
    data = raw ? JSON.parse(raw) : null
  } catch {
    data = null
  }
  if (!res.ok || !data?.ok) {
    const e = new Error(friendly(res.status, data, raw))
    e.status = res.status
    throw e
  }
  return { empty: Boolean(data.empty), doc: data.doc || null, rev: Number(data.rev) || 0, updatedAt: data.updatedAt || '' }
}

/** 지금 기기 상태를 서버에 보낸다. 서버가 합친 결과를 돌려준다. */
export async function pushWorkspace(state, ws = workspaceId()) {
  const doc = sanitizeDoc(state)
  if (!doc) throw new Error('보낼 작업 내용이 없어요.')
  let res
  try {
    res = await withTimeout(SYNC_API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ws, doc }),
    })
  } catch (err) {
    const e = new Error('동기화 서버에 연결하지 못했어요. 인터넷을 확인해 주세요.')
    e.offline = true
    throw e
  }
  const raw = await res.text()
  let data = null
  try {
    data = raw ? JSON.parse(raw) : null
  } catch {
    data = null
  }
  if (!res.ok || !data?.ok) {
    const e = new Error(friendly(res.status, data, raw))
    e.status = res.status
    throw e
  }
  return { doc: data.doc || null, rev: Number(data.rev) || 0, updatedAt: data.updatedAt || '' }
}

/**
 * 앱을 열 때 한 번: 서버의 최신 작업을 이 기기로 가져온다.
 * 돌려주는 값
 *  - state: 화면에 쓸 상태
 *  - pushedKey: 이미 서버와 맞춰진 내용의 지문 (다음 자동 저장이 같은 내용을 또 올리지 않게)
 */
export async function pullInto(localState, ws = workspaceId()) {
  const remote = await pullWorkspace(ws)
  if (remote.empty || !remote.doc) {
    // 서버가 비어 있다. 이 기기에 쓸 만한 작업이 있으면 다음 자동 저장 때 올라간다.
    // 새 기기의 빈 상태(샘플 하나)만 있으면 빈 문서를 만들지 않고 그냥 둔다.
    const pushedKey = isPristine(localState) ? stableStringify(sanitizeDoc(localState)) : ''
    return { state: localState, pushedKey, rev: 0, updatedAt: '' }
  }
  const next = applyRemoteDoc(localState, remote.doc)
  return {
    state: next,
    pushedKey: stableStringify(sanitizeDoc(remote.doc)),
    rev: remote.rev,
    updatedAt: remote.updatedAt,
  }
}

export { applyRemoteDoc, hasNewer, sanitizeDoc, stableStringify, isPristine }
