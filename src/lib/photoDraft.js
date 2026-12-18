// '사진 넣고 쓰기' 모드의 내장 생성기 (API 키 없이 바로 원샷 풀세트)
//
// 지선 님이 클로드 '체험단블로그' 프로젝트에서 쓰던 지침을 그대로 옮겼다.
//  ① 도입부 ② 업체 기본 정보 ③ 위치 및 외관 ④ 내부 분위기 ⑤ 메뉴 및 서비스
//  ⑥ 직접 경험한 내용 ⑦ 마무리 — 사진 순서대로 [사진] 자리를 두고,
//  블로그 글과 함께 영수증 리뷰·클립 자막·인스타 캡션·스레드 캡션·확인 필요까지 한 번에 낸다.
//
// 원칙 (기존 quickdraft 와 같다)
// - 실제로 올린 사진의 순서·캡션, 음성 소감, 업체 정보만 사실로 쓴다.
// - 사진을 본 것처럼 묘사하지 않는다. 캡션에 없는 사물·맛·향·응대는 지어내지 않는다.
// - 확인되지 않은 값은 [확인 필요]로 남기고, 확인 필요 목록에 모아 둔다.
// - 한 줄은 8~15자 안팎(3~4어절), 한 문단은 2~5줄 — 폰에서 읽기 좋은 리듬.
import { pick, josa, shortName } from './text.js'
import { mergeTitleCandidates } from './titleGen.js'
import { countChars } from './checks.js'
import {
  fitTitle,
  kindOf,
  paragraphs,
  toVoice,
  splitMemo,
  flowLines,
  hashtagsOf,
  regionOf,
  buildingName,
  GUIDE_COMMON,
} from './quickdraft.js'
import { sectionHeading, headingLine } from './headings.js'
import { toneStyle } from './blogTone.js'
import { suggestKeywords } from './placeInfo.js'
import { captionOf, groupPhotos } from './photo.js'
import {
  spotPhrase,
  situationOf,
  dongOf,
  longTailLine,
  summaryBlock,
  checkInfoLines,
  prosConsBlock,
  clipSentence,
  orderNarration,
  menuItems,
  menuLines,
} from './postBlocks.js'

export const PHOTO_TARGET_CHARS = 2000

const josaWith = (word) => josa(word, '과', '와')
// 분량이 모자랄 때 더하는 '방문 안내' 한 줄들 — 업체에 대한 사실은 말하지 않는다.
const PHOTO_GUIDE = [
  '사진은 찍은 순서대로 올리면 글이 훨씬 빨리 정리돼요.',
  '메뉴판과 가격은 따로 한 장 남겨 두면 나중에 확인하기 쉬워요.',
  '음식 사진은 나오자마자 찍어야 김이 살아 있어요.',
  '사람이 많은 시간대는 피하면 여유롭게 둘러볼 수 있어요.',
  '영수증은 결제할 때 챙겨 두면 리뷰 쓸 때 도움이 돼요.',
  '주차 위치는 도착하기 전에 지도로 한 번 보시면 편해요.',
  '예약이 되는 곳이면 시간을 미리 잡아 두세요.',
  '사진이 흔들렸다면 한 장만 다시 찍어도 충분해요.',
  '매장 안에서 찍을 때는 다른 손님 자리가 나오지 않게 해 주세요.',
  '간판 사진은 글을 열었을 때 처음 보이는 사진으로 쓰기 좋아요.',
  '메뉴 이름이 헷갈리면 메뉴판을 한 장 더 찍어 두세요.',
  '음식이 나오는 시간이 길면 기다리는 동안 외관 사진을 찍어 두세요.',
  '사진 색이 어두우면 밝은 곳에서 한 장만 다시 찍으면 돼요.',
  '주말에는 예약이 먼저 차는 곳이 많으니 미리 확인하세요.',
  '결제 수단은 계산 전에 한 번 물어보시면 편해요.',
  '처음 가는 곳이라면 입구 사진을 먼저 보시면 찾기 쉬워요.',
  '주변에 다른 가게가 많다면 간판을 함께 찍어 두세요.',
]

const unique = (list) => Array.from(new Set((list || []).filter(Boolean)))

/* ------------------------------------------------------------------ */
/* 1. 소감 읽기 — 문장마다 한 자리만 맡긴다 (같은 말이 두 번 나가지 않게)     */
/* ------------------------------------------------------------------ */

const MEMO_TAGS = [
  ['issue', /아쉬|불편|고장|안\s*먹히|먹히질|안\s*돼|안됐|별로|실망|점검|문제가/],
  ['taste', /맛|향|식감|국물|쫄깃|바삭|고소|담백|달|메뉴|주문|밥|면|탕|찌개|고기|생선|회|해물|재료|반찬|소스|양이|커피|음료|디저트|빵|케이크|술|시술|제품|교재/],
  ['place', /주차|주차장|위치|찾아|지도|역|버스|골목|건물|엘리베이터/],
  ['space', /분위기|인테리어|조명|자리|넓|조용|시끄|깔끔|청결|화장실|룸|테이블|의자|창가/],
  ['service', /친절|사장|직원|응대|설명|추천해|안내해/],
  ['revisit', /또\s*가|다시\s*가|재방문|또\s*방문|다음에\s*또/],
  ['weather', /비가|비도|비\s*오|눈이|더워|추워|날씨/],
  ['companion', /오빠|남자친구|여자친구|친구|가족|엄마|아빠|언니|동생|남편|와이프|아이들|학생/],
]

