import { emptyBusiness, emptyConditions } from './store.js'

const FIELDS = [
  ['businessName', '업체명'],
  ['provide', '제공 내역'],
  ['deadline', '마감일'],
  ['keywords', '필수 키워드'],
  ['minChars', '최소 글자 수'],
  ['photoMin', '사진 장수'],
  ['hashtags', '필수 해시태그'],
  ['needVideo', '동영상·GIF'],
  ['needMap', '네이버 지도'],
  ['needFairTrade', '공정위 문구'],
  ['needReceipt', '영수증 리뷰'],
  ['needBanner', '배너 삽입'],
  ['platform', '모집처'],
  ['aiBanned', 'AI 리뷰 금지'],
  ['place', '방문 주소'],
  ['visitWindow', '체험 기간'],
  ['visitDays', '체험 가능 요일'],
  ['visitTime', '체험 가능 시간'],
  ['reservation', '예약'],
  ['ownerRequests', '사장님 요청 사항'],
  ['address', '주소'],
  ['phone', '전화번호'],
  ['hours', '영업시간'],
  ['holiday', '정기휴무'],
  ['parking', '주차'],
  ['menus', '메뉴·가격'],
]

const dedupe = (arr) => Array.from(new Set(arr.filter(Boolean)))

const tidy = (v) =>
  String(v || '')
    .replace(/^[\s:：\-–—•·*※★■□▶▷\[\]()~]+/, '')
    .replace(/\s+/g, ' ')
    .trim()

// '동영상 or GIF', '[동영상/GIF]', '□ 영상', '· 동영상 또는 GIF 첨부' 처럼
// 동영상만 단독으로 적힌 줄을 인식한다. (불릿·체크박스·대괄호·번호 붙은 줄 포함)
const VIDEO_ONLY_RE =
  /^(?:동영상|영상|움짤|GIF)\s*(?:[\/·,ㆍ]\s*(?:동영상|영상|움짤|GIF)|(?:또는|or|및)\s*(?:동영상|영상|움짤|GIF))?\s*(?:\(\s*(?:택\s*1|중\s*1)\s*\))?\s*(?:첨부|포함|필수|업로드|이상|1\s*개(?:\s*이상)?)?\s*[)\]}>】]*$/i

function isVideoOnlyLine(line) {
  const t = tidy(line)
  if (!t) return false
  if (/(있으면|선택|권장|가능하면|옵션)/.test(t)) return false
  const candidates = [t, t.replace(/^[0-9①-⑳]+[.)]?\s*/, '')]
  return candidates.some((c) => VIDEO_ONLY_RE.test(c.trim()))
}

function valueAfter(line, labelRe) {
  const m = line.match(labelRe)
  if (!m) return ''
  return tidy(line.slice(m.index + m[0].length))
}

function firstLineWith(lines, re) {
  for (const line of lines) {
    if (re.test(line)) return line
  }
  return ''
}

function toIso(year, month, day) {
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return ''
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function allDatesIn(line, year) {
  if (!line) return []
  const text = String(line)
  const out = []
  const fullRe = /(\d{4})\s*[-.\/년]\s*(\d{1,2})\s*[-.\/월]\s*(\d{1,2})\s*일?/g
  let m
  while ((m = fullRe.exec(text)) !== null) {
    const iso = toIso(m[1], m[2], m[3])
    if (iso) out.push(iso)
  }
  if (out.length) return out

  const koRe = /(\d{1,2})\s*월\s*(\d{1,2})\s*일?/g
  while ((m = koRe.exec(text)) !== null) {
    const iso = toIso(year, m[1], m[2])
    if (iso) out.push(iso)
  }
  if (out.length) return out

  const shortRe = /(\d{1,2})\s*[-.\/]\s*(\d{1,2})(?!\d)/g
  while ((m = shortRe.exec(text)) !== null) {
    const iso = toIso(year, m[1], m[2])
    if (iso) out.push(iso)
  }
  return out
}

function dateIn(line, year) {
  return allDatesIn(line, year)[0] || ''
}

function lastDateIn(line, year) {
  const dates = allDatesIn(line, year)
  return dates[dates.length - 1] || ''
}

function valueAtOrNext(lines, re, labelRe) {
  for (let i = 0; i < lines.length; i++) {
    if (!re.test(lines[i])) continue
    const inline = valueAfter(lines[i], labelRe)
    if (inline) return inline
    if (i + 1 < lines.length) {
      const next = tidy(lines[i + 1])
      if (next && !/^[■□▶▷※★\-–—]/.test(next)) return next
    }
  }
  return ''
}

function collectList(lines, labelRe) {
  const out = []
  const stopRe = /^(담당자|■|□|▶|▷|※|★|\-|\–|\—|체험단\s*미션|미션|촬영|제공|주의|유의|해시태그|안내|문의|블로그\s*·)/
  const noiseRe = /^(정보|담당자\s*연락처|연락처\s*복사|[0-9][0-9\-\s]{6,}|복사|전체\s*복사|키워드|체험단\s*미션|블로그|지도\s*첨부|동영상(\s*or\s*GIF)?|공정위(\s*표기)?|영수증\s*리뷰)$/i
  lines.forEach((line, i) => {
    const m = line.match(labelRe)
    if (!m) return
    const inline = tidy(line.slice(m.index + m[0].length))
    if (inline && !noiseRe.test(inline)) {
      out.push(...splitList(inline))
      return
    }
    for (let j = i + 1; j < Math.min(i + 8, lines.length); j++) {
      const next = lines[j]
      if (stopRe.test(next) || /[:：]$/.test(next)) break
      if (/사진\s*\d+\s*장|\d[,0-9]*\s*자|지도\s*첨부|동영상|공정위/i.test(next)) break
      const cleaned = tidy(next.replace(/^[0-9①-⑳]+[.)]?\s*/, ''))
      if (cleaned && !noiseRe.test(cleaned)) out.push(...splitList(cleaned))
    }
  })
  return dedupe(out).filter((s) => !noiseRe.test(s) && !/^\d*[,0]+자$/.test(s) && !/^장\s*이상$/.test(s))
}

