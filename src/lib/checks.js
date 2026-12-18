import { metaTalkSentences } from './metaTalk.js'
import { regulatedIssues } from './compliance.js'
import { disclosureCheck } from './disclosure.js'

// AI 티가 나는 상투구와 대체 표현
export const AI_PHRASES = [
  { find: '완벽한', suggest: '만족스러운' },
  { find: '완벽했', suggest: '좋았' },
  { find: '다채로운', suggest: '여러 가지' },
  { find: '결론적으로', suggest: '정리하면' },
  { find: '방문해 보시는 건 어떨까요', suggest: '한 번 가 보세요' },
  { find: '어떨까요', suggest: '어때요' },
  { find: '잊지 못할', suggest: '기억에 남는' },
  { find: '현대인들에게', suggest: '요즘은' },
  { find: '바쁜 일상 속', suggest: '바쁜 하루 사이' },
  { find: '힐링', suggest: '쉬어 가는 시간' },
  { find: '즐거운 시간 보내시길 바랍니다', suggest: '즐겁게 다녀오세요' },
  { find: '매력을 느낄 수 있습니다', suggest: '매력이 있어요' },
  { find: '다양한 메뉴를 즐길 수 있습니다', suggest: '메뉴가 여러 가지예요' },
  { find: '눈길을 사로잡는', suggest: '눈에 띄는' },
  { find: '세심한 배려', suggest: '자세히 챙겨 주는' },
  { find: '새로운 경험을 선사합니다', suggest: '새로운 경험이었어요' },
  { find: '사랑받는', suggest: '많이 찾는' },
  { find: '최고의', suggest: '좋은' },
  { find: '그야말로', suggest: '정말' },
  { find: '라고 할 수 있습니다', suggest: '예요' },
  { find: '라고 생각합니다', suggest: '라고 느꼈어요' },
  { find: '소중한 시간', suggest: '좋은 시간' },
  { find: '특별한 경험', suggest: '색다른 경험' },
  { find: '또한,', suggest: '그리고' },
  { find: '더불어,', suggest: '같이' },
  { find: '아울러,', suggest: '그리고' },
]

// 단정 표현 (설정에서 '추측 표현으로 완화'를 켰을 때 함께 검사)
export const CERTAIN_PHRASES = [
  { find: '확실히', suggest: '아마' },
  { find: '틀림없이', suggest: '아마' },
  { find: '반드시', suggest: '꼭' },
  { find: '무조건', suggest: '아마' },
  { find: '정말 최고', suggest: '좋았어요' },
  { find: '최상', suggest: '좋은 편' },
]

// 검색형 제목 기본값 — 공백 포함 25자, 장식용 특수문자 없이
// (블로그 기본서 초급편 · 2026-12-07). 상호에 원래 들어간 & · - 는 허용한다.
export const TITLE_MAX = 25
const TITLE_SPECIAL_RE = /[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ\s&-]/gu

export function titleInfo(title) {
  const t = String(title || '').trim()
  const specials = Array.from(new Set(t.match(TITLE_SPECIAL_RE) || []))
  const length = t.length
  return {
    length,
    noSpace: t.replace(/\s/g, '').length,
    max: TITLE_MAX,
    over: Math.max(0, length - TITLE_MAX),
    specials,
    empty: !t,
    ok: Boolean(t) && length <= TITLE_MAX && specials.length === 0,
  }
}

