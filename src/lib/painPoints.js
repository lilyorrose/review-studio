// 아쉬운 리뷰 TOP 5 역공략
// ───────────────────────────────────────────────────────────────
// 손님이 망설이는 이유(낮은 별점·아쉬운 리뷰)를 유형별로 세어 TOP 5를 뽑고,
// 그 1위 불만을 글 첫머리에서 먼저 답하는 '안심·홍보 문장'으로 바꾼다.
//
// 원칙
// 1) 남의 리뷰 원문·닉네임·아이디는 옮겨 쓰지 않는다. 붙여넣은 글은 '유형·건수·비율'만 뽑고,
//    글에는 이 파일에서 만든 내 문장만 들어간다.
// 2) 확인되지 않은 값은 지어내지 않고 [확인 필요]로 남긴다. 가게 정보 칸에 있는 값만 인용한다.
// 3) AI 호출 없이 규칙 기반으로 0ms에 끝난다. (같은 입력 → 같은 결과)
import { josa } from './text.js'

// 확인된 값만 문장에 넣는다. 비어 있으면 [확인 필요].
const known = (v) => (String(v || '').trim() ? String(v).trim() : '[확인 필요]')

/* ------------------------------------------------------------------ */
/* 1. 불만 유형 사전                                                   */
/* ------------------------------------------------------------------ */

