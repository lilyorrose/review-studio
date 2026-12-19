// 소제목 기본 모양 — 2026-12-10 확정
//
// 정한 근거(직접 열어 본 네이버 블로그 상위 글)
//  · '포항 영일대 맛집' 블로그 탭 상위 3편 + '성수동 맛집' 상위 1편 모두 번호 소제목(1. 2. 3.)을 쓰지 않았다.
//    - 두구에오(haebbidu): 소제목 없이 가로 구분선 + 짧은 한 줄, 중간에 '메뉴'·'대게' 같은 한 단어 라벨
//    - 마음만은 Highteen(choiji5768): 소제목 없이 짧은 줄 + 사진, 끝에 가게 정보만 인용구
//    - 윤돌이의 맛남(nophone): 인용구 한 줄 소제목 '가게 모습 / 메뉴판 및 주문 / 맛보기 / 마무리'
//    - 인생은 작은 행복들로 가득하다(dnsqjfdl): 소제목 없이 📍🕰️📞🚘 정보 줄 + 사진
//  · 가장 깔끔했던 것은 인용구 한 줄 소제목 → 번호 없이 '■ + 이모지 1개 + 짧은 한 줄'로 옮겼다.
//    (지선 님 perfume7942 표준 서식 '■ 🍜 짧은 구어체 한 줄'과 같은 모양)
//  · 번호 소제목(■ 1.)은 '커스텀 GPTs 원본' 스타일을 골랐을 때만 쓴다.
export const HEADING_STYLE_VERSION = '2026-12-10'

export const HEADING_MARK = '■'

// 화면·프롬프트에 보여 줄 이름과 예시
export const HEADING_STYLE = {
  id: 'emoji',
  label: '이모지 한 줄',
  sample: '■ 📍 위치',
  desc: '번호 없이 ■ + 이모지 1개 + 짧은 한 줄. 네이버 상위 맛집 블로그의 인용구 소제목과 가장 가깝다.',
}

// 업종별 소제목 이모지 (한 소제목에 1개만)
export const SLOT_EMOJI = {
  food: { place: '📍', menu: '🍽️', mood: '📸', recommend: '🙌', review: '💬', check: '✅' },
  cafe: { place: '📍', menu: '☕', mood: '📸', recommend: '🙌', review: '💬', check: '✅' },
  activity: { place: '📍', menu: '🎯', mood: '🏠', recommend: '🙌', review: '💬', check: '✅' },
  party: { place: '📍', menu: '🏠', mood: '📸', recommend: '🙌', review: '💬', check: '✅' },
  beauty: { place: '📍', menu: '💅', mood: '📸', recommend: '🙌', review: '💬', check: '✅' },
  product: { place: '📍', menu: '📦', mood: '📸', recommend: '🙌', review: '💬', check: '✅' },
  edu: { place: '📍', menu: '📚', mood: '🏫', recommend: '🙌', review: '💬', check: '✅' },
  shop: { place: '📍', menu: '🏪', mood: '📸', recommend: '🙌', review: '💬', check: '✅' },
}

// 소감이 없을 때 채우는 '안내 블록'의 소제목 자리 — 업종표에 함께 둔다.
export const GUIDE_SLOT_EMOJI = {
  check: '✅',
  howto: '🧭',
  recommend: '🙌',
  photo: '📷',
  prepare: '🎒',
  review: '💬',
}

export const defaultSlotEmoji = () => SLOT_EMOJI.shop

// 같은 이모지가 소제목마다 2~3번 연달아 나오지 않도록 자리마다 후보를 둔다.
export const SLOT_EMOJI_POOL = {
  food: { place: ['📍'], menu: ['🍽️', '🍜', '🥢', '🍲'], mood: ['📸', '✨', '🏠'], recommend: ['🙌', '👍'], review: ['💬', '✍️'], check: ['✅', '📝'] },
  cafe: { place: ['📍'], menu: ['☕', '🥐', '🍰'], mood: ['📸', '✨', '🪑'], recommend: ['🙌', '👍'], review: ['💬', '✍️'], check: ['✅', '📝'] },
  activity: { place: ['📍'], menu: ['🎯', '🔫', '🎮', '🏹'], mood: ['🏠', '📸', '🥇'], recommend: ['🙌', '👍', '😆'], review: ['💬', '✍️'], check: ['✅', '📝'] },
  party: { place: ['📍'], menu: ['🏠', '🎈', '🛋️'], mood: ['📸', '✨', '🕯️'], recommend: ['🙌', '👍'], review: ['💬', '✍️'], check: ['✅', '📝'] },
  beauty: { place: ['📍'], menu: ['💅', '💇', '✨'], mood: ['📸', '🪞', '🌿'], recommend: ['🙌', '👍'], review: ['💬', '✍️'], check: ['✅', '📝'] },
  product: { place: ['📍'], menu: ['📦', '🧴', '🎁'], mood: ['📸', '✨', '🛠️'], recommend: ['🙌', '👍'], review: ['💬', '✍️'], check: ['✅', '📝'] },
  edu: { place: ['📍'], menu: ['📚', '✏️'], mood: ['🏫', '🧑‍🏫', '📸'], recommend: ['🙌', '👍'], review: ['💬', '✍️'], check: ['✅', '📝'] },
  shop: { place: ['📍'], menu: ['🏪', '🛍️', '📦'], mood: ['📸', '✨'], recommend: ['🙌', '👍'], review: ['💬', '✍️'], check: ['✅', '📝'] },
}