function splitList(value) {
  // '1,000자' 같은 천 단위 콤마가 쪼개지지 않게 숫자 사이 콤마는 보존
  const protectedVal = value.replace(/(\d),(\d{3})/g, '$1$2')
  return protectedVal
    .split(/[,，、·\/|\n]/)
    .map((s) => tidy(s).replace(/^["'“”‘’]|["'“”‘’]$/g, ''))
    .filter((s) => s && s.length <= 30 && !/^#/.test(s))
}

// 사장님·업체 요청 사항 — 본문에 자연스럽게 녹여야 하는 문장들(강조 포인트·꼭 언급할 것).
const OWNER_REQ_LABEL =
  /(사장님\s*(?:요청|당부|부탁)(?:\s*사항)?|업체\s*(?:요청|당부)(?:\s*사항)?|요청\s*사항|요청사항|강조\s*(?:사항|포인트|해\s*주세요|부탁)|어필\s*포인트|홍보\s*포인트|꼭\s*(?:언급|넣어|포함)[^\s:：]*|필수\s*(?:언급|포함\s*내용|내용))\s*[:：]?/
const OWNER_REQ_STOP =
  /^(■|□|▶|▷|★|담당자|문의|해시태그|필수\s*키워드|키워드|제공|체험\s*(?:기간|가능)|리뷰\s*마감|마감|주의|유의|사진\s*\d|공정위|지도|동영상)/

function extractOwnerRequests(lines) {
  const out = []
  lines.forEach((line, i) => {
    const m = line.match(OWNER_REQ_LABEL)
    if (!m) return
    const inline = tidy(line.slice(m.index + m[0].length))
    if (inline && inline.length > 1) {
      out.push(inline)
      return
    }
    for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
      const next = lines[j]
      if (OWNER_REQ_STOP.test(next) || /[:：]$/.test(next) || OWNER_REQ_LABEL.test(next)) break
      const cleaned = tidy(next.replace(/^[0-9①-⑳]+[.)]?\s*/, ''))
      if (cleaned) out.push(cleaned)
    }
  })
  return dedupe(out.map((s) => s.slice(0, 120))).slice(0, 6)
}

/* ------------------------------------------------------------------
 * 매장 정보(주소·영업시간·휴무·전화·주차·체험 가능 시간·메뉴) 추출
 * ------------------------------------------------------------------ */

// 전화번호: 010-1234-5678 / 054.123.4567 / 0541234567 모두 인식
// 광고대행사·담당자 연락처는 가게 전화번호가 아니므로 전화번호 찾기에서 뺀다.
export function withoutManager(text) {
  return String(text || '').replace(/담당자\s*연락처[\s\S]{0,40}?0\d{1,2}[-.\s)]?\d{3,4}[-.\s]?\d{4}/g, '담당자 연락처')
}

export function findPhone(text) {
  const m = String(text || '').match(/(^|[^\d])(0\d{1,2})[-.\s)]?(\d{3,4})[-.\s]?(\d{4})(?!\d)/)
  return m ? `${m[2]}-${m[3]}-${m[4]}` : ''
}