const CONNECT = /^(근데|그런데|그래서|그리고|그러고|결국엔|결국|다만)\s+/

// 말한 마지막을 살짝 다듬는다 ('~같아' → '~같아요'). 사실은 바꾸지 않는다.
const VOICE_TAIL = [
  [/같아\.$/, '같아요.'],
  [/싶어\.$/, '싶어요.'],
  [/좋아\.$/, '좋아요.'],
  [/편해\.$/, '편해요.'],
  [/많아\.$/, '많아요.'],
  [/없어\.$/, '없어요.'],
  [/있어\.$/, '있어요.'],
  [/데\.$/, '는데요.'],
]

const cleanSentence = (text) => {
  let out = toVoice(String(text || '').replace(CONNECT, ''))
  VOICE_TAIL.forEach(([re, rep]) => {
    out = out.replace(re, rep)
  })
  return out
}

function readMemo(memo) {
  const bins = { taste: [], space: [], service: [], issue: [], revisit: [], place: [], weather: [], other: [] }
  splitMemo(memo).forEach((text) => {
    const hit = MEMO_TAGS.find(([, re]) => re.test(text))
    const key = hit ? hit[0] : 'other'
    if (key === 'companion') return // 동행은 도입부에서 한 번만
    bins[key === 'weather' ? 'other' : key].push(cleanSentence(text))
  })
  const sentences = splitMemo(memo)
  return {
    sentences,
    taste: unique(bins.taste),
    space: unique(bins.space),
    service: unique(bins.service),
    issue: unique(bins.issue),
    revisit: unique(bins.revisit),
    place: unique(bins.place),
    other: unique([...bins.other]),
    weather: /비가|비도|비\s*오|눈이|눈\s*오|더워|추워|날씨/.test(String(memo || '')),
    positive: /좋았|맛있|만족|재밌|뿌듯|또\s*가|다시\s*가|추천/.test(String(memo || '')),
  }
}

const COMPANIONS = ['남자친구', '여자친구', '오빠', '친구', '남편', '와이프', '엄마', '아빠', '언니', '동생', '가족']
const companionOf = (memo) => COMPANIONS.find((c) => String(memo || '').includes(c)) || ''

/* ------------------------------------------------------------------ */
/* 2. 사진 자리                                                         */
/* ------------------------------------------------------------------ */

const SECTION_LABEL = {
  exterior: '위치와 외관',
  interior: '내부 분위기',
  menu: '메뉴와 서비스',
  experience: '직접 겪은 이야기',
}

// 올린 순서 그대로 [사진] 자리를 만든다. 캡션이 없으면 번호만 남기고, 사진별 소감(note)이 있으면 함께 적는다.
const photoSlot = ({ photo, index }) => {
  const note = String(photo?.note || '').trim()
  return `[사진] ${index + 1}. ${captionOf(photo)}${note ? ` — ${note}` : ''}`.trim()
}

/* ------------------------------------------------------------------ */
/* 3. 업체 정보 — 확인된 값만                                           */
/* ------------------------------------------------------------------ */

function infoBlock({ name, address, biz, place, cond }) {
  const rows = [
    ['상호', name],
    ['주소', address],
    ['전화', pick(biz.phone || place?.phone, '')],
    ['영업시간', pick(biz.hours || place?.hoursText, '')],
    ['휴무', pick(biz.holiday || place?.holiday, '')],
    ['주차', pick(biz.parking || place?.parking, '')],
    ['예약', pick(cond.reservation, '')],
  ]
  // 상호·주소·영업시간은 비면 [확인 필요]로 남기고, 나머지는 줄을 빼서 확인 필요 목록에 적는다.
  const keep = rows.filter(([label, value]) => {
    if (value) return true
    return label === '상호' || label === '주소' || label === '영업시간'
  })
  return keep.map(([label, value]) => `${label} : ${value || '[확인 필요]'}`)
}

function provideFirst(text) {
  return String(text || '')
    .split(/[+·★]|,(?!\d{3}(?!\d))/)[0]
    .trim()
}

/* ------------------------------------------------------------------ */
/* 4. 부가 산출물                                                       */
/* ------------------------------------------------------------------ */

const firstLine = (list, max = 0) => {
  for (const text of list) {
    if (!max || text.length <= max) return text
  }
  return list[0] || ''
}

// 사진 설명으로 만드는 한 줄 — 사진을 본 것처럼 꾸미지 않고 캡션만 나열한다.
function photoLegend(list, verb = '담았어요') {
  const caps = unique(list.map((item) => captionOf(item.photo)))
  if (!caps.length) return []
  if (caps.length === 1) return [`사진은 ${caps[0]} 한 장이에요.`]
  return [`사진은 ${caps.join(', ')} 순서로 ${verb}.`]
}

