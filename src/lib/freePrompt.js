// 무료 AI(써니랩 /api/review-draft → pollinations)에 보내는 '짧은 지시문'.
// 무료 경로는 IP당 45초에 1번만 답하고 아주 긴 지시문은 잘리기 때문에,
// 규칙 전체(buildPrompt, 15,000자) 대신 꼭 필요한 조건과 내 소감만 추려 3,000자 안쪽으로 보낸다.
// 형식 장치(3줄 요약·✔ 정보·좋은 점/아쉬운 점·해시태그)는 AI가 빠뜨려도 코드가 다시 채운다(generation.js ensureDevices).
import { industryLabel } from './templates.js'
import { lengthChars } from './length.js'
import { stripMetaTalk } from './metaTalk.js'
import { headingCountValue } from './headings.js'
import { voicePromptOf, isDefaultVoice } from './voiceStyle.js'

const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim()

export function buildFreePrompt(campaign) {
  const c = campaign || {}
  const cond = c.conditions || {}
  const biz = c.business || {}
  const place = c.placeInfo || {}
  const name = clean(biz.name || place.name || c.name)
  // 작성 과정 문장("제공된 정보", "브리프", "확인 필요")은 AI에게 넘기기 전에 덜어 낸다.
  const memo = stripMetaTalk(String(c.memo || '').trim())
  const noMemo = !memo
  const baseTarget = Math.max(Number(cond.minChars) || 0, lengthChars(c.length))
  // 소감이 없으면 노마드 GPTs처럼 안내 블록으로 분량을 만든다. ('짧게(1000자)' 선택은 지킴)
  const target = noMemo && c.length !== 'short' ? Math.max(baseTarget, 1500) : baseTarget
  const keywords = (cond.keywords || []).filter(Boolean)
  const style = c.tone?.referenceStyle || 'custom-gpt'
  const numbered = style === 'gpts'
  const intro = clean(stripMetaTalk(cond.intro || place.description || ''))
  const address = clean(biz.address || cond.place || place.address)
  const phone = clean(biz.phone || place.phone)
  const hours = clean(biz.hours || place.hoursText)
  const parking = clean(biz.parking || place.parking)
  const menu = clean(biz.menus)
  const companionMatch = memo.match(/(남자친구|오빠|여자친구|친구|남편|와이프|엄마|아빠|언니|동생|가족)/)
  const companion = companionMatch ? companionMatch[1] : ''
  const provide = clean(cond.provide)
  const fair =
    cond.needFairTrade === false
      ? ''
      : provide
      ? `${name}에서 ${provide}을 제공받아 작성했습니다.`
      : `${name}에서 체험을 제공받아 작성했습니다.`

  const headingN = headingCountValue(c)
  const voiceId = c.tone?.voice
  const headingRule = numbered
    ? `소제목은 "■ 1. 위치", "■ 2. 규모와 시설"처럼 ■ + 번호 + 짧은 한 줄. 총 ${headingN || 6}개.`
    : `소제목은 "■ 📍 위치", "■ 🎯 직접 해 본 게임"처럼 ■ + 이모지 1개 + 짧은 한 줄. 총 ${headingN || '5~7'}개. 번호는 쓰지 않는다.`

  const lines = [
    `너는 네이버 블로그 체험단 후기를 쓰는 한국어 작가다. 아래 [업체 정보]와 [내 소감]만 사실로 쓰고, 없는 사실은 지어내지 마라.`,
    '',
    `[규칙]`,
    isDefaultVoice(voiceId)
      ? `- 존댓말 구어체(~했어요/~더라고요). 반말·"자~"·"ㅋㅋ" 금지.`
      : `- 말투: ${voicePromptOf(voiceId)}`,
    `- 한 줄은 2~4어절로 짧게 끊고, 한 문단은 1~5줄. 폰에서 읽기 좋게.`,
    `- 소감 원문을 그대로 베끼지 말고, 말버릇·중복을 덜어 자연스러운 문장으로 다듬어라. 문장을 중간에서 자르지 마라.`,
    `- 소감에 없는 가격·영업시간·주차·전화·메뉴는 쓰지 말고 [확인 필요]로 둔다.`,
    noMemo
      ? `- 소감이 없어도 위 구성을 모두 채워 **반드시 공백 제외 ${target}자 이상**으로 쓴다. 짧게 요약하지 말고, 위치·오시는 길·방문 전 확인·이용 순서·추천 대상·체크리스트·총평을 문단으로 풀어 쓴다.`
      : null,
    noMemo
      ? `- 소감이 없으니 맛·향·식감·직원 응대·대기 시간·만족도 같은 경험은 만들지 않는다. 대신 이용 방법·방문 준비·확인할 점을 자세히 안내한다.`
      : null,
    `- "제공된 자료·브리프·수집된 정보·확인 필요"처럼 작업 과정을 설명하는 말은 본문에 쓰지 마라.`,
    `- 두피·탈모·피부·의료·건강기능식품 업종은 치료·완치·재생·발모·"개선됐어요"·"부작용 없음" 같은 효능 단정을 쓰지 마라.`,
    `- ${headingRule}`,
    `- 사진 자리는 문단 사이에 "[사진] 설명" 한 줄로 ${Math.max(12, Number(cond.photoMin) || 15)}곳 넣는다.`,
    '',
    `[업체 정보]`,
    `- 상호: ${name}`,
    `- 업종: ${industryLabel(c.industry)}`,
    address ? `- 주소: ${address}` : null,
    phone ? `- 전화: ${phone}` : null,
    hours ? `- 영업시간: ${hours}` : `- 영업시간: 확인 안 됨([확인 필요])`,
    parking ? `- 주차: ${parking}` : `- 주차: 확인 안 됨([확인 필요])`,
    menu ? `- 메뉴·이용 요금: ${menu}` : null,
    intro ? `- 업체 소개(인용 가능): ${intro.slice(0, 400)}` : null,
    keywords.length ? `- 필수 키워드(제목 1회, 본문 2회 이상 그대로): ${keywords.join(', ')}` : null,
    companion ? `- 함께 간 사람: ${companion}` : null,
    `- 글자 수: 공백 제외 ${target}자 이상`,
    '',
    `[내 소감]`,
    noMemo
      ? `(없음) 방문은 했고 소감은 아직 적지 않았다. 위 [업체 정보]에서 확인된 사실과 이용 안내로 위 구성을 모두 채워 ${target}자 이상으로 써라.`
      : memo.slice(0, 1200),
    '',
    `[글 순서]`,
    fair ? `1. 맨 위에 공정위 문구 한 줄: "${fair}" → 빈 줄` : null,
    `2. "안녕하세요!" 인사 → 빈 줄`,
    `3. 지역+업종+동행이 들어간 롱테일 문장 한 줄(30~60자). 필수 키워드 첫 번째(${keywords[0] || '지역+업종'})를 글자 그대로 넣는다`,
    `4. 빈 줄 → "■ ✅ 3줄 요약" 아래 "・ "로 시작하는 3줄(① 어디에 있는 무엇 ② 확인된 사실 ③ 소감 요약)`,
    `   바로 이어서 "✔ 주소 : ..." "✔ 영업시간 : ..." "✔ 주차 : ..." 3줄(모르면 [확인 필요])`,
    `5. 소제목과 본문 — 소감을 장면 순서대로. 아쉬운 점은 여기서 길게 쓰지 말고 마무리 블록에 1줄.`,
    noMemo ? `5-1. "■ 🧭 이용 순서는 이렇게" — 방문해서 무엇부터 하면 되는지 순서대로(접수→주문·상담→이용→계산)` : null,
    noMemo ? `5-2. "■ 📷 사진은 이렇게 남겨 보세요" — 찍을 컷과 주의점(얼굴 모자이크)` : null,
    noMemo ? `5-3. "■ 🎒 가기 전에 챙기면 좋은 것" — 예약 확인·결제 수단·준비물` : null,
    noMemo ? `5-4. "■ ✅ 방문 전에 확인하면 좋은 점" — 영업시간·휴무·주차·예약을 확인하라는 안내(모르는 값은 [확인 필요])` : null,
    `6. "■ ✅ 좋은 점과 아쉬운 점" → "좋은 점" 아래 "1. " "2. " "3. ", "아쉬운 점" 아래 "1. " (완결된 존댓말 문장)`,
    `7. "■ 💬 총평" — 이번 방문 요약 + 재방문 의사 한두 문장`,
    `8. "[지도] 네이버 지도 ${name} 첨부" 한 줄`,
    `9. "[해시태그]" 한 줄 — ${keywords.length ? keywords.map((k) => `#${k.replace(/\\s+/g, '')}`).join(' ') + ' 를 반드시 포함하고, ' : ''}지역+업종·지역+메뉴·상황 태그를 합쳐 8~12개`,
    '',
    `[출력 형식] 설명 없이 아래 두 칸만.`,
    `[제목] 공백 포함 25자 이내 한 줄`,
    `[본문] 위 순서대로 쓴 본문 전체`,
  ]
    .filter((l) => l !== null && l !== false)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return lines.slice(0, 3600)
}
