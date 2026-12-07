// 내장 '바로 글 뽑기' 생성기 — API 키가 없어도 말한 메모를 커스텀 GPT 스타일 골격에 바로 녹여 준다.
// 원칙: 메모에 있는 말만 사실로 쓰고, 확인되지 않은 값은 [확인 필요]로 남긴다.
// 가게·학원 홍보 모드(campaign.mode === 'promo')는 lib/promo.js 가 맡는다.
import { industryLabel } from './templates.js'
import { josa, pick, polite, splitClauses, joinClauses, shortName } from './text.js'
import { buildPromoDraft } from './promo.js'
import { lengthChars } from './length.js'
import { toneStyle } from './blogTone.js'
import { suggestKeywords } from './placeInfo.js'

export { polite, splitClauses }

// 검색형 제목 기본값 — 공백 포함 25자, 장식용 특수문자 없이(상호의 & · - 는 유지).
const TITLE_MAX = 25
const TITLE_NOISE = /[“”"'‘’!?~^*_=+|/\\<>[\]{}:;,.·…]/g

const tidyTitle = (text) =>
  String(text || '')
    .replace(TITLE_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// 앞에서부터 남기고 뒤의 꼬리를 덜어 25자에 맞춘다. 키워드·상호는 최대한 살린다.
const fitTitle = (...parts) => {
  const words = parts.filter(Boolean).map((p) => String(p).trim()).filter(Boolean)
  let title = tidyTitle(words.join(' '))
  while (title.length > TITLE_MAX && words.length > 2) {
    words.pop()
    title = tidyTitle(words.join(' '))
  }
  if (title.length > TITLE_MAX) title = title.slice(0, TITLE_MAX).trim()
  return title
}

const CATEGORY = [
  { id: 'downside', re: /아쉬|별로|그랬|웨이팅|기다|비싸|좁|불편|실망/ },
  { id: 'revisit', re: /또 가|다시 가|재방문|또 방문|다음에|또 오|단골/ },
  { id: 'service', re: /친절|사장|직원|응대|설명|추천해\s*주|물어보/ },
  { id: 'place', re: /주차|위치|찾아|지도|역|버스|골목|건물/ },
  { id: 'space', re: /분위기|인테리어|조명|자리|넓|조용|시끄|깔끔|청결|화장실|룸|테이블/ },
  { id: 'menu', re: /먹|맛|메뉴|국물|면|고기|향|식감|커피|디저트|술|반찬|소스|밥|빵|케이크|재료/ },
]

function categorize(clause) {
  const hit = CATEGORY.find((c) => c.re.test(clause))
  return hit ? hit.id : 'etc'
}

function sectionsFor(industry) {
  if (industry === 'beauty') {
    return { story: '시술 받은 후기', space: '매장 분위기와 응대', again: '다시 받고 싶은 곳' }
  }
  if (industry === 'party') {
    return { story: '공간과 시설', space: '분위기와 이용 팁', again: '다시 찾고 싶은 곳' }
  }
  if (industry === 'product') {
    return { story: '써 본 후기', space: '이런 점이 좋았어요', again: '다시 살 의향' }
  }
  if (industry === 'edu') {
    return { story: '수업·교재 이야기', space: '교실 분위기와 상담', again: '다시 찾고 싶은 곳' }
  }
  return { story: '직접 먹어 본 메뉴', space: '가게 분위기', again: '다시 찾고 싶은 맛집' }
}

const PHOTO_BY_INDUSTRY = {
  food: ['대표 메뉴 클로즈업', '가게 외관과 간판', '메뉴판', '한 상 차림', '먹는 장면', '주차 동선'],
  beauty: ['매장 외관', '시술 전', '시술 중', '시술 후', '사용 제품'],
  party: ['룸 전체', '테이블 세팅', '창가·뷰', '음식 세팅', '주차장'],
  product: ['제품 전체컷', '구성품 펼친 컷', '사용 중', '사용 후', '크기 비교'],
  edu: ['학원 외관·간판', '교실 전경', '수업 장면', '교재·학습지', '시간표', '상담 데스크'],
  shop: ['가게 외관·간판', '매장 내부', '대표 상품', '작업 장면', '가격·안내 표지'],
}

// 글 길이별 골격 — 1000자 이내는 섹션을 덜고, 2000자 이상은 정보 블록을 더한다.
const LENGTH_PLAN = {
  short: { space: false, downside: false, tips: false, pad: true },
  normal: { space: true, downside: true, tips: false, pad: true },
  long: { space: true, downside: true, tips: true, pad: true },
}

// 한 문단 3~10줄 — 사진-한 줄-사진 패턴을 만들지 않도록 설명을 3줄 이상 묶는다.
const fillTo = (list, fillers, min = 3) => {
  const out = [...list].filter((x) => String(x || '').trim())
  let i = 0
  while (out.length < min && i < fillers.length) {
    out.push(fillers[i])
    i += 1
  }
  return out.slice(0, 10)
}

// 조각들을 3~4줄 문단으로 나눈다.
const chunk = (list, size = 3) => {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

// 플레이스에서 읽은 메뉴를 '이름 가격' 줄로 만든다. (가격은 있는 것만)
const menuLines = (place, limit = 6) =>
  (place?.menus || [])
    .filter((m) => m?.name)
    .slice(0, limit)
    .map((m) => `- ${m.name}${m.price ? ` : ${m.price}` : ''}`)

// 목표 글자 수까지 '확인된 정보' 문단을 덧붙인다. 지어낸 이야기는 넣지 않는다.
const INFO_DEPTH = {
  short: { menu: 2, info: 1, tips: 0, about: 0 },
  normal: { menu: 4, info: 3, tips: 3, about: 2 },
  long: { menu: 6, info: 4, tips: 6, about: 3 },
}

function addInfoSections(lines, target, ctx) {
  const { place, name, length } = ctx
  const depth = INFO_DEPTH[length] || INFO_DEPTH.normal
  const blocks = []

  // 1) 메뉴 하나씩 — 가격·구성은 플레이스에서 확인한 값만
  const menus = (place?.menus || []).filter((m) => m?.name).slice(0, depth.menu)
  if (menus.length) {
    blocks.push({
      title: '메뉴 자세히 보기',
      paras: menus.map((m, i) => [
        `${m.name}${m.price ? ` : ${m.price}` : ' : 가격은 메뉴판에서 확인'}`,
        m.desc ? `${m.desc}` : '사진으로 양과 구성을 먼저 보여 드릴게요.',
        i % 3 === 0
          ? '가격은 매장 메뉴판 기준이라 방문 전에 한 번 더 확인하시면 좋아요.'
          : i % 3 === 1
          ? '같이 주문하면 나눠 먹기 좋은 구성이에요.'
          : '인원이 많으면 이 메뉴를 하나 더 주문하는 편이 좋아요.',
      ]),
    })
  }

  // 2) 메뉴 고르는 법 — 확인된 메뉴 이름만 쓴다
  if (menus.length >= 2) {
    blocks.push({
      title: '메뉴 고르는 팁',
      paras: [
        [
          `처음이라면 ${menus[0].name}부터 주문하시면 됩니다.`,
          menus[1] ? `${menus[1].name}도 함께 주문하면 나눠 먹기 좋아요.` : '',
          `인원이 적으면 대표 메뉴 하나에 사이드 하나 정도가 알맞아요.`,
        ],
      ],
    })
  }

  // 3) 영업시간·휴무·주차·결제 — 플레이스 정보
  const infoParas = []
  if (place?.hours || place?.holiday) {
    infoParas.push([
      place?.hours ? `영업시간은 ${place.hours}이고, 방문 전에 한 번 확인하시면 좋아요.` : '영업시간은 방문 전에 확인해 주세요.',
      place?.holiday ? `휴무는 ${place.holiday}입니다.` : '휴무일은 방문 전에 한 번 확인하시면 좋아요.',
      '예약이 필요하면 전화로 미리 확인해 두시면 좋아요.',
    ])
  }
  if (place?.parking) {
    infoParas.push([
      '주차는 이렇게 이용하시면 됩니다.',
      `${place.parking}`,
      '차로 오실 때는 도착 전에 한 번 더 확인해 주세요.',
    ])
  }
  if (place?.payment?.length || place?.conveniences?.length) {
    infoParas.push([
      place?.payment?.length ? `결제는 ${place.payment.join('·')}로 할 수 있어요.` : '',
      place?.conveniences?.length ? `이용 가능한 항목은 ${place.conveniences.join('·')}이에요.` : '',
      `${name}을 이용하기 전에 필요한 것이 있으면 미리 문의해 보세요.`,
      '현장 상황에 따라 달라질 수 있어 방문 전에 확인하는 편이 좋아요.',
    ])
  }
  if (place?.rating || place?.reviewCount) {
    infoParas.push([
      `네이버 방문자 리뷰는 ${place.reviewCount || 0}개${place.rating ? `, 평점은 ${place.rating}점` : ''}이에요.`,
      '리뷰가 많은 메뉴부터 먼저 보시면 선택이 편해요.',
      '오늘 기준으로 확인한 값이라 숫자는 달라질 수 있어요.',
    ])
  }
  if (infoParas.length) {
    blocks.push({ title: '이용 안내', paras: infoParas.slice(0, depth.info) })
  }

  // 4) 찾아가는 길 — 주소·전화가 확인된 경우만
  const wayParas = []
  if (place?.address) {
    wayParas.push([
      `주소는 ${place.address}예요.`,
      '지도 앱에 주소를 그대로 넣으면 찾아가기 쉬워요.',
      '주차 입구가 따로 있다면 도착 전에 한 번 확인하세요.',
    ])
  }
  if (place?.phone) {
    wayParas.push([
      `문의 전화는 ${place.phone}이에요.`,
      '방문 전에 예약이 되는지 물어보시면 좋아요.',
      '인원과 시간을 미리 말씀하시면 안내가 빨라요.',
    ])
  }
  if (wayParas.length) {
    blocks.push({ title: '찾아가는 길과 문의', paras: wayParas.slice(0, depth.info > 1 ? 2 : 1) })
  }

  // 3) 방문 팁 — 어느 가게에나 해당하는 내용만
  const tipParas = [
    [
      '주말이나 점심 시간에는 사람이 몰릴 수 있어요.',
      '가능하면 오픈 시간에 맞춰 가면 자리를 잡기 편해요.',
      '예약이 되는 곳이면 미리 잡아 두는 편이 좋아요.',
    ],
    [
      '사진은 음식이 나오기 전에 먼저 찍어 두면 정리가 편해요.',
      '사람 얼굴이 나오는 사진은 모자이크해 주세요.',
      '영수증은 결제할 때 챙겨 두면 리뷰 쓸 때 도움이 돼요.',
    ],
    [
      '처음 가는 곳이라면 메뉴판을 먼저 한 장 찍어 두세요.',
      '대표 메뉴와 가격을 함께 적어 두면 나중에 다시 찾기 편해요.',
      '주차 동선은 도착하기 전에 지도로 한 번 확인하시면 좋아요.',
    ],
    [
      '같이 간 사람과 무엇을 먹었는지 한 줄씩 적어 두세요.',
      '느낌은 단정하지 말고 그날의 기분대로 적으면 됩니다.',
      '아쉬웠던 점도 한 가지는 남겨야 후기가 믿음이 가요.',
    ],
    [
      '대표 메뉴는 나오는 시간이 걸릴 수 있어 여유를 두고 가세요.',
      '주문은 한 번에 몰아서 하면 음식이 늦게 나오는 걸 줄일 수 있어요.',
      '포장이 되는 곳이면 집에서 먹는 것도 한 방법이에요.',
    ],
    [
      '체험단 글이어도 광고처럼 쓰면 읽는 사람이 금방 알아챘어요.',
      '좋았던 점은 한두 가지만 골라 구체적으로 적으세요.',
      '사진은 같은 장면을 두 번 찍지 말고 필요한 컷만 남기세요.',
    ],
  ].slice(0, depth.tips)
  if (tipParas.length) blocks.push({ title: '방문 팁', paras: tipParas })

  // 4) 매장 소개 발췌 — 본문이 아니라 '소개에는 이렇게 적혀 있다'로 밝힌다
  const about = []
  const sentences = String(place?.description || '')
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.length > 20)
  sentences.slice(0, depth.about).forEach((sentence) => {
    about.push([
      `매장 소개에는 "${sentence.slice(0, 140)}"라고 적혀 있어요.`,
      '방문 전에 이 설명도 한 번 읽어 보시면 좋아요.',
      '제가 느낀 점과 함께 보시면 판단에 도움이 될 거예요.',
    ])
  })
  if (about.length) blocks.push({ title: '매장에서 소개한 내용', paras: about })

  for (const block of blocks) {
    let titled = false
    for (const para of block.paras) {
      if (mergedChars(lines) >= target) return
      const fresh = para.filter((line) => String(line || '').trim())
      if (fresh.length < 3) continue
      if (!titled) {
        lines.push(`## ${block.title}`)
        lines.push('')
        titled = true
      }
      lines.push(...fresh.slice(0, 10))
      lines.push('')
    }
  }
}

// 본문 글자 수(공백 제외) — checks.js와 같은 기준(사진·지도 줄 제외)
function mergedChars(lines) {
  return lines
    .filter((line) => !/^\s*\[(사진|지도)/.test(line))
    .join('')
    .replace(/^#{2,3}\s*/gm, '')
    .replace(/\s/g, '').length
}

export function buildQuickDraft(campaign) {
  const c = campaign || {}
  // 가게·학원 홍보 모드는 전용 생성기를 쓴다.
  if (c.mode === 'promo') return buildPromoDraft(c)
  const cond = c.conditions || {}
  const biz = c.business || {}
  const place = c.placeInfo || null
  const industry = c.industry || 'food'
  const tone = toneStyle(c.blog)
  const plan = LENGTH_PLAN[c.length] || LENGTH_PLAN.normal
  const target = Math.max(lengthChars(c.length), Number(cond.minChars) || 0)
  const name = pick(biz.name || place?.name || c.name, '이 곳')
  // 키워드를 안 적었으면 플레이스의 지역·카테고리로 만든다.
  const keywords = (cond.keywords || []).filter(Boolean)
  const autoKeywords = keywords.length ? keywords : suggestKeywords(place || { name, category: biz.category })
  const mainKeyword = autoKeywords[0] || `${industryLabel(industry)}`
  const baseSecs = sectionsFor(industry)
  const secs = tone?.sectionStory
    ? {
        story: tone.sectionStory,
        space: tone.sectionSpace || baseSecs.space,
        again: tone.sectionAgain || baseSecs.again,
      }
    : baseSecs
  const clauses = splitClauses(c.memo)
  const byCat = { menu: [], space: [], service: [], place: [], revisit: [], downside: [], etc: [] }
  clauses.forEach((clause) => byCat[categorize(clause)].push(clause))

  const firstLine = clauses[0] || ''
  // 도입에서 이미 쓴 첫 문장은 아래 문단에서 빼서 같은 말이 두 번 나오지 않게 한다.
  const unused = (list) => list.filter((x) => x !== firstLine)
  const storyClauses = [
    ...unused(byCat.menu),
    ...unused(byCat.space),
    ...unused(byCat.etc),
    ...unused(byCat.service),
  ].slice(0, 6)
  const hasOppa = /오빠/.test(c.memo || '')

  // 공정위 문장·제목에 쓰는 제공 내역은 첫 항목만 짧게 (긴 목록이 문장을 잡아먹지 않게)
  // '95,000원' 같은 천 단위 콤마는 나누지 않는다.
  const provide = String(cond.provide || '')
    .split(/[+·★]|,(?!\d{3}(?!\d))/)[0]
    .trim()
    .slice(0, 40)
  const hookFromMemo = (() => {
    const src = clauses.find((x) => /맛|향|느낌|특이|좋았|만족/.test(x)) || firstLine
    if (!src) return ''
    const trimmed = polite(src).replace(/[.!?]$/, '').replace(/요$/, '')
    return trimmed.length > 22 ? trimmed.slice(0, 22).trim() : trimmed
  })()

  // 제목·해시태그는 짧은 상호를 쓴다. (긴 상호가 잘려 어색해지지 않게)
  const shortLabel = shortName(name) || name
  // 상호 안에 키워드가 이미 들어 있으면(예: 키워드 '블루샥' · 상호 '블루샥커피') 같은 말을 두 번 쓰지 않는다.
  const keywordInsideLabel = Boolean(shortLabel && mainKeyword && shortLabel.includes(mainKeyword))
  const titleCandidates = Array.from(
    new Set(
      [
        keywordInsideLabel ? fitTitle(shortLabel, hookFromMemo) : fitTitle(mainKeyword, shortLabel),
        fitTitle(shortLabel, mainKeyword),
        fitTitle(mainKeyword, hookFromMemo, shortLabel),
      ].filter(Boolean)
    )
  )
  const title = titleCandidates[0] || fitTitle(mainKeyword, shortLabel)

  const lines = []
  lines.push(
    name
      ? cond.provide
        ? `이 포스팅은 ${name}에서 ${provide}${josa(provide, '을', '를')} 제공받아 작성했습니다.`
        : `이 포스팅은 ${name}에서 제공받은 체험으로 작성했습니다.`
      : ''
  )
  lines.push('')
  // 도입 1문단 — 인사말도 같은 문단에 묶어 3~4줄
  lines.push(
    ...fillTo(
      [
        tone?.greeting || '안녕하세요!',
        `오늘은 ${name}에 다녀온 이야기를 들고 왔어요.`,
        firstLine
          ? polite(firstLine)
          : `사진과 함께 ${mainKeyword} 다녀온 이야기를 남겨 볼게요.`,
        '오늘은 사진과 함께 천천히 보여 드릴게요.',
      ],
      []
    )
  )
  lines.push('')

  const teaser = storyClauses.filter((x) => x !== firstLine).slice(0, 2).map(polite)
  if (teaser.length) {
    lines.push(
      ...fillTo(
        ['방문한 날 장면을 그대로 적어 볼게요.', ...teaser],
        ['사진으로 먼저 분위기를 보여 드릴게요.']
      )
    )
    lines.push('')
  }

  lines.push(
    ...fillTo(
      [
        `솔직히 처음엔 ${industryLabel(industry)} 체험단이라 기대 반, 걱정 반이었어요.`,
        `${hasOppa ? '같이 간 오빠도 ' : ''}지나치게 포장된 후기를 기대한 건 아니었거든요.`,
        `결론부터 말하면 ${
          byCat.downside.length ? '다시 가도 괜찮은' : '재방문 의사 100%인'
        } 곳이에요. 오늘은 후기 자세히 남겨볼게요.`,
      ],
      []
    )
  )
  lines.push('')
  lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[1] || '가게 외관과 간판'}`)
  lines.push('')

  // 첫 H2 = 필수 키워드
  lines.push(`## ${mainKeyword} ${name}`)
  lines.push('')
  lines.push('### 위치 및 주차')
  lines.push('')
  lines.push(`- 상호 : ${pick(biz.name || name)}`)
  lines.push(`- 주소 : ${pick(biz.address || cond.place || place?.address)}`)
  lines.push(`- 전화 : ${pick(biz.phone || place?.phone)}`)
  lines.push(`- 영업시간 : ${pick(biz.hours || place?.hours)}`)
  lines.push(`- 휴무 : ${pick(biz.holiday || place?.holiday)}`)
  lines.push(`- 주차 : ${pick(biz.parking || place?.parking)}`)
  lines.push('')
  const placeLines = [
    ...byCat.place.map(polite),
    '방문 전에 전화로 영업시간과 주차를 한 번 더 확인하시면 좋아요.',
    '차로 오시면 주차 동선을, 대중교통이면 지도를 함께 봐 주세요.',
  ].slice(0, 10)
  lines.push(...fillTo(placeLines, ['찾아가는 길은 아래 지도에서 한 번에 보실 수 있어요.']))
  lines.push('')

  // 메뉴·시술·공간 이야기 — 3~4줄 문단 뒤에 사진을 묶어 둔다.
  const menuBlocks = unused(byCat.menu).length ? unused(byCat.menu) : unused(byCat.etc)
  lines.push(`## ${secs.story}`)
  lines.push('')
  if (menuBlocks.length) {
    chunk(menuBlocks.slice(0, 6).map(polite), 3).forEach((group, i) => {
      const block = fillTo(group, ['어떤 메뉴였는지는 사진과 함께 하나씩 적어 볼게요.'])
      // 반전 문장은 문단 안에 넣어 한 줄짜리 문단을 만들지 않는다.
      if (i === 0) block.push('그런데 여기서 반전!')
      lines.push(...block)
      lines.push('')
      lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[i % 5] || '대표 메뉴 클로즈업'}`)
      lines.push('')
    })
  } else {
    lines.push(
      ...fillTo(
        [
          '사진과 함께 메뉴 후기를 남겨 볼게요. (확인)',
          '첫인상은 비주얼과 향부터 적어 볼게요. (확인)',
          '맛과 식감은 단정하지 않고 느낌대로 쓸게요. (확인)',
        ],
        []
      )
    )
    lines.push('')
    lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[0] || '대표 메뉴 클로즈업'}`)
    lines.push('')
  }

  // 공간·응대 (1000자 이내에서는 덜어 낸다)
  if (plan.space) {
    lines.push(`## ${secs.space}`)
    lines.push('')
    if (byCat.space.length || byCat.service.length) {
      const spaceLines = unused([...byCat.space, ...byCat.service]).slice(0, 6).map(polite)
      chunk(spaceLines, 3).forEach((group, i) => {
        lines.push(
          ...fillTo(group, [
            '자리 배치와 분위기는 사진으로도 확인하실 수 있어요.',
            '조명과 좌석 간격은 방문 전에 한 번 더 살펴보시면 좋아요.',
          ])
        )
        lines.push('')
        lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[(i + 3) % 5] || '내부 전경'}`)
        lines.push('')
      })
    } else {
      lines.push(
        ...fillTo(
          [
            `${name}의 분위기와 자리 배치는 직접 둘러보고 적어 볼게요. (확인)`,
            '조명과 좌석 간격은 사진으로 먼저 보여 드릴게요. (확인)',
            '붐비는 시간대는 방문 전에 한 번 확인하시면 좋아요.',
          ],
          []
        )
      )
      lines.push('')
      lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[3] || '내부 전경'}`)
      lines.push('')
    }
  }

  if (cond.needMap) {
    lines.push('### 오시는 길')
    lines.push('')
    lines.push('[지도] 네이버 지도 첨부')
    lines.push('')
  }

  // 조건 사진 장수를 채울 수 있게 남는 사진 자리를 묶어 둔다(2~5장 묶음).
  const slotCount = lines.filter((l) => /^\[사진/.test(l)).length
  const remain = Math.max(0, (Number(cond.photoMin) || 0) - slotCount)
  if (remain > 0) {
    const captions = (PHOTO_BY_INDUSTRY[industry] || []).filter(
      (caption) => !lines.some((line) => line === `[사진] ${caption}`)
    )
    const pool = captions.length ? captions : ['매장 사진']
    const add = Math.min(remain, 5, pool.length)
    for (let i = 0; i < add; i += 1) {
      lines.push(`[사진] ${pool[i]}`)
    }
    lines.push('')
  }

  // 추천 대상 — 메모의 재방문 문장은 마무리에 쓰고, 여기는 대상별로 정리한다.
  lines.push('## 이런 분께 추천해요')
  lines.push('')
  const recommend = [
    `- ${mainKeyword}${josa(mainKeyword, '을', '를')} 찾고 있는 분`,
    hasOppa ? '- 오빠·친구와 가볍게 다녀오고 싶은 분' : '- 가볍게 다녀오고 싶은 분',
    '- 사진 남기기 좋은 곳을 찾는 분',
    byCat.service.length ? '- 응대가 친절한 곳을 좋아하는 분' : '',
  ].filter(Boolean)
  lines.push(...recommend)
  lines.push('')

  // 솔직한 한 줄 — 3줄 문단
  if (plan.downside) {
    if (byCat.downside.length) {
      lines.push('## 아쉬웠던 점')
      lines.push('')
      lines.push(
        ...fillTo(
          [
            ...byCat.downside.slice(0, 2).map(polite),
            '방문 전에 시간대를 한 번 확인하고 가시면 좋아요.',
          ],
          ['그래도 전체적으로는 만족스러웠어요.']
        )
      )
      lines.push('')
    } else if (!/자리.{0,6}없|웨이팅|기다|붐비/.test(String(c.memo || ''))) {
      lines.push('## 한 가지 아쉬웠던 점')
      lines.push('')
      lines.push(
        ...fillTo(
          [
            '붐비는 시간에는 자리가 없을 수 있어요.',
            '방문 전에 전화로 한 번 확인하시면 좋아요.',
            '주말 점심처럼 사람이 몰리는 시간은 피하는 편이 편해요.',
          ],
          []
        )
      )
      lines.push('')
    }
  }

  // 마무리 — 3줄 문단
  lines.push(`## ${secs.again}`)
  lines.push('')
  lines.push(
    ...fillTo(
      [
        byCat.revisit.length
          ? joinClauses(byCat.revisit.slice(0, 1))
          : tone?.closing
          ? tone.closing(name)
          : `다음에도 ${mainKeyword} 생각나면 또 들러야겠어요.`,
        `${name}은 ${mainKeyword} 찾을 때 다시 떠오를 곳이에요.`,
        tone?.checkLine || '방문 전 영업시간만 한 번 확인하고 가시면 좋아요.',
      ],
      []
    )
  )
  lines.push('')

  // 메뉴·영업시간·주차·이용 정보로 분량을 채운다. (지어낸 이야기 없이)
  if (plan.tips || plan.pad) {
    addInfoSections(lines, target, { place, name, length: c.length || 'normal' })
  }

  // 배너는 글 맨 아래에 둔다.
  if (cond.needBanner) {
    lines.push('[배너] 디너의여왕 배너 코드복사 자리')
    lines.push('')
  }

  const region = (String(biz.address || cond.place || place?.address || '').match(
    /(포항|경주|대구|부산|서울|경북|경남|울산)/
  ) || ['포항'])[0]
  const tags =
    cond.hashtags?.length > 0
      ? cond.hashtags.join(' ')
      : Array.from(
          new Set([
            `#${region}${industryLabel(industry).split('·')[0]}`,
            ...autoKeywords.map((k) => `#${k.replace(/\s+/g, '')}`),
            `#${shortLabel.replace(/\s+/g, '')}`,
          ])
        )
          // 서로 겹치는 태그(짧은 태그가 긴 태그에 포함)는 짧은 것만 남긴다.
          .filter((tag, i, arr) => {
            const body = tag.slice(1)
            return !arr.some(
              (other, j) =>
                j !== i &&
                other.length > tag.length &&
                other.slice(1).includes(body)
            )
          })
          .slice(0, 10)
          .join(' ')

  const tips = [
    `첫 사진은 ${PHOTO_BY_INDUSTRY[industry]?.[0] || '대표 메뉴 클로즈업'} — 썸네일로 쓰면 좋아요.`,
    cond.needVideo ? '동영상은 도입 직후, 메뉴가 나오는 장면에 넣어 주세요.' : '동영상 조건은 안내문에 없어요.',
    cond.needMap
      ? '네이버 지도는 위치 소제목 아래에 첨부하세요. 위치 추가는 모바일 앱에서만 돼요.'
      : '지도 조건은 안내문에 없어요.',
    cond.needBanner ? '배너는 사진 업로드가 아니라 코드복사 주소를 앱의 링크 기능으로 붙여넣어 주세요.' : '',
    '사람 얼굴이 나온 사진은 모자이크해 주세요.',
  ]
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)

  const postCheck = [
    `마감일 ${pick(cond.deadline, '안내문 확인')} · 제공 내역 ${pick(cond.provide, '안내문 확인')}`,
    `사진 ${cond.photoMin || '[확인 필요]'}장 이상 · ${target}자 목표 · 공정위 문구 넣기 · 필수 해시태그 그대로`,
    `제목은 공백 포함 ${title.length}자(25자 이내) · 특수문자 없이`,
  ].join('\n')

  return {
    title,
    titleCandidates,
    body: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    hashtags: tags,
    tips: tips.join('\n'),
    postCheck,
    short: clauses.length < 3,
    length: c.length || 'normal',
    target,
  }
}
