// 리뷰노트 페이지에서 크롬 확장(또는 북마클릿)이 보내는 캠페인 데이터를 받는 다리.
// 주소 해시 `#import=<base64url JSON>` 또는 postMessage 로 들어온다.
// 받은 값은 0단계(한 번에 글쓰기) 상태로 바로 옮긴다.

import { guessIndustry, parseNotice } from './parse.js'
import { noticeToPatch } from './noticeMerge.js'
import { emptyBusiness, emptyConditions } from './store.js'

export const IMPORT_HASH_KEY = 'import'
export const IMPORT_MESSAGE_TYPE = 'REVIEWSTUDIO_IMPORT'
export const PAYLOAD_VERSION = 1

// 확장 프로그램 ZIP — 빌드하면 /review-studio/downloads/ 아래에 놓인다.
export const EXTENSION_ZIP_URL = `${import.meta.env?.BASE_URL || '/review-studio/'}downloads/reviewnote-helper-extension.zip`
export const EXTENSION_ZIP_NAME = 'reviewnote-helper-extension.zip'

// 리뷰노트 페이지에서 postMessage 를 보내도 되는 곳 (내 페이지 + 확장 프로그램)
const TRUSTED_ORIGINS = [
  'https://www.reviewnote.co.kr',
  'https://reviewnote.co.kr',
]

const MAX_TOKEN_CHARS = 400000 // 해시가 이보다 길면 받지 않는다 (약 300KB)
const MAX_TEXT = 4000

const clean = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim()

/* ------------------------------------------------------------------ */
/* base64url 인코딩 · 디코딩                                            */
/* ------------------------------------------------------------------ */