const REGION_RE = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/

export function looksLikeAddress(line) {
  const t = tidy(line)
  if (!t || t.length < 6 || t.length > 100) return false
  if (findPhone(t)) return false
  if (/^(주소|위치|장소|지번|도로명)\s*[:：]?$/.test(t)) return false
  if (/^(영업\s*시간|휴무|전화|주차|메뉴|리뷰|별점)/.test(t)) return false
  const hasRegion = REGION_RE.test(t) || /(특별시|광역시|특별자치시|특별자치도)/.test(t)
  if (!hasRegion && !/^[가-힣]{2,}(시|군)\s/.test(t)) return false
  return /(시|군|구|읍|면|동|리|로|길|대로|번지)/.test(t) && /[가-힣]/.test(t)
}

const TIME_RANGE_RE =
  /(?:\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시(?:\s*\d{1,2}\s*분)?)\s*(?:~|～|-|–|—|부터)\s*(?:\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시(?:\s*\d{1,2}\s*분)?)/

export const hasTimeText = (t) =>
  TIME_RANGE_RE.test(String(t || '')) ||
  /\d{1,2}\s*:\s*\d{2}/.test(String(t || '')) ||
  /(24\s*시간|연중무휴)/.test(String(t || ''))

// 체험단 방문 가능 시간 — 고객용 영업시간과 절대 섞지 않는다.
const VISIT_LABEL =
  /(?:체험\s*가능\s*(?:요일|시간|일시|시각)|방문\s*가능\s*(?:요일|시간|일시)|체험\s*(?:가능\s*)?(?:요일|시간)|체험단\s*(?:이용|방문)\s*(?:시간|요일)|이용\s*가능\s*(?:요일|시간))/

const HOURS_LABEL = /(?:영업\s*시간|영업시간|운영\s*시간|운영시간|오픈\s*시간|영업\s*안내|영업시간\s*안내)/

const HOLIDAY_LABEL = /(?:정기\s*휴무|정기휴무|휴무일|휴무|쉬는\s*날|휴관일)/

const PARKING_LABEL = /(?:주차\s*(?:안내|가능|여부|장소|정보|요금)?|주차)/

const MENU_LABEL = /(?:대표\s*메뉴|메뉴\s*안내|메뉴판|메뉴|가격표|가격)/

const WEEKDAY_RE = /(월|화|수|목|금|토|일)(?:요일)?/
const DAYISH_RE = /(매일|매주|평일|주말|주중|공휴일|연중무휴|월|화|수|목|금|토|일|요일)/

const looksLikeVisitValue = (v) =>
  Boolean(v) &&
  (WEEKDAY_RE.test(v) || /(주중|주말|평일|시간|요일|시부터|시까지|\d{1,2}\s*:\s*\d{2})/.test(v))

const looksLikeHoursValue = (v) =>
  Boolean(v) &&
  hasTimeText(v) &&
  !/(체험\s*가능|체험단|방문\s*가능|제외)/.test(v)

const looksLikeHolidayValue = (v) =>
  Boolean(v) &&
  !/^(확인\s*필요|없음|미정)$/.test(v) &&
  /(매주|요일|휴무|연중무휴|공휴일|없음|정기|월|화|수|목|금|토|일)/.test(v)

function extractVisitTime(lines) {
  let days = ''
  let time = ''
  const readAfter = (labelRe) => {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (!labelRe.test(line)) continue
      const inline = valueAfter(line, labelRe)
      if (inline) return inline
      // 라벨 다음 줄에 값이 떨어져 적힌 경우 (최대 2줄까지 이어 붙인다)
      const parts = []
      for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
        const next = tidy(lines[j])
        if (!next) continue
        if (/^(■|□|▶|▷|※|★)/.test(next)) break
        if (!looksLikeVisitValue(next) && parts.length === 0) break
        if (!looksLikeVisitValue(next)) break
        parts.push(next)
      }
      if (parts.length) return parts.join(' ')
    }
    return ''
  }

  days = readAfter(/(?:체험|방문)\s*가능\s*요일|체험단\s*(?:이용|방문)\s*요일/)
  time = readAfter(/(?:체험|방문|이용)\s*가능\s*(?:시간|일시|시각)|체험단\s*(?:이용|방문)\s*시간/)

  // 요일 줄에 시간이 같이 적힌 경우('수요일 ~ 일요일 17:00 ~ 21:00')는
  // visitDays에는 요일만, visitTime에는 원래 문장 전체를 남긴다. (기존 동작 유지)
  if (days && !time) {
    const split = days.match(/^(.*?)\s*((?:오전|오후)?\s*\d{1,2}\s*(?::|시)\s*.*)$/)
    if (split && looksLikeVisitValue(split[1])) {
      return { days: tidy(split[1]), time: days }
    }
    return { days: '', time: days }
  }
  if (days && time) {
    const dayOnly = days.includes(time) ? days.replace(time, '').trim() : days
    return { days: looksLikeVisitValue(dayOnly) && !hasTimeText(dayOnly) ? dayOnly : '', time }
  }
  if (time) return { days: '', time }
  const solo = lines.find((l) => /(체험\s*가능|체험단\s*이용)/.test(l) && looksLikeVisitValue(l))
  return { days: '', time: solo ? tidy(solo) : '' }
}

