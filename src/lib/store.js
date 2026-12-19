import {
  SAMPLE_NOTICE,
  SAMPLE_BODY,
  SAMPLE_TITLE,
  SAMPLE_HASHTAGS,
  SAMPLE_BUSINESS,
  SAMPLE_MEMO,
} from './sample.js'
import { normalizeEdit } from './photoEdit.js'
import { normalizeMedia } from './media.js'

export const STORAGE_KEY = 'review-studio.v1'

// 브라우저 저장소(localStorage)는 대략 5MB다. 꽉 채우면 다른 설정까지 못 쓰니
// 4.6MB를 선으로 두고, 넘으면 화면에 분명히 알린다. (조용히 실패하지 않는다)
export const STORAGE_BUDGET = 4_600_000

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

// 가게·학원 홍보 모드의 기본 설정
// '캠페인 안내문' 대신 상호·지역 키워드·명의만 있으면 글이 나간다.
export const emptyPromo = () => ({
  owner: '', // 글에 나가는 사장님·원장님 명의 (예: 양덕 국어교습소 원장)
  kind: 'story', // story | recruit | notice | tip
  painReviews: '', // 붙여넣은 아쉬운 리뷰(여러 줄) — 유형·비율만 뽑아 쓴다
  painOn: false, // '아쉬운 리뷰 TOP 5' 안심 문단을 초안에 넣을지
})

export const emptyConditions = () => ({
  keywords: [],
  hashtags: [],
  minChars: null,
  photoMin: null,
  needVideo: null,
  needMap: null,
  needFairTrade: null,
  needReceipt: null,
  needBanner: null, // 디너의여왕 '배너 미등록'처럼 배너 삽입 조건이 있음
  aiBanned: null,
  platform: '', // 리뷰노트 | 디너의여왕 (안내문에서 감지)
  deadline: '',
  provide: '',
  place: '',
  visitWindow: '',
  visitDays: '', // 체험 가능 요일 (예: 토 / 일)
  visitTime: '', // 체험단 방문 가능 요일·시간 (고객용 영업시간과 별개)
  reservation: '', // 예약 안내 (예: 당일 예약 및 방문 가능)
  intro: '', // 안내문에 붙은 매장 소개 문단
  ownerRequests: '', // 사장님·업체 요청 사항 (본문에 자연스럽게 녹일 것)
  cautions: '',
})

export const emptyBusiness = () => ({
  name: '',
  address: '',
  phone: '',
  hours: '', // 고객용 실제 영업시간
  holiday: '',
  parking: '',
  menus: '',
})

export const emptyDraft = () => ({
  title: '',
  body: '',
  hashtags: '',
  titleCandidates: [],
})

export const emptyExtras = () => ({ receipt: '', clip: '', caption: '', thread: '', tips: '' })

export const emptyTone = () => ({
  voice: 'friendly', // 말투 칩: friendly(친근한 ~요체) | lively(발랄한 수다체) | plain(담백한 ~다체) | expert(전문가 톤)
  lineMode: 'short', // short | sentence
  speech: 'polite', // polite | plain
  soften: true,
  referenceStyle: 'custom-gpt', // custom-gpt | pohang-food | basic
})

// 0단계에서 고르는 것 — 내 블로그 말투·글 길이·업체 링크
// blog: 내 블로그 프리셋(perfume7942 / mathpohang / pohangblogpro / custom)
export const emptyBlog = () => ({
  presetId: 'perfume7942',
  customUrl: '',
  customSample: '',
})

// 3단 썸네일 문구 — 사진은 브라우저 안에서만 쓰고 저장하지 않는다.
export const emptyThumb = () => ({
  label: '', // 지역·업종 (예: 포항 물회 맛집)
  store: '', // 매장명 (예: 퐝물회)
  hook: '', // 한 줄 후킹 (예: 물회에 오징어통숙회까지!)
  dark: 1, // 하단 그라데이션 세기 0.6 ~ 1
  preset: 'dark', // dark(해폭칼형) | cream(크림 프레임형)
  saved: false, // 썸네일 JPG 저장 여부 (검수용)
  savedAt: '',
})

// 정리 카드 인포그래픽(표지·매장정보·메뉴가격·방문체크) 저장 여부
export const emptySummaryCard = () => ({ saved: false, savedAt: '' })