// words: 리뷰 줄에서 찾을 말 (부분 일치). 긴 말이 걸리면 더 무겁게 센다.
// worry: 손님이 망설이는 마음 (한 줄)
// before: 흔한 아쉬움을 '내 말'로 바꾼 문장 (원문 복사 아님)
// answer(ctx): 그 걱정에 먼저 답하는 안심·홍보 문장
export const PAIN_TYPES = [
  {
    id: 'parking',
    topic: '주차와 찾아오시는 길',
    label: '주차·찾아오기',
    emoji: '🅿️',
    words: ['주차 공간', '차를 대', '주차', '파킹', '주차장', '골목', '찾아가', '찾기 어렵', '입구가', '층 안내', '층에 있', '엘리베이터', '계단', '헤맸', '내비'],
    worry: '주차가 불편하거나 찾아가기 어려울까 봐',
    before: '찾아가기 어렵고 주차할 곳이 마땅치 않았어요',
    answer: (ctx) =>
      `주차는 ${known(ctx.biz.parking)}입니다. 오시는 길과 주차 동선 사진을 글 첫머리에 먼저 넣었습니다.`,
    hint: '가게 정보의 주차 칸을 채우면 문장이 바로 구체적으로 바뀝니다.',
  },
  {
    id: 'wait',
    topic: '기다리는 시간',
    label: '대기·예약',
    emoji: '⏳',
    words: ['대기', '웨이팅', '줄이', '줄 서', '예약', '자리가 없', '만석', '기다', '오래 걸', '붐비'],
    worry: '가서 오래 기다려야 할까 봐',
    before: '사람이 많아서 한참 기다렸어요',
    answer: (ctx) =>
      `예약·대기 안내는 ${known(ctx.biz.phone ? `전화(${ctx.biz.phone})로 먼저 확인` : '[확인 필요]')}하실 수 있게 적어 두었습니다. 붐비는 시간대도 함께 안내드립니다 (확인).`,
    hint: '예약 방법이나 한가한 시간대를 아시면 문장에 더해 주세요.',
  },
  {
    id: 'price',
    topic: '가격',
    label: '가격·가성비',
    emoji: '💸',
    words: ['가격', '비싸', '가성비', '값이', '금액', '비용', '인상', '추가금', '돈이 아깝', '가격대'],
    worry: '생각보다 비쌀까 봐',
    before: '가격이 조금 부담스러웠어요',
    answer: (ctx) =>
      `가격은 ${known(ctx.biz.menus)}입니다. 1인 기준으로 실제 얼마를 내는지 글에 먼저 정리해 두었습니다.`,
    hint: '메뉴·가격 칸에 확인된 금액을 넣으면 그대로 들어갑니다.',
  },
  {
    id: 'staff',
    topic: '응대',
    label: '응대·친절',
    emoji: '🙋',
    words: ['불친절', '응대', '말투', '무뚝뚝', '직원', '사장님', '태도', '무시', '설명이 없', '안내가 없'],
    worry: '가서 불편하게 대접받을까 봐',
    before: '응대가 조금 무뚝뚝하게 느껴졌어요',
    answer: (ctx) =>
      `궁금한 점은 오시기 전에 ${known(ctx.biz.phone)}로 물어보셔도 됩니다. 처음 오시는 분께는 먼저 안내드리고 있습니다 (확인).`,
    hint: '전화·문의 칸을 채우면 연락처가 문장에 들어갑니다.',
  },
  {
    id: 'clean',
    topic: '시설과 청결',
    label: '시설·청결',
    emoji: '🧼',
    words: ['위생', '청결', '더럽', '지저분', '냄새', '곰팡', '먼지', '화장실', '좁', '낡', '시설'],
    worry: '시설이 낡거나 지저분하지 않을까 봐',
    before: '시설이 조금 낡고 정리가 덜 된 느낌이었어요',
    answer: () =>
      '매일 문 닫기 전에 정리·청소 시간을 따로 두고 있습니다 (확인). 화장실과 좌석 모습도 보정 없이 그대로 올립니다.',
    hint: '실제로 손보신 부분이 있으면 한 줄만 더하면 훨씬 믿음이 갑니다.',
  },
  {
    id: 'taste',
    label: ctx0 => (ctx0?.edu ? '수업·교재' : '맛·양'),
    emoji: '🍽️',
    topic: (ctx0) => (ctx0?.edu ? '수업과 교재' : '맛과 양'),
    words: ['맛', '간이', '짜', '싱거', '양이', '양 적', '식감', '비리', '누린', '재료', '데워', '미지근'],
    worry: '기대한 맛·양이 아닐까 봐',
    before: '기대보다 맛이나 양이 아쉬웠어요',
    answer: (ctx) =>
      ctx.edu
        ? `수업에 쓰는 교재는 ${known(ctx.biz.menus)}입니다. 어떤 순서로 배우는지 글에 먼저 적어 두었습니다.`
        : `대표 메뉴는 사진으로 먼저 보여 드리고, 양과 구성은 실제와 다르지 않게 그대로 적습니다 (확인).`,
    hint: '대표 메뉴·교재를 아시면 가게 정보 칸에 적어 주세요.',
  },
  {
    id: 'noise',
    topic: '소음과 분위기',
    label: '소음·분위기',
    emoji: '🔉',
    words: ['시끄', '소음', '음악이', '조용하지', '분위기', '좁아서', '답답', '자리가 붙', '시야'],
    worry: '너무 시끄럽거나 불편한 자리일까 봐',
    before: '조금 시끄럽고 자리가 답답했어요',
    answer: () =>
      '조용한 시간대와 자리 배치를 [확인 필요]로 두고, 오시기 전에 확인하실 수 있게 적어 두겠습니다.',
    hint: '한가한 시간대를 아시면 [확인 필요] 자리를 그대로 바꿔 주세요.',
  },
  {
    id: 'hours',
    topic: '영업시간과 휴무',
    label: '운영시간·휴무',
    emoji: '🕒',
    words: ['영업시간', '휴무', '문 닫', '일찍 닫', '늦게 열', '시간이 안', '헛걸음', '공휴일'],
    worry: '가 보니 문이 닫혀 있으면 어쩌지',
    before: '영업시간과 달라서 헛걸음했어요',
    answer: (ctx) =>
      `영업시간은 ${known(ctx.biz.hours)}이고, 쉬는 날은 ${known(ctx.biz.holiday)}입니다. 바뀌면 이 글에도 바로 적겠습니다.`,
    hint: '영업시간·휴무 칸을 채우면 그대로 들어갑니다.',
  },
  {
    id: 'explain',
    topic: '수업 설명과 커리큘럼',
    label: '설명·커리큘럼',
    emoji: '📚',
    words: ['커리큘럼', '진도', '교재', '수업 방식', '레벨', '반 편성', '설명이 부족', '어떻게 가르', '진행'],
    worry: '어떻게 배우는지 미리 알고 싶어서',
    before: '수업이 어떻게 진행되는지 설명이 부족했어요',
    answer: () =>
      '수업 방식과 진도는 상담 때 먼저 설명드리고, 글에도 순서대로 적어 두었습니다 (확인).',
    hint: '반 편성·진도표가 있으면 사진으로 넣어 주세요.',
  },
  {
    id: 'beginner',
    topic: '처음 시작하는 눈높이',
    label: '초보자 눈높이',
    emoji: '🌱',
    words: ['초보', '처음이라', '어려', '눈높이', '따라가', '이해가 안', '모르', '쉽지 않'],
    worry: '처음이라 따라가지 못할까 봐',
    before: '처음이라 설명을 따라가기 어려웠어요',
    answer: () =>
      '처음 오시는 분을 기준으로 설명을 맞추고, 모르는 부분은 그 자리에서 다시 설명드립니다 (확인).',
    hint: '입문·초보 대상 반이 있으면 글에 따로 적어 주세요.',
  },
  {
    id: 'feedback',
    topic: '숙제와 피드백',
    label: '피드백·상담',
    emoji: '📝',
    words: ['숙제', '오답', '피드백', '상담이', '성적', '학부모', '연락이', '질문', '관리'],
    worry: '물어볼 곳이 없거나 관리가 소홀할까 봐',
    before: '숙제나 오답을 봐 주는 게 아쉬웠어요',
    answer: () =>
      '숙제·오답 확인 주기와 상담 방법은 [확인 필요]로 두고, 정해지면 이 글에 먼저 적겠습니다.',
    hint: '확인 주기나 상담 방식이 정해져 있으면 그대로 알려 주세요.',
  },
]

