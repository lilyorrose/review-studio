// 네이버 플레이스 링크 → 가게 정보 자동 채움 (써니랩 Vercel API 경유)
// GitHub Pages는 CORS로 네이버를 직접 못 부르기 때문에 서버리스 API를 거친다.
// 가져온 정보는 매장 정보·메뉴·특징 데이터뿐이고, 사진은 내려받지 않는다.
// 2026-12-15: 서버가 네이버 공개 GraphQL로 읽도록 바뀌면서 주소를 /api/place-fetch 로 옮겼다.
//   (예전 /api/place-info 도 같은 서버 코드라 그대로 동작한다. 새 주소가 영업시간·브레이크·
//    라스트오더·정기휴무·메뉴 가격을 더 정확히 준다.)

import { shortName } from './text.js'

export const PLACE_API =
  'https://sunnylab-site.vercel.app/api/place-fetch'

// 예전 주소(서버 장애·구버전 대비). 첫 주소가 404/실패면 여기로 한 번 더 시도한다.
export const PLACE_API_FALLBACK = 'https://sunnylab-site.vercel.app/api/place-info'

export const isPlaceLink = (text) =>
  /(naver\.me\/|place\.naver\.com|map\.naver\.com|placeId=|pinId=|\/place\/\d{5,})/i.test(String(text || ''))

// 카테고리 → 업종 프리셋
export function industryFromCategory(category = '') {
  const c = String(category)
  if (/미용|네일|피부|헤어|속눈썹|왁싱|에스테틱|두피|탈모|발각질|마사지|스파/.test(c)) return 'beauty'
  if (/숙소|호텔|펜션|글램핑|파티룸|모텔|리조트/.test(c)) return 'party'
  if (/레이저|서바이벌|방탈출|보드게임|클라이밍|볼링|당구|스크린골프|오락|놀거리|체험|테마파크|트램폴린|키즈|사격|양궁/.test(c))
    return 'activity'
  if (/학원|교습|교육|스터디/.test(c)) return 'edu'
  if (/카페|디저트|베이커리|빵|음식|식당|한식|중식|일식|양식|분식|고기|국수|만두|술집|이자카야|호프|치킨|피자|횟집|뷔페|뷰티|소품|편의점|마트|상점/.test(c))
    return 'food'
  return 'shop'
}

const clean = (v) => String(v || '').trim()

/** API가 내려준 place 객체를 캠페인 입력칸으로 옮긴다. */
export function placeToCampaign(place) {
  if (!place) return null
  const business = {
    name: clean(place.name),
    address: clean(place.roadAddress || place.address),
    phone: clean(place.phone),
    hours: clean(place.hoursText),
    holiday: clean(place.holiday),
    parking: clean(place.parking),
    menus: clean(place.menuText),
  }
  const keywords = suggestKeywords(place)
  return {
    business,
    industry: industryFromCategory(place.category),
    keywords,
    name: clean(place.name),
    placeInfo: {
      placeId: place.placeId,
      name: place.name,
      category: place.category,
      address: place.roadAddress || place.address,
      phone: place.phone,
      hours: place.hoursText,
      holiday: place.holiday,
      parking: place.parking,
      menus: place.menus || [],
      menuText: place.menuText,
      description: place.description,
      features: place.features || [],
      conveniences: place.conveniences || [],
      payment: place.payment || [],
      rating: place.rating,
      reviewCount: place.reviewCount,
      mapUrl: place.mapUrl,
      sourceUrl: place.sourceUrl,
      fetchedAt: place.fetchedAt,
    },
  }
}

/**
 * 플레이스에서 읽은 값으로 빈 칸만 채운다. 내가 적은 값은 그대로 둔다.
 * 0단계 업체 링크·리뷰노트 확장 가져오기가 같은 규칙을 쓴다.
 */