function extractHours(lines) {
  // 체험단 방문 시간 라벨과 그 뒤 2줄은 영업시간 후보에서 통째로 뺀다.
  const visitLines = new Set()
  lines.forEach((line, i) => {
    if (!VISIT_LABEL.test(line)) return
    visitLines.add(i)
    visitLines.add(i + 1)
    visitLines.add(i + 2)
  })

  const withExtras = (startIndex, main) => {
    // 영업시간 줄 바로 뒤에 이어지는 브레이크타임·라스트오더도 한 줄로 붙인다.
    const extras = []
    for (let j = startIndex + 1; j < Math.min(startIndex + 4, lines.length); j++) {
      const next = tidy(lines[j])
      if (!next) continue
      if (!/(브레이크|휴게|라스트\s*오더|라스트오더|주문\s*마감)/.test(next)) break
      if (!hasTimeText(next)) break
      extras.push(next)
    }
    return [main, ...extras].join(' · ')
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (visitLines.has(i)) continue
    if (VISIT_LABEL.test(line)) continue // 체험단 방문 시간은 영업시간이 아니다
    if (!HOURS_LABEL.test(line)) continue
    const inline = valueAfter(line, HOURS_LABEL)
    if (looksLikeHoursValue(inline)) return withExtras(i, inline)
    for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
      const next = tidy(lines[j])
      if (!next) continue
      if (/^(■|□|▶|▷|※|★)/.test(next)) break
      if (looksLikeHoursValue(next)) return withExtras(j, next)
    }
  }
  // 라벨 없이 '매일 11:00~21:00' 처럼 적힌 줄
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (visitLines.has(i)) continue
    if (VISIT_LABEL.test(line)) continue
    if (/(체험|방문\s*가능|제외)/.test(line)) continue
    if (!hasTimeText(line)) continue
    if (/^(매일|매주|평일|주말|월|화|수|목|금|토|일)/.test(tidy(line)) && !/마감|신청|발표|체험\s*기간/.test(line)) {
      return withExtras(i, tidy(line))
    }
  }
  return ''
}

function extractHoliday(lines) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!HOLIDAY_LABEL.test(line)) continue
    const inline = valueAfter(line, HOLIDAY_LABEL)
    if (looksLikeHolidayValue(inline)) return inline
    for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
      const next = tidy(lines[j])
      if (!next) continue
      if (/^(■|□|▶|▷|※|★)/.test(next)) break
      if (looksLikeHolidayValue(next)) return next
      break
    }
  }
  const solo = lines.find(
    (l) => /(매주\s*[월화수목금토일]요일|연중무휴|매주\s*[월화수목금토일]\s*휴무)/.test(l) && !/체험|방문/
  )
  return solo ? tidy(solo) : ''
}

function extractParking(lines) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!PARKING_LABEL.test(line)) continue
    let inline = valueAfter(line, PARKING_LABEL)
    if (!inline) {
      const next = i + 1 < lines.length ? tidy(lines[i + 1]) : ''
      if (next && !/^(■|□|▶|▷|※|★)/.test(next) && next.length <= 40) inline = next
    }
    if (inline && !/^(안내|정보|여부|가능\s*여부)$/.test(inline)) {
      if (/^(가능|불가|유료|무료)$/.test(inline)) return `주차 ${inline}`
      if (/주차/.test(line) && line.length <= 40 && !inline) return tidy(line)
      return inline
    }
    if (/주차/.test(line) && line.length >= 4 && line.length <= 40 && !/^(주차|주차\s*안내)$/.test(tidy(line))) {
      return tidy(line)
    }
  }
  return ''
}