// 첫 사진을 어떻게 썼는지 한 줄 (사진이 있을 때만)
function exteriorShotLine(list) {
  const first = list.find((item) => captionOf(item.photo))
  if (!first) return ''
  return `${captionOf(first.photo)} 사진으로 찾아가는 길을 먼저 보여 드릴게요.`
}

// 주차는 내가 한 말이 있으면 그 말을 살리고, 없을 때만 안내 문구를 더한다.
function parkingMention({ parking, scenes }) {
  const said = scenes.place.some((line) => /주차/.test(line))
  if (said || !parking) return ''
  return `주차는 ${parking}${josa(parking, '이라고', '라고')} 안내되어 있어요.`
}

// 확인된 값으로만 만드는 자주 묻는 질문 (답이 없는 질문은 만들지 않는다)
function faqRows({ biz, place, cond }) {
  const rows = []
  const hours = pick(biz.hours || place?.hoursText, '')
  const holiday = pick(biz.holiday || place?.holiday, '')
  const parking = pick(biz.parking || place?.parking, '')
  const reservation = pick(cond.reservation, '')
  if (hours) rows.push(['영업시간은 어떻게 되나요?', `영업시간은 ${hours}예요.`])
  if (parking) rows.push(['주차는 되나요?', `주차는 ${parking}${josa(parking, '이라고', '라고')} 안내되어 있어요.`])
  if (holiday) {
    const holidayText = String(holiday).replace(/\s*휴무$/, '').trim() || holiday
    rows.push(['쉬는 날은 언제인가요?', `정기휴무는 ${holidayText}이에요.`])
  }
  if (reservation) rows.push(['예약이 필요한가요?', `예약은 ${reservation}${josa(reservation, '이라고', '라고')} 안내되어 있어요.`])
  return rows.slice(0, 3)
}

function buildReceipt({ companion, nameShort, scenes, kind }) {
  const parts = []
  parts.push(`${companion ? `${companion}랑 함께 ` : ''}${nameShort}에 다녀왔어요.`)
  const taste = firstLine(scenes.taste, 46)
  if (taste) parts.push(taste)
  const space = firstLine(scenes.space, 34)
  if (space) parts.push(space)
  if (scenes.issue.length) parts.push('아쉬운 점은 다음에 확인해 보려고요.')
  else parts.push('다음에 또 들러 보고 싶어요.')
  // 200자 이내 — 넘치면 뒤 문장부터 덜어 낸다.
  let text = parts.join(' ')
  while (text.length > 200 && parts.length > 2) {
    parts.pop()
    text = parts.join(' ')
  }
  if (text.length > 200) text = `${text.slice(0, 197).trim()}…`
  return text
}

function buildClip({ companion, nameShort, kind, scenes, groups }) {
  const first = groups.menu[0] ? captionOf(groups.menu[0].photo) : kind.unit
  const lines = [
    companion ? `${companion}랑 ${nameShort} 도착!` : `${nameShort} 도착!`,
    first ? `${first}부터 보여 드릴게요` : `${kind.unit}부터 보여 드릴게요`,
    scenes.issue.length ? '아쉬운 점도 솔직하게 남겨요' : '다음에 또 오고 싶은 곳',
  ]
  return lines.map((t, i) => `${i + 1}. ${t}`).join('\n')
}

function buildCaption({ nameShort, kind, scenes, tags, sponsored }) {
  const lines = []
  lines.push(`${sponsored ? '[협찬] ' : ''}${nameShort} 다녀왔어요`)
  const taste = firstLine(scenes.taste, 44)
  if (taste) lines.push(taste)
  if (scenes.space.length) lines.push(firstLine(scenes.space, 40))
  lines.push(scenes.issue.length ? '아쉬운 점은 다음에 확인해 볼게요' : '다음에 또 들러 보고 싶은 곳이에요')
  const tagLine = String(tags || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 6)
    .join(' ')
  return `${lines.join('\n')}\n\n${tagLine}`.trim()
}

function buildThread({ companion, nameShort, kind, scenes }) {
  const parts = []
  parts.push(
    companion
      ? `${companion}랑 ${nameShort}에 다녀왔어요.`
      : `${nameShort}에 다녀왔어요.`
  )
  const taste = firstLine(scenes.taste, 40)
  if (taste) parts.push(taste)
  parts.push(
    scenes.issue.length
      ? '아쉬운 점 하나는 다음에 다시 볼게요.'
      : `${kind.unit} 사진은 블로그에 더 담아 두었어요.`
  )
  return parts.slice(0, 3).join(' ')
}

/* ------------------------------------------------------------------ */
/* 5. 본문                                                              */
/* ------------------------------------------------------------------ */

// 도입 직후 3줄 요약 — 확인된 사실에서만.
function photoSummaryBullets({ spot, region, keyword, nameShort, kind, scenes, menuNames = [], biz = {}, place = null }) {
  const out = []
  const kw =
    region && spot.includes(region)
      ? String(keyword).split(region).join(' ').replace(/\s+/g, ' ').trim() || keyword
      : keyword
  out.push([spot, kw, nameShort].filter(Boolean).join(' ').trim())
  const first = scenes.taste[0] || scenes.space[0] || scenes.service[0]
  if (first) out.push(clipSentence(first))
  if (menuNames[0]) out.push(`대표 메뉴는 ${clipSentence(menuNames[0], 30)}`)
  else if (String(biz.hours || place?.hoursText || '').trim()) {
    out.push(`영업시간은 ${String(biz.hours || place?.hoursText).trim()}`)
  }
  return out.filter(Boolean)
}

