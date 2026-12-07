// 체험단 링크(리뷰노트·디너의여왕 등) → 조건 자동 채움 (써니랩 Vercel API 경유)
// GitHub Pages는 CORS로 체험단 사이트를 직접 못 부르기 때문에 서버리스 API를 거친다.
// 디너의여왕은 상세가 공개돼 있어 대부분 읽히고, 리뷰노트는 상세가 로그인 전용이라
// 기본 정보만 받아 오고 "안내문을 붙여넣어 달라"는 안내를 함께 받는다.

import { guessIndustry, looksLikeAddress } from './parse.js'

export const CAMPAIGN_API = 'https://sunnylab-site.vercel.app/api/campaign-info'

export const isCampaignLink = (text) =>
  /(reviewnote\.co\.kr\/campaigns|dinnerqueen\.net\/taste|revu\.net|gangnamfood\.kr|seouloppa\.co\.kr)/i.test(
    String(text || '')
  )

const clean = (v) => String(v || '').trim()
const has = (v) => Boolean(clean(v))

/** 서버가 준 응답을 그대로 돌려주고, 실패는 한국어 오류로 바꾼다. */
export async function fetchCampaignInfo(link, { timeoutMs = 28000 } = {}) {
  const value = clean(link)
  if (!value) throw new Error('체험단 링크를 먼저 넣어 주세요.')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${CAMPAIGN_API}?url=${encodeURIComponent(value)}`, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    })
    let data = null
    try {
      data = await res.json()
    } catch {
      throw new Error('체험단 안내를 읽지 못했어요. 잠시 뒤 다시 눌러 주세요.')
    }
    if (!data?.ok) {
      const err = new Error(data?.error || '체험단 안내를 찾지 못했어요. 링크를 확인해 주세요.')
      err.code = data?.code || ''
      err.needsPaste = Boolean(data?.needsPaste)
      err.data = data
      throw err
    }
    return data
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('체험단 안내를 읽는 데 시간이 오래 걸려요. 잠시 뒤 다시 눌러 주세요.')
    }
    if (err instanceof TypeError) {
      throw new Error('안내 서버에 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 링크가 막혀 안내문을 붙여넣은 뒤: '안내문을 붙여넣어 달라'는 안내를 내리고
 * 읽은 항목 수를 안내문 기준으로 바꾼다.
 */
export function markNoticeParsed(info, result) {
  if (!info) return info
  return {
    ...info,
    needsPaste: false,
    message: '',
    recognized: result.recognized,
    total: result.total,
    fromNotice: true,
    missing: (result.fields || []).filter((f) => !f.ok).map((f) => f.label),
    provide: info.provide || result.conditions?.provide || '',
  }
}

/** 캠페인 정보를 화면에 보여 줄 줄로 바꾼다. (요약 카드) */
export function campaignSummaryRows(info) {
  // 서버 응답({campaign:{…}})과 캠페인에 저장해 둔 요약({businessName, …}) 둘 다 받는다.
  const c = info?.campaign || info
  if (!c || typeof c !== 'object') return []
  const rows = []
  const push = (label, value, tone = '') => {
    if (has(value)) rows.push({ label, value: String(value), tone })
  }
  push('업체', c.businessName)
  push('지역', c.region)
  push('방식', [c.type, c.channel].filter(Boolean).join(' · '))
  push('제공 내역', c.provide)
  if (c.keywords?.length) push('필수 키워드', c.keywords.join(', '), 'brand')
  if (c.hashtags?.length) push('해시태그', c.hashtags.join(' '))
  const mission = []
  if (c.minChars) mission.push(`${Number(c.minChars).toLocaleString('ko-KR')}자 이상`)
  if (c.photoMin) mission.push(`사진 ${c.photoMin}장 이상`)
  if (c.needVideo) mission.push('영상')
  if (c.needMap) mission.push('지도')
  if (c.needBanner) mission.push('배너')
  push('미션', mission.join(' · '), mission.length ? 'brand' : '')
  const applyEnd = c.applyWindow?.end || c.applyEnd
  if (applyEnd) push('신청 마감', applyEnd)
  if (c.deadline) push('리뷰 마감', c.deadline)
  if (c.reviewWindow?.start)
    push('체험 기간', [c.reviewWindow.start, c.reviewWindow.end].filter(Boolean).join(' ~ '))
  if (c.visitTime) push('체험 시간', c.visitTime)
  if (c.holiday) push('휴무', c.holiday)
  push('업체 링크', c.placeLink)
  if (c.reward) push('포인트', c.reward)
  return rows
}

/**
 * 서버가 읽은 캠페인 정보를 캠페인 입력칸에 옮긴다.
 * 이미 내가 적은 값은 덮지 않는다. (플레이스 자동 채움과 같은 규칙)
 */
export function campaignInfoToPatch(campaign, info) {
  const c = info?.campaign || {}
  const business = { ...campaign.business }
  const conditions = { ...campaign.conditions }
  const setBiz = (key, value, guard = true) => {
    if (!has(value)) return
    if (guard && has(business[key])) return
    if (key === 'address' && !looksLikeAddress(value)) return
    business[key] = clean(value)
  }
  const setCond = (key, value) => {
    if (value === null || value === undefined) return
    if (Array.isArray(value)) {
      if (value.length && !(conditions[key] || []).length) conditions[key] = value
      return
    }
    if (typeof value === 'boolean' || typeof value === 'number') {
      if (conditions[key] === null || conditions[key] === undefined) conditions[key] = value
      return
    }
    if (!has(value)) return
    if (has(conditions[key])) return
    conditions[key] = clean(value)
  }

  setBiz('name', c.businessName)
  setBiz('address', c.address)
  setBiz('phone', c.phone)
  setBiz('hours', c.hours)
  setBiz('holiday', c.holiday)
  setBiz('parking', c.parking)
  setBiz('menus', c.menus)

  setCond('keywords', c.keywords || [])
  setCond('hashtags', c.hashtags || [])
  setCond('minChars', c.minChars)
  setCond('photoMin', c.photoMin)
  setCond('needVideo', c.needVideo)
  setCond('needMap', c.needMap)
  setCond('needBanner', c.needBanner)
  setCond('needFairTrade', c.needFairTrade)
  setCond('deadline', c.deadline)
  setCond('provide', c.provide)
  if (c.address && looksLikeAddress(c.address)) setCond('place', c.address)
  setCond('visitTime', c.visitTime)
  setCond(
    'visitWindow',
    c.reviewWindow?.start ? [c.reviewWindow.start, c.reviewWindow.end].filter(Boolean).join(' ~ ') : ''
  )
  setCond('platform', info.platformLabel)
  setCond('cautions', c.cautions)

  const name =
    campaign.name === '새 캠페인' || !campaign.name
      ? clean(c.businessName) || campaign.name
      : campaign.name

  const placeLink =
    has(campaign.placeLink) || !has(c.placeLink) ? campaign.placeLink : clean(c.placeLink)

  return {
    business,
    conditions,
    name,
    industry:
      campaign.industry && campaign.industry !== 'product'
        ? campaign.industry
        : guessIndustry([c.provide, c.businessName, c.title].filter(Boolean).join(' ')),
    placeLink,
    campaignInfo: {
      platform: info.platform,
      platformLabel: info.platformLabel,
      title: c.title,
      businessName: c.businessName,
      region: c.region || '',
      type: c.type || '',
      channel: c.channel || '',
      reward: c.reward || '',
      provide: c.provide,
      keywords: c.keywords || [],
      hashtags: c.hashtags || [],
      minChars: c.minChars || null,
      photoMin: c.photoMin || null,
      needVideo: c.needVideo ?? null,
      needMap: c.needMap ?? null,
      needBanner: c.needBanner ?? null,
      deadline: c.deadline || '',
      applyEnd: c.applyWindow?.end || c.applyEnd || '',
      reviewWindow: c.reviewWindow || null,
      visitTime: c.visitTime || '',
      holiday: c.holiday || '',
      placeLink: c.placeLink || '',
      placeLinks: c.placeLinks || [],
      address: c.address || '',
      cautions: c.cautions || '',
      missionText: c.missionText ? String(c.missionText).slice(0, 800) : '',
      needsPaste: Boolean(info.needsPaste),
      message: info.message || '',
      missing: info.missing || [],
      recognized: info.recognized || 0,
      total: info.total || 0,
      sourceUrl: info.sourceUrl,
      noticeText: info.noticeText || '',
    },
    parsed: {
      recognized: info.recognized || 0,
      total: info.total || 0,
      fields: info.fields || [],
      businessFound: ['name', 'address', 'phone', 'hours', 'holiday', 'parking', 'menus'].filter((k) =>
        has(business[k])
      ),
      source: info.platformLabel,
    },
  }
}
