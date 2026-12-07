// 체험단 리뷰·가게 홍보 두 모드가 함께 쓰는 문장 도구
// (존댓말 다듬기, 문장 나누기, 조사 고르기)

export const pick = (v, fallback = '[확인 필요]') =>
  v && String(v).trim() ? String(v).trim() : fallback

// 받침에 따라 조사를 고른다 (예: '수업 1개' → '를', '교재' → '를')
export const josa = (word, withBatchim, withoutBatchim) => {
  // 끝에 붙은 괄호·따옴표·마침표는 빼고 마지막 글자로 판단한다.
  // 예: '대게 회 2인 (95,000원 상당)' → '당' → 을
  const t = String(word || '')
    .trim()
    .replace(/[)\]}>'"”’」』\s.!?,、]+$/, '')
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

export const joinClauses = (list) =>
  (list || [])
    .map((c) => polite(c))
    .filter(Boolean)
    .join(' ')

export const unique = (list) => Array.from(new Set((list || []).filter(Boolean)))

// 제목·해시태그처럼 짧아야 하는 곳에 쓰는 상호 — 앞 두 단어, 14자까지.
export const shortName = (name) => {
  const text = String(name || '').trim()
  if (!text) return ''
  const parts = text.split(/\s+/).filter(Boolean)
  const joined = parts.slice(0, 2).join(' ')
  const out = joined.length <= 14 ? joined : parts[0] || text
  return out.length <= 14 ? out : out.slice(0, 14).trim()
}

export const cut = (text, max) => {
  const t = String(text || '').trim()
  if (t.length <= max) return t
  const sliced = t.slice(0, max - 1)
  const atSpace = sliced.lastIndexOf(' ')
  return `${(atSpace > max * 0.55 ? sliced.slice(0, atSpace) : sliced).trim()}…`
}