// 좋은 점 3개 — 소감·확인된 정보 순서로.
function photoPros({ scenes, menuNames = [], biz = {}, place = null, kind }) {
  const out = []
  if (scenes.taste[0]) out.push(clipSentence(scenes.taste[0]))
  const space = scenes.space[0] || scenes.service[0]
  if (space) out.push(clipSentence(space))
  const parking = String(biz.parking || place?.parking || '').trim()
  if (out.length < 3 && parking) out.push(`주차는 ${parking}`)
  const hours = String(biz.hours || place?.hoursText || '').trim()
  if (out.length < 3 && hours) out.push(`영업시간은 ${hours}`)
  if (out.length < 3 && menuNames[0]) out.push(`대표 메뉴는 ${clipSentence(menuNames[0], 30)}`)
  return out
}

// 아쉬운 점 1개 — 소감에 있으면 그대로, 없으면 소감의 주의 문장, 그것도 없으면 사실대로.
function photoCons({ scenes, biz = {}, place = null }) {
  if (scenes.issue[0]) return [clipSentence(scenes.issue[0], 60)]
  const caution = scenes.sentences.find((t) => /예약|웨이팅|대기|주말|붐비|혼잡|늦게/.test(t))
  if (caution) return [clipSentence(caution, 60)]
  if (!String(biz.parking || place?.parking || '').trim()) {
    return ['주차 정보가 확인되지 않아 방문 전에 한 번 확인이 필요해요.']
  }
  return []
}

