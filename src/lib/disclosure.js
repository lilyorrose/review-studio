// 공정위(경제적 이해관계) 표기 4종 — 제공 / 원고료 / 제휴(수수료) / 복합(제공+원고료)
//
// 원고AI_라이트 agents/writer.py의 SPONSORSHIPS를 옮겼다.
// 지금까지는 '제공' 문구 하나로 뭉뚱그려져 있었는데, 체험단이 원고료를 받거나 쇼핑 링크를 걸면
// 맞는 문구가 따로다. 표기가 틀리면 등록 거절·신고로 이어진다.

const josa = (word) => {
  const w = String(word || '').trim()
  if (!w) return '를'
  const code = w.charCodeAt(w.length - 1) - 0xac00
  return code >= 0 && code < 11172 && code % 28 !== 0 ? '을' : '를'
}

/** @type {{key: string, label: string, hint: string, test: RegExp, text: (v: {biz?: string, provide?: string}) => string}[]} */
export const DISCLOSURE_TYPES = [
  {
    key: 'provided',
    label: '제공',
    hint: '제품·서비스를 받고 쓴 글',
    test: /제공\s*받아\s*작성|제공받아\s*작성|제공\s*받았/,
    text: ({ biz, provide }) =>
      `이 포스팅은 ${biz || '업체'}에서 ${provide || '제품 또는 서비스'}${josa(provide)} 제공받아 작성했습니다.`,
  },
  {
    key: 'paid',
    label: '원고료',
    hint: '원고료를 받고 쓴 글',
    test: /원고료를?\s*(?:받아|지급\s*받아|받고)\s*작성|원고료\s*지급\s*받/,
    text: ({ biz }) => `이 포스팅은 ${biz || '업체'}에서 원고료를 받아 작성했습니다.`,
  },
  {
    key: 'affiliate',
    label: '제휴',
    hint: '링크 구매 수수료를 받는 글',
    test: /제휴\s*링크|수수료를?\s*(?:받을 수 있|지급\s*받)|파트너스\s*활동/,
    text: () => '이 글의 제휴 링크를 통한 구매가 발생하면 일정 수수료를 받을 수 있습니다.',
  },
  {
    key: 'both',
    label: '복합',
    hint: '제공과 원고료를 함께 받은 글',
    test: /제공\s*받고\s*원고료|원고료와\s*제공|제공받은\s*뒤\s*원고료/,
    text: ({ biz, provide }) =>
      `이 포스팅은 ${biz || '업체'}에서 ${provide || '제품 또는 서비스'}${josa(provide)} 제공받고 원고료를 받아 작성했습니다.`,
  },
]

/**
 * 본문에 어떤 표기가 들어 있는지, 빠졌으면 어떤 문장을 넣어야 하는지.
 * @returns {{found: string[], types: {key: string, label: string, hint: string, text: string}[], needed: boolean, ok: boolean}}
 */
export function disclosureCheck({ body = '', conditions = {}, business = {} } = {}) {
  const text = String(body || '')
  const ctx = { biz: business?.name || '', provide: conditions?.provide || '' }
  const types = DISCLOSURE_TYPES.map((t) => ({
    key: t.key,
    label: t.label,
    hint: t.hint,
    text: t.text(ctx),
  }))
  const found = DISCLOSURE_TYPES.filter((t) => t.test.test(text)).map((t) => t.key)
  const needed = conditions?.needFairTrade !== false
  return { found, types, needed, ok: !needed || found.length > 0 }
}
