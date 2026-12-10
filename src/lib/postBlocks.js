// 2026 네이버 '올해의 블로그' 여행·맛집 12인 분석
// (work/2026-naver-food-bloggers-benchmark.md)에서 실제 상위 글을 읽고 뽑은 장치를
// 내장 생성기·프롬프트가 같은 모양으로 쓰도록 모아 둔다.
//
//  ① 도입 직후 '3줄 요약' + ✔ 매장 정보 (사각사마)
//  ② 마무리 '좋은 점 1·2·3 / 아쉬운 점 1' (냠냠 모음집)
//  ③ 제목은 25자 그대로 + 본문 첫 줄에 지역+메뉴/업종+방문 상황 롱테일 문장 (이너피쓰·꼬마식빵)
//  ④ 1~2줄 짧은 문단 · 먹는 순서 서술 · 메뉴 이름 전수/가격 병기 · 해시태그 3층
//
// 원칙은 기존 생성기와 같다. 확인된 값만 쓰고, 모르는 값은 [확인 필요]·[직접 보완]으로 남긴다.

export const BLOCK_VERSION = '2026-12-10'

/* ------------------------------------------------------------------ */
/* 0. 지역·동네·방문 상황                                                */
/* ------------------------------------------------------------------ */

const DONG_RE = /([가-힣]{1,5}(?:동|읍|면))(?=[\s\d,)]|$)/
const REGION_RE = /(포항|경주|대구|부산|울산|서울|경산|영천|구미|안동|김천|창원|전주|광주|대전|인천|수원)/

/** 주소에서 '양덕동' 같은 동·읍·면 이름만 뽑는다. */
export function dongOf(address) {
  const hit = String(address || '').match(DONG_RE)
  return hit ? hit[1] : ''
}

/** '포항 양덕동'처럼 검색에 쓰는 앞머리. */
export function spotPhrase({ region = '', address = '' } = {}) {
  const dong = dongOf(address)
  return [region, dong].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' ')
}

// 이미 앞머리에 지역이 들어갔으면 키워드에서는 지역을 빼고 붙인다. ('포항 항구동 이자카야')
function keywordLabel(keyword, region, spot) {
  const kw = String(keyword || '')
  if (region && spot.includes(region) && kw.includes(region)) {
    return kw.split(region).join(' ').replace(/\s+/g, ' ').trim() || kw
  }
  return kw
}

/** 롱테일 문장에 넣을 방문 상황 — 동행이나 그날 날씨까지만. 확인된 것만. */
export function situationOf({ companion = '', weather = false } = {}) {
  if (companion) return `${companion}${/^[가-힣]+$/.test(companion) ? josaWa(companion) : ''}`
  if (weather) return '비 오는 날'
  return ''
}

function josaWa(word) {
  const last = String(word || '').slice(-1)
  const code = last.charCodeAt(0)
  if (!code) return '와'
  const jong = (code - 0xac00) % 28
  return jong === 0 ? '와' : '과'
}

/* ------------------------------------------------------------------ */
/* ① 본문 첫 줄 롱테일 문장                                              */
/* ------------------------------------------------------------------ */

/**
 * 제목(25자)과 별개로 검색어를 넓히는 첫 줄.
 * 지역 + 메뉴·업종 + 방문 상황을 한 문장에 담는다. (이너피쓰·꼬마식빵식)
 */
export function longTailLine({ spot = '', keyword = '', region = '', name = '', kindLabel = '후기', situation = '' }) {
  const where = spot ? `${spot} ` : ''
  const when = situation ? `${situation} ` : ''
  const label = kindLabel && kindLabel !== '후기' ? `${kindLabel} ` : ''
  const kw = keywordLabel(keyword, region, spot)
  return `${where}${kw} ${name}, ${when}다녀와서 ${label}후기와 방문 팁을 한 번에 정리해 볼게요.`
}

/* ------------------------------------------------------------------ */
/* ② 3줄 요약 + ✔ 매장 정보 블록                                          */
/* ------------------------------------------------------------------ */