export function applyPlace(campaign, place) {
  const mapped = placeToCampaign(place)
  if (!mapped) return campaign
  const business = { ...campaign.business }
  Object.entries(mapped.business).forEach(([key, value]) => {
    if (value && !String(business[key] || '').trim()) business[key] = value
  })
  const conditions = { ...campaign.conditions }
  if (!(conditions.keywords || []).length && mapped.keywords.length) {
    conditions.keywords = mapped.keywords
  }
  return {
    ...campaign,
    business,
    conditions,
    industry: mapped.industry || campaign.industry,
    placeInfo: mapped.placeInfo,
    name: campaign.name === '새 캠페인' || !campaign.name ? mapped.name : campaign.name,
  }
}

/** 링크 하나로 정보를 가져온다. 실패하면 이해할 수 있는 한국어 오류를 던진다. */
export async function fetchPlaceInfo(link, { timeoutMs = 20000 } = {}) {
  const value = clean(link)
  if (!value) throw new Error('업체 링크를 먼저 넣어 주세요.')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const data = await readPlaceApi(value, controller.signal)
    return data.place
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('가게 정보를 읽는 데 시간이 오래 걸려요. 잠시 뒤 다시 눌러 주세요.')
    }
    if (err instanceof TypeError) {
      throw new Error('정보 서버에 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/** 새 주소로 읽고, 404·405(주소가 아직 배포 전)면 예전 주소로 한 번 더 시도한다. */
async function readPlaceApi(value, signal) {
  const url = `${PLACE_API}?url=${encodeURIComponent(value)}`
  const res = await fetch(url, { signal, headers: { accept: 'application/json' } })
  let data = null
  try {
    data = await res.json()
  } catch {
    throw new Error('가게 정보를 읽지 못했어요. 잠시 뒤 다시 눌러 주세요.')
  }
  if (data?.ok) return data
  if ([404, 405, 400].includes(res.status) && /EMPTY|BAD_URL|BAD_HOST|NO_PLACE_ID/.test(String(data?.code || ''))) {
    return data
  }
  if (res.status === 404) {
    const retry = await fetch(`${PLACE_API_FALLBACK}?url=${encodeURIComponent(value)}`, {
      signal,
      headers: { accept: 'application/json' },
    })
    const alt = await retry.json().catch(() => null)
    if (alt?.ok) return alt
  }
  throw new Error(data?.error || '가게 정보를 찾지 못했어요. 링크를 확인해 주세요.')
}

/** 상호·카테고리에서 검색 키워드 후보를 만든다. (예: 포항 떡갈비, 포항 이자카야) */
export function suggestKeywords(place) {
  const region = (String(place?.address || place?.roadAddress || '').match(
    /(포항|경주|대구|부산|울산|서울|경산|영천|칠곡|구미|안동|김천)/
  ) || [''])[0]
  const categories = String(place?.category || '')
    .split(/[,·/]/)
    .map((s) => s.trim())
    .filter(Boolean)
  const first = categories[0] || ''
  const nameWord = shortName(place?.name) || String(place?.name || '')
    .replace(/\s*(점|지점|본점)$/, '')
    .split(/\s+/)
    .pop()
  const out = []
  if (region && first) out.push(`${region} ${first}`)
  if (first && nameWord && !first.includes(nameWord)) out.push(`${region ? `${region} ` : ''}${nameWord}`)
  if (place?.name && nameWord !== place.name) out.push(nameWord)
  return Array.from(new Set(out.filter(Boolean))).slice(0, 3)
}

/** 화면에 보여 줄 요약 줄 (상호·카테고리·주소·전화·영업시간·메뉴 수) */
export function placeSummaryLines(place) {
  if (!place) return []
  const lines = []
  if (place.roadAddress || place.address) lines.push(place.roadAddress || place.address)
  if (place.phone) lines.push(place.phone)
  // place는 hoursText, 캠페인에 저장된 placeInfo는 hours(문자열)를 쓴다.
  const hours = typeof place.hoursText === 'string' ? place.hoursText : typeof place.hours === 'string' ? place.hours : ''
  if (hours) lines.push(`영업 ${hours}`)
  if (place.closed || place.holiday) lines.push(place.closed || place.holiday)
  if (place.parking) lines.push(`주차 ${place.parking}`)
  const menuCount = Array.isArray(place.menus) ? place.menus.length : 0
  if (menuCount) lines.push(`메뉴 ${menuCount}가지`)
  return lines
}
