// 제목 25자 자동 추천 — AI 없이 규칙만으로 5가지 패턴을 만든다.
//
// 왜 필요한가
//  - perfume7942 최근 글 제목이 22~46자로 들쭉날쭉하고, 25자 기준을 넘는 글이 더 많았다.
//  - 사용자가 제목을 고민하지 않아도 되게, 25자 이내·특수문자/금지어 제거·키워드 앞쪽 배치를
//    규칙으로 보장하고 1순위(추천)를 자동으로 제목에 넣는다.
//
// 원칙
//  1) 모두 공백 포함 25자 이내, 장식용 특수문자 없음(& · - 는 허용).
//  2) 과장·금지어(최고·대박·강추…)는 지운다.
//  3) 메인 키워드를 제목 앞쪽에 둔다.
//  4) AI 결과와 합칠 때는 중복을 빼고 5안만 남긴다.

import { cleanStoreName } from './thumb.js'

export const TITLE_MAX = 25

// 추천 순서대로 붙는 이름 — Step2 제목 칩에 그대로 보인다.
export const TITLE_LABELS = ['추천', '검색형', '후킹형', '지역형', '짧은형']

const TITLE_SPECIAL_RE = /[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ\s&-]/gu
const BANNED_WORDS = ['최고', '대박', '강추', '완벽', '1위', '최저가', '보장', '무조건', '지금 구매', '꼭 주문']
const REGION_RE = /(포항|경주|대구|부산|울산|서울|경산|영천|구미|안동|김천|창원|전주|광주|대전|인천|수원)/
const DONG_RE = /([가-힣]{1,4}(?:동|읍|면))(?=[\s\d]|$)/
const KIND_WORD = {
  food: '맛집',
  cafe: '카페',
  beauty: '뷰티',
  party: '파티룸',
  activity: '놀거리',
  product: '제품',
  edu: '학원',
  shop: '매장',
}

/** 금지어·특수문자를 지우고 공백을 정리한다. */
export function cleanTitle(input) {
  let t = String(input || '')
  for (const word of BANNED_WORDS) t = t.split(word).join(' ')
  return t.replace(TITLE_SPECIAL_RE, ' ').replace(/\s+/g, ' ').trim()
}

/** 25자에 맞게 뒤쪽 꼬리부터 단어 단위로 덜어 낸다. */
export function cutTitle(input, max = TITLE_MAX) {
  let t = cleanTitle(input)
  if (t.length <= max) return t
  const words = t.split(' ').filter(Boolean)
  while (words.length > 1 && words.join(' ').length > max) words.pop()
  t = words.join(' ')
  if (t.length > max) t = t.slice(0, max).trim()
  return t
}

/** 25자·특수문자 규칙을 지키는 제목인지 */
export function titleFits(text) {
  const t = String(text || '').trim()
  if (!t || t.length > TITLE_MAX) return false
  return !new RegExp(TITLE_SPECIAL_RE.source, 'u').test(t)
}

const regionInfo = (c) => {
  const cond = c?.conditions || {}
  const biz = c?.business || {}
  const place = c?.placeInfo || {}
  const address = [biz.address, cond.place, place.address, place.roadAddress].filter(Boolean).join(' ')
  const keywords = (cond.keywords || []).filter(Boolean)
  const fromAddr = (address.match(REGION_RE) || [])[1] || ''
  const fromKw = (keywords.join(' ').match(REGION_RE) || [])[1] || ''
  const region = fromAddr || fromKw || ''
  const dong = (address.match(DONG_RE) || [])[1] || ''
  return { region, dong, address, keywords }
}

// 제목 뒷부분에 넣을 짧은 후킹 — 원고 제목의 뒷절, 제공 내역, 메모 첫 줄에서 고른다.
function hookWord(c) {
  const cond = c?.conditions || {}
  const biz = c?.business || {}
  const store = cleanStoreName(biz.name || c?.name || '', biz.address || cond.place || '')
  const title = String(c?.draft?.title || '')
  const parts = title
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean)
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const p = cleanTitle(parts[i])
    if (p.length >= 3 && p.length <= 9 && p !== store) return p
  }
  // 숫자가 들어간 후킹이면 더 눈에 띈다 (예: 100만원, 5번째)
  const source = [title, String(c?.memo || ''), String(cond.provide || '')].join(' ')
  const num = source.match(/(\d+\s*(?:만원|원|번째|인|시간|컷))/)
  if (num) return `${num[1].replace(/\s+/g, '')} 후기`
  const memoLine = String(c?.memo || '')
    .split('\n')
    .map((l) => cleanTitle(l.replace(/^[\s\-•·*]+/, '')))
    .find((l) => l.length >= 3 && l.length <= 9)
  if (memoLine) return memoLine
  return ''
}