export function buildPhotoDraft(campaign) {
  const c = campaign || {}
  const cond = c.conditions || {}
  const biz = c.business || {}
  const place = c.placeInfo || null
  const industry = c.industry || 'food'
  const kind = kindOf(industry)
  const tone = toneStyle(c.blog) || {}
  const photos = Array.isArray(c.photos) ? c.photos : []
  const groups = groupPhotos(photos)
  const name = pick(biz.name || place?.name || c.name, '이 곳')
  const nameShort = shortName(name) || name
  const keywords = (cond.keywords || []).filter(Boolean)
  const autoKeywords = keywords.length
    ? keywords
    : suggestKeywords(place || { name })
  const mainKeyword = autoKeywords[0] || kind.label
  const address = pick(biz.address || cond.place || place?.address, '')
  const region = regionOf(address)
  const dong = (String(address).match(/([가-힣]{1,4}(?:동|읍|면))(?=[\s\d]|$)/) || [])[1] || ''
  const building = buildingName(address)
  const memo = String(c.memo || '').trim()
  const scenes = readMemo(memo)
  const companion = companionOf(memo)
  const target = Math.max(PHOTO_TARGET_CHARS, Number(cond.minChars) || 0)
  const photoMin = Number(cond.photoMin) || 0
  const sponsored = cond.needFairTrade !== false
  const keywordHasRegion = Boolean(region) && mainKeyword.includes(region)
  const menuText = pick(biz.menus || place?.menuText, '')
  const menuNames = menuItems({ place, menusText: menuText })
  const spot = spotPhrase({ region, address })
  const situation = situationOf({ companion, weather: scenes.weather })
  const longTail = longTailLine({
    spot,
    keyword: mainKeyword,
    region,
    name,
    kindLabel: kind.label,
    situation,
  })

  /* ---------- 제목 후보 3개 ---------- */
  const hook = companion
    ? `${companion}${josaWith(companion)} 함께`
    : scenes.revisit.length
    ? '재방문 후기'
    : ''
  const keywordCore = region ? mainKeyword.replace(region, '').trim() : mainKeyword
  const titleList = unique(
    filterEmpty([
      fitTitle(region, dong, keywordCore || mainKeyword, nameShort, hook),
      fitTitle(mainKeyword, nameShort, hook),
      fitTitle(dong || region, kind.label, nameShort, '사진 후기'),
      fitTitle(mainKeyword, nameShort, '방문 후기'),
      fitTitle(dong || region, nameShort, kind.label, '후기'),
    ])
  )
  // 후보를 꼭 3개 채운다 (같은 문장이 걸러져도 빈칸이 남지 않게)
  filterEmpty([
    fitTitle(mainKeyword, nameShort, '사진 후기'),
    fitTitle(nameShort, kind.label, '다녀온 후기'),
    fitTitle(region, mainKeyword, '후기'),
  ]).forEach((t) => {
    if (titleList.length < 3 && !titleList.includes(t)) titleList.push(t)
  })
  // 제목 25자 자동 추천 — 규칙 5안과 내장 후보를 합쳐 중복을 빼고 5안으로 만든다.
  const titleCandidates = mergeTitleCandidates(c, titleList)
  const title = titleCandidates[0] || fitTitle(mainKeyword, nameShort)

  /* ---------- 본문 ---------- */
  const lines = []
  const push = (...rows) => lines.push(...rows)
  const gap = () => {
    if (lines.length && lines[lines.length - 1] !== '') lines.push('')
  }
  const para = (sentences, opts = { max: 4 }) => {
    paragraphs(sentences, opts).forEach((block) => {
      push(block)
      gap()
    })
  }
  const slots = (list) => {
    if (!list.length) return
    list.forEach((item) => push(photoSlot(item)))
    gap()
  }
  const usedSections = new Set()

  /* ① 공정위 문구 */
  if (sponsored) {
    const provide = provideFirst(cond.provide)
    push(
      provide
        ? `이 포스팅은 ${name}에서 ${provide}${josa(provide, '을', '를')} 제공받아 작성했습니다.`
        : `이 포스팅은 ${name}에서 제공받아 작성했습니다.`
    )
    gap()
  }

  /* ② 도입부 */
  para([tone.greeting || '안녕하세요!'])
  // 인사 다음 줄 — 지역+메뉴·업종+방문 상황이 들어간 롱테일 문장.
  push(longTail)
  gap()
  const intro = []
  intro.push(
    companion
      ? `${companion}${josaWith(companion)} 다녀온 날 사진을 순서대로 정리해 봤어요.`
      : `${name}에서 찍은 사진을 순서대로 정리해 봤어요.`
  )
  if (photos.length) {
    intro.push(`사진은 ${photos.length}장이고, 글에도 같은 순서로 넣었어요.`)
  }
  if (scenes.weather) {
    intro.push(
      kind.indoor
        ? '마침 날씨가 좋지 않은 날이라 실내에 있을 곳을 찾고 있었어요.'
        : '마침 날씨가 좋지 않은 날이라 따뜻한 곳이 생각나던 날이었어요.'
    )
  }
  if (scenes.positive) {
    intro.push(`결론부터 말하면 다시 한 번 들러 보고 싶은 곳이에요.`)
  }
  para(intro)

  /* ②-1 도입 직후 — 3줄 요약 + ✔ 매장 정보 */
  push(
    ...summaryBlock({
      bullets: photoSummaryBullets({ spot, region, keyword: mainKeyword, nameShort, kind, scenes, menuNames, biz, place }),
      info: checkInfoLines({
        address,
        hours: biz.hours || place?.hoursText,
        parking: biz.parking || place?.parking,
        parkingSaid: scenes.place.find((line) => /주차/.test(line)) || '',
      }),
    })
  )
  gap()

  /* ③ 업체 기본 정보 */
  push(sectionHeading(industry, 'check', `${nameShort} 기본 정보`))
  gap()
  para(['방문 전에 알아두면 좋은 정보부터 적어 볼게요.', '확인되지 않은 값은 확인 필요로 남겼어요.'], {
    max: 3,
  })
  infoBlock({ name, address, biz, place, cond }).forEach((row) => push(row))
  gap()
  const placeFacts = []
  if (place?.conveniences?.length) {
    placeFacts.push(`이용 가능한 항목은 ${place.conveniences.join('·')}이에요.`)
  }
  if (place?.payment?.length) {
    placeFacts.push(`결제 수단은 ${place.payment.join('·')}예요.`)
  }
  if (place?.rating && place?.reviewCount) {
    placeFacts.push(`리뷰 ${Number(place.reviewCount).toLocaleString('ko-KR')}개에 평점 ${place.rating}이에요.`)
  }
  if (placeFacts.length) para(placeFacts, { max: 4 })
  const phone = pick(biz.phone || place?.phone, '')
  if (phone) {
    para(['예약이나 문의는 전화로 하시면 돼요.', '방문 전에 한 번 더 확인하시면 좋아요.'], { max: 4 })
  }

  /* ④ 위치 및 외관 */
  push(
    sectionHeading(
      industry,
      'place',
      `${keywordHasRegion ? '' : `${region} `}${mainKeyword} ${nameShort} 위치`.replace(/\s+/g, ' ').trim()
    )
  )
  gap()
  usedSections.add('exterior')
  const placeText = ['먼저 어디에 있는지부터 적어 볼게요.']
  if (building) placeText.push(`${building}에 자리하고 있어요.`)
  else placeText.push('주소를 그대로 적어 두었어요.')
  para(placeText, { max: 4 })
  if (address) {
    flowLines(`${address}에 있어요.`).forEach((line) => push(line))
    push('지도에 주소를 넣어 두었어요.')
    gap()
  }
  slots(groups.exterior)
  const parking = pick(biz.parking || place?.parking, '')
  const exteriorAfter = [
    ...photoLegend(groups.exterior, '찍었어요'),
    ...(scenes.place.length ? scenes.place : []),
    exteriorShotLine(groups.exterior),
    parkingMention({ parking, scenes }),
  ].filter(Boolean)
  if (exteriorAfter.length) para(exteriorAfter, { max: 4 })

  /* ⑤ 내부 분위기 */
  push(sectionHeading(industry, 'mood', `${nameShort} 내부 분위기`))
  gap()
  usedSections.add('interior')
  if (scenes.space.length) {
    para(
      ['들어가서 본 분위기부터 적어 볼게요.', ...scenes.space, ...photoLegend(groups.interior, '담았어요')],
      { max: 4 }
    )
  } else {
    para(
      [
        '내부는 사진으로 먼저 보여 드릴게요.',
        ...photoLegend(groups.interior, '담았어요'),
        '자리와 조명은 사진을 보고 가늠하시면 좋겠어요.',
      ],
      { max: 4 }
    )
  }
  slots(groups.interior)

  /* ⑥ 메뉴 및 서비스 */
  const menuTitle = menuText
    ? `${nameShort} 메뉴와 가격`
    : groups.menu.length
    ? `${nameShort} 메뉴와 서비스`
    : `${nameShort} 이용 안내`
  push(sectionHeading(industry, 'menu', menuTitle))
  gap()
  usedSections.add('menu')
  if (menuNames.length >= 2) {
    // 메뉴 이름은 빠짐없이, 가격은 본문에 함께. (꼬마식빵·남군식)
    push(industry === 'cafe' ? '메뉴는 이렇게 준비되어 있어요.' : '메뉴는 이렇게 나와 있어요.')
    push(...menuLines(menuNames))
    gap()
    para(['가격은 매장 안내 기준이라 방문 전에 한 번 더 확인하시면 좋아요.'], { max: 3 })
  } else if (menuText) {
    para(
      [
        '메뉴와 가격은 이렇게 안내되어 있어요.',
        `${menuText}.`,
        '자세한 금액과 구성은 방문 전에 한 번 더 확인하시면 좋아요.',
      ],
      { max: 4 }
    )
  }
  if (scenes.taste.length >= 2 && (industry === 'food' || industry === 'cafe')) {
    // 먹는 순서 서술 — 첫 입 → 곁들임 → 조화 → 마무리
    const ordered = []
    orderNarration(scenes.taste).forEach(({ lead, text }) => ordered.push(lead, text))
    para(['직접 먹어 보고 느낀 점을 먹은 순서대로 적어 둘게요.', ...ordered, ...photoLegend(groups.menu, '찍어 두었어요')], { max: 4 })
  } else if (scenes.taste.length) {
    para(['직접 먹어 보고 느낀 점도 적어 둘게요.', ...scenes.taste, ...photoLegend(groups.menu, '찍어 두었어요')], {
      max: 6,
    })
  } else if (!menuText && !menuNames.length) {
    para(
      [
        '먹어 본 메뉴는 사진과 함께 하나씩 적어 둘게요.',
        ...photoLegend(groups.menu, '찍어 두었어요'),
        '맛과 양은 사진을 참고하시고, 가격은 방문 전에 확인해 주세요.',
      ],
      { max: 4 }
    )
  }
  slots(groups.menu)

  /* ⑦ 직접 경험한 이야기 */
  push(headingLine('직접 겪은 이야기', { emoji: '📝' }))
  gap()
  usedSections.add('experience')
  const story = [...scenes.other, ...scenes.service]
  if (story.length) {
    para(
      ['직접 겪은 일은 이렇게 적어 둘게요.', ...story, ...photoLegend(groups.experience, '남겼어요')],
      { max: 4 }
    )
  } else if (!scenes.taste.length && !scenes.space.length) {
    para(
      [
        '이번 방문에서 겪은 일은 사진 순서를 따라 적어 두었어요.',
        ...photoLegend(groups.experience, '남겼어요'),
        '사진을 보시면 그날 흐름이 그대로 느껴질 거예요.',
      ],
      { max: 4 }
    )
  }
  if (scenes.issue.length) {
    // 아쉬운 점은 마무리 '좋은 점/아쉬운 점' 블록에 한 번만 적는다.
    para(['아쉬웠던 점은 글 마지막에 따로 적어 둘게요.'], { max: 3 })
  }
  slots(groups.experience)

  /* ⑧ 자주 묻는 질문 (확인된 답이 있을 때만) */
  const faq = faqRows({ biz, place, cond })
  if (faq.length >= 2) {
    push('■ ❓ 자주 묻는 질문')
    gap()
    para(
      faq.flatMap(([q, a]) => [q, a]),
      { max: 4 }
    )
  }
  push(sectionHeading(industry, 'recommend', `${mainKeyword}${josa(mainKeyword, '으로', '로')} 추천하는 이유`))
  gap()
  const likes = []
  if (scenes.positive) likes.push('직접 다녀와 보니 다시 찾고 싶은 곳이라는 생각이 들었어요.')
  if (companion) likes.push(`${companion}${josaWith(companion)} 가볍게 다녀오기에도 부담이 없어요.`)
  if (groups.menu.length) likes.push('사진을 남기기 좋은 메뉴가 많아서 기록하기에도 좋았어요.')
  // 필수 키워드가 여러 개면 나머지도 본문에 한 번씩 자연스럽게 둔다 (검수 키워드 누락 방지)
  const otherKeywords = autoKeywords.slice(1, 3).filter(Boolean)
  if (otherKeywords.length) {
    const lastKeyword = otherKeywords[otherKeywords.length - 1]
    likes.push(
      `${otherKeywords.join(', ')}${josa(lastKeyword, '을', '를')} 찾으시는 분께도 참고가 될 거예요.`
    )
  }
  if (!likes.length) likes.push(`${nameShort}은 ${mainKeyword}${josa(mainKeyword, '을', '를')} 찾을 때 한 번쯤 들러 볼 만한 곳이에요.`)
  para(likes, { max: 4 })
  push(
    `- ${mainKeyword}${josa(mainKeyword, '을', '를')} 찾고 있는 분`,
    companion ? `- ${companion}${josaWith(companion)} 함께 가고 싶은 분` : '- 가볍게 다녀오고 싶은 분',
    kind.indoor ? '- 날씨 상관없이 실내에서 시간을 보내고 싶은 분' : '- 사진 남기기 좋은 곳을 찾는 분',
    '- 방문 전에 정보를 미리 확인하고 싶은 분'
  )
  gap()

  /* ⑧-1 좋은 점 1·2·3 / 아쉬운 점 1 (마무리 앞) */
  push(
    ...prosConsBlock({
      pros: photoPros({ scenes, menuNames, biz, place, kind }),
      cons: photoCons({ scenes, biz, place }),
    })
  )
  gap()

  /* ⑨ 마무리 */
  push(sectionHeading(industry, 'review', `${nameShort} 총평`))
  gap()
  const closing = [
    scenes.taste.length || scenes.positive
      ? `이번 방문은 ${kind.closingDay}`
      : '이번 방문은 사진으로 남겨 두었어요.',
  ]
  if (scenes.revisit.length) closing.push(...scenes.revisit)
  else if (scenes.positive) closing.push('다음에도 생각나면 한 번 더 들러야겠어요.')
  closing.push(`${mainKeyword} 찾으신다면 ${nameShort}도 한번 살펴보셔도 좋을 것 같아요.`)
  para(closing, { max: 4 })

  /* ---------- 분량 채우기 — 확인된 정보·안내 문장만 ---------- */
  const needChars = () => target - countChars(lines.join('\n')).noSpace
  if (needChars() > 0) {
    const guideParas = []
    const guideLines = [...GUIDE_COMMON, ...PHOTO_GUIDE]
    for (let i = 0; i < guideLines.length; i += 3) {
      const block = paragraphs(guideLines.slice(i, i + 3), { max: 4 })[0]
      if (block) guideParas.push(block)
    }
    const captions = photos.map((p) => captionOf(p)).filter(Boolean)
    const captionPara = captions.length
      ? paragraphs(
          [
            `이번 글에는 ${unique(captions).slice(0, 6).join(', ')} 사진을 담았어요.`,
            '보고 싶은 부분부터 천천히 보셔도 좋아요.',
          ],
          { max: 4 }
        )[0]
      : ''
    const candidates = [
      paragraphs([kind.guide], { max: 4 })[0],
      captionPara,
      place?.description
        ? paragraphs(
            [
              `업체 소개에는 이렇게 적혀 있어요.`,
              `${String(place.description).trim().replace(/[.!?\s]+$/, '')}.`,
            ],
            { max: 4 }
          )[0]
        : '',
      place?.features?.length
        ? paragraphs(
            [
              `특징으로는 ${place.features.slice(0, 4).join(', ')}${josa(
                place.features.slice(0, 4).join(', '),
                '이',
                '가'
              )} 안내되어 있어요.`,
            ],
            { max: 3 }
          )[0]
        : '',
      cond.provide
        ? paragraphs(
            [
              `이번 방문에서는 ${provideFirst(cond.provide)}${josa(provideFirst(cond.provide), '을', '를')} 제공받았어요.`,
              '구성은 방문 전에 한 번 더 확인하시면 좋아요.',
            ],
            { max: 4 }
          )[0]
        : '',
      paragraphs(
        [
          `다녀온 날은 ${photos.length}장의 사진으로 남겨 두었어요.`,
          '글로 다 적지 못한 분위기는 사진으로 보시면 좋아요.',
        ],
        { max: 4 }
      )[0],
      cond.needMap
        ? paragraphs(
            [
              '지도는 글 아래에 붙여 두었어요.',
              '처음 가시는 분은 지도부터 보시면 찾기 쉬워요.',
            ],
            { max: 4 }
          )[0]
        : '',
      place?.category
        ? paragraphs(
            [
              `${nameShort}은 ${place.category}로 등록된 곳이에요.`,
              '비슷한 곳을 찾으실 때 참고하시면 좋아요.',
            ],
            { max: 3 }
          )[0]
        : '',
      paragraphs(
        ['메뉴는 사진에 담긴 순서대로 적어 두었어요.', '궁금한 메뉴가 있으면 사진을 먼저 봐 주세요.'],
        { max: 3 }
      )[0],
      ...guideParas,
      paragraphs(
        [
          `영업시간은 ${pick(biz.hours || place?.hoursText, '[확인 필요]')}예요.`,
          '방문 전에 한 번 더 확인하시면 좋아요.',
        ],
        { max: 3 }
      )[0],
    ].filter(Boolean)
    const already = new Set(lines.map((l) => l.trim()))
    let headed = false
    for (const block of candidates) {
      if (needChars() <= 0) break
      if (already.has(block.trim())) continue
      if (!headed) {
        push(sectionHeading(industry, 'check', '방문 전에 알면 좋은 점'))
        gap()
        headed = true
      }
      push(block)
      gap()
    }
  }

  /* ---------- 지도·배너 ---------- */
  if (cond.needMap) {
    push(`[지도] 네이버 지도 ${name} 첨부`)
    gap()
  }
  if (cond.needBanner) {
    push('[배너] 디너의여왕 배너 코드복사 자리')
    gap()
  }

  /* ---------- 해시태그 ---------- */
  const tags = hashtagsOf({
    campaign: c,
    region,
    kind,
    mainKeyword,
    autoKeywords,
    nameShort,
  })

  /* ---------- 확인 필요 목록 ---------- */
  const needs = []
  if (!address) needs.push('정확한 주소')
  if (!pick(biz.hours || place?.hoursText, '')) needs.push('고객용 실제 영업시간')
  if (!pick(biz.holiday || place?.holiday, '')) needs.push('정기휴무')
  if (!pick(biz.parking || place?.parking, '')) needs.push('주차 가능 여부와 위치')
  if (!pick(biz.phone || place?.phone, '')) needs.push('전화번호')
  if (!menuText) needs.push('메뉴 이름과 가격')
  if (cond.needMap) needs.push('네이버 지도 첨부')
  if (cond.needVideo) needs.push('동영상 또는 GIF 첨부')
  if (photoMin && photos.length < photoMin) {
    needs.push(`직접 찍은 사진 ${photoMin - photos.length}장 더 (지금 ${photos.length}/${photoMin}장)`)
  }
  const noCaption = photos.filter((p) => !captionOf(p)).length
  if (noCaption) needs.push(`캡션 없는 사진 ${noCaption}장 — 글에 넣을 자리 확인`)
  if (cond.provide) needs.push('제공 내역과 실제로 받은 내용이 맞는지')
  if (scenes.issue.length) needs.push('아쉬웠던 점을 그대로 적어도 되는지')

  /* ---------- 사진 배치 팁 ---------- */
  const placed = []
  ;['exterior', 'interior', 'menu', 'experience'].forEach((key) => {
    groups[key].forEach((item) => placed.push({ index: item.index, section: SECTION_LABEL[key] }))
  })
  placed.sort((a, b) => a.index - b.index)
  const tips = [
    `사진 ${photos.length}장을 올린 순서대로 [사진] 자리에 넣었어요.`,
    placed
      .slice(0, 12)
      .map((p) => `${p.index + 1}번 → ${p.section}`)
      .join(' · '),
    placed[0] ? `첫 사진은 ${placed[0].section} 자리에 있어요. 썸네일로 쓰기 좋아요.` : '',
    photoMin && photos.length < photoMin
      ? `사진이 ${photoMin - photos.length}장 부족해요(${photos.length}/${photoMin}) — 외관·간판, 내부 전경, 메뉴판, 대표 메뉴 근접 컷으로 채우면 좋아요.`
      : '',
    cond.needVideo ? '동영상은 도입 직후에 한 곳 넣어 주세요.' : '동영상 조건은 안내에 없어요.',
    cond.needMap ? '네이버 지도는 글 아래 [지도] 자리에 넣어 주세요.' : '',
    '사람 얼굴이 나온 사진은 모자이크해 주세요.',
  ]
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)
    .join('\n')

  const postCheck = [
    `사진 ${photos.length}장${photoMin ? ` / ${photoMin}장 이상` : ''} · 공백 제외 ${countChars(lines.join('\n')).noSpace.toLocaleString()}자`,
    `공정위 문구 ${sponsored ? '맨 위에 넣었어요' : '해당 없음'} · 필수 해시태그 그대로`,
    `제목 ${title.length}자(25자 이내) · 특수문자 없이`,
  ].join('\n')

  const body = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()

  return {
    title,
    titleCandidates,
    body,
    hashtags: tags,
    receipt: buildReceipt({ companion, nameShort, scenes, kind }),
    clip: buildClip({ companion, nameShort, kind, scenes, groups }),
    caption: buildCaption({ nameShort, kind, scenes, tags, sponsored }),
    thread: buildThread({ companion, nameShort, kind, scenes, sponsored }),
    tips,
    postCheck,
    checkList: unique(needs).join('\n'),
    needs: unique(needs),
    photoWarning: noCaption
      ? `캡션이 없는 사진이 ${noCaption}장 있어요. 사진 아래에 한 줄만 적어 두면 글에 더 자연스럽게 들어가요.`
      : '',
    sections: placed,
    length: c.length || 'long',
    target,
    chars: countChars(body).noSpace,
  }
}

function filterEmpty(list) {
  return (list || []).filter((v) => v && String(v).trim())
}

// 초안과 함께 나온 원샷 풀세트를 캠페인 extras 로 옮긴다.
export function photoExtras(q) {
  if (!q) return {}
  return {
    tips: q.tips || '',
    postCheck: q.postCheck || '',
    receipt: q.receipt || '',
    clip: q.clip || '',
    caption: q.caption || '',
    thread: q.thread || '',
    checkList: q.checkList || '',
  }
}
