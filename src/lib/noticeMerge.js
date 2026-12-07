// 안내문 파서 결과(parseNotice)를 캠페인 입력칸에 합치는 공통 규칙.
// 1단계(안내문 칸)와 0단계(체험단 링크 아래 붙여넣기 칸)가 같은 규칙을 쓰도록 한 곳에 둔다.

import { isMissing } from './store.js'

export const BIZ_FIELDS = [
  ['name', '상호'],
  ['address', '주소'],
  ['phone', '전화'],
  ['hours', '영업시간'],
  ['holiday', '정기휴무'],
  ['parking', '주차'],
  ['menus', '메뉴·가격'],
]

const isFound = (value) =>
  Array.isArray(value)
    ? value.length > 0
    : value !== null && value !== '' && value !== false && value !== undefined

/**
 * parseNotice 결과를 캠페인에 합친다.
 * - 조건: 안내문에서 찾은 값만 덮어쓴다.
 * - 매장 정보: 빈 칸이거나 '확인 필요'일 때만 채운다. (플레이스에서 받은 실제 정보를 애매한 문구로 덮지 않는다)
 */
export function noticeToPatch(campaign, result, text) {
  const merged = { ...campaign.conditions }
  Object.entries(result.conditions || {}).forEach(([key, value]) => {
    if (isFound(value)) merged[key] = value
  })

  const nextBiz = { ...campaign.business }
  BIZ_FIELDS.forEach(([key]) => {
    const found = result.business?.[key]
    if (!found) return
    const current = String(nextBiz[key] || '').trim()
    if (!current || isMissing(current)) nextBiz[key] = found
  })

  return {
    noticeText: text,
    conditions: merged,
    parsed: {
      recognized: result.recognized,
      total: result.total,
      fields: result.fields,
      businessFound: BIZ_FIELDS.filter(([k]) => result.business?.[k]).map(([k]) => k),
    },
    industry: result.industry || campaign.industry,
    business: nextBiz,
    name: campaign.name === '새 캠페인' && result.businessName ? result.businessName : campaign.name,
  }
}

/** 안내문에서 찾은 항목 수를 사람이 읽는 문장으로. */
export function noticeFoundText(result) {
  const bFound = BIZ_FIELDS.filter(([k]) => result.business?.[k]).length
  return `${result.total}개 항목 중 ${result.recognized}개, 매장 정보 ${bFound}개를 찾았어요.`
}