const byId = (id) => PAIN_TYPES.find((t) => t.id === id)
export const painType = (id) => byId(id) || PAIN_TYPES[0]
export const painLabel = (type, campaign = {}) =>
  typeof type.label === 'function' ? type.label(campaign) : type.label

/* ------------------------------------------------------------------ */
/* 2. 개인정보·원문 걸러내기                                            */
/* ------------------------------------------------------------------ */

// 리뷰에 섞여 오는 닉네임·아이디·연락처·별점은 세기 전에 지운다. (글에 옮겨 쓰지 않기 위해)
const SENSITIVE = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, // 메일
  /https?:\/\/\S+/g, // 링크
  /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/g, // 휴대폰
  /\b0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}\b/g, // 유선
  /@[A-Za-z0-9._-]{2,}/g, // 아이디(@)
  /[가-힣]{2,5}\s*님/g, // '○○님'
  /[★☆]+/g, // 별점
  /\b\d(\.\d)?\s*점\b/g, // '4.5점'
]

// '사장님·원장님'은 업종 판별에 필요한 말이라 지우지 않는다.
const KEEP_NIM = /(사장|원장|선생|직원|기사|사모|대표|점장|실장|팀장|원생|학부모)님/g

export function cleanReviewLine(line) {
  let text = String(line || '')
  let removed = 0
  const keep = []
  text = text.replace(KEEP_NIM, (m) => {
    keep.push(m)
    return `\u0000${keep.length - 1}\u0000`
  })
  SENSITIVE.forEach((re) => {
    text = text.replace(re, () => {
      removed += 1
      return ' '
    })
  })
  text = text.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[Number(i)])
  // 목록 기호·말머리표는 유형 판별에 필요 없다.
  text = text
    .replace(/^\s*(?:[-*•·>]|\d+[.)])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
  return { text, removed }
}

// 붙여넣은 글을 줄 단위로 나눈다. 한 줄 = 리뷰 한 건으로 세고,
// 한 줄에 여러 아쉬움이 섞여 있으면 가장 많이 걸린 유형 하나로 분류한다.
export function splitReviews(raw) {
  const text = String(raw || '').replace(/\r\n?/g, '\n').split('\n')
  const out = []
  let removed = 0
  let duplicates = 0
  const seen = new Set()
  text.forEach((line) => {
    const { text: clean, removed: r } = cleanReviewLine(line)
    removed += r
    if (clean.length < 5) return
    const key = clean.replace(/[^가-힣a-zA-Z0-9]/g, '')
    if (seen.has(key)) {
      duplicates += 1
      return
    }
    seen.add(key)
    out.push(clean)
  })
  return { lines: out, removed, duplicates }
}

/* ------------------------------------------------------------------ */
/* 3. 유형 세기                                                        */
/* ------------------------------------------------------------------ */

// 한 줄이 어떤 유형에 얼마나 걸리는지 — 긴 말이 걸리면 더 무겁게.
function scoreLine(line) {
  const hits = {}
  PAIN_TYPES.forEach((type) => {
    let score = 0
    const matched = []
    type.words.forEach((w) => {
      if (!w) return
      if (line.includes(w)) {
        score += Math.max(1, w.length - 1)
        matched.push(w)
      }
    })
    if (score > 0) hits[type.id] = { score, matched }
  })
  return hits
}

