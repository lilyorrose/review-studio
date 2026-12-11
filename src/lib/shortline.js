// 본문을 폰에서 읽기 좋은 줄로 바꾼다.
//
// 예전에는 어절 2~3개로 무조건 잘라서 "평일 12시 반에 갔더니 / 대기 15분"처럼
// 문장이 어색하게 끊겼다. 이제는 readable.js(원고AI_라이트 core/readable.py 이식)가
// 문장을 먼저 나누고, 긴 줄만 쉼표·연결어미(~고·~는데·~지만) 뒤에서 끊는다.
//  · 짧은 줄형 — maxLen 20자 (한 줄 8~15자가 되도록 자연스러운 자리에서 끊는다)
//  · 문장형   — 한 줄 = 한 문장
import { toReadableLines } from './readable.js'

export function toShortLines(body) {
  return toReadableLines(body, { maxLen: 20, blankEvery: 3 })
}

export function toSentenceLines(body) {
  return toReadableLines(body, { maxLen: 100000, blankEvery: 0 })
}