/** 문장 하나를 요약 한 줄 길이로 자른다. 문장 중간에서 끊기면 마지막 어절을 덜어 낸다. */
export function clipSentence(text, max = 42) {
  const t = String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/, '')
    .trim()
  if (!t) return ''
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const at = cut.lastIndexOf(' ')
  return (at > max * 0.6 ? cut.slice(0, at) : cut).trim()
}

/** 영업시간 문자열에서 라스트오더만 뽑는다. 없으면 빈 값. */
export function lastOrderOf(hours) {
  const t = String(hours || '')
  const m = t.match(/(?:라스트\s*오더|L\.?\s*O\.?)\s*[:：]?\s*([0-9]{1,2}\s*[:시]\s*[0-9]{0,2})/i)
  if (m) return m[1].replace(/\s+/g, '').replace('시', ':').replace(/:$/, '')
  const b = t.match(/(?:브레이크\s*타임)\s*[:：]?\s*([0-9]{1,2}\s*[:시]\s*[0-9]{0,2})/i)
  if (b) return `브레이크타임 ${b[1].replace(/\s+/g, '')}`
  return ''
}

/** 주소·영업시간·라스트오더·주차를 ✔ 한 줄씩. 모르는 값은 [확인 필요]. */
export function checkInfoLines({
  address = '',
  hours = '',
  parking = '',
  parkingSaid = '',
  industry = '',
  phone = '',
  reservation = '',
  price = '',
} = {}) {
  const lo = lastOrderOf(hours)
  // 내가 말한 주차 문장은 "주차는 ~"로 시작하므로 라벨과 겹치지 않게 다듬는다.
  const said = String(parkingSaid || '')
    .replace(/^주차는\s*/, '')
    .replace(/^주차\s*/, '')
    .trim()
  const parked = said || String(parking || '').trim() || '[확인 필요]'
  const foodLike = ['food', 'cafe', 'beauty', 'product', 'edu', 'shop', ''].includes(industry)
  const rows = [
    `✔ 주소 : ${String(address || '').trim() || '[확인 필요]'}`,
    `✔ 영업시간 : ${String(hours || '').trim() || '[확인 필요]'}`,
  ]
  if (foodLike) rows.push(`✔ 라스트오더 : ${lo || '[확인 필요]'}`)
  else if (String(reservation || '').trim()) rows.push(`✔ 예약 : ${String(reservation).trim()}`)
  else if (String(price || '').trim()) rows.push(`✔ 이용 요금 : ${String(price).trim()}`)
  rows.push(`✔ 주차 : ${parked}`)
  if (String(phone || '').trim()) rows.push(`✔ 문의 : ${String(phone).trim()}`)
  return rows
}

/**
 * 제공 내역 원문을 공정위 문장에 넣을 수 있는 자연스러운 말로 다듬는다.
 * 예) '1인2게임.3명까지(42,000원)' → '1인 2게임 체험(3명까지, 42,000원 상당)'
 * 원문 숫자·구성은 바꾸지 않는다.
 */
