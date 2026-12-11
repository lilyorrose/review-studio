// 문체·줄바꿈을 바꿀 때 '원고가 망가지지 않았는지' 확인하는 잠금장치.
//
// 원고AI_라이트 agents/writer.py의 restyle()은 문체를 바꾼 뒤
// 숫자·키워드 횟수·소제목 문구·태그가 하나라도 달라지면 적용을 거부하고 이전 원고를 유지한다.
// 리뷰 스튜디오에서는 '문장형으로 / 짧은 줄로 / 가독성 줄바꿈'처럼 코드가 본문을 고치는 순간에
// 같은 검사를 돌려, 바뀐 것이 줄바꿈뿐인지 화면에서 바로 알려 준다.

const fold = (s) => String(s || '').replace(/\s+/g, '')
const stripMarks = (s) => String(s || '').replace(/\*\*|==/g, '').replace(/^\s*#{1,3}\s*/gm, '')

/** 사진·지도 자리를 뺀 실제 글자(공백 제외) */
export function contentChars(body) {
  return fold(
    String(body || '')
      .split('\n')
      .filter((l) => !/^\s*\[(사진|지도|배너|동영상|영상|GIF)/.test(l))
      .join('\n')
      .replace(/^\s*#{1,3}\s*/gm, '')
      .replace(/\*\*|==/g, '')
  ).length
}

/** 숫자 묶음 (가격·시간·전화·평수) — 문체를 바꿔도 그대로여야 한다. */
export const numbersIn = (text) => Array.from(new Set(String(text || '').match(/\d[\d,:.]*/g) || [])).sort()

/** 소제목(■ … / ## …) 문구와 순서 */
export const headingsIn = (body) =>
  String(body || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(#{2,3}\s|■)/.test(l))
    .map((l) => stripMarks(l).trim())

/** 해시태그 묶음 */
export const tagsIn = (text) =>
  Array.from(new Set(String(text || '').match(/#[^\s#,.、()<>"'“”]+/g) || [])).sort()

/** 비교용 스냅샷 */
export function snapshot(draft = {}, keywords = []) {
  const title = draft.title || ''
  const body = draft.body || ''
  const hashtags = draft.hashtags || ''
  const whole = `${title}\n${body}\n${hashtags}`
  return {
    numbers: numbersIn(whole),
    headings: headingsIn(body),
    tags: tagsIn(`${body} ${hashtags}`),
    chars: contentChars(body),
    keywords: (keywords || []).map((kw) => ({ kw, count: fold(whole).split(fold(kw)).length - 1 })),
  }
}

/**
 * 바꾸기 전/후를 비교한다. 줄바꿈만 바뀌었으면 {ok: true, changes: []}.
 * @returns {{ok: boolean, changes: string[]}}
 */
export function compareInvariants(before, after) {
  const changes = []
  const diff = (a, b) => JSON.stringify(a) !== JSON.stringify(b)
  if (diff(before.numbers, after.numbers)) {
    const missing = before.numbers.filter((n) => !after.numbers.includes(n))
    const added = after.numbers.filter((n) => !before.numbers.includes(n))
    changes.push(
      `숫자가 달라졌어요${missing.length ? ` (빠짐: ${missing.join(', ')})` : ''}${added.length ? ` (추가: ${added.join(', ')})` : ''}`
    )
  }
  if (diff(before.headings, after.headings)) changes.push('소제목 문구나 순서가 달라졌어요')
  if (diff(before.tags, after.tags)) {
    const missing = before.tags.filter((t) => !after.tags.includes(t))
    const added = after.tags.filter((t) => !before.tags.includes(t))
    changes.push(`해시태그가 달라졌어요${missing.length ? ` (빠짐: ${missing.join(' ')})` : ''}${added.length ? ` (추가: ${added.join(' ')})` : ''}`)
  }
  if (before.chars !== after.chars) changes.push(`글자 수가 ${before.chars}자 → ${after.chars}자로 달라졌어요`)
  before.keywords.forEach((k, i) => {
    const now = after.keywords[i]
    if (!k.kw || !now) return
    if (k.count !== now.count) changes.push(`필수 키워드 "${k.kw}"가 ${k.count}회 → ${now.count}회로 달라졌어요`)
  })
  return { ok: changes.length === 0, changes }
}
