// 작성 과정 문장(메타 발화) — 원고에 새어 나온 "브리프·제공된 정보·확인 필요" 같은 설명을 찾아낸다.
//
// 왜 필요한가: AI에게 사실을 넘기면, AI가 그 사실과 함께 "제공된 자료 기준으로" "확인 필요"처럼
// 자기 작업 과정을 원고에 옮겨 적는다. 독자에게는 그게 곧 'AI 티'다.
// 원고AI_라이트 core/meta_talk.py의 패턴을 옮기되, 정상 후기 문장을 잘못 잡지 않도록
// '자료·제공된' 뒤에 오는 말을 좁혔다. (예: "제공된 수건은 깨끗했어요"는 잡지 않는다)
//
// 쓰임은 두 겹이다.
//  1) 예방 — AI에게 넘기는 메모·레퍼런스에서 이런 문장을 빼고 보낸다. (stripMetaTalk)
//  2) 검출 — 생성된 본문에 남아 있으면 문장을 그대로 인용해 검수 패널에 띄운다. (metaTalkSentences)
// 지적은 인용만 하고 글을 지우지 않는다. (사람이 확인)

// 원고 안의 [확인 필요]·(확인)는 '확인해야 할 자리' 표시라 메타 문장이 아니다. 검사 전에 가린다.
const PLACEHOLDER = /\[확인 필요\]|\(확인\)|\[확인\]/g

export const META_PATTERNS = [
  { re: /브리프/, why: '작업 지시(브리프)를 언급했어요' },
  { re: /(?:제공|수집|정리|분석)(?:된|한)\s*(?:정보|자료|내용|사실|문장|텍스트|설명|메모|안내문)/, why: '넘겨받은 정보를 설명하는 문장이에요' },
  { re: /제공해\s*(?:주신|받은)\s*(?:정보|자료|내용|사실|설명|메모)/, why: '넘겨받은 정보를 설명하는 문장이에요' },
  { re: /(?:제공|수집|정리|분석)(?:된|한)\s*자료|자료(?:를|가|에|의)\s*(?:바탕|기반|따라|보면|기준)/, why: '자료를 근거로 쓴다는 설명이에요' },
  { re: /확인(?:이\s*)?필요/, why: '"확인 필요"는 원고에 쓰는 말이 아니라 저를 위한 표시예요' },
  { re: /확인되지\s*(?:않|못)|확인된\s*정보.{0,12}아니/, why: '확인 여부를 독자에게 설명하고 있어요' },
  { re: /단정(?:할\s*수\s*없|하[기긴].{0,8}어렵|하지\s*못)/, why: '근거의 한계를 변명하는 문장이에요' },
  { re: /(?:작성|분석)\s*(?:과정|지침|메모)/, why: '작성 과정을 설명하고 있어요' },
  { re: /근거가?\s*(?:부족|없)/, why: '근거가 없다고 설명하고 있어요' },
  { re: /경고(?:가|를|에\s*따라|에\s*의해|는)/, why: '수집 경고를 원고에 옮겼어요' },
  { re: /(?:매장|가게|업체|대상).{0,35}(?:특정.{0,8}(?:못|실패|불가)|일치\s*여부)/, why: '어느 매장인지 확정하지 못했다고 설명하고 있어요' },
  { re: /요청하신|요청하신 대로|요청하신 내용/, why: '요청받은 일을 설명하고 있어요' },
  { re: /제공해\s*드린|아래와\s*같이\s*작성|다음은\s*.{0,20}(?:정보|내용|안내)입니다/, why: 'AI가 안내문처럼 말하고 있어요' },
  { re: /AI가?\s*작성|인공지능이?\s*작성|챗봇이?\s*작성/, why: 'AI가 썼다고 밝히는 문장이에요' },
]

// 원고에서 확실히 지워도 되는(생성 직후 정리 단계에서 쓰는) 강한 패턴.
const STRONG = [
  /브리프/,
  /(?:제공|수집|정리|분석)(?:된|한)\s*(?:정보|자료|내용|사실|문장|텍스트|설명|메모|안내문)/,
  /제공해\s*(?:주신|받은)\s*(?:정보|자료|내용|사실|설명|메모)/,
  /확인(?:이\s*)?필요/,
  /확인되지\s*(?:않|못)/,
  /단정(?:할\s*수\s*없|하[기긴].{0,8}어렵)/,
  /(?:작성|분석)\s*(?:과정|지침|메모)/,
  /근거가?\s*(?:부족|없)/,
  /요청하신/,
  /제공해\s*드린/,
]

const SENT_SPLIT = /(?<=[.!?。])\s+|\n+/

const maskPlaceholders = (s) => String(s || '').replace(PLACEHOLDER, '')

/** 문장 하나가 작성 과정 설명인지. 맞으면 {why}를 돌려준다. */
export function metaTalkOf(sentence) {
  const t = maskPlaceholders(sentence)
  if (!t.trim()) return null
  const hit = META_PATTERNS.find((p) => p.re.test(t))
  return hit ? { why: hit.why } : null
}

/** 확실한 작성 과정 문장인지 (생성 직후 정리용) */
export function isStrongMetaTalk(text) {
  const t = maskPlaceholders(text)
  return STRONG.some((re) => re.test(t))
}

/**
 * 본문·제목·해시태그에서 작성 과정 문장을 문장 단위로 찾는다.
 * @returns {{quote: string, why: string, where: 'title'|'body'|'hashtags'}[]}
 */
export function metaTalkSentences({ title = '', body = '', hashtags = '', limit = 10 } = {}) {
  const out = []
  const scan = (text, where) => {
    for (const raw of String(text || '').split(SENT_SPLIT)) {
      const sentence = raw.trim()
      if (!sentence) continue
      // [사진]·[지도] 자리는 원고에 남는 표시라 검사하지 않는다.
      if (/^\s*\[(사진|지도|배너|동영상|영상|GIF)/.test(sentence)) continue
      if (!maskPlaceholders(sentence).trim()) continue // [확인 필요]만 있는 줄
      const found = metaTalkOf(sentence)
      if (found) out.push({ quote: sentence, why: found.why, where })
    }
  }
  scan(title, 'title')
  scan(String(body || '').split('\n').map((l) => l.trim()).join('\n'), 'body')
  scan(hashtags, 'hashtags')
  return out.slice(0, limit)
}

/**
 * AI에게 넘기기 전에 쓰는 텍스트에서 작성 과정 문장을 덜어 낸다. (원문은 건드리지 않는다)
 * 문장을 지우고 남은 빈 줄만 정리한다.
 */
export function stripMetaTalk(text) {
  const src = String(text || '')
  if (!src.trim()) return src
  const kept = []
  for (const chunk of src.split('\n')) {
    const sentences = chunk.split(/(?<=[.!?。])\s+/).map((s) => s.trim()).filter(Boolean)
    const left = sentences.filter((s) => !metaTalkOf(s))
    if (left.length) kept.push(left.join(' '))
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
