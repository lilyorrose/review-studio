// 가게·학원 홍보 모드 — 체험단이 아닌 '내 가게·학원' 홍보 글을 만든다.
// 체험단 리뷰와 다른 점: 공정위 협찬 문구·디너의여왕 배너 경고가 없고,
// 지역+업종 키워드를 자연스럽게 배치하며, 사장님·원장님 명의의 존댓말 구어체로 쓴다.
import {
  industryLabel,
  promoKind,
  promoPhotoTemplate,
  isEdu,
  promoCustomer,
} from './templates.js'
import { josa, pick, polite, splitClauses, unique, cut } from './text.js'
import { sectionHeading, slotEmoji, applyHeadingCount, headingCountValue } from './headings.js'
import { applyVoiceStyle, voicePromptOf, isDefaultVoice } from './voiceStyle.js'
import { analyzePains, buildPainSection, painPromptBlock } from './painPoints.js'

const EDU = isEdu
const squash = (s) => String(s || '').replace(/\s+/g, '')

// 업종을 '가게·매장'으로 두고도 상호가 교습소·학원이면 학원 말투로 쓴다.
const SCHOOL_NAME_RE = /(교습소|학원|교실|교육원|러닝센터|스터디카페)/
export const isEduCampaign = (c = {}) =>
  EDU(c.industry) || SCHOOL_NAME_RE.test(String(c.business?.name || ''))

// 글에 쓰는 말(사진 순서·손님 호칭)도 학원인지에 맞춘다.
const photosFor = (c) => promoPhotoTemplate(isEduCampaign(c) ? 'edu' : c.industry)
const customerFor = (c) =>
  isEduCampaign(c) ? '학생·학부모' : promoCustomer(c.industry)

/* ------------------------------------------------------------------ */
/* 자동 채움 — 사람이 적는 칸을 줄인다                                  */
/* ------------------------------------------------------------------ */

const CITY_RE = /([가-힣]{2,4})(?:시|군)(?=\s|$)/
const DONG_RE = /([가-힣]{1,6})(?:읍|면|동)(?=\s|$)/
const GU_RE = /([가-힣]{1,6})구(?=\s|$)/

export function addressParts(raw) {
  const t = String(raw || '')
  // '북구'보다 '양덕동'처럼 손님이 실제로 찾는 동네 이름을 먼저 쓴다.
  const district = (t.match(DONG_RE) || [])[1] || (t.match(GU_RE) || [])[1] || ''
  return {
    city: (t.match(CITY_RE) || [])[1] || '',
    district: district.replace(/[시군구]$/, ''),
  }
}

