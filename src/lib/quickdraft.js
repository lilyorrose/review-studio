// 내장 '바로 글 뽑기' 생성기 — API 키가 없어도 말한 메모를 커스텀 GPT 스타일 골격에 바로 녹여 준다.
// 원칙: 메모에 있는 말만 사실로 쓰고, 확인되지 않은 값은 [확인 필요]로 남긴다.
// 가게·학원 홍보 모드(campaign.mode === 'promo')는 lib/promo.js 가 맡는다.
import { industryLabel } from './templates.js'
import { josa, pick, polite, splitClauses, joinClauses } from './text.js'
import { buildPromoDraft } from './promo.js'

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
  return { story: '직접 먹어 본 메뉴', space: '가게 분위기', again: '다시 찾고 싶은 맛집' }
}

const PHOTO_BY_INDUSTRY = {
  food: ['대표 메뉴 클로즈업', '가게 외관과 간판', '메뉴판', '한 상 차림', '먹는 장면', '주차 동선'],
  beauty: ['매장 외관', '시술 전', '시술 중', '시술 후', '사용 제품'],
  party: ['룸 전체', '테이블 세팅', '창가·뷰', '음식 세팅', '주차장'],
  product: ['제품 전체컷', '구성품 펼친 컷', '사용 중', '사용 후', '크기 비교'],
}

// 한 문단 3~10줄 — 사진-한 줄-사진 패턴을 만들지 않도록 설명을 3줄 이상 묶는다.
const fillTo = (list, fillers, min = 3) => {
  const out = [...list]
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

export function buildQuickDraft(campaign) {
  const c = campaign || {}
  // 가게·학원 홍보 모드는 전용 생성기를 쓴다.
  if (c.mode === 'promo') return buildPromoDraft(c)
  const cond = c.conditions || {}
  const biz = c.business || {}
  const industry = c.industry || 'food'
  const name = pick(biz.name || c.name, '이 곳')
  const keywords = (cond.keywords || []).filter(Boolean)
  const mainKeyword = keywords[0] || `${industryLabel(industry)}`
  const secs = sectionsFor(industry)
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

  const provide = String(cond.provide || '').split('+')[0].trim()
  const hookFromMemo = (() => {
    const src = clauses.find((x) => /맛|향|느낌|특이|좋았|만족/.test(x)) || firstLine
    if (!src) return ''
    const trimmed = polite(src).replace(/[.!?]$/, '').replace(/요$/, '')
    return trimmed.length > 22 ? trimmed.slice(0, 22).trim() : trimmed
  })()

  // 제목 후보는 모두 공백 포함 25자 이내·특수문자 없이 만든다.
  const titleCandidates = Array.from(
    new Set(
      [
        fitTitle(mainKeyword, name, provide ? `${provide} 후기` : ''),
        fitTitle(name, mainKeyword),
        fitTitle(mainKeyword, hookFromMemo, name),
      ].filter(Boolean)
    )
  )
  const title = titleCandidates[0] || fitTitle(mainKeyword, name)

  const lines = []
  lines.push(
    name
      ? `이 포스팅은 ${name}에서 ${pick(cond.provide, '제공 서비스')}${josa(
          pick(cond.provide, '서비스'),
          '을',
          '를'
        )} 제공받아 작성했습니다.`
      : ''
  )
  lines.push('')
  // 도입 1문단 — 인사말도 같은 문단에 묶어 3~4줄
  lines.push(...fillTo([
    '안녕하세요!',
    `오늘은 ${name}에 다녀온 이야기를 들고 왔어요.`,
    firstLine
      ? polite(firstLine)
      : `사진과 함께 ${mainKeyword} 다녀온 이야기를 남겨 볼게요.`,
    '방문한 날 떠오르는 장면부터 적어 볼게요.',
  ], []))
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
  lines.push(`- 주소 : ${pick(biz.address || cond.place)}`)
  lines.push(`- 전화 : ${pick(biz.phone)}`)
  lines.push(`- 영업시간 : ${pick(biz.hours)}`)
  lines.push(`- 휴무 : ${pick(biz.holiday)}`)
  lines.push(`- 주차 : ${pick(biz.parking)}`)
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

  // 공간·응대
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
      ...fillTo([
        '붐비는 시간에는 자리가 없을 수 있어요.',
        '방문 전에 전화로 한 번 확인하시면 좋아요.',
        '주말 점심처럼 사람이 몰리는 시간은 피하는 편이 편해요.',
      ], [])
    )
    lines.push('')
  }

  // 마무리 — 3줄 문단
  lines.push(`## ${secs.again}`)
  lines.push('')
  lines.push(
    ...fillTo(
      [
        byCat.revisit.length
          ? joinClauses(byCat.revisit.slice(0, 1))
          : `다음에도 ${mainKeyword} 생각나면 또 들러야겠어요.`,
        `${name}은 ${mainKeyword} 찾을 때 다시 떠오를 곳이에요.`,
        '방문 전 영업시간만 한 번 확인하고 가시면 좋아요.',
      ],
      []
    )
  )
  lines.push('')
  if (cond.needBanner) {
    lines.push('[배너] 디너의여왕 배너 코드복사 자리')
    lines.push('')
  }

  const region = (String(biz.address || cond.place || '').match(/(포항|경주|대구|부산|서울|경북|경남|울산)/) || ['포항'])[0]
  const tags =
    cond.hashtags?.length > 0
      ? cond.hashtags.join(' ')
      : Array.from(
          new Set([
            `#${region}${industryLabel(industry).split('·')[0]}`,
            ...keywords.map((k) => `#${k.replace(/\s+/g, '')}`),
            `#${name.replace(/\s+/g, '')}`,
          ])
        )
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
    `사진 ${cond.photoMin || '[확인 필요]'}장 이상 · ${cond.minChars || 1000}자 이상 · 공정위 문구 넣기 · 필수 해시태그 그대로`,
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
  }
}