export const newCampaign = (patch = {}) => ({
  id: uid(),
  name: '새 캠페인',
  mode: 'review', // review(체험단 리뷰) | photo(사진 넣고 쓰기) | promo(가게·학원 홍보)
  industry: 'food', // food | beauty | party | product | edu | shop
  promo: emptyPromo(),
  status: '작성 중',
  noticeText: '',
  conditions: emptyConditions(),
  parsed: null,
  business: emptyBusiness(),
  blog: emptyBlog(),
  length: 'normal', // short(1000) | normal(1500) | long(2000)
  headingCount: 'auto', // 소제목 개수 칩: auto | '4' | '5' | '6'
  photos: [], // '사진 넣고 쓰기' 모드에서 올린 사진 (순서 = 글 순서). 썸네일만 저장한다.
  // '체험단 리뷰' 2단계에서 글 자리에 끼워 볼 사진·영상. 원본은 올린 기기 메모리에만 있고,
  // 보관함에는 작은 미리보기(thumb)만 저장해 다시 열어도 보이게 한다.
  media: [],
  placeLink: '',
  placeInfo: null, // 플레이스에서 읽은 가게 정보 요약(메뉴·특징 등)
  campaignLink: '', // 체험단 캠페인 링크(리뷰노트·디너의여왕)
  campaignInfo: null, // 체험단 링크에서 읽은 조건 요약
  importMeta: null, // 리뷰노트 확장으로 가져온 기록(언제·어느 캠페인)
  memo: '',
  tone: emptyTone(),
  outputScope: 'blog', // blog | bundle
  faq: false, // 질문형 소제목 + FAQ 3개 포함
  draft: emptyDraft(),
  extras: emptyExtras(),
  thumb: emptyThumb(),
  summaryCard: emptySummaryCard(),
  checklist: {},
  step: 0, // 0: 한 번에 시작 · 1: 입력 · 2: 완성본
  savedAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  ...patch,
})

const sampleCampaign = () =>
  newCampaign({
    id: 'sample-oceanview',
    name: '샘플 · 포항 오션뷰 파티룸',
    industry: 'party',
    status: '검수 중',
    sample: true,
    noticeText: SAMPLE_NOTICE,
    conditions: {
      keywords: ['포항 파티룸', '포항 파티룸 추천', '오션뷰 파티룸'],
      hashtags: [
        '#포항파티룸',
        '#포항파티룸추천',
        '#오션뷰파티룸',
        '#포항데이트',
        '#포항모임장소',
        '#생일파티',
      ],
      minChars: 1000,
      photoMin: 15,
      needVideo: true,
      needMap: true,
      needFairTrade: true,
      needReceipt: true,
      aiBanned: true,
      deadline: '2026-12-18',
      provide: '파티룸 프라이빗 룸 3시간 이용 (4인 기준) + 생일 데코 세팅',
      place: '경북 포항시 북구 해안로 12',
      visitWindow: '2026-12-01 ~ 2026-12-20',
      visitTime: '수요일 ~ 일요일 17:00 ~ 21:00 (토요일 제외)',
      cautions: 'AI 리뷰 금지 · 직접 찍은 사진만 · 전체 공개 6개월 유지',
    },
    parsed: { recognized: 18, total: 21 },
    business: SAMPLE_BUSINESS,
    memo: SAMPLE_MEMO,
    tone: { ...emptyTone(), referenceStyle: 'custom-gpt' },
    draft: {
      title: SAMPLE_TITLE,
      body: SAMPLE_BODY,
      hashtags: SAMPLE_HASHTAGS,
      titleCandidates: [],
    },
    step: 2,
  })

// 금칙어 기본값 — '강추·대박'처럼 체험단 검수에서 자주 걸리는 과장 표현을 포함한다.
export const DEFAULT_FORBIDDEN = ['최저가', '1위', '보장', '무조건', '완벽', '강추', '대박', '지금 구매', '꼭 주문']