export function normalizeProvide(raw) {
  let t = String(raw || '').replace(/\s+/g, ' ').trim()
  if (!t) return ''
  // 여러 개를 '+'로 준 경우 첫 항목만 쓴다. (공정위 문구가 너무 길어지지 않게)
  t = t.split(/\s*\+\s*|\s*·\s*/)[0].trim()
  if (!t) return ''
  // '1인2게임'처럼 붙은 숫자·단위를 띄운다. ('1인'처럼 붙는 단위는 그대로 둔다)
  t = t
    .replace(/(\d+\s*인)\s*(?=\d)/g, '$1 ')
    .replace(/\.\s*(?=\d)/g, ' ')
    .replace(/☆|★|!!+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  // '1인 2게임 3명까지' → '1인 2게임, 3명까지'
  t = t.replace(/(게임|판|회|시간)\s+(?=\d+\s*명)/, '$1, ')
  // '(42,000원)' / '(42,000원 상당)' → '42,000원 상당' (괄호를 풀어 문장에 잇는다)
  t = t.replace(/(\S)\s*\(\s*([0-9][0-9,]*\s*원)(?:\s*상당)?\s*\)/g, '$1 $2 상당')
  t = t.replace(/^\s*\(\s*([0-9][0-9,]*\s*원)(?:\s*상당)?\s*\)/g, '$1 상당')
  t = t.replace(/\s+/g, ' ').trim()
  // '3명까지', '42,000원 상당' 처럼 사물이 아닌 말로 끝나면 '체험'을 붙여 문장을 완성한다.
  if (/(상당|까지)$/.test(t)) t = `${t} 체험`
  return t
}
/**
 * 도입 직후 3줄 요약 + ✔ 정보 블록.
 * bullets 는 확인된 사실에서 만든 문장 3개(모자라면 [직접 보완]).
 */
export function summaryBlock({ bullets = [], info = [] } = {}) {
  const list = (bullets || []).filter(Boolean).slice(0, 3)
  while (list.length < 3) list.push('[직접 보완] 이곳을 한 줄로 소개해 주세요')
  return ['■ ✅ 3줄 요약', `・ ${list[0]}`, `・ ${list[1]}`, `・ ${list[2]}`, '', ...(info || [])]
}

/* ------------------------------------------------------------------ */
/* ③ 좋은 점 1·2·3 / 아쉬운 점 1                                          */
/* ------------------------------------------------------------------ */

/** 좋은 점 3개 + 아쉬운 점 1개. 아쉬운 점은 사실이 없으면 [직접 보완]으로 남긴다. */
export function prosConsBlock({ pros = [], cons = [] } = {}) {
  const good = (pros || []).filter(Boolean).slice(0, 3)
  while (good.length < 3) good.push('[직접 보완] 좋았던 점을 한 줄로')
  const bad = (cons || []).filter(Boolean).slice(0, 1)
  return [
    '■ ✅ 좋은 점과 아쉬운 점',
    '',
    '좋은 점',
    ...good.map((t, i) => `${i + 1}. ${t}`),
    '',
    '아쉬운 점',
    ...(bad.length ? [`1. ${bad[0]}`] : ['1. [직접 보완] 아쉬웠던 점 한 가지(대기·주차·좌석 등)']),
  ]
}

/* ------------------------------------------------------------------ */
/* ④ 먹는 순서 · 메뉴 전수 · 해시태그 3층                                  */
/* ------------------------------------------------------------------ */

// 첫 입 → 곁들임 → 조화 → 마무리. 소감 문장은 자르지 않고 그대로 살린다.
export const ORDER_LEADS = [
  '첫 입은 이랬어요.',
  '곁들여 먹어 보니 이랬어요.',
  '같이 먹으니 이렇게 좋았어요.',
  '마무리는 이렇게 했어요.',
]

/** 소감 문장 2개 이상일 때만 순서 서술을 만든다. (맛집·카페 전용) */
export function orderNarration(sentences = []) {
  const list = (sentences || []).filter(Boolean)
  if (list.length < 2) return []
  const picks = list.slice(0, ORDER_LEADS.length)
  const leads = picks.length === 2 ? [ORDER_LEADS[0], ORDER_LEADS[ORDER_LEADS.length - 1]] : ORDER_LEADS
  return picks.map((text, i) => ({ lead: leads[i], text }))
}

/** 메뉴 이름을 전부 텍스트로. place.menus(배열)를 먼저 쓰고, 없으면 안내문 문자열을 나눈다. */
export function menuItems({ place = null, menusText = '' } = {}) {
  const arr = Array.isArray(place?.menus) ? place.menus : []
  if (arr.length) {
    return arr
      .map((m) => [String(m?.name || '').trim(), String(m?.price || '').trim()].filter(Boolean).join(' '))
      .filter(Boolean)
  }
  return String(menusText || '')
    .split(/\s*[·|/]\s*|\n|,(?!\d{3}(?!\d))/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 본문에 넣는 메뉴 줄 — '・ 메뉴명 가격'. 이름은 그대로, 가격이 있으면 함께. */
export function menuLines(items = [], max = 12) {
  return (items || [])
    .filter(Boolean)
    .slice(0, max)
    .map((item) => `・ ${item}`)
}

const SITUATION_TAGS = [
  ['데이트', /남자친구|여자친구|오빠|남편|와이프|소개팅|기념일/],
  ['가족나들이', /가족|엄마|아빠|부모님|아이/],
  ['친구모임', /친구|동생|언니|모임|회식|단체/],
  ['주차편한', /주차/],
  ['가성비', /가성비|무한리필|저렴|가격/],
  ['실내', /실내|비|날씨|더위|추위/],
]

/** 해시태그 3층 — 지역+업종 / 지역+메뉴 / 상황. 확인된 것만. */
export function hashtagLayers({
  region = '',
  dong = '',
  keyword = '',
  nameShort = '',
  kindLabel = '맛집',
  menu = '',
  companion = '',
  parking = '',
  conveniences = [],
  indoor = false,
} = {}) {
  const out = []
  const add = (tag) => {
    const body = String(tag || '').replace(/[#\s]/g, '')
    if (body.length >= 2) out.push(`#${body}`)
  }
  const regionPrefix = region || ''
  // 1층 — 지역+업종 / 필수 키워드 / 업종 / 상호 / 동네
  if (keyword) add(keyword)
  if (regionPrefix) add(`${regionPrefix}${String(kindLabel).replace(/\s+/g, '')}`)
  add(String(kindLabel).replace(/\s+/g, ''))
  add(nameShort)
  if (regionPrefix && dong) add(`${regionPrefix}${dong}`)
  // 2층 — 지역+메뉴 (메뉴 이름에서 쓸 만한 낱말 하나)
  const GENERIC = /^(데이트|전용|코스|세트|인분|한우|국내산|기본|추천|대표|모둠|런치|디너)$/
  const menuWords = String(menu || '')
    .replace(/[0-9][0-9,]*\s*원?/g, ' ')
    .split(/[\s+·,/]+/)
    .map((w) => w.replace(/[^가-힣A-Za-z]/g, ''))
    .filter((w) => w.length >= 2 && !GENERIC.test(w))
  const menuWord = menuWords[0] || ''
  if (regionPrefix && menuWord) add(`${regionPrefix}${menuWord}`)
  // 3층 — 상황
  const pool = [companion, parking ? '주차' : '', ...(conveniences || []), indoor ? '실내' : ''].join(' ')
  const situation = SITUATION_TAGS.find(([, re]) => re.test(pool))
  if (situation) add(situation[0])
  if (regionPrefix) add(`${regionPrefix}${indoor ? '실내' : '맛집추천'}`)
  // 지역+상황 태그는 바로 위 지역+실내(또는 지역+맛집추천)와 겹치면 넣지 않는다.
  if (regionPrefix && situation && !(indoor && situation[0] === '실내')) {
    add(`${regionPrefix}${situation[0]}`)
  }
  // 상호에 이미 지역 이름이 들어 있으면 '포항레이저아레나포항점' 같은 어색한 태그를 만들지 않는다.
  if (regionPrefix && nameShort && !String(nameShort).includes(regionPrefix)) {
    add(`${regionPrefix}${String(nameShort).replace(/\s+/g, '')}`)
  }
  // 상호 그대로 + 동네+업종 — 같은 말을 겹쳐 늘리지 않고 태그 수를 채운다.
  if (nameShort) add(String(nameShort).replace(/\s+/g, ''))
  if (dong && kindLabel) add(`${dong}${String(kindLabel).replace(/\s+/g, '')}`)
  if (parking) add('주차편한')
  return Array.from(new Set(out))
}

export function hashtagText(tags, max = 12) {
  return Array.from(new Set((tags || []).filter(Boolean))).slice(0, max).join(' ')
}