/**
 * 규칙 기반 제목 5안.
 * @returns {{ id: string, label: string, text: string }[]}
 */
export function generateTitles(campaign, { variant = 0 } = {}) {
  const c = campaign || {}
  const { region, dong, keywords, address } = regionInfo(c)
  const biz = c.business || {}
  const place = c.placeInfo || {}
  const kind = KIND_WORD[c.industry] || KIND_WORD.food
  const store = cleanStoreName(biz.name || place.name || c.name || '', address)
  const primaryRaw = keywords[0] || [region, kind].filter(Boolean).join(' ')
  const keywordCore = (region && primaryRaw.includes(region) ? primaryRaw.split(region).join(' ').trim() : primaryRaw).trim()
  const suffixPool = ['솔직후기', '사진 후기', '다녀온 후기', '방문 후기']
  const suffix = suffixPool[Math.abs(variant) % suffixPool.length]
  const hook = hookWord(c)

  const build = (parts) => cutTitle(parts.filter(Boolean).join(' '))
  const raw = [
    [build([region, keywordCore || kind, store, suffix]), TITLE_LABELS[0]], // 추천 — 검색어 + 상호 + 솔직후기
    [build([region, keywordCore || kind, store]), TITLE_LABELS[1]], // 검색형 — 군더더기 없는 키워드형
    [build([region, store, hook || suffix]), TITLE_LABELS[2]], // 후킹형 — 숫자·후킹 꼬리
    [build([region, dong, kind, store]), TITLE_LABELS[3]], // 지역형 — 동네 이름까지
    [build([region, kind, store, '후기']), TITLE_LABELS[4]], // 짧은형 — 14~20자 안팎
  ]

  // 빈칸·중복·규칙 위반을 채워 넣어 항상 5개의 다른 제목을 만든다.
  const extras = [
    build([store, region, suffix]),
    build([keywordCore || kind, store, '후기']),
    build([region, store, '방문 후기']),
    build([region, keywordCore || kind, '후기']),
    build([store, kind, suffix]),
    build([region, kind, '솔직 후기']),
    build([store, suffix]),
    build([region, store]),
  ]
  const out = []
  const pushOne = (text, label) => {
    const t = cutTitle(text)
    if (!t || t.length < 2) return
    if (out.some((o) => o.text === t)) return
    out.push({ id: `t${out.length + 1}`, label: label || TITLE_LABELS[out.length] || '후보', text: t })
  }
  raw.forEach(([text, label]) => pushOne(text, label))
  extras.forEach((t) => {
    if (out.length < 5) pushOne(t)
  })
  // 그래도 5개가 안 되면 꼬리 낱말을 바꿔 채운다.
  const tails = ['후기', '사진 후기', '리뷰', '정리']
  for (const tail of tails) {
    if (out.length >= 5) break
    pushOne(build([region || keywordCore || kind, store, tail]))
  }
  return out.slice(0, 5)
}

/**
 * AI 후보·내장 생성기 후보와 규칙 5안을 합쳐 중복을 빼고 5안으로 만든다.
 * 유효한 첫 후보(예: AI 최종 제목)를 앞에 두고, 나머지를 규칙 제목으로 채운다.
 */
export function mergeTitleCandidates(campaign, extras = [], { variant = 0 } = {}) {
  const generated = generateTitles(campaign, { variant })
  const out = []
  const add = (text) => {
    const t = cutTitle(text)
    if (!t || t.length < 2) return
    if (out.some((x) => x === t)) return
    out.push(t)
  }
  // 밖에서 들어온 후보(원래 1순위였던 제목 포함) 중 규칙을 지키는 것부터
  for (const text of extras || []) {
    if (out.length >= 5) break
    const t = cleanTitle(text)
    if (!titleFits(t)) continue
    add(t)
  }
  for (const g of generated) {
    if (out.length >= 5) break
    add(g.text)
  }
  return out.slice(0, 5)
}

/** Step2 제목 칩에 붙일 이름 — 1번은 '추천', 나머지는 규칙 안 이름을 찾는다. */
export function titleChipLabels(campaign, candidates = []) {
  const generated = generateTitles(campaign)
  const byText = new Map(generated.map((g) => [g.text, g.label]))
  return (candidates || []).map((text, i) => {
    if (i === 0) return '추천'
    const t = cleanTitle(text)
    if (byText.has(t)) return byText.get(t)
    if (TITLE_LABELS[i]) return TITLE_LABELS[i]
    return '후보'
  })
}

export { KIND_WORD }
