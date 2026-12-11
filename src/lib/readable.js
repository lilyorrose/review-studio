// 가독성 줄바꿈 — 네이버 블로그(대부분 폰으로 읽는다) 모양으로 본문을 다듬는다. AI 없이 코드로.
//
// 규칙 (원고AI_라이트 core/readable.py 방식을 이식)
//  · 한 줄 = 한 문장. 긴 문장은 쉼표·연결어미(~고·~며·~는데·~지만…)에서 한 번 더 끊는다.
//    → 어절 2~3개로 무조건 자르던 예전 방식은 "평일 12시 반에 갔더니 / 대기 15분"처럼 어색하게 끊겼다.
//  · 원래 문단(생각 한 덩어리) 사이에는 빈 줄. 한 덩어리가 길면 문장 3개마다 빈 줄.
//  · **볼드**·==형광펜== 표시가 줄을 넘어가면 줄마다 닫고 다음 줄에서 다시 연다.
//  · 소제목(■·##)·사진 자리([사진]·[지도])·해시태그 줄은 건드리지 않는다.
//  · 글자 수(공백 제외)와 내용은 바뀌지 않는다. 줄바꿈만 바뀐다.
//
// PC 화면은 한 줄이 길어도 읽히지만 폰은 12~18자에서 줄이 바뀌므로, 기본 기준을 36자로 잡는다.
// (어절 단위 '짧은 줄'을 원하면 maxLen을 20으로 낮춰 쓴다 → shortline.js의 toShortLines)