function extractMenus(lines) {
  const out = []
  const priceRe = /\d{1,3}(?:,\d{3})*\s*원/
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!MENU_LABEL.test(line) && !priceRe.test(line)) continue
    if (/^(총\s*)?(제공\s*내역|제공\s*금액|이용\s*요금|체험\s*가격)/.test(line)) continue
    const inline = MENU_LABEL.test(line) ? valueAfter(line, MENU_LABEL) : tidy(line)
    const push = (v) => {
      const item = tidy(v)
      if (item && priceRe.test(item) && item.length <= 40) out.push(item)
    }
    if (priceRe.test(inline)) push(inline)
    if (MENU_LABEL.test(line)) {
      for (let j = i + 1; j < Math.min(i + 14, lines.length); j++) {
        const next = lines[j]
        if (/^(■|□|▶|▷|※|★|영업|주차|전화|주소|리뷰|예약|편의)/.test(next)) break
        if (priceRe.test(next)) push(next)
        else if (out.length && !/^[-•·]/.test(next)) break
      }
    }
  }
  return dedupe(out).slice(0, 14)
}


// '예약 : 당일 예약 및 방문 가능' / 줄 전체가 '당일 예약 및 방문 가능'
function extractReservation(lines) {
  for (let i = 0; i < lines.length; i++) {
    const line = tidy(lines[i])
    if (!line) continue
    if (!/예약/.test(line)) continue
    if (line.length <= 40 && /(당일\s*예약|예약\s*(?:가능|불가|필수)|전화\s*예약|네이버\s*예약)/.test(line)) {
      return line
    }
    const inline = valueAfter(line, /예약\s*(?:안내|방법|문의)?\s*[:：]?/)
    if (inline && /(가능|불가|필수|당일|전화|네이버|온라인|카톡)/.test(inline) && inline.length <= 40) return inline
  }
  return ''
}

// 안내문에 붙은 매장 소개 문단 ('현실판 배그 … 105평 경기장 …')
function extractIntro(lines) {
  const noise =
    /(복사|http|www\.|@|공정위|이미지|첨부|필수|키워드|해시태그|\d{2,3}-\d{3,4}-\d{4})/
  const guide = /(리뷰어가|STEP\s*\d|마감일까지|광고주와|신청\s*전|당첨\s*후|취소\s*횟수|주의\s*사항|부탁드려요|안내\s*드립니다)/
  const scored = []
  lines.forEach((line) => {
    const t = tidy(line)
    if (t.length < 30 || t.length > 260) return
    if (noise.test(t) || guide.test(t)) return
    if (/^(\[|■|□|▶|▷|-)/.test(t)) return
    if (/제공받아\s*작성|경제적\s*이해관계/.test(t)) return
    let score = 0
    if (/(\d{1,4}\s*평|\d{1,3}\s*인|\d{1,3}\s*명|대관|수용|규모)/.test(t)) score += 3
    if (/(게임|경기장|서바이벌|체험|공간|시설|프로그램|메뉴|서비스)/.test(t)) score += 1
    if (/[!☆]/.test(t)) score += 1
    if (score > 0) scored.push({ t, score })
  })
  scored.sort((a, b) => b.score - a.score || b.t.length - a.t.length)
  return scored.length ? scored[0].t.slice(0, 240) : ''
}

function extractAddress(lines) {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!/(방문\s*주소|매장\s*주소|가게\s*주소|주소|위치|장소)/.test(line)) continue
    const inline = valueAfter(line, /(방문\s*주소|매장\s*주소|가게\s*주소|주소|위치|장소)\s*[:：]?/)
    if (inline && inline.length >= 4 && !/^(안내|확인\s*필요|첨부)$/.test(inline)) return inline
    if (i + 1 < lines.length) {
      const next = tidy(lines[i + 1])
      if (looksLikeAddress(next)) return next
    }
  }
  const hit = lines.find((l) => looksLikeAddress(l))
  return hit ? tidy(hit) : ''
}

/* ------------------------------------------------------------------
 * 네이버 플레이스 복붙 파서
 * ------------------------------------------------------------------ */
const PLACE_CATEGORY_RE =
  /(한식|일식|중식|양식|분식|카페|디저트|베이커리|술집|호프|고기|국밥|횟집|파티룸|펜션|숙소|글램핑|미용실|네일|피부관리|왁싱)/

const isNoiseLine = (t) =>
  !t ||
  /^(리뷰|별점|평점|사진|지도|길찾기|공유|저장|전화|홈페이지|예약|영업\s*중|영업\s*종료|브레이크타임|라스트오더|오늘|어제|메뉴|정보|편의|주차|참고|더보기|\d+(\.\d+)?)$/.test(
    t
  ) ||
  /^(리뷰\s*\d|평점\s*[\d.]+|[\d,]+\s*명\s*리뷰)/.test(t)