function bytesToBase64(bytes) {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function base64ToBytes(b64) {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

/** JSON → base64url (한글 안전, 패딩 없음). */
export function encodeImportPayload(payload) {
  const json = JSON.stringify(payload)
  const bytes = new TextEncoder().encode(json)
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** base64url → JSON. 잘못된 값이면 null. */
export function decodeImportToken(token) {
  const value = String(token || '').trim()
  if (!value || value.length > MAX_TOKEN_CHARS) return null
  try {
    const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const bytes = base64ToBytes(padded)
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const data = JSON.parse(json)
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

/* ------------------------------------------------------------------ */
/* 주소 해시 읽기                                                       */
/* ------------------------------------------------------------------ */

/** `#import=...` 토큰만 뽑는다. (다른 해시 라우팅은 건드리지 않는다) */
export function readImportToken(hash = '') {
  const raw = String(hash || '').replace(/^#/, '')
  if (!raw) return ''
  const [key, ...rest] = raw.split('=')
  if (key !== IMPORT_HASH_KEY) return ''
  return rest.join('=').trim()
}

/* ------------------------------------------------------------------ */
/* 받은 값 정리                                                          */
/* ------------------------------------------------------------------ */

const listOf = (value, max = 12) =>
  Array.from(
    new Set(
      (Array.isArray(value) ? value : String(value || '').split(/[,，、\n]/))
        .map((s) => clean(s).replace(/^#/, '').replace(/^["'“”‘’]|["'“”‘’]$/g, ''))
        .filter((s) => s && s.length <= 40)
    )
  ).slice(0, max)

const dateOnly = (value) => {
  const text = clean(value)
  if (!text) return ''
  const iso = text.match(/(\d{4})[-.\/년]\s*(\d{1,2})[-.\/월]\s*(\d{1,2})/)
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  }
  return ''
}

const oneLine = (value) =>
  clean(value)
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' / ')

/** 확장이 보낸 값을 화이트리스트로 추려 안전한 모양으로 만든다. */
export function normalizeImportPayload(raw) {
  if (!raw || typeof raw !== 'object') return null
  const title = clean(raw.title).slice(0, 120)
  const sourceUrl = clean(raw.sourceUrl).slice(0, 400)
  const noticeText = clean(raw.noticeText)
  const pageText = clean(raw.pageText).slice(0, 2000)
  if (!title && !noticeText && !pageText) return null
  const payload = {
    v: Number(raw.v) || PAYLOAD_VERSION,
    source: clean(raw.source) || 'reviewnote',
    sourceLabel: clean(raw.sourceLabel) || '리뷰노트',
    sourceUrl,
    campaignId: clean(raw.campaignId).slice(0, 40),
    title,
    businessName: clean(raw.businessName).slice(0, 80),
    offer: oneLine(raw.offer).slice(0, 400),
    keywords: listOf(raw.keywords),
    hashtags: listOf(raw.hashtags, 16).map((t) => `#${t}`),
    placeLink: clean(raw.placeLink).slice(0, 400),
    productLink: clean(raw.productLink).slice(0, 400),
    address: clean(raw.address).slice(0, 200),
    region: clean(raw.region).slice(0, 40),
    type: clean(raw.type).slice(0, 20),
    channel: clean(raw.channel).slice(0, 20),
    applyEnd: dateOnly(raw.applyEnd),
    deadline: dateOnly(raw.deadline),
    visitWindow: clean(raw.visitWindow).slice(0, 60),
    missionText: clean(raw.missionText).slice(0, MAX_TEXT),
    noticeText: noticeText.slice(0, MAX_TEXT),
    pageText,
    capturedAt: clean(raw.capturedAt).slice(0, 40),
  }
  const hasAny = [
    payload.title,
    payload.offer,
    payload.missionText,
    payload.noticeText,
    payload.pageText,
    payload.placeLink,
  ].some(Boolean)
  if (!hasAny && !payload.keywords.length) return null
  return payload
}

/* ------------------------------------------------------------------ */
/* 안내문 글 조립                                                        */
/* ------------------------------------------------------------------ */

/**
 * 구조화된 값 → 안내문 모양 글.
 * 리뷰 스튜디오의 안내문 파서(parseNotice)가 그대로 읽을 수 있게 라벨을 붙인다.
 */
export function composeNoticeText(payload) {
  const p = payload || {}
  const lines = []
  const put = (label, value) => {
    const v = clean(value)
    if (v) lines.push(`${label}: ${v}`)
  }
  put('모집처', p.sourceLabel || '리뷰노트')
  put('업체명', p.businessName)
  put('캠페인', p.title)
  put('제공 내역', p.offer)
  if (!clean(p.noticeText) && p.keywords?.length) put('필수 키워드', p.keywords.join(', '))
  if (!clean(p.noticeText) && p.hashtags?.length) put('해시태그', p.hashtags.join(' '))
  put('리뷰 마감', p.deadline)
  put('신청 마감', p.applyEnd)
  put('체험 가능 기간', p.visitWindow)
  put('방문 주소', p.address)
  put('상품정보 URL', p.productLink)
  put('업체 링크', p.placeLink)
  const head = lines.join('\n')
  const body = [clean(p.missionText), clean(p.noticeText)].filter(Boolean).join('\n\n')
  return clean([head, body].filter(Boolean).join('\n\n'))
}

/* ------------------------------------------------------------------ */
/* 받은 값 → 캠페인 입력칸                                               */
/* ------------------------------------------------------------------ */

/**
 * 가져온 값을 새 캠페인에 넣을 patch 로 바꾼다.
 * - 안내문 글을 먼저 파서에 넣어 조건을 뽑고,
 * - 확장이 정확히 읽어 온 값(키워드·마감·제공 내역·플레이스 링크)으로 빈 곳을 채운다.
 */
export function importPayloadToPatch(campaign, rawPayload) {
  const payload = normalizeImportPayload(rawPayload)
  if (!payload) return null
  const base = {
    ...campaign,
    business: { ...emptyBusiness(), ...(campaign.business || {}) },
    conditions: { ...emptyConditions(), ...(campaign.conditions || {}) },
  }
  const composed = composeNoticeText(payload)

  // 1) 조립한 안내문으로 조건·매장 정보를 읽는다.
  let noticeText = composed
  let result = composed ? parseNotice(composed) : null
  // 2) 구조화된 값이 거의 없으면 페이지 글 전체로 한 번 더 읽는다.
  if ((!result || result.recognized < 4) && payload.pageText) {
    const fromPage = parseNotice(payload.pageText)
    if (fromPage.recognized > (result?.recognized || 0)) {
      result = fromPage
      noticeText = payload.pageText
    }
  }

  let next = { ...base }
  if (result && noticeText) next = { ...next, ...noticeToPatch(next, result, noticeText) }

  // 3) 확장이 확실하게 읽은 값으로 채운다. (안내문에서 못 찾은 칸만)
  const business = { ...next.business }
  if (payload.businessName && !clean(business.name)) business.name = payload.businessName
  if (payload.address && !clean(business.address)) business.address = payload.address

  const conditions = { ...next.conditions }
  if (payload.keywords.length && !(conditions.keywords || []).length) conditions.keywords = payload.keywords
  if (payload.hashtags.length && !(conditions.hashtags || []).length) conditions.hashtags = payload.hashtags
  // 리뷰 마감은 리뷰노트가 알려 준 날짜가 가장 정확하다. (미션 글의 다른 날짜에 흔들리지 않게)
  if (payload.deadline) conditions.deadline = payload.deadline
  if (payload.offer && !clean(conditions.provide)) conditions.provide = payload.offer
  if (payload.address && !clean(conditions.place)) conditions.place = payload.address
  if (payload.visitWindow && !clean(conditions.visitWindow)) conditions.visitWindow = payload.visitWindow
  conditions.platform = conditions.platform || payload.sourceLabel

  const placeLink = clean(campaign.placeLink) || payload.placeLink || ''
  const name = (payload.title || payload.businessName || campaign.name).slice(0, 40)

  const bizKeyword = [payload.businessName, payload.offer, payload.missionText, payload.title]
    .filter(Boolean)
    .join(' ')

  return {
    name,
    step: 0,
    campaignLink: payload.sourceUrl || campaign.campaignLink || '',
    placeLink,
    business,
    conditions,
    industry:
      campaign.industry && campaign.industry !== 'product'
        ? campaign.industry
        : guessIndustry(bizKeyword) || campaign.industry,
    noticeText,
    parsed: result
      ? {
          recognized: result.recognized,
          total: result.total,
          fields: result.fields,
          businessFound: ['name', 'address', 'phone', 'hours', 'holiday', 'parking', 'menus'].filter((k) =>
            clean(business[k])
          ),
          source: `${payload.sourceLabel} 확장`,
        }
      : {
          recognized: 0,
          total: 0,
          fields: [],
          businessFound: [],
          source: `${payload.sourceLabel} 확장`,
        },
    campaignInfo: {
      platform: payload.source,
      platformLabel: payload.sourceLabel,
      title: payload.title,
      businessName: payload.businessName || business.name,
      region: payload.region,
      type: payload.type,
      channel: payload.channel,
      provide: payload.offer || conditions.provide,
      keywords: payload.keywords.length ? payload.keywords : conditions.keywords || [],
      hashtags: payload.hashtags.length ? payload.hashtags : conditions.hashtags || [],
      minChars: conditions.minChars || null,
      photoMin: conditions.photoMin || null,
      needVideo: conditions.needVideo ?? null,
      needMap: conditions.needMap ?? null,
      needBanner: conditions.needBanner ?? null,
      deadline: conditions.deadline || payload.deadline,
      applyEnd: payload.applyEnd,
      reviewWindow: payload.visitWindow
        ? {
            start: String(payload.visitWindow).split('~')[0].trim(),
            end: String(payload.visitWindow).split('~')[1]?.trim() || '',
          }
        : null,
      placeLink: placeLink || payload.placeLink,
      placeLinks: payload.placeLink ? [payload.placeLink] : [],
      address: payload.address || business.address,
      missionText: payload.missionText.slice(0, 800),
      pageText: payload.pageText,
      needsPaste: false,
      message: '',
      missing: result ? (result.fields || []).filter((f) => !f.ok).map((f) => f.label) : [],
      recognized: result?.recognized || 0,
      total: result?.total || 21,
      sourceUrl: payload.sourceUrl,
      noticeText,
      imported: true,
      importedAt: new Date().toISOString(),
    },
    importMeta: {
      source: payload.source,
      sourceLabel: payload.sourceLabel,
      sourceUrl: payload.sourceUrl,
      campaignId: payload.campaignId,
      capturedAt: payload.capturedAt,
      at: new Date().toISOString(),
    },
  }
}

/** 화면에 보여 줄 가져오기 요약 한 줄. */
export function importSummaryText(patch) {
  const recognized = patch?.campaignInfo?.recognized || 0
  const total = patch?.campaignInfo?.total || 0
  if (!total) return '리뷰노트에서 가져왔어요.'
  return `리뷰노트에서 ${total}개 중 ${recognized}개 항목을 자동으로 채웠어요.`
}

/**
 * 같은 캠페인을 다시 가져올 때 새로 만들지 않고 갱신할 대상.
 * 글이 아직 없는(초안을 안 쓴) 같은 주소의 캠페인만 고른다 — 쓰던 글은 건드리지 않는다.
 */
export function findSameCampaign(campaigns, sourceUrl) {
  const url = clean(sourceUrl)
  if (!url) return null
  return (
    (campaigns || []).find(
      (c) => clean(c?.campaignInfo?.sourceUrl) === url && !clean(c?.draft?.body)
    ) || null
  )
}

/** postMessage 수신 판정 — 신뢰한 곳에서 온 리뷰 스튜디오용 메시지만 받는다. */
export function readImportMessage(event) {
  if (!event || !event.data || event.data.type !== IMPORT_MESSAGE_TYPE) return null
  const origin = String(event.origin || '')
  const trusted = origin.startsWith('chrome-extension://') || TRUSTED_ORIGINS.includes(origin)
  if (!trusted) return null
  return event.data.payload || null
}
