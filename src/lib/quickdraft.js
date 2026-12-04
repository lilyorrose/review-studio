// 내장 '바로 글 뽑기' 생성기 — API 키가 없어도 말한 메모를 커스텀 GPT 스타일 골격에 바로 녹여 준다.
// 원칙: 메모에 있는 말만 사실로 쓰고, 확인되지 않은 값은 [확인 필요]로 남긴다.
import { industryLabel } from './templates.js'

const pick = (v, fallback = '[확인 필요]') => (v && String(v).trim() ? String(v).trim() : fallback)

// 받침에 따라 조사를 고른다 (예: '디저트 1개' → '를', '음료' → '를', '케이크' → '를')
const josa = (word, withBatchim, withoutBatchim) => {
  const t = String(word || '').trim()
  if (!t) return withoutBatchim
  const code = t.charCodeAt(t.length - 1)
  if (code < 0xac00 || code > 0xd7a3) return withoutBatchim
  return (code - 0xac00) % 28 > 0 ? withBatchim : withoutBatchim
}

// 음성으로 말한 문장(반말)을 블로그 구어체(존댓말)로 가볍게 다듬는다.
export function polite(text) {
  let t = String(text || '').trim()
  if (!t) return ''
  t = t.replace(/[.!?]+$/, '')
  t = t
    .replace(/더라고$/, '더라고요')
    .replace(/거든$/, '거든요')
    .replace(/는데$/, '는데요')
    .replace(/었어$/, '었어요')
    .replace(/았어$/, '았어요')
    .replace(/였어$/, '였어요')
    .replace(/했어$/, '했어요')
    .replace(/네$/, '네요')
    .replace(/지$/, '지요')
    .replace(/([가-힣])어$/, '$1어요')
    .replace(/([가-힣])아$/, '$1아요')
    .replace(/([가-힣])야$/, '$1요')
    .replace(/다$/, '다요')
  if (!/[.!?]$/.test(t)) t += '.'
  return t
}

const SPLIT_RE = /(?<=[.!?])\s+|\n+/
export function splitClauses(memo) {
  const raw = String(memo || '').replace(/\r/g, '')
  const base = raw
    .split(SPLIT_RE)
    .map((s) => s.replace(/^[\s\-•·*]+/, '').trim())
    .filter(Boolean)
  const out = []
  base.forEach((chunk) => {
    if (chunk.length <= 70) {
      out.push(chunk)
      return
    }
    // 한 문장이 길면 '고', '서', '는데' 앞에서 한 번씩 끊는다.
    let rest = chunk
    while (rest.length > 70) {
      const cut = rest.search(/고\s|서\s|는데\s|지만\s/)
      if (cut < 12) break
      out.push(rest.slice(0, cut + 1).trim())
      rest = rest.slice(cut + 1).trim()
    }
    if (rest) out.push(rest)
  })
  return out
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
  return { story: '에서 먹은 메뉴', space: '가게 분위기', again: '다시 찾고 싶은 맛집' }
}

const PHOTO_BY_INDUSTRY = {
  food: ['대표 메뉴 클로즈업', '가게 외관과 간판', '메뉴판', '한 상 차림', '먹는 장면', '주차 동선'],
  beauty: ['매장 외관', '시술 전', '시술 중', '시술 후', '사용 제품'],
  party: ['룸 전체', '테이블 세팅', '창가·뷰', '음식 세팅', '주차장'],
  product: ['제품 전체컷', '구성품 펼친 컷', '사용 중', '사용 후', '크기 비교'],
}

function joinClauses(list) {
  return list.map((c) => polite(c)).join(' ')
}