// 상호·주소에서 지역+업종 키워드 후보를 만든다. (예: '포항 양덕 국어 교습소')
export function suggestPromoKeyword(campaign = {}) {
  const biz = campaign.business || {}
  const existing = (campaign.conditions?.keywords || []).filter(Boolean)[0]
  if (existing) return existing
  const { city, district } = addressParts(biz.address || campaign.conditions?.place)
  const name = String(biz.name || campaign.name || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  let kindWord = ''
  const subject = name.match(/(국어|영어|수학|과학|논술|코딩|피아노|미술|태권도|보습|예체능|독서)/)
  if (subject) kindWord = subject[1]
  else if (EDU(campaign.industry)) kindWord = '학원'
  else if (/카페|디저트|베이커리/.test(name)) kindWord = '카페'
  else if (/네일/.test(name)) kindWord = '네일'
  else if (/피부|에스테틱/.test(name)) kindWord = '피부관리'
  else if (/미용실|헤어/.test(name)) kindWord = '미용실'
  else if (/식당|맛집|국수|분식|고기/.test(name)) kindWord = '맛집'
  else if (/공방|스튜디오/.test(name)) kindWord = '공방'

  const tail = /교습소/.test(name) ? '교습소' : /학원/.test(name) ? '학원' : ''
  const parts = unique([city, district, kindWord, tail])
  // 지역을 모르면 업종어만 남기지 않고 상호를 그대로 쓴다.
  if (!city && !district && name) return cut(name, 24)
  const built = parts.join(' ').trim()
  if (built.length >= 4) return cut(built, 24)
  return cut(name, 24)
}

// 명의 후보 — '○○국어교습소 원장' / '○○카페 사장'
export function suggestOwner(campaign = {}) {
  const promo = campaign.promo || {}
  if (String(promo.owner || '').trim()) return String(promo.owner).trim()
  const name = String(campaign.business?.name || '').trim()
  if (!name) return ''
  const school = isEduCampaign(campaign)
  return `${name} ${school ? '원장' : '사장'}`
}

/* ------------------------------------------------------------------ */
/* 내장 '바로 글 뽑기' — API 키 없이도 홍보 글 골격을 채운다            */
/* ------------------------------------------------------------------ */

const KIND_INTRO = {
  story: (name) => `오늘은 ${name}에서 있었던 하루를 기록으로 남겨 볼게요.`,
  recruit: (name) => `새로 시작하는 안내가 있어서 ${name} 소식을 전해 드립니다.`,
  notice: (name) => `${name}에서 꼭 알려 드려야 할 소식이 있어 글을 남깁니다.`,
  tip: (name, customer) => `${name}에 ${customer}분들이 자주 물어보시는 것을 정리해 봤습니다.`,
}

const KIND_CLOSING = {
  story: (name, customer) => `오늘의 기록은 여기까지입니다. ${name}에서 ${customer}분들을 기다리고 있겠습니다.`,
  recruit: (name, customer) => `자세한 일정과 상담은 편하게 문의해 주세요. ${name}에서 ${customer}분들을 기다리고 있겠습니다.`,
  notice: (name) => `궁금한 점은 언제든 편하게 연락 주세요. ${name}이었습니다.`,
  tip: (name) => `도움이 되셨으면 좋겠습니다. ${name}이었습니다.`,
}

export function buildPromoDraft(campaign) {
  const c = campaign || {}
  const cond = c.conditions || {}
  const biz = c.business || {}
  const promo = c.promo || {}
  const kind = promoKind(promo.kind)
  const edu = isEduCampaign(c)
  const customer = customerFor(c)
  const name = pick(biz.name || c.name, edu ? '우리 학원' : '우리 가게')
  const keywords = (cond.keywords || []).filter(Boolean)
  const { city, district } = addressParts(biz.address || cond.place)
  const mainKeyword =
    keywords[0] ||
    cut(unique([city, district, edu ? '학원·교습소' : industryLabel(c.industry)]).join(' '), 24) ||
    name
  const owner = suggestOwner(c)
  const clauses = splitClauses(c.memo)
  const first = clauses[0] || ''
  const detail = clauses.slice(1)
  const photos = photosFor(c)

  const hookFromMemo = (() => {
    const src = clauses.find((x) => /좋았|신기|처음|요즘|바뀌|새로|늘|많이/.test(x)) || first
    if (!src) return ''
    const t = polite(src).replace(/[.!?]$/, '').replace(/요$/, '')
    return cut(t, 24)
  })()

  const titleBase =
    squash(mainKeyword).includes(squash(name)) || squash(name).includes(squash(mainKeyword))
      ? mainKeyword
      : `${mainKeyword} ${name}`
  const titleCandidates = [
    hookFromMemo ? `${titleBase}, ${hookFromMemo}` : `${titleBase} ${kind.label}`,
    `${name}에서 ${kind.label} 남겨 봅니다`,
    `${titleBase} ${edu ? '학원' : '가게'} 이야기`,
  ]
    .map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 60))
    .filter((t, i, arr) => t && arr.indexOf(t) === i)

  const lines = []
  lines.push(owner ? `안녕하세요, ${owner}입니다.` : '안녕하세요!')
  lines.push('')
  lines.push(KIND_INTRO[kind.id]?.(name, customer) || KIND_INTRO.story(name))
  lines.push('')
  if (first) {
    lines.push(polite(first))
    lines.push('')
  }
  lines.push(`[사진] ${photos[0]}`)
  lines.push('')

  // 아쉬운 리뷰 TOP 5 → 손님이 먼저 망설이는 점을 인정하고 안심 문장으로 답한다.
  // (사장님이 카드에서 '반영'을 눌렀을 때만 들어간다)
  if (promo.painOn && String(promo.painReviews || '').trim()) {
    const result = analyzePains(promo.painReviews, c)
    const section = buildPainSection(result, { max: 3 })
    if (section) {
      lines.push(section)
      lines.push('')
    }
  }

  // 첫 소제목 = 지역+업종 키워드 (번호 없이 '■ 📍')
  lines.push(sectionHeading(c.industry, 'place', mainKeyword))
  lines.push('')
  lines.push(`${name}${josa(name, '은', '는')} ${pick(biz.address || cond.place, '[확인 필요]')}에 있습니다.`)
  lines.push('')

  // 오늘 수업·매장 이야기
  lines.push(sectionHeading(c.industry, 'mood', edu ? kind.section : kind.shopSection))
  lines.push('')
  if (detail.length) {
    detail.slice(0, 4).forEach((clause, i) => {
      lines.push(polite(clause))
      lines.push('')
      lines.push(`[사진] ${photos[(i + 1) % photos.length]}`)
      lines.push('')
    })
  } else {
    lines.push(
      edu
        ? '오늘 수업에서 있었던 일을 사진과 함께 적어 볼게요. (확인)'
        : '오늘 매장에서 있었던 일을 사진과 함께 적어 볼게요. (확인)'
    )
    lines.push('')
    lines.push(`[사진] ${photos[1]}`)
    lines.push('')
  }

  // 이용·수업 안내
  lines.push(sectionHeading(c.industry, 'check', edu ? '수업 안내' : '이용 안내'))
  lines.push('')
  lines.push(`- 상호 : ${name}`)
  lines.push(`- 주소 : ${pick(biz.address || cond.place)}`)
  lines.push(`- ${edu ? '수업·운영 시간' : '영업시간'} : ${pick(biz.hours)}`)
  lines.push(`- 휴무(휴강) : ${pick(biz.holiday)}`)
  lines.push(`- 전화·문의 : ${pick(biz.phone)}`)
  lines.push(`- 주차 : ${pick(biz.parking)}`)
  if (String(biz.menus || '').trim()) {
    lines.push(`- ${edu ? '수업·교재' : '메뉴·가격'} : ${String(biz.menus).trim()}`)
  }
  lines.push('')
  lines.push(edu ? '수업 시간은 학기마다 조금씩 달라질 수 있어 문의해 주세요.' : '운영 시간은 사정에 따라 달라질 수 있어 방문 전에 확인해 주세요.')
  lines.push('')
  lines.push(`[사진] ${photos[Math.min(3, photos.length - 1)]}`)
  lines.push('')

  // 추천 대상
  lines.push(sectionHeading(c.industry, 'recommend', `이런 분·${edu ? '학생' : '손님'}께 추천해요`))
  lines.push('')
  const recommend = edu
    ? [
        `- ${mainKeyword}를 알아보고 계신 학부모님`,
        '- 아이가 질문하는 걸 어려워해서 차근차근 설명이 필요한 학생',
        '- 숙제·오답까지 같이 봐 줄 곳을 찾는 분',
        kind.id === 'recruit' ? '- 새 학기에 반을 옮기거나 시작하려는 학생' : '- 수업 분위기를 먼저 알고 싶은 분',
      ]
    : [
        `- ${mainKeyword}를 찾고 계신 분`,
        '- 동네에서 단골로 다닐 곳을 찾는 분',
        kind.id === 'recruit' ? '- 새로 문을 연 가게를 먼저 가 보고 싶은 분' : '- 조용히 들르기 좋은 곳을 찾는 분',
      ]
  lines.push(...recommend.filter(Boolean))
  lines.push('')
  lines.push(`[사진] ${photos[Math.min(4, photos.length - 1)]}`)
  lines.push('')

  // 오시는 길·문의
  lines.push(sectionHeading(c.industry, 'place', '오시는 길·문의'))
  lines.push('')
  lines.push('[지도] 네이버 지도 첨부')
  lines.push('')
  lines.push(`📍 주소 : ${pick(biz.address || cond.place)}`)
  lines.push(`⏰ ${edu ? '수업 시간' : '영업시간'} : ${pick(biz.hours)}`)
  lines.push(`📞 문의 : ${pick(biz.phone)}`)
  lines.push(`🚘 주차 : ${pick(biz.parking)}`)
  lines.push('')
  lines.push(
    edu
      ? '상담은 전화나 네이버 톡톡으로 받고 있습니다. 편한 시간에 연락 주세요.'
      : '문의는 전화로 받고 있습니다. 편한 시간에 연락 주세요.'
  )
  lines.push('')

  // 마무리
  lines.push(sectionHeading(c.industry, 'review', '마무리'))
  lines.push('')
  lines.push(KIND_CLOSING[kind.id]?.(name, customer) || KIND_CLOSING.story(name, customer))
  lines.push('')

  const region = city || (String(biz.address || cond.place).match(/(포항|경주|대구|부산|서울|경북|경남|울산)/) || [''])[0]
  const kindWord = edu ? '학원' : industryLabel(c.industry).split('·')[0]
  const tags =
    cond.hashtags?.length > 0
      ? cond.hashtags.join(' ')
      : unique([
          region && kindWord ? `#${region}${kindWord}` : '',
          ...keywords.map((k) => `#${k.replace(/\s+/g, '')}`),
          `#${name.replace(/\s+/g, '')}`,
          district ? `#${district}${kindWord}` : '',
        ])
          .slice(0, 8)
          .join(' ')

  const tips = [
    `첫 사진은 ${photos[0]} — 썸네일로 쓰면 좋아요.`,
    edu
      ? '수업 장면은 아이들 얼굴이 나오지 않는 각도로 찍거나 모자이크해 주세요.'
      : '손님이 나온 사진은 얼굴을 모자이크하고, 매장 사진 위주로 올려 주세요.',
    '네이버 지도는 오시는 길 아래에 첨부하세요. 위치 추가는 모바일 앱에서만 돼요.',
    '영업·수업 시간과 전화번호는 올리기 전에 한 번 더 확인해 주세요.',
  ]
    .filter(Boolean)
    .map((t, i) => `${i + 1}. ${t}`)

  const postCheck = [
    `${name} · ${mainKeyword} · ${kind.label}`,
    `상호·연락처·${edu ? '수업 시간' : '영업시간'} 확인 · 지도 첨부 · ${edu ? '학생 얼굴 모자이크' : '손님 얼굴 모자이크'} · 전체 공개`,
  ].join('\n')

  // 말툼·소제목 개수 칩 반영 (기본값이면 원문 그대로)
  const styledBody = applyVoiceStyle(
    applyHeadingCount(lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), headingCountValue(c)),
    c.tone?.voice
  )

  return {
    title: titleCandidates[0] || `${mainKeyword} ${name}`,
    titleCandidates,
    body: styledBody,
    hashtags: tags,
    tips: tips.join('\n'),
    postCheck,
    short: clauses.length < 2,
  }
}