// 문단 리듬 — 2026 상위 맛집 블로그(꼬마식빵·냠냠 모음집)는 1~2줄 짧은 문단이 기본이다.
//  · 짧은 문단(1줄)은 short 로 세기만 하고 문제로 보지 않는다.
//  · 6줄을 넘는 문단만 long 으로 경고한다(폰에서 한 화면을 넘긴다).
// 목록(・ 메뉴 줄, ✔ 정보 줄), 소제목, 사진 자리, 공정위 문구는 문단 줄 수에서 뺀다.
const PARAGRAPH_MAX = 6
const isSkippableLine = (line) =>
  /^\s*(#{2,3}\s|■\s|[-•*・✔◇◆▪▫]\s?|\[사진|\[지도|\[배너|\[동영상|\p{Extended_Pictographic})/u.test(line) ||
  /(제공받|경제적\s*이해관계).{0,30}작성/.test(line)

export function paragraphStats(body) {
  const blocks = String(body || '')
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').filter((line) => line.trim()))
    .map((lines) => lines.filter((line) => !isSkippableLine(line)))
    .filter((lines) => lines.length > 0)
  const counts = blocks.map((lines) => lines.length)
  return {
    count: counts.length,
    short: counts.filter((n) => n === 1).length,
    twoLine: counts.filter((n) => n === 2).length,
    long: counts.filter((n) => n > PARAGRAPH_MAX).length,
    maxLine: PARAGRAPH_MAX,
    min: counts.length ? Math.min(...counts) : 0,
    max: counts.length ? Math.max(...counts) : 0,
  }
}

// "사진-한 줄-사진" 반복 — 사진 사이 설명이 아주 짧은 한 줄뿐인 구간을 센다.
// (사진 1~3장 + 설명 2~3줄 반복은 2026 상위 글의 기본 리듬이라 문제로 보지 않는다.)
export function photoRhythm(body) {
  const lines = String(body || '').split('\n')
  const slots = []
  lines.forEach((line, i) => {
    if (/^\s*\[사진/.test(line)) slots.push(i)
  })
  let oneLine = 0
  for (let k = 0; k + 1 < slots.length; k += 1) {
    const between = lines
      .slice(slots[k] + 1, slots[k + 1])
      .filter((line) => line.trim())
      .filter((line) => !/^\s*(#{2,3}\s|■\s|\[지도|\[배너|\[동영상)/.test(line))
    const chars = between.join('').replace(/\s/g, '').length
    // 사진만 이어 붙인 묶음(0줄)은 정상이고, 설명이 딱 한 줄(40자 미만)인 구간만 센다.
    if (between.length === 1 && chars < 40) oneLine += 1
  }
  return {
    slots: slots.length,
    oneLine,
    isPattern: oneLine >= 3 && oneLine >= Math.ceil(slots.length / 2),
  }
}

/* ------------------------------------------------------------------
 * 2026 상위 맛집 블로그 장치 검수
 *  · 본문 첫 줄 롱테일 문장 · 도입 직후 3줄 요약+✔ 정보 · 좋은 점/아쉬운 점 · 해시태그 3층
 *  (근거: work/2026-naver-food-bloggers-benchmark.md)
 * ------------------------------------------------------------------ */

const META_LINE =
  /^\s*(\[(사진|지도|배너|동영상|영상|GIF)|■|#{2,3}\s)/i
const isMetaLine = (line) =>
  !line.trim() || META_LINE.test(line) || /(제공받|경제적\s*이해관계).{0,40}작성/.test(line)

/** 본문 첫 줄(인사 다음 줄)이 지역+키워드가 들어간 롱테일 문장인지. */
export function longTailFirstLine(body, { region = '', keyword = '' } = {}) {
  const lines = String(body || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !isMetaLine(l))
  // 인사말은 첫 줄에서 건너뛰고 두 번째 줄을 롱테일 문장으로 본다.
  const greeting = /^(안녕하세요|반갑습니다|이 글에서는|결론부터\s*말하면)/
  const line = (lines[0] && greeting.test(lines[0]) ? lines[1] : lines[0]) || ''
  const regionWords = region || (line.match(/(포항|경주|대구|부산|울산|서울|경산|영천|구미|안동|김천|창원|전주|광주|대전|인천|수원)/) || [''])[0]
  const hasRegion = Boolean(regionWords) && line.includes(regionWords)
  // '포항놀거리'가 본문에 '놀거리'로 풀려 써도 통과시킨다. (지역+업종/핵심 키워드가 들어 있으면 OK)
  const kw = String(keyword || '').trim()
  const core = kw && regionWords && kw.includes(regionWords) ? kw.split(regionWords).join(' ').trim() : kw
  const whole = Boolean(kw) && line.includes(kw)
  const coreOk =
    Boolean(core) &&
    core
      .split(/\s+/)
      .filter((t) => t.length >= 2)
      .every((t) => line.includes(t))
  const hasKeyword = kw ? whole || coreOk : true
  return {
    line,
    length: line.length,
    hasRegion,
    hasKeyword,
    ok: Boolean(line) && line.length >= 25 && hasRegion && hasKeyword,
  }
}

/** 도입 직후에 3줄 요약(・ 3줄)과 ✔ 매장 정보(3줄 이상)가 있는지. */
export function introSummary(body) {
  const lines = String(body || '').split('\n')
  const idx = lines.findIndex((l) => /3\s*줄\s*요약/.test(l))
  const scope = idx >= 0 ? lines.slice(idx, idx + 16) : lines.slice(0, 30)
  const bullets = scope.filter((l) => /^\s*[・·•]\s+/.test(l)).length
  const checks = scope.filter((l) => /^\s*✔/.test(l)).length
  return { found: idx >= 0, bullets, checks, ok: bullets >= 3 && checks >= 3 }
}

/** 마무리에 '좋은 점' 3개 + '아쉬운 점' 1개가 나란히 있는지. */
export function prosConsCheck(body) {
  const lines = String(body || '').split('\n')
  const countNumbered = (labelRe) => {
    const start = lines.findIndex((l) => labelRe.test(l.trim()))
    if (start < 0) return 0
    let n = 0
    for (let i = start + 1; i < Math.min(lines.length, start + 9); i += 1) {
      const l = lines[i].trim()
      if (!l) continue
      if (/^(좋은\s*점|아쉬운\s*점|아쉬웠던\s*점|■)/.test(l)) break
      if (/^\d+\.\s+/.test(l)) n += 1
      else break
    }
    return n
  }
  const pros = countNumbered(/^좋은\s*점$/)
  const cons = countNumbered(/^(아쉬운\s*점|아쉬웠던\s*점)$/)
  return { pros, cons, ok: pros >= 3 && cons >= 1 }
}

/** 해시태그가 지역+업종 / 지역+메뉴 / 상황 3층으로 붙어 있는지. */
export const TAG_LAYERS = {
  region: /(포항|경주|대구|부산|울산|서울|경산|영천|구미|안동|김천|창원|전주|광주|대전|인천|수원)/,
  industry: /(맛집|맛집추천|카페|이자카야|술집|놀거리|파티룸|숙소|펜션|네일|뷰티|학원|체험|베이커리|디저트)/,
  situation: /(데이트|모임|회식|가족|친구|혼밥|혼술|주차|가성비|단체|아이|부모|기념일|소개팅|실내|나들이|카페투어)/,
}

export function hashtagLayersCheck(tags = []) {
  const joined = (tags || []).join(' ')
  const region = TAG_LAYERS.region.test(joined)
  const industry = TAG_LAYERS.industry.test(joined)
  const situation = TAG_LAYERS.situation.test(joined)
  return { region, industry, situation, ok: region && industry && situation }
}

export const CHECKLIST = [  { id: 'title_kw', label: '제목에 필수 키워드 포함' },
  { id: 'title_len', label: '제목 25자 이내 · 특수문자 없음' },
  { id: 'longtail', label: '본문 첫 줄에 지역+메뉴·업종 롱테일 문장' },
  { id: 'summary3', label: '도입 직후 3줄 요약 + ✔ 매장 정보(주소·영업시간·라스트오더·주차)' },
  { id: 'subheads', label: '인용구 소주제 4개 이상' },
  { id: 'body_kw', label: '제목·본문에 필수 키워드 모두 포함' },
  { id: 'pros_cons', label: '마무리에 좋은 점 3 · 아쉬운 점 1' },
  { id: 'menu_price', label: '메뉴 이름·가격을 본문에 함께 표기' },
  { id: 'fair_trade', label: '공정위 제공 문구 삽입' },
  { id: 'disclosure_banner', label: '공정위 문구·배너가 본문 맨 위에 있음' },
  { id: 'thumbnail', label: '대표 썸네일(_썸네일.jpg) 저장 · 대표사진으로 지정' },
  { id: 'summary_card', label: '정리 카드(3줄 요약·매장 정보)를 넣음' },
  { id: 'confirmed_date', label: '본문 끝에 정보 확인일·방문일·출처 한 줄' },
  { id: 'chars', label: '최소 글자 수 충족' },
  { id: 'photos', label: '사진 자리 장수 조건 충족([사진] 자리 개수 기준)' },
  { id: 'photo_outside', label: '외관·간판 사진' },
  { id: 'photo_inside', label: '내부·시설 사진' },
  { id: 'photo_menu', label: '메뉴판·가격 사진' },
  { id: 'photo_closeup', label: '음식·제품 근접 사진' },  { id: 'video', label: '동영상 또는 GIF 첨부' },
  { id: 'map', label: '네이버 지도 첨부 · 위치 추가는 모바일 앱에서만' },
  { id: 'banner', label: '배너 삽입 — 코드복사 주소를 링크로 (사진·글자 링크 X)' },
  { id: 'mosaic', label: '손님 얼굴이 나온 사진은 모자이크' },
  { id: 'hashtags', label: '필수 해시태그 삽입' },
  { id: 'tag_layers', label: '해시태그 3층 — 지역+업종 / 지역+메뉴 / 상황' },
  { id: 'owner_req', label: '사장님 요청 사항 본문에 반영' },
  { id: 'tip_amount', label: '주차비 등 방문 팁은 실제 금액으로' },
  { id: 'confirm_left', label: '[확인 필요]·(확인) 표시 모두 정리' },
  { id: 'meta_talk', label: '작성 과정 문장(AI 티) 없음' },
  { id: 'regulated', label: '규제 업종 금지 표현 없음 (탈모·피부·의료·건기식)' },
  { id: 'public', label: '전체 공개 · 6개월 유지' },
]

// 가게·학원 홍보 모드 체크리스트 — 공정위·배너·체험단 미션 항목이 들어가지 않는다.
export const PROMO_CHECKLIST = [
  { id: 'title_kw', label: '제목에 지역·업종 키워드 포함' },
  { id: 'title_len', label: '제목 25자 이내 · 특수문자 없음' },
  { id: 'subheads', label: '인용구 소주제 4개 이상' },
  { id: 'body_kw', label: '본문에 지역·업종 키워드 포함' },
  { id: 'chars', label: '글자 수 충족' },
  { id: 'photos', label: '사진 자리 장수 충족([사진] 자리 개수 기준)' },
  { id: 'photo_outside', label: '외관·간판 사진' },
  { id: 'photo_inside', label: '내부·수업·작업 사진' },
  { id: 'photo_menu', label: '메뉴판·시간표·안내 사진' },
  { id: 'photo_closeup', label: '대표 메뉴·교재 근접 사진' },
  { id: 'map', label: '네이버 지도 첨부 · 오시는 길' },
  { id: 'mosaic', label: '학생·손님 얼굴 모자이크' },
  { id: 'hashtags', label: '해시태그 삽입' },
  { id: 'meta_talk', label: '작성 과정 문장(AI 티) 없음' },
  { id: 'regulated', label: '규제 업종 금지 표현 없음' },
  { id: 'public', label: '전체 공개' },
]

// 업종별 사진 점검 — 놀거리·체험에 '메뉴판·음식 근접'을 요구하지 않는다.
export const PHOTO_LABELS = {
  activity: { photo_menu: '이용 안내·장비 사진', photo_closeup: '게임·체험 장면 사진' },
  party: { photo_menu: '공간·이용 안내 사진', photo_closeup: '음식·데코 세팅 사진' },
  beauty: { photo_menu: '시술 메뉴·가격 사진', photo_closeup: '시술 전후·디테일 사진' },
  edu: { photo_menu: '시간표·교재 사진', photo_closeup: '수업·교실 장면 사진' },
  product: { photo_menu: '구성·가격 안내 사진', photo_closeup: '제품 근접 사진' },
  shop: { photo_menu: '가격·안내 표지 사진', photo_closeup: '대표 상품·작업 사진' },
  food: { photo_menu: '메뉴판·가격 사진', photo_closeup: '음식·제품 근접 사진' },
  cafe: { photo_menu: '메뉴판·가격 사진', photo_closeup: '음료·디저트 근접 사진' },
}

export const photoLabels = (industry) => PHOTO_LABELS[industry] || PHOTO_LABELS.food

const PHOTO_MATCH = {
  activity: { menu: /안내|장비|가격|요금|시간표|시설|층|안내문/, closeup: /게임|경기|체험|장비|조준|팀전|장면|경기장/ },
  party: { menu: /공간|시설|요금|안내|가격|메뉴/, closeup: /음식|케이크|데코|세팅|뷰|디저트/ },
  beauty: { menu: /메뉴|가격|시술|안내|표지/, closeup: /시술|전후|디테일|근접|완성/ },
  edu: { menu: /시간표|수강료|교재|안내|표지/, closeup: /교재|학습지|수업|칠판|교실/ },
  product: { menu: /가격|구성|설명서|박스|안내/, closeup: /근접|제품|질감|디테일/ },
  shop: { menu: /가격|안내|표지|영업시간/, closeup: /대표|상품|작업|근접/ },
  food: { menu: /메뉴판|메뉴|가격|요금|시간표|수강료|안내 ?표지/, closeup: /근접|클로즈업|음식|음료|디저트|케이크|제품|교재|학습지|작업|시술/ },
  cafe: { menu: /메뉴판|메뉴|가격|요금|안내 ?표지/, closeup: /근접|음료|디저트|케이크|커피|제품/ },
}

export const photoMatch = (industry) => PHOTO_MATCH[industry] || PHOTO_MATCH.food

// 필수 키워드가 글 어디엔가(제목·본문·해시태그) 들어 있는지 — '포항놀거리'를 '놀거리'로 써도 인정한다.
export function keywordInText(text, keyword, region = '') {
  const t = String(text || '')
  const kw = String(keyword || '').trim()
  if (!kw) return true
  if (t.includes(kw)) return true
  const core = region && kw.includes(region) ? kw.split(region).join(' ').trim() : ''
  if (!core) return false
  return core
    .split(/\s+/)
    .filter((x) => x.length >= 2)
    .every((x) => t.includes(x))
}

export const stripMarkers = (body) =>  String(body || '')
    .split('\n')
    .map((l) => l.replace(/^\s*#{2,3}\s*/, ''))
    .join('\n')

export const cleanForCount = (body) =>
  String(body || '')
    .split('\n')
    .filter((line) => !/^\s*\[(사진|지도)/.test(line))
    .map((line) => line.replace(/^\s*#{2,3}\s*/, ''))
    .join('\n')

export const countChars = (body) => {
  const text = cleanForCount(body)
  const noSpace = text.replace(/\s/g, '').length
  const withSpace = text.replace(/\n/g, '').length
  return { noSpace, withSpace }
}

// 글자 수 3단 눈금 — 체험단 최소 / 안정권 / 지선 님 기준 (참고용 눈금)
// 통과 기준은 이 눈금이 아니라 캠페인별 체험단 최소 글자 수(conditions.minChars)다.
// 1,500자(LENGTH_PRESETS 'normal')는 글을 뽑을 때의 기본 작성 목표이지 통과 기준이 아니다.
export const CHAR_TIERS = [
  { chars: 1000, label: '체험단 최소 · 통과 기준' },
  { chars: 1300, label: '안정권' },
  { chars: 1800, label: '지선 님 기준(권장)' },
]

export const charTier = (noSpace) => {
  if (noSpace >= 1800) return { level: 'great', label: '1,800자 우수' }
  if (noSpace >= 1300) return { level: 'good', label: '1,300자 안정권' }
  if (noSpace >= 1000) return { level: 'min', label: '1,000자 최소 통과' }
  return { level: 'under', label: '1,000자 미만' }
}

// 키워드 과반복 — 5회를 넘으면 과최적화 위험
const KEYWORD_REPEAT_LIMIT = 5
const KEYWORD_MIN_HITS = 2

// 제목 + 본문에서 2회 미만이면 한 번 더 넣기를 권한다.
export const keywordWeak = (keywordHits) =>
  (keywordHits || []).filter((k) => k.count > 0 && k.count < KEYWORD_MIN_HITS)

export const keywordOveruse = (keywordHits) => {
  const over = (keywordHits || [])
    .filter((k) => k.count > KEYWORD_REPEAT_LIMIT)
    .sort((a, b) => b.count - a.count)
  if (!over.length) return null
  return { limit: KEYWORD_REPEAT_LIMIT, top: over[0], all: over }
}

export const countOccurrences = (text, needle) => {
  const t = String(text || '').toLowerCase()
  const n = String(needle || '').trim().toLowerCase()
  if (!n) return 0
  let count = 0
  let idx = 0
  while ((idx = t.indexOf(n, idx)) !== -1) {
    count += 1
    idx += n.length
  }
  return count
}

export const photoSlots = (body) => {
  const out = []
  const re = /^\s*\[사진[^\]]*\]\s*(.*)$/gm
  let m
  while ((m = re.exec(String(body || '')))) out.push({ desc: (m[1] || '').trim() })
  return out
}

export const hashtagList = (text) =>
  (String(text || '').match(/#[^\s#,.、()<>"'“”]+/g) || []).map((t) =>
    t.replace(/[)\]}]+$/, '')
  )

export const countHashtags = (body, hashtags) =>
  Array.from(new Set([...hashtagList(body), ...hashtagList(hashtags)]))

export const countHeadings = (body) =>
  String(body || '')
    .split('\n')
    .filter((l) => /^\s*(#{2,3}\s+|■\s+)/.test(l)).length

export const countParagraphs = (body) =>
  String(body || '')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean).length

const findHits = (text, list, limitPerPhrase = 9) =>
  list
    .map((p) => ({
      ...p,
      count: Math.min(countOccurrences(text, p.find), limitPerPhrase),
      total: countOccurrences(text, p.find),
    }))
    .filter((p) => p.count > 0)

// 체험단 방문 가능 시간 ↔ 고객용 영업시간 혼동 검사
const VISIT_WORDS = /(체험\s*가능|체험단|방문\s*가능|체험\s*시간|이용\s*가능)/
const EXCLUDE_WORDS = /(제외|불가\s*요일|휴무일\s*제외)/

export const timeRanges = (text) => {
  const out = []
  const re = /(\d{1,2})\s*:\s*(\d{2})\s*(?:~|-|–|—|부터)\s*(\d{1,2})\s*:\s*(\d{2})/g
  let m
  while ((m = re.exec(String(text || ''))) !== null) {
    const p = (n) => String(Number(n)).padStart(2, '0')
    out.push(`${p(m[1])}:${m[2]}-${p(m[3])}:${m[4]}`)
  }
  return out
}

export function findTimeIssues({ body, business, conditions }) {
  const issues = []
  const hours = String(business?.hours || '').trim()
  const visit = String(conditions?.visitTime || '').trim()
  const lines = String(body || '').split('\n')
  const push = (issue) => {
    const key = `${issue.type}|${issue.line || issue.reason}`
    if (!issues.some((i) => `${i.type}|${i.line || i.reason}` === key)) issues.push(issue)
  }

  // 1) 본문 ⏰ 영업시간 줄에 '체험 가능·토요일 제외' 같은 체험단 문구
  lines.forEach((raw) => {
    const line = raw.trim()
    if (!line) return
    const isHoursLine = /⏰/.test(line) || /^\s*영업\s*시간\s*[:：]/.test(line)
    if (!isHoursLine) return
    if (VISIT_WORDS.test(line)) {
      push({ type: 'visit-word', line, reason: '영업시간 줄에 체험단 방문 조건이 들어갔어요' })
      return
    }
    if (EXCLUDE_WORDS.test(line) && !/(정기\s*휴무|휴무일)/.test(line)) {
      push({ type: 'exclude-word', line, reason: '영업시간 줄에 요일 제외 조건이 들어갔어요' })
      return
    }
    // 실제 영업시간이 없을 때, 체험단 방문 시간대를 그대로 옮긴 경우
    if (visit && !hours) {
      const bodyRanges = timeRanges(line)
      const visitRanges = timeRanges(visit)
      if (bodyRanges.length && visitRanges.some((r) => bodyRanges.includes(r))) {
        push({ type: 'copied-visit-time', line, reason: '체험단 방문 시간대가 영업시간으로 옮겨졌어요' })
      }
    }
  })

  // 2) 저장된 값 자체가 잘못된 경우
  if (hours && visit && hours.replace(/\s/g, '') === visit.replace(/\s/g, '')) {
    push({ type: 'same-value', reason: '체험단 방문 가능 시간과 영업시간이 똑같이 들어가 있어요' })
  }
  if (hours && VISIT_WORDS.test(hours)) {
    push({ type: 'hours-visit-word', reason: '영업시간 칸에 체험단 조건이 들어가 있어요' })
  }
  if (hours && EXCLUDE_WORDS.test(hours) && !/(정기\s*휴무|휴무일)/.test(hours)) {
    push({ type: 'hours-exclude', reason: '영업시간 칸에 요일 제외 조건이 들어가 있어요' })
  }

  return issues
}

// 디너의여왕 배너 — 사진 업로드나 글자 링크로 넣으면 '배너 미등록'으로 등록이 막힌다.
// 폰 네이버 블로그 앱에서 '코드복사' 주소를 '링크' 기능으로 붙여넣어야 자동 검수를 통과한다.
export function findBannerIssues({ body, conditions }) {
  const need = conditions?.needBanner === true || conditions?.platform === '디너의여왕'
  if (!need) return []
  if (!String(body || '').trim()) return [] // 원고가 비어 있을 땐 안내 카드만 보여 준다
  const issues = []
  const lines = String(body || '').split('\n')
  const push = (issue) => {
    if (!issues.some((i) => i.type === issue.type && i.line === issue.line)) issues.push(issue)
  }

  let hasSlot = false
  lines.forEach((raw) => {
    const line = raw.trim()
    if (!line) return
    if (/^\s*\[배너/.test(line)) hasSlot = true
    if (/<a\s[^>]*href=/i.test(line)) {
      push({ type: 'html-link', line, reason: '배너를 HTML 링크로 넣었어요. 코드복사 주소를 링크 기능으로 붙여넣어야 해요' })
    } else if (/https?:\/\//i.test(line) && !/^\s*\[배너[^\]]*코드복사\s*\]?\s*$/.test(line)) {
      push({ type: 'plain-link', line, reason: '글자로 된 주소(링크)가 들어 있어요. 자동 검수에서 배너 미등록으로 막힐 수 있어요' })
    }
    if (/^\s*\[사진[^\]]*\]/.test(line) && /배너/.test(line)) {
      push({ type: 'photo-banner', line, reason: '배너를 사진으로 넣으라는 자리예요. 배너는 사진 업로드가 아니라 링크로 넣어야 해요' })
    }
  })

  if (!hasSlot) {
    push({ type: 'missing-slot', reason: '초안에 [배너] 자리가 없어요. 본문 아래에 배너 자리를 두고 앱에서 코드복사 링크로 넣어 주세요' })
  }

  return issues
}

/* ------------------------------------------------------------------
 * 체험단 노하우 검수 — 키워드 분산 · 사장님 요청 · 허위 경험 · 바뀔 수 있는 정보
 * ------------------------------------------------------------------ */

const isBodyTextLine = (line) =>
  line.trim() && !/^\s*(\[(사진|지도|배너|동영상|영상|GIF)|#[^#\s])/i.test(line)

// 필수 키워드가 본문 앞·중간·뒤 중 어디에 나오는지 — 한 구간에만 몰려 있으면 분산을 권한다.
export function keywordSpread(body, keywords) {
  const lines = String(body || '').split('\n')
  const n = lines.length
  if (!n || !(keywords || []).length) return []
  const thirds = [lines.slice(0, Math.ceil(n / 3)), lines.slice(Math.ceil(n / 3), Math.ceil((2 * n) / 3)), lines.slice(Math.ceil((2 * n) / 3))]
  const headings = lines.filter((l) => /^\s*(#{2,3}\s+|■\s+)/.test(l)).join('\n')
  return keywords.map((kw) => {
    const parts = thirds.map((t) => countOccurrences(t.join('\n'), kw) > 0)
    const total = countOccurrences(body, kw)
    return {
      kw,
      total,
      intro: parts[0],
      middle: parts[1],
      end: parts[2],
      inHeading: countOccurrences(headings, kw) > 0,
      clustered: total >= 2 && parts.filter(Boolean).length < 2,
    }
  })
}

const REQUEST_STOP = /^(강조|언급|부탁|요청|사항|내용|포인트|해주세요|해\s*주세요|주세요|꼭|필수|본문|블로그|포스팅|리뷰|작성|해주시면|부분|관련)$/
const stripJosa = (w) => w.replace(/(으로|에서|에게|까지|부터|이라는|라는|이랑|하고|이고|이며|입니다|해요|이에요|예요|은|는|이|가|을|를|와|과|도|의|에|로|만)$/, '')

// 사장님 요청 사항이 본문에 녹아 있는지 — 요청 문장의 핵심 단어가 절반 이상 나오면 반영으로 본다.
export function ownerRequestHits(body, ownerRequests) {
  const text = String(body || '')
  return String(ownerRequests || '')
    .split(/\s*(?:\/|\n|·|;)\s*/)
    .map((r) => r.trim())
    .filter(Boolean)
    .map((req) => {
      const words = Array.from(
        new Set(
          req
            .replace(/[^\p{L}\p{N}\s]/gu, ' ')
            .split(/\s+/)
            .map(stripJosa)
            .filter((w) => w.length >= 2 && !REQUEST_STOP.test(w))
        )
      )
      const found = words.filter((w) => text.includes(w))
      const missing = words.filter((w) => !text.includes(w))
      const ok = words.length === 0 ? true : found.length >= Math.ceil(words.length / 2)
      return { text: req, ok, found, missing }
    })
}

// 메모에 없는데 직접 겪은 것처럼 쓴 문장 (맛·향·식감·직원 응대·대기·만족도)
const EXPERIENCE_TERMS = [
  '맛있', '맛이', '달콤', '달달', '고소', '쫄깃', '바삭', '촉촉', '부드럽', '부드러', '담백', '짭짤', '매콤', '얼큰',
  '감칠맛', '식감', '향이', '향긋', '진하', '시원', '친절', '응대', '설명해 주', '설명해주', '챙겨 주', '챙겨주',
  '웨이팅', '기다렸', '대기', '만족스러', '만족했', '재방문', '또 오고', '또 가고', '단골',
]

export function experienceFlags(body, memo) {
  const memoText = String(memo || '')
  const out = []
  String(body || '')
    .split('\n')
    .filter(isBodyTextLine)
    .forEach((raw) => {
      const line = raw.trim()
      if (/\(확인\)|\[확인 필요\]/.test(line)) return // 이미 표시된 문장은 사용자가 확인할 것
      if (/(후기에서는|소개돼|소개되어|알려져|라고 해요|다고 해요|안내돼|안내되어)/.test(line)) return // 출처를 밝힌 문장
      const terms = EXPERIENCE_TERMS.filter((t) => line.includes(t) && !memoText.includes(t))
      if (terms.length) out.push({ line: line.slice(0, 90), terms })
    })
  return out.slice(0, 8)
}

// 시간이 지나면 바뀔 수 있는 정보 — 영업시간·휴무·가격. 발행 직전 한 번 더 확인하도록 모아 보여 준다.
const VOLATILE_RE = /(영업\s*시간|운영\s*시간|브레이크\s*타임|라스트\s*오더|휴무|쉬는\s*날|⏰|📅|가격|요금|[0-9][0-9,]*\s*원)/
export function volatileInfo(body) {
  return String(body || '')
    .split('\n')
    .filter(isBodyTextLine)
    .map((l) => l.trim())
    .filter((l) => VOLATILE_RE.test(l))
    .map((l) => ({
      line: l.slice(0, 90),
      kind: /(가격|요금|[0-9]\s*원)/.test(l) ? '가격' : /(휴무|쉬는|📅)/.test(l) ? '휴무' : '영업시간',
    }))
    .slice(0, 10)
}

// 주차비 같은 방문 팁이 '유료예요'처럼 금액 없이 쓰였는지 — 금액(원)·무료가 같이 있으면 통과
export function tipAmountCheck(body) {
  const lines = String(body || '')
    .split('\n')
    .filter((l) => /(주차\s*(비|요금|료)|유료\s*주차|주차.*유료|입장료|이용료|콜키지)/.test(l))
  if (!lines.length) return null
  return lines.every((l) => /([0-9][0-9,]*\s*원|무료|\[확인 필요\])/.test(l))
}

export function analyze({ draft, conditions, checklist, settings, tone, business, mode, memo, industry, thumb, photos: photoList, media: mediaList, summaryCard }) {
  const promo = mode === 'promo'
  const ind = industry || 'food'
  const photoLabelSet = photoLabels(ind)
  const photoRe = photoMatch(ind)
  const body = draft?.body || ''
  const title = draft?.title || ''
  const hashtags = draft?.hashtags || ''
  const chars = countChars(body)
  const photos = photoSlots(body)
  const tags = countHashtags(body, hashtags)
  // 필수 해시태그 칸이 비어 있으면(리뷰노트처럼 키워드만 준 경우) 키워드를 필수 태그로 본다.
  const requiredTags = (conditions?.hashtags || []).length
    ? (conditions?.hashtags || []).map((h) => (String(h).startsWith('#') ? String(h) : `#${h}`))
    : (conditions?.keywords || []).map((k) => `#${String(k).replace(/\s+/g, '')}`)
  const hasMap = /^\s*\[지도/m.test(body) || /(네이버\s*지도)/.test(body)
  const hasFairTrade = /(제공받아\s*작성|제공\s*받아\s*작성|경제적\s*이해관계|공정위)/.test(body)
  const hasVideo = /^\s*\[(동영상|영상|GIF|움짤)/im.test(body)
  const confirmLeft = (body.match(/\[확인 필요\]|\(확인\)/g) || []).length
  const ownerHits = promo ? [] : ownerRequestHits(body, conditions?.ownerRequests)
  const titleCheck = titleInfo(title)
  const paragraphs = paragraphStats(body)
  const rhythm = photoRhythm(body)
  const regionText =
    String(business?.address || conditions?.place || '').match(
      /(포항|경주|대구|부산|울산|서울|경산|영천|구미|안동|김천|창원|전주|광주|대전|인천|수원)/
    )?.[0] || ''
  const longTail = body.trim()
    ? longTailFirstLine(body, { region: regionText, keyword: (conditions?.keywords || [])[0] || '' })
    : null
  const summary = body.trim() ? introSummary(body) : null
  const prosCons = body.trim() ? prosConsCheck(body) : null
  const tagLayers = tags.length ? hashtagLayersCheck(tags) : null
  // 작성 과정 문장(메타 발화) — 제목·본문·해시태그에서 문장 그대로 인용해 보여 준다.
  const metaTalk = body.trim() || title ? metaTalkSentences({ title, body, hashtags }) : []
  // 규제 업종(두피·탈모·피부·의료·건기식·뷰티) 금지 표현과 메모에 없는 1인칭 체험담.
  const regulated = regulatedIssues({
    industry: ind,
    business,
    conditions: conditions || {},
    memo,
    title,
    body,
    hashtags,
  })
  const disclosure = disclosureCheck({ body, conditions: conditions || {}, business: business || {} })
  // 공정위 문구·배너가 본문 맨 위에 있는지 (백밀처럼 문장만 있고 배너가 빠진 경우도 잡는다)
  const topText = body
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6)
    .join('\n')
  const disclosureTop = body.trim()
    ? /(제공받아\s*작성|제공\s*받아\s*작성|경제적\s*이해관계|공정위|\[배너)/.test(topText)
    : null
  // 본문 끝 확인일·방문일·출처 한 줄
  const tailText = body
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-12)
    .join('\n')
  const confirmedDate = body.trim()
    ? /(정보\s*확인일|확인\s*기준|방문일|출처)/.test(tailText)
    : null
  // 정리 카드 — 저장했거나 본문에 [정리 카드] 자리가 있는지
  const hasCardSlot = /^\s*\[정리\s*카드/m.test(body)
  const summaryCardDone =
    summaryCard !== undefined ? Boolean(summaryCard?.saved) || hasCardSlot : hasCardSlot ? true : null
  // 대표 썸네일 저장 여부 (저장하면 thumb.saved = true)
  const thumbDone = thumb !== undefined ? Boolean(thumb?.saved) : null
  void photoList
  void mediaList

  const keywordHits = (conditions?.keywords || []).map((kw) => ({
    kw,
    titleCount: countOccurrences(title, kw),
    bodyCount: countOccurrences(body, kw),
    count: countOccurrences(title, kw) + countOccurrences(body, kw),
  }))

  const fullText = [title, body, hashtags].filter(Boolean).join('\n')
  const aiHits = findHits(fullText, [
    ...AI_PHRASES,
    ...((settings?.customPhrases || []).filter((p) => p.find && p.suggest)),
  ])
  const forbiddenHits = findHits(
    fullText,
    (settings?.forbidden || []).filter(Boolean).map((f) => ({ find: f, suggest: '' }))
  )
  const certaintyHits = tone?.soften ? findHits(fullText, CERTAIN_PHRASES) : []
  // 홍보 모드는 체험단 방문 조건·디너의여왕 배너가 없으므로 두 검사를 건너뜨다.
  const timeIssues = promo ? [] : findTimeIssues({ body: fullText, business, conditions })
  const bannerIssues = promo ? [] : findBannerIssues({ body, conditions })

  const auto = {
    title_kw: (conditions?.keywords || []).some((kw) => countOccurrences(title, kw) > 0),
    title_len: title ? titleCheck.ok : null,
    longtail: longTail ? longTail.ok : null,
    summary3: summary ? summary.ok : null,
    subheads: countHeadings(body) >= 4,
    pros_cons: prosCons ? prosCons.ok : null,
    menu_price: String(business?.menus || '').trim() ? /[0-9][0-9,]*\s*원/.test(body) : null,
    tag_layers: tagLayers ? tagLayers.ok : null,
    body_kw:
      (conditions?.keywords || []).length > 0 &&
      // 검수 레일에 보이는 키워드 횟수(제목+본문, 정확 일치)와 같은 기준으로 판정한다.
      // 해시태그는 횟수에 안 세므로 통과 판정에도 안 쓴다. 예전에는 지역명을 뺀 핵심어만
      // 있어도 통과돼서 '영일대놀거리 0회'인데도 통과로 나올 수 있었다.
      (conditions?.keywords || []).every((kw) =>
        countOccurrences([title, body].join('\n'), kw) > 0
      ),
    fair_trade: hasFairTrade,
    disclosure_banner: disclosureTop,
    thumbnail: thumbDone,
    summary_card: summaryCardDone,
    confirmed_date: confirmedDate,
    chars: conditions?.minChars ? chars.noSpace >= conditions.minChars : null,
    photos: conditions?.photoMin ? photos.length >= conditions.photoMin : null,
    photo_outside: photos.some((p) => /외관|간판|입구|건물/.test(p.desc)),
    photo_inside: photos.some((p) => /내부|룸|시설|인테리어|테이블|홀|교실|매장|수업/.test(p.desc)),
    photo_menu: photos.some((p) => photoRe.menu.test(p.desc)),
    photo_closeup: photos.some((p) => photoRe.closeup.test(p.desc)),
    map: hasMap,
    video: conditions?.needVideo === false ? null : hasVideo,
    owner_req: ownerHits.length ? ownerHits.every((h) => h.ok) : null,
    tip_amount: tipAmountCheck(body),
    confirm_left: body.trim() ? confirmLeft === 0 : null,
    meta_talk: body.trim() || title.trim() ? metaTalk.length === 0 : null,
    regulated: body.trim() ? regulated.issues.length === 0 && regulated.firstPerson.length === 0 : null,
    // 홍보 모드는 필수 해시태그가 없어도 글에 태그가 있으면 통과로 본다.
    // 리뷰노트처럼 '키워드'만 주고 필수 해시태그 칸이 비어 있으면 키워드를 필수 태그로 본다.
    hashtags: promo
      ? tags.length > 0
      : (requiredTags.length > 0 && requiredTags.every((h) => tags.some((t) => t === h || t.includes(h.replace('#', ''))))),
  }

  // 업종에 맞는 사진 항목 이름 (놀거리·체험에는 '메뉴판·음식 근접'을 요구하지 않는다)
  const labelOverrides = {
    photo_menu: photoLabelSet.photo_menu,
    photo_closeup: photoLabelSet.photo_closeup,
  }

  const items = (promo ? PROMO_CHECKLIST : CHECKLIST).map((item) => {
    const manual = checklist ? checklist[item.id] : undefined
    const autoValue = auto[item.id]
    const hasAuto = autoValue !== undefined && autoValue !== null
    const checked = manual === true ? true : manual === false ? false : Boolean(autoValue)
    return { ...item, label: labelOverrides[item.id] || item.label, checked, auto: hasAuto ? autoValue : null, manual: manual === true || manual === false }
  })

  const done = items.filter((i) => i.checked).length

  return {
    titleInfo: titleCheck,
    paragraphs,
    photoRhythm: rhythm,
    longTail,
    summary,
    prosCons,
    tagLayers,
    chars,
    tier: charTier(chars.noSpace),
    tiers: CHAR_TIERS,
    charPct: conditions?.minChars
      ? Math.min(100, Math.round((chars.noSpace / conditions.minChars) * 100))
      : null,
    keywordHits,
    keywordOveruse: keywordOveruse(keywordHits),
    aiHits,
    forbiddenHits,
    certaintyHits,
    timeIssues,
    bannerIssues,
    keywordWeak: keywordWeak(keywordHits),
    keywordSpread: keywordSpread(body, conditions?.keywords || []),
    ownerRequestHits: ownerHits,
    experienceFlags: promo ? [] : experienceFlags(body, memo),
    metaTalk,
    regulated,
    disclosure,
    volatileInfo: volatileInfo(body),
    confirmLeft,
    hasVideo,
    photos,
    tags,
    counts: {
      headings: countHeadings(body),
      paragraphs: countParagraphs(body),
      photos: photos.length,
      photoMin: conditions?.photoMin || null,
      hashtags: tags.length,
    },
    checklist: items,
    done,
    total: items.length,
    pct: Math.round((done / items.length) * 100),
    // '완성본'은 이 값이 true일 때만 붙인다. 검수 항목이 하나라도 남거나
    // [확인 필요]가 남아 있으면 완성본이 아니라 '작성 중인 글'이다.
    ready: done === items.length && confirmLeft === 0,
  }
}