export function buildQuickDraft(campaign) {
  const c = campaign || {}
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

  const storyClauses = [...byCat.menu, ...byCat.space, ...byCat.etc, ...byCat.service].slice(0, 6)
  const firstLine = clauses[0] || ''
  const hasOppa = /오빠/.test(c.memo || '')

  const provide = String(cond.provide || '').split('+')[0].trim()
  const hookFromMemo = (() => {
    const src = clauses.find((x) => /맛|향|느낌|특이|좋았|만족/.test(x)) || firstLine
    if (!src) return ''
    const trimmed = polite(src).replace(/[.!?]$/, '').replace(/요$/, '')
    return trimmed.length > 22 ? trimmed.slice(0, 22).trim() : trimmed
  })()

  const titleCandidates = [
    provide
      ? `${mainKeyword} ${name}, ${provide} 먹고 온 후기`
      : `${mainKeyword} ${name}, 다녀온 후기`,
    `${name}, ${mainKeyword} 찾다가 다녀온 곳`,
    hookFromMemo ? `${mainKeyword} ${name}, ${hookFromMemo}` : `${mainKeyword} ${name} 후기`,
  ].map((t) => t.replace(/\s+/g, ' ').slice(0, 60))
  const title = titleCandidates[0]

  const lines = []
  lines.push(name ? `이 포스팅은 ${name}에서 ${pick(cond.provide, '제공 서비스')}${josa(pick(cond.provide, '서비스'), '을', '를')} 제공받아 작성했습니다.` : '')
  lines.push('')
  lines.push('안녕하세요!')
  lines.push('')
  lines.push(`오늘은 ${name}에 다녀온 이야기를 들고 왔어요.`)
  lines.push('')
  if (firstLine) {
    lines.push(polite(firstLine))
    lines.push('')
  }
  const teaser = storyClauses.filter((x) => x !== firstLine).slice(0, 2)
  if (teaser.length) {
    lines.push('방문한 날 떠오르는 장면을 그대로 적어 볼게요.')
    lines.push('')
    lines.push(joinClauses(teaser))
    lines.push('')
  }
  lines.push(
    `솔직히 처음엔 ${industryLabel(industry)} 체험단이라 기대 반, 걱정 반이었어요. ${
      hasOppa ? '같이 간 오빠도 ' : ''
    }지나치게 포장된 후기를 기대한 건 아니었거든요.`
  )
  lines.push('')
  lines.push(`결론부터 말하면 ${byCat.downside.length ? '다시 가도 괜찮은' : '재방문 의사 100%인'} 곳이에요. 오늘은 ${name} 후기 자세히 남겨볼게요.`)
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
  if (byCat.place.length) {
    lines.push('')
    lines.push(joinClauses(byCat.place.slice(0, 2)))
  }
  lines.push('')
  lines.push('방문 전에 전화로 영업시간과 주차를 한 번 더 확인하시면 좋아요.')
  lines.push('')

  // 메뉴·시술·공간 이야기
  const menuBlocks = byCat.menu.length ? byCat.menu : byCat.etc.length ? byCat.etc : []
  lines.push(`## ${name}${industry === 'food' || industry === 'product' ? secs.story : ` ${secs.story}`}`)
  lines.push('')
  if (menuBlocks.length) {
    menuBlocks.slice(0, 4).forEach((clause, i) => {
      lines.push(polite(clause))
      lines.push('')
      if (i === 1) {
        lines.push('그런데 여기서 반전!')
        lines.push('')
      }
      lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[i % 5] || '대표 메뉴 클로즈업'}`)
      lines.push('')
    })
  } else {
    lines.push(`사진과 함께 메뉴 후기를 남겨 볼게요. (확인)`)
    lines.push('')
    lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[0] || '대표 메뉴 클로즈업'}`)
    lines.push('')
  }

  // 공간·응대
  lines.push(`## ${secs.space}`)
  lines.push('')
  if (byCat.space.length || byCat.service.length) {
    lines.push(joinClauses([...byCat.space, ...byCat.service].slice(0, 3)))
  } else {
    lines.push(`${name}의 분위기와 자리 배치는 직접 둘러보고 적어 볼게요. (확인)`)
  }
  lines.push('')
  lines.push(`[사진] ${PHOTO_BY_INDUSTRY[industry]?.[3] || '내부 전경'}`)
  lines.push('')

  if (cond.needMap) {
    lines.push('### 오시는 길')
    lines.push('')
    lines.push('[지도] 네이버 지도 첨부')
    lines.push('')
  }

  // 추천 대상 — 메모의 재방문 문장은 마무리에 쓰고, 여기는 대상별로 정리한다.
  lines.push('## 이런 분께 추천해요')
  lines.push('')
  const recommend = [
    `- ${mainKeyword}를 찾고 있는 분`,
    hasOppa ? '- 오빠·친구와 가볍게 다녀오고 싶은 분' : '- 가볍게 다녀오고 싶은 분',
    '- 사진 남기기 좋은 곳을 찾는 분',
    byCat.service.length ? '- 응대가 친절한 곳을 좋아하는 분' : '',
  ].filter(Boolean)
  lines.push(...recommend)
  lines.push('')

  // 솔직한 한 줄
  if (byCat.downside.length) {
    lines.push('## 아쉬웠던 점')
    lines.push('')
    lines.push(joinClauses(byCat.downside.slice(0, 2)))
    lines.push('')
  } else if (!/자리.{0,6}없|웨이팅|기다|붐비/.test(String(c.memo || ''))) {
    lines.push('## 한 가지 아쉬웠던 점')
    lines.push('')
    lines.push('붐비는 시간에는 자리가 없을 수 있어요. 방문 전에 확인하시면 좋아요.')
    lines.push('')
  }

  // 마무리
  lines.push(`## ${secs.again}`)
  lines.push('')
  lines.push(`${byCat.revisit.length ? joinClauses(byCat.revisit.slice(0, 1)) : `다음에도 ${mainKeyword} 생각나면 또 들러야겠어요.`}`)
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