const SENT_END = /(?<=[.!?…])["'”’)\]]*\s+/
const BREAK_AT =
  /(?:,|고|며|는데|은데|인데|지만|면|니까|라서|어서|아서|으며|이고|하고|하며|해서|하면|되고|되며|거나|므로|면서|도록|는지|은지|더니)\s/g

// 이 줄들은 한 덩어리로 둔다 — 소제목·사진 자리·해시태그·공정위 문구·목록 한 줄.
const KEEP =
  /^\s*(?:#{1,3}\s|■|\[(?:사진|지도|배너|동영상|영상|GIF|구분선|해시태그|확인 필요)|이 포스팅은|이 글은|#\S|(?:[-•*・✔◇◆▪▫](?!\*))\s|\d{1,2}\.\s)/

/** 서식 표시(**·==)를 뺀 길이. 줄 길이를 잴 때 쓴다. */
export const plainLen = (s) => String(s || '').replace(/\*\*|==/g, '').length

/** 괄호([사진]·[확인 필요]) 안쪽에서는 끊지 않는다. **·== 는 끊은 뒤 balanceMarkers가 줄마다 닫아 준다. */
function balancedCut(line, cut) {
  const before = line.slice(0, cut)
  const brackets = (before.match(/\[/g) || []).length - (before.match(/\]/g) || []).length
  return brackets <= 0
}

/**
 * 긴 줄 하나를 쉼표·연결어미 뒤에서 끊는다. (가운데에 가까운 자리를 고르고, 양쪽이 너무 짧으면 안 끊는다)
 * @returns {string[]} 끊은 줄들
 */
export function splitLongLine(line, maxLen = 36, minLen = 10) {
  const text = String(line || '')
  if (plainLen(text) <= maxLen) return [text]
  const mid = text.length / 2
  // 끊을 자리 후보를 모은다. 가운데에 가까운 곳을 고르되, 6자 안쪽으로 비슷하면
  // 더 뒤(문장이 더 완결되는 자리)를 고른다 — "좋다고 / 해서"처럼 어색하게 끊기지 않게.
  const cuts = []
  for (const m of text.matchAll(BREAK_AT)) {
    const cut = m.index + m[0].length
    const left = text.slice(0, cut).trimEnd()
    const right = text.slice(cut).trimStart()
    if (plainLen(left) < minLen || plainLen(right) < minLen) continue
    if (!balancedCut(text, cut)) continue
    cuts.push({ cut, dist: Math.abs(cut - mid) })
  }
  let best = -1
  if (cuts.length) {
    const nearest = Math.min(...cuts.map((c) => c.dist))
    best = Math.max(...cuts.filter((c) => c.dist <= nearest + 6).map((c) => c.cut))
  }
  if (best < 0) {
    // 끊을 쉼표·연결어미가 없는 아주 긴 줄만 띄어쓰기 가운데에서 한 번 끊는다.
    if (plainLen(text) > maxLen * 1.6) {
      const spaces = [...text.matchAll(/\s+/g)].map((m) => m.index)
      const ok = spaces.filter(
        (i) =>
          i > 0 &&
          plainLen(text.slice(0, i)) >= minLen &&
          plainLen(text.slice(i)) >= minLen &&
          balancedCut(text, i)
      )
      if (ok.length) best = ok.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0]
    }
    if (best < 0) return [text]
  }
  return [
    ...splitLongLine(text.slice(0, best).trimEnd(), maxLen, minLen),
    ...splitLongLine(text.slice(best).trimStart(), maxLen, minLen),
  ]
}

/** 문장 단위로 나눈다. (마침표·물음표·느낌표·말줄임표 뒤 공백) */
export function splitSentences(text) {
  return String(text || '')
    .split(SENT_END)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 줄을 넘어간 **·== 표시를 줄마다 닫고 다음 줄에서 다시 연다. */
export function balanceMarkers(lines) {
  const out = []
  let openBold = false
  let openMark = false
  for (const raw of lines) {
    let line = raw
    if (openMark) line = `==${line}`
    if (openBold) line = `**${line}`
    openBold = (line.match(/\*\*/g) || []).length % 2 === 1
    openMark = (line.match(/==/g) || []).length % 2 === 1
    out.push(line + (openMark ? '==' : '') + (openBold ? '**' : ''))
  }
  return out.map((l) => l.replace(/\*\*\s*\*\*/g, '').replace(/==\s*==/g, ''))
}

/** 한 덩어리(빈 줄로 갈린 문단)를 줄 목록으로 바꾼다. end는 그 줄에서 문장이 끝났는지. */
function formatChunk(chunkText, maxLen) {
  const rows = []
  for (const raw of String(chunkText || '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (KEEP.test(line)) {
      rows.push({ text: line, end: false })
      continue
    }
    const sentences = splitSentences(line)
    // 이모지·짧은 꼬리("^^", ":)")는 앞 문장에 붙인다.
    const merged = []
    for (const s of sentences) {
      const tail = s.replace(/[\w가-힣]/g, '')
      if (merged.length && plainLen(tail) === plainLen(s) && plainLen(s) <= 4) {
        merged[merged.length - 1] += ` ${s}`
      } else {
        merged.push(s)
      }
    }
    for (const sentence of merged) {
      const parts = splitLongLine(sentence, maxLen)
      parts.forEach((p, i) => rows.push({ text: p, end: i === parts.length - 1 }))
    }
  }
  return rows
}

/**
 * 본문 전체를 읽기 좋은 줄·빈 줄 구조로 다시 짠다. 글자 수(공백 제외)는 그대로.
 * @param {string} body
 * @param {{maxLen?: number, blankEvery?: number, bySentence?: boolean}} [options]
 * @returns {{text: string, changed: boolean}}
 */
export function toReadableLines(body, { maxLen = 36, blankEvery = 3, bySentence = true } = {}) {
  const src = String(body || '').replace(/\r\n?/g, '\n')
  if (!src.trim()) return { text: src, changed: false }
  const lines = []
  for (const block of src.split(/\n\s*\n/)) {
    const rows = formatChunk(block, maxLen)
    if (!rows.length) continue
    if (lines.length) lines.push('')
    const totalEnds = rows.filter((r) => r.end).length
    let since = 0
    let done = 0
    rows.forEach((r) => {
      lines.push(r.text)
      if (r.end) {
        since += 1
        done += 1
      }
      // 긴 덩어리는 문장 3개마다 숨 쉬기 (문장이 끝난 줄 뒤에만, 남은 문장이 2개 이상일 때)
      if (bySentence && r.end && blankEvery > 0 && since >= blankEvery && totalEnds - done >= 2) {
        lines.push('')
        since = 0
      }
    })
  }
  const text = balanceMarkers(lines)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd()
  return { text, changed: text !== src }
}

/** 줄바꿈을 지우고 남는 실제 글자(서식 표시·사진 자리 제외) — 내용이 그대로인지 확인할 때. */
export function contentChars(body) {
  return String(body || '')
    .split('\n')
    .filter((l) => !/^\s*\[(사진|지도|배너|동영상|영상|GIF)/.test(l))
    .join('\n')
    .replace(/^\s*#{1,3}\s*/gm, '')
    .replace(/\*\*|==/g, '')
    .replace(/\s/g, '')
}
