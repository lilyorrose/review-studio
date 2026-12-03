import { emptyConditions } from './store.js'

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
  ['aiBanned', 'AI 리뷰 금지'],
  ['place', '방문 주소'],
  ['visitWindow', '체험 기간'],
]

const dedupe = (arr) => Array.from(new Set(arr.filter(Boolean)))

const tidy = (v) =>
  String(v || '')
    .replace(/^[\s:：\-–—•·*※★■□▶▷\[\]()~]+/, '')
    .replace(/\s+/g, ' ')
    .trim()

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
  const place = valueAtOrNext(
    lines,
    /(방문\s*주소|주소|장소|위치)\s*[:：]?/,
    /(방문\s*주소|주소|장소|위치)\s*[:：]?/
  )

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
    ? /^\s*(동영상|영상)(\s*(or|또는|\/)\s*GIF)?\s*$/im.test(raw) || /(동영상|영상|GIF|움짤)[^\n]{0,25}(첨부|포함|이상|필수|업로드|1개)/i.test(raw) ||
      /(첨부|포함|이상|필수|업로드)[^\n]{0,15}(동영상|영상|GIF|움짤)/i.test(raw)
    : null

  const needMap = /(네이버\s*지도|지도)/.test(raw)
    ? /(네이버\s*지도|지도)\s*(첨부|삽입|표시|필수|넣)/.test(raw) || /지도[^\n]{0,10}첨부/.test(raw)
    : null

  const needFairTrade = /(공정위|공정거래위원회|경제적\s*이해관계|제공받아\s*작성|서비스\s*를?\s*제공\s*받아)/.test(
    raw
  )
  const needReceipt = /영수증\s*리뷰/.test(raw) ? true : null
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

  Object.assign(conditions, {
    keywords,
    hashtags,
    minChars,
    photoMin,
    needVideo: needVideo === null ? null : Boolean(needVideo),
    needMap: needMap === null ? null : Boolean(needMap),
    needFairTrade,
    needReceipt,
    aiBanned: aiBanned || null,
    deadline,
    provide,
    place,
    visitWindow,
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
    aiBanned,
    place,
    visitWindow,
  }

  const fields = FIELDS.map(([key, label]) => {
    const v = values[key]
    const ok = Array.isArray(v) ? v.length > 0 : v !== null && v !== '' && v !== undefined && v !== false
    return { key, label, ok }
  })

  return {
    businessName,
    conditions,
    fields,
    recognized: fields.filter((f) => f.ok).length,
    total: fields.length,
    industry: guessIndustry(raw),
  }
}

export function guessIndustry(text) {
  const t = String(text || '')
  if (/(파티룸|숙소|펜션|글램핑|호텔|리조트|스테이)/.test(t)) return 'party'
  if (/(미용실|헤어|네일|피부|속눈썹|왁싱|에스테틱)/.test(t)) return 'beauty'
  if (/(맛집|식당|카페|디저트|베이커리|국수|추어탕|칼국수|고기|횟집|분식|파티룸)/.test(t)) return 'food'
  return 'product'
}