/* ------------------------------------------------------------------ */
/* 프롬프트 — API 키가 있을 때 Claude·GPT에 넘기는 지시문               */
/* ------------------------------------------------------------------ */

const line = (v) => (v && String(v).trim() ? String(v).trim() : '[확인 필요]')

export function buildPromoPrompt({ campaign, settings, voice } = {}) {
  const c = campaign || {}
  const cond = c.conditions || {}
  const biz = c.business || {}
  const promo = c.promo || {}
  const kind = promoKind(promo.kind)
  const edu = isEduCampaign(c)
  const customer = customerFor(c)
  const name = pick(biz.name || c.name, edu ? '우리 학원' : '우리 가게')
  const owner = suggestOwner(c)
  const keywords = (cond.keywords || []).filter(Boolean)
  const mainKeyword = keywords[0] || '[확인 필요]'
  const targetChars = Number(cond.minChars) > 0 ? Number(cond.minChars) : 1200
  const photos = photosFor(c)
  const noMemo = !(c.memo && String(c.memo).trim())
  const voiceId = c.tone?.voice
  const headingN = headingCountValue(c)

  const parts = []

  parts.push(
    `너는 사장님·원장님을 대신해 '우리 ${edu ? '학원' : '가게'}' 홍보 블로그 글을 쓰는 도우미다. 체험단 후기가 아니라, 사장님이 직접 쓰는 홍보 글이다. 아래 확인된 정보와 오늘 메모만 근거로, 바로 붙여넣을 수 있는 원고를 써 줘.`
  )

  parts.push(
    [
      `## 절대 규칙`,
      `1. 근거 순서는 '가게·학원 기본 정보 → 오늘 메모 → 일반 상식'이다. 이 순서 밖의 내용은 사실처럼 쓰지 않는다.`,
      `2. 확인되지 않은 가격·수업료·시간·주소·전화·인원·수업 내용은 절대 지어내지 말고 [확인 필요]로 표시한다. 숫자를 그럴듯하게 채우지 않는다.`,
      `3. 공정위 협찬 문구, '제공받아 작성', 체험단·배너 관련 문장을 절대 넣지 않는다. 이 글은 사장님이 자기 가게·학원을 소개하는 글이다.`,
      `4. '내돈내산', '솔직컨슈머', '체험단'처럼 다른 사람 명의의 표현을 쓰지 않는다. 글은 ${owner ? `'${owner}'` : '사장님'} 1인칭 시점으로 쓴다.`,
      `5. 과장·최상급 표현(최고, 1위, 최저가, 보장, 강추, 대박)을 쓰지 않는다. ${edu ? "'성적 보장', '합격 보장', '전국 1위' 같은 표현은 절대 쓰지 않는다." : "'맛 보장', '최저가 보장' 같은 표현은 쓰지 않는다."}`,
      `6. 오늘 메모에 없는 수업·시술·매장 에피소드를 만들지 않는다. 메모에 없는 구체 경험은 문장 끝에 ' (확인)'을 붙인다.`,
      `7. AI 상투구를 쓰지 않는다: "입안 가득 퍼지는", "역대급", "강력 추천", "완벽한 조합", "다채로운", "결론적으로", "~어떨까요", "잊지 못할", "힐링", "눈길을 사로잡는", "세심한 배려", "사랑받는", "소중한 시간", "바쁜 일상 속".`,
      `8. "ㅋㅋ"·"ㅎㅎ"는 쓰지 않는다. 이모지는 정보 블록(📍⏰📞🚘)에서만 쓰고, 느낌표를 남발하지 않는다.`,
      `9. 지역+업종 키워드("${mainKeyword}")는 제목에 1회, 본문에 2~4회 자연스럽게 넣는다. 같은 키워드를 5회 넘게 반복하지 않는다.`,
      `10. 제목은 장식용 특수문자(느낌표·물음표·따옴표·쉼표·이모지) 없이 공백 포함 25자 이내다. 키워드를 앞쪽에 두고, 넘치면 뒤의 꼬리를 줄인다. 상호에 원래 들어간 & · - 는 그대로 둔다.`,
      `11. 본문은 "■ 📍 ${mainKeyword}"처럼 번호 없는 소제목 4개 이상, 한 문단 1~6줄로 쓴다(1~2줄 짧은 문단 허용). 사진 1~3장 + 설명 2~3줄 반복은 괜찮고, 사진-한 줄-사진만 피한다.`, 
    ].join('\n')
  )

  parts.push(
    [
      `## 가게·학원 기본 정보 (확인된 값만)`,
      `- 상호·학원명: ${line(name)}`,
      `- 글 명의(1인칭 주인): ${owner || '[확인 필요] — 상호로 대신한다'}`,
      `- 지역+메인 키워드(그대로 사용): ${mainKeyword}`,
      `- 업종: ${industryLabel(c.industry)}`,
      `- 글 성격: ${kind.label} — ${kind.desc}`,
      `- 주소: ${line(biz.address || cond.place)}`,
      `- 전화·문의: ${line(biz.phone)}`,
      `- ${edu ? '수업·운영 시간' : '영업시간'}: ${line(biz.hours)}`,
      `- 휴무(휴강): ${line(biz.holiday)}`,
      `- 주차: ${line(biz.parking)}`,
      `- ${edu ? '수업·교재·수강료' : '메뉴·가격'}: ${line(biz.menus)}`,
      `- 해시태그: ${cond.hashtags?.length ? cond.hashtags.join(' ') : '없으면 지역·업종·상호로 5~8개 직접 만든다'}`,
    ].join('\n')
  )

  if (noMemo) {
    parts.push(
      `## 오늘 메모\n(아직 없음) 확인된 정보만으로 담백하게 써 줘. 구체적인 오늘의 장면은 만들지 말고, 정보 안내 중심으로 쓴다.`
    )
  } else {
    parts.push(
      `## 오늘 메모 (사실 근거)\n${line(
        c.memo
      )}\n\n메모에 있는 장면만 살려서 구체적으로 써 줘. 메모에 없는 내용은 보태지 말고, 말이 짧고 정리가 안 돼 있어도 그대로 사실로 본다.`
    )
  }

  if (promo.painOn && String(promo.painReviews || '').trim()) {
    const block = painPromptBlock(analyzePains(promo.painReviews, c))
    if (block) parts.push(block)
  }

  if (c.references && String(c.references).trim()) {
    parts.push(
      `## 레퍼런스 (같은 키워드로 노출 중인 다른 블로그 글)\n소제목 흐름과 다루는 정보 항목만 참고해. 문장·표현은 그대로 쓰지 마.\n"""\n${String(
        c.references
      )
        .trim()
        .slice(0, 4000)}\n"""`
    )
  }

  if (voice?.samples && String(voice.samples).trim()) {
    parts.push(
      `## 내가 쓴 지난 글 (말투 참고용)\n말투·문장 길이·리듬만 참고하고 내용은 가져오지 마.\n"""\n${String(
        voice.samples
      )
        .trim()
        .slice(0, 3000)}\n"""`
    )
  }

  parts.push(
    [
      `## 글의 뼈대 (이 순서 그대로)`,
      `1. 제목 후보 3개를 먼저 쓰고, 가장 좋은 하나를 [제목]에 넣는다.`,
      `   - 패턴 A: [지역] [업종 키워드] [상호], [메모에서 뽑은 한 마디]`,
      `   - 패턴 B: [오늘 있었던 일 한 줄] — [상호]`,
      `   - 공백 포함 25자 이내, 모바일 2줄 이내. 최상급·감탄만 있는 제목, '후기·내돈내산' 꼬리말은 쓰지 않는다.`,
      `   - 25자를 넘으면 메모에서 뽑은 한 마디를 줄인다. 지역·업종 키워드와 상호는 남긴다.`,
      `2. 도입 2~4문단 — ${owner ? `"안녕하세요, ${owner}입니다."` : '"안녕하세요."'}로 시작해 바로 오늘 소식으로 들어간다. 인사만 있는 문단은 금지.`,
      `   - 글 성격이 '${kind.label}'이므로 ${kind.desc}에 맞는 톤으로 쓴다.`,
      `3. 첫 소제목은 지역+업종 키워드 그대로: "■ 📍 ${mainKeyword}".`,
      `4. 오늘 ${edu ? '수업' : '매장'} 이야기 소제목 1~2개: "■ ${slotEmoji(c.industry, 'mood')} ${edu ? kind.section : kind.shopSection}". 메모의 장면을 3~4문단으로 풀고, 사진 자리를 함께 둔다.`,
      `5. "■ ✅ ${edu ? '수업 안내' : '이용 안내'}" — 확인된 값만 리스트로: 상호 / 주소 / ${edu ? '수업 시간' : '영업시간'} / 휴무 / 문의 / 주차 / ${edu ? '수업·교재' : '메뉴·가격'}. 확인 안 된 값은 [확인 필요].`,
      `6. "■ 🙌 이런 분·${edu ? '학생' : '손님'}께 추천해요" — 리스트 3~5개. 누구에게 왜 맞는지 확인된 범위에서 쓴다.`,
      `7. "■ 📍 오시는 길·문의" — 📍 주소 / ⏰ ${edu ? '수업 시간' : '영업시간'} / 📞 문의 / 🚘 주차 + [지도] 자리.`,
      `8. "■ 💬 마무리" — 오늘 소감과 초대 문장 한두 문단. 구독·이웃·공감 요청은 넣지 않는다.`,
      `9. 해시태그: 지역·업종·상호·대표 ${edu ? '수업' : '메뉴'}로 5~8개.`,
    ].join('\n')
  )

  parts.push(
    [
      `## 문체`,
      `- 신뢰감 있는 존댓말 구어체. 한 편 안에서 말투를 섞지 않는다 (~합니다 / ~해요 중 하나로 통일).`,
      !isDefaultVoice(voiceId)
        ? `- 말투 선택: ${voicePromptOf(voiceId)} 이 말투가 위 문체 규칙보다 우선한다.`
        : null,
      `- 줄바꿈: ${
        c.tone?.lineMode === 'short'
          ? '모바일 짧은 줄형 — 한 문장을 2~3어절 단위로 끊는다'
          : '문장형 — 문장 단위로 한 줄씩'
      }`,
      `- 광고 문구처럼 들리는 감탄·과장 대신, 실제로 있었던 장면과 안내로 신뢰를 만든다.`,
      `- 음슴체·음성체·번역투를 쓰지 않고 표준어 구어체로 쓴다.`,
      `- 분량: 본문 공백 제외 ${targetChars}자 이상, 소제목 ${headingN ? `정확히 ${headingN}개` : '4~6개'}, [사진] 자리 8~12곳. 확인된 내용이 부족한데 억지로 늘리지 않는다.`,
    ]
      .filter((l) => l !== null && l !== undefined)
      .join('\n')
  )

  parts.push(
    [
      `## 사진 구성 (${edu ? '학원' : '가게'} 기본 순서)`,
      photos.map((t, i) => `${i + 1}. ${t}`).join(' / '),
      `본문에는 사진이 들어갈 자리를 [사진] 설명 형태로, 지도는 [지도] 네이버 지도 첨부로 남겨 줘.`,
      edu
        ? '학생 얼굴이 나오는 사진은 쓰지 말고, 쓰는 자리에는 "얼굴은 모자이크"라고 적어 줘.'
        : '손님 얼굴이 나오는 사진은 쓰지 말고, 쓰는 자리에는 "얼굴은 모자이크"라고 적어 줘.',
    ].join('\n')
  )

  if (c.faq) {
    parts.push(
      [
        `## 질문형 소제목 + FAQ (켜져 있음)`,
        `- 소제목 1~2곳을 실제로 검색하는 질문으로 바꾼다. 예) "수업은 몇 명이서 하나요?", "주차는 되나요?"`,
        `- 글 끝에 "## 자주 묻는 질문"으로 3개. 질문 한 줄 + 답 2~3문장. 확인된 사실만 쓴다.`,
      ].join('\n')
    )
  }

  parts.push(
    [
      `## 출력 형식`,
      `아래 표시를 그대로 쓰고, 설명·인사말 없이 복사하기 쉬운 일반 텍스트로만 답해 줘.`,
      ``,
      `[제목]`,
      `(제목 한 줄)`,
      ``,
      `[본문]`,
      `(본문 전체)`,
      ``,
      `[해시태그]`,
      `(한 줄)`,
      ``,
      `[사진 배치 팁]`,
      `1. (첫 사진 위치와 설명)`,
      `2. (지도를 넣을 위치)`,
      `3. (썸네일로 쓸 사진, 모자이크 대상)`,
      ``,
      `[게시 전 확인]`,
      `(상호·연락처·${edu ? '수업 시간' : '영업시간'}·지도·모자이크를 한두 문장으로 다시 짚어 주는 안내)`,
    ].join('\n')
  )

  parts.push(
    `마지막으로, 본문에서 [확인 필요]로 남긴 항목이 있으면 글 아래에 "확인 필요: …"로 한 줄 정리해 줘.`
  )

  return parts.join('\n\n')
}

