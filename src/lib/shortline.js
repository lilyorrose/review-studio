// 문장형 본문을 모바일에서 읽기 좋은 '2~3어절 짧은 줄'로 바꾼다.
const KEEP = /^\s*(#{1,3}\s|■|▶|\[사진|\[지도|이 포스팅은|이 글은|#\w)/

function chunkSentence(sentence) {
  const words = sentence.split(/\s+/).filter(Boolean)
  if (words.length <= 3) return [sentence.trim()]
  const GLUE = new Set(['수', '것', '게', '줄', '데', '뿐', '만큼', '듯', '채', '지', '걸', '척', '대로'])
  const lines = []
  let i = 0
  let toggle = 0
  while (i < words.length) {
    const size = toggle % 2 === 0 ? 2 : 3
    let take = size
    // 마지막 조각이 1어절만 남으면 앞 조각에서 하나 가져온다.
    if (words.length - i - take === 1) take += 1
    // '수 있는', '것 같아요'처럼 붙어 읽혀야 하는 말은 앞으로 당긴다.
    while (i + take < words.length && GLUE.has(words[i + take]) && take < 5) take += 1
    lines.push(words.slice(i, i + take).join(' '))
    i += take
    toggle += 1
  }
  return lines
}

export function toShortLines(body) {
  const src = String(body || '')
  if (!src.trim()) return { text: src, changed: false }

  const lines = src.split('\n')
  const out = []

  lines.forEach((lineText) => {
    const trimmed = lineText.trim()
    if (!trimmed) {
      out.push('')
      return
    }
    if (KEEP.test(trimmed)) {
      out.push(trimmed)
      return
    }
    // 이미 짧은 줄형이면 그대로 둔다.
    if (trimmed.split(/\s+/).length <= 4) {
      out.push(trimmed)
      return
    }
    const sentences = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean)
    sentences.forEach((sentence, idx) => {
      out.push(...chunkSentence(sentence))
      if (idx < sentences.length - 1) out.push('')
    })
  })

  // 빈 줄 3개 이상은 1개로 정리
  const text = out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()

  return { text, changed: text !== src }
}

export function toSentenceLines(body) {
  const src = String(body || '')
  if (!src.trim()) return { text: src, changed: false }
  const out = []
  src.split('\n').forEach((lineText) => {
    const trimmed = lineText.trim()
    if (!trimmed) {
      out.push('')
      return
    }
    if (KEEP.test(trimmed)) {
      out.push(trimmed)
      return
    }
    const sentences = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean)
    out.push(...sentences)
  })
  const text = out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()
  return { text, changed: text !== src }
}