// 소감 없이 채우는 안내 블록은 업종과 상관없이 같은 이모지를 쓴다. (한 글에 한 번씩만)
export const GUIDE_SLOT_POOL = {
  check: ['✅', '📝'],
  howto: ['🧭', '📋'],
  recommend: ['🙌', '👍'],
  photo: ['📷', '📸'],
  prepare: ['🎒', '🧺'],
  review: ['💬', '✍️'],
}

export function slotEmoji(industry, slot) {
  const set = SLOT_EMOJI[industry] || SLOT_EMOJI.shop
  return set[slot] || GUIDE_SLOT_EMOJI[slot] || set.check
}

/** 자리 후보 중 아직 안 쓴 이모지. used(Set)를 넘기면 표시해 둔다. */
export function pickSlotEmoji(industry, slot, used) {
  const set = (SLOT_EMOJI_POOL[industry] || SLOT_EMOJI_POOL.shop)[slot]
  const pool = set || GUIDE_SLOT_POOL[slot] || [slotEmoji(industry, slot)]
  const free = pool.find((e) => !used || !used.has(e))
  const picked = free || pool[pool.length - 1]
  if (used) used.add(picked)
  return picked
}

/** 소제목 한 줄. 기본은 번호 없이 '■ 📍 위치'. */
export function headingLine(text, { emoji = '', index = 0, numbered = false } = {}) {
  const body = String(text || '').replace(/\s+/g, ' ').trim()
  if (!body) return ''
  if (numbered) return `${HEADING_MARK} ${index || 1}. ${body}`
  return `${HEADING_MARK}${emoji ? ` ${emoji}` : ''} ${body}`
}

/** 업종·자리 이름으로 바로 만드는 짧은 형태 (industry, 'place', '위치') */
export function sectionHeading(industry, slot, text, opts = {}) {
  // 번호 소제목(GPTs 원본)이 아니면 같은 이모지 반복을 피한다.
  const emoji = opts.numbered ? '' : pickSlotEmoji(industry, slot, opts.used)
  return headingLine(text, { emoji, ...opts })
}

/* ------------------------------------------------------------------ */
/* 소제목 개수 칩 — 자동(지금처럼 글 길이에 맞춤) / 4개 / 5개 / 6개          */
/* ------------------------------------------------------------------ */
export const HEADING_COUNT_OPTIONS = [
  { id: 'auto', label: '자동', value: null },
  { id: '4', label: '4개', value: 4 },
  { id: '5', label: '5개', value: 5 },
  { id: '6', label: '6개', value: 6 },
]

export const headingCountOption = (id) =>
  HEADING_COUNT_OPTIONS.find((o) => o.id === String(id)) || HEADING_COUNT_OPTIONS[0]

/** 캠페인의 소제목 개수 선택값 — 자동이거나 잘못된 값이면 null */
export function headingCountValue(campaign) {
  const raw = campaign?.headingCount
  if (raw === null || raw === undefined || raw === 'auto') return null
  const n = Number(raw)
  return [4, 5, 6].includes(n) ? n : null
}

const HEAD_LINE_RE = /^\s*(?:#{2,3}\s+|■\s+)/

/**
 * 본문의 소제목(■ …)이 고른 개수보다 많으면, 넘치는 소제목은 표시만 벗겨
 * 앞 소제목 아래 본문으로 이어 붙인다. (내용·글자 수·확인 항목은 그대로)
 *  · 첫 소제목(위치)과 마지막 두 개(좋은 점·총평)는 남기고, 가운데에서 고른다.
 */
export function applyHeadingCount(body, n) {
  const limit = Number(n)
  const text = String(body || '')
  if (![4, 5, 6].includes(limit)) return text
  const lines = text.split('\n')
  const headIdx = []
  lines.forEach((l, i) => {
    if (HEAD_LINE_RE.test(l)) headIdx.push(i)
  })
  if (headIdx.length <= limit) return text
  const keep = new Set()
  keep.add(headIdx[0])
  // 마지막 두 소제목(좋은 점과 아쉬운 점 · 총평)은 남긴다.
  const tailN = Math.min(2, limit - 1)
  for (let k = headIdx.length - tailN; k < headIdx.length; k += 1) keep.add(headIdx[k])
  // 남은 자리는 앞쪽부터
  for (let k = 1; k < headIdx.length && keep.size < limit; k += 1) {
    if (keep.has(headIdx[k])) continue
    if (k >= headIdx.length - tailN) break
    keep.add(headIdx[k])
  }
  return lines
    .map((l, i) => {
      if (!HEAD_LINE_RE.test(l) || keep.has(i)) return l
      return l
        .replace(HEAD_LINE_RE, '')
        .replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '')
        .trim()
    })
    .join('\n')
}

/** 프롬프트에 넣을 기본 소제목 규칙 한 줄 */
export function headingRule({ numbered = false } = {}) {
  if (numbered) {
    return `- 소제목은 "■ 1. 위치", "■ 2. 메뉴와 가격"처럼 ■ + 번호 + 짧은 한 줄로 쓴다. (GPTs 원본 스타일)`
  }
  return `- 소제목은 "■ 📍 위치", "■ 🍽️ 메뉴와 가격", "■ 💬 총평"처럼 "■ + 이모지 1개 + 6~14자 짧은 한 줄"로 쓴다. 번호(1. 2.)·"## " 표시는 쓰지 않는다. 이모지는 소제목마다 1개만.`
}