// 붙여넣은 리뷰 → TOP 5 유형 + 건수·비율 + 전/후 문장
export function analyzePains(raw, campaign = {}) {
  const ctx = {
    biz: campaign.business || {},
    name: String(campaign.business?.name || campaign.name || '').trim(),
    edu:
      campaign.industry === 'edu' ||
      /(교습소|학원|교실|교육원|러닝센터)/.test(String(campaign.business?.name || '')),
    keyword: (campaign.conditions?.keywords || []).filter(Boolean)[0] || '',
  }
  const { lines, removed, duplicates } = splitReviews(raw)
  const counts = {}
  const words = {}
  let unmatched = 0

  lines.forEach((line) => {
    const hits = scoreLine(line)
    const ranked = Object.entries(hits).sort((a, b) => b[1].score - a[1].score)
    if (!ranked.length) {
      unmatched += 1
      return
    }
    const [id, info] = ranked[0]
    counts[id] = (counts[id] || 0) + 1
    words[id] = words[id] || new Set()
    info.matched.forEach((w) => words[id].add(w))
  })

  const total = lines.length
  const items = PAIN_TYPES.filter((t) => counts[t.id])
    .map((t) => {
      return {
        id: t.id,
        label: painLabel(t, ctx),
        emoji: t.emoji,
        count: counts[t.id],
        pct: total ? Math.round((counts[t.id] / total) * 100) : 0,
        worry: t.worry,
        topic: typeof t.topic === 'function' ? t.topic(ctx) : t.topic,
        before: t.before,
        after: t.answer(ctx),
        hint: t.hint,
        words: Array.from(words[t.id] || []),
      }
    })
    .sort((a, b) => b.count - a.count || PAIN_TYPES.findIndex((t) => t.id === a.id) - PAIN_TYPES.findIndex((t) => t.id === b.id))

  return {
    total,
    counted: total - unmatched,
    unmatched,
    duplicates,
    removedSensitive: removed,
    items: items.slice(0, 5),
    all: items,
    empty: total === 0,
  }
}

/* ------------------------------------------------------------------ */
/* 4. 글에 넣을 문단                                                   */
/* ------------------------------------------------------------------ */

export const PAIN_HEADING = '■ 🙏 먼저, 손님이 망설이는 점부터'

// 사장님 화면에서 보여 줄 전/후 한 쌍
export function painPair(item) {
  return { before: item?.before || '', after: item?.after || '' }
}

// 글에 들어갈 문단 — 유형·비율은 사장님 화면에만 두고, 글에는 '걱정 → 안심' 문장만 넣는다.
export function buildPainSection(report, { max = 3, withStats = false } = {}) {
  const items = (report?.items || []).slice(0, Math.max(1, max))
  if (!items.length) return ''
  const lines = [PAIN_HEADING, '']
  items.forEach((item, i) => {
    const topic = item.topic || item.label
    const head = withStats
      ? `${topic}(${item.count}건, ${item.pct}%) 이야기가 있었습니다.`
      : i === 0
      ? `가장 먼저 ${topic} 이야기를 꺼내 볼게요.`
      : `${topic} 이야기도 있었습니다.`
    lines.push(head)
    lines.push(item.after)
    lines.push('')
  })
  lines.push('미리 알려 드리면 오해 없이 오실 수 있어서, 아쉬웠던 점부터 먼저 적어 두었습니다.')
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

// 초안 본문에 문단을 끼워 넣는다. 이미 있으면 그 자리만 새 문단으로 바꾼다.
export function applyPainSection(body, section) {
  const base = String(body || '')
  const block = String(section || '').trim()
  if (!block) return base
  if (!base.trim()) return block

  const lines = base.split('\n')
  const start = lines.findIndex((l) => l.startsWith(PAIN_HEADING))
  if (start > -1) {
    let end = lines.length
    for (let i = start + 1; i < lines.length; i++) {
      if (lines[i].startsWith('■ ')) {
        end = i
        break
      }
    }
    const next = [...lines.slice(0, start), ...block.split('\n'), '', ...lines.slice(end)]
    return next.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  }

  const firstHead = lines.findIndex((l) => l.startsWith('■ '))
  if (firstHead > -1) {
    const next = [...lines.slice(0, firstHead), ...block.split('\n'), '', ...lines.slice(firstHead)]
    return next.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  }
  return `${base.trim()}\n\n${block}`
}

// 초안에서 빼기

// 초안 본문에서 문단을 들어낸다. (다시 뽑으면 사라지지만, 지금 글에서도 바로 빼도록)
export function removePainSection(body) {
  const lines = String(body || '').split('\n')
  const start = lines.findIndex((l) => l.startsWith(PAIN_HEADING))
  if (start < 0) return body
  let end = lines.length
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].startsWith('■ ')) {
      end = i
      break
    }
  }
  return [...lines.slice(0, start), ...lines.slice(end)]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// 프롬프트에 넣을 요약 — 원문은 넣지 않고 유형·비율·답할 문장만 넘긴다.