export function parsePlacePaste(text) {
  const raw = String(text || '').replace(/\r\n?/g, '\n')
  const lines = raw
    .split('\n')
    .flatMap((l) => l.split('\t'))
    .map((l) => tidy(l))
    .filter(Boolean)

  const fields = { ...emptyBusiness(), name: '', category: '' }

  // 1) 상호 — 첫 줄 중 상호로 볼 수 있는 줄
  const nameLine = lines.find(
    (l) =>
      l.length <= 40 &&
      !isNoiseLine(l) &&
      !findPhone(l) &&
      !hasTimeText(l) &&
      !looksLikeAddress(l) &&
      // '파티룸'처럼 업종명만 있는 줄은 상호가 아니다 (상호 안에 업종어가 들어가는 건 허용)
      !(PLACE_CATEGORY_RE.test(l) && l.length <= 10 && !/\s/.test(l)) &&
      !/[:：]/.test(l) &&
      !/#/.test(l) &&
      !/(매주|요일|휴무|영업|주차|메뉴|가격|예약|문의|가능$)/.test(l)
  )
  fields.name = nameLine || ''

  // 2) 주소
  fields.address = extractAddress(lines)

  // 3) 전화
  fields.phone = findPhone(withoutManager(raw))

  // 4) 영업시간
  fields.hours = extractHours(lines)

  // 5) 휴무
  fields.holiday = extractHoliday(lines)

  // 6) 주차
  fields.parking = extractParking(lines)

  // 7) 메뉴·가격
  fields.menus = extractMenus(lines).join(' · ')

  // 8) 업종 힌트
  const catLine = lines.find((l) => PLACE_CATEGORY_RE.test(l) && l.length <= 40 && !/\d{1,2}:\d{2}/.test(l))
  fields.category = catLine || ''

  const filled = ['name', 'address', 'phone', 'hours', 'holiday', 'parking', 'menus'].filter((k) => fields[k])
  return {
    fields,
    found: filled,
    count: filled.length,
    industry: guessIndustry([raw, fields.category].filter(Boolean).join('\n')),
  }
}


/* ------------------------------------------------------------------
 * 체험단 안내문 파서
 * ------------------------------------------------------------------ */

