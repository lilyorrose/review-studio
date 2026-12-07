// 글 길이 3단 — 프롬프트 목표 글자 수와 내장 생성기 분량에 함께 쓴다.
export const LENGTH_PRESETS = [
  { id: 'short', chars: 1000, label: '1000자 이내', desc: '핵심만 짧게' },
  { id: 'normal', chars: 1500, label: '1500자 (기본)', desc: '기본 분량' },
  { id: 'long', chars: 2000, label: '2000자 이상', desc: '자세하게' },
]

export const lengthPreset = (id) =>
  LENGTH_PRESETS.find((p) => p.id === id) || LENGTH_PRESETS[1]

export const lengthChars = (id) => lengthPreset(id).chars

export const lengthLabel = (id) => lengthPreset(id).label