export function painPromptBlock(report) {
  const items = report?.items || []
  if (!items.length) return ''
  const rows = items.map(
    (it, i) => `${i + 1}. ${it.label} — ${it.count}건(${it.pct}%) / 걱정: ${it.worry}\n   먼저 답할 문장: ${it.after}`
  )
  return [
    '## 아쉬운 리뷰 TOP 5 (유형·건수만 정리한 것 — 원문 아님)',
    ...rows,
    '위 유형은 손님이 붙여넣은 리뷰를 유형별로 센 결과다. 원문 문장·닉네임·아이디는 절대 옮겨 쓰지 않는다.',
    '1위 유형은 도입부(첫 소제목 앞뒤)에서 먼저 정직하게 인정하고, 바로 안심·이용 안내 문장으로 답한다.',
    '나머지 유형은 해당 소제목(이용 안내·추천 대상) 안에서 한두 문장으로 짧게 답한다. 변명조·면책 문구는 쓰지 않는다.',
  ].join('\n')
}

// 화면에서 '이 문단이 지금 글에 들어 있는지' 확인할 때
export const hasPainSection = (body) => String(body || '').includes(PAIN_HEADING)

/* ------------------------------------------------------------------ */
/* 5. 예시 (1클릭 채우기)                                              */
/* ------------------------------------------------------------------ */

// 실제 리뷰가 아니라, 업종 공통 패턴을 각색한 예시다. (남의 글 복사 아님)
export const SAMPLE_PAIN_REVIEWS = `주차할 곳이 없어서 한참 돌았어요. 가게 앞 골목이 좁아서 찾아가기 어려웠습니다.
주차장이 따로 없어서 차를 어디에 대야 할지 몰랐어요.
층 안내가 없어서 입구에서 한참 헤맸습니다.
주말 저녁에 갔더니 웨이팅이 길어서 40분 넘게 기다렸어요.
예약이 되는지 몰라서 그냥 갔다가 자리가 없어서 돌아왔어요.
가격이 생각보다 조금 비싼 편이라 부담스러웠어요. 추가금이 있는 것도 나중에 알았습니다.
직원분이 바빠서 그런지 응대가 무뚝뚝하게 느껴졌습니다.
화장실이 조금 지저분했고 테이블 정리가 덜 되어 있었어요.
국물 간이 조금 짜서 물을 계속 마셨어요.
영업시간이 안내와 달라서 헛걸음했어요. 휴무일이 바뀐 것 같아요.`

export const SAMPLE_PAIN_REVIEWS_EDU = `수업이 어떻게 진행되는지 설명이 부족해서 상담받고도 잘 모르겠더라고요.
처음 다니는 아이가 진도를 따라가기 어려워했어요.
숙제 오답을 봐 주는 시간이 따로 없어서 아쉬웠습니다.
교재가 바뀌는 시기를 미리 알려 주지 않아서 당황했어요.
주차 공간이 좁아서 저녁 시간에는 차를 대기 어려웠어요.
반 편성이 자주 바뀌어서 아이가 적응하기 힘들어했어요.`

export const samplePains = (campaign = {}) =>
  campaign.industry === 'edu' ||
  /(교습소|학원|교실|교육원)/.test(String(campaign.business?.name || ''))
    ? SAMPLE_PAIN_REVIEWS_EDU
    : SAMPLE_PAIN_REVIEWS

// 한 줄 요약 (배지·토스트용)
export function painSummary(report) {
  const top = report?.items?.[0]
  if (!top) return ''
  return `1위 ${top.label} ${top.count}건(${top.pct}%)`
}

// 조사 붙이기 — '주차·찾아오기가/는'
export const painJosa = (label, withBatchim, withoutBatchim) => josa(label, withBatchim, withoutBatchim)