export function parseNotice(text, year = new Date().getFullYear()) {
  const raw = String(text || '').replace(/\r\n?/g, '\n')
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)

  const conditions = emptyConditions()

  // 업체명
  let businessName = ''
  const headMatch = (lines[0] || '').match(/^\[[^\]]+\]\s*(.+)$/)
  if (headMatch && !/(체험단|모집)/.test(headMatch[1])) businessName = tidy(headMatch[1])
  const nameLine = firstLineWith(lines, /(업체명|상호명|상호|가게명|매장명|업체\s*정보)/)
  if (!businessName && nameLine && /(업체명|상호명|상호|가게명|매장명)/.test(nameLine)) {
    businessName = valueAfter(nameLine, /(업체명|상호명|상호|가게명|매장명|업체\s*정보)\s*[:：]?/)
  }
  if (!businessName) {
    const titleLine = lines.find((l) => /체험단|모집/.test(l))
    if (titleLine) {
      businessName = titleLine
        .replace(/\[[^\]]*\]/g, '')
        .replace(/체험단|모집|후기|리뷰/g, '')
        .replace(/[-–—|·]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    }
  }

  // 제공 내역 ('/물품' 같은 카테고리 구분선은 무시하고 다음 줄 읽기)
  let provide = ''
  const provideLabelRe = /(제공\s*내역|제공내역|제공\s*내용|제공\s*서비스|제공\s*품목|제공\s*물품)/
  for (let i = 0; i < lines.length; i++) {
    if (!provideLabelRe.test(lines[i])) continue
    if (/^(방문형|배송형|기자단)\s*\/\s*물품/.test(lines[i])) continue
    const inline = valueAfter(lines[i], /(제공\s*내역|제공내역|제공\s*내용|제공\s*서비스|제공\s*품목|제공\s*물품)\s*[:：]?/)
    if (inline && !/^\/?\s*(물품|서비스|방문형|배송형)\s*$/.test(inline)) {
      provide = inline
      break
    }
    if (i + 1 < lines.length) {
      const next = tidy(lines[i + 1])
      if (next && !/^[■□▶▷※★\-–—]/.test(next)) {
        provide = next
        break
      }
    }
  }

  if (/^시간\s*(\d+\s*시간)/.test(provide)) provide = provide.replace(/^시간\s*(\d+\s*시간)/, '$1 이용')

  // 마감일 (라벨 다음 줄에 날짜가 떨어져 있거나 '~' 범위로 적힌 경우 모두 처리)
  let deadline = ''
  const deadlineLabelRe = /(리뷰\s*마감|작성\s*마감|등록\s*마감|마감일|마감)/
  for (let i = 0; i < lines.length; i++) {
    if (!deadlineLabelRe.test(lines[i])) continue
    deadline = lastDateIn(lines[i], year)
    if (!deadline && i + 1 < lines.length) deadline = lastDateIn(lines[i + 1], year)
    if (!deadline && i + 2 < lines.length && !/신청|발표/.test(lines[i + 1])) {
      deadline = lastDateIn(lines[i + 2], year)
    }
    if (deadline) break
  }
  if (!deadline) {
    for (let i = 0; i < lines.length; i++) {
      if (!/(체험\s*가능\s*기간|체험\s*기간|체험기간)/.test(lines[i])) continue
      deadline = lastDateIn(lines[i], year) || (i + 1 < lines.length ? lastDateIn(lines[i + 1], year) : '')
      if (deadline) break
    }
  }
  if (!deadline) {
    for (const line of lines) {
      if (/신청|발표/.test(line)) continue
      deadline = lastDateIn(line, year)
      if (deadline) break
    }
  }

  // 방문 주소
  const place = extractAddress(lines)

  // 체험 기간
  let visitWindow = ''
  {
    const winRe = /(체험\s*가능\s*기간|체험\s*기간|체험기간|이용\s*기간|방문\s*기간|체험단\s*기간)/
    for (let i = 0; i < lines.length && !visitWindow; i++) {
      if (!winRe.test(lines[i])) continue
      const cand = [lines[i], lines[i + 1] || ''].find((l) => allDatesIn(l, year).length)
      if (cand) {
        const ds = allDatesIn(cand, year)
        visitWindow = ds.length > 1 ? ds[0] + ' ~ ' + ds[ds.length - 1] : ds[0]
      }
    }
  }

  // 필수 키워드 ('키워드 정보' / '필수 키워드' 라벨만 매칭, '블로그 · 키워드' 제외)
  const keywords = collectList(
    lines,
    /(?:^|[\s■□▶▷※★])(필수\s*키워드|필수키워드|필수\s*검색어|키워드\s*정보)\s*[:：]?/
  )

  // 해시태그
  const hashtags = dedupe(
    (raw.match(/#[^\s#,.、()<>"'“”]+/g) || []).map((t) => t.replace(/[)\]}]+$/, ''))
  )

  // 숫자 조건
  const minCharsMatch =
    raw.match(/([0-9][0-9,]{2,})\s*자\s*(이상|이상으로|정도|내외)/) ||
    raw.match(/글자\s*수[^0-9\n]{0,12}([0-9][0-9,]{2,})/) ||
    raw.match(/([0-9][0-9,]{2,})\s*자/)
  const minChars = minCharsMatch ? Number(minCharsMatch[1].replace(/,/g, '')) : null

  const photoMatch =
    raw.match(/사진[^\n]{0,12}?([0-9]{1,3})\s*장/) ||
    raw.match(/([0-9]{1,3})\s*장\s*(이상|첨부)/)
  const photoMin = photoMatch ? Number(photoMatch[1]) : null

  const needVideo = /(동영상|영상|GIF|움짤)/i.test(raw)
    ? lines.some((line) => isVideoOnlyLine(line)) ||
      /(동영상|영상|GIF|움짤)[^\n]{0,25}(첨부|포함|이상|필수|업로드|1\s*개)/i.test(raw) ||
      /(첨부|포함|이상|필수|업로드)[^\n]{0,15}(동영상|영상|GIF|움짤)/i.test(raw)
    : null

  const needMap = /(네이버\s*지도|지도)/.test(raw)
    ? /(네이버\s*지도|지도)\s*(첨부|삽입|표시|필수|넣)/.test(raw) || /지도[^\n]{0,10}첨부/.test(raw)
    : null

  const needFairTrade = /(공정위|공정거래위원회|경제적\s*이해관계|제공받아\s*작성|서비스\s*를?\s*제공\s*받아)/.test(
    raw
  )
  const needReceipt = /영수증\s*리뷰/.test(raw) ? true : null

  // 모집처 — 디너의여왕은 배너를 '코드복사' 링크로 넣어야 자동 검수를 통과한다.
  const platform = /디너의\s*여왕/.test(raw)
    ? '디너의여왕'
    : /리뷰노트|reviewnote\.co\.kr/i.test(raw)
    ? '리뷰노트'
    : ''
  const needBanner =
    platform === '디너의여왕' || /배너\s*(?:삽입|등록|첨부|이미지|필수)/.test(raw) ? true : null
  const aiBanned =
    /(AI|에이아이|챗\s*GPT|챗GPT|GPT|인공지능)[^\n]{0,25}(금지|불가|안\s*됨|하지\s*마|절대)/i.test(raw) ||
    /(금지|불가|하지\s*마)[^\n]{0,12}(AI|GPT)/i.test(raw)

  const cautionLines = lines.filter(
    (line) =>
      /(금지|주의|유의|공개|모자이크|직접 찍|비용|취소)/.test(line) &&
      !/복사$/.test(line) &&
      !/^[■□▶▷]/.test(line) &&
      !/필수\s*키워드/.test(line) &&
      line.length < 90
  )

  // 매장 정보
  const address = extractAddress(lines) || place
  // 담당자 연락처만 적힌 안내문(방문형 체험단)은 그 번호를 매장 문의처로 쓴다.
  // (광고대행사 번호를 가게 번호로 쓰지 않으려고 withoutManager 를 먼저 보되, 없으면 담당자 번호를 쓴다)
  const phone = findPhone(withoutManager(raw)) || findPhone(raw)
  const hours = extractHours(lines)
  const holiday = extractHoliday(lines)
  const parking = extractParking(lines)
  const { days: visitDays, time: visitTime } = extractVisitTime(lines)
  const reservation = extractReservation(lines)
  const intro = extractIntro(lines)
  // 제공 내역 줄에 가격만 있어 메뉴로 잘못 잡히는 것을 막는다. (예: '1인2게임.3명까지(42,000원)')
  const menus = extractMenus(lines)
    .filter((m) => {
      const item = String(m || '').trim()
      if (!item) return false
      if (!provide) return true
      return !(provide.includes(item) || item.includes(provide) || provide.replace(/\s/g, '').includes(item.replace(/\s/g, '')))
    })
    .join(' · ')
  const ownerRequests = extractOwnerRequests(lines).join(' / ')

  Object.assign(conditions, {
    keywords,
    hashtags,
    minChars,
    photoMin,
    needVideo: needVideo === null ? null : Boolean(needVideo),
    needMap: needMap === null ? null : Boolean(needMap),
    needFairTrade,
    needReceipt,
    needBanner,
    platform,
    aiBanned: aiBanned || null,
    deadline,
    provide,
    place,
    visitWindow,
    visitDays,
    visitTime,
    reservation,
    intro,
    ownerRequests,
    cautions: dedupe(cautionLines).slice(0, 6).join(' / '),
  })

  const values = {
    businessName,
    provide,
    deadline,
    keywords,
    minChars,
    photoMin,
    hashtags,
    needVideo,
    needMap,
    needFairTrade,
    needReceipt,
    needBanner,
    platform,
    aiBanned,
    place,
    visitWindow,
    visitDays,
    visitTime,
    reservation,
    intro,
    ownerRequests,
    address,
    phone,
    hours,
    holiday,
    parking,
    menus,
  }

  const fields = FIELDS.map(([key, label]) => {
    const v = values[key]
    const ok = Array.isArray(v) ? v.length > 0 : v !== null && v !== '' && v !== undefined && v !== false
    return { key, label, ok }
  })

  return {
    businessName,
    business: { name: businessName, address, phone, hours, holiday, parking, menus },
    conditions,
    fields,
    recognized: fields.filter((f) => f.ok).length,
    total: fields.length,
    industry: guessIndustry(raw),
  }
}

export function guessIndustry(text) {
  const t = String(text || '')
  if (/(레이저\s*아레나|서바이벌|생존게임|방탈출|보드게임|클라이밍|볼링|당구|스크린골프|스크린\s*골프|VR|브이알|오락|놀거리|놀\s*거리|체험관|테마파크|트램폴린|키즈카페|사격|양궁|PC방|만화카페)/i.test(t))
    return 'activity'
  if (/(파티룸|숙소|펜션|글램핑|호텔|리조트|스테이)/.test(t)) return 'party'
  if (/(미용실|헤어|네일|피부|속눈썹|왁싱|에스테틱|두피|헤드스파|탈모|마사지|스파|관리실)/.test(t)) return 'beauty'
  if (
    /(맛집|식당|카페|디저트|베이커리|국수|추어탕|칼국수|고기|횟집|분식|파티룸|물회|한식|일식|중식|양식|삼겹|갈비|구이|국밥|찌개|전골|돈까스|돈가스|초밥|족발|보쌈|곱창|막창|냉면|만두|김밥|떡볶이|치킨|식사권|식사|정육|반찬|죽|빵집)/.test(
      t
    )
  )
    return 'food'
  return 'product'
}