export const defaultState = () => {
  const sample = sampleCampaign()
  return {
    version: 2,
    campaigns: [sample],
    activeId: sample.id,
    lastIds: {}, // 모드별로 마지막에 보던 캠페인 id (모드 전환 시 되돌아오기)
    // 클라우드 동기화 — 지운 캠페인의 흔적(tombstone)과 설정·말투를 바꾼 시각.
    // 빈 기기에서 처음 열었을 때 서버의 금지어·말투를 덮어쓰지 않도록 빈 값으로 둔다.
    tombstones: {},
    settingsUpdatedAt: '',
    voiceUpdatedAt: '',
    cloud: { rev: 0, at: '' },
    settings: {
      provider: 'none', // none | anthropic | openai
      anthropicKey: '',
      anthropicModel: 'claude-sonnet-4-5',
      openaiKey: '',
      openaiModel: 'gpt-4.1',
      forbidden: [...DEFAULT_FORBIDDEN],
      customPhrases: [],
      workspaceName: '내 작업공간',
    },
    voice: {
      samples: '',
      note: '',
    },
    versions: [],
  }
}

// 대표사진(★)은 한 장만 — 여러 장이 켜져 있으면 첫 번째만 남긴다.
const ensureOneStar = (photos) => {
  let seen = false
  return photos.map((p) => {
    if (!p.starred) return p
    if (seen) return { ...p, starred: false }
    seen = true
    return p
  })
}

export function normalizeState(parsed) {
  if (!parsed || !Array.isArray(parsed.campaigns) || parsed.campaigns.length === 0) return null
  const base = defaultState()
  const state = {
    ...base,
    ...parsed,
    settings: { ...base.settings, ...(parsed.settings || {}) },
    voice: { ...base.voice, ...(parsed.voice || {}) },
    versions: Array.isArray(parsed.versions) ? parsed.versions : [],
    campaigns: parsed.campaigns.map((c) => ({
      ...newCampaign(),
      ...c,
      mode: c.mode === 'promo' ? 'promo' : c.mode === 'photo' ? 'photo' : 'review',
      promo: { ...emptyPromo(), ...(c.promo || {}) },
      conditions: { ...emptyConditions(), ...(c.conditions || {}) },
      business: { ...emptyBusiness(), ...(c.business || {}) },
      tone: {
        ...emptyTone(),
        ...(c.tone || {}),
        voice: ['friendly', 'lively', 'plain', 'expert'].includes(c.tone?.voice)
          ? c.tone.voice
          : 'friendly',
      },
      blog: { ...emptyBlog(), ...(c.blog || {}) },
      length: ['short', 'normal', 'long'].includes(c.length) ? c.length : 'normal',
      headingCount: ['auto', '4', '5', '6'].includes(String(c.headingCount ?? 'auto'))
        ? String(c.headingCount ?? 'auto')
        : 'auto',
      media: normalizeMedia(c.media),
      photos: Array.isArray(c.photos)
        ? ensureOneStar(
            c.photos
              .filter((p) => p && typeof p === 'object')
              .slice(0, 30)
              .map((p, i) => ({
                id: p.id || `p${i}`,
                name: String(p.name || ''),
                caption: String(p.caption || ''),
                // 사진 먼저 + 사진별 소감 — 예전 글에는 없으므로 빈 값으로 채운다 (하위 호환)
                note: String(p.note || ''),
                starred: Boolean(p.starred),
                thumb: String(p.thumb || ''),
                w: Number(p.w) || 0,
                h: Number(p.h) || 0,
                // 보정·꾸미기(스티커)·모자이크 값만 저장한다. (사진 원본은 기기 메모리에만 있다)
                edit: normalizeEdit(p.edit),
              }))
          )
        : [],
      placeLink: typeof c.placeLink === 'string' ? c.placeLink : '',
      placeInfo: c.placeInfo || null,
      campaignLink: typeof c.campaignLink === 'string' ? c.campaignLink : '',
      campaignInfo: c.campaignInfo || null,
      importMeta: c.importMeta || null,
      draft: { ...emptyDraft(), ...(c.draft || {}) },
      extras: { ...emptyExtras(), ...(c.extras || {}) },
      thumb: { ...emptyThumb(), ...(c.thumb || {}) },
      summaryCard: { ...emptySummaryCard(), ...(c.summaryCard || {}) },
      checklist: c.checklist || {},
      // 3단계 → 2단계로 합쳐진 구조. 예전에 3단계에서 저장한 캠페인은 2단계로 옮긴다.
      // 0단계(한 번에 시작)는 체험단 리뷰에만 있고, 사진·홍보 글은 1단계부터 시작한다.
      step:
        c.mode === 'promo' || c.mode === 'photo'
          ? Number(c.step) >= 2
            ? 2
            : 1
          : Number(c.step) === 0
          ? 0
          : Number(c.step) >= 2
          ? 2
          : 1,
    })),
  }
  if (!state.campaigns.find((c) => c.id === state.activeId)) {
    state.activeId = state.campaigns[0].id
  }

  // v2 마이그레이션 — 예전 기본값(포항 맛집 형식)으로 저장된 캠페인은 커스텀 GPT 스타일로 옮기고,
  // 금칙어 기본값(강추·대박 등)을 보강한다. 스타일은 1단계에서 한 번 누르면 되돌릴 수 있다.
  if (Number(parsed.version) < 2) {
    state.campaigns = state.campaigns.map((c) => ({
      ...c,
      tone: {
        ...c.tone,
        referenceStyle:
          c.tone?.referenceStyle === 'pohang-food' || !c.tone?.referenceStyle
            ? 'custom-gpt'
            : c.tone.referenceStyle,
      },
    }))
    state.settings = {
      ...state.settings,
      forbidden: Array.from(new Set([...(state.settings.forbidden || []), ...DEFAULT_FORBIDDEN])),
    }
    state.version = 2
  }

  return state
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    return normalizeState(JSON.parse(raw)) || defaultState()
  } catch (err) {
    console.warn('저장된 작업을 불러오지 못했습니다.', err)
    return defaultState()
  }
}