/* ------------------------------------------------------------------ */
/* 완성본 화면에서 다시 쓸 때 묻는 질문                                  */
/* ------------------------------------------------------------------ */

const PROMO_INTERVIEW = {
  story: [
    '오늘 어떤 일이 있었나요? (수업·시술·매장에서 있었던 장면)',
    '손님·학생이 어떤 반응을 보였나요?',
    '이 장면에서 사장님·원장님이 특히 강조하고 싶은 점은요?',
    '이 글을 읽을 분들에게 마지막으로 하고 싶은 말은요?',
  ],
  recruit: [
    '새로 시작하는 반·시간표·메뉴를 알려 주세요.',
    '어떤 학생·손님을 받고 싶으신가요?',
    '상담·문의는 어떻게 받으시나요?',
    '지금 등록·방문하면 좋은 점이 있나요? (확인된 것만)',
  ],
  notice: [
    '무엇이 언제 바뀌나요? (휴무·시간 변경·이벤트)',
    '손님·학부모님이 꼭 알아야 할 점은요?',
    '대신 안내할 방법이 있나요? (전화·톡톡 등)',
    '이 소식을 언제까지 알려야 하나요?',
  ],
  tip: [
    '학부모·손님이 자주 묻는 질문은 무엇인가요?',
    '그 질문에 어떻게 답하고 계신가요?',
    '처음 오시는 분이 가장 헷갈려 하는 점은요?',
    '이 글에서 어떤 점을 꼭 기억하셨으면 하나요?',
  ],
}

export function promoQuestions(campaign = {}) {
  const kind = promoKind(campaign.promo?.kind)
  return PROMO_INTERVIEW[kind.id] || PROMO_INTERVIEW.story
}
