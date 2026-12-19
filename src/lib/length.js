// 글 길이 3단 — 글을 뽑을 때의 기본 작성 목표. 검수 통과 기준이 아니다.
// 통과 기준은 캠페인별 체험단 최소 글자 수(conditions.minChars)이고,
// 검수 눈금은 checks.js의 CHAR_TIERS(1,000 최소 / 1,300 안정권 / 1,800 지선 기준)다.
// 1,500은 눈금에 없는 '기본 작성 목표' 값이라 화면에 '목표'라고만 적으면 기준이 충돌한다.
export const LENGTH_PRESETS = [
  { id: 'short', chars: 1000, label: '1000자 (짧게)', chipLabel: '짧게 1,000자+', desc: '핵심만 짧게' },
  { id: 'normal', chars: 1500, label: '1500자 (기본 작성 목표)', chipLabel: '보통 1,500자+', desc: '기본 작성 목표' },
  { id: 'long', chars: 2000, label: '2000자 (자세하게)', chipLabel: '자세하게 2,000자+', desc: '자세하게' },
]

export const lengthPreset = (id) =>
  LENGTH_PRESETS.find((p) => p.id === id) || LENGTH_PRESETS[1]

export const lengthChars = (id) => lengthPreset(id).chars

export const lengthLabel = (id) => lengthPreset(id).label

// 원터치 칩에 쓰는 짧은 이름 ('짧게 1,000자+')
export const lengthChipLabel = (id) => lengthPreset(id).chipLabel