/** 저장 공간이 모자라서 실패한 오류인지 (브라우저마다 이름·번호가 다르다) */
export function isQuotaError(err) {
  if (!err) return false
  const name = String(err.name || '')
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  )
}

/** 글자 수 → 저장소가 세는 바이트 (대부분 UTF-16이라 글자당 2바이트) */
export function byteSize(text) {
  const s = String(text || '')
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length
  return s.length * 2
}

export function stateBytes(state) {
  try {
    return byteSize(JSON.stringify(state))
  } catch {
    return Number.POSITIVE_INFINITY
  }
}

/**
 * 이 기기(localStorage)에 저장한다.
 * 성공하면 { ok: true }, 실패하면 { ok: false, reason } — 부르는 쪽이 화면에 알린다.
 * (예전에는 실패해도 조용히 넘어가서 저장된 줄 알았다)
 */
export function saveState(state) {
  let raw
  try {
    raw = JSON.stringify(state)
  } catch (err) {
    console.warn('저장할 내용을 글로 만들지 못했습니다.', err)
    return { ok: false, reason: 'unknown', bytes: 0, error: err }
  }
  if (typeof localStorage === 'undefined') {
    // 브라우저 밖(시험·미리보기)에서는 저장할 곳이 없다.
    return { ok: false, reason: 'no-storage', bytes: byteSize(raw), error: null }
  }
  try {
    localStorage.setItem(STORAGE_KEY, raw)
    return { ok: true, reason: '', bytes: byteSize(raw), error: null }
  } catch (err) {
    const quota = isQuotaError(err)
    console.warn(quota ? '저장 공간이 부족해 저장하지 못했습니다.' : '저장하지 못했습니다.', err)
    return { ok: false, reason: quota ? 'quota' : 'unknown', bytes: byteSize(raw), error: err }
  }
}

/** 캠페인 한 칸만 바꾼 새 상태를 만든다 (화면 상태와 저장 결과를 같은 내용으로 맞출 때) */
export function withCampaignPatch(state, updater) {
  const now = new Date().toISOString()
  return {
    ...state,
    campaigns: (state.campaigns || []).map((c) =>
      c.id === state.activeId
        ? {
            ...c,
            ...(typeof updater === 'function' ? updater(c) : updater),
            // 예시 캠페인을 고쳐 쓰면 그때부터 진짜 내 캠페인이 된다.
            sample: false,
            savedAt: now,
            updatedAt: now,
          }
        : c
    ),
  }
}

export const activeCampaign = (state) =>
  state.campaigns.find((c) => c.id === state.activeId) || state.campaigns[0]

// 예전에 저장한 캠페인은 mode가 없으므로 체험단 리뷰로 본다. (기존 데이터 보존)
export const campaignMode = (c) =>
  c?.mode === 'promo' ? 'promo' : c?.mode === 'photo' ? 'photo' : 'review'

export const isMissing = (value) =>
  !value || /확인\s*필요/.test(String(value))
